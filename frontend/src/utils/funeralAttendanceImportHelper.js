import { parseMemberIdsInput } from "./attendanceReconciler.js"

export const FUNERAL_SHEET_PAGE_SIZE = 100

const FUNERAL_PREFERRED_KEYS = [
  "attended_member_ids",
  "present_member_ids",
  "ticked_member_numbers",
  "member_ids",
]

function toOptionalCount(val) {
  if (val === null || val === undefined || val === "") return null
  const num = Number(val)
  return Number.isInteger(num) && num >= 0 ? num : null
}

/**
 * Parse NotebookLM / Gemini JSON output for a funeral attendance sheet.
 * Reuses parseMemberIdsInput and also extracts optional column_counts ({ left, right }).
 */
export function parseFuneralSheetInput(rawText) {
  const baseResult = parseMemberIdsInput(rawText, FUNERAL_PREFERRED_KEYS)

  let columnCounts = { left: null, right: null }
  if (rawText && rawText.trim() && !baseResult.error) {
    let text = rawText.trim()
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim()
    text = text.replace(/,\s*$/, "")

    let parsedObj = null
    try {
      parsedObj = JSON.parse(text)
    } catch (_) {
      try {
        parsedObj = JSON.parse(`{${text}}`)
      } catch (_) {
        parsedObj = null
      }
    }

    if (parsedObj && typeof parsedObj === "object" && !Array.isArray(parsedObj)) {
      const counts = parsedObj.column_counts
      if (counts && typeof counts === "object") {
        columnCounts = {
          left: toOptionalCount(counts.left),
          right: toOptionalCount(counts.right),
        }
      }
    }
  }

  return {
    ids: baseResult.ids,
    columnCounts,
    error: baseResult.error,
    isEmpty: baseResult.isEmpty,
  }
}

/**
 * Validate imported funeral attendance IDs against eligible/exempt members,
 * 100-ID page ranges, and printing column ranges.
 */
