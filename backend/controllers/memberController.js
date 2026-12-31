// const mongoose = require("mongoose");

// Import required modules
const jwt = require("jsonwebtoken"); // For decoding and verifying JWT tokens
const bcrypt = require("bcrypt");
const Member = require("../models/Member"); // Import the Member model
const { getDisplayMemberName, isNominalDisplayMember } = require("../utils/memberNameHelper");
const Dependant = require("../models/Dependent"); // Import the Member model
const { Admin, AdminUser } = require("../models/Admin");
const Loan = require("../models/Loan");
const LoanPrinciplePayment = require("../models/LoanPayment"); // Adjust the path to the Loan model if necessary
const LoanInterestPayment = require("../models/LoanInterestPayment"); // Adjust the path to the Loan model if necessary
const PenaltyIntPayment = require("../models/LoanPenaltyIntPayment");
const MembershipPayment = require("../models/MembershipPayment");
const FinePayment = require("../models/FinePayment");
const Funeral = require("../models/Funeral");
const Meeting = require("../models/Meeting");
const CommonWork = require("../models/CommonWork");
const SystemSettings = require("../models/SystemSettings");
const {
  getExemptionSettings,
  getExemptOfficerData,
  isMemberExempt,
  isMemberPaidFreeForYear,
  getJoiningFeeSettings,
  getPaidFreeAnnualFee,
  getLoanSettings,
  getMembershipRuleSettings,
  evaluateMembershipStanding,
  evaluateLoanSuspension,
  findGuarantorOverdueSuspensions,
  findLoanOverdueBan,
  calculateLoanInterest,
  calculateJoiningFee,
} = require("../utils/settingsHelper");
const {
  isSiblingRelationship,
  countLivingSiblings,
  getNextYearMonth,
  parseYearMonthString,
  getSiblingsCountForMonth,
  upsertSiblingsHistoryEntry,
  calculateYearlyMembershipCharge,
  getNextScheduledSiblingsChange,
} = require("../utils/siblingsHelper");
const {
  TRACKED_MEMBER_STATUSES,
  SPECIAL_MEMBER_STATUSES,
  normalizeStatusHistory,
  getStatusForMonth,
  getStatusForDate,
  upsertStatusHistoryEntry,
  setStatusForYear,
  clearStatusForYear,
  getNextScheduledStatusChange,
  getDefaultEffectiveYearMonthForStatus,
} = require("../utils/statusHelper");
const {
  getAdminForYear,
  getAdminByYearContext,
  getMemberOfficerHistory,
  parseYearParam,
} = require("../utils/adminHelper");

const normalizeOptionalNic = nic => {
  if (nic === null || nic === undefined) return undefined;
  const normalized = String(nic).trim();
  return !normalized || normalized.toLowerCase() === "null" ? undefined : normalized;
};

const parseReferenceDate = (rawDate) => {
  if (!rawDate) return new Date();
  const parsed = new Date(rawDate);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const VALID_DEPENDENT_ACTIONS = new Set([
  "added",
  "removed",
  "updated",
  "deceased",
  "transferred",
]);

function normalizeDependentHistory(rawList = []) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const item of rawList) {
    if (!item) continue;
    const action = String(item.action || "").trim();
    const dependentName = String(item.dependentName || "").trim();
    if (!VALID_DEPENDENT_ACTIONS.has(action) || !dependentName) continue;

    const entry = {
      action,
      dependentName,
      changedAt:
        item.changedAt && !Number.isNaN(new Date(item.changedAt).getTime())
          ? new Date(item.changedAt)
          : new Date(),
    };
    if (item.relationship && String(item.relationship).trim()) {
      entry.relationship = String(item.relationship).trim();
    }
    if (item.previousRelationship && String(item.previousRelationship).trim()) {
      entry.previousRelationship = String(item.previousRelationship).trim();
    }
    if (item.details && String(item.details).trim()) {
      entry.details = String(item.details).trim();
    }
    const ey = Number(item.effectiveYear);
    const em = Number(item.effectiveMonth);
    if (Number.isInteger(ey) && Number.isInteger(em) && em >= 1 && em <= 12) {
      entry.effectiveYear = ey;
      entry.effectiveMonth = em;
    }
    out.push(entry);
  }
  return out;
}

const VALID_MEMBERSHIP_EVENT_TYPES = new Set([
  "member-deceased",
  "transfer-after-death",
  "transfer-living",
  "nominal-membership",
  "deactivated",
  "reactivated",
  "other",
]);

function normalizeMembershipHistory(rawList = []) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const item of rawList) {
    if (!item) continue;
    const eventType = String(item.eventType || "").trim();
    if (!VALID_MEMBERSHIP_EVENT_TYPES.has(eventType)) continue;
    const dateVal =
      item.date && !Number.isNaN(new Date(item.date).getTime())
        ? new Date(item.date)
        : new Date();
    const entry = {
      eventType,
      date: dateVal,
      recordedAt:
        item.recordedAt && !Number.isNaN(new Date(item.recordedAt).getTime())
          ? new Date(item.recordedAt)
          : new Date(),
    };
    if (item.memberName && String(item.memberName).trim()) {
      entry.memberName = String(item.memberName).trim();
    }
    if (item.toName && String(item.toName).trim()) {
      entry.toName = String(item.toName).trim();
    }
    if (item.toRelationship && String(item.toRelationship).trim()) {
      entry.toRelationship = String(item.toRelationship).trim();
    }
    if (item.details && String(item.details).trim()) {
      entry.details = String(item.details).trim();
    }
    out.push(entry);
  }
  return out;
}

// Normalize paidFreeYears array: deduplicate by year (last entry wins) and sort ascending
function normalizePaidFreeYears(rawList, defaultFee = 15000) {
  if (!Array.isArray(rawList)) return [];
  const byYear = new Map();
  for (const item of rawList) {
    const year = parseInt(item?.year, 10);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) continue;
    const rawAmount = item?.amount;
    const parsedAmount =
      rawAmount !== undefined && rawAmount !== null && rawAmount !== ""
        ? Number(rawAmount)
        : defaultFee;
    const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : defaultFee;
    const recordedDate = item?.recordedDate ? new Date(item.recordedDate) : new Date();
    byYear.set(year, {
      year,
      amount,
      recordedDate: Number.isNaN(recordedDate.getTime()) ? new Date() : recordedDate,
    });
  }
  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
}

// Environment variable for JWT secret
const JWT_SECRET = process.env.JWT_SECRET;

//getting all info about member and dependents
async function getMembershipDetails(identifier, { byObjectId = false } = {}) {
  const query = byObjectId ? { _id: identifier } : { member_id: identifier };
  const member = await Member.findOne(query)
    .populate("dependents", "name relationship dateOfDeath isRepresentative") // Populate dependents with necessary fields
    .select(
      "_id member_id name mobile whatsApp dateOfDeath nominalMember dependents area status statusHistory paidFreeYears roles siblingsCount siblingsHistory dependentHistory due2023 deactivated_at joined_date membershipTransferredDate transferHistory membershipHistory meetingAbsents joiningFee fines isBlacklisted blacklistedUntil"
    );

  if (!member) {
    return;
  }
  return member;
}

//getting membership rate for a member
async function membershipRateForMember(siblingsCount, monthlyRate) {
  if (siblingsCount > 0) {
    return monthlyRate + monthlyRate * 0.3 * siblingsCount;
  } else {
    return monthlyRate;
  }
}

function parseValidDate(value) {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed.toLowerCase() === "null") return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const SPOUSE_RELATIONSHIPS = new Set(["බිරිඳ", "සැමියා"]);

function calculateAge(birthday, referenceDate = new Date()) {
  const birth = parseValidDate(birthday);
  if (!birth) return null;
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  let age = ref.getFullYear() - birth.getFullYear();
  const monthDiff = ref.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && ref.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

function validateRepresentativeSelection(dependentsList = []) {
  if (!Array.isArray(dependentsList) || dependentsList.length === 0) {
    return { valid: true };
  }
  const validDeps = dependentsList.filter(
    (d) => d && d.name && d.relationship && d.birthday
  );
  const selectedReps = validDeps.filter((d) => Boolean(d.isRepresentative));
  if (selectedReps.length > 1) {
    return {
      valid: false,
      error: "එක් යැපෙන්නෙකු පමණක් නියෝජිතයා ලෙස නම් කළ හැක (Only one dependent can be nominated as representative)",
    };
  }
  if (selectedReps.length === 0) {
    return { valid: true };
  }
  const chosen = selectedReps[0];
  if (parseValidDate(chosen.dateOfDeath)) {
    return {
      valid: false,
      error: "මියගිය යැපෙන්නෙකු නියෝජිතයා ලෙස නම් කළ නොහැක",
    };
  }
  const hasLivingSpouse = validDeps.some(
    (d) => !parseValidDate(d.dateOfDeath) && SPOUSE_RELATIONSHIPS.has(d.relationship)
  );
  if (hasLivingSpouse) {
    if (!SPOUSE_RELATIONSHIPS.has(chosen.relationship)) {
      return {
        valid: false,
        error: "කලත්‍රයා (බිරිඳ / සැමියා) සිටින විට නියෝජිතයා ලෙස නම් කළ හැක්කේ කලත්‍රයා පමණි",
      };
    }
    return { valid: true };
  }
  const age = calculateAge(chosen.birthday);
  if (age === null || age < 18 || age > 70) {
    return {
      valid: false,
      error: "කලත්‍රයා නොමැති විට නියෝජිතයාගේ වයස අවුරුදු 18 ත් 70 ත් අතර විය යුතුය",
    };
  }
  return { valid: true };
}

function getColomboYMD(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .split("-");
  return {
    year: Number(parts[0]),
    month: Number(parts[1]) - 1, // 0 = Jan ... 11 = Dec
    day: Number(parts[2]),
  };
}

// Resolve the effective membership end date from explicit deactivation or terminal death
// (death with no remaining living dependents).
function getMembershipEndDate(member) {
  if (!member) return null;
  const deactivatedDate = parseValidDate(member.deactivated_at);
  const deathDate = parseValidDate(member.dateOfDeath);

  let terminalDeathDate = null;
  if (deathDate) {
    const dependents = Array.isArray(member.dependents) ? member.dependents : [];
    const hasLivingDependents = dependents.some((dep) => {
      if (!dep) return false;
      const isPopulatedDoc =
        typeof dep === "object" &&
        (Object.prototype.hasOwnProperty.call(dep, "dateOfDeath") ||
          Object.prototype.hasOwnProperty.call(dep, "name") ||
          Object.prototype.hasOwnProperty.call(dep, "relationship"));
      if (isPopulatedDoc) {
        return !parseValidDate(dep.dateOfDeath);
      }
      return true;
    });
    if (!hasLivingDependents) {
      terminalDeathDate = deathDate;
    }
  }

  if (deactivatedDate && terminalDeathDate) {
    return deactivatedDate.getTime() <= terminalDeathDate.getTime()
      ? deactivatedDate
      : terminalDeathDate;
  }
  return deactivatedDate || terminalDeathDate || null;
}

// Resolve billable calendar month range [startMonthIndex, endMonthIndex) (0-based)
// for a calendar year, prorating from joined_date for genuine post-import members
// and capping at deactivated_at / terminal death endDate when set.
function getBillableMonthRangeForYear({
  year,
  currentYear = new Date().getFullYear(),
  currentMonth = new Date().getMonth(),
  joinedDate = null,
  hasPriorActivityBeforeJoin = false,
  endDate = null,
}) {
  const fullYearMonths = year === currentYear ? currentMonth : 12;
  let startMonthIndex = 0;
  let endMonthIndex = fullYearMonths;

  const parsedJoined = parseValidDate(joinedDate);
  if (parsedJoined && !hasPriorActivityBeforeJoin) {
    const joinYear = parsedJoined.getFullYear();
    const joinMonth = parsedJoined.getMonth(); // 0 = Jan ... 11 = Dec
    // All 2024-12 joined_date records are from the initial system import
    if (joinYear >= 2025) {
      if (year < joinYear) {
        startMonthIndex = 0;
        endMonthIndex = 0;
      } else if (year === joinYear) {
        startMonthIndex = Math.min(fullYearMonths, joinMonth);
        endMonthIndex = fullYearMonths;
      }
    }
  }

  const parsedEnd = parseValidDate(endDate);
  if (parsedEnd) {
    const { year: endYear, month: endMonth, day: endDay } = getColomboYMD(parsedEnd);
    if (year > endYear) {
      endMonthIndex = 0;
    } else if (year === endYear) {
      const cutoffMonths = endDay === 1 ? endMonth : endMonth + 1;
      endMonthIndex = Math.min(endMonthIndex, cutoffMonths);
    }
    startMonthIndex = Math.min(startMonthIndex, endMonthIndex);
  }

  return { startMonthIndex, endMonthIndex };
}

function getBillableMonthsForYear(params) {
  const { startMonthIndex, endMonthIndex } = getBillableMonthRangeForYear(params);
  return Math.max(0, endMonthIndex - startMonthIndex);
}

// Compute multi-year carry-forward membership & fine balances uniformly
// across single-member full details and society-wide due-list endpoints.
function computeYearlyCarryForward({
  siblingsCount = 0,
  siblingsHistory = [],
  isExemptFromMembership = false,
  isMonthExemptFn = null,
  opening2024Due = 0,
  paymentsByYear = {},
  finesByYear = {},
  rateByYear = new Map(),
  currentYear = new Date().getFullYear(),
  currentMonth = new Date().getMonth(),
  joinedDate = null,
  endDate = null,
  paidFreeYears = [],
}) {
  const paidFreeByYear = new Map();
  (paidFreeYears || []).forEach((entry) => {
    const yr = Number(entry?.year);
    if (Number.isInteger(yr)) {
      paidFreeByYear.set(yr, Number(entry?.amount || 0));
    }
  });
  const parsedJoined = joinedDate ? new Date(joinedDate) : null;
  const hasValidJoinedDate = Boolean(parsedJoined && !Number.isNaN(parsedJoined.getTime()));
  const joinYear = hasValidJoinedDate ? parsedJoined.getFullYear() : null;
  const existingActivityYears = [
    ...Object.keys(paymentsByYear || {}),
    ...Object.keys(finesByYear || {}),
  ];
  const hasPriorActivityBeforeJoin =
    hasValidJoinedDate &&
    (opening2024Due !== 0 ||
      existingActivityYears.some((y) => Number(y) < joinYear));
  const isPostSystemNewMember =
    hasValidJoinedDate && joinYear >= 2025 && !hasPriorActivityBeforeJoin;

  const parsedEnd = parseValidDate(endDate);
  const endYear = parsedEnd ? getColomboYMD(parsedEnd).year : null;

  const yearKeySet = new Set([
    ...Object.keys(paymentsByYear || {}),
    ...Object.keys(finesByYear || {}),
  ]);
  if (!parsedEnd || endYear >= currentYear) {
    yearKeySet.add(String(currentYear));
  }
  paidFreeByYear.forEach((_, yr) => {
    yearKeySet.add(String(yr));
  });
  if (opening2024Due !== 0) {
    yearKeySet.add("2024");
  }
  const ledgerStartYear = isPostSystemNewMember ? joinYear : 2024;
  const ledgerEndYear = parsedEnd ? Math.min(currentYear, endYear) : currentYear;
  if (ledgerStartYear <= ledgerEndYear) {
    for (let y = ledgerStartYear; y <= ledgerEndYear; y++) {
      yearKeySet.add(String(y));
    }
  }
  const allYearsAsc = Array.from(yearKeySet).sort((a, b) => Number(a) - Number(b));

  let carryMem = 0;
  let carryFine = 0;
  const yearlyCarryForward = {};

  for (const y of allYearsAsc) {
    const yi = parseInt(y, 10);
    const isPaidFreeYear = paidFreeByYear.has(yi);
    const monthlyBase = rateByYear.get(yi) ?? 0;
    const { startMonthIndex, endMonthIndex } = getBillableMonthRangeForYear({
      year: yi,
      currentYear,
      currentMonth,
      joinedDate,
      hasPriorActivityBeforeJoin,
      endDate,
    });

    let yearMemberRate = 0;
    let expectedBase = 0;
    let monthlyRateSegments = [];

    if (isPaidFreeYear) {
      expectedBase = paidFreeByYear.get(yi);
    } else if (typeof isMonthExemptFn === "function") {
      const chargeResult = calculateYearlyMembershipCharge({
        year: yi,
        monthlyBase,
        startMonthIndex,
        endMonthIndex,
        siblingsCount,
        siblingsHistory,
        isMonthExemptFn,
      });
      yearMemberRate = chargeResult.effectiveRate;
      expectedBase = chargeResult.expectedBase;
      monthlyRateSegments = chargeResult.segments;
    } else if (!isExemptFromMembership) {
      const chargeResult = calculateYearlyMembershipCharge({
        year: yi,
        monthlyBase,
        startMonthIndex,
        endMonthIndex,
        siblingsCount,
        siblingsHistory,
      });
      yearMemberRate = chargeResult.effectiveRate;
      expectedBase = chargeResult.expectedBase;
      monthlyRateSegments = chargeResult.segments;
    }

    const yearPayments = paymentsByYear[y] || {};
    const memPaid = yearPayments.memAmount || 0;
    const finesPaid = yearPayments.fineAmount || 0;
    const finesCharged = finesByYear[y] || 0;

    const openingMem = carryMem;
    const openingFine = carryFine;
    const opening2024Balance = yi === 2024 ? opening2024Due : 0;
    const rawMem = expectedBase + openingMem - memPaid;
    const rawFine = openingFine + opening2024Balance + finesCharged - finesPaid;

    // If there are no unpaid fines (rawFine < 0) and membership due remains (rawMem > 0),
    // apply the excess fine/arrears payment to reduce membership due.
    const offsetToMembership =
      rawFine < 0 && rawMem > 0 ? Math.min(rawMem, Math.abs(rawFine)) : 0;
    const closingMem = rawMem - offsetToMembership;
    const closingFine = rawFine + offsetToMembership;

    yearlyCarryForward[y] = {
      isPaidFreeYear,
      monthlyBaseRate: yearMemberRate,
      monthlyRateSegments,
      expectedBase,
      openingMem,
      openingFine,
      opening2024Balance,
      memPaid,
      finesCharged,
      finesPaid,
      offsetToMembership,
      closingMem,
      closingFine,
    };

    carryMem = closingMem;
    carryFine = closingFine;
  }

  return {
    yearlyCarryForward,
    currentMembershipDue: carryMem,
    currentFineDue: carryFine,
  };
}

// Returns member_id values of dead members whose membership continues because they
// still have at least one living dependent (dateOfDeath not set on the dependent).
// Used in list queries to keep these members visible in attendance/collection sheets.
async function getDeceasedMembersWithLivingDependents() {
  const deceasedMembers = await Member.find({
    dateOfDeath: { $exists: true, $ne: null }
  }).populate({
    path: 'dependents',
    match: { $or: [{ dateOfDeath: null }, { dateOfDeath: { $exists: false } }] },
    select: '_id dateOfDeath'
  });
  return deceasedMembers
    .filter(m => m.dependents && m.dependents.length > 0)
    .map(m => m.member_id);
}

// Get monthly membership rate for a specific year. Prefer year-specific setting
// e.g. MONTHLY_MEMBERSHIP_RATE_2025. For past years without a year-specific key,
// resolve the historical rate from MONTHLY_MEMBERSHIP_RATE.updateHistory.
async function getMonthlyRateForYear(year) {
  try {
    const numericYear = Number(year);
    const yearKey = `MONTHLY_MEMBERSHIP_RATE_${numericYear}`;
    let value = await SystemSettings.getSettingValue(yearKey, null);
    if (value !== null && value !== undefined) {
      return Number(value) || 500;
    }

    const currentYear = new Date().getFullYear();
    if (numericYear < currentYear) {
      const setting = await SystemSettings.findOne({ settingName: 'MONTHLY_MEMBERSHIP_RATE' });
      if (setting) {
        const history = Array.isArray(setting.updateHistory) ? [...setting.updateHistory] : [];
        if (history.length > 0) {
          history.sort(
            (a, b) =>
              new Date(a.newEffectiveFrom || a.updateDate) -
              new Date(b.newEffectiveFrom || b.updateDate)
          );
          // Use Dec 1 of the target year as cutoff so late-December updates for the upcoming year
          // (e.g. Dec 26, 2024 -> 300 for 2025) do not retroactively change the ending year's rate.
          const yearCutoff = new Date(Date.UTC(numericYear, 11, 1, 23, 59, 59, 999));
          let resolvedRate = history[0].previousValue ?? setting.settingValue;
          for (const entry of history) {
            const effectiveAt = new Date(entry.newEffectiveFrom || entry.updateDate);
            if (!Number.isNaN(effectiveAt.getTime()) && effectiveAt <= yearCutoff) {
              resolvedRate = entry.newValue;
            }
          }
          if (resolvedRate !== null && resolvedRate !== undefined) {
            return Number(resolvedRate) || 300;
          }
        }
        if (!setting.effectiveFrom || new Date() >= new Date(setting.effectiveFrom)) {
          return Number(setting.settingValue) || 300;
        }
      }
    }

    value = await SystemSettings.getSettingValue('MONTHLY_MEMBERSHIP_RATE', 300);
    return Number(value) || 500;
  } catch (err) {
    console.error('Error reading monthly rate for year', year, err);
    return 400;
  }
}

//get total membership payments of the year
async function getTotalMembershipPayment(year, _id) {
  const currentYear = new Date(year).getFullYear();
  const startOfYear = new Date(currentYear, 0, 1);
  const endOfYear = new Date(currentYear + 1, 0, 1);
  const membershipPayments = await MembershipPayment.find({
    memberId: _id,
    date: {
      $gte: startOfYear,
      $lt: endOfYear,
    },
  }).select("date amount");

  // const finePayments = await FinePayment.find({
  //   memberId: _id,
  //   date: {
  //     $gte: startOfYear,
  //     $lt: endOfYear,
  //   },
  // }).select("date amount");
  //getting total membership payments for this year
  const totalMembershipPayments = membershipPayments.reduce(
    (total, payment) => total + payment.amount,
    0 // Initial value for the total
  );
  return totalMembershipPayments;
}

//getting all payments by a member
async function getAllPaymentsByMember(
  member_Id,
  { maxDate = null, excludePaymentIds = [] } = {}
) {
  const dateFilter =
    maxDate instanceof Date && !Number.isNaN(maxDate.getTime())
      ? { date: { $lte: maxDate } }
      : {};
  const validExcludeIds = (excludePaymentIds || []).filter(Boolean);
  const idFilter =
    validExcludeIds.length > 0 ? { _id: { $nin: validExcludeIds } } : {};
  const paymentQuery = {
    memberId: member_Id, //id object
    ...dateFilter,
    ...idFilter,
  };
  const membershipPayments = await MembershipPayment.find(paymentQuery).select(
    "date amount _id"
  );
  // Combine and group payments by date
  const paymentMap = {};

  membershipPayments.forEach((payment) => {
    const date = new Date(payment.date).toISOString().split("T")[0]; // Normalize date
    if (!paymentMap[date]) {
      paymentMap[date] = {
        date,
        mem_id: null,
        memAmount: 0,
        fine_id: null,
        fineAmount: 0,
      };
    }
    paymentMap[date].mem_id = payment._id;
    paymentMap[date].memAmount += payment.amount || 0;
  });

  // Fetch fine payments
  const finePayments = await FinePayment.find(paymentQuery).select(
    "date amount _id"
  );
  finePayments.forEach((payment) => {
    const date = new Date(payment.date).toISOString().split("T")[0]; // Normalize date
    if (!paymentMap[date]) {
      paymentMap[date] = {
        date,
        mem_id: null,
        memAmount: 0,
        fine_id: null,
        fineAmount: 0,
      };
    }
    paymentMap[date].fine_id = payment._id;
    paymentMap[date].fineAmount += payment.amount || 0;
  });

  // Convert the map to an array and sort by date
  const allPayments = Object.values(paymentMap).sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );

  //Process and group payments
  const formattedPayments = allPayments.map((payment) => ({
    ...payment,
    date:
      payment.date !== "Total"
        ? new Date(payment.date).toISOString().split("T")[0].replace(/-/g, "/")
        : "Total",
  }));
  const grouped = formattedPayments.reduce((acc, payment) => {
    if (payment.date === "Total") return acc; // Skip the global total row
    const year = payment.date.split("/")[0]; // Extract the year
    if (!acc[year]) {
      acc[year] = {
        payments: [],
        totals: { memAmount: 0, fineAmount: 0 },
      };
    }

    acc[year].payments.push(payment);

    acc[year].totals.memAmount += payment.memAmount || 0;
    acc[year].totals.fineAmount += payment.fineAmount || 0;

    return acc;
  }, {});

  // Add totals to each year's group
  Object.keys(grouped).forEach((year) => {
    grouped[year].payments.push({
      date: "Total",
      memAmount: grouped[year].totals.memAmount,
      fineAmount: grouped[year].totals.fineAmount,
    });
  });
  return grouped;
}

