const SystemSettings = require("../models/SystemSettings");
const { AdminUser } = require("../models/Admin");
const {
  ALLOWED_EXEMPTION_STATUSES,
  DEFAULT_EXEMPTION_SETTINGS,
  DEFAULT_JOINING_FEE_SETTINGS,
  DEFAULT_PAID_FREE_ANNUAL_FEE,
  DEFAULT_EXTRA_DONATION_AMOUNT,
  DEFAULT_FUNERAL_BENEFIT_SETTINGS,
  DEFAULT_LOAN_SETTINGS,
  DEFAULT_MEMBERSHIP_RULE_SETTINGS,
  normalizeJoiningFeeConfig,
  clearSettingCache,
  getExemptionSettings: fetchCachedExemptionSettings,
  getJoiningFeeSettings: fetchCachedJoiningFeeSettings,
  getPaidFreeAnnualFee: fetchCachedPaidFreeAnnualFee,
  getExtraDonationAmount: fetchCachedExtraDonationAmount,
  getFuneralBenefitSettings: fetchCachedFuneralBenefitSettings,
} = require("../utils/settingsHelper");

const FUNERAL_BENEFIT_SETTING_DEFS = [
  {
    settingName: 'REGULAR_FUNERAL_BENEFIT_PAYMENT',
    settingValue: DEFAULT_FUNERAL_BENEFIT_SETTINGS.REGULAR_FUNERAL_BENEFIT_PAYMENT,
    settingType: 'financial',
    description: 'සාමාන්‍ය අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම (රු.)',
  },
  {
    settingName: 'FUNERAL_BENEFIT_COCONUTS',
    settingValue: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_COCONUTS,
    settingType: 'general',
    description: 'අවමංගල්‍ය ප්‍රතිලාභ - පොල් ගෙඩි ගණන',
  },
  {
    settingName: 'FUNERAL_BENEFIT_RICE_KG',
    settingValue: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_RICE_KG,
    settingType: 'general',
    description: 'අවමංගල්‍ය ප්‍රතිලාභ - සහල් ප්‍රමාණය (kg)',
  },
  {
    settingName: 'FUNERAL_STORE_KEEPER_CHARGE',
    settingValue: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_STORE_KEEPER_CHARGE,
    settingType: 'financial',
    description: 'අවමංගල්‍ය භාණ්ඩ නිකුත් කිරීම - ගබඩා භාරකරු ගාස්තුව (රු.)',
  },
  {
    settingName: 'FUNERAL_SPEAKER_OPERATOR_CHARGE',
    settingValue: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_OPERATOR_CHARGE,
    settingType: 'financial',
    description: 'ශබ්ද විකාශන යන්ත්‍ර හසුරුවීමේ ගාස්තුව (රු.)',
  },
  {
    settingName: 'FUNERAL_SPEAKER_HIRE_CHARGE',
    settingValue: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_HIRE_CHARGE,
    settingType: 'financial',
    description: 'ශබ්ද විකාශන යන්ත්‍ර කුලිය (රු.)',
  },
];

const LOAN_RATE_SETTING_NAMES = ['LOAN_MONTHLY_INTEREST_RATE', 'LOAN_PENALTY_INTEREST_RATE'];

