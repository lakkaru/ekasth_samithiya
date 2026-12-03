const SystemSettings = require("../models/SystemSettings");
const { AdminUser } = require("../models/Admin");
const {
  ALLOWED_EXEMPTION_STATUSES,
  DEFAULT_EXEMPTION_SETTINGS,
  DEFAULT_JOINING_FEE_SETTINGS,
  DEFAULT_PAID_FREE_ANNUAL_FEE,
  DEFAULT_MEMBERSHIP_RULE_SETTINGS,
  normalizeJoiningFeeConfig,
  clearSettingCache,
  getExemptionSettings: fetchCachedExemptionSettings,
  getJoiningFeeSettings: fetchCachedJoiningFeeSettings,
  getPaidFreeAnnualFee: fetchCachedPaidFreeAnnualFee,
} = require("../utils/settingsHelper");

// Helper function to get AdminUser ObjectId from JWT member_id
const getAdminUserObjectId = async (memberIdFromToken) => {
  const adminUser = await AdminUser.findOne({ member_id: memberIdFromToken });
  if (!adminUser) {
    throw new Error("Admin user not found");
  }
  return adminUser._id;
};

// Auto-seed new default membership_rules loan settings if other membership_rules already exist
const ensureDefaultLoanRuleSettings = async () => {
  try {
    const existingRuleCount = await SystemSettings.countDocuments({ settingType: 'membership_rules' });
    if (existingRuleCount === 0) return;

    const loanRuleDefs = [
      {
        settingName: 'LOAN_MAX_DURATION_MONTHS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_DURATION_MONTHS,
        settingType: 'membership_rules',
        description: 'සාමාන්‍ය ණය කාල සීමාව (මාස — ඉක්මවූ විට ණය අවසන් කළ පසු අසාදු ලේඛනගත කෙරේ)',
      },
      {
        settingName: 'LOAN_OVERDUE_BAN_MONTHS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_OVERDUE_BAN_MONTHS,
        settingType: 'membership_rules',
        description: 'කාල සීමාව ඉක්මවා ණය සම්පූර්ණ කළ පසු අසාදු ලේඛනගත (Blacklist) වන කාලය (මාස)',
      },
      {
        settingName: 'LOAN_MAX_GUARANTEES_PER_MEMBER',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER,
        settingType: 'membership_rules',
        description: 'සාමාජිකයෙකුට එකවර ඇපකරුවෙකු විය හැකි උපරිම ක්‍රියාකාරී ණය ගණන',
      },
    ];

    const existingNames = new Set(
      (await SystemSettings.find({ settingName: { $in: loanRuleDefs.map((d) => d.settingName) } }).select('settingName').lean())
        .map((d) => d.settingName)
    );
    const missing = loanRuleDefs.filter((d) => !existingNames.has(d.settingName));
    if (!missing.length) return;

    const adminUser = await AdminUser.findOne({}).select('_id').lean();
    if (!adminUser) return;

    for (const def of missing) {
      await SystemSettings.create({ ...def, updatedBy: adminUser._id });
    }
    clearSettingCache();
  } catch (err) {
    console.error("Error auto-seeding loan rule settings:", err);
  }
};

// Get all system settings
exports.getAllSettings = async (req, res) => {
  try {
    await ensureDefaultLoanRuleSettings();
    const settings = await SystemSettings.find()
      .sort({ settingType: 1, settingName: 1 });
    
    res.status(200).json({
      success: true,
      settings: settings
    });
  } catch (error) {
    console.error("Error fetching system settings:", error);
    res.status(500).json({ 
      success: false, 
      message: "පද්ධති සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය" 
    });
  }
};

// Get setting by name
exports.getSettingByName = async (req, res) => {
  try {
    const { settingName } = req.params;
    const setting = await SystemSettings.findOne({ settingName });
    
    if (!setting) {
      return res.status(404).json({ 
        success: false, 
        message: "සැකසුම සොයා ගත නොහැක" 
      });
    }
    
    res.status(200).json({
      success: true,
      setting: setting
    });
  } catch (error) {
    console.error("Error fetching setting:", error);
    res.status(500).json({ 
      success: false, 
      message: "සැකසුම ලබා ගැනීමේදී දෝෂයක් ඇති විය" 
    });
  }
};