const FUNERAL_FINE_LABELS = {
  funeral: (prefix) => `${prefix} අවමංගල්‍ය `,
  "funeral-ceremony": (prefix) => `${prefix} අවමංගල්‍යයට දේහය ගෙන යාම`,
  "funeral-work": (prefix) => `${prefix} අවමංගල්‍ය වැඩ නොපැමිණීම`,
  "cemetery-work": (prefix) => `${prefix} සුසන භූමි වැඩ නොපැමිණීම`,
  extraDue: (prefix) => `අතිරේක ආධාර හිඟ - ${prefix} (අවමංගල්‍යය)`,
};

const FUNERAL_FINE_FALLBACK_LABELS = {
  funeral: "අවමංගල්‍ය නොපැමිණීම",
  "funeral-ceremony": "අවමංගල්‍යයට දේහය ගෙන යාම",
  "funeral-work": "අවමංගල්‍ය වැඩ නොපැමිණීම",
  "cemetery-work": "සුසන භූමි වැඩ නොපැමිණීම",
  extraDue: "අතිරේක ආධාර හිඟ මුදල (බලප්‍රදේශයෙන් පිට අවමංගල්‍යය)",
};

function formatFineDate(primaryDate, fallbackDate) {
  const source = primaryDate || fallbackDate || new Date();
  return new Date(source).toISOString().split("T")[0];
}

// Resolve a single Member.fines entry into { date, fineType, fineAmount, name?, area? }
async function resolveFineDetail(fine) {
  const fineType = fine?.eventType;
  const fineAmount = Number(fine?.amount || 0);

  try {
    if (Object.prototype.hasOwnProperty.call(FUNERAL_FINE_LABELS, fineType)) {
      const funeral = fine.eventId
        ? await Funeral.findById(fine.eventId)
            .select("date member_id")
            .populate("member_id", "name area")
        : null;

      if (funeral) {
        const date = formatFineDate(funeral.date, fine.date);
        const area = funeral.member_id?.area || "";
        const name = funeral.member_id?.name || "";
        const prefix =
          fineType === "extraDue"
            ? `${area} ${name}`.trim()
            : `${area} ${name} ගේ සාමාජිකත්වය යටතේ`.trim();

        return {
          date,
          fineType: FUNERAL_FINE_LABELS[fineType](prefix),
          fineAmount,
          name: name || "Unknown",
          area: area || "Unknown",
        };
      }

      return {
        date: formatFineDate(fine.date),
        fineType: FUNERAL_FINE_FALLBACK_LABELS[fineType],
        fineAmount,
      };
    }

    if (fineType === "meeting") {
      const meeting = fine.eventId
        ? await Meeting.findById(fine.eventId).select("date")
        : null;
      return {
        date: formatFineDate(meeting?.date, fine.date),
        fineType: "දින මහා සභාව වන විට මහා සභා වාර තුනක් නොපැමිණීම.",
        fineAmount,
      };
    }

    if (fineType === "common-work") {
      const commonWork = fine.eventId
        ? await CommonWork.findById(fine.eventId).select("date title")
        : null;
      return {
        date: formatFineDate(commonWork?.date, fine.date),
        fineType: commonWork?.title
          ? `පොදු වැඩ නොපැමිණීම - ${commonWork.title}`
          : "පොදු වැඩ නොපැමිණීම",
        fineAmount,
      };
    }

    if (fineType === "joining-fee") {
      return {
        date: formatFineDate(fine.date),
        fineType: "නව සාමාජික ඇතුලත් වීමේ ගාස්තුව",
        fineAmount,
      };
    }

    return {
      date: formatFineDate(fine.date),
      fineType: fineType || "වෙනත් අයවීම්",
      fineAmount,
    };
  } catch (err) {
    console.error("Error fetching fine data:", err);
    return null;
  }
}

// getting all fine data of a member
async function getAllFinesOfMember(member_Id, { maxDate = null } = {}) {
  try {
    const memberData = await Member.findById(member_Id).select("fines");
    const memberFines = memberData?.fines || [];

    const maxDateKey =
      maxDate instanceof Date && !Number.isNaN(maxDate.getTime())
        ? `${maxDate.getFullYear()}-${String(maxDate.getMonth() + 1).padStart(
            2,
            "0"
          )}-${String(maxDate.getDate()).padStart(2, "0")}`
        : null;

    const memberFineData = (
      await Promise.all(memberFines.map((fine) => resolveFineDetail(fine)))
    )
      .filter(Boolean)
      .filter((fine) => {
        if (!maxDateKey) return true;
        const fineKey = String(fine.date || "").slice(0, 10).replace(/\//g, "-");
        return !fineKey || fineKey <= maxDateKey;
      });

    // Group fines by year
    const groupedFines = memberFineData.reduce((acc, fine) => {
      const year = fine.date.split("-")[0]; // Extract the year
      if (!acc[year]) {
        acc[year] = { fines: [], total: { fineAmount: 0 } };
      }
      acc[year].fines.push(fine);
      acc[year].total.fineAmount += fine.fineAmount;
      return acc;
    }, {});

    // Add total to each year's group
    Object.keys(groupedFines).forEach((year) => {
      groupedFines[year].fines.push({
        date: "",
        fineAmount: groupedFines[year].total.fineAmount,
        fineType: "Total",
      });
    });

    return groupedFines;
  } catch (error) {
    console.error("Error getting all fines:", error);
    return {}; // Return an empty object in case of an error
  }
}
//calculate loan interest using configurable loan settings
async function interestCalculation(
  loanDate,
  loanAmount,
  remainingAmount,
  lastIntPaymentDate,
  paymentDate,
  loanSettings = null
) {
  const settings = loanSettings || (await getLoanSettings());
  return calculateLoanInterest({
    loanDate,
    loanAmount,
    remainingAmount,
    lastIntPaymentDate,
    paymentDate,
    loanSettings: settings,
  });
}

//getting loan info of the member
async function memberLoanInfo(member_Id) {
  const loan = await Loan.findOne({
    memberId: member_Id,
    loanRemainingAmount: { $gt: 0 },
  })
    .populate({
      path: "memberId",
      select: "member_id name mobile",
    })
    .populate({
      path: "guarantor1Id",
      select: "member_id name mobile",
    })
    .populate({
      path: "guarantor2Id",
      select: "member_id name mobile",
    });
  const asGuarantorRaw = await Loan.find({
    loanRemainingAmount: { $gt: 0 },
    $or: [
      { guarantor1Id: member_Id }, // replace with actual member ObjectId
      { guarantor2Id: member_Id },
    ],
  })
    .select("_id memberId loanNumber loanDate loanAmount loanRemainingAmount")
    .populate({ path: "memberId", select: "member_id name" });

  const nowDate = new Date();
  const asGuarantor = await Promise.all(
    asGuarantorRaw.map(async (gLoan) => {
      const lastGInt = await LoanInterestPayment.findOne({ loanId: gLoan._id })
        .sort({ date: -1 })
        .select("date")
        .lean();
      const gIntCalc = await interestCalculation(
        gLoan.loanDate,
        gLoan.loanAmount,
        gLoan.loanRemainingAmount,
        lastGInt?.date,
        nowDate
      );
      const plain = gLoan.toObject ? gLoan.toObject() : gLoan;
      return {
        ...plain,
        unpaidInterestMonths: gIntCalc?.overdueUnpaidMonths ?? 0,
      };
    })
  );

  let principlePayments = [];
  let interestPayments = [];
  let penaltyIntPayments = [];
  let lastIntPaymentDate = "";
  let groupedPayments = [];
  let calculatedInterest = {};
  if (loan) {
    principlePayments = await LoanPrinciplePayment.find({
      loanId: loan?._id,
    }).select("date amount");
    interestPayments = await LoanInterestPayment.find({
      loanId: loan?._id,
    }).select("date amount");
    penaltyIntPayments = await PenaltyIntPayment.find({
      loanId: loan?._id,
    }).select("date amount");
    lastIntPaymentDate = await LoanInterestPayment.findOne({
      loanId: loan?._id,
    })
      .sort({ date: -1 })
      .select("date");

    // Helper function to group payments by date
    const groupByDate = (payments) => {
      return payments.reduce((acc, payment) => {
        if (payment.date) {
          const date = new Date(payment.date).toISOString().split("T")[0]; // Format date as YYYY-MM-DD
          if (!acc[date]) {
            acc[date] = [];
          }
          acc[date].push(payment);
        }
        return acc;
      }, {});
    };

    // Group payments by date
    const groupedPrinciplePayments = groupByDate(principlePayments);
    const groupedInterestPayments = groupByDate(interestPayments);
    const groupedPenaltyIntPayments = groupByDate(penaltyIntPayments);

    // Combine grouped payments into an array of objects
    const allDates = new Set([
      ...Object.keys(groupedPrinciplePayments),
      ...Object.keys(groupedInterestPayments),
      ...Object.keys(groupedPenaltyIntPayments),
    ]);
    groupedPayments = Array.from(allDates).map((date) => ({
      date,
      principleAmount:
        groupedPrinciplePayments[date]?.reduce(
          (sum, payment) => sum + payment.amount,
          0
        ) || 0,
      interestAmount:
        groupedInterestPayments[date]?.reduce(
          (sum, payment) => sum + payment.amount,
          0
        ) || 0,
      penaltyInterestAmount:
        groupedPenaltyIntPayments[date]?.reduce(
          (sum, payment) => sum + payment.amount,
          0
        ) || 0,
    }));
    calculatedInterest = await interestCalculation(
      loan?.loanDate,
      loan?.loanAmount,
      loan?.loanRemainingAmount,
      lastIntPaymentDate?.date,
      new Date()
    );

  }
  return { loan, groupedPayments, calculatedInterest, asGuarantor };
}

//getting logged member id
async function loggedMemberId(req) {
  try {
    // Step 1: Extract the token from the request headers
    const token = req.headers.authorization?.split(" ")[1]; // Extract "Bearer <token>"

    if (!token) {
      return { error: "Authorization token is missing" };
    }

    // Step 2: Verify and decode the token
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET); // Decode the token using the secret
    } catch (error) {
      return { error: "Invalid or expired token" };
    }

    const member = await Member.findOne({ member_id: decoded.member_id });

    // Return null if member not found (admin users won't be in Member collection)
    return member; // This can be null for admin users

  } catch (error) {
    return { error: "Authorization token is missing" };
  }
}
// Get profile information for a member
exports.getProfileInfo = async (req, res) => {
  try {
    // Step 1: Extract the token from the request headers
    const token = req.headers.authorization?.split(" ")[1]; // Extract "Bearer <token>"
    if (!token) {
      return res.status(401).json({ error: "Authorization token is missing" });
    }

    // Step 2: Verify and decode the token
    let decoded;

    try {
      decoded = jwt.verify(token, JWT_SECRET); // Decode the token using the secret
    } catch (error) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    // Step 3: Use the decoded token to fetch the member's data
    const member = await Member.findOne(
      { member_id: decoded.member_id }, // Match the member ID from the token
      "mobile whatsApp email address" // Specify only the fields to be retrieved
    );
    // Step 4: Check if the member exists
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Step 5: Respond with the member's profile information
    return res.status(200).json({
      mobile: member.mobile,
      whatsApp: member.whatsApp,
      email: member.email,
      address: member.address,
    });
  } catch (error) {
    // Step 6: Handle server errors
    console.error("Error fetching member profile:", error);
    return res.status(500).json({
      error: "An error occurred while fetching the profile information",
    });
  }
};

// Update member profile
exports.updateProfileInfo = async (req, res) => {
  try {
    const { password, email, mobile, whatsApp, address } = req.body;

    // Retrieve member ID from the decoded JWT token (set in the authMiddleware)
    const memberId = req.member.member_id; // Access member ID from req.member

    if (!memberId) {
      return res.status(400).json({ message: "Member ID not found in token" });
    }

    // Prepare the updated data
    const updateData = {};

    // If password is provided, hash it before updating
    if (password) {
      const salt = await bcrypt.genSalt(10); // Create a salt
      updateData.password = await bcrypt.hash(password, salt); // Hash the password
    }
    if (email) updateData.email = email;
    if (mobile) updateData.mobile = mobile;
    if (whatsApp) updateData.whatsApp = whatsApp;
    if (address) updateData.address = address;

    // Find and update the member in one operation
    const updatedMember = await Member.findOneAndUpdate(
      { member_id: memberId }, // Query condition
      { $set: updateData }, // Data to update
      { new: true } // Return the updated document
    );

    if (!updatedMember) {
      return res.status(404).json({ message: "Member not found" });
    }

    // Respond with success
    res.status(200).json({ message: "Profile updated successfully!" });
  } catch (error) {
    console.error("Error updating profile:", error);
    res
      .status(500)
      .json({ message: "Failed to update profile. Please try again later." });
  }
};

//get member has loan
exports.getMemberHasLoanById = async (req, res) => {
  try {
    // Step 1: Extract the token from the request headers
    const token = req.headers.authorization?.split(" ")[1]; // Extract "Bearer <token>"
    if (!token) {
      return res.status(401).json({ error: "Authorization token is missing" });
    }

    // Step 2: Verify and decode the token
    let decoded;

    try {
      decoded = jwt.verify(token, JWT_SECRET); // Decode the token using the secret
    } catch (error) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    const member = await Member.findOne({ member_id: decoded.member_id });

    // Check if member exists (admin users might not be in Member collection)
    if (!member) {
      return res.status(200).json({ loan: false }); // Admin users don't have loans
    }

    const loan = await Loan.findOne({
      memberId: member._id,
      loanRemainingAmount: { $gt: 0 },
    });

    if (loan) {
      return res.status(200).json({ loan: true });
    } else {
      return res.status(200).json({ loan: false });
    }
  } catch (error) {
    console.error("Error fetching member profile:", error);
    return res.status(500).json({
      error: "An error occurred while fetching the profile information",
    });
  }
};

//get member loan
// exports.getMemberLoanInfo=async (req, res) => {
//   const member_Id=req.query.member_id

//   // const loanInfo=await memberLoanInfo(member_Id)
// }
//get my loan
exports.getMyLoan = async (req, res) => {
  //calculating interest for loan according to payment date

  try {
    // Step 1: Extract the token from the request headers
    const member = await loggedMemberId(req);

    // Check if there's an error in getting the member or if member doesn't exist
    if (member && member.error) {
      return res.status(401).json({ error: member.error });
    }

    // If member is null (admin user), return no loan data
    if (!member) {
      return res.status(200).json({
        loan: null,
        message: "Admin users do not have loan information"
      });
    }

    const rules = await getMembershipRuleSettings();
    const [loan, guarantorSuspensions] = await Promise.all([
      Loan.findOne({
        memberId: member._id,
        loanRemainingAmount: { $gt: 0 },
      })
        .populate({
          path: "memberId",
          select: "member_id name mobile",
        })
        .populate({
          path: "guarantor1Id",
          select: "member_id name mobile",
        })
        .populate({
          path: "guarantor2Id",
          select: "member_id name mobile",
        }),
      findGuarantorOverdueSuspensions({
        memberObjectId: member._id,
        LoanModel: Loan,
        LoanInterestPaymentModel: LoanInterestPayment,
        rules,
      }),
    ]);
    let principlePayments = [];
    let interestPayments = [];
    let penaltyIntPayments = [];
    let lastIntPaymentDate = "";
    if (loan) {
      principlePayments = await LoanPrinciplePayment.find({
        loanId: loan?._id,
      }).select("date amount");
      interestPayments = await LoanInterestPayment.find({
        loanId: loan?._id,
      }).select("date amount");
      penaltyIntPayments = await PenaltyIntPayment.find({
        loanId: loan?._id,
      }).select("date amount");
      lastIntPaymentDate = await LoanInterestPayment.findOne({
        loanId: loan?._id,
      })
        .sort({ date: -1 })
        .select("date");

      // ------------------------------------------------------------------------------
      // const calculatedInterest = calculateInterest(
      //   loan[0]?.date,
      //   loan[0]?.loanRemainingAmount,
      //   lastInterestPaymentDate=lastIntPaymentDate,
      //   date
      // )
      // ------------------------------------------------------------------------------
      // Helper function to group payments by date
      const groupByDate = (payments) => {
        return payments.reduce((acc, payment) => {
          if (payment.date) {
            const date = new Date(payment.date).toISOString().split("T")[0]; // Format date as YYYY-MM-DD
            if (!acc[date]) {
              acc[date] = [];
            }
            acc[date].push(payment);
          }
          return acc;
        }, {});
      };

      // Group payments by date
      const groupedPrinciplePayments = groupByDate(principlePayments);
      const groupedInterestPayments = groupByDate(interestPayments);
      const groupedPenaltyIntPayments = groupByDate(penaltyIntPayments);

      // Combine grouped payments into an array of objects
      const allDates = new Set([
        ...Object.keys(groupedPrinciplePayments),
        ...Object.keys(groupedInterestPayments),
        ...Object.keys(groupedPenaltyIntPayments),
      ]);
      const groupedPayments = Array.from(allDates).map((date) => ({
        date,
        principleAmount:
          groupedPrinciplePayments[date]?.reduce(
            (sum, payment) => sum + payment.amount,
            0
          ) || 0,
        interestAmount:
          groupedInterestPayments[date]?.reduce(
            (sum, payment) => sum + payment.amount,
            0
          ) || 0,
        penaltyInterestAmount:
          groupedPenaltyIntPayments[date]?.reduce(
            (sum, payment) => sum + payment.amount,
            0
          ) || 0,
      }));

      const calculatedInterest = await interestCalculation(
        loan?.loanDate,
        loan?.loanAmount,
        loan?.loanRemainingAmount,
        lastIntPaymentDate?.date,
        new Date()
      );
      const loanSuspension = evaluateLoanSuspension({
        loan: loan.toObject ? loan.toObject() : loan,
        unpaidInterestMonths: calculatedInterest?.overdueUnpaidMonths ?? 0,
        lastInterestPaymentDate: lastIntPaymentDate?.date || null,
        rules,
      });
      // Send the grouped payments in the response
      res.status(200).json({
        success: true,
        loan,
        groupedPayments,
        calculatedInterest,
        loanSuspension,
        guarantorSuspensions,
      });
    } else {
      return res.status(200).json({
        loan: false,
        loanSuspension: null,
        guarantorSuspensions,
      });
    }
  } catch (error) {
    console.error("Error fetching loan info:", error);
    return res.status(500).json({
      error: "An error occurred while fetching the member loan info",
    });
  }
};

// Get data for member home page
exports.getMember = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1]; // Extract "Bearer <token>"
    if (!token) {
      return res.status(401).json({ error: "Authorization token is missing" });
    }

    // Step 2: Verify and decode the token
    let decoded;
    decoded = jwt.verify(token, JWT_SECRET);
    const memberId = decoded.member_id;
    if (!memberId) {
      return res
        .status(400)
        .json({ error: "Member ID is required in headers." });
    }

    // Find member by ID
    const member = await Member.findOne({ member_id: memberId }).populate(
      "dependents"
      // "name",
      // 'relationship'
    );
    if (!member) {
      return res.status(404).json({ error: "Member not found." });
    }

    // Calculate fineTotal by summing up amounts in the fines array
    const fineTotal = member.fines?.reduce(
      (total, fine) => total + fine.amount,
      0
    );
    //getting all membership payments done by member
    // const allMembershipPayments = await MembershipPayment.find({
    //   memberId: member._id,
    // });
    //calculating membership payment due for this year
    //getting membership payments for this year
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear + 1, 0, 1);

    const membershipPayments = await MembershipPayment.find({
      memberId: member._id,
      date: {
        $gte: startOfYear,
        $lt: endOfYear,
      },
    }).select("date amount");

    const finePayments = await FinePayment.find({
      memberId: member._id,
      date: {
        $gte: startOfYear,
        $lt: endOfYear,
      },
    }).select("date amount");
    //getting total membership payments for this year
    const totalMembershipPayments = membershipPayments.reduce(
      (total, payment) => total + payment.amount,
      0 // Initial value for the total
    );
    //getting total fine payments for this year
    const totalFinePayments = finePayments.reduce(
      (total, payment) => total + payment.amount,
      0 // Initial value for the total
    );
    //calculating membership due for this year
    const [{ membershipExemptStatuses }, adminCtx] = await Promise.all([
      getExemptionSettings(),
      getAdminByYearContext(),
    ]);
    const adminDoc = adminCtx.forYear(currentYear);
    const membershipExemptOfficerData = getExemptOfficerData(adminDoc, membershipExemptStatuses);
    const hasYearSpecificPaidFree =
      Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0;
    const effectiveExemptKeys = hasYearSpecificPaidFree
      ? membershipExemptStatuses.filter((s) => s !== "paid-free")
      : membershipExemptStatuses;
    const currentMonth = new Date().getMonth();
    const { startMonthIndex, endMonthIndex } = getBillableMonthRangeForYear({
      year: currentYear,
      currentYear,
      currentMonth,
      joinedDate: member.joined_date,
      hasPriorActivityBeforeJoin: Number(member.due2023 || 0) !== 0,
      endDate: getMembershipEndDate(member),
    });
    const monthlyBaseRate = await getMonthlyRateForYear(currentYear);
    const paidFreeCurrent = (member.paidFreeYears || []).find(
      (e) => Number(e.year) === currentYear
    );
    const isMonthExemptFn = (yr, mo) =>
      isMemberExempt(member, effectiveExemptKeys, membershipExemptOfficerData, yr, mo);
    let membershipCharge = 0;
    if (paidFreeCurrent) {
      membershipCharge = Number(paidFreeCurrent.amount) || 0;
    } else {
      const chargeResult = calculateYearlyMembershipCharge({
        year: currentYear,
        monthlyBase: monthlyBaseRate,
        startMonthIndex,
        endMonthIndex,
        siblingsCount: member.siblingsCount || 0,
        siblingsHistory: member.siblingsHistory || [],
        isMonthExemptFn,
      });
      membershipCharge = chargeResult.expectedBase;
    }
    const membershipDue = membershipCharge - totalMembershipPayments;
    // Respond with member details

    // Getting guarantor details (guarantor1 or guarantor2) with remaining loan amount
    const asGuarantor = await Loan.find({
      $or: [{ guarantor1Id: member._id }, { guarantor2Id: member._id }],
      loanRemainingAmount: { $ne: 0 },
    }).select("_id");


    const loanDetailsAsGuarantor = await Promise.all(
      asGuarantor.map(async (loan) => {
        // Get the last interest payment
        const lastIntPayment = await LoanInterestPayment.findOne({
          loanId: loan._id,
        })
          .sort({ date: -1 }) // Sort by date descending
          .select("date");

        // Get the loan document to access remaining amount, date, etc.
        const fullLoan = await Loan.findById(loan._id).select(
          "memberId loanDate loanRemainingAmount"
        );

        // Get the member details
        const loanMember = await Member.findById(fullLoan.memberId).select(
          "member_id name"
        );

        return {
          loanMember: loanMember,
          loanRemainingAmount: fullLoan.loanRemainingAmount,
          loanDate: fullLoan.loanDate,
          // loanId: loan._id,
          lastIntPaymentDate: lastIntPayment?.date || null,
        };
      })
    );


    const activeStatus = getStatusForMonth(member, currentYear, currentMonth + 1);
    const nextScheduledStatus = getNextScheduledStatusChange(
      member,
      currentYear,
      currentMonth + 1
    );

    res.status(200).json({
      area: member.area,
      address: member.address,
      mobile: member.mobile,
      whatsApp: member.whatsApp,
      email: member.email,
      status: member.status || "regular",
      activeStatus,
      scheduledStatusChange: nextScheduledStatus
        ? {
            effectiveYear: nextScheduledStatus.effectiveYear,
            effectiveMonth: nextScheduledStatus.effectiveMonth,
            status: nextScheduledStatus.status,
          }
        : null,
      statusHistory: member.statusHistory || [],
      paidFreeYears: member.paidFreeYears || [],
      siblingsHistory: member.siblingsHistory || [],
      dependentHistory: member.dependentHistory || [],
      transferHistory: member.transferHistory || [],
      membershipHistory: member.membershipHistory || [],
      officerHistory: getMemberOfficerHistory(member.member_id, adminCtx.allAdminDocs),
      membershipTransferredDate: member.membershipTransferredDate || null,
      dateOfDeath: member.dateOfDeath || null,
      nominalMember: member.nominalMember?.name ? member.nominalMember : null,
      deactivated_at: member.deactivated_at || null,
      due2023: member.due2023,
      meetingAbsents: member.meetingAbsents,
      dependents: member.dependents.map((dependent) => dependent),
      fineTotal, // Use the calculated fineTotal
      membershipDue: membershipDue,
      fineDue: fineTotal - totalFinePayments,
      loanDetailsAsGuarantor,
    });
  } catch (error) {
    console.error("Error fetching member data:", error);
    res.status(500).json({ error: "Internal server error." });
  }
};

