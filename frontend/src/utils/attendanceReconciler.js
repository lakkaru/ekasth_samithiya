/**
 * Utilities for parsing NotebookLM / Gemini JSON outputs for Meeting Attendance
 * and reconciling Form 1 (Signed Sheet, priority) vs Form 2 (Vice-Secretary Sheet).
 */

export const SIGNED_SHEET_PAGE_SIZE = 100;
export const VICE_SEC_COLUMN_SIZE = 28;

/**
 * Parse raw user-pasted text into an array of unique positive integer member IDs.
 * Supports:
 * - Full JSON objects: { "ticked_member_numbers": [1, 2] } or { "signed_member_ids": [1, 2] }
 * - Partial JSON key-value snippets: "ticked_member_numbers": [1, 2, 3]
 * - Plain JSON arrays: [1, 2, 3]
 * - Comma / newline / space separated numbers: 1, 2, 3
 */
export function parseMemberIdsInput(rawText, preferredKeys = []) {
  if (!rawText || !rawText.trim()) {
    return { ids: [], error: null, isEmpty: true };
  }

  let text = rawText.trim();

  // Strip markdown code fences if user copied ```json ... ```
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // Remove trailing comma if user copied a property line like `"signed_member_ids": [1, 2],`
  text = text.replace(/,\s*$/, "");

  const extractArrayFromObject = (obj) => {
    if (Array.isArray(obj)) return obj;
    if (obj && typeof obj === "object") {
      for (const key of preferredKeys) {
        if (Array.isArray(obj[key])) return obj[key];
      }
      // Fallback: first array property on the object
      for (const value of Object.values(obj)) {
        if (Array.isArray(value)) return value;
      }
    }
    return null;
  };

  let parsedArray = null;

  // 1. Try direct JSON.parse
  try {
    const parsed = JSON.parse(text);
    parsedArray = extractArrayFromObject(parsed);
  } catch (_) {
    // 2. Try wrapping partial `"key": [...]` snippet in braces
    try {
      const wrapped = JSON.parse(`{${text}}`);
      parsedArray = extractArrayFromObject(wrapped);
    } catch (_) {
      // 3. Fallback: extract the first [...] bracketed list if present
      const bracketMatch = text.match(/\[([\s\S]*?)\]/);
      if (bracketMatch) {
        try {
          parsedArray = JSON.parse(`[${bracketMatch[1]}]`);
        } catch (_) {
          // Will fall through to token parsing
        }
      }
    }
  }

  if (parsedArray !== null) {
    const invalidTokens = [];
    const validIds = new Set();
    for (const item of parsedArray) {
      const num = typeof item === "number" ? item : parseInt(String(item).trim(), 10);
      if (Number.isInteger(num) && num > 0) {
        validIds.add(num);
      } else if (item !== null && item !== undefined && String(item).trim() !== "") {
        invalidTokens.push(String(item));
      }
    }
    if (invalidTokens.length > 0) {
      return {
        ids: [],
        error: `Invalid member IDs found: ${invalidTokens.slice(0, 5).join(", ")}`,
        isEmpty: false,
      };
    }
    return {
      ids: Array.from(validIds).sort((a, b) => a - b),
      error: null,
      isEmpty: false,
    };
  }

  // 4. Plain numbers separated by commas, spaces, or newlines
  if (/^[\d\s,;]+$/.test(text)) {
    const validIds = new Set(
      text
        .split(/[\s,;]+/)
        .map((t) => parseInt(t, 10))
        .filter((n) => Number.isInteger(n) && n > 0)
    );
    return {
      ids: Array.from(validIds).sort((a, b) => a - b),
      error: null,
      isEmpty: false,
    };
  }

  return {
    ids: [],
    error: "Could not parse JSON or member ID list. Paste valid JSON or comma-separated IDs.",
    isEmpty: false,
  };
}

/**
 * Reconcile Form 1 (Signed Sheet - priority) against Form 2 (Vice-Secretary Sheet).
 *
 * @param {Object} params
 * @param {number[]} params.eligibleMemberIds - Active non-attendance-free member IDs from DB
 * @param {number[]} params.signedIds - Combined member IDs extracted from Form 1 (Signed Sheet)
 * @param {number[]} params.viceSecIds - Member IDs extracted from Form 2 (Vice-Secretary Sheet)
 * @param {Array<{pageIndex: number, startId: number, endId: number, isEmpty: boolean}>} [params.signedPagesMeta]
 */
