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

const DEFAULT_JOINING_FEE_SETTINGS = {
  NEW_MEMBERSHIP_CATEGORY_1: {
    annualMultiplier: 10,
    benefitWaitingMonths: 3,
  },
  NEW_MEMBERSHIP_CATEGORY_2: {
    baseMonthlyMultiplier: 10,
    gracePeriodMonths: 3,
    lateMonthlyMultiplier: 5,
    maxEligibilityMonths: 12,
    benefitWaitingMonths: 0,
  },
  NEW_MEMBERSHIP_CATEGORY_3: {
    baseAnnualMultiplier: 10,
    gracePeriodMonths: 3,
    lateMonthlyMultiplier: 5,
    benefitWaitingMonths: 3,
  },
};

const JOINING_FEE_SETTING_MAP = {
  'category-1': 'NEW_MEMBERSHIP_CATEGORY_1',
  'category-2': 'NEW_MEMBERSHIP_CATEGORY_2',
  'category-3': 'NEW_MEMBERSHIP_CATEGORY_3',
};

const DEFAULT_PAID_FREE_ANNUAL_FEE = 15000;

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

// Resolve configured annual fee for paid-free exemption
const getPaidFreeAnnualFee = async () => {
  const raw = await getSettingValue('PAID_FREE_ANNUAL_FEE', null, DEFAULT_PAID_FREE_ANNUAL_FEE);
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_PAID_FREE_ANNUAL_FEE;
};

// Check whether a member has paid-free coverage for a given calendar year
const isMemberPaidFreeForYear = (member, year = new Date().getFullYear()) => {
  if (!member) return false;
  if (Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0) {
    return member.paidFreeYears.some((e) => Number(e.year) === Number(year));
  }
  return member.status === 'paid-free';
};

// Check whether a member matches any exempt status, role, or Admin assignment
const isMemberExempt = (
  member,
  exemptKeys = [],
  exemptOfficerData = null,
  targetYear = new Date().getFullYear()
) => {
  if (!member) return false;
  if (exemptKeys.includes('paid-free') && isMemberPaidFreeForYear(member, targetYear)) {
    return true;
  }
  if (member.status && member.status !== 'paid-free' && exemptKeys.includes(member.status)) {
    return true;
  }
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

// Normalize joining fee category config object against defaults
const normalizeJoiningFeeConfig = (settingName, rawVal) => {
  const defaults = DEFAULT_JOINING_FEE_SETTINGS[settingName];
  if (!defaults) return rawVal;
  const source = rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal) ? rawVal : {};
  const out = {};
  Object.keys(defaults).forEach((key) => {
    const parsed = Number(source[key]);
    out[key] = Number.isFinite(parsed) && parsed >= 0 ? parsed : defaults[key];
  });
  return out;
};

// Resolve current active monthly membership rate (year-specific if effective, else MONTHLY_MEMBERSHIP_RATE)
const getActiveMonthlyMembershipRate = async () => {
  const currentYear = new Date().getFullYear();
  const yearSpecific = await SystemSettings.getSettingValue(`MONTHLY_MEMBERSHIP_RATE_${currentYear}`, null);
  if (yearSpecific !== null && Number.isFinite(Number(yearSpecific))) {
    return Number(yearSpecific);
  }
  const baseRate = await getSettingValue('MONTHLY_MEMBERSHIP_RATE', 'MONTHLY_MEMBERSHIP_RATE', 300);
  const parsed = Number(baseRate);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
};

// Get configurable joining fee settings + active monthly/annual rates
const getJoiningFeeSettings = async () => {
  try {
    const [monthlyMembershipRate, cat1Raw, cat2Raw, cat3Raw] = await Promise.all([
      getActiveMonthlyMembershipRate(),
      getSettingValue('NEW_MEMBERSHIP_CATEGORY_1', null, DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1),
      getSettingValue('NEW_MEMBERSHIP_CATEGORY_2', null, DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2),
      getSettingValue('NEW_MEMBERSHIP_CATEGORY_3', null, DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3),
    ]);

    return {
      monthlyMembershipRate,
      annualMembershipRate: monthlyMembershipRate * 12,
      categories: {
        'category-1': normalizeJoiningFeeConfig('NEW_MEMBERSHIP_CATEGORY_1', cat1Raw),
        'category-2': normalizeJoiningFeeConfig('NEW_MEMBERSHIP_CATEGORY_2', cat2Raw),
        'category-3': normalizeJoiningFeeConfig('NEW_MEMBERSHIP_CATEGORY_3', cat3Raw),
      },
    };
  } catch (error) {
    return {
      monthlyMembershipRate: 300,
      annualMembershipRate: 3600,
      categories: {
        'category-1': { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1 },
        'category-2': { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2 },
        'category-3': { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3 },
      },
    };
  }
};