//get basic data of the member
exports.getMemberById = async (req, res) => {
  const { memberId } = req.params;
  try {
    // Extract member_id from headers
    // const memberId = req.member.member_id;
    if (!memberId) {
      return res
        .status(400)
        .json({ error: "Member ID is required in headers." });
    }

    // Find member by ID
    const member = await Member.findOne({ member_id: memberId }).select(
      "_id name mobile whatsApp area member_id"
    );

    if (!member) {
      return res.status(404).json({ error: "Member not found." });
    }

    // Respond with member details
    res.status(200).json({
      member,
    });
  } catch (error) {
    console.error("Error fetching member data:", error);
    res.status(500).json({ error: "Internal server error." });
  }
};

//get payments data for member payments page
exports.getPayments = async (req, res) => {
  try {
    // Getting the authorization token
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({ error: "Authorization token is missing" });
    }

    // Decode the token to extract member information
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const memberId = decoded.member_id;
    //get member id object

    const member_Id = await Member.findOne({ member_id: memberId }).select(
      "_id"
    );
    // Fetch membership payments
    const membershipPayments = await MembershipPayment.find({
      memberId: member_Id, //id object
    }).select("date amount _id");
    // Combine and group payments by date
    const paymentMap = {};

    membershipPayments.forEach((payment) => {
      const date = new Date(payment.date).toISOString().split("T")[0]; // Normalize date
      if (!paymentMap[date]) {
        paymentMap[date] = {
          date,
          mem_id: null,
          memAmount: 0,
          fine_id: null,
          fineAmount: 0,
        };
      }
      paymentMap[date].mem_id = payment._id;
      paymentMap[date].memAmount += payment.amount || 0;
    });

    // Fetch fine payments
    const finePayments = await FinePayment.find({
      memberId: member_Id, //id object
    }).select("date amount _id");
    finePayments.forEach((payment) => {
      const date = new Date(payment.date).toISOString().split("T")[0]; // Normalize date
      if (!paymentMap[date]) {
        paymentMap[date] = {
          date,
          mem_id: null,
          memAmount: 0,
          fine_id: null,
          fineAmount: 0,
        };
      }
      paymentMap[date].fine_id = payment._id;
      paymentMap[date].fineAmount += payment.amount || 0;
    });

    // Convert the map to an array and sort by date
    const allPayments = Object.values(paymentMap).sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );

    //Process and group payments
    const formattedPayments = allPayments.map((payment) => ({
      ...payment,
      date:
        payment.date !== "Total"
          ? new Date(payment.date)
            .toISOString()
            .split("T")[0]
            .replace(/-/g, "/")
          : "Total",
    }));
    const grouped = formattedPayments.reduce((acc, payment) => {
      if (payment.date === "Total") return acc; // Skip the global total row
      const year = payment.date.split("/")[0]; // Extract the year
      if (!acc[year]) {
        acc[year] = {
          payments: [],
          totals: { memAmount: 0, fineAmount: 0 },
        };
      }

      acc[year].payments.push(payment);

      acc[year].totals.memAmount += payment.memAmount || 0;
      acc[year].totals.fineAmount += payment.fineAmount || 0;

      return acc;
    }, {});

    // Add totals to each year's group
    Object.keys(grouped).forEach((year) => {
      grouped[year].payments.push({
        date: "Total",
        memAmount: grouped[year].totals.memAmount,
        fineAmount: grouped[year].totals.fineAmount,
      });
    });
    // const fineTotalAmount = allPayments.reduce(
    //   (sum, payment) => sum + payment.fineAmount,
    //   0
    // );

    // Send the response with the previous due
    res.status(200).json({
      message: "Payments fetched successfully",

      payments: grouped,
    });
  } catch (error) {
    console.error("Error in getPayments:", error.message);
    res.status(500).json({
      error: "An error occurred while fetching payment data",
      message: error.message,
    });
  }
};

//get fines data for member fines page
exports.getFines = async (req, res) => {
  try {
    // Getting the authorization token
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({ error: "Authorization token is missing" });
    }

    // Decode the token to extract member information
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const memberId = decoded.member_id;

    // Get member ID object
    const member_Id = await Member.findOne({ member_id: memberId }).select(
      "_id"
    );
    if (!member_Id) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Fetch member fines
    const memberData = await Member.findById(member_Id).select("fines");
    const memberFines = memberData?.fines || [];

    // Process fines using shared resolver
    const fines = (
      await Promise.all(memberFines.map((fine) => resolveFineDetail(fine)))
    ).filter(Boolean);


    // ✅ Send the response with the properly populated fines array
    res.status(200).json({
      message: "Fines fetched successfully",
      fines: fines,
    });
  } catch (error) {
    console.error("Error in getFines:", error.message);
    res.status(500).json({
      error: "An error occurred while fetching fine data",
      message: error.message,
    });
  }
};

//get data of the member for account receipt page
exports.getMemberDueById = async (req, res) => {
  const { member_id } = req.query;
  try {
    // Extract member_id from headers
    // const memberId = req.member.member_id;
    if (!member_id) {
      return res
        .status(400)
        .json({ error: "Member ID is required in headers." });
    }

    // Find member by ID
    const member = await Member.findOne({ member_id: member_id })
      .populate("dependents", "dateOfDeath")
      .select(
        "_id member_id name due2023 fines siblingsCount siblingsHistory status statusHistory paidFreeYears roles joined_date deactivated_at dateOfDeath nominalMember dependents"
      );
    if (!member) {
      return res.status(404).json({ error: "Member not found." });
    }

    // Calculate fineTotal by summing up amounts in the fines array
    const fineTotal = member.fines?.reduce(
      (total, fine) => total + fine.amount,
      0
    );
    //getting total of fins and previous dues
    const due = fineTotal + member.due2023;
    const finePayments = await FinePayment.find({
      memberId: member._id,
      date: { $gt: new Date("2024-12-31T23:59:59.999Z") },
    });
    const totalFinePayments = finePayments?.reduce(
      (sum, payment) => sum + payment.amount,
      0
    );

    const totalDue = due - totalFinePayments;
    // //getting all membership payments done by member
    // const allMembershipPayments = await MembershipPayment.find({
    //   memberId: member._id,
    // });
    //calculating membership payment due for this year
    //getting membership payments for this year
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear + 1, 0, 1);

    const membershipPayments = await MembershipPayment.find({
      memberId: member._id,
      date: {
        $gte: startOfYear,
        $lt: endOfYear,
      },
    }).select("date amount");
    //getting total membership payments for this year
    const totalMembershipPayments = membershipPayments.reduce(
      (total, payment) => total + payment.amount,
      0 // Initial value for the total
    );

    //calculating membership due for this year
    const [{ membershipExemptStatuses }, adminCtx] = await Promise.all([
      getExemptionSettings(),
      getAdminByYearContext(),
    ]);
    const adminDoc = adminCtx.forYear(currentYear);
    const membershipExemptOfficerData = getExemptOfficerData(adminDoc, membershipExemptStatuses);
    const hasYearSpecificPaidFree =
      Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0;
    const effectiveExemptKeys = hasYearSpecificPaidFree
      ? membershipExemptStatuses.filter((s) => s !== "paid-free")
      : membershipExemptStatuses;
    const currentMonth = new Date().getMonth();
    const { startMonthIndex, endMonthIndex } = getBillableMonthRangeForYear({
      year: currentYear,
      currentYear,
      currentMonth,
      joinedDate: member.joined_date,
      hasPriorActivityBeforeJoin: Number(member.due2023 || 0) !== 0,
      endDate: getMembershipEndDate(member),
    });
    const monthlyBaseRate = await getMonthlyRateForYear(currentYear);
    const paidFreeCurrent = (member.paidFreeYears || []).find(
      (e) => Number(e.year) === currentYear
    );
    const isMonthExemptFn = (yr, mo) =>
      isMemberExempt(member, effectiveExemptKeys, membershipExemptOfficerData, yr, mo);
    let membershipCharge = 0;
    if (paidFreeCurrent) {
      membershipCharge = Number(paidFreeCurrent.amount) || 0;
    } else {
      const chargeResult = calculateYearlyMembershipCharge({
        year: currentYear,
        monthlyBase: monthlyBaseRate,
        startMonthIndex,
        endMonthIndex,
        siblingsCount: member.siblingsCount || 0,
        siblingsHistory: member.siblingsHistory || [],
        isMonthExemptFn,
      });
      membershipCharge = chargeResult.expectedBase;
    }
    const membershipDue = membershipCharge - totalMembershipPayments;

    // Respond with member details
    const memberObj = member.toObject ? member.toObject() : member;
    res.status(200).json({
      member: {
        ...memberObj,
        name: getDisplayMemberName(memberObj),
        originalName: memberObj.name,
        isNominalMember: isNominalDisplayMember(memberObj),
      },
      totalDue,
      membershipDue,
    });
  } catch (error) {
    console.error("Error fetching member data:", error);
    res.status(500).json({ error: "Internal server error." });
  }
};

//get family
exports.getFamily = async (req, res) => {
  const { member_id } = req.params;
  try {
    const { getFuneralDeleteBlockers } = require("./funeralController");
    const member = await Member.findOne({ member_id: member_id })
      .select("name _id dateOfDeath nominalMember membershipTransferredDate")
      .populate("dependents");

    if (!member) {
      throw new Error("Member not found");
    }

    const rawList = [
      { ...member.toObject(), relationship: "සාමාජික", isMainMember: true },
      ...(member.dependents || []).map((dep) => ({ ...dep.toObject(), isMainMember: false })),
    ];

    const deceasedIds = rawList.filter((item) => item.dateOfDeath).map((item) => item._id);
    const funerals = deceasedIds.length > 0
      ? await Funeral.find({ deceased_id: { $in: deceasedIds } })
      : [];
    const funeralByDeceased = new Map(funerals.map((f) => [String(f.deceased_id), f]));
    const funeralIds = funerals.map((f) => f._id);
    const finedEventIds = funeralIds.length > 0
      ? await Member.distinct("fines.eventId", { "fines.eventId": { $in: funeralIds } })
      : [];
    const finedEventIdSet = new Set(finedEventIds.map(String));

    const FamilyRegister = [];
    for (const item of rawList) {
      if (!item.dateOfDeath) {
        FamilyRegister.push(item);
        continue;
      }
      const funeral = funeralByDeceased.get(String(item._id)) || null;
      const hasFines = funeral ? finedEventIdSet.has(String(funeral._id)) : false;
      const memberRef = item.isMainMember ? member : null;
      const { canDelete, blockers } = await getFuneralDeleteBlockers(funeral, memberRef, hasFines);
      FamilyRegister.push({
        ...item,
        canRemoveDeath: canDelete,
        removeBlockReasons: blockers,
      });
    }

    // Return the response with member and dependents
    res.status(200).json({
      success: true,
      FamilyRegister,
    });
  } catch (error) {
    // Handle server errors
    res.status(500).json({
      success: false,
      message: "Error fetching member details.",
      error: error.message,
    });
  }
};

//update the member date of death
exports.updateDiedStatus = async (req, res) => {
  const { _id, dateOfDeath } = req.body;

  // Convert dateOfDeath to a Date object
  const parsedDateOfDeath = new Date(dateOfDeath);

  // Check if the conversion results in a valid Date object
  if (
    !(parsedDateOfDeath instanceof Date) ||
    isNaN(parsedDateOfDeath.getTime())
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Invalid or missing 'dateOfDeath'. It must be a valid Date object.",
    });
  }

  try {
    const existingMember = await Member.findById(_id);
    if (!existingMember) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }

    const dodStr = parsedDateOfDeath.toISOString().slice(0, 10);
    const existingMemHist = Array.isArray(existingMember.membershipHistory)
      ? existingMember.membershipHistory
      : [];
    const hasSameDeathEntry = existingMemHist.some(
      (e) =>
        e.eventType === "member-deceased" &&
        e.date &&
        new Date(e.date).toISOString().slice(0, 10) === dodStr
    );

    const updateOps = {
      $set: { dateOfDeath: parsedDateOfDeath },
    };
    if (!hasSameDeathEntry) {
      updateOps.$push = {
        membershipHistory: {
          eventType: "member-deceased",
          date: parsedDateOfDeath,
          memberName: existingMember.name,
          details: "සාමාජිකයා මියගොස් ඇත",
          recordedAt: new Date(),
        },
      };
    }

    const updatedMember = await Member.findOneAndUpdate(
      { _id },
      updateOps,
      { new: true, runValidators: true }
    );

    // Respond with the updated member
    res.status(200).json({
      success: true,
      message: "Died status updated successfully.",
      member: updatedMember,
    });
  } catch (error) {
    // Handle any server or database errors
    res.status(500).json({
      success: false,
      message: "Error updating died status.",
      error: error.message,
    });
  }
};

//update the Dependent death
exports.updateDependentDiedStatus = async (req, res) => {
  const { _id, dateOfDeath } = req.body;
  // Input validation
  // if (typeof member_id !== "number") {
  //   return res.status(400).json({
  //     success: false,
  //     message: "Invalid or missing member_id. It must be a number.",
  //   });
  // }

  // Convert dateOfDeath to a Date object
  // const parsedDateOfDeath = new Date(dateOfDeath);

  // // Check if the conversion results in a valid Date object
  // if (
  //   !(parsedDateOfDeath instanceof Date) ||
  //   isNaN(parsedDateOfDeath.getTime())
  // ) {
  //   return res.status(400).json({
  //     success: false,
  //     message:
  //       "Invalid or missing 'dateOfDeath'. It must be a valid Date object.",
  //   });
  // }

  try {
    const existingDep = await Dependant.findById(_id);
    // Use Mongoose's `findOneAndUpdate` to update the died status
    const updatedDependent = await Dependant.findOneAndUpdate(
      { _id }, // Filter condition
      { $set: { dateOfDeath } }, // Update the `died` field
      { new: true, runValidators: true } // Return the updated document and run validators
    );

    // If no dependent is found, return a 404 error
    if (!updatedDependent) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }

    // Record deceased dependent change in parent member's dependentHistory (and update siblingsHistory if sibling)
    const parentMember = await Member.findOne({ dependents: updatedDependent._id }).populate("dependents");
    if (parentMember) {
      let modified = false;
      if (!existingDep?.dateOfDeath && dateOfDeath) {
        const parsedDod = new Date(dateOfDeath);
        const dodLabel = !Number.isNaN(parsedDod.getTime())
          ? `මරණ දිනය: ${parsedDod.toISOString().slice(0, 10)}`
          : "";
        const entry = {
          action: "deceased",
          dependentName: updatedDependent.name,
          relationship: updatedDependent.relationship,
          ...(dodLabel ? { details: dodLabel } : {}),
          changedAt: new Date(),
        };
        if (isSiblingRelationship(updatedDependent.relationship)) {
          const parsedRef = !Number.isNaN(parsedDod.getTime()) ? parsedDod : new Date();
          const { effectiveYear, effectiveMonth } = getNextYearMonth(parsedRef);
          entry.effectiveYear = effectiveYear;
          entry.effectiveMonth = effectiveMonth;
        }
        parentMember.dependentHistory = parentMember.dependentHistory || [];
        parentMember.dependentHistory.push(entry);
        modified = true;
      }

      if (isSiblingRelationship(updatedDependent.relationship)) {
        const newLivingCount = countLivingSiblings(parentMember.dependents);
        const prevCount = parentMember.siblingsCount || 0;
        if (newLivingCount !== prevCount) {
          const refRaw = dateOfDeath || existingDep?.dateOfDeath;
          const parsedRef = refRaw ? new Date(refRaw) : new Date();
          const { effectiveYear, effectiveMonth } = getNextYearMonth(
            !Number.isNaN(parsedRef.getTime()) ? parsedRef : new Date()
          );
          parentMember.siblingsHistory = upsertSiblingsHistoryEntry({
            existingHistory: parentMember.siblingsHistory,
            previousCount: prevCount,
            newCount: newLivingCount,
            effectiveYear,
            effectiveMonth,
          });
          parentMember.siblingsCount = newLivingCount;
          modified = true;
        }
      }

      if (modified) {
        await parentMember.save();
      }
    }

    // Respond with the updated dependent
    res.status(200).json({
      success: true,
      message: "Died status updated successfully.",
      dependent: updatedDependent,
    });
  } catch (error) {
    // Handle any server or database errors
    res.status(500).json({
      success: false,
      message: "Error updating died status.",
      error: error.message,
    });
  }
};

// Retrieve all members who are active !(deactivated or deceased without living dependents)
exports.getActiveMembers = async (req, res) => {
  try {
    const continuingMemberIds = await getDeceasedMembersWithLivingDependents();
    const members = await Member.find({
      $and: [
        {
          $or: [
            { deactivated_at: { $exists: false } }, // No deactivatedDate field
            { deactivated_at: null }, // deactivatedDate is explicitly null
          ],
        },
        {
          $or: [
            { dateOfDeath: { $exists: false } },
            { dateOfDeath: null },
            { member_id: { $in: continuingMemberIds } },
          ],
        },
      ],
    })
      .select("-password")
      .sort("member_id"); // Excludes the password field
    res.status(200).json({ success: true, data: members });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching members.",
      error: error.message,
    });
  }
};

//get admins for funeral
exports.getAdminsForFuneral = async (req, res) => {
  try {
    const { area, year, date } = req.query;
    const targetYear = date
      ? parseReferenceDate(date).getFullYear()
      : parseYearParam(year, new Date().getFullYear());
    // Generalize the area for matching
    const baseArea = String(area || "").replace(/\s*\d+$/, "").trim();

    const result = await getAdminForYear(targetYear);
    const matchedAreaAdmin =
      result && Array.isArray(result.areaAdmins) && baseArea
        ? result.areaAdmins.find(
            (aa) => aa?.area && new RegExp(`^${baseArea}`, "i").test(aa.area)
          )
        : null;

    if (result && (!baseArea || matchedAreaAdmin)) {
      // Collect all member IDs from main admins
      const memberIds = [
        result.chairman?.memberId,
        result.secretary?.memberId,
        result.viceChairman?.memberId,
        result.viceSecretary?.memberId,
        result.treasurer?.memberId,
        result.loanTreasurer?.memberId,
        result.auditor?.memberId,
        result.speakerHandler?.memberId,
        result.cemeteryInspector?.memberId,
        result.storeKeeper?.memberId,
      ];

      // If an areaAdmin is found, add its memberId and helpers' memberIds
      if (matchedAreaAdmin) {
        const { memberId, helper1, helper2 } = matchedAreaAdmin;
        memberIds.push(memberId, helper1?.memberId, helper2?.memberId);
      }

      // Filter out null/undefined values
      const uniqueMemberIds = [...new Set(memberIds.filter(Boolean))].sort(
        (a, b) => a - b
      );

      res.status(200).json(uniqueMemberIds);
    } else {
      res.status(404).json({ message: "No matching data found." });
    }
  } catch (error) {
    console.error("Error getting Admin IDs:", error.message);
    res
      .status(500)
      .json({ message: "Error getting Admin IDs", error: error.message });
  }
};