export function reconcileAttendanceSheets({
  eligibleMemberIds = [],
  signedIds = [],
  viceSecIds = [],
  signedPagesMeta = null,
}) {
  const eligibleSet = new Set(eligibleMemberIds);
  const signedSet = new Set(signedIds);
  const viceSecSet = new Set(viceSecIds);

  const maxEligibleId = eligibleMemberIds.length > 0 ? Math.max(...eligibleMemberIds) : 0;
  const totalPages = Math.max(1, Math.ceil(maxEligibleId / SIGNED_SHEET_PAGE_SIZE));

  // Identify any extracted IDs that are not active/eligible (e.g. inactive or attendance-free)
  const invalidSignedIds = signedIds.filter((id) => !eligibleSet.has(id));
  const invalidViceSecIds = viceSecIds.filter((id) => !eligibleSet.has(id));

  // Detect missing Signed Sheet pages
  const missingPageRanges = [];
  for (let p = 0; p < totalPages; p++) {
    const startId = p * SIGNED_SHEET_PAGE_SIZE + 1;
    const endId = (p + 1) * SIGNED_SHEET_PAGE_SIZE;
    const hasEligibleInRange = eligibleMemberIds.some((id) => id >= startId && id <= endId);
    if (!hasEligibleInRange) continue;

    const hasSignedInRange = signedIds.some((id) => id >= startId && id <= endId);
    const hasViceSecInRange = viceSecIds.some((id) => id >= startId && id <= endId);
    const pageMarkedEmpty = signedPagesMeta
      ? signedPagesMeta.find((m) => m.pageIndex === p + 1)?.isEmpty
      : !hasSignedInRange;

    if ((pageMarkedEmpty || !hasSignedInRange) && hasViceSecInRange) {
      missingPageRanges.push({ pageIndex: p + 1, startId, endId });
    }
  }

  // Check for out-of-range IDs if per-page inputs were provided
  const outOfRangeWarnings = [];
  if (signedPagesMeta) {
    for (const meta of signedPagesMeta) {
      if (meta.ids && meta.ids.length > 0) {
        const outside = meta.ids.filter((id) => id < meta.startId || id > meta.endId);
        if (outside.length > 0) {
          outOfRangeWarnings.push({
            type: "OUT_OF_PAGE_RANGE",
            pageIndex: meta.pageIndex,
            message: `Signed Sheet Page ${meta.pageIndex} (${meta.startId}–${meta.endId}) contains IDs outside its range: ${outside.join(", ")}`,
          });
        }
      }
    }
  }

  const mismatches = [];
  let matchedPresent = 0;
  let matchedAbsent = 0;
  const recommendedPresentIds = [];
  const recommendedAbsentIds = [];

  for (const id of eligibleMemberIds) {
    const inSigned = signedSet.has(id);
    const inViceSec = viceSecSet.has(id);

    if (inSigned && inViceSec) {
      matchedPresent++;
      recommendedPresentIds.push(id);
    } else if (!inSigned && !inViceSec) {
      matchedAbsent++;
      recommendedAbsentIds.push(id);
    } else if (inSigned && !inViceSec) {
      // Signed = Present, Vice-Sec = Absent -> Priority: Signed (Present)
      recommendedPresentIds.push(id);
      mismatches.push({
        member_id: id,
        signedPresent: true,
        viceSecPresent: false,
        recommendedPresent: true,
        status: "MISMATCH_SIGNED_ONLY",
        severity: "warning",
        note: "Signed on member sheet, but not marked on Vice-Secretary sheet. Defaulted to Present (Signed priority).",
      });
    } else {
      // Signed = Absent, Vice-Sec = Present -> Priority: Signed (Absent) - High Warning!
      recommendedAbsentIds.push(id);
      mismatches.push({
        member_id: id,
        signedPresent: false,
        viceSecPresent: true,
        recommendedPresent: false,
        status: "MISMATCH_VS_ONLY",
        severity: "error",
        note: "Marked on Vice-Secretary sheet, but NO signature on member sheet. Defaulted to Absent (Signed priority) — verify carefully to avoid wrongful absence/fine.",
      });
    }
  }

  // Build 28-member printing column summaries (matching AttendanceChart & Vice-Sec sheet)
  const totalColumns = Math.max(1, Math.ceil(maxEligibleId / VICE_SEC_COLUMN_SIZE));
  const columnSummaries = [];
  for (let c = 0; c < totalColumns; c++) {
    const startId = c * VICE_SEC_COLUMN_SIZE + 1;
    const endId = (c + 1) * VICE_SEC_COLUMN_SIZE;
    const colEligible = eligibleMemberIds.filter((id) => id >= startId && id <= endId);
    const colSigned = colEligible.filter((id) => signedSet.has(id)).length;
    const colViceSec = colEligible.filter((id) => viceSecSet.has(id)).length;
    const colMismatch = mismatches.filter((m) => m.member_id >= startId && m.member_id <= endId).length;

    if (colEligible.length > 0) {
      columnSummaries.push({
        colIndex: c + 1,
        startId,
        endId,
        activeCount: colEligible.length,
        signedCount: colSigned,
        viceSecCount: colViceSec,
        mismatchCount: colMismatch,
      });
    }
  }

  const warnings = [...outOfRangeWarnings];
  if (missingPageRanges.length > 0) {
    warnings.push({
      type: "MISSING_SIGNED_PAGE",
      pages: missingPageRanges,
      message: `Signed Sheet is missing data for ${missingPageRanges
        .map((p) => `Page ${p.pageIndex} (IDs ${p.startId}–${p.endId})`)
        .join(", ")}, even though Vice-Secretary sheet has attendance in those ranges.`,
    });
  }
  if (invalidSignedIds.length > 0) {
    warnings.push({
      type: "INELIGIBLE_SIGNED_IDS",
      ids: invalidSignedIds,
      message: `Signed Sheet contains ${invalidSignedIds.length} inactive/attendance-free/unknown ID(s) that were ignored: ${invalidSignedIds.join(", ")}`,
    });
  }
  if (invalidViceSecIds.length > 0) {
    warnings.push({
      type: "INELIGIBLE_VS_IDS",
      ids: invalidViceSecIds,
      message: `Vice-Secretary Sheet contains ${invalidViceSecIds.length} inactive/attendance-free/unknown ID(s) that were ignored: ${invalidViceSecIds.join(", ")}`,
    });
  }

  return {
    summary: {
      totalEligible: eligibleMemberIds.length,
      matchedPresent,
      matchedAbsent,
      mismatchesCount: mismatches.length,
      signedTotal: signedIds.filter((id) => eligibleSet.has(id)).length,
      viceSecTotal: viceSecIds.filter((id) => eligibleSet.has(id)).length,
    },
    warnings,
    hasMissingPages: missingPageRanges.length > 0,
    missingPageRanges,
    invalidSignedIds,
    invalidViceSecIds,
    mismatches,
    columnSummaries,
    recommendedPresentIds,
    recommendedAbsentIds,
  };
}