// Update system setting
exports.updateSetting = async (req, res) => {
  try {
    const { settingName } = req.params;
    const { settingValue, updateReason } = req.body;
    const userMemberId = req.user.member_id; // Use member_id from JWT payload
    
    // Get AdminUser ObjectId
    const userId = await getAdminUserObjectId(userMemberId);
    
    // Validate required fields
    if (settingValue === undefined || settingValue === null) {
      return res.status(400).json({ 
        success: false, 
        message: "සැකසුම් අගය අවශ්‍ය වේ" 
      });
    }
    
    // Check if setting exists
    const existingSetting = await SystemSettings.findOne({ settingName });
    if (!existingSetting) {
      return res.status(404).json({ 
        success: false, 
        message: "සැකසුම සොයා ගත නොහැක" 
      });
    }

    let normalizedValue = settingValue;
    if (existingSetting.settingType === 'exemption') {
      if (!Array.isArray(settingValue) || !settingValue.every((s) => ALLOWED_EXEMPTION_STATUSES.includes(s))) {
        return res.status(400).json({
          success: false,
          message: "වලංගු නොවන සාමාජික තත්ත්ව ලැයිස්තුවකි",
        });
      }
      normalizedValue = Array.from(new Set(settingValue));
    } else if (existingSetting.settingType === 'joining_fee') {
      const defaults = DEFAULT_JOINING_FEE_SETTINGS[settingName];
      if (!settingValue || typeof settingValue !== 'object' || Array.isArray(settingValue) || !defaults) {
        return res.status(400).json({
          success: false,
          message: "වලංගු නොවන ඇතුලත් වීමේ ගාස්තු සැකසුමකි",
        });
      }
      const keys = Object.keys(defaults);
      const valid = keys.every((k) => {
        const num = Number(settingValue[k]);
        return Number.isFinite(num) && num >= 0;
      });
      if (!valid) {
        return res.status(400).json({
          success: false,
          message: "සියලුම ගුණක සහ මාස ගණන් 0 හෝ ඊට වැඩි වලංගු සංඛ්‍යා විය යුතුය",
        });
      }
      normalizedValue = normalizeJoiningFeeConfig(settingName, settingValue);
    } else if (existingSetting.settingType === 'membership_rules') {
      const parsed = Number(settingValue);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return res.status(400).json({
          success: false,
          message: "මෙම සැකසුම සඳහා 1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කළ යුතුය",
        });
      }
      normalizedValue = parsed;
    }

    // Update the setting
    const updatedSetting = await SystemSettings.updateSetting(
      settingName, 
      normalizedValue, 
      userId, 
      updateReason || ''
    );

    clearSettingCache(settingName);
    
    res.status(200).json({
      success: true,
      message: "සැකසුම සාර්ථකව යාවත්කාලීන කරන ලදී",
      setting: updatedSetting
    });
  } catch (error) {
    console.error("Error updating setting:", error);
    res.status(500).json({ 
      success: false, 
      message: "සැකසුම යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය" 
    });
  }
};

