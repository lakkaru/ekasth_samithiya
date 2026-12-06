const SIBLING_RELATIONSHIPS = new Set(["සහෝදරයා", "සහෝදරිය"]);

function isSiblingRelationship(relationship) {
  return SIBLING_RELATIONSHIPS.has(String(relationship || "").trim());
}

function countLivingSiblings(dependents = []) {
  if (!Array.isArray(dependents)) return 0;
  return dependents.filter(
    (dep) => dep && isSiblingRelationship(dep.relationship) && !dep.dateOfDeath
  ).length;
}

/**
 * Returns { effectiveYear, effectiveMonth } (1-based month: 1..12)
 * representing the calendar month immediately following `referenceDate`.
 */
function getNextYearMonth(referenceDate = new Date()) {
  const parsed = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const month0 = d.getMonth(); // 0..11
  const year = d.getFullYear();
  if (month0 === 11) {
    return { effectiveYear: year + 1, effectiveMonth: 1 };
  }
  return { effectiveYear: year, effectiveMonth: month0 + 2 };
}

/**
 * Parses "YYYY-MM" into { effectiveYear, effectiveMonth } (1..12), or null if invalid.
 */
function parseYearMonthString(value) {
  if (!value || typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const effectiveYear = parseInt(match[1], 10);
  const effectiveMonth = parseInt(match[2], 10);
  if (!Number.isInteger(effectiveYear) || !Number.isInteger(effectiveMonth)) return null;
  if (effectiveMonth < 1 || effectiveMonth > 12) return null;
  return { effectiveYear, effectiveMonth };
}

function toYearMonthKey(year, month) {
  return year * 100 + month;
}

/**
 * Deduplicate siblingsHistory by (effectiveYear, effectiveMonth) (keeping last entry)
 * and return entries sorted ascending chronologically.
 */
function normalizeSiblingsHistory(history = []) {
  if (!Array.isArray(history) || history.length === 0) return [];
  const byKey = new Map();
  for (const entry of history) {
    if (!entry) continue;
    const effectiveYear = Number(entry.effectiveYear);
    const effectiveMonth = Number(entry.effectiveMonth);
    const count = Math.max(0, Number(entry.count) || 0);
    if (
      !Number.isInteger(effectiveYear) ||
      !Number.isInteger(effectiveMonth) ||
      effectiveMonth < 1 ||
      effectiveMonth > 12
    ) {
      continue;
    }
    byKey.set(toYearMonthKey(effectiveYear, effectiveMonth), {
      effectiveYear,
      effectiveMonth,
      count,
      changedAt: entry.changedAt ? new Date(entry.changedAt) : new Date(),
    });
  }
  return Array.from(byKey.values()).sort(
    (a, b) => toYearMonthKey(a.effectiveYear, a.effectiveMonth) - toYearMonthKey(b.effectiveYear, b.effectiveMonth)
  );
}

/**
 * Resolve active sibling count for a specific calendar (year, month 1..12).
 * Falls back to legacy `siblingsCount` when no history entry covers that month.
 */
function getSiblingsCountForMonth(member, year, month) {
  const history = normalizeSiblingsHistory(member?.siblingsHistory);
  if (history.length > 0) {
    const targetKey = toYearMonthKey(year, month);
    let matched = null;
    for (const entry of history) {
      if (toYearMonthKey(entry.effectiveYear, entry.effectiveMonth) <= targetKey) {
        matched = entry;
      } else {
        break;
      }
    }
    if (matched) {
      return matched.count;
    }
    // If history exists only in the future relative to (year, month),
    // infer prior count from legacy siblingsCount if non-zero or earliest? No, if baseline wasn't seeded,
    // use earliest prior or siblingsCount fallback safely.
  }
  return Math.max(0, Number(member?.siblingsCount) || 0);
}

/**
 * Insert or update an entry in `siblingsHistory` for (effectiveYear, effectiveMonth).
 * Automatically preserves `previousCount` starting from 2024-01 when no earlier entry exists
 * so past months/years keep their historical rate.
 */
function upsertSiblingsHistoryEntry({
  existingHistory = [],
  previousCount = 0,
  newCount = 0,
  effectiveYear,
  effectiveMonth,
  changedAt = new Date(),
}) {
  const normalized = normalizeSiblingsHistory(existingHistory);
  const targetKey = toYearMonthKey(effectiveYear, effectiveMonth);
  const safePrevCount = Math.max(0, Number(previousCount) || 0);
  const safeNewCount = Math.max(0, Number(newCount) || 0);

  const hasEarlierEntry = normalized.some(
    (entry) => toYearMonthKey(entry.effectiveYear, entry.effectiveMonth) < targetKey
  );

  const next = [...normalized];
  if (!hasEarlierEntry && targetKey > toYearMonthKey(2024, 1)) {
    next.push({
      effectiveYear: 2024,
      effectiveMonth: 1,
      count: safePrevCount,
      changedAt,
    });
  }

  next.push({
    effectiveYear,
    effectiveMonth,
    count: safeNewCount,
    changedAt,
  });

  return normalizeSiblingsHistory(next);
}

/**
 * Calculate membership charge across [startMonthIndex, endMonthIndex) (0-based month indices)
 * summing month-by-month with any mid-year sibling rate changes.
 */
function calculateYearlyMembershipCharge({
  year,
  monthlyBase = 0,
  startMonthIndex = 0,
  endMonthIndex = 12,
  siblingsCount = 0,
  siblingsHistory = [],
  isMonthExemptFn = null,
}) {
  const start = Math.max(0, Math.min(12, Number(startMonthIndex) || 0));
  const end = Math.max(start, Math.min(12, Number(endMonthIndex) || 0));
  const memberStub = { siblingsCount, siblingsHistory };

  let expectedBase = 0;
  const segments = [];

  for (let mIdx = start; mIdx < end; mIdx++) {
    const month1Based = mIdx + 1;
    const isExempt =
      typeof isMonthExemptFn === "function"
        ? Boolean(isMonthExemptFn(year, month1Based))
        : false;
    const sibs = isExempt ? 0 : getSiblingsCountForMonth(memberStub, year, month1Based);
    const monthlyRate = isExempt
      ? 0
      : sibs > 0
      ? monthlyBase + monthlyBase * 0.3 * sibs
      : monthlyBase;
    expectedBase += monthlyRate;

    const lastSeg = segments[segments.length - 1];
    if (
      lastSeg &&
      lastSeg.siblingsCount === sibs &&
      lastSeg.monthlyRate === monthlyRate &&
      Boolean(lastSeg.isExempt) === isExempt
    ) {
      lastSeg.endMonth = month1Based;
    } else {
      segments.push({
        startMonth: month1Based,
        endMonth: month1Based,
        siblingsCount: sibs,
        monthlyRate,
        isExempt,
      });
    }
  }

  const billableMonths = end - start;
  const effectiveRate =
    segments.length > 0
      ? segments[segments.length - 1].monthlyRate
      : typeof isMonthExemptFn === "function" &&
        isMonthExemptFn(year, Math.min(12, start + 1))
      ? 0
      : getSiblingsCountForMonth(memberStub, year, Math.min(12, start + 1)) > 0
      ? monthlyBase +
        monthlyBase * 0.3 * getSiblingsCountForMonth(memberStub, year, Math.min(12, start + 1))
      : monthlyBase;

  return {
    expectedBase,
    effectiveRate,
    billableMonths,
    hasMidYearChange: segments.length > 1,
    segments,
  };
}

/**
 * Returns the earliest scheduled sibling change strictly after (currentYear, currentMonth1Based), or null.
 */
function getNextScheduledSiblingsChange(member, currentYear, currentMonth1Based) {
  const history = normalizeSiblingsHistory(member?.siblingsHistory);
  if (history.length === 0) return null;
  const currentKey = toYearMonthKey(currentYear, currentMonth1Based);
  return history.find((entry) => toYearMonthKey(entry.effectiveYear, entry.effectiveMonth) > currentKey) || null;
}

module.exports = {
  isSiblingRelationship,
  countLivingSiblings,
  getNextYearMonth,
  parseYearMonthString,
  normalizeSiblingsHistory,
  getSiblingsCountForMonth,
  upsertSiblingsHistoryEntry,
  calculateYearlyMembershipCharge,
  getNextScheduledSiblingsChange,
};