const LOAN_SETTING_DEFS = [
  {
    settingName: 'LOAN_MONTHLY_INTEREST_RATE',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_MONTHLY_INTEREST_RATE,
    settingType: 'loan',
    description: 'මාසික ණය පොලී අනුපාතය (%)',
  },
  {
    settingName: 'LOAN_PENALTY_INTEREST_RATE',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_PENALTY_INTEREST_RATE,
    settingType: 'loan',
    description: 'කාල සීමාව ඉක්මවූ ණය සඳහා මාසික දඩ පොලී අනුපාතය (%)',
  },
  {
    settingName: 'LOAN_MAX_DURATION_MONTHS',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_MAX_DURATION_MONTHS,
    settingType: 'loan',
    description: 'සාමාන්‍ය ණය කාල සීමාව (මාස — ඉක්මවූ විට දඩ පොලිය හා අසාදු ලේඛනගත කිරීම ක්‍රියාත්මක වේ)',
  },
  {
    settingName: 'LOAN_OVERDUE_BAN_MONTHS',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_OVERDUE_BAN_MONTHS,
    settingType: 'loan',
    description: 'කාල සීමාව ඉක්මවා ණය සම්පූර්ණ කළ පසු අසාදු ලේඛනගත (Blacklist) වන කාලය (මාස)',
  },
  {
    settingName: 'LOAN_SUSPEND_BORROWER_MONTHS',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS,
    settingType: 'loan',
    description: 'ණය ගැතියාගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවන නොගෙවූ පොලී මාස ගණන',
  },
  {
    settingName: 'LOAN_SUSPEND_GUARANTOR_MONTHS',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS,
    settingType: 'loan',
    description: 'ණය ගැතියා හා ඇපකරුවන්ගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවන නොගෙවූ පොලී මාස ගණන',
  },
  {
    settingName: 'LOAN_MAX_GUARANTEES_PER_MEMBER',
    settingValue: DEFAULT_LOAN_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER,
    settingType: 'loan',
    description: 'සාමාජිකයෙකුට එකවර ඇපකරුවෙකු විය හැකි උපරිම ක්‍රියාකාරී ණය ගණන',
  },
];

// Helper function to get AdminUser ObjectId from JWT member_id
const getAdminUserObjectId = async (memberIdFromToken) => {
  const adminUser = await AdminUser.findOne({ member_id: memberIdFromToken });
  if (!adminUser) {
    throw new Error("Admin user not found");
  }
  return adminUser._id;
};

// Migrate legacy membership_rules loan docs to settingType 'loan' and auto-seed missing loan settings
const ensureDefaultLoanRuleSettings = async () => {
  try {
    const anySettingCount = await SystemSettings.countDocuments();
    if (anySettingCount === 0) return;

    const loanSettingNames = LOAN_SETTING_DEFS.map((d) => d.settingName);

    // Move any existing loan settings out of legacy settingType into 'loan'
    const migrateResult = await SystemSettings.updateMany(
      { settingName: { $in: loanSettingNames }, settingType: { $ne: 'loan' } },
      { $set: { settingType: 'loan' } }
    );

    const existingNames = new Set(
      (await SystemSettings.find({ settingName: { $in: loanSettingNames } }).select('settingName').lean())
        .map((d) => d.settingName)
    );
    const missing = LOAN_SETTING_DEFS.filter((d) => !existingNames.has(d.settingName));

    if (missing.length > 0) {
      const adminUser = await AdminUser.findOne({}).select('_id').lean();
      if (adminUser) {
        for (const def of missing) {
          await SystemSettings.create({ ...def, updatedBy: adminUser._id });
        }
      }
    }

    if ((migrateResult?.modifiedCount || 0) > 0 || missing.length > 0) {
      clearSettingCache();
    }
  } catch (err) {
    console.error("Error auto-seeding/migrating loan settings:", err);
  }
};

const ensureDefaultExtraDonationSetting = async () => {
  try {
    const anySettingCount = await SystemSettings.countDocuments();
    if (anySettingCount === 0) return;
    const existing = await SystemSettings.findOne({ settingName: 'EXTRA_DONATION_AMOUNT' }).lean();
    if (existing) return;
    const adminUser = await AdminUser.findOne({}).select('_id').lean();
    if (adminUser) {
      await SystemSettings.create({
        settingName: 'EXTRA_DONATION_AMOUNT',
        settingValue: DEFAULT_EXTRA_DONATION_AMOUNT,
        settingType: 'financial',
        description: 'අවමංගල්‍ය අතිරේක ආධාර මුදල (සාමාජිකයෙකුට)',
        updatedBy: adminUser._id,
      });
      clearSettingCache('EXTRA_DONATION_AMOUNT');
    }
  } catch (err) {
    console.error("Error auto-seeding EXTRA_DONATION_AMOUNT:", err);
  }
};