// Initialize default settings (for setup)
exports.initializeDefaultSettings = async (req, res) => {
  try {
    const userMemberId = req.user.member_id; // Use member_id from JWT payload
    
    if (userMemberId === undefined || userMemberId === null) {
      return res.status(400).json({
        success: false,
        message: "User ID not found in token"
      });
    }
    
    // Get AdminUser ObjectId
    const userId = await getAdminUserObjectId(userMemberId);
    
    const defaultSettings = [
      {
        settingName: 'INITIAL_CASH_ON_HAND',
        settingValue: 18944.00,
        settingType: 'financial',
        description: 'පද්ධතිය ආරම්භයේදී මුදල් අතට',
        updatedBy: userId
      },
      {
        settingName: 'INITIAL_BANK_DEPOSIT',
        settingValue: 1209680.03,
        settingType: 'financial',
        description: 'පද්ධතිය ආරම්භයේදී බැංකු තැන්පතු',
        updatedBy: userId
      },
      {
        settingName: 'FUNERAL_WORK_FINE_VALUE',
        settingValue: 1000,
        settingType: 'fine',
        description: 'අවමංගල්‍ය කටයුතු දඩ මුදල',
        updatedBy: userId
      },
      {
        settingName: 'CEMETERY_WORK_FINE_VALUE',
        settingValue: 1000,
        settingType: 'fine',
        description: 'සුසන භුමි කටයුතු දඩ මුදල',
        updatedBy: userId
      },
      {
        settingName: 'FUNERAL_ATTENDANCE_FINE_VALUE',
        settingValue: 100,
        settingType: 'fine',
        description: 'අවමංගල්‍ය උත්සව පැමිණීම් දඩ මුදල',
        updatedBy: userId
      },
      {
        settingName: 'COMMON_WORK_FINE_VALUE',
        settingValue: 500,
        settingType: 'fine',
        description: 'සාමූහික වැඩ පැමිණීම් දඩ මුදල',
        updatedBy: userId
      },
      {
        settingName: 'MONTHLY_MEMBERSHIP_RATE',
        settingValue: 300,
        settingType: 'financial',
        description: 'මාසික සාමාජික අයකිරීම',
        updatedBy: userId
      },
      {
        settingName: 'PAID_FREE_ANNUAL_FEE',
        settingValue: DEFAULT_PAID_FREE_ANNUAL_FEE,
        settingType: 'financial',
        description: 'මුදල් ගෙවීම මගින් වාර්ෂික නිදහස් ගාස්තුව (වසරකට)',
        updatedBy: userId
      },
      {
        settingName: 'MEETING_ABSENT_FINE_VALUE',
        settingValue: 500,
        settingType: 'fine',
        description: 'මහා සභා නොපැමිණීමේ දඩ මුදල',
        updatedBy: userId
      },
      {
        settingName: 'MEMBERSHIP_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.MEMBERSHIP_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'මාසික සාමාජික මුදල් ගෙවීමෙන් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'MEETING_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'මහා සභා පැමිණීමෙන් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'COMMON_WORK_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'පොදු වැඩවලින් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'FUNERAL_ASSIGNMENT_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'අවමංගල්‍ය / සුසාන භූමි වැඩ පැවරීමෙන් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'FUNERAL_ATTENDANCE_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'අවමංගල්‍ය පැමිණීමෙන් සහ දඩයෙන් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'COLLECTION_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'අතිරේක ආධාර / එකතු කිරීම්වලින් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'EXTRA_DONATION_EXEMPT_STATUSES',
        settingValue: DEFAULT_EXEMPTION_SETTINGS.EXTRA_DONATION_EXEMPT_STATUSES,
        settingType: 'exemption',
        description: 'අතිරේක ආධාර ගෙවීමෙන් නිදහස් සාමාජික තත්ත්ව',
        updatedBy: userId
      },
      {
        settingName: 'NEW_MEMBERSHIP_CATEGORY_1',
        settingValue: DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1,
        settingType: 'joining_fee',
        description: 'නව සාමාජිකත්ව කාණ්ඩය 01 (සාමාන්‍ය නව සාමාජිකත්වය)',
        updatedBy: userId
      },
      {
        settingName: 'NEW_MEMBERSHIP_CATEGORY_2',
        settingValue: DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2,
        settingType: 'joining_fee',
        description: 'නව සාමාජිකත්ව කාණ්ඩය 02 (සාමාජික පවුල් නාමලේඛනයෙන් විවාහ වී ඉල්ලුම් කිරීම)',
        updatedBy: userId
      },
      {
        settingName: 'NEW_MEMBERSHIP_CATEGORY_3',
        settingValue: DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3,
        settingType: 'joining_fee',
        description: 'නව සාමාජිකත්ව කාණ්ඩය 03 (පිට ප්‍රදේශයකින් පැමිණ පදිංචි වීම)',
        updatedBy: userId
      },
      {
        settingName: 'SUSPEND_CONSECUTIVE_MEETING_ABSENTS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_CONSECUTIVE_MEETING_ABSENTS,
        settingType: 'membership_rules',
        description: 'සාමාජිකත්වය තාවකාලිකව අත්හිටුවන එක දිගට මහා සභා නොපැමිණීම් ගණන',
        updatedBy: userId
      },
      {
        settingName: 'TERMINATE_ADDITIONAL_MEETING_ABSENTS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.TERMINATE_ADDITIONAL_MEETING_ABSENTS,
        settingType: 'membership_rules',
        description: 'අත්හිටුවීමෙන් පසු සාමාජිකත්වය අහෝසි වන අමතර මහා සභා නොපැමිණීම් ගණන',
        updatedBy: userId
      },
      {
        settingName: 'SUSPEND_ARREARS_MONTHLY_MULTIPLIER',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_ARREARS_MONTHLY_MULTIPLIER,
        settingType: 'membership_rules',
        description: 'සාමාජිකත්වය තාවකාලිකව අත්හිටුවන මුළු හිඟ මුදල් සීමාව (මාසික ගාස්තුවේ ගුණකය)',
        updatedBy: userId
      },
      {
        settingName: 'JOINING_FEE_GRACE_MEETINGS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.JOINING_FEE_GRACE_MEETINGS,
        settingType: 'membership_rules',
        description: 'ඇතුළත් වීමේ ගාස්තුව ගෙවා අවසන් කිරීමට ලැබෙන මහා සභා වාර ගණන (අහෝසි සීමාව)',
        updatedBy: userId
      },
      {
        settingName: 'LOAN_SUSPEND_BORROWER_MONTHS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS,
        settingType: 'membership_rules',
        description: 'ණය ගැතියාගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවන නොගෙවූ පොලී මාස ගණන',
        updatedBy: userId
      },
      {
        settingName: 'LOAN_SUSPEND_GUARANTOR_MONTHS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS,
        settingType: 'membership_rules',
        description: 'ණය ගැතියා හා ඇපකරුවන්ගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවන නොගෙවූ පොලී මාස ගණන',
        updatedBy: userId
      },
      {
        settingName: 'LOAN_MAX_DURATION_MONTHS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_DURATION_MONTHS,
        settingType: 'membership_rules',
        description: 'සාමාන්‍ය ණය කාල සීමාව (මාස — ඉක්මවූ විට ණය අවසන් කළ පසු අසාදු ලේඛනගත කෙරේ)',
        updatedBy: userId
      },
      {
        settingName: 'LOAN_OVERDUE_BAN_MONTHS',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_OVERDUE_BAN_MONTHS,
        settingType: 'membership_rules',
        description: 'කාල සීමාව ඉක්මවා ණය සම්පූර්ණ කළ පසු අසාදු ලේඛනගත (Blacklist) වන කාලය (මාස)',
        updatedBy: userId
      },
      {
        settingName: 'LOAN_MAX_GUARANTEES_PER_MEMBER',
        settingValue: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER,
        settingType: 'membership_rules',
        description: 'සාමාජිකයෙකුට එකවර ඇපකරුවෙකු විය හැකි උපරිම ක්‍රියාකාරී ණය ගණන',
        updatedBy: userId
      }
    ];
    
    const createdSettings = [];
    
    for (const settingData of defaultSettings) {
      // Check if setting already exists
      const existingSetting = await SystemSettings.findOne({ settingName: settingData.settingName });
      
      if (!existingSetting) {
        const newSetting = new SystemSettings(settingData);
        await newSetting.save();
        createdSettings.push(newSetting);
      }
    }

    clearSettingCache();
    
    res.status(200).json({
      success: true,
      message: `${createdSettings.length} නව සැකසුම් ආරම්භ කරන ලදී`,
      createdSettings: createdSettings
    });
  } catch (error) {
    console.error("Error initializing settings:", error);
    res.status(500).json({ 
      success: false, 
      message: "සැකසුම් ආරම්භ කිරීමේදී දෝෂයක් ඇති විය" 
    });
  }
};

