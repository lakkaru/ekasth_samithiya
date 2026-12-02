const SystemSettings = require("../models/SystemSettings");

// Cache for frequently accessed settings
const settingsCache = new Map();
const CACHE_EXPIRY = 5 * 60 * 1000; // 5 minutes

const OFFICER_ADMIN_FIELD_MAP = {
  chairman: 'chairman',
  secretary: 'secretary',
  'vice-chairman': 'viceChairman',
  'vice-secretary': 'viceSecretary',
  treasurer: 'treasurer',
  'loan-treasurer': 'loanTreasurer',
  auditor: 'auditor',
  'speaker-handler': 'speakerHandler',
  'cemetery-inspector': 'cemeteryInspector',
};

const ALLOWED_EXEMPTION_STATUSES = [
  'free',
  'funeral-free',
  'attendance-free',
  'paid-free',
  'area-admin',
  'area-helper',
  'area-admin-helpers', // legacy alias normalized to ['area-admin', 'area-helper']
  ...Object.keys(OFFICER_ADMIN_FIELD_MAP),
];

const DEFAULT_EXEMPTION_SETTINGS = {
  MEMBERSHIP_EXEMPT_STATUSES: ['free', 'paid-free'],
  MEETING_EXEMPT_STATUSES: ['free', 'attendance-free', 'paid-free'],
  COMMON_WORK_EXEMPT_STATUSES: [
    'free',
    'attendance-free',
    'paid-free',
    'chairman',
    'vice-chairman',
    'secretary',
    'vice-secretary',
    'treasurer',
    'loan-treasurer',
    'auditor',
  ],
  FUNERAL_ASSIGNMENT_EXEMPT_STATUSES: [
    'free',
    'funeral-free',
    'attendance-free',
    'paid-free',
    'area-admin',
    'area-helper',
    ...Object.keys(OFFICER_ADMIN_FIELD_MAP),
  ],
  FUNERAL_ATTENDANCE_EXEMPT_STATUSES: [
    'free',
    'attendance-free',
    'paid-free',
    'chairman',
    'vice-chairman',
    'secretary',
    'vice-secretary',
    'treasurer',
    'loan-treasurer',
    'auditor',
  ],
  COLLECTION_EXEMPT_STATUSES: [
    'free',
    'paid-free',
    'attendance-free',
    'chairman',
    'vice-chairman',
    'secretary',
    'vice-secretary',
    'treasurer',
    'loan-treasurer',
    'area-admin',
  ],
  EXTRA_DONATION_EXEMPT_STATUSES: [
    'free',
    'paid-free',
    'attendance-free',
  ],
};

// Get setting value with caching
const getSettingValue = async (settingName, fallbackEnvVar = null, defaultValue = null) => {
  try {
    // Check cache first
    const cacheKey = settingName;
    const cached = settingsCache.get(cacheKey);
    
    if (cached && (Date.now() - cached.timestamp) < CACHE_EXPIRY) {
      return cached.value;
    }
    
    // Get from database
    const setting = await SystemSettings.findOne({ settingName });
    let value;
    
    if (setting) {
      value = setting.settingValue;
    } else if (fallbackEnvVar && process.env[fallbackEnvVar]) {
      // Fallback to environment variable
      value = parseFloat(process.env[fallbackEnvVar]) || process.env[fallbackEnvVar];
    } else {
      value = defaultValue;
    }
    
    // Cache the result
    settingsCache.set(cacheKey, {
      value: value,
      timestamp: Date.now()
    });
    
    return value;
  } catch (error) {
    // Fallback to environment variable or default
    if (fallbackEnvVar && process.env[fallbackEnvVar]) {
      return parseFloat(process.env[fallbackEnvVar]) || process.env[fallbackEnvVar];
    }
    return defaultValue;
  }
};

// Clear cache for a specific setting
const clearSettingCache = (settingName) => {
  if (settingName) {
    settingsCache.delete(settingName);
  } else {
    settingsCache.clear();
  }
};