//get membership death details
exports.getMembershipDeathById = async (req, res) => {
  try {
    const { member_id } = req.query;
    // Find the member by member_id and populate dependents
    const member = await Member.findOne({ member_id })
      .populate("dependents", "name relationship dateOfDeath") // Populate dependents with necessary fields
      .select("_id member_id name dateOfDeath dependents area");

    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    // Check for deceased dependents
    const deceasedDependents = member.dependents.filter(
      (dependent) => dependent.dateOfDeath
    );

    // If member or any dependent has `dateOfDeath`, return the information
    if (member.dateOfDeath || deceasedDependents.length > 0) {
      return res.status(200).json({
        message: "Deceased member or dependents retrieved",
        data: {
          member: {
            _id: member._id,
            member_id: member.member_id,
            name: member.name,
            area: member.area,
            mob_tel: member.mob_tel,
            res_tel: member.res_tel,
            dateOfDeath: member.dateOfDeath,
          },
          dependents: deceasedDependents, // Array of deceased dependents
        },
      });
    }

    // If no `dateOfDeath` for member or dependents, return an empty array
    return res.status(200).json({
      message: "No deceased member or dependents found",
      data: [],
    });
  } catch (error) {
    console.error("Error retrieving member and dependents:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
//get membership all details for member info view
async function buildMemberAllInfo(
  identifier,
  {
    byObjectId = false,
    asOfDate = new Date(),
    strictAsOf = false,
    excludePaymentIds = [],
  } = {}
) {
  const member = await getMembershipDetails(identifier, { byObjectId });
  if (!member) {
    return null;
  }
  const member_Id = member._id;
    const validAsOf =
      asOfDate instanceof Date && !Number.isNaN(asOfDate.getTime())
        ? asOfDate
        : new Date();
    const refDate = strictAsOf ? validAsOf : new Date();
    // Get monthly membership rate for reference year
    const currentYear = refDate.getFullYear();
    const currentMonth0Based = refDate.getMonth();
    const currentMonth1Based = currentMonth0Based + 1;
    const monthlyRate = await getMonthlyRateForYear(currentYear);
    const activeSiblingsCount = getSiblingsCountForMonth(member, currentYear, currentMonth1Based);
    const membershipRate = await membershipRateForMember(
      activeSiblingsCount,
      monthlyRate
    );

    const [
      { membershipExemptStatuses, meetingExemptStatuses },
      adminCtx,
      membershipRuleSettings,
      allMeetingDatesDocs,
    ] = await Promise.all([
      getExemptionSettings(),
      getAdminByYearContext(),
      getMembershipRuleSettings(),
      Meeting.find({}).select("date").lean(),
    ]);
    const currentYearAdminDoc = adminCtx.forYear(currentYear);
    const membershipOfficerByYear = new Map();
    const getMembershipOfficerDataForYear = (yr) => {
      if (!membershipOfficerByYear.has(yr)) {
        membershipOfficerByYear.set(
          yr,
          getExemptOfficerData(adminCtx.forYear(yr), membershipExemptStatuses)
        );
      }
      return membershipOfficerByYear.get(yr);
    };
    const meetingExemptOfficerData = getExemptOfficerData(
      currentYearAdminDoc,
      meetingExemptStatuses
    );
    const isMeetingExempt = isMemberExempt(
      member,
      meetingExemptStatuses,
      meetingExemptOfficerData,
      currentYear,
      currentMonth1Based
    );
    const hasYearSpecificPaidFree =
      Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0;
    const effectiveMembershipExemptKeys = hasYearSpecificPaidFree
      ? membershipExemptStatuses.filter((s) => s !== "paid-free")
      : membershipExemptStatuses;
    const isMonthExemptFn = (yr, mo) =>
      isMemberExempt(
        member,
        effectiveMembershipExemptKeys,
        getMembershipOfficerDataForYear(yr),
        yr,
        mo
      );
    const isExemptFromMembership = isMonthExemptFn(currentYear, currentMonth1Based);
    const activeStatus = getStatusForMonth(member, currentYear, currentMonth1Based);
    const nextScheduledStatus = getNextScheduledStatusChange(
      member,
      currentYear,
      currentMonth1Based
    );

    const groupedPayments = await getAllPaymentsByMember(
      member_Id,
      strictAsOf ? { maxDate: refDate, excludePaymentIds } : {}
    );
    const fines = await getAllFinesOfMember(
      member_Id,
      strictAsOf ? { maxDate: refDate } : {}
    );

    const opening2024Due = Number(member.due2023 || 0);
    const paymentsByYear = Object.keys(groupedPayments || {}).reduce((acc, y) => {
      acc[y] = {
        memAmount: groupedPayments[y]?.totals?.memAmount || 0,
        fineAmount: groupedPayments[y]?.totals?.fineAmount || 0,
      };
      return acc;
    }, {});
    const finesByYear = Object.keys(fines || {}).reduce((acc, y) => {
      acc[y] = fines[y]?.total?.fineAmount || 0;
      return acc;
    }, {});

    const yearKeySet = new Set([
      ...Object.keys(paymentsByYear),
      ...Object.keys(finesByYear),
      String(currentYear),
    ]);
    for (let y = 2024; y <= currentYear; y++) {
      yearKeySet.add(String(y));
    }
    if (member.joined_date) {
      const parsedJoined = new Date(member.joined_date);
      if (!Number.isNaN(parsedJoined.getTime())) {
        const joinYear = parsedJoined.getFullYear();
        if (joinYear >= 2025 && joinYear <= currentYear) {
          for (let y = joinYear; y <= currentYear; y++) {
            yearKeySet.add(String(y));
          }
        }
      }
    }
    (member.paidFreeYears || []).forEach((entry) => {
      const pfYear = Number(entry?.year);
      if (Number.isInteger(pfYear) && (!strictAsOf || pfYear <= currentYear)) {
        yearKeySet.add(String(pfYear));
      }
    });

    const rateByYear = new Map();
    await Promise.all(
      Array.from(yearKeySet).map(async (y) => {
        const yi = parseInt(y, 10);
        rateByYear.set(yi, await getMonthlyRateForYear(yi));
      })
    );

    const { yearlyCarryForward, currentMembershipDue, currentFineDue } =
      computeYearlyCarryForward({
        siblingsCount: member.siblingsCount || 0,
        siblingsHistory: member.siblingsHistory || [],
        isExemptFromMembership,
        isMonthExemptFn,
        opening2024Due,
        paymentsByYear,
        finesByYear,
        rateByYear,
        currentYear,
        currentMonth: currentMonth0Based,
        joinedDate: member.joined_date,
        endDate: getMembershipEndDate(member),
        paidFreeYears: member.paidFreeYears || [],
      });

    Object.keys(groupedPayments || {}).forEach((y) => {
      if (yearlyCarryForward[y]) {
        groupedPayments[y].monthlyBaseRate = yearlyCarryForward[y].monthlyBaseRate;
        groupedPayments[y].expectedMembershipPayment = yearlyCarryForward[y].expectedBase;
      }
    });
    const loanInfo = await memberLoanInfo(member_Id);

    // Calculate totalDue - include loan installment based on unpaid months
    const hasUnpaidLoanMonths = loanInfo?.calculatedInterest?.int > 0 || loanInfo?.calculatedInterest?.penInt > 0;
    const loanInstallmentDue =
      hasUnpaidLoanMonths && loanInfo?.calculatedInterest?.installment
        ? loanInfo.calculatedInterest.installment
        : 0;

    const totalDue = currentMembershipDue + currentFineDue + loanInstallmentDue;

    const totalFinePaidAllTime = Object.values(paymentsByYear).reduce(
      (sum, yr) => sum + (yr?.fineAmount || 0),
      0
    );
    const meetingDates = allMeetingDatesDocs
      .map((m) => m.date)
      .filter((d) => !strictAsOf || (d && new Date(d) <= refDate));
    const borrowerLoanForStanding = loanInfo?.loan
      ? {
          loanNumber: loanInfo.loan.loanNumber,
          unpaidMonths: loanInfo.calculatedInterest?.overdueUnpaidMonths ?? 0,
        }
      : null;
    const guarantorOverdueLoans = (loanInfo?.asGuarantor || []).map((gLoan) => ({
      loanNumber: gLoan.loanNumber,
      borrowerMemberId: gLoan.memberId?.member_id,
      borrowerName: gLoan.memberId?.name,
      unpaidMonths: gLoan.unpaidInterestMonths || 0,
    }));
    const membershipStanding = evaluateMembershipStanding({
      member,
      isMeetingExempt,
      currentMonthlyRate: rateByYear.get(currentYear) ?? monthlyRate,
      dueWithoutLoan: currentMembershipDue + currentFineDue,
      currentFineDue,
      totalFinePaidAllTime,
      meetingDates,
      borrowerLoan: borrowerLoanForStanding,
      guarantorOverdueLoans,
      rules: membershipRuleSettings,
    });

    const loanOverdueBan = await findLoanOverdueBan({
      memberObjectId: member_Id,
      LoanModel: Loan,
      LoanPrinciplePaymentModel: LoanPrinciplePayment,
      LoanInterestPaymentModel: LoanInterestPayment,
      rules: membershipRuleSettings,
      asOfDate,
    });

    const manualBan =
      !loanOverdueBan &&
      member.isBlacklisted &&
      member.blacklistedUntil &&
      new Date(member.blacklistedUntil) > asOfDate
        ? {
            isBanned: true,
            manual: true,
            banUntil: new Date(member.blacklistedUntil),
            maxDurationMonths: membershipRuleSettings.loanMaxDurationMonths,
            banMonths: membershipRuleSettings.loanOverdueBanMonths,
          }
        : null;

    const effectiveBlacklistBan = loanOverdueBan || manualBan;

    const activeLoanForEligibility =
      loanInfo?.loan && loanInfo.loan.loanRemainingAmount > 0 ? loanInfo.loan : null;
    const activeGuarantorCount = (loanInfo?.asGuarantor || []).length;
    const maxGuarantees = membershipRuleSettings.loanMaxGuaranteesPerMember;

    const borrowerBlockers = [];
    if (activeLoanForEligibility) {
      borrowerBlockers.push({
        code: "active-loan",
        text: `${member.name} සතුව දැනට අවසන් නොකළ ණයක් (${activeLoanForEligibility.loanNumber}) ඇත`,
      });
    }
    if (membershipStanding.isTerminated) {
      borrowerBlockers.push({
        code: "membership-terminated",
        text: `සාමාජිකත්වය අහෝසි වී ඇත: ${membershipStanding.reasons.map((r) => r.text).join("; ")}`,
        reasons: membershipStanding.reasons,
      });
    } else if (membershipStanding.isSuspended) {
      borrowerBlockers.push({
        code: "membership-suspended",
        text: `සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇත: ${membershipStanding.reasons.map((r) => r.text).join("; ")}`,
        reasons: membershipStanding.reasons,
      });
    }
    if (effectiveBlacklistBan?.isBanned) {
      borrowerBlockers.push({
        code: "overdue-loan-ban",
        text: effectiveBlacklistBan.manual
          ? `මෙම සාමාජිකයා නව ණය සඳහා අසාදු ලේඛනගත (Blacklist) කර ඇත`
          : `පසුගිය ණය (${effectiveBlacklistBan.loanNumber}) මාස ${effectiveBlacklistBan.maxDurationMonths} සීමාව ඉක්මවා (මාස ${effectiveBlacklistBan.durationMonths}) සම්පූර්ණ කර ඇති බැවින් මාස ${effectiveBlacklistBan.banMonths} ක කාලයක් නව ණය සඳහා අසාදු ලේඛනගත (Blacklist) කර ඇත`,
        banDetails: effectiveBlacklistBan,
      });
    }

    const guarantorBlockers = [];
    if (membershipStanding.isTerminated) {
      guarantorBlockers.push({
        code: "membership-terminated",
        text: `සාමාජිකත්වය අහෝසි වී ඇත: ${membershipStanding.reasons.map((r) => r.text).join("; ")}`,
        reasons: membershipStanding.reasons,
      });
    } else if (membershipStanding.isSuspended) {
      guarantorBlockers.push({
        code: "membership-suspended",
        text: `සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇත: ${membershipStanding.reasons.map((r) => r.text).join("; ")}`,
        reasons: membershipStanding.reasons,
      });
    }
    if (activeGuarantorCount >= maxGuarantees) {
      guarantorBlockers.push({
        code: "max-guarantees",
        text: `දැනටමත් ණය ${activeGuarantorCount} ක් සඳහා ඇපකරුවෙකු වේ (උපරිම සීමාව: ${maxGuarantees})`,
      });
    }

    const loanEligibility = {
      canApplyForLoan: borrowerBlockers.length === 0,
      borrowerBlockers,
      canBeGuarantor: guarantorBlockers.length === 0,
      guarantorBlockers,
      activeGuarantorCount,
      maxGuarantees,
      loanOverdueBan: effectiveBlacklistBan,
      loanRules: {
        maxDurationMonths: membershipRuleSettings.loanMaxDurationMonths,
        overdueBanMonths: membershipRuleSettings.loanOverdueBanMonths,
        borrowerSuspendMonths: membershipRuleSettings.loanSuspendBorrowerMonths,
        guarantorSuspendMonths: membershipRuleSettings.loanSuspendGuarantorMonths,
        maxGuaranteesPerMember: membershipRuleSettings.loanMaxGuaranteesPerMember,
        monthlyInterestRate: membershipRuleSettings.loanMonthlyInterestRate,
        penaltyInterestRate: membershipRuleSettings.loanPenaltyInterestRate,
      },
    };

    // Determine if there's a year-specific rate for next year (so UI can show upcoming changes).
    // We read the raw setting document here so the UI can display the upcoming value
    // even if its `effectiveFrom` is in the future.
    let upcomingMembershipRate = null;
    try {
      const nextYear = currentYear + 1;
      const nextKey = `MONTHLY_MEMBERSHIP_RATE_${nextYear}`;
      const nextDoc = await SystemSettings.findOne({ settingName: nextKey });
      if (nextDoc) {
        upcomingMembershipRate = Number(nextDoc.settingValue) || null;
      }
    } catch (err) {
      console.error('Error fetching upcoming membership rate:', err);
    }

    const nextSiblingsChange = getNextScheduledSiblingsChange(
      member,
      currentYear,
      currentMonth1Based
    );
    let scheduledSiblingsChange = null;
    if (nextSiblingsChange) {
      const futureBaseRate =
        nextSiblingsChange.effectiveYear === currentYear
          ? monthlyRate
          : await getMonthlyRateForYear(nextSiblingsChange.effectiveYear);
      const futureMemberRate = await membershipRateForMember(
        nextSiblingsChange.count,
        futureBaseRate
      );
      scheduledSiblingsChange = {
        effectiveYear: nextSiblingsChange.effectiveYear,
        effectiveMonth: nextSiblingsChange.effectiveMonth,
        count: nextSiblingsChange.count,
        monthlyRate: futureMemberRate,
      };
    }

    return {
      memberDetails: member,
      activeStatus,
      scheduledStatusChange: nextScheduledStatus
        ? {
            effectiveYear: nextScheduledStatus.effectiveYear,
            effectiveMonth: nextScheduledStatus.effectiveMonth,
            status: nextScheduledStatus.status,
          }
        : null,
      membershipRate,
      currentMembershipDue,
      currentFineDue,
      fines,
      groupedPayments,
      yearlyCarryForward,
      loanInfo,
      totalDue,
      membershipStanding,
      loanEligibility,
      upcomingMembershipYear: currentYear + 1,
      upcomingMembershipRate,
      scheduledSiblingsChange,
      officerHistory: getMemberOfficerHistory(member.member_id, adminCtx.allAdminDocs),
    };
}

exports.buildMemberAllInfo = buildMemberAllInfo;

exports.getMemberAllInfoById = async (req, res) => {
  try {
    const { member_id, loan_date } = req.query;
    const parsedAsOf = loan_date ? new Date(loan_date) : new Date();
    const asOfDate = Number.isNaN(parsedAsOf.getTime()) ? new Date() : parsedAsOf;
    const memberData = await buildMemberAllInfo(member_id, { asOfDate });
    if (!memberData) {
      return res.status(404).json({ message: "Member not found", memberData: null });
    }
    return res.status(200).json({
      message: "Member information retrieved successfully",
      memberData,
    });
  } catch (error) {
    console.error("Error retrieving member full details:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Get next member ID
exports.getNextId = async (req, res) => {
  try {
    // Find the member with the highest member_id
    const highestMember = await Member.findOne({})
      .sort({ member_id: -1 }) // Sort by member_id in descending order
      .select("member_id"); // Only select the member_id field

    // Determine the next member_id
    const nextMemberId = highestMember ? highestMember.member_id + 1 : 1;

    res.status(200).json({
      success: true,
      nextMemberId,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error getting next memberId.",
      error: error.message,
    });
  }
};

//get all member ids for funeral attendance chart
exports.getMemberIdsForFuneralAttendance = async (req, res) => {
  try {
    const targetArea = req.query.area ? String(req.query.area).trim() : null;
    const referenceDate = parseReferenceDate(req.query.date);
    const [{ funeralAttendanceExemptStatuses }, adminDoc, continuingMemberIds] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(referenceDate.getFullYear()),
      getDeceasedMembersWithLivingDependents(),
    ]);
    const continuingSet = new Set(continuingMemberIds);
    const officerData = getExemptOfficerData(
      adminDoc,
      funeralAttendanceExemptStatuses,
      targetArea
    );

    const allActiveMembers = await Member.find({
      $or: [
        { deactivated_at: { $exists: false } }, // No deactivatedDate field
        { deactivated_at: null },
      ],
    })
      .select("member_id status statusHistory paidFreeYears roles dateOfDeath")
      .sort("member_id"); // Sort by member_id

    const memberIds = [];
    const exemptMemberIds = [];
    const membersWithStatus = [];
    const refYear = referenceDate.getFullYear();

    for (const m of allActiveMembers) {
      if (m.dateOfDeath && !continuingSet.has(m.member_id) && new Date(m.dateOfDeath) <= referenceDate) {
        continue;
      }

      const effectiveStatus = getStatusForDate(m, referenceDate) || 'active';
      const isExempt = isMemberExempt(m, funeralAttendanceExemptStatuses, officerData, referenceDate);
      const isPaidFreeRefYear = isMemberPaidFreeForYear(m, refYear);
      const isStatusExempt =
        (funeralAttendanceExemptStatuses.includes('paid-free') && isPaidFreeRefYear) ||
        Boolean(effectiveStatus !== 'paid-free' && funeralAttendanceExemptStatuses.includes(effectiveStatus));
      const isOfficerExempt = isExempt && !isStatusExempt;

      memberIds.push(m.member_id);
      if (isExempt) {
        exemptMemberIds.push(m.member_id);
      }
      membersWithStatus.push({
        member_id: m.member_id,
        status: effectiveStatus,
        isExempt,
        isOfficer: isOfficerExempt,
        showStatus: isExempt,
      });
    }

    res.status(200).json({
      success: true,
      memberIds: memberIds, // Keep for backward compatibility
      exemptMemberIds: exemptMemberIds,
      membersWithStatus: membersWithStatus // New detailed format
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching members.",
      error: error.message,
    });
  }
};

// Get member details for funeral attendance document printing
exports.getMembersForFuneralDocument = async (req, res) => {
  try {
    const referenceDate = parseReferenceDate(req.query.date);
    const members = await Member.find({
      $or: [
        { deactivated_at: { $exists: false } }, // No deactivatedDate field
        { deactivated_at: null },
      ],
    })
      .select("member_id name area status statusHistory") // Select required fields for document
      .sort("member_id"); // Sort by member_id

    const membersForDocument = members.map((member) => ({
      member_id: member.member_id,
      name: member.name,
      area: member.area,
      status: getStatusForDate(member, referenceDate) || 'active' // Default to 'active' if no status
    }));

    res.status(200).json({
      success: true,
      members: membersForDocument
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching member details for document.",
      error: error.message,
    });
  }
};

// Helper function is no longer needed since we're not using status codes
//get all member ids for meeting attendance chart
exports.getMembersForMeetingAttendance = async (req, res) => {
  try {
    const referenceDate = parseReferenceDate(req.query.date);
    const [{ meetingExemptStatuses }, adminDoc, continuingMemberIds] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(referenceDate.getFullYear()),
      getDeceasedMembersWithLivingDependents(),
    ]);
    const continuingSet = new Set(continuingMemberIds);
    const officerData = getExemptOfficerData(
      adminDoc,
      meetingExemptStatuses
    );

    const allActiveMembers = await Member.find({
      $or: [
        { deactivated_at: { $exists: false } }, // No deactivatedDate field
        { deactivated_at: null },
      ],
    })
      .select("member_id status statusHistory paidFreeYears roles dateOfDeath")
      .sort("member_id"); // Sort by member_id

    const memberIds = [];
    const exemptMemberIds = [];
    for (const m of allActiveMembers) {
      if (m.dateOfDeath && !continuingSet.has(m.member_id) && new Date(m.dateOfDeath) <= referenceDate) {
        continue;
      }
      memberIds.push(m.member_id);
      if (isMemberExempt(m, meetingExemptStatuses, officerData, referenceDate)) {
        exemptMemberIds.push(m.member_id);
      }
    }
    res.status(200).json({ success: true, memberIds, exemptMemberIds });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching members.",
      error: error.message,
    });
  }
};