// Get settings by type
exports.getSettingsByType = async (req, res) => {
  try {
    const { type } = req.params;
    const validTypes = ['financial', 'fine', 'exemption', 'joining_fee', 'membership_rules', 'general'];
    
    if (!validTypes.includes(type)) {
      return res.status(400).json({ 
        success: false, 
        message: "වලංගු නොවන සැකසුම් වර්ගය" 
      });
    }
    
    const settings = await SystemSettings.find({ settingType: type })
      .populate('updatedBy', 'username')
      .sort({ settingName: 1 });
    
    res.status(200).json({
      success: true,
      settings: settings
    });
  } catch (error) {
    console.error("Error fetching settings by type:", error);
    res.status(500).json({ 
      success: false, 
      message: "සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය" 
    });
  }
};

// Get fine settings (accessible to all authenticated users)
exports.getFineSettings = async (req, res) => {
  try {
    const fineSettings = await SystemSettings.find({
      settingName: { 
        $in: ['FUNERAL_ATTENDANCE_FINE_VALUE', 'FUNERAL_WORK_FINE_VALUE', 'CEMETERY_WORK_FINE_VALUE', 'COMMON_WORK_FINE_VALUE', 'MEETING_ABSENT_FINE_VALUE'] 
      }
    }).select('settingName settingValue');

    const fineData = {
      funeralAttendanceFine: 100, // default values
      funeralWorkFine: 1000,
      cemeteryWorkFine: 1000,
      commonWorkFine: 500,
      meetingAbsentFine: 500
    };

    fineSettings.forEach(setting => {
      switch(setting.settingName) {
        case 'FUNERAL_ATTENDANCE_FINE_VALUE':
          fineData.funeralAttendanceFine = parseInt(setting.settingValue) || 100;
          break;
        case 'FUNERAL_WORK_FINE_VALUE':
          fineData.funeralWorkFine = parseInt(setting.settingValue) || 1000;
          break;
        case 'CEMETERY_WORK_FINE_VALUE':
          fineData.cemeteryWorkFine = parseInt(setting.settingValue) || 1000;
          break;
        case 'COMMON_WORK_FINE_VALUE':
          fineData.commonWorkFine = parseInt(setting.settingValue) || 500;
          break;
        case 'MEETING_ABSENT_FINE_VALUE':
          fineData.meetingAbsentFine = parseInt(setting.settingValue) || 500;
          break;
      }
    });

    res.status(200).json({
      success: true,
      fineSettings: fineData
    });
  } catch (error) {
    console.error("Error getting fine settings:", error);
    res.status(500).json({ 
      success: false, 
      message: "දඩ සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය" 
    });
  }
};