// Get financial settings
const getFinancialSettings = async () => {
  try {
    const initialCash = await getSettingValue('INITIAL_CASH_ON_HAND', 'INITIAL_CASH_ON_HAND', 0);
    const initialBank = await getSettingValue('INITIAL_BANK_DEPOSIT', 'INITIAL_BANK_DEPOSIT', 0);
    
    return {
      initialCashOnHand: parseFloat(initialCash) || 0,
      initialBankDeposit: parseFloat(initialBank) || 0
    };
  } catch (error) {
    return {
      initialCashOnHand: parseFloat(process.env.INITIAL_CASH_ON_HAND) || 0,
      initialBankDeposit: parseFloat(process.env.INITIAL_BANK_DEPOSIT) || 0
    };
  }
};

// Get fine settings
const getFineSettings = async () => {
  try {
    const funeralWorkFine = await getSettingValue('FUNERAL_WORK_FINE_VALUE', 'FUNERAL_WORK_FINE_VALUE', 1000);
    const cemeteryWorkFine = await getSettingValue('CEMETERY_WORK_FINE_VALUE', 'CEMETERY_WORK_FINE_VALUE', 1000);
    const funeralAttendanceFine = await getSettingValue('FUNERAL_ATTENDANCE_FINE_VALUE', 'FUNERAL_ATTENDANCE_FINE_VALUE', 100);
    const commonWorkFine = await getSettingValue('COMMON_WORK_FINE_VALUE', 'COMMON_WORK_FINE_VALUE', 500);
    const meetingAbsentFine = await getSettingValue('MEETING_ABSENT_FINE_VALUE', 'MEETING_ABSENT_FINE_VALUE', 500);
    
    return {
      funeralWorkFine: parseInt(funeralWorkFine) || 1000,
      cemeteryWorkFine: parseInt(cemeteryWorkFine) || 1000,
      funeralAttendanceFine: parseInt(funeralAttendanceFine) || 100,
      commonWorkFine: parseInt(commonWorkFine) || 500,
      meetingAbsentFine: parseInt(meetingAbsentFine) || 500
    };
  } catch (error) {
    return {
      funeralWorkFine: parseInt(process.env.FUNERAL_WORK_FINE_VALUE) || 1000,
      cemeteryWorkFine: parseInt(process.env.CEMETERY_WORK_FINE_VALUE) || 1000,
      funeralAttendanceFine: parseInt(process.env.FUNERAL_ATTENDANCE_FINE_VALUE) || 100,
      commonWorkFine: parseInt(process.env.COMMON_WORK_FINE_VALUE) || 500,
      meetingAbsentFine: parseInt(process.env.MEETING_ABSENT_FINE_VALUE) || 500
    };
  }
};

// Normalize an exemption status array setting safely (expanding legacy area-admin-helpers)
const normalizeStatusArray = (val, fallback) => {
  if (!Array.isArray(val)) return [...fallback];
  const out = [];
  val.forEach((s) => {
    if (s === 'area-admin-helpers') {
      out.push('area-admin', 'area-helper');
    } else if (ALLOWED_EXEMPTION_STATUSES.includes(s)) {
      out.push(s);
    }
  });
  return Array.from(new Set(out));
};