// Get all member dues for meeting sign sheet
exports.getDueForMeetingSign = async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth(); // Months are 0-based in JS
    const currentMonth1Based = currentMonth + 1;

    const [{ membershipExemptStatuses }, adminDoc, continuingMemberIds] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(currentYear),
      getDeceasedMembersWithLivingDependents(),
    ]);
    const membershipExemptOfficerData = getExemptOfficerData(adminDoc, membershipExemptStatuses);

    // Get all active members (excluding deactivated and deceased without living dependents)
    const members = await Member.find({
      $and: [
        {
          $or: [
            { deactivated_at: { $exists: false } },
            { deactivated_at: null },
          ],
        },
        {
          $or: [
            { dateOfDeath: { $exists: false } },
            { dateOfDeath: null },
            { member_id: { $in: continuingMemberIds } },
          ],
        },
      ],
    })
      .populate("dependents", "dateOfDeath")
      .select("_id member_id name due2023 fines siblingsCount siblingsHistory status statusHistory paidFreeYears roles meetingAbsents joined_date deactivated_at dateOfDeath dependents")
      .sort("member_id");

    // Get membership payments for the current year
    const membershipPayments = await MembershipPayment.aggregate([
      {
        $match: {
          date: {
            $gte: new Date(`${currentYear}-01-01`), // Start of current year
            $lt: new Date(`${currentYear + 1}-01-01`), // Start of next year
          },
        },
      },
      {
        $group: {
          _id: "$memberId",
          totalPaid: { $sum: "$amount" },
        },
      },
    ]);
    // Convert payments to a map for quick lookup
    const membershipPaymentMap = new Map();
    membershipPayments.forEach((payment) => {
      membershipPaymentMap.set(payment._id.toString(), payment.totalPaid);
    });

    // Get fine payments for the current year
    const finePayments = await FinePayment.aggregate([
      {
        $match: {
          date: {
            $gte: new Date(`${currentYear}-01-01`), // Start of current year
            $lt: new Date(`${currentYear + 1}-01-01`), // Start of next year
          },
        },
      },
      {
        $group: {
          _id: "$memberId",
          totalPaid: { $sum: "$amount" },
        },
      },
    ]);
    // Convert payments to a map for quick lookup
    const finePaymentMap = new Map();
    finePayments.forEach((payment) => {
      finePaymentMap.set(payment._id.toString(), payment.totalPaid);
    });

    // Determine base monthly rate for the current year
    const monthlyBaseRate = await getMonthlyRateForYear(currentYear);

    // Calculate total membership dues for each member
    const memberDues = members.reduce((acc, member) => {
      const memberShipTotalPaid =
        membershipPaymentMap.get(member._id.toString()) || 0;
      const hasYearSpecificPaidFree =
        Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0;
      const effectiveExemptKeys = hasYearSpecificPaidFree
        ? membershipExemptStatuses.filter((s) => s !== "paid-free")
        : membershipExemptStatuses;
      const { startMonthIndex, endMonthIndex } = getBillableMonthRangeForYear({
        year: currentYear,
        currentYear,
        currentMonth,
        joinedDate: member.joined_date,
        hasPriorActivityBeforeJoin: Number(member.due2023 || 0) !== 0,
        endDate: getMembershipEndDate(member),
      });
      const isMonthExemptFn = (yr, mo) =>
        isMemberExempt(member, effectiveExemptKeys, membershipExemptOfficerData, yr, mo);
      const paidFreeCurrent = (member.paidFreeYears || []).find(
        (e) => Number(e.year) === currentYear
      );
      const expectedCharge = paidFreeCurrent
        ? Number(paidFreeCurrent.amount) || 0
        : calculateYearlyMembershipCharge({
            year: currentYear,
            monthlyBase: monthlyBaseRate,
            startMonthIndex,
            endMonthIndex,
            siblingsCount: member.siblingsCount || 0,
            siblingsHistory: member.siblingsHistory || [],
            isMonthExemptFn,
          }).expectedBase;
      const membershipDue = expectedCharge - memberShipTotalPaid;
      const activeStatus = getStatusForMonth(member, currentYear, currentMonth1Based);
      if (activeStatus === "free" && expectedCharge === 0 && membershipDue <= 0) {
        return acc;
      }

      const totalFines = member.fines?.reduce(
        (sum, fine) => sum + fine.amount,
        0
      );
      const fineTotalPaid = finePaymentMap.get(member._id.toString()) || 0;

      const totalDue =
        membershipDue + member.due2023 + totalFines - fineTotalPaid;

      // Mark only members with exactly 2 consecutive meeting absences
      const hasAbsents = member.meetingAbsents === 2;
      acc.push({
        member_id: member.member_id,
        totalDue: totalDue, // Total amount due
        hasConsecutiveAbsents: hasAbsents,
        status: activeStatus || 'regular',
      });
      return acc;
    }, []);

    const membersWithAbsents = memberDues.filter(m => m.hasConsecutiveAbsents);
    console.log(`Total members with consecutive absents in response: ${membersWithAbsents.length}`);
    if (membersWithAbsents.length > 0) {
      console.log("Sample members with absents:", membersWithAbsents.slice(0, 10).map(m => m.member_id));
    }

    res.status(200).json(memberDues);
  } catch (error) {
    console.error("Error fetching total dues:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

//delete a fine by fine id
exports.deleteFineById = async (req, res) => {
  try {
    const { member_id, fine_id } = req.body;

    // Find and update the member by removing the fine with the given fine_id
    const updatedMember = await Member.findOneAndUpdate(
      { member_id: member_id },
      { $pull: { fines: { _id: fine_id } } }, // Remove fine with matching _id
      { new: false }
    ).select("member_id name fines");


    if (!updatedMember) {
      return res
        .status(404)
        .json({ message: "Member not found or fine not deleted" });
    }

    res.status(200).json({
      message: "Fine deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting fine:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Sync overdue-loan post-settlement blacklists and return currently blacklisted members
exports.blacklistDueLoanMembers = async (req, res) => {
  try {
    const now = new Date();
    const rules = await getMembershipRuleSettings();
    const settledMemberIds = await Loan.distinct("memberId", {
      loanRemainingAmount: { $lte: 0 },
    });

    const activeBanMap = new Map();
    const clearBanMemberIds = [];

    await Promise.all(
      settledMemberIds.map(async (memberObjectId) => {
        if (!memberObjectId) return;
        const ban = await findLoanOverdueBan({
          memberObjectId,
          LoanModel: Loan,
          LoanPrinciplePaymentModel: LoanPrinciplePayment,
          LoanInterestPaymentModel: LoanInterestPayment,
          rules,
          asOfDate: now,
        });
        if (ban?.isBanned) {
          activeBanMap.set(String(memberObjectId), ban);
        } else {
          clearBanMemberIds.push(memberObjectId);
        }
      })
    );

    // Clear expired blacklists and any settled borrowers no longer in active ban
    await Member.updateMany(
      {
        $or: [
          { isBlacklisted: true, blacklistedUntil: { $ne: null, $lte: now } },
          ...(clearBanMemberIds.length > 0
            ? [{ _id: { $in: clearBanMemberIds }, isBlacklisted: true }]
            : []),
        ],
      },
      { isBlacklisted: false, blacklistedUntil: null }
    );

    // Persist active overdue-loan blacklists
    if (activeBanMap.size > 0) {
      await Promise.all(
        Array.from(activeBanMap.entries()).map(([memberObjectId, ban]) =>
          Member.findByIdAndUpdate(memberObjectId, {
            isBlacklisted: true,
            blacklistedUntil: ban.banUntil,
          })
        )
      );
    }

    const activeBanIds = Array.from(activeBanMap.keys());
    const memberDocs = await Member.find({
      $or: [
        ...(activeBanIds.length > 0 ? [{ _id: { $in: activeBanIds } }] : []),
        { isBlacklisted: true, blacklistedUntil: { $gt: now } },
      ],
    })
      .select("_id member_id name area mobile isBlacklisted blacklistedUntil")
      .lean();

    const blacklistedMembers = memberDocs
      .map((m) => {
        const ban = activeBanMap.get(String(m._id));
        const banUntil = ban?.banUntil || m.blacklistedUntil;
        return {
          _id: m._id,
          member_id: m.member_id,
          name: m.name,
          area: m.area,
          mobile: m.mobile,
          isBlacklisted: true,
          blacklistedUntil: banUntil,
          loanNumber: ban?.loanNumber || null,
          loanDate: ban?.loanDate || null,
          settlementDate: ban?.settlementDate || null,
          durationMonths: ban?.durationMonths || null,
          maxDurationMonths: ban?.maxDurationMonths ?? rules.loanMaxDurationMonths,
          banMonths: ban?.banMonths ?? rules.loanOverdueBanMonths,
          banUntil,
          manual: !ban,
        };
      })
      .sort((a, b) => new Date(b.banUntil) - new Date(a.banUntil));

    return res.status(200).json({
      success: true,
      rules: {
        monthlyInterestRate: rules.loanMonthlyInterestRate,
        penaltyInterestRate: rules.loanPenaltyInterestRate,
        maxDurationMonths: rules.loanMaxDurationMonths,
        banMonths: rules.loanOverdueBanMonths,
        borrowerSuspendMonths: rules.loanSuspendBorrowerMonths,
        guarantorSuspendMonths: rules.loanSuspendGuarantorMonths,
        maxGuaranteesPerMember: rules.loanMaxGuaranteesPerMember,
      },
      blacklistedMembers,
    });
  } catch (error) {
    console.error("Error syncing blacklisted members:", error);
    return res.status(500).json({
      success: false,
      message: "අසාදු ලේඛනගත සාමාජිකයින් ලබා ගැනීමේදී දෝෂයක් සිදුවිය",
    });
  }
};

// Create a new member
exports.createMember = async (req, res) => {
  try {
    const {
      member_id,
      name,
      area,
      phone,
      mobile,
      whatsApp,
      address,
      email,
      nic,
      birthday,
      siblingsCount,
      status,
      paidFreeYears,
      dependents,
      membershipCategory,
      joiningReferenceDate,
      joiningExtraMonths,
      siblingsEffectiveMonth,
      statusEffectiveMonth,
      statusHistory,
      dependentHistory,
      membershipHistory,
    } = req.body;

    // Validate required fields
    if (!member_id || !name) {
      return res.status(400).json({
        error: "Member ID and Name are required fields"
      });
    }

    // Validate & compute joining fee when membershipCategory is specified
    const validCategories = ["category-1", "category-2", "category-3"];
    let joiningMeta = {};
    if (membershipCategory) {
      if (!validCategories.includes(membershipCategory)) {
        return res.status(400).json({
          error: "වලංගු නොවන නව සාමාජිකත්ව කාණ්ඩයකි"
        });
      }
      if ((membershipCategory === "category-2" || membershipCategory === "category-3") && !joiningReferenceDate) {
        return res.status(400).json({
          error: "කාණ්ඩය 02 හෝ 03 සඳහා අදාළ ආරම්භක දිනය ඇතුලත් කළ යුතුය"
        });
      }
      const joiningFeeSettings = await getJoiningFeeSettings();
      const feeCalc = calculateJoiningFee({
        category: membershipCategory,
        referenceDate: joiningReferenceDate || null,
        extraMonthsOverride: joiningExtraMonths,
        joiningFeeSettings,
      });
      if (!feeCalc.eligible) {
        return res.status(400).json({
          error: feeCalc.ineligibleReason || "මෙම කාණ්ඩය යටතේ සාමාජිකත්වය ලබා ගත නොහැක"
        });
      }
      joiningMeta = {
        membershipCategory,
        joiningFee: feeCalc.totalFee,
        joiningReferenceDate: joiningReferenceDate ? new Date(joiningReferenceDate) : undefined,
        joiningExtraMonths: feeCalc.extraMonths,
        benefitEligibleDate: feeCalc.benefitEligibleDate,
      };
    }

    // Check if member ID already exists
    const existingMember = await Member.findOne({ member_id });
    if (existingMember) {
      return res.status(400).json({
        error: "Member ID already exists"
      });
    }

    // Check if email already exists (if provided)
    const normalizedEmail =
      typeof email === "string" && email.trim()
        ? email.trim().toLowerCase()
        : undefined;
    const normalizedNic = normalizeOptionalNic(nic);

    if (normalizedEmail) {
      const existingEmail = await Member.findOne({ email: normalizedEmail });
      if (existingEmail) {
        return res.status(400).json({
          error: "Email already exists"
        });
      }
    }

    // Check if NIC already exists (if provided)
    if (normalizedNic) {
      const existingNIC = await Member.findOne({ nic: normalizedNic });
      if (existingNIC) {
        return res.status(400).json({
          error: "NIC already exists"
        });
      }
    }

    // Create dependents first if they exist
    let dependentIds = [];
    if (dependents && Array.isArray(dependents) && dependents.length > 0) {
      const repCheck = validateRepresentativeSelection(dependents);
      if (!repCheck.valid) {
        return res.status(400).json({ error: repCheck.error });
      }
      const validDependents = dependents.filter(dep => dep.name && dep.relationship && dep.birthday);

      for (const depData of validDependents) {
        const dependent = new Dependant({
          name: depData.name.trim(),
          relationship: depData.relationship,
          birthday: new Date(depData.birthday),
          nic: normalizeOptionalNic(depData.nic) || null,
          dateOfDeath: depData.dateOfDeath ? new Date(depData.dateOfDeath) : null,
          isRepresentative: Boolean(depData.isRepresentative),
        });

        const savedDependent = await dependent.save();
        dependentIds.push(savedDependent._id);
      }
    }

    // Create new member
    const birthYear = birthday ? new Date(birthday).getFullYear().toString() : member_id.toString();
    const initialFines =
      joiningMeta.joiningFee > 0
        ? [
            {
              eventType: "joining-fee",
              amount: joiningMeta.joiningFee,
              date: new Date(),
            },
          ]
        : [];
    const normalizedPaidFreeYears =
      Array.isArray(paidFreeYears) && paidFreeYears.length > 0
        ? normalizePaidFreeYears(paidFreeYears, await getPaidFreeAnnualFee())
        : [];

    const initialSiblingsCount =
      Array.isArray(dependents) && dependents.length > 0
        ? countLivingSiblings(dependents)
        : Number(siblingsCount) || 0;
    const nowDate = new Date();
    const initialSiblingsHistory =
      initialSiblingsCount > 0
        ? [
            {
              effectiveYear: nowDate.getFullYear(),
              effectiveMonth: nowDate.getMonth() + 1,
              count: initialSiblingsCount,
              changedAt: nowDate,
            },
          ]
        : [];
    const resolvedStatus = status || "regular";
    const initialStatusHistory =
      resolvedStatus !== "regular" && TRACKED_MEMBER_STATUSES.includes(resolvedStatus)
        ? [
            {
              effectiveYear: nowDate.getFullYear(),
              effectiveMonth: nowDate.getMonth() + 1,
              status: resolvedStatus,
              changedAt: nowDate,
            },
          ]
        : [];

    const newMember = new Member({
      member_id,
      name: name.trim(),
      area: area?.trim(),
      phone,
      mobile,
      whatsApp,
      address: address?.trim(),
      email: normalizedEmail,
      nic: normalizedNic,
      birthday: birthday ? new Date(birthday) : undefined,
      siblingsCount: initialSiblingsCount,
      siblingsHistory: initialSiblingsHistory,
      status: resolvedStatus,
      statusHistory: initialStatusHistory,
      paidFreeYears: normalizedPaidFreeYears,
      ...joiningMeta,
      roles: ["member"], // Default role
      due2023: 0, // Default previous due
      meetingAbsents: 0, // Default meeting absents
      fines: initialFines,
      password: birthYear, // Set password to birth year if available, otherwise member_id
      dependents: dependentIds, // Add dependent IDs
    });

    const savedMember = await newMember.save();

    res.status(201).json({
      success: true,
      message: "Member created successfully",
      member: {
        member_id: savedMember.member_id,
        name: savedMember.name,
        area: savedMember.area,
        status: savedMember.status,
        paidFreeYears: savedMember.paidFreeYears,
        membershipCategory: savedMember.membershipCategory,
        joiningFee: savedMember.joiningFee,
        benefitEligibleDate: savedMember.benefitEligibleDate,
        joined_date: savedMember.joined_date,
        dependentsCount: dependentIds.length,
      },
    });

  } catch (error) {
    console.error("Error creating member:", error);

    // Handle duplicate key errors
    if (error.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        error: `${duplicateField} already exists`
      });
    }

    res.status(500).json({
      error: "An error occurred while creating the member",
      details: error.message,
    });
  }
};

// Get member by ID with dependents for update form
exports.getMemberForUpdate = async (req, res) => {
  try {
    const { member_id } = req.params;

    if (!member_id) {
      return res.status(400).json({
        error: "Member ID is required"
      });
    }

    // Find member and populate dependents
    const [member, allAdminDocs] = await Promise.all([
      Member.findOne({ member_id })
        .populate('dependents')
        .select('-password'), // Exclude password field
      Admin.find({}).lean(),
    ]);

    if (!member) {
      return res.status(404).json({
        error: "Member not found"
      });
    }

    const memberObj = member.toObject();
    memberObj.officerHistory = getMemberOfficerHistory(member.member_id, allAdminDocs);

    res.status(200).json({
      success: true,
      member: memberObj
    });

  } catch (error) {
    console.error("Error fetching member for update:", error);
    res.status(500).json({
      error: "An error occurred while fetching member details",
      details: error.message,
    });
  }
};

// Transfer an existing membership to one of the member's dependents
exports.transferMembershipToDependent = async (req, res) => {
  try {
    const { member_id } = req.params;
    const { dependent_id, relationshipUpdates = [], transferDate } = req.body;

    if (!member_id || !dependent_id) {
      return res.status(400).json({
        error: "Member ID and dependent ID are required"
      });
    }

    let effectiveTransferDate = new Date();
    if (transferDate !== undefined && transferDate !== null && String(transferDate).trim() !== "") {
      const parsedTransferDate = new Date(transferDate);
      if (Number.isNaN(parsedTransferDate.getTime())) {
        return res.status(400).json({ error: "Invalid transfer date" });
      }
      effectiveTransferDate = parsedTransferDate;
    }

    const member = await Member.findOne({ member_id });
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    const dependentIndex = member.dependents.findIndex(
      dependent => dependent.toString() === dependent_id
    );
    if (dependentIndex === -1) {
      return res.status(404).json({
        error: "Dependent does not belong to this member"
      });
    }

    const dependent = await Dependant.findById(dependent_id);
    if (!dependent) {
      return res.status(404).json({ error: "Dependent not found" });
    }
    if (dependent.dateOfDeath) {
      return res.status(400).json({
        error: "A deceased dependent cannot receive the membership"
      });
    }

    const remainingDependents = member.dependents.filter(
      dependentId => dependentId.toString() !== dependent_id
    );
    const updatesById = new Map(
      relationshipUpdates
        .filter(update => update.dependent_id && update.relationship)
        .map(update => [update.dependent_id.toString(), update.relationship.trim()])
    );

    let formerMemberRelationship = null;
    if (!member.dateOfDeath) {
      const formerMemberUpdate = relationshipUpdates.find(
        update => update.isFormerMember && update.relationship
      );
      if (!formerMemberUpdate) {
        return res.status(400).json({
          error: "The former member's relationship is required"
        });
      }
      if (!member.birthday) {
        return res.status(400).json({
          error: "The former member's birthday is required to add them as a dependent"
        });
      }
      formerMemberRelationship = formerMemberUpdate.relationship.trim();
    }

    for (const dependentId of remainingDependents) {
      const relationship = updatesById.get(dependentId.toString());
      if (relationship) {
        await Dependant.findByIdAndUpdate(dependentId, { relationship });
      }
    }

    if (formerMemberRelationship) {
      const formerMemberDependent = new Dependant({
        name: member.name,
        relationship: formerMemberRelationship,
        birthday: member.birthday,
        nic: normalizeOptionalNic(member.nic),
      });
      const savedFormerMember = await formerMemberDependent.save();
      remainingDependents.push(savedFormerMember._id);
    }

    const remainingDepDocs =
      remainingDependents.length > 0
        ? await Dependant.find({ _id: { $in: remainingDependents } })
            .select("relationship dateOfDeath")
            .lean()
        : [];
    const newLivingSiblingsCount = countLivingSiblings(remainingDepDocs);
    const prevSiblingsCount = member.siblingsCount || 0;

    const previousMemberName = member.name;
    const wasDeceased = Boolean(member.dateOfDeath);
    const previousDeathDate = member.dateOfDeath || null;
    member.name = dependent.name;
    member.birthday = dependent.birthday;
    member.nic = normalizeOptionalNic(dependent.nic);
    member.dateOfDeath = null;
    member.nominalMember = undefined;
    member.dependents = remainingDependents;
    if (newLivingSiblingsCount !== prevSiblingsCount) {
      const { effectiveYear, effectiveMonth } = getNextYearMonth(effectiveTransferDate);
      member.siblingsHistory = upsertSiblingsHistoryEntry({
        existingHistory: member.siblingsHistory,
        previousCount: prevSiblingsCount,
        newCount: newLivingSiblingsCount,
        effectiveYear,
        effectiveMonth,
      });
    }
    member.siblingsCount = newLivingSiblingsCount;
    member.membershipTransferredDate = effectiveTransferDate;
    member.dependentHistory = member.dependentHistory || [];
    member.dependentHistory.push({
      action: "transferred",
      dependentName: dependent.name,
      relationship: dependent.relationship,
      details: wasDeceased
        ? "සාමාජිකයා මියයාමෙන් පසු සාමාජිකත්වය මාරු කිරීම"
        : "සාමාජිකත්වය මාරු කිරීම",
      changedAt: effectiveTransferDate,
    });
    if (formerMemberRelationship) {
      member.dependentHistory.push({
        action: "added",
        dependentName: previousMemberName,
        relationship: formerMemberRelationship,
        details: "හිටපු සාමාජිකයා යැපෙන්නෙකු ලෙස",
        changedAt: effectiveTransferDate,
      });
    }
    member.transferHistory = [
      ...(Array.isArray(member.transferHistory) ? member.transferHistory : []),
      {
        transferredDate: effectiveTransferDate,
        fromName: previousMemberName,
        toName: dependent.name,
        toRelationship: dependent.relationship,
        reason: wasDeceased ? "death-transfer" : "living-transfer",
        ...(previousDeathDate ? { previousMemberDateOfDeath: previousDeathDate } : {}),
        ...(formerMemberRelationship ? { formerMemberRelationship } : {}),
        recordedAt: new Date(),
      },
    ];
    member.membershipHistory = member.membershipHistory || [];
    if (wasDeceased && previousDeathDate) {
      const dodStr = new Date(previousDeathDate).toISOString().slice(0, 10);
      const hasDeathEntry = member.membershipHistory.some(
        (e) =>
          e.eventType === "member-deceased" &&
          e.date &&
          new Date(e.date).toISOString().slice(0, 10) === dodStr
      );
      if (!hasDeathEntry) {
        member.membershipHistory.push({
          eventType: "member-deceased",
          date: previousDeathDate,
          memberName: previousMemberName,
          details: "සාමාජිකයා මියගොස් ඇත",
          recordedAt: new Date(),
        });
      }
    }
    member.membershipHistory.push({
      eventType: wasDeceased ? "transfer-after-death" : "transfer-living",
      date: effectiveTransferDate,
      memberName: previousMemberName,
      toName: dependent.name,
      toRelationship: dependent.relationship,
      details: wasDeceased
        ? "සාමාජිකයා මියයාමෙන් පසු යැපෙන්නෙකුට සාමාජිකත්වය මාරු කිරීම"
        : formerMemberRelationship
        ? `හිටපු සාමාජිකයා යැපෙන්නෙකු ලෙස (${formerMemberRelationship})`
        : "සාමාජිකත්වය යැපෙන්නෙකුට මාරු කිරීම",
      recordedAt: new Date(),
    });

    await member.save();
    await Dependant.findByIdAndDelete(dependent_id);

    const updatedMember = await Member.findById(member._id)
      .populate("dependents")
      .select("-password");

    res.status(200).json({
      success: true,
      message: "Membership transferred successfully",
      member: updatedMember
    });
  } catch (error) {
    console.error("Error transferring membership:", error);
    res.status(500).json({
      error: "An error occurred while transferring membership",
      details: error.message,
    });
  }
};

// Assign or clear a nominal member for a deceased member without changing ownership or relationships
exports.assignNominalMember = async (req, res) => {
  try {
    const { member_id } = req.params;
    const { dependent_id, effectiveDate, remarks, clear } = req.body || {};

    if (!member_id) {
      return res.status(400).json({ error: "Member ID is required" });
    }

    const member = await Member.findOne({ member_id });
    if (!member) {
      return res.status(404).json({ error: "Member not found" });
    }

    if (clear === true) {
      member.nominalMember = undefined;
      await member.save();
      const [updatedMember, allAdminDocs] = await Promise.all([
        Member.findById(member._id).populate("dependents").select("-password"),
        Admin.find({}).lean(),
      ]);
      const memberObj = updatedMember.toObject();
      memberObj.officerHistory = getMemberOfficerHistory(member.member_id, allAdminDocs);
      return res.status(200).json({
        success: true,
        message: "Nominal member cleared successfully",
        member: memberObj,
      });
    }

    if (!member.dateOfDeath) {
      return res.status(400).json({
        error: "මියගිය සාමාජිකයෙකු සඳහා පමණක් නාමික සාමාජිකත්වය නම් කළ හැක (Nominal membership can only be assigned for a deceased member)",
      });
    }

    if (!dependent_id) {
      return res.status(400).json({ error: "Dependent ID is required" });
    }

    const belongsToMember = (member.dependents || []).some(
      (depId) => depId.toString() === String(dependent_id)
    );
    if (!belongsToMember) {
      return res.status(404).json({ error: "Dependent does not belong to this member" });
    }

    const dependent = await Dependant.findById(dependent_id);
    if (!dependent) {
      return res.status(404).json({ error: "Dependent not found" });
    }
    if (dependent.dateOfDeath) {
      return res.status(400).json({
        error: "A deceased dependent cannot be assigned as nominal member",
      });
    }

    let parsedEffectiveDate = new Date();
    if (effectiveDate !== undefined && effectiveDate !== null && String(effectiveDate).trim() !== "") {
      const candidate = new Date(effectiveDate);
      if (Number.isNaN(candidate.getTime())) {
        return res.status(400).json({ error: "Invalid effective date" });
      }
      parsedEffectiveDate = candidate;
    }

    const trimmedRemarks = remarks ? String(remarks).trim() : "";

    member.nominalMember = {
      dependentId: dependent._id,
      name: dependent.name,
      relationship: dependent.relationship || "",
      effectiveDate: parsedEffectiveDate,
      remarks: trimmedRemarks,
      recordedAt: new Date(),
    };

    member.membershipHistory = member.membershipHistory || [];
    const dodStr = new Date(member.dateOfDeath).toISOString().slice(0, 10);
    const hasDeathEntry = member.membershipHistory.some(
      (e) =>
        e.eventType === "member-deceased" &&
        e.date &&
        new Date(e.date).toISOString().slice(0, 10) === dodStr
    );
    if (!hasDeathEntry) {
      member.membershipHistory.push({
        eventType: "member-deceased",
        date: member.dateOfDeath,
        memberName: member.name,
        details: "සාමාජිකයා මියගොස් ඇත",
        recordedAt: new Date(),
      });
    }

    member.membershipHistory.push({
      eventType: "nominal-membership",
      date: parsedEffectiveDate,
      memberName: member.name,
      toName: dependent.name,
      toRelationship: dependent.relationship || "",
      details:
        trimmedRemarks ||
        "මියගිය සාමාජිකයාගේ හිමිකාරිත්වය සහ සබඳතා වෙනස් නොකර නාමික සාමාජිකත්වය නම් කිරීම",
      recordedAt: new Date(),
    });

    await member.save();

    const [updatedMember, allAdminDocs] = await Promise.all([
      Member.findById(member._id).populate("dependents").select("-password"),
      Admin.find({}).lean(),
    ]);
    const memberObj = updatedMember.toObject();
    memberObj.officerHistory = getMemberOfficerHistory(member.member_id, allAdminDocs);

    return res.status(200).json({
      success: true,
      message: "Nominal member assigned successfully",
      member: memberObj,
    });
  } catch (error) {
    console.error("Error assigning nominal member:", error);
    return res.status(500).json({
      error: "An error occurred while assigning nominal member",
      details: error.message,
    });
  }
};

// Update member with dependents
exports.updateMember = async (req, res) => {
  try {
    const { member_id } = req.params;
    const {
      name,
      area,
      phone,
      mobile,
      whatsApp,
      address,
      email,
      nic,
      birthday,
      siblingsCount,
      status,
      paidFreeYears,
      dependents,
      membershipCategory,
      joiningReferenceDate,
      joiningExtraMonths,
      siblingsEffectiveMonth,
      statusEffectiveMonth,
      statusHistory,
      dependentHistory,
      membershipHistory,
    } = req.body;
    const normalizedNic = normalizeOptionalNic(nic);

    // Validate required fields
    if (!name) {
      return res.status(400).json({
        error: "Name is required"
      });
    }

    // Find the existing member
    const existingMember = await Member.findOne({ member_id });
    if (!existingMember) {
      return res.status(404).json({
        error: "Member not found"
      });
    }

    // Validate & recalculate joining fee if membershipCategory is supplied (allow clearing via "" or null)
    const validCategories = ["category-1", "category-2", "category-3"];
    const joiningUpdate = {};
    const joiningUnset = {};
    const existingFines = Array.isArray(existingMember.fines)
      ? existingMember.fines.map((f) => (f.toObject ? f.toObject() : f))
      : [];
    if (membershipCategory === "" || membershipCategory === null) {
      joiningUpdate.joiningFee = 0;
      joiningUpdate.joiningExtraMonths = 0;
      joiningUpdate.fines = existingFines.filter((f) => f.eventType !== "joining-fee");
      joiningUnset.membershipCategory = "";
      joiningUnset.joiningReferenceDate = "";
      joiningUnset.benefitEligibleDate = "";
    } else if (membershipCategory !== undefined) {
      if (!validCategories.includes(membershipCategory)) {
        return res.status(400).json({
          error: "වලංගු නොවන නව සාමාජිකත්ව කාණ්ඩයකි"
        });
      }
      if ((membershipCategory === "category-2" || membershipCategory === "category-3") && !joiningReferenceDate) {
        return res.status(400).json({
          error: "කාණ්ඩය 02 හෝ 03 සඳහා අදාළ ආරම්භක දිනය ඇතුලත් කළ යුතුය"
        });
      }
      const joiningFeeSettings = await getJoiningFeeSettings();
      const feeCalc = calculateJoiningFee({
        category: membershipCategory,
        referenceDate: joiningReferenceDate || null,
        extraMonthsOverride: joiningExtraMonths,
        joiningFeeSettings,
        asOfDate: existingMember.joined_date || new Date(),
      });
      if (!feeCalc.eligible) {
        return res.status(400).json({
          error: feeCalc.ineligibleReason || "මෙම කාණ්ඩය යටතේ සාමාජිකත්වය ලබා ගත නොහැක"
        });
      }
      joiningUpdate.membershipCategory = membershipCategory;
      joiningUpdate.joiningFee = feeCalc.totalFee;
      joiningUpdate.joiningExtraMonths = feeCalc.extraMonths;
      joiningUpdate.benefitEligibleDate = feeCalc.benefitEligibleDate;
      const existingJoiningFine = existingFines.find((f) => f.eventType === "joining-fee");
      const otherFines = existingFines.filter((f) => f.eventType !== "joining-fee");
      joiningUpdate.fines =
        feeCalc.totalFee > 0
          ? [
              ...otherFines,
              {
                eventType: "joining-fee",
                amount: feeCalc.totalFee,
                date: existingJoiningFine?.date || existingMember.joined_date || new Date(),
              },
            ]
          : otherFines;
      if (joiningReferenceDate) {
        joiningUpdate.joiningReferenceDate = new Date(joiningReferenceDate);
      } else {
        joiningUnset.joiningReferenceDate = "";
      }
    }

    // Check if email already exists for another member
    if (email && email !== existingMember.email) {
      const emailExists = await Member.findOne({
        email: email.toLowerCase(),
        member_id: { $ne: member_id }
      });
      if (emailExists) {
        return res.status(400).json({
          error: "Email already exists for another member"
        });
      }
    }

    // Check if NIC already exists for another member
    if (normalizedNic && normalizedNic !== existingMember.nic) {
      const nicExists = await Member.findOne({
        nic: normalizedNic,
        member_id: { $ne: member_id }
      });
      if (nicExists) {
        return res.status(400).json({
          error: "NIC already exists for another member"
        });
      }
    }

    // Handle dependents update
    let dependentIds = [];
    const existingDepDocs =
      Array.isArray(existingMember.dependents) && existingMember.dependents.length > 0
        ? await Dependant.find({ _id: { $in: existingMember.dependents } })
            .select("_id name relationship birthday nic dateOfDeath")
            .lean()
        : [];
    const existingDepMap = new Map(existingDepDocs.map((d) => [String(d._id), d]));
    const depChangeNow = new Date();
    const parsedSibEffForLog = parseYearMonthString(siblingsEffectiveMonth);
    const siblingEffYM = parsedSibEffForLog || getNextYearMonth(depChangeNow);
    const newDependentHistoryEntries = [];

    const preserveDeceasedOrDelete = async (depId) => {
      const existingDep = await Dependant.findById(depId);
      if (existingDep && existingDep.dateOfDeath) {
        dependentIds.push(existingDep._id);
      } else {
        if (existingDep) {
          newDependentHistoryEntries.push({
            action: "removed",
            dependentName: existingDep.name,
            relationship: existingDep.relationship,
            ...(isSiblingRelationship(existingDep.relationship) ? siblingEffYM : {}),
            changedAt: depChangeNow,
          });
        }
        await Dependant.findByIdAndDelete(depId);
      }
    };

    if (dependents && Array.isArray(dependents) && dependents.length > 0) {
      const repCheck = validateRepresentativeSelection(dependents);
      if (!repCheck.valid) {
        return res.status(400).json({ error: repCheck.error });
      }
      const validDependents = dependents.filter(dep => dep.name && dep.relationship && dep.birthday);

      // Remove existing dependents that are not in the update (preserve deceased dependents)
      if (existingMember.dependents && existingMember.dependents.length > 0) {
        for (const existingDepId of existingMember.dependents) {
          const stillExists = validDependents.find(dep => dep._id && dep._id.toString() === existingDepId.toString());
          if (!stillExists) {
            await preserveDeceasedOrDelete(existingDepId);
          }
        }
      }

      // Create or update dependents
      for (const depData of validDependents) {
        if (depData._id) {
          // Update existing dependent
          const oldDep = existingDepMap.get(String(depData._id));
          const updatedDependent = await Dependant.findByIdAndUpdate(
            depData._id,
            {
              name: depData.name.trim(),
              relationship: depData.relationship,
              birthday: new Date(depData.birthday),
              nic: depData.nic || null,
              dateOfDeath: depData.dateOfDeath ? new Date(depData.dateOfDeath) : null,
              isRepresentative: Boolean(depData.isRepresentative),
            },
            { new: true }
          );
          if (updatedDependent) {
            dependentIds.push(updatedDependent._id);
            if (!oldDep?.dateOfDeath && depData.dateOfDeath) {
              const parsedDod = new Date(depData.dateOfDeath);
              const dodLabel = !Number.isNaN(parsedDod.getTime())
                ? `මරණ දිනය: ${parsedDod.toISOString().slice(0, 10)}`
                : "";
              newDependentHistoryEntries.push({
                action: "deceased",
                dependentName: updatedDependent.name,
                relationship: updatedDependent.relationship,
                ...(dodLabel ? { details: dodLabel } : {}),
                ...(isSiblingRelationship(updatedDependent.relationship) ? siblingEffYM : {}),
                changedAt: depChangeNow,
              });
            } else if (
              oldDep &&
              (oldDep.name !== updatedDependent.name ||
                oldDep.relationship !== updatedDependent.relationship)
            ) {
              newDependentHistoryEntries.push({
                action: "updated",
                dependentName: updatedDependent.name,
                relationship: updatedDependent.relationship,
                ...(oldDep.relationship !== updatedDependent.relationship
                  ? { previousRelationship: oldDep.relationship }
                  : {}),
                ...(oldDep.name !== updatedDependent.name
                  ? { details: `${oldDep.name} → ${updatedDependent.name}` }
                  : {}),
                ...(isSiblingRelationship(oldDep.relationship) ||
                isSiblingRelationship(updatedDependent.relationship)
                  ? siblingEffYM
                  : {}),
                changedAt: depChangeNow,
              });
            }
          }
        } else {
          // Create new dependent
          const dependent = new Dependant({
            name: depData.name.trim(),
            relationship: depData.relationship,
            birthday: new Date(depData.birthday),
            nic: depData.nic || null,
            dateOfDeath: depData.dateOfDeath ? new Date(depData.dateOfDeath) : null,
            isRepresentative: Boolean(depData.isRepresentative),
          });

          const savedDependent = await dependent.save();
          dependentIds.push(savedDependent._id);
          newDependentHistoryEntries.push({
            action: "added",
            dependentName: savedDependent.name,
            relationship: savedDependent.relationship,
            ...(isSiblingRelationship(savedDependent.relationship) ? siblingEffYM : {}),
            changedAt: depChangeNow,
          });
        }
      }
    } else {
      // No dependents provided, remove existing living ones (preserve deceased dependents)
      if (existingMember.dependents && existingMember.dependents.length > 0) {
        for (const existingDepId of existingMember.dependents) {
          await preserveDeceasedOrDelete(existingDepId);
        }
      }
    }

    const paidFreeUpdate =
      paidFreeYears !== undefined
        ? {
            paidFreeYears: normalizePaidFreeYears(
              paidFreeYears,
              await getPaidFreeAnnualFee()
            ),
          }
        : {};

    const updatedDepDocs =
      dependentIds.length > 0
        ? await Dependant.find({ _id: { $in: dependentIds } })
            .select("relationship dateOfDeath")
            .lean()
        : [];
    const nextSiblingsCount =
      dependents !== undefined
        ? countLivingSiblings(updatedDepDocs)
        : siblingsCount !== undefined
        ? Math.max(0, Number(siblingsCount) || 0)
        : existingMember.siblingsCount || 0;
    const prevSiblingsCount = existingMember.siblingsCount || 0;
    let siblingsHistoryUpdate = {};
    if (nextSiblingsCount !== prevSiblingsCount) {
      const parsedEff = parseYearMonthString(siblingsEffectiveMonth);
      const { effectiveYear, effectiveMonth } = parsedEff || getNextYearMonth(new Date());
      siblingsHistoryUpdate = {
        siblingsHistory: upsertSiblingsHistoryEntry({
          existingHistory: existingMember.siblingsHistory,
          previousCount: prevSiblingsCount,
          newCount: nextSiblingsCount,
          effectiveYear,
          effectiveMonth,
        }),
      };
    }

    const prevStatus = existingMember.status || "regular";
    const nextStatus = status || "regular";
    const hasSubmittedStatusHistory = Array.isArray(statusHistory);
    const baseStatusHistory = hasSubmittedStatusHistory
      ? normalizeStatusHistory(statusHistory)
      : normalizeStatusHistory(existingMember.statusHistory);

    let finalStatus = nextStatus;
    let statusHistoryUpdate = {};

    const latestBaseStatus =
      baseStatusHistory.length > 0
        ? baseStatusHistory[baseStatusHistory.length - 1].status
        : prevStatus;
    const isDirectHistorySyncOnly =
      hasSubmittedStatusHistory &&
      nextStatus === latestBaseStatus &&
      !parseYearMonthString(statusEffectiveMonth);

    if (nextStatus === "paid-free") {
      if (hasSubmittedStatusHistory) {
        statusHistoryUpdate = { statusHistory: baseStatusHistory };
      }
    } else if (nextStatus !== prevStatus && !isDirectHistorySyncOnly) {
      const parsedStatusEff = parseYearMonthString(statusEffectiveMonth);
      const { effectiveYear, effectiveMonth } =
        parsedStatusEff || getDefaultEffectiveYearMonthForStatus(nextStatus, new Date());
      const updatedStatusHist = upsertStatusHistoryEntry({
        existingHistory: baseStatusHistory,
        previousStatus: prevStatus,
        newStatus: nextStatus,
        effectiveYear,
        effectiveMonth,
      });
      statusHistoryUpdate = { statusHistory: updatedStatusHist };
      if (updatedStatusHist.length > 0) {
        finalStatus = updatedStatusHist[updatedStatusHist.length - 1].status;
      }
    } else if (hasSubmittedStatusHistory) {
      statusHistoryUpdate = { statusHistory: baseStatusHistory };
      if (baseStatusHistory.length > 0) {
        finalStatus = baseStatusHistory[baseStatusHistory.length - 1].status;
      }
    }

    const hasSubmittedDepHistory = Array.isArray(dependentHistory);
    const depHistorySetUpdate = hasSubmittedDepHistory
      ? {
          dependentHistory: [
            ...normalizeDependentHistory(dependentHistory),
            ...newDependentHistoryEntries,
          ],
        }
      : {};

    const membershipHistoryUpdate = Array.isArray(membershipHistory)
      ? { membershipHistory: normalizeMembershipHistory(membershipHistory) }
      : {};

    // Update member
    const updateOps = {
      $set: {
        name: name.trim(),
        area: area?.trim(),
        phone,
        mobile,
        whatsApp,
        address: address?.trim(),
        email: email?.toLowerCase(),
        nic: normalizedNic,
        birthday: birthday ? new Date(birthday) : undefined,
        siblingsCount: nextSiblingsCount,
        status: finalStatus,
        dependents: dependentIds,
        ...siblingsHistoryUpdate,
        ...statusHistoryUpdate,
        ...depHistorySetUpdate,
        ...membershipHistoryUpdate,
        ...paidFreeUpdate,
        ...joiningUpdate,
      },
    };
    if (Object.keys(joiningUnset).length > 0) {
      updateOps.$unset = joiningUnset;
    }
    if (!hasSubmittedDepHistory && newDependentHistoryEntries.length > 0) {
      updateOps.$push = {
        dependentHistory: { $each: newDependentHistoryEntries },
      };
    }

    const updatedMember = await Member.findOneAndUpdate(
      { member_id },
      updateOps,
      { new: true, runValidators: true }
    ).populate('dependents');

    res.status(200).json({
      success: true,
      message: "Member updated successfully",
      member: {
        member_id: updatedMember.member_id,
        name: updatedMember.name,
        area: updatedMember.area,
        status: updatedMember.status,
        paidFreeYears: updatedMember.paidFreeYears,
        siblingsCount: updatedMember.siblingsCount,
        siblingsHistory: updatedMember.siblingsHistory,
        statusHistory: updatedMember.statusHistory,
        dependentHistory: updatedMember.dependentHistory,
        membershipHistory: updatedMember.membershipHistory,
        membershipCategory: updatedMember.membershipCategory,
        joiningFee: updatedMember.joiningFee,
        joiningReferenceDate: updatedMember.joiningReferenceDate,
        joiningExtraMonths: updatedMember.joiningExtraMonths,
        benefitEligibleDate: updatedMember.benefitEligibleDate,
        dependentsCount: dependentIds.length,
      },
    });

  } catch (error) {
    console.error("Error updating member:", error);

    // Handle duplicate key errors
    if (error.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        error: `${duplicateField} already exists`
      });
    }

    res.status(500).json({
      error: "An error occurred while updating the member",
      details: error.message,
    });
  }
};

// Delete member and all related data
exports.deleteMember = async (req, res) => {
  try {
    const { member_id } = req.params;

    // Find the member to delete
    const member = await Member.findOne({ member_id });
    if (!member) {
      return res.status(404).json({
        error: "Member not found"
      });
    }

    // Delete all dependents
    if (member.dependents && member.dependents.length > 0) {
      await Dependant.deleteMany({ _id: { $in: member.dependents } });
    }

    // Delete related data
    const memberId = member._id;

    // Delete membership payments
    await MembershipPayment.deleteMany({ memberId });

    // Delete fine payments
    await FinePayment.deleteMany({ memberId });

    // Delete loan payments if member has loans
    const loans = await Loan.find({ memberId });
    for (const loan of loans) {
      await LoanPrinciplePayment.deleteMany({ loanId: loan._id });
      await LoanInterestPayment.deleteMany({ loanId: loan._id });
      await PenaltyIntPayment.deleteMany({ loanId: loan._id });
    }

    // Delete loans
    await Loan.deleteMany({ memberId });

    // Delete member from funeral records (as attendee)
    await Funeral.updateMany(
      { attendees: memberId },
      { $pull: { attendees: memberId } }
    );

    // Delete member from meeting attendance
    await Meeting.updateMany(
      { attendees: memberId },
      { $pull: { attendees: memberId } }
    );

    // Finally delete the member
    await Member.findOneAndDelete({ member_id });

    res.status(200).json({
      success: true,
      message: "Member and all related data deleted successfully"
    });

  } catch (error) {
    console.error("Error deleting member:", error);
    res.status(500).json({
      error: "An error occurred while deleting the member",
      details: error.message,
    });
  }
};

// Get all members with their membership status (for vice-secretary roster)
exports.getAllMembersWithStatus = async (req, res) => {
  try {
    const now = new Date();
    const nowYear = now.getFullYear();
    const nowMonth = now.getMonth() + 1;
    const [members, continuingMemberIds] = await Promise.all([
      Member.find({})
        .select("member_id name area mobile whatsApp address status statusHistory paidFreeYears joined_date deactivated_at dateOfDeath")
        .sort({ member_id: 1 })
        .lean(),
      getDeceasedMembersWithLivingDependents(),
    ]);

    const continuingSet = new Set(continuingMemberIds);

    const summary = {
      regular: 0,
      "funeral-free": 0,
      "attendance-free": 0,
      "paid-free": 0,
      free: 0,
      suspended: 0,
      canceled: 0,
      deactivated: 0,
      deceased: 0,
      activeTotal: 0,
      deactivatedTotal: 0,
      deceasedTotal: 0,
      inactiveTotal: 0,
      grandTotal: members.length,
    };

    const formattedMembers = members.map((member) => {
      const isDeactivated = member.deactivated_at != null;
      const isDeceased = member.dateOfDeath != null && !continuingSet.has(member.member_id);
      const isInactive = isDeactivated || isDeceased;
      const isPaidFreeNow =
        member.status === "paid-free" &&
        (!Array.isArray(member.paidFreeYears) ||
          member.paidFreeYears.length === 0 ||
          isMemberPaidFreeForYear(member, nowYear));
      const rawStatus = isPaidFreeNow ? "paid-free" : getStatusForDate(member, now);
      const effectiveStatus = isDeactivated ? "deactivated" : isDeceased ? "deceased" : rawStatus;
      const nextScheduledStatus = !isInactive
        ? getNextScheduledStatusChange(member, nowYear, nowMonth)
        : null;

      if (summary[effectiveStatus] === undefined) {
        summary[effectiveStatus] = 0;
      }
      summary[effectiveStatus] += 1;

      if (isDeactivated) {
        summary.deactivatedTotal += 1;
        summary.inactiveTotal += 1;
      } else if (isDeceased) {
        summary.deceasedTotal += 1;
        summary.inactiveTotal += 1;
      } else {
        summary.activeTotal += 1;
      }

      return {
        member_id: member.member_id,
        name: member.name,
        area: member.area,
        mobile: member.mobile,
        whatsApp: member.whatsApp,
        address: member.address,
        joined_date: member.joined_date,
        deactivated_at: member.deactivated_at,
        dateOfDeath: member.dateOfDeath,
        rawStatus,
        isDeactivated,
        isDeceased,
        isInactive,
        status: effectiveStatus,
        scheduledStatusChange: nextScheduledStatus
          ? {
              effectiveYear: nextScheduledStatus.effectiveYear,
              effectiveMonth: nextScheduledStatus.effectiveMonth,
              status: nextScheduledStatus.status,
            }
          : null,
      };
    });

    res.status(200).json({
      success: true,
      count: formattedMembers.length,
      summary,
      members: formattedMembers,
    });
  } catch (error) {
    console.error("Error fetching all members with status:", error);
    res.status(500).json({
      success: false,
      error: "An error occurred while fetching all members",
      details: error.message,
    });
  }
};

// Search members by area
exports.searchMembersByArea = async (req, res) => {
  try {
    const { area } = req.query;

    if (!area) {
      return res.status(400).json({
        error: "Area parameter is required"
      });
    }

    // Search for members in the specified area (including deceased members)
    const members = await Member.find({
      area: area,
      $or: [
        { deactivated_at: { $exists: false } }, // No deactivated_at field
        { deactivated_at: null }, // deactivated_at is null
        { dateOfDeath: { $ne: null } }, // Include deceased members of the area
      ],
    })
      .select("member_id name area mobile whatsApp address status joined_date dateOfDeath nominalMember deactivated_at")
      .sort({ member_id: 1 }); // Sort by member_id

    res.status(200).json({
      success: true,
      area: area,
      count: members.length,
      members: members,
    });

  } catch (error) {
    console.error("Error searching members by area:", error);
    res.status(500).json({
      error: "An error occurred while searching members",
      details: error.message,
    });
  }
};

// Search members by name
exports.searchMembersByName = async (req, res) => {
  try {
    const { name } = req.query;

    if (!name) {
      return res.status(400).json({
        error: "Name parameter is required"
      });
    }

    // Use aggregation to search both member names and dependent names
    const members = await Member.aggregate([
      // Match active members only
      {
        $match: {
          $or: [
            { deactivated_at: { $exists: false } },
            { deactivated_at: null },
          ]
        }
      },
      // Lookup dependents
      {
        $lookup: {
          from: "dependents", // Collection name in MongoDB
          localField: "dependents",
          foreignField: "_id",
          as: "dependents"
        }
      },
      // Match members whose name OR any dependent's name matches
      {
        $match: {
          $or: [
            { name: { $regex: name, $options: 'i' } }, // Member name matches
            { "dependents.name": { $regex: name, $options: 'i' } } // Any dependent name matches
          ]
        }
      },
      // Project the fields we need
      {
        $project: {
          member_id: 1,
          name: 1,
          area: 1,
          mobile: 1,
          whatsApp: 1,
          address: 1,
          status: 1,
          joined_date: 1,
          dependents: {
            name: 1,
            relationship: 1,
            dateOfDeath: 1
          }
        }
      },
      // Sort by member_id
      {
        $sort: { member_id: 1 }
      }
    ]);

    // Add match information
    const membersWithMatchInfo = members.map(member => {
      // Check if member name matches
      const memberNameMatches = member.name.toLowerCase().includes(name.toLowerCase());

      // Check which dependents match
      const matchingDependents = member.dependents.filter(dep =>
        dep.name.toLowerCase().includes(name.toLowerCase())
      );

      // Add match information
      member.matchInfo = {
        memberNameMatches,
        matchingDependents: matchingDependents.map(dep => ({
          name: dep.name,
          relationship: dep.relationship
        }))
      };

      return member;
    });

    res.status(200).json({
      success: true,
      searchTerm: name,
      count: membersWithMatchInfo.length,
      members: membersWithMatchInfo,
    });

  } catch (error) {
    console.error("Error searching members by name:", error);
    res.status(500).json({
      error: "An error occurred while searching members",
      details: error.message,
    });
  }
};

// Get all unique areas from members
exports.getAreas = async (req, res) => {
  try {
    const areas = await Member.distinct('area');
    const filteredAreas = areas.filter(area => area && area.trim() !== '');

    res.status(200).json({
      success: true,
      areas: filteredAreas.sort(),
    });
  } catch (error) {
    console.error("Error fetching areas:", error);
    res.status(500).json({
      error: "An error occurred while fetching areas",
      details: error.message,
    });
  }
};

// Get members for collection list - excludes certain roles, free members, and area admin
exports.getMembersForCollection = async (req, res) => {
  try {
    const { area } = req.query;

    if (!area) {
      return res.status(400).json({
        success: false,
        error: "Area parameter is required"
      });
    }

    const includeAdmins = req.query.includeAdmins === 'true' || req.query.includeAdmins === '1';
    const includeFree = req.query.includeFree === 'true' || req.query.includeFree === '1';

    // Build base query and resolve Admin document for the collection date's year
    const referenceDate = parseReferenceDate(req.query.date);
    const [adminDoc, { collectionExemptStatuses }] = await Promise.all([
      getAdminForYear(referenceDate.getFullYear()),
      getExemptionSettings(),
    ]);
    const collectionOfficerData = getExemptOfficerData(
      adminDoc,
      collectionExemptStatuses,
      area
    );
    const {
      exemptOfficerRoles,
      exemptOfficerMemberIds,
    } = collectionOfficerData;
    const { exemptOfficerMemberIds: mainOfficerOnlyIds } = getExemptOfficerData(
      adminDoc,
      exemptOfficerRoles,
      null
    );
    const mainOfficerIdSet = new Set(mainOfficerOnlyIds);

    const baseQuery = { area: area }

    // Exclude deactivated and deceased members from collection lists.
    // Be defensive: some rows may have malformed values (e.g. string "null") stored in
    // deactivated_at. We treat members as active only when deactivated_at is missing or null
    // (or stored as a non-date string), and when dateOfDeath is missing/null.
    const activeDeactivatedCondition = {
      $or: [
        { deactivated_at: { $exists: false } },
        { deactivated_at: null },
        { deactivated_at: { $type: 'string' } }
      ]
    }

    // Allow members who are not deceased, OR deceased but whose membership continues because
    // they still have at least one living dependent registered in the system.
    const continuingMemberIds = await getDeceasedMembersWithLivingDependents();
    const noDeathCondition = {
      $or: [
        { dateOfDeath: { $exists: false } },
        { dateOfDeath: null },
        { member_id: { $in: continuingMemberIds } }
      ]
    }

    // merge into baseQuery
    baseQuery.$and = [activeDeactivatedCondition, noDeathCondition]

    const rawMembers = await Member.find(baseQuery)
      .select('member_id name area status statusHistory paidFreeYears roles')
      .sort({ member_id: 1 })

    const members = rawMembers.filter((m) => {
      if (!includeFree && isMemberExempt(m, collectionExemptStatuses, null, referenceDate)) {
        return false
      }
      if (!includeAdmins) {
        const hasOfficerRole =
          Array.isArray(m.roles) && m.roles.some((r) => exemptOfficerRoles.includes(r))
        if (hasOfficerRole || exemptOfficerMemberIds.includes(m.member_id)) {
          return false
        }
      }
      return true
    })

    // Attach explicit flags so frontend can style area admins and officers differently
    // Identify main admin id and helper ids for this area (if present in adminDoc)
    let areaAdminMainId = null
    const areaHelperIds = []
    if (adminDoc && adminDoc.areaAdmins) {
      const areaAdmin = adminDoc.areaAdmins.find(a => a.area && area.startsWith(a.area))
      if (areaAdmin) {
        if (areaAdmin.memberId) areaAdminMainId = areaAdmin.memberId
        if (areaAdmin.helper1 && areaAdmin.helper1.memberId) areaHelperIds.push(areaAdmin.helper1.memberId)
        if (areaAdmin.helper2 && areaAdmin.helper2.memberId) areaHelperIds.push(areaAdmin.helper2.memberId)
      }
    }

    const membersWithFlags = members.map(m => {
      const obj = m.toObject()
      const effectiveStatus = getStatusForDate(obj, referenceDate)
      const isAreaAdmin = Boolean(areaAdminMainId && areaAdminMainId === obj.member_id)
      const isAreaHelper = areaHelperIds.includes(obj.member_id)
      const hasPrivilegedRole = Array.isArray(obj.roles) && obj.roles.some(r => exemptOfficerRoles.includes(r))
      const isOfficer = mainOfficerIdSet.has(obj.member_id) || hasPrivilegedRole
      const isFree =
        collectionExemptStatuses.includes(effectiveStatus) ||
        (collectionExemptStatuses.includes('paid-free') &&
          isMemberPaidFreeForYear(obj, referenceDate.getFullYear()))
      const isPrivileged = isMemberExempt(obj, collectionExemptStatuses, collectionOfficerData, referenceDate)
      return { ...obj, status: effectiveStatus, isAreaAdmin, isAreaHelper, isOfficer, isFree, isPrivileged }
    })

    res.status(200).json({
      success: true,
      area: area,
      count: membersWithFlags.length,
      members: membersWithFlags,
      includedAdmins: includeAdmins,
      exemptions: {
        collectionExemptStatuses,
      },
    });

  } catch (error) {
    console.error("Error fetching members for collection:", error);
    res.status(500).json({
      success: false,
      error: "An error occurred while fetching members for collection",
      details: error.message,
    });
  }
};

// Public endpoint: get free/attendance-free/funeral-free members for landing page (no auth)
exports.getMembersStatusPublic = async (req, res) => {
  try {
    // Optional limit query param (0 or missing = no limit)
    const limitRaw = parseInt(req.query.limit, 10)
    const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? limitRaw : null

    // Defensive conditions: exclude deactivated/deceased
    const activeDeactivatedCondition = {
      $or: [
        { deactivated_at: { $exists: false } },
        { deactivated_at: null },
        { deactivated_at: { $type: 'string' } }
      ]
    }

    // Allow members who are not deceased, OR deceased but whose membership continues because
    // they still have at least one living dependent registered in the system.
    const continuingMemberIds = await getDeceasedMembersWithLivingDependents()
    const noDeathCondition = {
      $or: [
        { dateOfDeath: { $exists: false } },
        { dateOfDeath: null },
        { member_id: { $in: continuingMemberIds } }
      ]
    }

    const baseAnd = [activeDeactivatedCondition, noDeathCondition]
    const now = new Date()
    const currentYear = now.getFullYear()

    const allActiveMembers = await Member.find({ $and: baseAnd })
      .select('member_id name area status statusHistory paidFreeYears')
      .sort({ member_id: 1 })
      .lean()

    const freeAll = []
    const paidFreeAll = []
    const attendanceAll = []
    const funeralAll = []

    for (const m of allActiveMembers) {
      const effectiveStatus = getStatusForDate(m, now)
      const isPaidFreeNow =
        isMemberPaidFreeForYear(m, currentYear) &&
        (m.status === 'paid-free' ||
          (Array.isArray(m.paidFreeYears) && m.paidFreeYears.length > 0))
      if (isPaidFreeNow) {
        paidFreeAll.push({ ...m, status: 'paid-free' })
      } else if (effectiveStatus === 'free') {
        freeAll.push({ ...m, status: 'free' })
      } else if (effectiveStatus === 'attendance-free') {
        attendanceAll.push({ ...m, status: 'attendance-free' })
      } else if (effectiveStatus === 'funeral-free') {
        funeralAll.push({ ...m, status: 'funeral-free' })
      }
    }

    const freeMembers = limit ? freeAll.slice(0, limit) : freeAll
    const paidFreeMembers = limit ? paidFreeAll.slice(0, limit) : paidFreeAll
    const attendanceMembers = limit ? attendanceAll.slice(0, limit) : attendanceAll
    const funeralMembers = limit ? funeralAll.slice(0, limit) : funeralAll
    const totalActiveMembers = allActiveMembers.length

    res.status(200).json({
      success: true,
      counts: {
        free: freeMembers.length,
        paidFree: paidFreeMembers.length,
        attendanceFree: attendanceMembers.length,
        funeralFree: funeralMembers.length,
        totalActive: totalActiveMembers
      },
      free: freeMembers,
      paidFree: paidFreeMembers,
      attendanceFree: attendanceMembers,
      funeralFree: funeralMembers
    })
  } catch (error) {
    console.error('Error fetching free members for landing:', error)
    res.status(500).json({ success: false, error: 'Error fetching free members' })
  }
}

// Get members for collection marking - excludes only free members
exports.getMembersForCollectionMarking = async (req, res) => {
  try {
    const { area } = req.query;

    if (!area) {
      return res.status(400).json({
        success: false,
        error: "Area parameter is required"
      });
    }

    // Be defensive about the shape of deactivated_at in the DB.
    // Exclude any member where deactivated_at is set to a non-empty value.
    // Allow members where deactivated_at is missing, null, or an empty/placeholder string.
    // Build a query that avoids attempting to cast bad string values to Date.
    // Some DB rows mistakenly store strings like "null" in the deactivated_at field
    // which is defined as a Date in the schema. Matching against those raw strings
    // can cause Mongoose to attempt a Date cast and throw. To be defensive we:
    //  - include documents where deactivated_at does not exist
    //  - include documents where deactivated_at is null
    //  - include documents where deactivated_at is stored as a string (invalid but present)
    // This ensures members with invalid deactivated values are treated as "active" for marking.
    // Exclude deactivated or deceased members defensively
    const activeDeactivatedCondition = {
      $or: [
        { deactivated_at: { $exists: false } },
        { deactivated_at: null },
        { deactivated_at: { $type: "string" } }
      ]
    }

    // Allow members who are not deceased, OR deceased but whose membership continues because
    // they still have at least one living dependent registered in the system.
    const continuingMemberIds = await getDeceasedMembersWithLivingDependents();
    const noDeathCondition = {
      $or: [
        { dateOfDeath: { $exists: false } },
        { dateOfDeath: null },
        { member_id: { $in: continuingMemberIds } }
      ]
    }

    const referenceDate = parseReferenceDate(req.query.date);
    const [{ extraDonationExemptStatuses }, adminDoc] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(referenceDate.getFullYear()),
    ]);
    const officerData = getExemptOfficerData(
      adminDoc,
      extraDonationExemptStatuses,
      area
    );

    const markingQuery = {
      area: area,
      $and: [activeDeactivatedCondition, noDeathCondition],
    };

    const allAreaMembers = await Member.find(markingQuery)
      .select('member_id name area status statusHistory paidFreeYears roles')
      .sort({ member_id: 1 });

    const members = allAreaMembers
      .filter((m) => !isMemberExempt(m, extraDonationExemptStatuses, officerData, referenceDate))
      .map((m) => {
        const obj = m.toObject();
        return { ...obj, status: getStatusForDate(obj, referenceDate) };
      });

    res.status(200).json({
      success: true,
      area: area,
      count: members.length,
      members: members,
      exemptions: {
        extraDonationExemptStatuses,
      },
    });

  } catch (error) {
    console.error("Error fetching members for collection marking:", error);
    res.status(500).json({
      success: false,
      error: "An error occurred while fetching members for collection marking",
      details: error.message,
    });
  }
};