// Get exemption status settings (accessible to all authenticated users)
exports.getExemptionSettings = async (req, res) => {
  try {
    const exemptionSettings = await fetchCachedExemptionSettings();
    res.status(200).json({
      success: true,
      exemptionSettings
    });
  } catch (error) {
    console.error("Error getting exemption settings:", error);
    res.status(500).json({
      success: false,
      message: "නිදහස් කිරීම් සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය"
    });
  }
};

// Get annual paid-free fee setting (accessible to all authenticated users)
exports.getPaidFreeSettings = async (req, res) => {
  try {
    const paidFreeAnnualFee = await fetchCachedPaidFreeAnnualFee();
    res.status(200).json({
      success: true,
      paidFreeAnnualFee,
    });
  } catch (error) {
    console.error("Error getting paid-free fee settings:", error);
    res.status(500).json({
      success: false,
      message: "වාර්ෂික නිදහස් ගාස්තු සැකසුම ලබා ගැනීමේදී දෝෂයක් ඇති විය",
    });
  }
};

// Get new-membership joining fee settings + current rates (accessible to all authenticated users)
exports.getJoiningFeeSettings = async (req, res) => {
  try {
    const joiningFeeSettings = await fetchCachedJoiningFeeSettings();
    res.status(200).json({
      success: true,
      joiningFeeSettings,
    });
  } catch (error) {
    console.error("Error getting joining fee settings:", error);
    res.status(500).json({
      success: false,
      message: "ඇතුලත් වීමේ ගාස්තු සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය",
    });
  }
};

// Upsert a setting (create if not exists or update existing) - super-admin only
exports.upsertSetting = async (req, res) => {
  try {
    const { settingName, settingValue, settingType = 'general', description = '' } = req.body;
    const userMemberId = req.user.member_id; // Use member_id from JWT payload

    if (!settingName) {
      return res.status(400).json({ success: false, message: 'settingName is required' });
    }

    // Get AdminUser ObjectId
    const userId = await getAdminUserObjectId(userMemberId);

    const existing = await SystemSettings.findOne({ settingName });
    // If the setting is a membership rate (generic or year-specific) we set
    // `effectiveFrom` to the first day of the next month so changes take
    // effect from the following month.
    let effectiveFrom = undefined;
    try {
      if (typeof settingName === 'string' && settingName.startsWith('MONTHLY_MEMBERSHIP_RATE')) {
        const now = new Date();
        effectiveFrom = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      }
    } catch (e) {
      console.error('Error computing effectiveFrom for upsert:', e);
    }

    if (existing) {
      const updated = await SystemSettings.updateSetting(settingName, settingValue, userId, 'Upsert from admin UI', effectiveFrom);
      clearSettingCache(settingName);
      return res.status(200).json({ success: true, message: 'Setting updated', setting: updated });
    }

    // Create new setting (with effectiveFrom for membership rate keys)
    const newSetting = new SystemSettings({
      settingName,
      settingValue,
      settingType,
      description,
      updatedBy: userId,
      ...(effectiveFrom ? { effectiveFrom } : {})
    });
    await newSetting.save();
    clearSettingCache(settingName);
    return res.status(201).json({ success: true, message: 'Setting created', setting: newSetting });
  } catch (error) {
    console.error('Error upserting setting:', error);
    res.status(500).json({ success: false, message: 'සැකසුම upsert කිරීමේදී දෝෂයක් ඇති විය' });
  }
};
