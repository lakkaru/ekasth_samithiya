const { getNextYearMonth, parseYearMonthString } = require("./siblingsHelper");

const TRACKED_MEMBER_STATUSES = [
  "regular",
  "free",
  "funeral-free",
  "attendance-free",
  "suspended",
  "canceled",
];

const SPECIAL_MEMBER_STATUSES = [
  "free",
  "paid-free",
  "attendance-free",
  "funeral-free",
];

const TRACKED_STATUS_SET = new Set(TRACKED_MEMBER_STATUSES);
const IMMEDIATE_STATUSES = new Set(["suspended", "canceled"]);

function toYearMonthKey(year, month) {
  return year * 100 + month;
}

/**
 * Returns { effectiveYear, effectiveMonth } (1-based month: 1..12)
 * representing the calendar month of `referenceDate`.
 */
function getCurrentYearMonth(referenceDate = new Date()) {
  const parsed = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return {
    effectiveYear: d.getFullYear(),
    effectiveMonth: d.getMonth() + 1,
  };
}

/**
 * Returns the default { effectiveYear, effectiveMonth } when transitioning to `newStatus`.
 * Suspended/canceled take effect immediately (current month); exemptions/regular default to next month.
 */
function getDefaultEffectiveYearMonthForStatus(newStatus, referenceDate = new Date()) {
  if (IMMEDIATE_STATUSES.has(newStatus)) {
    return getCurrentYearMonth(referenceDate);
  }
  return getNextYearMonth(referenceDate);
}

/**
 * Validate, deduplicate by (effectiveYear, effectiveMonth) (keeping last entry),
 * and chronologically sort a `statusHistory` array. Skips unsupported statuses such as 'paid-free'.
 */
function normalizeStatusHistory(history = []) {
  if (!Array.isArray(history) || history.length === 0) return [];
  const byKey = new Map();
  for (const entry of history) {
    if (!entry) continue;
    const effectiveYear = Number(entry.effectiveYear);
    const effectiveMonth = Number(entry.effectiveMonth);
    const status = String(entry.status || "").trim();
    if (
      !Number.isInteger(effectiveYear) ||
      !Number.isInteger(effectiveMonth) ||
      effectiveMonth < 1 ||
      effectiveMonth > 12 ||
      !TRACKED_STATUS_SET.has(status)
    ) {
      continue;
    }
    byKey.set(toYearMonthKey(effectiveYear, effectiveMonth), {
      effectiveYear,
      effectiveMonth,
      status,
      changedAt: entry.changedAt ? new Date(entry.changedAt) : new Date(),
    });
  }
  return Array.from(byKey.values()).sort(
    (a, b) =>
      toYearMonthKey(a.effectiveYear, a.effectiveMonth) -
      toYearMonthKey(b.effectiveYear, b.effectiveMonth)
  );
}

/**
 * Resolve active member status for a specific calendar (year, month 1..12).
 * Falls back to `member.status` when no history entry covers that month.
 */
function getStatusForMonth(member, year, month) {
  const history = normalizeStatusHistory(member?.statusHistory);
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
      return matched.status;
    }
    // All entries are strictly in the future relative to (year, month)
    return member?.status && member.status !== "paid-free"
      ? member.status
      : "regular";
  }
  return member?.status || "regular";
}

/**
 * Resolve active member status as of `date` (defaults to now).
 */
function getStatusForDate(member, date = new Date()) {
  const parsed = date instanceof Date ? date : new Date(date);
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return getStatusForMonth(member, d.getFullYear(), d.getMonth() + 1);
}

/**
 * Insert or update an entry in `statusHistory` for (effectiveYear, effectiveMonth).
 * Automatically preserves `previousStatus` starting from 2024-01 when no earlier entry exists
 * so past months/years retain their historical status.
 */
function upsertStatusHistoryEntry({
  existingHistory = [],
  previousStatus = "regular",
  newStatus = "regular",
  effectiveYear,
  effectiveMonth,
  changedAt = new Date(),
}) {
  const normalized = normalizeStatusHistory(existingHistory);
  if (!TRACKED_STATUS_SET.has(newStatus)) {
    return normalized;
  }

  const targetKey = toYearMonthKey(effectiveYear, effectiveMonth);
  const safePrevStatus = TRACKED_STATUS_SET.has(previousStatus)
    ? previousStatus
    : "regular";

  const hasEarlierEntry = normalized.some(
    (entry) => toYearMonthKey(entry.effectiveYear, entry.effectiveMonth) < targetKey
  );

  const next = [...normalized];
  if (!hasEarlierEntry && targetKey > toYearMonthKey(2024, 1)) {
    next.push({
      effectiveYear: 2024,
      effectiveMonth: 1,
      status: safePrevStatus,
      changedAt,
    });
  }

  next.push({
    effectiveYear,
    effectiveMonth,
    status: newStatus,
    changedAt,
  });

  return normalizeStatusHistory(next);
}

/**
 * Collapse consecutive entries that share the same status, keeping the earliest entry of each run.
 */