// Get member details for common work attendance document printing
exports.getMembersForCommonWorkDocument = async (req, res) => {
  try {
    const targetArea = req.query.area ? String(req.query.area).trim() : null;
    const referenceDate = parseReferenceDate(req.query.date);
    const continuingMemberIds = await getDeceasedMembersWithLivingDependents();
    const [
      { commonWorkExemptStatuses, funeralAttendanceExemptStatuses },
      adminDoc,
      allMembers,
    ] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(referenceDate.getFullYear()),
      Member.find({})
        .select("member_id name area status statusHistory paidFreeYears roles deactivated_at dateOfDeath nominalMember")
        .sort("member_id"),
    ]);

    const commonWorkOfficerData = getExemptOfficerData(
      adminDoc,
      commonWorkExemptStatuses
    );
    const funeralAttendanceOfficerData = getExemptOfficerData(
      adminDoc,
      funeralAttendanceExemptStatuses,
      targetArea
    );

    const membersForDocument = allMembers.map((member) => {
      // Check if member is deactivated or deceased.
      // A dead member whose dependents continue the membership should NOT be treated as
      // deceased for document purposes — show them with their real name/area rather than a
      // blank row. continuingMemberIds (computed above) holds those member IDs.
      const isDeactivated = member.deactivated_at != null;
      const isDeceased = member.dateOfDeath != null && !continuingMemberIds.includes(member.member_id);

      // For deactivated/deceased members, return blank row structure
      if (isDeactivated || isDeceased) {
        return {
          member_id: member.member_id,
          name: '', // Keep name blank
          area: '', // Keep area blank
          nominalMemberName: null,
          status: isDeactivated ? 'deactivated' : 'deceased',
          isDeactivated: isDeactivated,
          isDeceased: isDeceased,
          isOfficer: false,
          isCommonWorkExempt: false,
          isCommonWorkOfficer: false,
          isFuneralAttendanceExempt: false,
          isFuneralAttendanceOfficer: false,
        };
      }

      const effectiveStatus = getStatusForDate(member, referenceDate);
      const isPaidFreeRefYear = isMemberPaidFreeForYear(member, referenceDate.getFullYear());
      const isCommonWorkStatusExempt =
        (commonWorkExemptStatuses.includes('paid-free') && isPaidFreeRefYear) ||
        Boolean(effectiveStatus && effectiveStatus !== 'paid-free' && commonWorkExemptStatuses.includes(effectiveStatus));
      const isCommonWorkExempt = isMemberExempt(
        member,
        commonWorkExemptStatuses,
        commonWorkOfficerData,
        referenceDate
      );
      const isCommonWorkOfficer = isCommonWorkExempt && !isCommonWorkStatusExempt;

      const isFuneralAttendanceStatusExempt =
        (funeralAttendanceExemptStatuses.includes('paid-free') && isPaidFreeRefYear) ||
        Boolean(effectiveStatus && effectiveStatus !== 'paid-free' && funeralAttendanceExemptStatuses.includes(effectiveStatus));
      const isFuneralAttendanceExempt = isMemberExempt(
        member,
        funeralAttendanceExemptStatuses,
        funeralAttendanceOfficerData,
        referenceDate
      );
      const isFuneralAttendanceOfficer =
        isFuneralAttendanceExempt && !isFuneralAttendanceStatusExempt;

      return {
        member_id: member.member_id,
        name: member.name,
        area: member.area,
        nominalMemberName: member.nominalMember?.name ? String(member.nominalMember.name).trim() : null,
        status: effectiveStatus || 'active',
        isDeactivated: false,
        isDeceased: false,
        isOfficer: isCommonWorkOfficer,
        isCommonWorkExempt,
        isCommonWorkOfficer,
        isFuneralAttendanceExempt,
        isFuneralAttendanceOfficer,
      };
    });

    res.status(200).json({
      success: true,
      members: membersForDocument,
      exemptions: {
        commonWorkExemptStatuses,
        funeralAttendanceExemptStatuses,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching member details for common work document.",
      error: error.message,
    });
  }
};