// Extract exempt officer roles and member IDs from Admin doc based on configured exemption keys
const getExemptOfficerData = (adminDoc, exemptKeys = [], targetArea = null) => {
  const exemptOfficerRoles = Object.keys(OFFICER_ADMIN_FIELD_MAP).filter((roleKey) =>
    exemptKeys.includes(roleKey)
  );
  const exemptOfficerMemberIds = new Set();
  const exemptAreaAdmin = exemptKeys.includes('area-admin') || exemptKeys.includes('area-admin-helpers');
  const exemptAreaHelper = exemptKeys.includes('area-helper') || exemptKeys.includes('area-admin-helpers');

  if (adminDoc) {
    exemptOfficerRoles.forEach((roleKey) => {
      const id = adminDoc[OFFICER_ADMIN_FIELD_MAP[roleKey]]?.memberId;
      if (id) exemptOfficerMemberIds.add(id);
    });

    if (Array.isArray(adminDoc.areaAdmins)) {
      adminDoc.areaAdmins.forEach((areaAdmin) => {
        if (targetArea && !targetArea.startsWith(areaAdmin.area)) return;
        if (exemptAreaAdmin && areaAdmin.memberId) {
          exemptOfficerMemberIds.add(areaAdmin.memberId);
        }
        if (exemptAreaHelper) {
          if (areaAdmin.helper1?.memberId) exemptOfficerMemberIds.add(areaAdmin.helper1.memberId);
          if (areaAdmin.helper2?.memberId) exemptOfficerMemberIds.add(areaAdmin.helper2.memberId);
        }
      });
    }
  }

  return {
    exemptOfficerRoles,
    exemptOfficerMemberIds: Array.from(exemptOfficerMemberIds),
    exemptAreaAdmin,
    exemptAreaHelper,
  };
};

// Get member-status exemption settings
const getExemptionSettings = async () => {
  try {
    const [
      membershipExempt,
      meetingExempt,
      commonWorkExempt,
      funeralAssignmentExempt,
      funeralAttendanceExempt,
      collectionExempt,
      extraDonationExempt,
    ] = await Promise.all([
      getSettingValue('MEMBERSHIP_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.MEMBERSHIP_EXEMPT_STATUSES),
      getSettingValue('MEETING_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES),
      getSettingValue('COMMON_WORK_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES),
      getSettingValue('FUNERAL_ASSIGNMENT_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES),
      getSettingValue('FUNERAL_ATTENDANCE_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES),
      getSettingValue('COLLECTION_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES),
      getSettingValue('EXTRA_DONATION_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.EXTRA_DONATION_EXEMPT_STATUSES),
    ]);

    return {
      membershipExemptStatuses: normalizeStatusArray(membershipExempt, DEFAULT_EXEMPTION_SETTINGS.MEMBERSHIP_EXEMPT_STATUSES),
      meetingExemptStatuses: normalizeStatusArray(meetingExempt, DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES),
      commonWorkExemptStatuses: normalizeStatusArray(commonWorkExempt, DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES),
      funeralAssignmentExemptStatuses: normalizeStatusArray(funeralAssignmentExempt, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES),
      funeralAttendanceExemptStatuses: normalizeStatusArray(funeralAttendanceExempt, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES),
      collectionExemptStatuses: normalizeStatusArray(collectionExempt, DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES),
      extraDonationExemptStatuses: normalizeStatusArray(extraDonationExempt, DEFAULT_EXEMPTION_SETTINGS.EXTRA_DONATION_EXEMPT_STATUSES),
    };
  } catch (error) {
    return {
      membershipExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.MEMBERSHIP_EXEMPT_STATUSES],
      meetingExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES],
      commonWorkExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES],
      funeralAssignmentExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES],
      funeralAttendanceExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES],
      collectionExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES],
      extraDonationExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.EXTRA_DONATION_EXEMPT_STATUSES],
    };
  }
};

// Check whether a member matches any exempt status, role, or Admin assignment
const isMemberExempt = (member, exemptKeys = [], exemptOfficerData = null) => {
  if (!member) return false;
  if (member.status && exemptKeys.includes(member.status)) return true;
  if (exemptOfficerData) {
    if (
      Array.isArray(member.roles) &&
      member.roles.some((r) => exemptOfficerData.exemptOfficerRoles.includes(r))
    ) {
      return true;
    }
    if (exemptOfficerData.exemptOfficerMemberIds.includes(member.member_id)) {
      return true;
    }
  }
  return false;
};

module.exports = {
  OFFICER_ADMIN_FIELD_MAP,
  ALLOWED_EXEMPTION_STATUSES,
  DEFAULT_EXEMPTION_SETTINGS,
  getSettingValue,
  clearSettingCache,
  getFinancialSettings,
  getFineSettings,
  getExemptionSettings,
  getExemptOfficerData,
  isMemberExempt
};
