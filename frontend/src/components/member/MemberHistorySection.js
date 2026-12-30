import React from "react"
import { Box, Typography, Chip } from "@mui/material"
import {
  History as HistoryIcon,
  Group as GroupIcon,
  SwapHoriz as SwapHorizIcon,
  AdminPanelSettings as AdminIcon,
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

export const MEMBERSHIP_EVENT_META = {
  "member-deceased": { label: "සාමාජිකයා මියගොස් ඇත", color: "error" },
  "transfer-after-death": { label: "මරණයෙන් පසු මාරු කළා", color: "warning" },
  "transfer-living": { label: "යැපෙන්නෙකුට මාරු කළා", color: "secondary" },
  "nominal-membership": { label: "නාමික සාමාජිකත්වය", color: "info" },
  deactivated: { label: "සාමාජිකත්වය අක්‍රීය කළා", color: "error" },
  reactivated: { label: "යළි සක්‍රීය කළා", color: "success" },
  other: { label: "වෙනස් කිරීම", color: "default" },
}

export const OFFICER_ROLE_LABELS = {
  chairman: "සභාපති",
  secretary: "ලේකම්",
  "vice-chairman": "උප සභාපති",
  "vice-secretary": "උප ලේකම්",
  treasurer: "භාණ්ඩාගාරික",
  "loan-treasurer": "ණය භාණ්ඩාගාරික",
  auditor: "විගණකරු",
  "speaker-handler": "ශබ්ද විකාශන භාරකරු",
  "cemetery-inspector": "සුසන භුමි කටයුතු පරීක්ෂක",
  "store-keeper": "ගබඩා භාරකරු",
  "area-admin": "ප්‍රදේශ පරිපාලක",
  "area-helper": "ප්‍රදේශ සහායක",
  "adjudication-panel": "විනිශ්චය මණ්ඩලය",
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

const toDateKey = (val) => {
  if (!val) return ""
  const d = dayjs(val)
  return d.isValid() ? d.format("YYYY-MM-DD") : ""
}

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

export const buildUnifiedMembershipEvents = ({
  membershipHistory = [],
  transferHistory = [],
  dateOfDeath = null,
  deactivatedAt = null,
  membershipTransferredDate = null,
  memberName = "",
}) => {
  const events = []
  const seenKeys = new Set()

  const addEvent = (evt) => {
    const dKey = toDateKey(evt.date)
    const isTransfer =
      evt.eventType === "transfer-after-death" || evt.eventType === "transfer-living"
    const dedupeKey = isTransfer
      ? `transfer|${dKey}|${evt.memberName || ""}|${evt.toName || ""}`
      : evt.eventType === "nominal-membership"
      ? `nominal|${dKey}|${evt.toName || ""}`
      : `${evt.eventType}|${dKey}`
    if (seenKeys.has(dedupeKey)) return
    seenKeys.add(dedupeKey)
    events.push(evt)
  }

  // 1. Explicit membershipHistory entries
  if (Array.isArray(membershipHistory)) {
    membershipHistory.forEach((item) => {
      if (!item || !item.eventType) return
      addEvent({
        _id: item._id,
        eventType: item.eventType,
        date: item.date,
        memberName: item.memberName || "",
        toName: item.toName || "",
        toRelationship: item.toRelationship || "",
        details: item.details || "",
      })
    })
  }

  // 2. Fallback from legacy transferHistory entries
  if (Array.isArray(transferHistory)) {
    transferHistory.forEach((tr) => {
      if (!tr) return
      const isDeathTransfer =
        tr.reason === "death-transfer" || Boolean(tr.previousMemberDateOfDeath)
      if (tr.previousMemberDateOfDeath) {
        addEvent({
          eventType: "member-deceased",
          date: tr.previousMemberDateOfDeath,
          memberName: tr.fromName || "",
          toName: "",
          toRelationship: "",
          details: "සාමාජිකයා මියගොස් ඇත",
        })
      }
      addEvent({
        eventType: isDeathTransfer ? "transfer-after-death" : "transfer-living",
        date: tr.transferredDate || tr.recordedAt,
        memberName: tr.fromName || "",
        toName: tr.toName || "",
        toRelationship: tr.toRelationship || "",
        details: isDeathTransfer
          ? "සාමාජිකයා මියයාමෙන් පසු යැපෙන්නෙකුට සාමාජිකත්වය මාරු කිරීම"
          : tr.formerMemberRelationship
          ? `හිටපු සාමාජිකයා යැපෙන්නෙකු ලෙස (${tr.formerMemberRelationship})`
          : "සාමාජිකත්වය යැපෙන්නෙකුට මාරු කිරීම",
      })
    })
  }

  // 3. Fallback from top-level dateOfDeath
  if (dateOfDeath) {
    addEvent({
      eventType: "member-deceased",
      date: dateOfDeath,
      memberName: memberName || "",
      toName: "",
      toRelationship: "",
      details: "සාමාජිකයා මියගොස් ඇත",
    })
  }

  // 4. Fallback from top-level deactivated_at
  if (deactivatedAt) {
    addEvent({
      eventType: "deactivated",
      date: deactivatedAt,
      memberName: memberName || "",
      toName: "",
      toRelationship: "",
      details: "සාමාජිකත්වය අක්‍රීය කර ඇත",
    })
  }

  // 5. Fallback from top-level membershipTransferredDate if no transfer recorded yet
  const hasTransferEvent = events.some(
    (e) => e.eventType === "transfer-after-death" || e.eventType === "transfer-living"
  )
  if (membershipTransferredDate && !hasTransferEvent) {
    addEvent({
      eventType: "transfer-living",
      date: membershipTransferredDate,
      memberName: "",
      toName: memberName || "",
      toRelationship: "",
      details: "සාමාජිකත්වය යැපෙන්නෙකුට මාරු කිරීම",
    })
  }

  return events.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
}

export default function MemberHistorySection({
  statusHistory = [],
  paidFreeYears = [],
  dependentHistory = [],
  siblingsHistory = [],
  membershipHistory = [],
  transferHistory = [],
  officerHistory = [],
  dateOfDeath = null,
  deactivatedAt = null,
  membershipTransferredDate = null,
  memberName = "",
  mode = "both", // "both" | "all" | "status" | "membership" | "dependents" | "officer"
  compact = false,
}) {
  const unifiedMembershipEvents = buildUnifiedMembershipEvents({
    membershipHistory,
    transferHistory,
    dateOfDeath,
    deactivatedAt,
    membershipTransferredDate,
    memberName,
  })

  const showStatusBlock =
    (mode === "both" || mode === "all" || mode === "status") &&
    ((Array.isArray(statusHistory) && statusHistory.length > 0) ||
      (Array.isArray(paidFreeYears) && paidFreeYears.length > 0))

  const showMembershipBlock =
    (mode === "both" || mode === "all" || mode === "membership") &&
    unifiedMembershipEvents.length > 0

  const showDependentsBlock =
    (mode === "both" || mode === "all" || mode === "dependents") &&
    ((Array.isArray(dependentHistory) && dependentHistory.length > 0) ||
      (Array.isArray(siblingsHistory) && siblingsHistory.length > 0))

  const sortedOfficerHistory = Array.isArray(officerHistory)
    ? [...officerHistory].sort((a, b) => Number(b.year || 0) - Number(a.year || 0))
    : []

  const showOfficerBlock =
    (mode === "both" || mode === "all" || mode === "officer") &&
    sortedOfficerHistory.length > 0

  if (!showStatusBlock && !showMembershipBlock && !showDependentsBlock && !showOfficerBlock) {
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

      {showMembershipBlock && (
        <Box
          sx={{
            p: compact ? 1.25 : 1.75,
            borderRadius: 1.5,
            bgcolor: "#fff8f6",
            border: "1px solid #f0d9d4",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
            <SwapHorizIcon fontSize="small" color="primary" />
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              සාමාජිකත්ව වෙනස්වීම් ඉතිහාසය
            </Typography>
          </Box>

          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
            {unifiedMembershipEvents.map((evt, idx) => {
              const meta = MEMBERSHIP_EVENT_META[evt.eventType] || {
                label: evt.eventType,
                color: "default",
              }
              const dateText = evt.date ? dayjs(evt.date).format("YYYY-MM-DD") : "-"
              const namesText =
                evt.memberName && evt.toName
                  ? `${evt.memberName} → ${evt.toName}${evt.toRelationship ? ` (${evt.toRelationship})` : ""}`
                  : evt.toName
                  ? `→ ${evt.toName}${evt.toRelationship ? ` (${evt.toRelationship})` : ""}`
                  : evt.memberName || ""

              return (
                <Box
                  key={evt._id || `${evt.eventType}-${dateText}-${idx}`}
                  sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 1,
                    p: 0.75,
                    borderRadius: 1,
                    bgcolor: "#fff",
                    border: "1px solid #f0e4e1",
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
                  {namesText && (
                    <Typography variant="body2" fontWeight={600}>
                      {namesText}
                    </Typography>
                  )}
                  {evt.details && (
                    <Typography variant="caption" color="text.secondary">
                      • {evt.details}
                    </Typography>
                  )}
                </Box>
              )
            })}
          </Box>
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

      {showOfficerBlock && (
        <Box
          sx={{
            p: compact ? 1.25 : 1.75,
            borderRadius: 1.5,
            bgcolor: "#f0fdf4",
            border: "1px solid #bbf7d0",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.75 }}>
            <AdminIcon fontSize="small" color="success" />
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              නිලතල ඉතිහාසය
            </Typography>
          </Box>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            {sortedOfficerHistory.map((entry, idx) => {
              const roleTexts = (entry.roles || []).map((r) => {
                const roleLabel = OFFICER_ROLE_LABELS[r.role] || r.role
                return r.area ? `${roleLabel} (${r.area})` : roleLabel
              })
              return (
                <Chip
                  key={`${entry.year}-${idx}`}
                  size="small"
                  variant={entry.year === now.getFullYear() ? "filled" : "outlined"}
                  color={entry.year === now.getFullYear() ? "success" : "default"}
                  label={`${entry.year}: ${roleTexts.join(", ")}`}
                  sx={{ fontWeight: entry.year === now.getFullYear() ? 600 : 400 }}
                />
              )
            })}
          </Box>
        </Box>
      )}
    </Box>
  )
}
