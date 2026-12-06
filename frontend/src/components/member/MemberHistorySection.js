import React from "react"
import { Box, Typography, Chip } from "@mui/material"
import {
  History as HistoryIcon,
  Group as GroupIcon,
} from "@mui/icons-material"
import dayjs from "dayjs"

export const MEMBER_STATUS_LABELS = {
  regular: "සාමාන්‍ය",
  "funeral-free": "අවමංගල්‍ය වැඩවලින් නිදහස්",
  "attendance-free": "පැමිණීමෙන් නිදහස්",
  "paid-free": "මුදල් ගෙවීම මගින් නිදහස් වූ",
  free: "නිදහස්",
  suspended: "තාවකාලිකව අත්හිටුවන ලද",
  canceled: "අවලංගු කරන ලද",
}

const DEPENDENT_ACTION_META = {
  added: { label: "එක් කළා", color: "success" },
  removed: { label: "ඉවත් කළා", color: "error" },
  updated: { label: "යාවත්කාලීන කළා", color: "info" },
  deceased: { label: "මියගොස් ඇත", color: "error" },
  transferred: { label: "සාමාජිකත්වය මාරු කළා", color: "secondary" },
}

const formatYM = (year, month) =>
  `${year}-${String(month).padStart(2, "0")}`

export const getActiveStatusFromHistory = (member, refDate = new Date()) => {
  if (!member) return "regular"
  if (member.activeStatus) return member.activeStatus
  if (member.status === "paid-free") return "paid-free"

  const hist = Array.isArray(member.statusHistory) ? member.statusHistory : []
  if (hist.length === 0) return member.status || "regular"

  const d = refDate instanceof Date ? refDate : new Date(refDate)
  const targetKey = d.getFullYear() * 100 + (d.getMonth() + 1)
  const sorted = [...hist].sort(
    (a, b) =>
      a.effectiveYear * 100 + a.effectiveMonth - (b.effectiveYear * 100 + b.effectiveMonth)
  )
  let matched = null
  for (const entry of sorted) {
    if (entry.effectiveYear * 100 + entry.effectiveMonth <= targetKey) {
      matched = entry
    } else {
      break
    }
  }
  if (matched) return matched.status
  return member.status && member.status !== "paid-free" ? member.status : "regular"
}

export const getScheduledStatusFromHistory = (member, refDate = new Date()) => {
  if (!member) return null
  if (member.scheduledStatusChange) return member.scheduledStatusChange

  const hist = Array.isArray(member.statusHistory) ? member.statusHistory : []
  if (hist.length === 0) return null

  const d = refDate instanceof Date ? refDate : new Date(refDate)
  const currentKey = d.getFullYear() * 100 + (d.getMonth() + 1)
  const sorted = [...hist].sort(
    (a, b) =>
      a.effectiveYear * 100 + a.effectiveMonth - (b.effectiveYear * 100 + b.effectiveMonth)
  )
  return sorted.find((e) => e.effectiveYear * 100 + e.effectiveMonth > currentKey) || null
}