const ensureDefaultFuneralBenefitSettings = async () => {
  try {
    const anySettingCount = await SystemSettings.countDocuments();
    if (anySettingCount === 0) return;
    const names = FUNERAL_BENEFIT_SETTING_DEFS.map((d) => d.settingName);
    const existingNames = new Set(
      (await SystemSettings.find({ settingName: { $in: names } }).select('settingName').lean())
        .map((d) => d.settingName)
    );
    const missing = FUNERAL_BENEFIT_SETTING_DEFS.filter((d) => !existingNames.has(d.settingName));
    if (missing.length > 0) {
      const adminUser = await AdminUser.findOne({}).select('_id').lean();
      if (adminUser) {
        for (const def of missing) {
          await SystemSettings.create({ ...def, updatedBy: adminUser._id });
        }
        clearSettingCache();
      }
    }
  } catch (err) {
    console.error("Error auto-seeding funeral benefit settings:", err);
  }
};

// Get all system settings
exports.getAllSettings = async (req, res) => {
  try {
    await ensureDefaultLoanRuleSettings();
    await ensureDefaultExtraDonationSetting();
    await ensureDefaultFuneralBenefitSettings();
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
    } else if (existingSetting.settingType === 'loan') {
      const parsed = Number(settingValue);
      if (LOAN_RATE_SETTING_NAMES.includes(settingName)) {
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
          return res.status(400).json({
            success: false,
            message: "0 සිට 100 අතර වලංගු ප්‍රතිශත අගයක් ඇතුළත් කරන්න",
          });
        }
      } else if (!Number.isInteger(parsed) || parsed < 1) {
        return res.status(400).json({
          success: false,
          message: "මෙම සැකසුම සඳහා 1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කළ යුතුය",
        });
      }
      normalizedValue = parsed;
    } else if (existingSetting.settingType === 'membership_rules') {
      const parsed = Number(settingValue);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return res.status(400).json({
          success: false,
          message: "මෙම සැකසුම සඳහා 1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කළ යුතුය",
        });
      }
      normalizedValue = parsed;
    } else if (['FUNERAL_BENEFIT_COCONUTS', 'FUNERAL_BENEFIT_RICE_KG'].includes(existingSetting.settingName)) {
      const parsed = Number(settingValue);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return res.status(400).json({
          success: false,
          message: "මෙම සැකසුම සඳහා 0 හෝ ඊට වැඩි වලංගු සංඛ්‍යාවක් ඇතුළත් කළ යුතුය",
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
        settingName: 'EXTRA_DONATION_AMOUNT',
        settingValue: DEFAULT_EXTRA_DONATION_AMOUNT,
        settingType: 'financial',
        description: 'අවමංගල්‍ය අතිරේක ආධාර මුදල (සාමාජිකයෙකුට)',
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
      ...LOAN_SETTING_DEFS.map((def) => ({ ...def, updatedBy: userId })),
      ...FUNERAL_BENEFIT_SETTING_DEFS.map((def) => ({ ...def, updatedBy: userId }))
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
    const validTypes = ['financial', 'fine', 'exemption', 'joining_fee', 'membership_rules', 'loan', 'general'];
    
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

// Get default extra donation amount setting (accessible to all authenticated users)
exports.getExtraDonationSettings = async (req, res) => {
  try {
    const extraDonationAmount = await fetchCachedExtraDonationAmount();
    res.status(200).json({
      success: true,
      extraDonationAmount,
    });
  } catch (error) {
    console.error("Error getting extra donation settings:", error);
    res.status(500).json({
      success: false,
      message: "අතිරේක ආධාර මුදල් සැකසුම ලබා ගැනීමේදී දෝෂයක් ඇති විය",
    });
  }
};

// Get default funeral benefit amounts and service charges (accessible to all authenticated users)
exports.getFuneralBenefitSettings = async (req, res) => {
  try {
    const funeralBenefitSettings = await fetchCachedFuneralBenefitSettings();
    res.status(200).json({
      success: true,
      funeralBenefitSettings,
    });
  } catch (error) {
    console.error("Error getting funeral benefit settings:", error);
    res.status(500).json({
      success: false,
      message: "අවමංගල්‍ය ප්‍රතිලාභ සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය",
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