// Get all active members with their due/remaining amounts
exports.getAllMembersDue = async (req, res) => {
    try {
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        const continuingMemberIds = await getDeceasedMembersWithLivingDependents();
        const activeMembers = await Member.find({
            $and: [
                { $or: [{ deactivated_at: { $exists: false } }, { deactivated_at: null }] },
                {
                    $or: [
                        { dateOfDeath: { $exists: false } },
                        { dateOfDeath: null },
                        { member_id: { $in: continuingMemberIds } },
                    ],
                },
            ],
        })
            .sort({ member_id: 1 })
            .populate('dependents', 'dateOfDeath')
            .select('_id member_id name siblingsCount siblingsHistory due2023 fines status statusHistory paidFreeYears roles joined_date deactivated_at dateOfDeath nominalMember dependents meetingAbsents joiningFee')
            .lean();

        const memberObjectIds = activeMembers.map((m) => m._id);

        const [
            { membershipExemptStatuses, meetingExemptStatuses },
            adminCtx,
            membershipRuleSettings,
            allMembershipPayments,
            allFinePayments,
            allFunerals,
            allMeetings,
            allCommonWorks,
            activeLoans,
        ] = await Promise.all([
            getExemptionSettings(),
            getAdminByYearContext(),
            getMembershipRuleSettings(),
            MembershipPayment.find({ memberId: { $in: memberObjectIds } })
                .select('memberId date amount')
                .lean(),
            FinePayment.find({ memberId: { $in: memberObjectIds } })
                .select('memberId date amount')
                .lean(),
            Funeral.find({}).select('_id date').lean(),
            Meeting.find({}).select('_id date').lean(),
            CommonWork.find({}).select('_id date').lean(),
            Loan.find({
                loanRemainingAmount: { $gt: 0 },
                $or: [
                    { memberId: { $in: memberObjectIds } },
                    { guarantor1Id: { $in: memberObjectIds } },
                    { guarantor2Id: { $in: memberObjectIds } },
                ],
            })
                .select('_id memberId loanNumber loanDate loanAmount loanRemainingAmount guarantor1Id guarantor2Id')
                .populate('memberId', 'member_id name')
                .lean(),
        ]);

        const currentYearAdminDoc = adminCtx.forYear(currentYear);
        const membershipOfficerByYear = new Map();
        const getMembershipOfficerDataForYear = (yr) => {
            if (!membershipOfficerByYear.has(yr)) {
                membershipOfficerByYear.set(
                    yr,
                    getExemptOfficerData(adminCtx.forYear(yr), membershipExemptStatuses)
                );
            }
            return membershipOfficerByYear.get(yr);
        };
        const meetingExemptOfficerData = getExemptOfficerData(
            currentYearAdminDoc,
            meetingExemptStatuses
        );
        const meetingDates = allMeetings.map((m) => m.date);

        const funeralDateMap = new Map(allFunerals.map((f) => [String(f._id), f.date]));
        const meetingDateMap = new Map(allMeetings.map((m) => [String(m._id), m.date]));
        const commonWorkDateMap = new Map(allCommonWorks.map((c) => [String(c._id), c.date]));

        const loanIds = activeLoans.map((l) => l._id);
        const lastIntPayments = loanIds.length > 0
            ? await LoanInterestPayment.aggregate([
                  { $match: { loanId: { $in: loanIds } } },
                  { $sort: { date: -1 } },
                  { $group: { _id: '$loanId', lastDate: { $first: '$date' } } },
              ])
            : [];
        const lastIntByLoanId = new Map(lastIntPayments.map((p) => [String(p._id), p.lastDate]));

        const borrowerLoanByMemberId = new Map();
        const guarantorOverdueByMemberId = new Map();
        await Promise.all(
            activeLoans.map(async (loan) => {
                const lastIntDate = lastIntByLoanId.get(String(loan._id));
                const calc = await interestCalculation(
                    loan.loanDate,
                    loan.loanAmount,
                    loan.loanRemainingAmount,
                    lastIntDate,
                    now
                );
                const unpaidMonths = calc?.overdueUnpaidMonths ?? 0;
                const borrowerKey = loan.memberId?._id
                    ? String(loan.memberId._id)
                    : String(loan.memberId);
                borrowerLoanByMemberId.set(borrowerKey, {
                    loanNumber: loan.loanNumber,
                    unpaidMonths,
                    hasUnpaidLoanMonths: calc?.int > 0 || calc?.penInt > 0,
                    installment: calc?.installment || 0,
                });

                const guarantorEntry = {
                    loanNumber: loan.loanNumber,
                    borrowerMemberId: loan.memberId?.member_id,
                    borrowerName: loan.memberId?.name,
                    unpaidMonths,
                };
                [loan.guarantor1Id, loan.guarantor2Id].forEach((gId) => {
                    if (!gId) return;
                    const gKey = String(gId);
                    if (!guarantorOverdueByMemberId.has(gKey)) {
                        guarantorOverdueByMemberId.set(gKey, []);
                    }
                    guarantorOverdueByMemberId.get(gKey).push(guarantorEntry);
                });
            })
        );

        const paymentsByMemberId = new Map();
        const yearSet = new Set([currentYear, 2024]);
        for (let y = 2024; y <= currentYear; y++) {
            yearSet.add(y);
        }

        const getYearStr = (dateVal) => new Date(dateVal).toISOString().split('T')[0].split('-')[0];

        const addPayment = (memberId, dateVal, field, amount) => {
            if (!dateVal) return;
            const year = getYearStr(dateVal);
            yearSet.add(parseInt(year, 10));
            const key = String(memberId);
            if (!paymentsByMemberId.has(key)) paymentsByMemberId.set(key, {});
            const byYear = paymentsByMemberId.get(key);
            if (!byYear[year]) byYear[year] = { memAmount: 0, fineAmount: 0 };
            byYear[year][field] += amount || 0;
        };

        allMembershipPayments.forEach((p) => addPayment(p.memberId, p.date, 'memAmount', p.amount));
        allFinePayments.forEach((p) => addPayment(p.memberId, p.date, 'fineAmount', p.amount));

        const finesByMemberId = new Map();
        activeMembers.forEach((member) => {
            if (member.joined_date) {
                const parsedJoined = new Date(member.joined_date);
                if (!Number.isNaN(parsedJoined.getTime())) {
                    const joinYear = parsedJoined.getFullYear();
                    if (joinYear >= 2025 && joinYear <= currentYear) {
                        for (let y = joinYear; y <= currentYear; y++) {
                            yearSet.add(y);
                        }
                    }
                }
            }
            (member.paidFreeYears || []).forEach((entry) => {
                const yr = parseInt(entry?.year, 10);
                if (Number.isInteger(yr)) {
                    yearSet.add(yr);
                }
            });
            const byYear = {};
            (member.fines || []).forEach((fine) => {
                const fineType = fine?.eventType;
                const eventIdStr = fine?.eventId ? String(fine.eventId) : null;
                let eventDate = null;
                if (eventIdStr && Object.prototype.hasOwnProperty.call(FUNERAL_FINE_LABELS, fineType)) {
                    eventDate = funeralDateMap.get(eventIdStr);
                } else if (eventIdStr && fineType === 'meeting') {
                    eventDate = meetingDateMap.get(eventIdStr);
                } else if (eventIdStr && fineType === 'common-work') {
                    eventDate = commonWorkDateMap.get(eventIdStr);
                }
                const year = getYearStr(eventDate || fine?.date || now);
                yearSet.add(parseInt(year, 10));
                byYear[year] = (byYear[year] || 0) + Number(fine?.amount || 0);
            });
            finesByMemberId.set(String(member._id), byYear);
        });

        const rateByYear = new Map();
        await Promise.all(
            Array.from(yearSet).map(async (yi) => {
                if (Number.isFinite(yi)) {
                    rateByYear.set(yi, await getMonthlyRateForYear(yi));
                }
            })
        );

        const currentBaseMonthlyRate = rateByYear.get(currentYear) ?? 300;
        const membersWithDue = activeMembers.map((member) => {
            const key = String(member._id);
            const hasYearSpecificPaidFree =
                Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0;
            const effectiveMembershipExemptKeys = hasYearSpecificPaidFree
                ? membershipExemptStatuses.filter((s) => s !== 'paid-free')
                : membershipExemptStatuses;
            const isMonthExemptFn = (yr, mo) =>
                isMemberExempt(
                    member,
                    effectiveMembershipExemptKeys,
                    getMembershipOfficerDataForYear(yr),
                    yr,
                    mo
                );
            const isExemptFromMembership = isMonthExemptFn(currentYear, currentMonth + 1);
            const isMeetingExempt = isMemberExempt(
                member,
                meetingExemptStatuses,
                meetingExemptOfficerData,
                currentYear,
                currentMonth + 1
            );

            const memberPaymentsByYear = paymentsByMemberId.get(key) || {};
            const { currentMembershipDue, currentFineDue } = computeYearlyCarryForward({
                siblingsCount: member.siblingsCount || 0,
                siblingsHistory: member.siblingsHistory || [],
                isExemptFromMembership,
                isMonthExemptFn,
                opening2024Due: Number(member.due2023 || 0),
                paymentsByYear: memberPaymentsByYear,
                finesByYear: finesByMemberId.get(key) || {},
                rateByYear,
                currentYear,
                currentMonth,
                joinedDate: member.joined_date,
                endDate: getMembershipEndDate(member),
                paidFreeYears: member.paidFreeYears || [],
            });

            const borrowerLoanInfo = borrowerLoanByMemberId.get(key) || null;
            const loanInstallment =
                borrowerLoanInfo?.hasUnpaidLoanMonths && borrowerLoanInfo.installment
                    ? borrowerLoanInfo.installment
                    : 0;

            const dueWithoutLoan = currentMembershipDue + currentFineDue;
            const totalOutstanding = dueWithoutLoan + loanInstallment;

            const totalFinePaidAllTime = Object.values(memberPaymentsByYear).reduce(
                (sum, yr) => sum + (yr?.fineAmount || 0),
                0
            );
            const membershipStanding = evaluateMembershipStanding({
                member,
                isMeetingExempt,
                currentMonthlyRate: currentBaseMonthlyRate,
                dueWithoutLoan,
                currentFineDue,
                totalFinePaidAllTime,
                meetingDates,
                borrowerLoan: borrowerLoanInfo,
                guarantorOverdueLoans: guarantorOverdueByMemberId.get(key) || [],
                rules: membershipRuleSettings,
            });

            return {
                member_id: member.member_id,
                name: getDisplayMemberName(member, { withSuffix: true }),
                originalName: member.name,
                isNominalMember: isNominalDisplayMember(member),
                membershipDue: currentMembershipDue,
                fineDue: currentFineDue,
                dueWithoutLoan,
                loanInstallment,
                totalDue: totalOutstanding,
                membershipStanding,
            };
        });

        res.status(200).json({
            success: true,
            members: membersWithDue,
            count: membersWithDue.length,
        });
    } catch (error) {
        console.error('Error fetching all members due:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching members due information.',
            error: error.message,
        });
    }
};

