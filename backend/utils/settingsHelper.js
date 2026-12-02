const SystemSettings = require("../models/SystemSettings");

// Cache for frequently accessed settings
const settingsCache = new Map();
const CACHE_EXPIRY = 5 * 60 * 1000; // 5 minutes

const ALLOWED_EXEMPTION_STATUSES = [
  'free',
  'funeral-free',
  'attendance-free',
  'paid-free',
];

const DEFAULT_EXEMPTION_SETTINGS = {
  MEETING_EXEMPT_STATUSES: ['free', 'attendance-free', 'paid-free'],
  COMMON_WORK_EXEMPT_STATUSES: ['free', 'attendance-free', 'paid-free'],
  FUNERAL_ASSIGNMENT_EXEMPT_STATUSES: ['free', 'funeral-free', 'attendance-free', 'paid-free'],
  FUNERAL_ATTENDANCE_EXEMPT_STATUSES: ['free', 'attendance-free', 'paid-free'],
  COLLECTION_EXEMPT_STATUSES: ['free', 'paid-free', 'attendance-free'],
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

// Normalize an exemption status array setting safely
const normalizeStatusArray = (val, fallback) => {
  if (!Array.isArray(val)) return [...fallback];
  return val.filter((s) => ALLOWED_EXEMPTION_STATUSES.includes(s));
};

// Get member-status exemption settings
const getExemptionSettings = async () => {
  try {
    const [
      meetingExempt,
      commonWorkExempt,
      funeralAssignmentExempt,
      funeralAttendanceExempt,
      collectionExempt,
    ] = await Promise.all([
      getSettingValue('MEETING_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES),
      getSettingValue('COMMON_WORK_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES),
      getSettingValue('FUNERAL_ASSIGNMENT_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES),
      getSettingValue('FUNERAL_ATTENDANCE_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES),
      getSettingValue('COLLECTION_EXEMPT_STATUSES', null, DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES),
    ]);

    return {
      meetingExemptStatuses: normalizeStatusArray(meetingExempt, DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES),
      commonWorkExemptStatuses: normalizeStatusArray(commonWorkExempt, DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES),
      funeralAssignmentExemptStatuses: normalizeStatusArray(funeralAssignmentExempt, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES),
      funeralAttendanceExemptStatuses: normalizeStatusArray(funeralAttendanceExempt, DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES),
      collectionExemptStatuses: normalizeStatusArray(collectionExempt, DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES),
    };
  } catch (error) {
    return {
      meetingExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.MEETING_EXEMPT_STATUSES],
      commonWorkExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.COMMON_WORK_EXEMPT_STATUSES],
      funeralAssignmentExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ASSIGNMENT_EXEMPT_STATUSES],
      funeralAttendanceExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.FUNERAL_ATTENDANCE_EXEMPT_STATUSES],
      collectionExemptStatuses: [...DEFAULT_EXEMPTION_SETTINGS.COLLECTION_EXEMPT_STATUSES],
    };
  }
};

module.exports = {
  ALLOWED_EXEMPTION_STATUSES,
  DEFAULT_EXEMPTION_SETTINGS,
  getSettingValue,
  clearSettingCache,
  getFinancialSettings,
  getFineSettings,
  getExemptionSettings
};