function compactStatusHistory(history = []) {
  const normalized = normalizeStatusHistory(history);
  if (normalized.length <= 1) return normalized;
  const compacted = [normalized[0]];
  for (let i = 1; i < normalized.length; i += 1) {
    const entry = normalized[i];
    if (entry.status !== compacted[compacted.length - 1].status) {
      compacted.push(entry);
    }
  }
  return compacted;
}

/**
 * Strictly assign a tracked status to `year` (Jan..Dec), preserving earlier years
 * and auto-reverting to 'regular' at Jan of `year + 1` unless `year + 1`-01 already has an entry.
 */
function setStatusForYear(member, year, newStatus, { changedAt = new Date() } = {}) {
  const targetYear = Number(year);
  const existing = normalizeStatusHistory(member?.statusHistory);
  if (!Number.isInteger(targetYear) || !TRACKED_STATUS_SET.has(newStatus)) {
    return existing;
  }

  const safeTracked = (s) => (TRACKED_STATUS_SET.has(s) ? s : "regular");
  const statusBeforeYear = safeTracked(getStatusForMonth(member, targetYear - 1, 12));
  const yearStartKey = toYearMonthKey(targetYear, 1);
  const hasEarlierThanYear = existing.some(
    (e) => toYearMonthKey(e.effectiveYear, e.effectiveMonth) < yearStartKey
  );
  const hasJanNextYear = existing.some(
    (e) => e.effectiveYear === targetYear + 1 && e.effectiveMonth === 1
  );

  const next = existing.filter((e) => e.effectiveYear !== targetYear);
  if (!hasEarlierThanYear && yearStartKey > toYearMonthKey(2024, 1)) {
    next.push({
      effectiveYear: 2024,
      effectiveMonth: 1,
      status: statusBeforeYear,
      changedAt,
    });
  }

  next.push({
    effectiveYear: targetYear,
    effectiveMonth: 1,
    status: newStatus,
    changedAt,
  });

  if (!hasJanNextYear) {
    next.push({
      effectiveYear: targetYear + 1,
      effectiveMonth: 1,
      status: "regular",
      changedAt,
    });
  }

  return compactStatusHistory(next);
}

/**
 * Strictly clear `year` to 'regular', preserving earlier years and any explicit future-year entries
 * while preventing legacy/ongoing statuses from reactivating in `year + 1`.
 */
function clearStatusForYear(member, year, { changedAt = new Date() } = {}) {
  const targetYear = Number(year);
  const existing = normalizeStatusHistory(member?.statusHistory);
  if (!Number.isInteger(targetYear)) {
    return existing;
  }

  const safeTracked = (s) => (TRACKED_STATUS_SET.has(s) ? s : "regular");
  const statusBeforeYear = safeTracked(getStatusForMonth(member, targetYear - 1, 12));
  const yearStartKey = toYearMonthKey(targetYear, 1);
  const yearEndKey = toYearMonthKey(targetYear, 12);
  const hasEarlierThanYear = existing.some(
    (e) => toYearMonthKey(e.effectiveYear, e.effectiveMonth) < yearStartKey
  );
  const hasEntryAfterYear = existing.some(
    (e) => toYearMonthKey(e.effectiveYear, e.effectiveMonth) > yearEndKey
  );
  const hasJanNextYear = existing.some(
    (e) => e.effectiveYear === targetYear + 1 && e.effectiveMonth === 1
  );
  const statusInNextYearJan = safeTracked(getStatusForMonth(member, targetYear + 1, 1));

  const next = existing.filter((e) => e.effectiveYear !== targetYear);
  if (!hasEarlierThanYear && yearStartKey > toYearMonthKey(2024, 1)) {
    next.push({
      effectiveYear: 2024,
      effectiveMonth: 1,
      status: statusBeforeYear,
      changedAt,
    });
  }

  next.push({
    effectiveYear: targetYear,
    effectiveMonth: 1,
    status: "regular",
    changedAt,
  });

  if (hasEntryAfterYear && !hasJanNextYear && statusInNextYearJan !== "regular") {
    next.push({
      effectiveYear: targetYear + 1,
      effectiveMonth: 1,
      status: statusInNextYearJan,
      changedAt,
    });
  }

  return compactStatusHistory(next);
}

/**
 * Returns the earliest scheduled status change strictly after (currentYear, currentMonth1Based), or null.
 */
function getNextScheduledStatusChange(member, currentYear, currentMonth1Based) {
  const history = normalizeStatusHistory(member?.statusHistory);
  if (history.length === 0) return null;
  const currentKey = toYearMonthKey(currentYear, currentMonth1Based);
  return (
    history.find(
      (entry) =>
        toYearMonthKey(entry.effectiveYear, entry.effectiveMonth) > currentKey
    ) || null
  );
}

module.exports = {
  TRACKED_MEMBER_STATUSES,
  SPECIAL_MEMBER_STATUSES,
  IMMEDIATE_STATUSES,
  parseYearMonthString,
  getCurrentYearMonth,
  getDefaultEffectiveYearMonthForStatus,
  normalizeStatusHistory,
  compactStatusHistory,
  getStatusForMonth,
  getStatusForDate,
  upsertStatusHistoryEntry,
  setStatusForYear,
  clearStatusForYear,
  getNextScheduledStatusChange,
};
