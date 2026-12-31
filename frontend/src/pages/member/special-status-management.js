import React, { useCallback, useEffect, useMemo, useState } from "react"
import Layout from "../../components/layout"
import loadable from "@loadable/component"
import { navigate } from "gatsby"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  Grid2,
  IconButton,
  InputAdornment,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import PeopleIcon from "@mui/icons-material/People"
import PaymentsIcon from "@mui/icons-material/Payments"
import EventBusyIcon from "@mui/icons-material/EventBusy"
import WorkOffIcon from "@mui/icons-material/WorkOff"
import AddIcon from "@mui/icons-material/Add"
import DeleteIcon from "@mui/icons-material/Delete"
import ContentCopyIcon from "@mui/icons-material/ContentCopy"
import SearchIcon from "@mui/icons-material/Search"
import StarIcon from "@mui/icons-material/Star"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import api from "../../utils/api"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const VIEWER_ROLES = [
  "secretary",
  "chairman",
  "super-admin",
  "auditor",
  "vice-chairman",
  "vice-secretary",
  "treasurer",
]

const STATUS_CONFIGS = [
  {
    key: "free",
    dataKey: "free",
    title: "පුර්ණ නිදහස් සාමාජිකයින්",
    shortLabel: "පුර්ණ නිදහස්",
    color: "#2e7d32",
    bgTint: "#f1f8e9",
    borderColor: "#c5e1a5",
    icon: PeopleIcon,
  },
  {
    key: "paid-free",
    dataKey: "paidFree",
    title: "මුදල් ගෙවීම මගින් නිදහස් වූ",
    shortLabel: "මුදල් ගෙවා නිදහස්",
    color: "#0288d1",
    bgTint: "#e1f5fe",
    borderColor: "#81d4fa",
    icon: PaymentsIcon,
  },
  {
    key: "attendance-free",
    dataKey: "attendanceFree",
    title: "සහභාගීත්ව නිදහස්",
    shortLabel: "පැමිණීමෙන් නිදහස්",
    color: "#ed6c02",
    bgTint: "#fff3e0",
    borderColor: "#ffcc80",
    icon: EventBusyIcon,
  },
  {
    key: "funeral-free",
    dataKey: "funeralFree",
    title: "අවමංගල්‍ය කටයුතු නිදහස්",
    shortLabel: "අවමංගල්‍ය නිදහස්",
    color: "#9c27b0",
    bgTint: "#f3e5f5",
    borderColor: "#ce93d8",
    icon: WorkOffIcon,
  },
]

const STATUS_LABEL_MAP = STATUS_CONFIGS.reduce((acc, cfg) => {
  acc[cfg.key] = cfg.shortLabel
  return acc
}, {})

function parseMemberIdsInput(rawText) {
  if (!rawText) return []
  const tokens = String(rawText)
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
  const seen = new Set()
  const ids = []
  for (const token of tokens) {
    if (!/^\d+$/.test(token)) continue
    const n = parseInt(token, 10)
    if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
      seen.add(n)
      ids.push(n)
    }
  }
  return ids
}