const computeElapsedMonths = (referenceDate, asOfDate = new Date()) => {
  if (!referenceDate) return 0;
  const ref = new Date(referenceDate);
  const asOf = new Date(asOfDate);
  if (Number.isNaN(ref.getTime()) || Number.isNaN(asOf.getTime())) return 0;
  const refDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const asOfDay = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  if (asOfDay < refDay) return 0;
  let months =
    (asOfDay.getFullYear() - refDay.getFullYear()) * 12 +
    (asOfDay.getMonth() - refDay.getMonth());
  if (asOfDay.getDate() < refDay.getDate()) {
    months -= 1;
  }
  return Math.max(0, months);
};

// Pure calculator for new member joining fee & benefit eligibility
const calculateJoiningFee = ({
  category = 'category-1',
  referenceDate = null,
  extraMonthsOverride = undefined,
  joiningFeeSettings = null,
  asOfDate = new Date(),
}) => {
  const settings = joiningFeeSettings || {
    monthlyMembershipRate: 300,
    annualMembershipRate: 3600,
    categories: {
      'category-1': { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1 },
      'category-2': { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2 },
      'category-3': { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3 },
    },
  };

  const monthlyRate = Number(settings.monthlyMembershipRate) || 300;
  const annualRate = Number(settings.annualMembershipRate) || monthlyRate * 12;
  const cfg = settings.categories?.[category] || settings.categories?.['category-1'];
  const asOf = new Date(asOfDate);
  const asOfDay = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());

  const waitingMonths = Number(cfg?.benefitWaitingMonths || 0);
  const benefitEligibleDate = new Date(
    asOfDay.getFullYear(),
    asOfDay.getMonth() + waitingMonths,
    asOfDay.getDate()
  );

  if (category === 'category-1') {
    const baseFee = annualRate * Number(cfg.annualMultiplier || 0);
    return {
      category,
      eligible: true,
      ineligibleReason: null,
      elapsedMonths: 0,
      extraMonths: 0,
      baseFee,
      lateFee: 0,
      totalFee: baseFee,
      benefitWaitingMonths: waitingMonths,
      benefitEligibleDate,
    };
  }

  const elapsedMonths = computeElapsedMonths(referenceDate, asOfDay);
  const grace = Number(cfg.gracePeriodMonths || 0);
  const derivedExtraMonths = Math.max(0, elapsedMonths - grace);
  const parsedOverride =
    extraMonthsOverride !== undefined &&
    extraMonthsOverride !== null &&
    extraMonthsOverride !== ''
      ? Number(extraMonthsOverride)
      : NaN;
  const extraMonths =
    Number.isFinite(parsedOverride) && parsedOverride >= 0
      ? Math.floor(parsedOverride)
      : derivedExtraMonths;

  let eligible = true;
  let ineligibleReason = null;

  if (category === 'category-2') {
    const maxMonths = Number(cfg.maxEligibilityMonths || 12);
    if (referenceDate) {
      const ref = new Date(referenceDate);
      if (!Number.isNaN(ref.getTime())) {
        const limitDate = new Date(ref.getFullYear(), ref.getMonth() + maxMonths, ref.getDate());
        if (asOfDay > limitDate) {
          eligible = false;
          ineligibleReason = `විවාහ වූ දිනයේ සිට මාස ${maxMonths} කට (වසරකට) වැඩි කාලයක් ගතවී ඇති බැවින් කාණ්ඩය 02 යටතේ අයදුම් කළ නොහැක. කරුණාකර කාණ්ඩය 01 භාවිතා කරන්න.`;
        }
      }
    }

    const baseFee = monthlyRate * Number(cfg.baseMonthlyMultiplier || 0);
    const lateMonthlyFee = monthlyRate * Number(cfg.lateMonthlyMultiplier || 0);
    const lateFee = extraMonths * lateMonthlyFee;
    return {
      category,
      eligible,
      ineligibleReason,
      elapsedMonths,
      extraMonths,
      baseFee,
      lateFee,
      totalFee: baseFee + lateFee,
      benefitWaitingMonths: waitingMonths,
      benefitEligibleDate,
    };
  }

  // category-3
  const baseFee = annualRate * Number(cfg.baseAnnualMultiplier || 0);
  const lateMonthlyFee = monthlyRate * Number(cfg.lateMonthlyMultiplier || 0);
  const lateFee = extraMonths * lateMonthlyFee;
  return {
    category,
    eligible,
    ineligibleReason,
    elapsedMonths,
    extraMonths,
    baseFee,
    lateFee,
    totalFee: baseFee + lateFee,
    benefitWaitingMonths: waitingMonths,
    benefitEligibleDate,
  };
};

module.exports = {
  OFFICER_ADMIN_FIELD_MAP,
  ALLOWED_EXEMPTION_STATUSES,
  DEFAULT_EXEMPTION_SETTINGS,
  DEFAULT_JOINING_FEE_SETTINGS,
  DEFAULT_PAID_FREE_ANNUAL_FEE,
  JOINING_FEE_SETTING_MAP,
  normalizeJoiningFeeConfig,
  getSettingValue,
  clearSettingCache,
  getFinancialSettings,
  getFineSettings,
  getExemptionSettings,
  getExemptOfficerData,
  isMemberPaidFreeForYear,
  isMemberExempt,
  getJoiningFeeSettings,
  getPaidFreeAnnualFee,
  calculateJoiningFee,
};
