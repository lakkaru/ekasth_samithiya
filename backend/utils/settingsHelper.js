const SystemSettings = require("../models/SystemSettings");
const { getStatusForMonth } = require("./statusHelper");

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
  'store-keeper': 'storeKeeper',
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
const DEFAULT_EXTRA_DONATION_AMOUNT = 200;

const DEFAULT_FUNERAL_BENEFIT_SETTINGS = {
  REGULAR_FUNERAL_BENEFIT_PAYMENT: 50000,
  FUNERAL_BENEFIT_COCONUTS: 200,
  FUNERAL_BENEFIT_RICE_KG: 125,
  FUNERAL_STORE_KEEPER_CHARGE: 200,
  FUNERAL_SPEAKER_OPERATOR_CHARGE: 750,
  FUNERAL_SPEAKER_HIRE_CHARGE: 1500,
};

const DEFAULT_LOAN_SETTINGS = {
  LOAN_MONTHLY_INTEREST_RATE: 3, // percent per month (3% -> 0.03)
  LOAN_PENALTY_INTEREST_RATE: 3, // percent per month (3% -> 0.03)
  LOAN_MAX_DURATION_MONTHS: 10,
  LOAN_OVERDUE_BAN_MONTHS: 12,
  LOAN_SUSPEND_BORROWER_MONTHS: 3,
  LOAN_SUSPEND_GUARANTOR_MONTHS: 6,
  LOAN_MAX_GUARANTEES_PER_MEMBER: 2,
};