export default function SpecialStatusManagement() {
  const currentYear = new Date().getFullYear()
  const yearOptions = useMemo(() => {
    const years = []
    for (let y = currentYear + 1; y >= 2024; y -= 1) {
      years.push(y)
    }
    return years
  }, [currentYear])

  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [roles, setRoles] = useState([])
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [loading, setLoading] = useState(false)
  const [submittingStatus, setSubmittingStatus] = useState(null)
  const [copying, setCopying] = useState(false)

  const [statusData, setStatusData] = useState({
    free: [],
    paidFree: [],
    attendanceFree: [],
    funeralFree: [],
    counts: {
      free: 0,
      paidFree: 0,
      attendanceFree: 0,
      funeralFree: 0,
      totalSpecial: 0,
      totalActive: 0,
    },
    activeMembers: [],
    paidFreeAnnualFee: 15000,
  })

  const [idInputs, setIdInputs] = useState({
    free: "",
    "paid-free": "",
    "attendance-free": "",
    "funeral-free": "",
  })
  const [paidFreeAmountInput, setPaidFreeAmountInput] = useState("15000")
  const [searchFilters, setSearchFilters] = useState({
    free: "",
    "paid-free": "",
    "attendance-free": "",
    "funeral-free": "",
  })

  const [confirmState, setConfirmState] = useState({
    open: false,
    title: "",
    message: "",
    onConfirm: null,
  })

  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  })

  const canEdit = roles.includes("secretary")

  const showSnackbar = (message, severity = "success") => {
    setSnackbar({ open: true, message, severity })
  }

  const handleAuthStateChange = useCallback(
    ({ isAuthenticated: auth, roles: userRoles }) => {
      setIsAuthenticated(auth)
      setRoles(userRoles || [])
      if (!auth) {
        navigate("/login/user-login")
        return
      }
      const allowed = (userRoles || []).some((r) => VIEWER_ROLES.includes(r))
      if (!allowed) {
        navigate("/login/user-login")
      }
    },
    []
  )

  const fetchStatuses = useCallback(async (year) => {
    setLoading(true)
    try {
      const res = await api.get(`/member/special-statuses?year=${year}`)
      const data = res.data
      if (data && data.success) {
        setStatusData({
          free: data.free || [],
          paidFree: data.paidFree || [],
          attendanceFree: data.attendanceFree || [],
          funeralFree: data.funeralFree || [],
          counts: data.counts || {
            free: 0,
            paidFree: 0,
            attendanceFree: 0,
            funeralFree: 0,
            totalSpecial: 0,
            totalActive: 0,
          },
          activeMembers: data.activeMembers || [],
          paidFreeAnnualFee: Number(data.paidFreeAnnualFee || 15000),
        })
        setPaidFreeAmountInput(String(Number(data.paidFreeAnnualFee || 15000)))
      }
    } catch (err) {
      console.error("Error loading special statuses:", err)
      showSnackbar(
        err.response?.data?.error || "විශේෂ සාමාජික තත්ත්වයන් ලබා ගැනීමට නොහැකි විය.",
        "error"
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return
    const allowed = roles.some((r) => VIEWER_ROLES.includes(r))
    if (!allowed) return
    fetchStatuses(selectedYear)
  }, [isAuthenticated, roles, selectedYear, fetchStatuses])

  const activeMemberMap = useMemo(() => {
    const map = new Map()
    ;(statusData.activeMembers || []).forEach((m) => {
      map.set(Number(m.member_id), m)
    })
    return map
  }, [statusData.activeMembers])

  const getPreviewItems = (statusKey) => {
    const ids = parseMemberIdsInput(idInputs[statusKey])
    const desiredFee = Number(paidFreeAmountInput)
    return ids.map((id) => {
      const member = activeMemberMap.get(id)
      if (!member) {
        return { id, kind: "invalid", label: `#${id} (හමු නොවීය / අක්‍රීයයි)` }
      }
      if (member.yearStatus === "suspended" || member.yearStatus === "canceled") {
        return {
          id,
          kind: "invalid",
          label: `#${id} - ${member.name || "---"} (අත්හිටුවා / අවලංගුයි)`,
        }
      }
      if (member.yearStatus === statusKey) {
        const feeChanged =
          statusKey === "paid-free" &&
          Number.isFinite(desiredFee) &&
          desiredFee >= 0 &&
          member.paidFreeAmount !== null &&
          Number(member.paidFreeAmount) !== desiredFee
        if (feeChanged) {
          return {
            id,
            kind: "move",
            label: `#${id} - ${member.name || "---"} (ගාස්තුව යාවත්කාලීන වේ)`,
          }
        }
        return {
          id,
          kind: "already",
          label: `#${id} - ${member.name || "---"} (දැනටමත් ඇත)`,
        }
      }
      if (member.yearStatus && member.yearStatus !== "regular") {
        return {
          id,
          kind: "move",
          label: `#${id} - ${member.name || "---"} (මාරු වේ: ${
            STATUS_LABEL_MAP[member.yearStatus] || member.yearStatus
          })`,
        }
      }
      return {
        id,
        kind: "valid",
        label: `#${id} - ${member.name || "---"}`,
      }
    })
  }

  const handleAssign = async (statusKey) => {
    const preview = getPreviewItems(statusKey)
    const assignableIds = preview
      .filter((p) => p.kind === "valid" || p.kind === "move")
      .map((p) => p.id)

    if (assignableIds.length === 0) {
      showSnackbar("එක් කිරීමට වලංගු සාමාජික අංක නොමැත.", "warning")
      return
    }

    setSubmittingStatus(statusKey)
    try {
      const payload = {
        year: selectedYear,
        status: statusKey,
        memberIds: assignableIds,
      }
      if (statusKey === "paid-free") {
        const amt = Number(paidFreeAmountInput)
        if (!Number.isFinite(amt) || amt < 0) {
          showSnackbar("වලංගු වාර්ෂික ගාස්තුවක් ඇතුළත් කරන්න.", "error")
          setSubmittingStatus(null)
          return
        }
        payload.paidFreeAmount = amt
      }

      const res = await api.post("/member/special-statuses/assign", payload)
      const d = res.data || {}
      const parts = [
        `${selectedYear} සඳහා සාමාජිකයින් ${d.updatedCount || 0} දෙනෙකු "${
          STATUS_LABEL_MAP[statusKey]
        }" ලෙස යාවත්කාලීන කරන ලදී.`,
      ]
      if (d.movedFromOtherStatus?.length > 0) {
        parts.push(`වෙනත් තත්ත්වයකින් මාරු වූ: ${d.movedFromOtherStatus.length}`)
      }
      if (d.alreadyInStatusIds?.length > 0) {
        parts.push(`දැනටමත් සිටි: ${d.alreadyInStatusIds.length}`)
      }
      if (d.notFoundIds?.length > 0) {
        parts.push(`හමු නොවූ: ${d.notFoundIds.join(", ")}`)
      }
      if (d.inactiveIds?.length > 0) {
        parts.push(`අක්‍රීය: ${d.inactiveIds.join(", ")}`)
      }
      showSnackbar(parts.join(" | "), "success")
      setIdInputs((prev) => ({ ...prev, [statusKey]: "" }))
      await fetchStatuses(selectedYear)
    } catch (err) {
      console.error("Error assigning special status:", err)
      showSnackbar(
        err.response?.data?.error || "සාමාජිකයින් එක් කිරීමට නොහැකි විය.",
        "error"
      )
    } finally {
      setSubmittingStatus(null)
    }
  }

  const handleRemove = async (statusKey, member) => {
    setSubmittingStatus(statusKey)
    try {
      await api.post("/member/special-statuses/remove", {
        year: selectedYear,
        status: statusKey,
        memberIds: [member.member_id],
      })
      showSnackbar(
        `#${member.member_id} ${member.name || ""} — ${selectedYear} "${
          STATUS_LABEL_MAP[statusKey]
        }" ලැයිස්තුවෙන් ඉවත් කරන ලදී.`,
        "success"
      )
      await fetchStatuses(selectedYear)
    } catch (err) {
      console.error("Error removing special status:", err)
      showSnackbar(
        err.response?.data?.error || "සාමාජිකයා ඉවත් කිරීමට නොහැකි විය.",
        "error"
      )
    } finally {
      setSubmittingStatus(null)
    }
  }

  const handleCopyPrevious = async (statuses = null) => {
    setCopying(true)
    try {
      const payload = { targetYear: selectedYear }
      if (Array.isArray(statuses) && statuses.length > 0) {
        payload.statuses = statuses
      }
      const res = await api.post(
        "/member/special-statuses/copy-previous",
        payload
      )
      const d = res.data || {}
      const parts = [
        `${d.sourceYear} සිට ${d.targetYear} වෙත සාමාජිකයින් ${
          d.copiedCount || 0
        } දෙනෙකු පිටපත් කරන ලදී.`,
      ]
      if (d.skippedCount > 0) {
        parts.push(`මඟ හැරුණු (දැනටමත් වෙනත් තත්ත්වයක් ඇති): ${d.skippedCount}`)
      }
      showSnackbar(parts.join(" | "), d.copiedCount > 0 ? "success" : "info")
      await fetchStatuses(selectedYear)
    } catch (err) {
      console.error("Error copying previous year statuses:", err)
      showSnackbar(
        err.response?.data?.error || "පෙර වසරෙන් පිටපත් කිරීමට නොහැකි විය.",
        "error"
      )
    } finally {
      setCopying(false)
    }
  }

  const openRemoveConfirm = (statusKey, member) => {
    setConfirmState({
      open: true,
      title: "විශේෂ තත්ත්වයෙන් ඉවත් කිරීම",
      message: `${selectedYear} වසර සඳහා #${member.member_id} — ${
        member.name || "---"
      } "${STATUS_LABEL_MAP[statusKey]}" ලැයිස්තුවෙන් ඉවත් කරන්නද?`,
      onConfirm: () => {
        setConfirmState((prev) => ({ ...prev, open: false }))
        handleRemove(statusKey, member)
      },
    })
  }

  const openCopyConfirm = (statusCfg = null) => {
    const isSingle = Boolean(statusCfg)
    setConfirmState({
      open: true,
      title: isSingle
        ? `${statusCfg.shortLabel} — පෙර වසරෙන් පිටපත් කිරීම`
        : "පෙර වසරෙන් සියලු විශේෂ තත්ත්ව පිටපත් කිරීම",
      message: isSingle
        ? `${selectedYear - 1} වසරේ "${
            statusCfg.title
          }" සාමාජිකයින් ${selectedYear} වසරට පිටපත් කරන්නද? (${selectedYear} තුළ දැනටමත් තත්ත්වයක් ඇති සාමාජිකයින් වෙනස් නොවේ.)`
        : `${selectedYear - 1} වසරේ සියලු විශේෂ තත්ත්ව සාමාජිකයින් ${selectedYear} වසරට පිටපත් කරන්නද? (${selectedYear} තුළ දැනටමත් තත්ත්වයක් ඇති සාමාජිකයින් වෙනස් නොවේ.)`,
      onConfirm: () => {
        setConfirmState((prev) => ({ ...prev, open: false }))
        handleCopyPrevious(isSingle ? [statusCfg.key] : null)
      },
    })
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box
        sx={{
          minHeight: "82vh",
          py: { xs: 2, sm: 3 },
          px: { xs: 1.5, sm: 3 },
          maxWidth: 1400,
          mx: "auto",
        }}
      >
        <Paper
          elevation={2}
          sx={{
            p: { xs: 2, sm: 3 },
            mb: 3,
            borderRadius: 2.5,
            background: "linear-gradient(135deg, #f5f9ff 0%, #ffffff 100%)",
            border: "1px solid #d6e4ff",
          }}
        >
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              justifyContent: "space-between",
              alignItems: { xs: "stretch", md: "center" },
              gap: 2,
            }}
          >
            <Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                <StarIcon sx={{ color: "#1976d2", fontSize: 28 }} />
                <Typography
                  variant="h5"
                  sx={{ fontWeight: 700, color: "#1565c0" }}
                >
                  විශේෂ සාමාජික තත්ත්ව කළමනාකරණය
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                තෝරාගත් වර්ෂය සඳහා පමණක් විශේෂ සාමාජික තත්ත්වයන් එක් කිරීම සහ
                ඉවත් කිරීම (ඊළඟ වසරේදී ස්වයංක්‍රීයව සාමාන්‍ය තත්ත්වයට පත්වේ).
              </Typography>
            </Box>

            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 1.5,
              }}
            >
              <FormControl size="small" sx={{ minWidth: 130, bgcolor: "#fff" }}>
                <InputLabel id="special-status-year-label">වර්ෂය</InputLabel>
                <Select
                  labelId="special-status-year-label"
                  label="වර්ෂය"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                >
                  {yearOptions.map((y) => (
                    <MenuItem key={y} value={y}>
                      {y}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {canEdit && selectedYear > 2024 && (
                <Button
                  variant="outlined"
                  startIcon={
                    copying ? (
                      <CircularProgress size={16} />
                    ) : (
                      <ContentCopyIcon />
                    )
                  }
                  disabled={copying || loading}
                  onClick={() => openCopyConfirm(null)}
                  sx={{ textTransform: "none", bgcolor: "#fff", fontWeight: 600 }}
                >
                  පෙර වසරෙන් ({selectedYear - 1}) සියල්ල පිටපත් කරන්න
                </Button>
              )}
            </Box>
          </Box>

          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              gap: 1,
              mt: 2,
              pt: 2,
              borderTop: "1px solid #e3eefc",
            }}
          >
            <Chip
              label={`මුළු විශේෂ: ${statusData.counts.totalSpecial}`}
              color="primary"
              sx={{ fontWeight: 700 }}
            />
            {STATUS_CONFIGS.map((cfg) => (
              <Chip
                key={cfg.key}
                label={`${cfg.shortLabel}: ${
                  statusData.counts[cfg.dataKey] || 0
                }`}
                variant="outlined"
                sx={{
                  borderColor: cfg.color,
                  color: cfg.color,
                  fontWeight: 600,
                  bgcolor: "#fff",
                }}
              />
            ))}
            <Chip
              label={`සක්‍රීය සාමාජිකයින්: ${statusData.counts.totalActive}`}
              variant="outlined"
              sx={{ bgcolor: "#fff" }}
            />
          </Box>

          {!canEdit && isAuthenticated && (
            <Alert severity="info" sx={{ mt: 2 }}>
              මෙම පිටුව දැකිය හැක්කේ නැරඹීම සඳහා පමණි. වෙනස්කම් සිදු කළ හැක්කේ
              ප්‍රධාන ලේකම්වරයාට පමණි.
            </Alert>
          )}
        </Paper>

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Grid2 container spacing={2.5}>
            {STATUS_CONFIGS.map((cfg) => {
              const IconComponent = cfg.icon
              const list = statusData[cfg.dataKey] || []
              const filterText = (searchFilters[cfg.key] || "")
                .trim()
                .toLowerCase()
              const filteredList = filterText
                ? list.filter(
                    (m) =>
                      String(m.member_id).includes(filterText) ||
                      (m.name || "").toLowerCase().includes(filterText) ||
                      (m.area || "").toLowerCase().includes(filterText)
                  )
                : list
              const previewItems = canEdit ? getPreviewItems(cfg.key) : []
              const assignableCount = previewItems.filter(
                (p) => p.kind === "valid" || p.kind === "move"
              ).length
              const isCardSubmitting = submittingStatus === cfg.key

              return (
                <Grid2 size={{ xs: 12, md: 6 }} key={cfg.key}>
                  <Card
                    elevation={3}
                    sx={{
                      height: "100%",
                      borderRadius: 2.5,
                      border: `1px solid ${cfg.borderColor}`,
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <Box
                      sx={{
                        px: 2.25,
                        py: 1.75,
                        bgcolor: cfg.bgTint,
                        borderBottom: `1px solid ${cfg.borderColor}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 1,
                        flexWrap: "wrap",
                      }}
                    >
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <Avatar sx={{ bgcolor: cfg.color, width: 38, height: 38 }}>
                          <IconComponent fontSize="small" />
                        </Avatar>
                        <Box>
                          <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 700, color: cfg.color, lineHeight: 1.25 }}
                          >
                            {cfg.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {selectedYear} වසර — සාමාජිකයින් {list.length}
                          </Typography>
                        </Box>
                      </Box>

                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Chip
                          size="small"
                          label={list.length}
                          sx={{
                            bgcolor: cfg.color,
                            color: "#fff",
                            fontWeight: 700,
                            minWidth: 34,
                          }}
                        />
                        {canEdit && selectedYear > 2024 && (
                          <Tooltip
                            title={`${selectedYear - 1} වසරෙන් "${cfg.shortLabel}" ලැයිස්තුව පිටපත් කරන්න`}
                          >
                            <span>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<ContentCopyIcon sx={{ fontSize: 14 }} />}
                                disabled={copying || isCardSubmitting}
                                onClick={() => openCopyConfirm(cfg)}
                                sx={{
                                  textTransform: "none",
                                  bgcolor: "#fff",
                                  borderColor: cfg.color,
                                  color: cfg.color,
                                  py: 0.3,
                                  px: 1,
                                  fontSize: "0.75rem",
                                }}
                              >
                                පෙර වසරෙන්
                              </Button>
                            </span>
                          </Tooltip>
                        )}
                      </Box>
                    </Box>

                    <CardContent sx={{ flex: 1, display: "flex", flexDirection: "column", gap: 1.5 }}>
                      {canEdit && (
                        <Box
                          sx={{
                            p: 1.5,
                            borderRadius: 1.5,
                            bgcolor: "#fafafa",
                            border: "1px dashed #d0d7de",
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: { xs: "column", sm: "row" },
                              gap: 1,
                              alignItems: { sm: "flex-start" },
                            }}
                          >
                            <TextField
                              fullWidth
                              size="small"
                              label="සාමාජික අංක (උදා: 12, 45, 78)"
                              value={idInputs[cfg.key]}
                              onChange={(e) =>
                                setIdInputs((prev) => ({
                                  ...prev,
                                  [cfg.key]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault()
                                  if (assignableCount > 0 && !isCardSubmitting) {
                                    handleAssign(cfg.key)
                                  }
                                }
                              }}
                              disabled={isCardSubmitting}
                              sx={{ bgcolor: "#fff" }}
                            />
                            {cfg.key === "paid-free" && (
                              <TextField
                                size="small"
                                type="number"
                                label="ගාස්තුව (රු.)"
                                inputProps={{ min: 0 }}
                                value={paidFreeAmountInput}
                                onChange={(e) =>
                                  setPaidFreeAmountInput(e.target.value)
                                }
                                disabled={isCardSubmitting}
                                sx={{ minWidth: { sm: 135 }, bgcolor: "#fff" }}
                              />
                            )}
                            <Button
                              variant="contained"
                              startIcon={
                                isCardSubmitting ? (
                                  <CircularProgress size={16} color="inherit" />
                                ) : (
                                  <AddIcon />
                                )
                              }
                              disabled={assignableCount === 0 || isCardSubmitting}
                              onClick={() => handleAssign(cfg.key)}
                              sx={{
                                textTransform: "none",
                                bgcolor: cfg.color,
                                "&:hover": { bgcolor: cfg.color, filter: "brightness(0.9)" },
                                whiteSpace: "nowrap",
                                minHeight: 40,
                                px: 2,
                              }}
                            >
                              එක් කරන්න
                            </Button>
                          </Box>

                          {previewItems.length > 0 && (
                            <Box
                              sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 0.75,
                                mt: 1.25,
                              }}
                            >
                              {previewItems.map((item) => {
                                const chipColor =
                                  item.kind === "valid"
                                    ? "success"
                                    : item.kind === "move"
                                    ? "warning"
                                    : item.kind === "invalid"
                                    ? "error"
                                    : "default"
                                return (
                                  <Chip
                                    key={`${cfg.key}-prev-${item.id}`}
                                    size="small"
                                    variant="outlined"
                                    color={chipColor}
                                    label={item.label}
                                    sx={{ bgcolor: "#fff" }}
                                  />
                                )
                              })}
                            </Box>
                          )}
                        </Box>
                      )}

                      {list.length > 5 && (
                        <TextField
                          size="small"
                          fullWidth
                          placeholder="අංකය, නම හෝ ප්‍රදේශය අනුව සොයන්න..."
                          value={searchFilters[cfg.key]}
                          onChange={(e) =>
                            setSearchFilters((prev) => ({
                              ...prev,
                              [cfg.key]: e.target.value,
                            }))
                          }
                          slotProps={{
                            input: {
                              startAdornment: (
                                <InputAdornment position="start">
                                  <SearchIcon fontSize="small" color="action" />
                                </InputAdornment>
                              ),
                            },
                          }}
                        />
                      )}

                      <Divider />

                      <List dense sx={{ maxHeight: 360, overflowY: "auto", py: 0 }}>
                        {filteredList.length === 0 ? (
                          <ListItem>
                            <ListItemText
                              primary={
                                filterText
                                  ? "ගැලපෙන සාමාජිකයින් හමු නොවීය"
                                  : `${selectedYear} වසර සඳහා කිසිදු සාමාජිකයෙකු එක් කර නැත`
                              }
                              sx={{
                                textAlign: "center",
                                color: "text.secondary",
                                fontStyle: "italic",
                                py: 2,
                              }}
                            />
                          </ListItem>
                        ) : (
                          filteredList.map((m) => (
                            <ListItem
                              key={`${cfg.key}-${m.member_id}`}
                              sx={{
                                borderRadius: 1,
                                mb: 0.25,
                                pr: canEdit ? 6 : 2,
                                "&:hover": { bgcolor: "#f5f7fa" },
                              }}
                              secondaryAction={
                                canEdit ? (
                                  <Tooltip title="මෙම වසරෙන් ඉවත් කරන්න">
                                    <IconButton
                                      edge="end"
                                      size="small"
                                      color="error"
                                      disabled={isCardSubmitting}
                                      onClick={() => openRemoveConfirm(cfg.key, m)}
                                      aria-label={`${m.member_id} ඉවත් කරන්න`}
                                    >
                                      <DeleteIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                ) : null
                              }
                            >
                              <Avatar
                                sx={{
                                  width: 34,
                                  height: 34,
                                  fontSize: "0.78rem",
                                  fontWeight: 700,
                                  bgcolor: cfg.color,
                                  mr: 1.5,
                                }}
                              >
                                {m.member_id}
                              </Avatar>
                              <ListItemText
                                primary={
                                  <Box
                                    sx={{
                                      display: "flex",
                                      alignItems: "center",
                                      flexWrap: "wrap",
                                      gap: 1,
                                    }}
                                  >
                                    <Typography
                                      variant="body2"
                                      sx={{ fontWeight: 600 }}
                                    >
                                      {m.member_id} — {m.name || "---"}
                                    </Typography>
                                    {cfg.key === "paid-free" && (
                                      <Chip
                                        size="small"
                                        variant="outlined"
                                        color="info"
                                        label={`රු. ${Number(
                                          m.paidFreeAmount ??
                                            statusData.paidFreeAnnualFee
                                        ).toLocaleString()}`}
                                        sx={{ height: 20, fontSize: "0.72rem" }}
                                      />
                                    )}
                                  </Box>
                                }
                                secondary={m.area || ""}
                                secondaryTypographyProps={{ fontSize: "0.78rem" }}
                              />
                            </ListItem>
                          ))
                        )}
                      </List>
                    </CardContent>
                  </Card>
                </Grid2>
              )
            })}
          </Grid2>
        )}
      </Box>

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onClose={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={confirmState.onConfirm || (() => {})}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
          severity={snackbar.severity}
          variant="filled"
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Layout>
  )
}