// Get all active members who have at least one sibling in their dependent list
exports.getMembersWithSiblings = async (req, res) => {
    try {
        const members = await Member.find({
            siblingsCount: { $gt: 0 },
            deactivated_at: null,
        })
            .populate("dependents", "name relationship dateOfDeath")
            .select("member_id name area siblingsCount dependents")
            .sort({ member_id: 1 });

        // Build response: include only sibling-type dependents explicitly
        // (those whose relationship suggests a sibling — case-insensitive check)
        const siblingKeywords = [
            "sibling", "brother", "sister",
            "සහෝදරයා", "සහෝදරී", "සහෝදර",
        ];

        const result = members.map(m => {
            const allDeps = m.dependents || [];
            const siblings = allDeps.filter(d => {
                if (!d || !d.relationship || d.dateOfDeath) return false;
                const rel = d.relationship.toLowerCase();
                return siblingKeywords.some(k => rel.includes(k.toLowerCase()));
            });
            // If no deps matched keyword filter, fall back to all living dependents
            // (edge-case where siblingsCount > 0 but relationship spelling differs)
            const displaySiblings =
                siblings.length > 0
                    ? siblings
                    : allDeps.filter(d => !d.dateOfDeath);

            return {
                member_id: m.member_id,
                name: m.name,
                area: m.area,
                siblingsCount: m.siblingsCount,
                siblings: displaySiblings.map(s => ({
                    name: s.name,
                    relationship: s.relationship,
                })),
            };
        }).filter(m => m.siblings.length > 0);

        res.status(200).json({
            success: true,
            members: result,
            count: result.length,
        });
    } catch (error) {
        console.error("Error fetching members with siblings:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching members with siblings.",
            error: error.message,
        });
    }
};

// Non-sensitive member & dependent directory search (available to all authenticated members)
exports.searchMemberDirectory = async (req, res) => {
  try {
    const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const rawArea = typeof req.query.area === "string" ? req.query.area.trim() : "";
    const hasAreaFilter = Boolean(rawArea && rawArea !== "all");

    if (!rawQuery && !hasAreaFilter) {
      return res.status(200).json({
        success: true,
        count: 0,
        members: [],
      });
    }

    const baseMatch = {
      $or: [
        { deactivated_at: { $exists: false } },
        { deactivated_at: null },
      ],
    };

    if (hasAreaFilter) {
      baseMatch.area = rawArea;
    }

    const pipeline = [
      { $match: baseMatch },
      {
        $lookup: {
          from: "dependents",
          localField: "dependents",
          foreignField: "_id",
          as: "dependents",
        },
      },
      {
        $addFields: {
          livingDependents: {
            $filter: {
              input: "$dependents",
              as: "dep",
              cond: {
                $or: [
                  { $eq: ["$$dep.dateOfDeath", null] },
                  { $not: ["$$dep.dateOfDeath"] },
                ],
              },
            },
          },
        },
      },
    ];

    const isNumericQuery = /^\d+$/.test(rawQuery);
    const parsedNumericId = isNumericQuery ? parseInt(rawQuery, 10) : null;

    if (rawQuery) {
      const escapedQ = rawQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchConditions = [
        { name: { $regex: escapedQ, $options: "i" } },
        { "nominalMember.name": { $regex: escapedQ, $options: "i" } },
        { "livingDependents.name": { $regex: escapedQ, $options: "i" } },
      ];
      if (isNumericQuery && Number.isInteger(parsedNumericId)) {
        searchConditions.push({ member_id: parsedNumericId });
      }
      pipeline.push({ $match: { $or: searchConditions } });
    }

    pipeline.push(
      {
        $project: {
          _id: 0,
          member_id: 1,
          name: 1,
          area: 1,
          dateOfDeath: 1,
          nominalMember: {
            name: 1,
            relationship: 1,
          },
          livingDependents: {
            $map: {
              input: "$livingDependents",
              as: "dep",
              in: {
                name: "$$dep.name",
                relationship: "$$dep.relationship",
              },
            },
          },
        },
      },
      { $sort: { member_id: 1 } }
    );

    const rawMembers = await Member.aggregate(pipeline);
    const qLower = rawQuery.toLowerCase();

    const members = rawMembers
      .map((m) => {
        const isNominal = Boolean(m.dateOfDeath && m.nominalMember?.name);
        const displayName = isNominal ? m.nominalMember.name : m.name || "";
        const livingDependents = (m.livingDependents || []).map((d) => ({
          name: d.name || "",
          relationship: d.relationship || "",
        }));

        const memberIdMatches =
          isNumericQuery && Number(m.member_id) === parsedNumericId;
        const memberNameMatches = rawQuery
          ? displayName.toLowerCase().includes(qLower) ||
            (m.name || "").toLowerCase().includes(qLower)
          : false;
        const matchingDependentNames = rawQuery
          ? livingDependents
              .filter((d) => d.name.toLowerCase().includes(qLower))
              .map((d) => d.name)
          : [];

        return {
          member_id: m.member_id,
          name: displayName,
          isNominal,
          area: m.area || "",
          dependents: livingDependents,
          matchInfo: {
            memberNameMatches,
            memberIdMatches,
            matchingDependentNames,
          },
        };
      })
      .filter((m) => {
        if (!rawQuery) return true;
        return (
          m.matchInfo.memberIdMatches ||
          m.matchInfo.memberNameMatches ||
          m.matchInfo.matchingDependentNames.length > 0
        );
      });

    res.status(200).json({
      success: true,
      count: members.length,
      members,
    });
  } catch (error) {
    console.error("Error searching member directory:", error);
    res.status(500).json({
      success: false,
      error: "සාමාජික තොරතුරු සෙවීමේදී දෝෂයක් සිදුවිය",
    });
  }
};

// Update 2024 opening balance (due2023) for a member (treasurer only)
exports.updateOpening2024Balance = async (req, res) => {
  try {
    const numericMemberId = parseInt(req.params.member_id, 10);
    if (!Number.isInteger(numericMemberId) || numericMemberId <= 0) {
      return res.status(400).json({ error: "Invalid member ID" });
    }

    const rawDue = req.body?.due2023;
    if (rawDue === undefined || rawDue === null || rawDue === "") {
      return res.status(400).json({ error: "Starting balance (due2023) is required" });
    }

    const parsedDue = Number(rawDue);
    if (!Number.isFinite(parsedDue)) {
      return res.status(400).json({ error: "Starting balance must be a valid number" });
    }

    const updated = await Member.findOneAndUpdate(
      { member_id: numericMemberId },
      { $set: { due2023: parsedDue } },
      { new: true }
    ).select("member_id name due2023");

    if (!updated) {
      return res.status(404).json({ error: "Member not found" });
    }

    return res.status(200).json({
      success: true,
      message: "2024 starting balance updated successfully",
      member: updated,
    });
  } catch (error) {
    console.error("Error updating 2024 starting balance:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// --- Year-based Special Member Status Management ---

function buildActiveMemberFilter(continuingMemberIds = []) {
  return {
    $and: [
      {
        $or: [
          { deactivated_at: { $exists: false } },
          { deactivated_at: null },
          { deactivated_at: { $type: "string" } },
        ],
      },
      {
        $or: [
          { dateOfDeath: { $exists: false } },
          { dateOfDeath: null },
          { member_id: { $in: continuingMemberIds } },
        ],
      },
    ],
  };
}

function isMemberActiveDoc(member, continuingSet) {
  if (!member) return false;
  const isDeactivated =
    member.deactivated_at !== undefined &&
    member.deactivated_at !== null &&
    typeof member.deactivated_at !== "string";
  if (isDeactivated) return false;
  if (member.dateOfDeath && !continuingSet.has(member.member_id)) {
    return false;
  }
  return true;
}

const HISTORY_SPECIAL_STATUSES = ["free", "attendance-free", "funeral-free"];

function resolveMemberSpecialStatusForYear(member, year, now = new Date()) {
  const targetYear = Number(year);
  if (Array.isArray(member.paidFreeYears) && member.paidFreeYears.length > 0) {
    const entry = member.paidFreeYears.find((e) => Number(e.year) === targetYear);
    if (entry) {
      return { status: "paid-free", paidFreeAmount: Number(entry.amount || 0) };
    }
  } else if (member.status === "paid-free" && targetYear === now.getFullYear()) {
    return { status: "paid-free", paidFreeAmount: null };
  }

  const checkMonth = targetYear === now.getFullYear() ? now.getMonth() + 1 : 12;
  const eff = getStatusForMonth(member, targetYear, checkMonth);
  if (HISTORY_SPECIAL_STATUSES.includes(eff)) {
    return { status: eff, paidFreeAmount: null };
  }
  if (eff === "suspended" || eff === "canceled") {
    return { status: eff, paidFreeAmount: null };
  }
  return { status: "regular", paidFreeAmount: null };
}

function computeCurrentScalarStatus(memberLike, now = new Date()) {
  const currYear = now.getFullYear();
  const trackedNow = getStatusForDate(memberLike, now);
  const safeTracked = TRACKED_MEMBER_STATUSES.includes(trackedNow)
    ? trackedNow
    : "regular";
  const isPaidFreeNow =
    Array.isArray(memberLike.paidFreeYears) &&
    memberLike.paidFreeYears.some((e) => Number(e.year) === currYear);
  if (isPaidFreeNow && safeTracked === "regular") {
    return "paid-free";
  }
  return safeTracked;
}

function applySpecialStatusMutationForMember(
  member,
  year,
  targetStatus,
  paidFreeAmount,
  defaultPaidFreeFee,
  removeStatus = null,
  now = new Date()
) {
  const targetYear = Number(year);
  let nextStatusHistory = normalizeStatusHistory(member.statusHistory);
  let nextPaidFreeYears = normalizePaidFreeYears(
    member.paidFreeYears || [],
    defaultPaidFreeFee
  );

  if (targetStatus === "paid-free") {
    const amount =
      Number.isFinite(Number(paidFreeAmount)) && Number(paidFreeAmount) >= 0
        ? Number(paidFreeAmount)
        : defaultPaidFreeFee;
    nextPaidFreeYears = normalizePaidFreeYears(
      [
        ...nextPaidFreeYears.filter((e) => Number(e.year) !== targetYear),
        { year: targetYear, amount, recordedDate: now },
      ],
      defaultPaidFreeFee
    );

    const checkMonth = targetYear === now.getFullYear() ? now.getMonth() + 1 : 12;
    const eff = getStatusForMonth(member, targetYear, checkMonth);
    const hasYearSpecialEntry = nextStatusHistory.some(
      (e) =>
        Number(e.effectiveYear) === targetYear &&
        HISTORY_SPECIAL_STATUSES.includes(e.status)
    );
    if (HISTORY_SPECIAL_STATUSES.includes(eff) || hasYearSpecialEntry) {
      nextStatusHistory = clearStatusForYear(member, targetYear, { changedAt: now });
    }
  } else if (HISTORY_SPECIAL_STATUSES.includes(targetStatus)) {
    nextStatusHistory = setStatusForYear(member, targetYear, targetStatus, {
      changedAt: now,
    });
    nextPaidFreeYears = nextPaidFreeYears.filter(
      (e) => Number(e.year) !== targetYear
    );
  } else if (targetStatus === "regular") {
    if (removeStatus === "paid-free") {
      nextPaidFreeYears = nextPaidFreeYears.filter(
        (e) => Number(e.year) !== targetYear
      );
    } else {
      nextStatusHistory = clearStatusForYear(member, targetYear, {
        changedAt: now,
      });
    }
  }

  const nextStatus = computeCurrentScalarStatus(
    {
      status: member.status,
      statusHistory: nextStatusHistory,
      paidFreeYears: nextPaidFreeYears,
    },
    now
  );

  return {
    status: nextStatus,
    statusHistory: nextStatusHistory,
    paidFreeYears: nextPaidFreeYears,
  };
}

function parseUniquePositiveMemberIds(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set();
  const result = [];
  for (const val of rawIds) {
    const n = parseInt(val, 10);
    if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
      seen.add(n);
      result.push(n);
    }
  }
  return result;
}

exports.getSpecialStatusesByYear = async (req, res) => {
  try {
    const now = new Date();
    const rawYear = req.query.year;
    const year = rawYear !== undefined ? parseInt(rawYear, 10) : now.getFullYear();
    if (!Number.isInteger(year) || year < 2024 || year > 2100) {
      return res.status(400).json({ error: "Invalid year (must be between 2024 and 2100)" });
    }

    const [continuingMemberIds, paidFreeAnnualFee] = await Promise.all([
      getDeceasedMembersWithLivingDependents(),
      getPaidFreeAnnualFee(),
    ]);

    const allActiveDocs = await Member.find(buildActiveMemberFilter(continuingMemberIds))
      .select("member_id name area status statusHistory paidFreeYears")
      .sort({ member_id: 1 })
      .lean();

    const free = [];
    const paidFree = [];
    const attendanceFree = [];
    const funeralFree = [];
    const activeMembers = [];

    for (const m of allActiveDocs) {
      const resolved = resolveMemberSpecialStatusForYear(m, year, now);
      activeMembers.push({
        member_id: m.member_id,
        name: m.name || "",
        area: m.area || "",
        yearStatus: resolved.status,
        paidFreeAmount: resolved.paidFreeAmount,
      });

      const row = {
        member_id: m.member_id,
        name: m.name || "",
        area: m.area || "",
        status: resolved.status,
        paidFreeAmount: resolved.paidFreeAmount,
      };

      if (resolved.status === "free") free.push(row);
      else if (resolved.status === "paid-free") paidFree.push(row);
      else if (resolved.status === "attendance-free") attendanceFree.push(row);
      else if (resolved.status === "funeral-free") funeralFree.push(row);
    }

    const totalSpecial =
      free.length + paidFree.length + attendanceFree.length + funeralFree.length;

    return res.status(200).json({
      success: true,
      year,
      paidFreeAnnualFee,
      counts: {
        free: free.length,
        paidFree: paidFree.length,
        attendanceFree: attendanceFree.length,
        funeralFree: funeralFree.length,
        totalSpecial,
        totalActive: allActiveDocs.length,
      },
      free,
      paidFree,
      attendanceFree,
      funeralFree,
      activeMembers,
    });
  } catch (error) {
    console.error("Error fetching special statuses by year:", error);
    return res.status(500).json({ error: "Error fetching special statuses" });
  }
};

exports.assignSpecialStatusForYear = async (req, res) => {
  try {
    const now = new Date();
    const year = parseInt(req.body?.year, 10);
    const status = String(req.body?.status || "").trim();
    const memberIds = parseUniquePositiveMemberIds(req.body?.memberIds);

    if (!Number.isInteger(year) || year < 2024 || year > 2100) {
      return res.status(400).json({ error: "Invalid year (must be between 2024 and 2100)" });
    }
    if (!SPECIAL_MEMBER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid special member status" });
    }
    if (memberIds.length === 0) {
      return res.status(400).json({ error: "Please provide at least one valid member ID" });
    }

    const defaultPaidFreeFee = await getPaidFreeAnnualFee();
    let effectiveAmount = defaultPaidFreeFee;
    if (status === "paid-free" && req.body?.paidFreeAmount !== undefined && req.body?.paidFreeAmount !== "") {
      const parsedAmt = Number(req.body.paidFreeAmount);
      if (!Number.isFinite(parsedAmt) || parsedAmt < 0) {
        return res.status(400).json({ error: "Invalid paid-free fee amount" });
      }
      effectiveAmount = parsedAmt;
    }

    const [docs, continuingMemberIds] = await Promise.all([
      Member.find({ member_id: { $in: memberIds } })
        .select("_id member_id name area status statusHistory paidFreeYears deactivated_at dateOfDeath")
        .lean(),
      getDeceasedMembersWithLivingDependents(),
    ]);

    const continuingSet = new Set(continuingMemberIds);
    const byId = new Map(docs.map((d) => [d.member_id, d]));

    const updatedMembers = [];
    const alreadyInStatusIds = [];
    const movedFromOtherStatus = [];
    const notFoundIds = [];
    const inactiveIds = [];
    const bulkOps = [];

    for (const id of memberIds) {
      const m = byId.get(id);
      if (!m) {
        notFoundIds.push(id);
        continue;
      }
      if (!isMemberActiveDoc(m, continuingSet)) {
        inactiveIds.push(id);
        continue;
      }
      const prev = resolveMemberSpecialStatusForYear(m, year, now);
      if (prev.status === "suspended" || prev.status === "canceled") {
        inactiveIds.push(id);
        continue;
      }
      if (
        prev.status === status &&
        (status !== "paid-free" ||
          (prev.paidFreeAmount !== null &&
            Number(prev.paidFreeAmount) === Number(effectiveAmount)))
      ) {
        alreadyInStatusIds.push(id);
        continue;
      }

      const mutation = applySpecialStatusMutationForMember(
        m,
        year,
        status,
        effectiveAmount,
        defaultPaidFreeFee,
        null,
        now
      );
      bulkOps.push({
        updateOne: {
          filter: { _id: m._id },
          update: {
            $set: {
              status: mutation.status,
              statusHistory: mutation.statusHistory,
              paidFreeYears: mutation.paidFreeYears,
            },
          },
        },
      });

      updatedMembers.push({
        member_id: m.member_id,
        name: m.name || "",
        previousStatus: prev.status,
      });
      if (prev.status !== "regular" && prev.status !== status) {
        movedFromOtherStatus.push({
          member_id: m.member_id,
          name: m.name || "",
          fromStatus: prev.status,
        });
      }
    }

    if (bulkOps.length > 0) {
      await Member.bulkWrite(bulkOps);
    }

    return res.status(200).json({
      success: true,
      year,
      status,
      updatedCount: updatedMembers.length,
      updatedMembers,
      alreadyInStatusIds,
      movedFromOtherStatus,
      notFoundIds,
      inactiveIds,
    });
  } catch (error) {
    console.error("Error assigning special status for year:", error);
    return res.status(500).json({ error: "Error assigning special status" });
  }
};

exports.removeSpecialStatusForYear = async (req, res) => {
  try {
    const now = new Date();
    const year = parseInt(req.body?.year, 10);
    const status = String(req.body?.status || "").trim();
    const memberIds = parseUniquePositiveMemberIds(req.body?.memberIds);

    if (!Number.isInteger(year) || year < 2024 || year > 2100) {
      return res.status(400).json({ error: "Invalid year (must be between 2024 and 2100)" });
    }
    if (!SPECIAL_MEMBER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid special member status" });
    }
    if (memberIds.length === 0) {
      return res.status(400).json({ error: "Please provide at least one valid member ID" });
    }

    const defaultPaidFreeFee = await getPaidFreeAnnualFee();
    const docs = await Member.find({ member_id: { $in: memberIds } })
      .select("_id member_id name status statusHistory paidFreeYears")
      .lean();

    const removedIds = [];
    const bulkOps = [];
    for (const m of docs) {
      const mutation = applySpecialStatusMutationForMember(
        m,
        year,
        "regular",
        null,
        defaultPaidFreeFee,
        status,
        now
      );
      bulkOps.push({
        updateOne: {
          filter: { _id: m._id },
          update: {
            $set: {
              status: mutation.status,
              statusHistory: mutation.statusHistory,
              paidFreeYears: mutation.paidFreeYears,
            },
          },
        },
      });
      removedIds.push(m.member_id);
    }

    if (bulkOps.length > 0) {
      await Member.bulkWrite(bulkOps);
    }

    return res.status(200).json({
      success: true,
      year,
      status,
      removedCount: removedIds.length,
      removedIds,
    });
  } catch (error) {
    console.error("Error removing special status for year:", error);
    return res.status(500).json({ error: "Error removing special status" });
  }
};

exports.copySpecialStatusesFromPreviousYear = async (req, res) => {
  try {
    const now = new Date();
    const targetYear = parseInt(req.body?.targetYear, 10);
    if (!Number.isInteger(targetYear) || targetYear < 2025 || targetYear > 2100) {
      return res.status(400).json({ error: "Invalid target year (must be between 2025 and 2100)" });
    }

    const rawStatuses = Array.isArray(req.body?.statuses)
      ? req.body.statuses.filter((s) => SPECIAL_MEMBER_STATUSES.includes(s))
      : [];
    const statusesToCopy =
      rawStatuses.length > 0 ? rawStatuses : SPECIAL_MEMBER_STATUSES;

    const [continuingMemberIds, defaultPaidFreeFee] = await Promise.all([
      getDeceasedMembersWithLivingDependents(),
      getPaidFreeAnnualFee(),
    ]);

    const activeDocs = await Member.find(buildActiveMemberFilter(continuingMemberIds))
      .select("_id member_id name status statusHistory paidFreeYears")
      .lean();

    const sourceYear = targetYear - 1;
    let copiedCount = 0;
    let skippedCount = 0;
    const bulkOps = [];
    const byStatus = {
      free: 0,
      "paid-free": 0,
      "attendance-free": 0,
      "funeral-free": 0,
    };

    for (const m of activeDocs) {
      const prev = resolveMemberSpecialStatusForYear(m, sourceYear, now);
      if (!statusesToCopy.includes(prev.status)) {
        continue;
      }

      const curr = resolveMemberSpecialStatusForYear(m, targetYear, now);
      if (curr.status !== "regular") {
        skippedCount += 1;
        continue;
      }

      const mutation = applySpecialStatusMutationForMember(
        m,
        targetYear,
        prev.status,
        prev.status === "paid-free" ? defaultPaidFreeFee : null,
        defaultPaidFreeFee,
        null,
        now
      );
      bulkOps.push({
        updateOne: {
          filter: { _id: m._id },
          update: {
            $set: {
              status: mutation.status,
              statusHistory: mutation.statusHistory,
              paidFreeYears: mutation.paidFreeYears,
            },
          },
        },
      });
      copiedCount += 1;
      byStatus[prev.status] = (byStatus[prev.status] || 0) + 1;
    }

    if (bulkOps.length > 0) {
      await Member.bulkWrite(bulkOps);
    }

    return res.status(200).json({
      success: true,
      sourceYear,
      targetYear,
      copiedCount,
      skippedCount,
      byStatus,
    });
  } catch (error) {
    console.error("Error copying special statuses from previous year:", error);
    return res.status(500).json({ error: "Error copying special statuses" });
  }
};