const DEFAULT_MEMBERSHIP_RULE_SETTINGS = {
  SUSPEND_CONSECUTIVE_MEETING_ABSENTS: 4,
  TERMINATE_ADDITIONAL_MEETING_ABSENTS: 3,
  SUSPEND_ARREARS_MONTHLY_MULTIPLIER: 20,
  JOINING_FEE_GRACE_MEETINGS: 3,
  ...DEFAULT_LOAN_SETTINGS,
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
    hasAdminDoc: Boolean(adminDoc),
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

// Resolve configured default extra donation cash amount per member for a funeral
const getExtraDonationAmount = async () => {
  const raw = await getSettingValue('EXTRA_DONATION_AMOUNT', null, DEFAULT_EXTRA_DONATION_AMOUNT);
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_EXTRA_DONATION_AMOUNT;
};

// Resolve configured default funeral benefit amounts and service charges
const getFuneralBenefitSettings = async () => {
  try {
    const [
      regularBenefitPayment,
      coconuts,
      riceKg,
      storeKeeperCharge,
      speakerOperatorCharge,
      speakerHireCharge,
    ] = await Promise.all([
      getSettingValue('REGULAR_FUNERAL_BENEFIT_PAYMENT', null, DEFAULT_FUNERAL_BENEFIT_SETTINGS.REGULAR_FUNERAL_BENEFIT_PAYMENT),
      getSettingValue('FUNERAL_BENEFIT_COCONUTS', null, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_COCONUTS),
      getSettingValue('FUNERAL_BENEFIT_RICE_KG', null, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_RICE_KG),
      getSettingValue('FUNERAL_STORE_KEEPER_CHARGE', null, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_STORE_KEEPER_CHARGE),
      getSettingValue('FUNERAL_SPEAKER_OPERATOR_CHARGE', null, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_OPERATOR_CHARGE),
      getSettingValue('FUNERAL_SPEAKER_HIRE_CHARGE', null, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_HIRE_CHARGE),
    ]);

    return {
      regularBenefitPayment: toNonNegativeNumber(regularBenefitPayment, DEFAULT_FUNERAL_BENEFIT_SETTINGS.REGULAR_FUNERAL_BENEFIT_PAYMENT),
      coconuts: toNonNegativeNumber(coconuts, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_COCONUTS),
      riceKg: toNonNegativeNumber(riceKg, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_RICE_KG),
      storeKeeperCharge: toNonNegativeNumber(storeKeeperCharge, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_STORE_KEEPER_CHARGE),
      speakerOperatorCharge: toNonNegativeNumber(speakerOperatorCharge, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_OPERATOR_CHARGE),
      speakerHireCharge: toNonNegativeNumber(speakerHireCharge, DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_HIRE_CHARGE),
    };
  } catch (error) {
    return {
      regularBenefitPayment: DEFAULT_FUNERAL_BENEFIT_SETTINGS.REGULAR_FUNERAL_BENEFIT_PAYMENT,
      coconuts: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_COCONUTS,
      riceKg: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_BENEFIT_RICE_KG,
      storeKeeperCharge: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_STORE_KEEPER_CHARGE,
      speakerOperatorCharge: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_OPERATOR_CHARGE,
      speakerHireCharge: DEFAULT_FUNERAL_BENEFIT_SETTINGS.FUNERAL_SPEAKER_HIRE_CHARGE,
    };
  }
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
// targetYearOrDate may be a calendar year (with optional 1-based targetMonth) OR a Date/date-string.
const isMemberExempt = (
  member,
  exemptKeys = [],
  exemptOfficerData = null,
  targetYearOrDate = new Date().getFullYear(),
  targetMonth = null
) => {
  if (!member) return false;
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;

  if (targetYearOrDate instanceof Date) {
    const valid = !Number.isNaN(targetYearOrDate.getTime());
    const d = valid ? targetYearOrDate : now;
    year = d.getFullYear();
    month = d.getMonth() + 1;
  } else if (
    typeof targetYearOrDate === "string" &&
    targetYearOrDate.trim() !== "" &&
    !/^\d{4}$/.test(targetYearOrDate.trim())
  ) {
    const parsed = new Date(targetYearOrDate);
    const d = !Number.isNaN(parsed.getTime()) ? parsed : now;
    year = d.getFullYear();
    month = d.getMonth() + 1;
  } else {
    year = Number(targetYearOrDate) || now.getFullYear();
    const parsedMonth = Number(targetMonth);
    month =
      Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
        ? parsedMonth
        : year === now.getFullYear()
        ? now.getMonth() + 1
        : 12;
  }

  if (exemptKeys.includes('paid-free') && isMemberPaidFreeForYear(member, year)) {
    return true;
  }
  const effectiveStatus = getStatusForMonth(member, year, month);
  if (effectiveStatus && effectiveStatus !== 'paid-free' && exemptKeys.includes(effectiveStatus)) {
    return true;
  }
  if (exemptOfficerData) {
    if (exemptOfficerData.exemptOfficerMemberIds.includes(member.member_id)) {
      return true;
    }
    if (
      !exemptOfficerData.hasAdminDoc &&
      Array.isArray(member.roles) &&
      member.roles.some((r) => exemptOfficerData.exemptOfficerRoles.includes(r))
    ) {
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

// Parse positive integer setting safely with fallback
const toPositiveInt = (val, fallback) => {
  const num = parseInt(val, 10);
  return Number.isInteger(num) && num >= 1 ? num : fallback;
};

// Parse non-negative number setting safely with fallback (supports percentages like 2.5 or 0)
const toNonNegativeNumber = (val, fallback) => {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
};

// Fetch all loan-specific settings (interest/penalty rates, duration, blacklisting, suspension, guarantor limit)
const getLoanSettings = async () => {
  try {
    const [
      monthlyInterestRate,
      penaltyInterestRate,
      loanMaxDurationMonths,
      loanOverdueBanMonths,
      loanBorrowerMonths,
      loanGuarantorMonths,
      loanMaxGuaranteesPerMember,
    ] = await Promise.all([
      getSettingValue('LOAN_MONTHLY_INTEREST_RATE', null, DEFAULT_LOAN_SETTINGS.LOAN_MONTHLY_INTEREST_RATE),
      getSettingValue('LOAN_PENALTY_INTEREST_RATE', null, DEFAULT_LOAN_SETTINGS.LOAN_PENALTY_INTEREST_RATE),
      getSettingValue('LOAN_MAX_DURATION_MONTHS', null, DEFAULT_LOAN_SETTINGS.LOAN_MAX_DURATION_MONTHS),
      getSettingValue('LOAN_OVERDUE_BAN_MONTHS', null, DEFAULT_LOAN_SETTINGS.LOAN_OVERDUE_BAN_MONTHS),
      getSettingValue('LOAN_SUSPEND_BORROWER_MONTHS', null, DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS),
      getSettingValue('LOAN_SUSPEND_GUARANTOR_MONTHS', null, DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS),
      getSettingValue('LOAN_MAX_GUARANTEES_PER_MEMBER', null, DEFAULT_LOAN_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER),
    ]);

    return {
      loanMonthlyInterestRate: toNonNegativeNumber(
        monthlyInterestRate,
        DEFAULT_LOAN_SETTINGS.LOAN_MONTHLY_INTEREST_RATE
      ),
      loanPenaltyInterestRate: toNonNegativeNumber(
        penaltyInterestRate,
        DEFAULT_LOAN_SETTINGS.LOAN_PENALTY_INTEREST_RATE
      ),
      loanMaxDurationMonths: toPositiveInt(
        loanMaxDurationMonths,
        DEFAULT_LOAN_SETTINGS.LOAN_MAX_DURATION_MONTHS
      ),
      loanOverdueBanMonths: toPositiveInt(
        loanOverdueBanMonths,
        DEFAULT_LOAN_SETTINGS.LOAN_OVERDUE_BAN_MONTHS
      ),
      loanSuspendBorrowerMonths: toPositiveInt(
        loanBorrowerMonths,
        DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS
      ),
      loanSuspendGuarantorMonths: toPositiveInt(
        loanGuarantorMonths,
        DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS
      ),
      loanMaxGuaranteesPerMember: toPositiveInt(
        loanMaxGuaranteesPerMember,
        DEFAULT_LOAN_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER
      ),
    };
  } catch (error) {
    return {
      loanMonthlyInterestRate: DEFAULT_LOAN_SETTINGS.LOAN_MONTHLY_INTEREST_RATE,
      loanPenaltyInterestRate: DEFAULT_LOAN_SETTINGS.LOAN_PENALTY_INTEREST_RATE,
      loanMaxDurationMonths: DEFAULT_LOAN_SETTINGS.LOAN_MAX_DURATION_MONTHS,
      loanOverdueBanMonths: DEFAULT_LOAN_SETTINGS.LOAN_OVERDUE_BAN_MONTHS,
      loanSuspendBorrowerMonths: DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS,
      loanSuspendGuarantorMonths: DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS,
      loanMaxGuaranteesPerMember: DEFAULT_LOAN_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER,
    };
  }
};

// Fetch constitution-based suspension & termination thresholds along with loan settings
const getMembershipRuleSettings = async () => {
  try {
    const [
      suspendAbsents,
      terminateExtraAbsents,
      arrearsMultiplier,
      joiningGraceMeetings,
      loanSettings,
    ] = await Promise.all([
      getSettingValue('SUSPEND_CONSECUTIVE_MEETING_ABSENTS', null, DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_CONSECUTIVE_MEETING_ABSENTS),
      getSettingValue('TERMINATE_ADDITIONAL_MEETING_ABSENTS', null, DEFAULT_MEMBERSHIP_RULE_SETTINGS.TERMINATE_ADDITIONAL_MEETING_ABSENTS),
      getSettingValue('SUSPEND_ARREARS_MONTHLY_MULTIPLIER', null, DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_ARREARS_MONTHLY_MULTIPLIER),
      getSettingValue('JOINING_FEE_GRACE_MEETINGS', null, DEFAULT_MEMBERSHIP_RULE_SETTINGS.JOINING_FEE_GRACE_MEETINGS),
      getLoanSettings(),
    ]);

    return {
      suspendConsecutiveMeetingAbsents: toPositiveInt(
        suspendAbsents,
        DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_CONSECUTIVE_MEETING_ABSENTS
      ),
      terminateAdditionalMeetingAbsents: toPositiveInt(
        terminateExtraAbsents,
        DEFAULT_MEMBERSHIP_RULE_SETTINGS.TERMINATE_ADDITIONAL_MEETING_ABSENTS
      ),
      suspendArrearsMonthlyMultiplier: toPositiveInt(
        arrearsMultiplier,
        DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_ARREARS_MONTHLY_MULTIPLIER
      ),
      joiningFeeGraceMeetings: toPositiveInt(
        joiningGraceMeetings,
        DEFAULT_MEMBERSHIP_RULE_SETTINGS.JOINING_FEE_GRACE_MEETINGS
      ),
      ...loanSettings,
    };
  } catch (error) {
    return {
      suspendConsecutiveMeetingAbsents: DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_CONSECUTIVE_MEETING_ABSENTS,
      terminateAdditionalMeetingAbsents: DEFAULT_MEMBERSHIP_RULE_SETTINGS.TERMINATE_ADDITIONAL_MEETING_ABSENTS,
      suspendArrearsMonthlyMultiplier: DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_ARREARS_MONTHLY_MULTIPLIER,
      joiningFeeGraceMeetings: DEFAULT_MEMBERSHIP_RULE_SETTINGS.JOINING_FEE_GRACE_MEETINGS,
      loanMonthlyInterestRate: DEFAULT_LOAN_SETTINGS.LOAN_MONTHLY_INTEREST_RATE,
      loanPenaltyInterestRate: DEFAULT_LOAN_SETTINGS.LOAN_PENALTY_INTEREST_RATE,
      loanMaxDurationMonths: DEFAULT_LOAN_SETTINGS.LOAN_MAX_DURATION_MONTHS,
      loanOverdueBanMonths: DEFAULT_LOAN_SETTINGS.LOAN_OVERDUE_BAN_MONTHS,
      loanSuspendBorrowerMonths: DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS,
      loanSuspendGuarantorMonths: DEFAULT_LOAN_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS,
      loanMaxGuaranteesPerMember: DEFAULT_LOAN_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER,
    };
  }
};

const parseValidDateValue = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  }
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const hasContinuingMembershipAfterDeath = (member) => {
  if (!member) return false;
  if (member.nominalMember?.name && String(member.nominalMember.name).trim()) {
    return true;
  }
  const dependents = Array.isArray(member.dependents) ? member.dependents : [];
  return dependents.some((dep) => {
    if (!dep) return false;
    const isPopulatedDoc =
      typeof dep === 'object' &&
      (Object.prototype.hasOwnProperty.call(dep, 'dateOfDeath') ||
        Object.prototype.hasOwnProperty.call(dep, 'name') ||
        Object.prototype.hasOwnProperty.call(dep, 'relationship'));
    if (isPopulatedDoc) {
      return !parseValidDateValue(dep.dateOfDeath);
    }
    return true;
  });
};

// Evaluate live membership standing ('active' | 'suspended' | 'terminated') against
// constitution rules without mutating persisted member.status.
const evaluateMembershipStanding = ({
  member,
  isMeetingExempt = false,
  currentMonthlyRate = 300,
  dueWithoutLoan = 0,
  currentFineDue = 0,
  totalFinePaidAllTime = 0,
  meetingDates = [],
  borrowerLoan = null,
  guarantorOverdueLoans = [],
  rules = null,
}) => {
  const cfg = rules || {
    suspendConsecutiveMeetingAbsents: DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_CONSECUTIVE_MEETING_ABSENTS,
    terminateAdditionalMeetingAbsents: DEFAULT_MEMBERSHIP_RULE_SETTINGS.TERMINATE_ADDITIONAL_MEETING_ABSENTS,
    suspendArrearsMonthlyMultiplier: DEFAULT_MEMBERSHIP_RULE_SETTINGS.SUSPEND_ARREARS_MONTHLY_MULTIPLIER,
    joiningFeeGraceMeetings: DEFAULT_MEMBERSHIP_RULE_SETTINGS.JOINING_FEE_GRACE_MEETINGS,
    loanSuspendBorrowerMonths: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS,
    loanSuspendGuarantorMonths: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS,
    loanMaxDurationMonths: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_DURATION_MONTHS,
    loanOverdueBanMonths: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_OVERDUE_BAN_MONTHS,
    loanMaxGuaranteesPerMember: DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_GUARANTEES_PER_MEMBER,
  };

  const reasons = [];
  if (!member) {
    return { standing: 'active', isTerminated: false, isSuspended: false, reasons };
  }

  // 1. Persisted manual termination / suspension status (evaluated for current calendar month)
  const nowDate = new Date();
  const activeMemberStatus = getStatusForMonth(
    member,
    nowDate.getFullYear(),
    nowDate.getMonth() + 1
  );
  const deactivatedDate = parseValidDateValue(member.deactivated_at);
  const deathDate = parseValidDateValue(member.dateOfDeath);
  const isTerminatedByDeath =
    Boolean(deathDate) && !hasContinuingMembershipAfterDeath(member);

  if (activeMemberStatus === 'canceled') {
    reasons.push({
      severity: 'terminated',
      code: 'manual-canceled',
      text: 'සාමාජිකත්වය අවලංගු කර ඇත',
    });
  } else if (deactivatedDate || isTerminatedByDeath) {
    reasons.push({
      severity: 'terminated',
      code: 'deactivated',
      text: isTerminatedByDeath
        ? 'සාමාජිකයා මියගොස් ඇත'
        : 'සාමාජිකත්වය අක්‍රීය / අහෝසි කර ඇත',
    });
  } else if (activeMemberStatus === 'suspended') {
    reasons.push({
      severity: 'suspended',
      code: 'manual-suspended',
      text: 'සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇත',
    });
  }

  // 2. Consecutive meeting absences (exempt members cannot be penalized for attendance)
  if (!isMeetingExempt) {
    const absents = Number(member.meetingAbsents || 0);
    const suspendAt = cfg.suspendConsecutiveMeetingAbsents;
    const terminateAt = suspendAt + cfg.terminateAdditionalMeetingAbsents;
    if (absents >= terminateAt) {
      reasons.push({
        severity: 'terminated',
        code: 'meeting-absents-terminated',
        text: `එක දිගට මහා සභා වාර ${absents} කට නොපැමිණීම (අත්හිටුවීමෙන් පසු වාර ${cfg.terminateAdditionalMeetingAbsents} ක් තුළ සක්‍රීය නොකිරීම)`,
      });
    } else if (absents >= suspendAt) {
      reasons.push({
        severity: 'suspended',
        code: 'meeting-absents-suspended',
        text: `එක දිගට මහා සභා වාර ${absents} කට සහභාගි නොවීම (සීමාව: වාර ${suspendAt})`,
      });
    }
  }

  // 3. Unpaid joining fee beyond grace meetings
  const joiningFine = (member.fines || []).find((f) => f.eventType === 'joining-fee');
  const joiningFeeAmount = Number(joiningFine?.amount || member.joiningFee || 0);
  const unpaidJoiningFee =
    joiningFeeAmount > 0
      ? Math.max(0, joiningFeeAmount - Number(totalFinePaidAllTime || 0))
      : 0;
  let meetingsSinceJoining = 0;
  const joinAnchorRaw = joiningFine?.date || member.joined_date;
  if (joiningFeeAmount > 0 && joinAnchorRaw && Array.isArray(meetingDates)) {
    const anchorTime = new Date(joinAnchorRaw).getTime();
    if (!Number.isNaN(anchorTime)) {
      meetingsSinceJoining = meetingDates.filter((d) => {
        const t = d ? new Date(d).getTime() : NaN;
        return !Number.isNaN(t) && t > anchorTime;
      }).length;
    }
  }

  if (
    joiningFeeAmount > 0 &&
    unpaidJoiningFee > 0 &&
    Number(currentFineDue || 0) > 0 &&
    meetingsSinceJoining >= cfg.joiningFeeGraceMeetings
  ) {
    reasons.push({
      severity: 'terminated',
      code: 'joining-fee-unpaid',
      text: `සාමාජිකත්වය ලබා මහා සභාවාර ${cfg.joiningFeeGraceMeetings} ක් අවසන් වන තුරුත් ඇතුළත් වීමේ ගාස්තුව ගෙවා අවසන් නොකිරීම (මහා සභා ${meetingsSinceJoining} ක් ගතවී ඇත)`,
    });
  }

  // 4. Total arrears exceeding (multiplier × currentMonthlyRate)
  const inJoiningGrace =
    joiningFeeAmount > 0 &&
    unpaidJoiningFee > 0 &&
    meetingsSinceJoining < cfg.joiningFeeGraceMeetings;
  const effectiveArrears = inJoiningGrace
    ? Number(dueWithoutLoan || 0) - Math.min(unpaidJoiningFee, Math.max(0, Number(currentFineDue || 0)))
    : Number(dueWithoutLoan || 0);
  const arrearsLimit = Number(currentMonthlyRate || 300) * cfg.suspendArrearsMonthlyMultiplier;
  if (effectiveArrears > arrearsLimit) {
    reasons.push({
      severity: 'suspended',
      code: 'arrears-limit',
      text: `මුළු හිඟ මුදල (රු. ${Math.round(effectiveArrears).toLocaleString()}) මාසික සාමාජික ගාස්තුව මෙන් ${cfg.suspendArrearsMonthlyMultiplier} ගුණය (රු. ${Math.round(arrearsLimit).toLocaleString()}) ඉක්මවා ඇත`,
    });
  }

  // 5. Borrower loan unpaid interest threshold (>= 3 months)
  if (borrowerLoan && Number(borrowerLoan.unpaidMonths || 0) >= cfg.loanSuspendBorrowerMonths) {
    reasons.push({
      severity: 'suspended',
      code: 'loan-borrower-overdue',
      text: `ණය අංක ${borrowerLoan.loanNumber || ''} සඳහා මාස ${borrowerLoan.unpaidMonths} ක් පොලිය ගෙවා නොමැත (සීමාව: මාස ${cfg.loanSuspendBorrowerMonths}+)`,
    });
  }

  // 6. Guarantor of overdue loan threshold (>= 6 months)
  (guarantorOverdueLoans || []).forEach((gl) => {
    if (Number(gl?.unpaidMonths || 0) >= cfg.loanSuspendGuarantorMonths) {
      reasons.push({
        severity: 'suspended',
        code: 'loan-guarantor-overdue',
        text: `ඇප වූ සාමාජික #${gl.borrowerMemberId || ''} (${gl.borrowerName || ''}) ණය අංක ${gl.loanNumber || ''} සඳහා මාස ${gl.unpaidMonths} ක් පොලිය ගෙවා නොමැත (සීමාව: මාස ${cfg.loanSuspendGuarantorMonths}+)`,
      });
    }
  });

  // Sort terminated reasons first
  reasons.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'terminated' ? -1 : 1;
  });

  const isTerminated = reasons.some((r) => r.severity === 'terminated');
  const isSuspended = !isTerminated && reasons.some((r) => r.severity === 'suspended');

  return {
    standing: isTerminated ? 'terminated' : isSuspended ? 'suspended' : 'active',
    isTerminated,
    isSuspended,
    reasons,
  };
};

// Compute the billing cycle end date ("paid-through" date) covered by the last interest payment.
// When no payment has been made yet, the anchor is loanDate itself.
const computeLoanPaidThroughDate = (
  loanDate,
  lastInterestPaymentDate = null
) => {
  if (!loanDate) return null;
  const loanDateObj = new Date(loanDate);
  if (Number.isNaN(loanDateObj.getTime())) return null;

  const loanStart = new Date(
    loanDateObj.getFullYear(),
    loanDateObj.getMonth(),
    loanDateObj.getDate()
  );

  if (!lastInterestPaymentDate) {
    return loanStart;
  }

  const lastIntPayDateObj = new Date(lastInterestPaymentDate);
  if (Number.isNaN(lastIntPayDateObj.getTime())) {
    return loanStart;
  }

  let lastPaymentMonths =
    (lastIntPayDateObj.getFullYear() - loanStart.getFullYear()) * 12 +
    (lastIntPayDateObj.getMonth() - loanStart.getMonth());
  if (lastIntPayDateObj.getDate() - loanStart.getDate() > 0) {
    lastPaymentMonths += 1;
  }
  lastPaymentMonths = Math.max(0, lastPaymentMonths);

  return addCalendarMonths(loanStart, lastPaymentMonths);
};

// Compute completed full calendar months unpaid since the paid-through billing cycle date
// (or loanDate when no interest payment exists yet) for suspension / overdue tracking.
const computeLoanUnpaidInterestMonths = (
  loanDate,
  lastInterestPaymentDate = null,
  asOfDate = new Date()
) => {
  const paidThroughDate = computeLoanPaidThroughDate(
    loanDate,
    lastInterestPaymentDate
  );
  if (!paidThroughDate) return 0;
  return computeElapsedMonths(paidThroughDate, asOfDate);
};

// Compute DST-safe difference in local calendar days (to - from).
const diffCalendarDays = (fromDate, toDate) => {
  if (!fromDate || !toDate) return null;
  const from = new Date(fromDate);
  const to = new Date(toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / 86400000);
};

// Evaluate loan temporary suspension flags and remaining day countdowns for borrower and guarantors.
const evaluateLoanSuspension = ({
  loan,
  unpaidInterestMonths = 0,
  lastInterestPaymentDate = null,
  asOfDate = new Date(),
  rules = null,
}) => {
  const borrowerThresholdMonths =
    rules?.loanSuspendBorrowerMonths ??
    DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_BORROWER_MONTHS;
  const guarantorThresholdMonths =
    rules?.loanSuspendGuarantorMonths ??
    DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS;

  const months = Number(unpaidInterestMonths || 0);
  const borrowerSuspended = months >= borrowerThresholdMonths;
  const guarantorsSuspended = months >= guarantorThresholdMonths;
  const affectedMembers = [];

  if (borrowerSuspended && loan?.memberId) {
    affectedMembers.push({
      role: 'borrower',
      member_id: loan.memberId.member_id,
      name: loan.memberId.name,
    });
  }
  if (guarantorsSuspended) {
    [
      ['guarantor1', loan?.guarantor1Id],
      ['guarantor2', loan?.guarantor2Id],
    ].forEach(([role, g]) => {
      if (g && (g.member_id || g.name)) {
        affectedMembers.push({
          role,
          member_id: g.member_id,
          name: g.name,
        });
      }
    });
  }

  const paidThroughDate = computeLoanPaidThroughDate(
    loan?.loanDate,
    lastInterestPaymentDate
  );
  const borrowerSuspendDate = paidThroughDate
    ? addCalendarMonths(paidThroughDate, borrowerThresholdMonths)
    : null;
  const guarantorSuspendDate = paidThroughDate
    ? addCalendarMonths(paidThroughDate, guarantorThresholdMonths)
    : null;

  const rawBorrowerDays = borrowerSuspendDate
    ? diffCalendarDays(asOfDate, borrowerSuspendDate)
    : null;
  const rawGuarantorDays = guarantorSuspendDate
    ? diffCalendarDays(asOfDate, guarantorSuspendDate)
    : null;

  const daysUntilBorrowerSuspend = borrowerSuspended
    ? 0
    : rawBorrowerDays !== null
    ? Math.max(0, rawBorrowerDays)
    : null;
  const daysUntilGuarantorSuspend = guarantorsSuspended
    ? 0
    : rawGuarantorDays !== null
    ? Math.max(0, rawGuarantorDays)
    : null;

  return {
    unpaidInterestMonths: months,
    borrowerSuspended,
    guarantorsSuspended,
    borrowerThresholdMonths,
    guarantorThresholdMonths,
    lastInterestPaymentDate: lastInterestPaymentDate || null,
    paidThroughDate,
    borrowerSuspendDate,
    guarantorSuspendDate,
    daysUntilBorrowerSuspend,
    daysUntilGuarantorSuspend,
    affectedMembers,
  };
};

// Fetch active loans where a member is guarantor and unpaid interest reaches guarantor threshold.
const findGuarantorOverdueSuspensions = async ({
  memberObjectId,
  LoanModel,
  LoanInterestPaymentModel,
  rules,
  asOfDate = new Date(),
}) => {
  if (!memberObjectId) return [];
  const guarantorThresholdMonths =
    rules?.loanSuspendGuarantorMonths ??
    DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_SUSPEND_GUARANTOR_MONTHS;

  const guaranteedLoans = await LoanModel.find({
    loanRemainingAmount: { $gt: 0 },
    $or: [{ guarantor1Id: memberObjectId }, { guarantor2Id: memberObjectId }],
  })
    .select('_id memberId loanNumber loanDate loanRemainingAmount')
    .populate('memberId', 'member_id name')
    .lean();

  if (!guaranteedLoans.length) return [];

  const results = await Promise.all(
    guaranteedLoans.map(async (gLoan) => {
      const lastGInt = await LoanInterestPaymentModel.findOne({ loanId: gLoan._id })
        .sort({ date: -1 })
        .select('date')
        .lean();
      const unpaidInterestMonths = computeLoanUnpaidInterestMonths(
        gLoan.loanDate,
        lastGInt?.date,
        asOfDate
      );
      if (unpaidInterestMonths < guarantorThresholdMonths) return null;
      return {
        loanNumber: gLoan.loanNumber,
        borrowerMemberId: gLoan.memberId?.member_id,
        borrowerName: gLoan.memberId?.name,
        unpaidInterestMonths,
        thresholdMonths: guarantorThresholdMonths,
      };
    })
  );

  return results.filter(Boolean);
};

// Compute total loan duration in months using the same calendar + day-of-month rollover rule.
const computeLoanDurationMonths = (loanDate, endDate = new Date()) => {
  if (!loanDate || !endDate) return 0;
  const start = new Date(loanDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 0;
  }
  let months =
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth());
  if (end.getDate() - start.getDate() > 0) {
    months += 1;
  }
  return Math.max(months, 0);
};

// Add calendar months safely, clamping day-of-month to the target month's last day.
const addCalendarMonths = (date, months) => {
  const src = new Date(date);
  if (Number.isNaN(src.getTime())) return null;
  const count = Number(months || 0);
  const rawMonthIndex = src.getMonth() + count;
  const targetYear = src.getFullYear() + Math.floor(rawMonthIndex / 12);
  const targetMonth = ((rawMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(src.getDate(), lastDayOfTargetMonth));
};

// Check whether a member has a settled loan whose duration exceeded maxDurationMonths
// and is still within the post-settlement new-loan ban period.
const findLoanOverdueBan = async ({
  memberObjectId,
  LoanModel,
  LoanPrinciplePaymentModel,
  LoanInterestPaymentModel,
  rules,
  asOfDate = new Date(),
}) => {
  if (!memberObjectId) return null;
  const maxDurationMonths =
    rules?.loanMaxDurationMonths ?? DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_MAX_DURATION_MONTHS;
  const banMonths =
    rules?.loanOverdueBanMonths ?? DEFAULT_MEMBERSHIP_RULE_SETTINGS.LOAN_OVERDUE_BAN_MONTHS;

  const settledLoans = await LoanModel.find({
    memberId: memberObjectId,
    loanRemainingAmount: { $lte: 0 },
  })
    .select('_id loanNumber loanDate settlementDate updatedAt loanAmount')
    .lean();

  if (!settledLoans.length) return null;

  const asOf = new Date(asOfDate);
  const effectiveAsOf = Number.isNaN(asOf.getTime()) ? new Date() : asOf;
  const asOfDay = new Date(
    effectiveAsOf.getFullYear(),
    effectiveAsOf.getMonth(),
    effectiveAsOf.getDate()
  );

  let activeBan = null;

  await Promise.all(
    settledLoans.map(async (loan) => {
      if (!loan?.loanDate) return;
      let effectiveSettlementDate = loan.settlementDate ? new Date(loan.settlementDate) : null;
      if (!effectiveSettlementDate || Number.isNaN(effectiveSettlementDate.getTime())) {
        const lastPrinciple = await LoanPrinciplePaymentModel.findOne({ loanId: loan._id })
          .sort({ date: -1 })
          .select('date')
          .lean();
        if (lastPrinciple?.date) {
          effectiveSettlementDate = new Date(lastPrinciple.date);
        }
      }
      if (!effectiveSettlementDate || Number.isNaN(effectiveSettlementDate.getTime())) {
        const lastInterest = await LoanInterestPaymentModel.findOne({ loanId: loan._id })
          .sort({ date: -1 })
          .select('date')
          .lean();
        if (lastInterest?.date) {
          effectiveSettlementDate = new Date(lastInterest.date);
        }
      }
      if (!effectiveSettlementDate || Number.isNaN(effectiveSettlementDate.getTime())) {
        effectiveSettlementDate = loan.updatedAt ? new Date(loan.updatedAt) : null;
      }
      if (!effectiveSettlementDate || Number.isNaN(effectiveSettlementDate.getTime())) return;

      const durationMonths = computeLoanDurationMonths(loan.loanDate, effectiveSettlementDate);
      if (durationMonths <= maxDurationMonths) return;

      const banUntil = addCalendarMonths(effectiveSettlementDate, banMonths);
      if (!banUntil || Number.isNaN(banUntil.getTime())) return;

      const banUntilDay = new Date(
        banUntil.getFullYear(),
        banUntil.getMonth(),
        banUntil.getDate()
      );
      if (asOfDay < banUntilDay) {
        if (!activeBan || banUntil > activeBan.banUntil) {
          activeBan = {
            isBanned: true,
            loanNumber: loan.loanNumber,
            loanDate: loan.loanDate,
            settlementDate: effectiveSettlementDate,
            durationMonths,
            maxDurationMonths,
            banMonths,
            banUntil,
          };
        }
      }
    })
  );

  return activeBan;
};

// Shared loan interest, penalty interest, and monthly installment calculator using System Settings
const calculateLoanInterest = ({
  loanDate,
  loanAmount,
  remainingAmount,
  lastIntPaymentDate,
  paymentDate,
  loanSettings = null,
}) => {
  if (!loanDate || !loanAmount || !remainingAmount || !paymentDate) {
    return { int: 0, penInt: 0, installment: 0, interestUnpaidMonths: 0, overdueUnpaidMonths: 0 };
  }

  const loanDateObj = new Date(loanDate);
  const lastIntPayDateObj = new Date(lastIntPaymentDate || loanDate);
  const currentDate = new Date(paymentDate);

  const monthlyInterestRate =
    toNonNegativeNumber(
      loanSettings?.loanMonthlyInterestRate,
      DEFAULT_LOAN_SETTINGS.LOAN_MONTHLY_INTEREST_RATE
    ) / 100;
  const penaltyInterestRate =
    toNonNegativeNumber(
      loanSettings?.loanPenaltyInterestRate,
      DEFAULT_LOAN_SETTINGS.LOAN_PENALTY_INTEREST_RATE
    ) / 100;
  const loanPeriodMonths = toPositiveInt(
    loanSettings?.loanMaxDurationMonths,
    DEFAULT_LOAN_SETTINGS.LOAN_MAX_DURATION_MONTHS
  );

  let totalMonths =
    (currentDate.getFullYear() - loanDateObj.getFullYear()) * 12 +
    (currentDate.getMonth() - loanDateObj.getMonth());
  if (currentDate.getDate() - loanDateObj.getDate() > 0) {
    totalMonths += 1;
  }

  let loanInstallment = 0;
  const monthlyPrincipal = loanAmount / loanPeriodMonths;
  const principleShouldPay = monthlyPrincipal * totalMonths;
  const totalPrinciplePaid = loanAmount - remainingAmount;
  if (totalPrinciplePaid >= principleShouldPay) {
    loanInstallment = 0;
  } else if (totalMonths <= loanPeriodMonths) {
    loanInstallment = totalMonths * monthlyPrincipal - totalPrinciplePaid;
  } else {
    loanInstallment = remainingAmount;
  }

  let lastPaymentMonths =
    (lastIntPayDateObj.getFullYear() - loanDateObj.getFullYear()) * 12 +
    (lastIntPayDateObj.getMonth() - loanDateObj.getMonth());
  if (lastIntPayDateObj.getDate() - loanDateObj.getDate() > 0) {
    lastPaymentMonths += 1;
  }

  const interestUnpaidMonths = Math.max(totalMonths - lastPaymentMonths, 0);
  const overdueUnpaidMonths = computeLoanUnpaidInterestMonths(
    loanDate,
    lastIntPaymentDate,
    paymentDate
  );
  let penaltyMonths = 0;
  if (totalMonths > loanPeriodMonths) {
    const dueMonths = totalMonths - loanPeriodMonths;
    penaltyMonths = interestUnpaidMonths > dueMonths ? dueMonths : interestUnpaidMonths;
  }

  const interest = remainingAmount * interestUnpaidMonths * monthlyInterestRate;
  const penaltyInterest = remainingAmount * penaltyMonths * penaltyInterestRate;

  return {
    int: Math.round(interest),
    penInt: Math.round(penaltyInterest),
    installment: Math.round(loanInstallment + interest + penaltyInterest),
    interestUnpaidMonths,
    overdueUnpaidMonths,
  };
};

module.exports = {
  OFFICER_ADMIN_FIELD_MAP,
  ALLOWED_EXEMPTION_STATUSES,
  DEFAULT_EXEMPTION_SETTINGS,
  DEFAULT_JOINING_FEE_SETTINGS,
  DEFAULT_PAID_FREE_ANNUAL_FEE,
  DEFAULT_EXTRA_DONATION_AMOUNT,
  DEFAULT_FUNERAL_BENEFIT_SETTINGS,
  DEFAULT_LOAN_SETTINGS,
  DEFAULT_MEMBERSHIP_RULE_SETTINGS,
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
  getExtraDonationAmount,
  getFuneralBenefitSettings,
  getLoanSettings,
  getMembershipRuleSettings,
  evaluateMembershipStanding,
  computeLoanPaidThroughDate,
  computeLoanUnpaidInterestMonths,
  computeLoanDurationMonths,
  addCalendarMonths,
  findLoanOverdueBan,
  evaluateLoanSuspension,
  findGuarantorOverdueSuspensions,
  calculateLoanInterest,
  calculateJoiningFee,
};
