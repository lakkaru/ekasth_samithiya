const SL_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Convert a date input to Sri Lanka (UTC+05:30) midnight as a UTC Date.
 * @param {string|Date} dateInput
 * @returns {Date|null}
 */
function toSriLankaDayStart(dateInput) {
  if (!dateInput) return null;
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return null;
  const sl = new Date(parsed.getTime() + SL_OFFSET_MS);
  return new Date(
    Date.UTC(sl.getUTCFullYear(), sl.getUTCMonth(), sl.getUTCDate(), 0, 0, 0, 0) - SL_OFFSET_MS
  );
}

/**
 * Convert a date input to Sri Lanka (UTC+05:30) end-of-day (23:59:59.999) as a UTC Date.
 * @param {string|Date} dateInput
 * @returns {Date|null}
 */
function toSriLankaDayEnd(dateInput) {
  if (!dateInput) return null;
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return null;
  const sl = new Date(parsed.getTime() + SL_OFFSET_MS);
  return new Date(
    Date.UTC(sl.getUTCFullYear(), sl.getUTCMonth(), sl.getUTCDate(), 23, 59, 59, 999) - SL_OFFSET_MS
  );
}

/**
 * Build a MongoDB date range filter normalized to Sri Lanka calendar days.
 * @param {string|Date|undefined} startDate
 * @param {string|Date|undefined} endDate
 * @returns {object|null}
 */
function buildSriLankaDateRange(startDate, endDate) {
  const range = {};
  if (startDate) {
    range.$gte = toSriLankaDayStart(startDate) || new Date(startDate);
  }
  if (endDate) {
    range.$lte = toSriLankaDayEnd(endDate) || new Date(endDate);
  }
  return Object.keys(range).length > 0 ? range : null;
}

module.exports = {
  SL_OFFSET_MS,
  toSriLankaDayStart,
  toSriLankaDayEnd,
  buildSriLankaDateRange,
};