export function validateFuneralAttendanceImport({
  allMemberIds = [],
  membersWithStatus = [],
  importedIds = [],
  pagesMeta = null,
  columnRanges = [],
  expectedColumnCounts = {},
}) {
  const allSet = new Set(allMemberIds)
  const exemptSet = new Set()

  membersWithStatus.forEach((member) => {
    if (
      member.showStatus &&
      ["attendance-free", "free", "paid-free"].includes(member.status)
    ) {
      exemptSet.add(member.member_id)
    }
  })

  const editableIds = allMemberIds.filter((id) => !exemptSet.has(id))
  const editableSet = new Set(editableIds)

  const uniqueImported = Array.from(new Set(importedIds)).sort((a, b) => a - b)

  const validPresentIds = uniqueImported.filter((id) => editableSet.has(id))
  const exemptIgnoredIds = uniqueImported.filter((id) => exemptSet.has(id))
  const unknownIgnoredIds = uniqueImported.filter((id) => !allSet.has(id))

  const validPresentSet = new Set(validPresentIds)
  const absentIds = editableIds.filter((id) => !validPresentSet.has(id))

  // Detect missing 100-ID pages and out-of-range IDs
  const maxId = allMemberIds.length > 0 ? Math.max(...allMemberIds) : 0
  const totalPages = Math.max(1, Math.ceil(maxId / FUNERAL_SHEET_PAGE_SIZE))

  const missingPageRanges = []
  for (let p = 0; p < totalPages; p++) {
    const startId = p * FUNERAL_SHEET_PAGE_SIZE + 1
    const endId = (p + 1) * FUNERAL_SHEET_PAGE_SIZE
    const hasEditableInRange = editableIds.some((id) => id >= startId && id <= endId)
    if (!hasEditableInRange) continue

    if (pagesMeta) {
      const meta = pagesMeta.find((m) => m.pageIndex === p + 1)
      if (!meta || meta.isEmpty) {
        missingPageRanges.push({ pageIndex: p + 1, startId, endId })
      }
    } else {
      const hasPresentInRange = validPresentIds.some((id) => id >= startId && id <= endId)
      if (!hasPresentInRange) {
        missingPageRanges.push({ pageIndex: p + 1, startId, endId })
      }
    }
  }

  const warnings = []

  if (pagesMeta) {
    for (const meta of pagesMeta) {
      if (meta.ids && meta.ids.length > 0) {
        const outside = meta.ids.filter((id) => id < meta.startId || id > meta.endId)
        if (outside.length > 0) {
          warnings.push({
            type: "OUT_OF_PAGE_RANGE",
            pageIndex: meta.pageIndex,
            message: `Page ${meta.pageIndex} (${meta.startId}–${meta.endId}) contains IDs outside its range: ${outside.join(", ")}`,
          })
        }
      }
    }
  }

  if (missingPageRanges.length > 0) {
    warnings.push({
      type: "MISSING_PAGE",
      pages: missingPageRanges,
      message: `Missing data for ${missingPageRanges
        .map((p) => `Page ${p.pageIndex} (IDs ${p.startId}–${p.endId})`)
        .join(", ")}. Active members in missing pages would be marked absent.`,
    })
  }

  if (exemptIgnoredIds.length > 0) {
    warnings.push({
      type: "EXEMPT_IDS_IGNORED",
      ids: exemptIgnoredIds,
      message: `Ignored ${exemptIgnoredIds.length} exempt (free / attendance-free / paid-free) member ID(s): ${exemptIgnoredIds.join(", ")}`,
    })
  }

  if (unknownIgnoredIds.length > 0) {
    warnings.push({
      type: "UNKNOWN_IDS_IGNORED",
      ids: unknownIgnoredIds,
      message: `Ignored ${unknownIgnoredIds.length} unknown / inactive member ID(s): ${unknownIgnoredIds.join(", ")}`,
    })
  }

  // Compute per-column summaries matching FuneralAttChart printing columns
  const columnSummaries = columnRanges.map((range, idx) => {
    const startId = Number(range.startId)
    const endId = Number(range.endId)
    const activeCount = editableIds.filter((id) => id >= startId && id <= endId).length
    const presentCount = validPresentIds.filter((id) => id >= startId && id <= endId).length
    const absentCount = activeCount - presentCount

    const rawExpected = expectedColumnCounts ? expectedColumnCounts[idx] : null
    const expectedCount =
      rawExpected === null || rawExpected === undefined || rawExpected === ""
        ? null
        : Number(rawExpected)
    const validExpected = expectedCount !== null && Number.isFinite(expectedCount) ? expectedCount : null
    const countDiff = validExpected !== null ? presentCount - validExpected : null

    if (countDiff !== null && countDiff !== 0) {
      warnings.push({
        type: "COLUMN_COUNT_MISMATCH",
        colIndex: idx + 1,
        message: `Page ${Math.floor(idx / 2) + 1} Col ${(idx % 2) + 1} (${startId}–${endId}): extracted ${presentCount} vs sheet count ${validExpected} (${countDiff > 0 ? "+" : ""}${countDiff}).`,
      })
    }

    return {
      colIndex: idx + 1,
      pageIndex: Math.floor(idx / 2) + 1,
      pageColIndex: (idx % 2) + 1,
      startId,
      endId,
      activeCount,
      presentCount,
      absentCount,
      expectedCount: validExpected,
      countDiff,
    }
  })

  const hasColumnMismatches = columnSummaries.some(
    (col) => col.countDiff !== null && col.countDiff !== 0
  )

  return {
    summary: {
      totalAll: allMemberIds.length,
      totalEditable: editableIds.length,
      presentCount: validPresentIds.length,
      absentCount: absentIds.length,
      exemptCount: exemptSet.size,
      ignoredCount: exemptIgnoredIds.length + unknownIgnoredIds.length,
    },
    warnings,
    hasMissingPages: missingPageRanges.length > 0,
    hasColumnMismatches,
    validPresentIds,
    absentIds,
    exemptIgnoredIds,
    unknownIgnoredIds,
    columnSummaries,
  }
}