export default function MemberHistorySection({
  statusHistory = [],
  paidFreeYears = [],
  dependentHistory = [],
  siblingsHistory = [],
  mode = "both", // "both" | "status" | "dependents"
  compact = false,
}) {
  const showStatusBlock =
    (mode === "both" || mode === "status") &&
    ((Array.isArray(statusHistory) && statusHistory.length > 0) ||
      (Array.isArray(paidFreeYears) && paidFreeYears.length > 0))

  const showDependentsBlock =
    (mode === "both" || mode === "dependents") &&
    ((Array.isArray(dependentHistory) && dependentHistory.length > 0) ||
      (Array.isArray(siblingsHistory) && siblingsHistory.length > 0))

  if (!showStatusBlock && !showDependentsBlock) {
    return null
  }

  const now = new Date()
  const currentKey = now.getFullYear() * 100 + (now.getMonth() + 1)

  const sortedStatus = Array.isArray(statusHistory)
    ? [...statusHistory].sort(
        (a, b) =>
          a.effectiveYear * 100 + a.effectiveMonth - (b.effectiveYear * 100 + b.effectiveMonth)
      )
    : []

  let activeStatusIdx = -1
  sortedStatus.forEach((entry, idx) => {
    if (entry.effectiveYear * 100 + entry.effectiveMonth <= currentKey) {
      activeStatusIdx = idx
    }
  })

  const sortedPaidFree = Array.isArray(paidFreeYears)
    ? [...paidFreeYears].sort((a, b) => Number(a.year) - Number(b.year))
    : []

  const sortedDependentsHistory = Array.isArray(dependentHistory)
    ? [...dependentHistory].sort(
        (a, b) => new Date(b.changedAt || 0) - new Date(a.changedAt || 0)
      )
    : []

  const sortedSiblingsHistory = Array.isArray(siblingsHistory)
    ? [...siblingsHistory].sort(
        (a, b) =>
          a.effectiveYear * 100 + a.effectiveMonth - (b.effectiveYear * 100 + b.effectiveMonth)
      )
    : []

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: compact ? 1.25 : 2,
        mt: compact ? 1.5 : 2,
      }}
    >
      {showStatusBlock && (
        <Box
          sx={{
            p: compact ? 1.25 : 1.75,
            borderRadius: 1.5,
            bgcolor: "#f8fafc",
            border: "1px solid #e2e8f0",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.75 }}>
            <HistoryIcon fontSize="small" color="primary" />
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              සාමාජික තත්ව ඉතිහාසය
            </Typography>
          </Box>

          {sortedStatus.length > 0 && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
              {sortedStatus.map((h, i) => {
                const entryKey = h.effectiveYear * 100 + h.effectiveMonth
                const isFuture = entryKey > currentKey
                const isActive = i === activeStatusIdx
                const ymStr = formatYM(h.effectiveYear, h.effectiveMonth)
                const statusLabel = MEMBER_STATUS_LABELS[h.status] || h.status
                return (
                  <Chip
                    key={`${ymStr}-${i}`}
                    size="small"
                    variant={isActive ? "filled" : "outlined"}
                    color={isFuture ? "info" : isActive ? "primary" : "default"}
                    label={`${ymStr} සිට: ${statusLabel}${isFuture ? " (ඉදිරියේදී)" : ""}`}
                    sx={{ fontWeight: isActive || isFuture ? 600 : 400 }}
                  />
                )
              })}
            </Box>
          )}

          {sortedPaidFree.length > 0 && (
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 0.75,
                mt: sortedStatus.length > 0 ? 1 : 0,
              }}
            >
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                මුදල් ගෙවා නිදහස් වසර:
              </Typography>
              {sortedPaidFree.map((pf, idx) => (
                <Chip
                  key={`${pf.year}-${idx}`}
                  size="small"
                  variant="outlined"
                  color="info"
                  label={`${pf.year} (රු. ${Number(pf.amount || 0).toLocaleString()})`}
                />
              ))}
            </Box>
          )}
        </Box>
      )}

      {showDependentsBlock && (
        <Box
          sx={{
            p: compact ? 1.25 : 1.75,
            borderRadius: 1.5,
            bgcolor: "#fafafa",
            border: "1px solid #e0e0e0",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
            <GroupIcon fontSize="small" color="primary" />
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              යැපෙන්නන් වෙනස්වීම් ඉතිහාසය
            </Typography>
          </Box>

          {sortedDependentsHistory.length > 0 && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
              {sortedDependentsHistory.map((entry, idx) => {
                const meta = DEPENDENT_ACTION_META[entry.action] || {
                  label: entry.action,
                  color: "default",
                }
                const dateText = entry.changedAt
                  ? dayjs(entry.changedAt).format("YYYY-MM-DD")
                  : "-"
                const relText =
                  entry.previousRelationship && entry.relationship
                    ? `${entry.previousRelationship} → ${entry.relationship}`
                    : entry.relationship || ""
                const effText =
                  entry.effectiveYear && entry.effectiveMonth
                    ? `${formatYM(entry.effectiveYear, entry.effectiveMonth)} සිට`
                    : ""
                return (
                  <Box
                    key={entry._id || idx}
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 1,
                      p: 0.75,
                      borderRadius: 1,
                      bgcolor: "#fff",
                      border: "1px solid #eeeeee",
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ minWidth: 78, fontWeight: 600 }}
                    >
                      {dateText}
                    </Typography>
                    <Chip
                      size="small"
                      label={meta.label}
                      color={meta.color}
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                    <Typography variant="body2" fontWeight={600}>
                      {entry.dependentName}
                    </Typography>
                    {relText && (
                      <Typography variant="body2" color="text.secondary">
                        ({relText})
                      </Typography>
                    )}
                    {entry.details && (
                      <Typography variant="caption" color="text.secondary">
                        • {entry.details}
                      </Typography>
                    )}
                    {effText && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="primary"
                        label={`ගාස්තු වෙනස: ${effText}`}
                        sx={{ ml: { sm: "auto" } }}
                      />
                    )}
                  </Box>
                )
              })}
            </Box>
          )}

          {sortedSiblingsHistory.length > 0 && (
            <Box
              sx={{
                mt: sortedDependentsHistory.length > 0 ? 1.25 : 0,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 0.75,
              }}
            >
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                සහෝදර/සහෝදරියන් ගාස්තු ඉතිහාසය:
              </Typography>
              {sortedSiblingsHistory.map((h, i) => (
                <Chip
                  key={`${h.effectiveYear}-${h.effectiveMonth}-${i}`}
                  size="small"
                  variant="outlined"
                  label={`${formatYM(h.effectiveYear, h.effectiveMonth)} සිට: ${h.count}`}
                />
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}
