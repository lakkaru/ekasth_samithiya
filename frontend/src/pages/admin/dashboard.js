import React, { useState, useEffect, useCallback, useMemo } from "react"
import { navigate } from "gatsby"
import loadable from "@loadable/component"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid2,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  AdminPanelSettings as AdminIcon,
  ArrowForward as ArrowForwardIcon,
  Block as BlockIcon,
  CalendarMonth as CalendarIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Gavel as GavelIcon,
  Groups as GroupsIcon,
  LocationOn as LocationIcon,
  LockReset as LockResetIcon,
  People as PeopleIcon,
  Refresh as RefreshIcon,
  Settings as SettingsIcon,
  SupervisorAccount as SupervisorIcon,
  Visibility as ViewIcon,
  VisibilityOff as VisibilityOffIcon,
  WhatsApp as WhatsAppIcon,
} from "@mui/icons-material"

import Layout from "../../components/layout"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import api from "../../utils/api"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const MAIN_ADMIN_ROLES = [
  { key: "chairman", label: "සභාපති", en: "Chairman", color: "#1976d2" },
  {
    key: "viceChairman",
    label: "උප සභාපති",
    en: "Vice Chairman",
    color: "#7b1fa2",
  },
  { key: "secretary", label: "ලේකම්", en: "Secretary", color: "#2e7d32" },
  {
    key: "viceSecretary",
    label: "උප ලේකම්",
    en: "Vice Secretary",
    color: "#5d4037",
  },
  {
    key: "treasurer",
    label: "භාණ්ඩාගාරික",
    en: "Treasurer",
    color: "#ed6c02",
  },
  {
    key: "loanTreasurer",
    label: "ණය භාණ්ඩාගාරික",
    en: "Loan Treasurer",
    color: "#c2185b",
  },
]

const SUB_OFFICER_ROLES = [
  { key: "auditor", label: "විගණක", en: "Auditor", color: "#00796b" },
  {
    key: "speakerHandler",
    label: "ශබ්ද විකාශන භාරකරු",
    en: "Speaker Handler",
    color: "#455a64",
  },
  {
    key: "cemeteryInspector",
    label: "සුසන භුමි කටයුතු පරීක්ෂක",
    en: "Cemetery Inspector",
    color: "#8e24aa",
  },
  {
    key: "storeKeeper",
    label: "ගබඩා භාරකරු",
    en: "Store Keeper",
    color: "#00838f",
  },
]

const AdminDashboard = () => {
  const currentYear = new Date().getFullYear()

  const [loading, setLoading] = useState(true)
  const [mainOfficers, setMainOfficers] = useState([])
  const [areaOfficers, setAreaOfficers] = useState([])
  const [adjudicationPanel, setAdjudicationPanel] = useState([])
  const [availableYears, setAvailableYears] = useState([currentYear])
  const [settings, setSettings] = useState([])
  const [officers, setOfficers] = useState([])
  const [loadErrors, setLoadErrors] = useState([])

  // Super Admin Account Edit Dialog
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editName, setEditName] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [savingAccount, setSavingAccount] = useState(false)

  // Legacy Account Action Confirm Dialog
  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null, // 'deactivate' | 'delete'
    officer: null,
  })
  const [actionLoading, setActionLoading] = useState(false)

  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  })

  const showNotice = useCallback((message, severity = "success") => {
    setSnackbar({ open: true, message, severity })
  }, [])

  const fetchDashboardData = useCallback(async () => {
    setLoading(true)
    const errors = []

    const [committeeRes, settingsRes, officersRes] = await Promise.allSettled([
      api.get(`/admin-management/admin-structure?year=${currentYear}`),
      api.get("/system-settings"),
      api.get("/officer/all"),
    ])

    if (committeeRes.status === "fulfilled") {
      const data = committeeRes.value.data || {}
      setMainOfficers(Array.isArray(data.mainOfficers) ? data.mainOfficers : [])
      setAreaOfficers(Array.isArray(data.areaOfficers) ? data.areaOfficers : [])
      setAdjudicationPanel(
        Array.isArray(data.adjudicationPanel) ? data.adjudicationPanel : []
      )
      const years =
        Array.isArray(data.availableYears) && data.availableYears.length > 0
          ? data.availableYears
          : [currentYear]
      setAvailableYears(years)
    } else {
      console.error("Failed to fetch committee structure:", committeeRes.reason)
      errors.push("නිලධාරී මණ්ඩල දත්ත")
    }

    if (settingsRes.status === "fulfilled") {
      const list = settingsRes.value.data?.settings
      setSettings(Array.isArray(list) ? list : [])
    } else {
      console.error("Failed to fetch system settings:", settingsRes.reason)
      errors.push("පද්ධති සැකසුම්")
    }

    if (officersRes.status === "fulfilled") {
      const list = officersRes.value.data?.officers
      setOfficers(Array.isArray(list) ? list : [])
    } else {
      console.error("Failed to fetch officer accounts:", officersRes.reason)
      errors.push("පරිපාලක ගිණුම්")
    }

    setLoadErrors(errors)
    setLoading(false)
  }, [currentYear])

  useEffect(() => {
    fetchDashboardData()
  }, [fetchDashboardData])

  const superAdminAccount = useMemo(
    () => officers.find((o) => o.role === "super-admin") || null,
    [officers]
  )

  const legacyOfficers = useMemo(
    () => officers.filter((o) => o.role !== "super-admin"),
    [officers]
  )

  const officerByRoleMap = useMemo(() => {
    const map = new Map()
    mainOfficers.forEach((o) => {
      if (o?.role) map.set(o.role, o)
    })
    return map
  }, [mainOfficers])

  const assignedMainCount = useMemo(
    () => MAIN_ADMIN_ROLES.filter((r) => officerByRoleMap.has(r.key)).length,
    [officerByRoleMap]
  )

  const assignedSubCount = useMemo(
    () => SUB_OFFICER_ROLES.filter((r) => officerByRoleMap.has(r.key)).length,
    [officerByRoleMap]
  )

  const isWhatsAppConfigured = useMemo(() => {
    const findVal = (name) => {
      const found = settings.find((s) => s.settingName === name)
      return String(found?.settingValue ?? "").trim()
    }
    return Boolean(
      findVal("WHATSAPP_CLOUD_PHONE_NUMBER_ID") &&
        findVal("WHATSAPP_CLOUD_ACCESS_TOKEN")
    )
  }, [settings])

  const handleOpenEditAccount = () => {
    if (!superAdminAccount) return
    setEditName(superAdminAccount.name || "")
    setNewPassword("")
    setConfirmPassword("")
    setShowPassword(false)
    setEditDialogOpen(true)
  }

  const handleCloseEditAccount = () => {
    if (savingAccount) return
    setEditDialogOpen(false)
    setNewPassword("")
    setConfirmPassword("")
  }

  const trimmedEditName = editName.trim()
  const passwordMismatch =
    Boolean(newPassword) && newPassword !== confirmPassword
  const isAccountDirty =
    Boolean(superAdminAccount) &&
    (trimmedEditName !== (superAdminAccount.name || "").trim() ||
      Boolean(newPassword))
  const canSaveAccount =
    Boolean(superAdminAccount) &&
    Boolean(trimmedEditName) &&
    isAccountDirty &&
    !passwordMismatch &&
    !savingAccount

  const handleSaveAccount = async () => {
    if (!canSaveAccount) return
    setSavingAccount(true)
    try {
      const payload = {
        name: trimmedEditName,
        role: superAdminAccount.role,
        isActive: superAdminAccount.isActive,
        effectiveYear: null,
      }
      if (newPassword) {
        payload.password = newPassword
      }
      await api.put(`/officer/update/${superAdminAccount._id}`, payload)
      showNotice("ප්‍රධාන පරිපාලක ගිණුම සාර්ථකව යාවත්කාලීන කරන ලදී", "success")
      setEditDialogOpen(false)
      setNewPassword("")
      setConfirmPassword("")
      fetchDashboardData()
    } catch (error) {
      console.error("Error updating super admin account:", error)
      showNotice(
        error.response?.data?.message || "ගිණුම යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය",
        "error"
      )
    } finally {
      setSavingAccount(false)
    }
  }

  const handleConfirmLegacyAction = async () => {
    const { type, officer } = confirmState
    if (!officer?._id || !type) return
    setActionLoading(true)
    try {
      if (type === "deactivate") {
        await api.put(`/officer/deactivate/${officer._id}`)
        showNotice("පැරණි ගිණුම අක්‍රීය කරන ලදී", "success")
      } else if (type === "delete") {
        await api.delete(`/officer/delete/${officer._id}`)
        showNotice("පැරණි ගිණුම ස්ථිරවම ඉවත් කරන ලදී", "success")
      }
      setConfirmState({ open: false, type: null, officer: null })
      fetchDashboardData()
    } catch (error) {
      console.error("Error managing legacy account:", error)
      showNotice(
        error.response?.data?.message || "ක්‍රියාව සිදු කිරීමේදී දෝෂයක් ඇති විය",
        "error"
      )
    } finally {
      setActionLoading(false)
    }
  }

  const kpiCards = [
    {
      label: `ප්‍රධාන නිලධාරීන් (${currentYear})`,
      value: `${assignedMainCount} / ${MAIN_ADMIN_ROLES.length}`,
      icon: <GroupsIcon fontSize="small" />,
      avatarBg: "#4338ca",
      valueColor: "#312e81",
      borderColor: "#c7d2fe",
      bg: "#eef2ff",
    },
    {
      label: `සහායක / අනු නිලධාරීන් (${currentYear})`,
      value: `${assignedSubCount} / ${SUB_OFFICER_ROLES.length}`,
      icon: <PeopleIcon fontSize="small" />,
      avatarBg: "#0d9488",
      valueColor: "#115e59",
      borderColor: "#99f6e4",
      bg: "#f0fdfa",
    },
    {
      label: `වසම් නිලධාරීන් (${currentYear})`,
      value: `${areaOfficers.length}`,
      icon: <LocationIcon fontSize="small" />,
      avatarBg: "#ea580c",
      valueColor: "#9a3412",
      borderColor: "#fed7aa",
      bg: "#fff7ed",
    },
    {
      label: "පද්ධති සැකසුම්",
      value: `${settings.length}`,
      icon: <SettingsIcon fontSize="small" />,
      avatarBg: "#2563eb",
      valueColor: "#1e3a8a",
      borderColor: "#bfdbfe",
      bg: "#eff6ff",
    },
  ]

  const renderRoleTableCard = ({ title, subtitle, roleList, assignedCount, icon }) => (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 3,
        border: "1px solid #e2e8f0",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          px: 2.5,
          py: 1.75,
          bgcolor: "#f8fafc",
          borderBottom: "1px solid #e2e8f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              flexWrap: "wrap",
            }}
          >
            {icon}
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {title}
            </Typography>
            <Chip
              size="small"
              color={assignedCount === roleList.length ? "success" : "primary"}
              variant="outlined"
              label={`${assignedCount} / ${roleList.length} පත් කර ඇත`}
              sx={{ fontWeight: 700, bgcolor: "#fff" }}
            />
          </Box>
          {subtitle && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mt: 0.35 }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
        <Button
          size="small"
          variant="outlined"
          startIcon={<EditIcon />}
          onClick={() => navigate("/admin/role-management")}
          sx={{
            borderRadius: 2,
            textTransform: "none",
            fontWeight: 600,
          }}
        >
          සංස්කරණය කරන්න
        </Button>
      </Box>

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: "#f1f5f9" }}>
              <TableCell sx={{ fontWeight: 700, py: 1.25 }}>තනතුර</TableCell>
              <TableCell sx={{ fontWeight: 700, py: 1.25 }}>
                පත් කළ සාමාජිකයා
              </TableCell>
              <TableCell
                sx={{
                  fontWeight: 700,
                  py: 1.25,
                  display: { xs: "none", sm: "table-cell" },
                }}
              >
                වසම
              </TableCell>
              <TableCell
                align="center"
                sx={{
                  fontWeight: 700,
                  py: 1.25,
                  whiteSpace: "nowrap",
                }}
              >
                අඛණ්ඩ වසර
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {roleList.map((roleDef) => {
              const assigned = officerByRoleMap.get(roleDef.key)
              const streakYears = assigned?.consecutiveYears || 1
              return (
                <TableRow key={roleDef.key} hover>
                  <TableCell sx={{ py: 1.1 }}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        flexWrap: "wrap",
                      }}
                    >
                      <Box
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          bgcolor: roleDef.color,
                          flexShrink: 0,
                        }}
                      />
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 700, color: "#1e293b" }}
                      >
                        {roleDef.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: { xs: "none", md: "inline" } }}
                      >
                        ({roleDef.en})
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell sx={{ py: 1.1 }}>
                    {assigned ? (
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          flexWrap: "wrap",
                        }}
                      >
                        <Chip
                          label={`#${assigned.member_id}`}
                          size="small"
                          variant="outlined"
                          sx={{
                            height: 22,
                            fontSize: "0.72rem",
                            fontWeight: 700,
                          }}
                        />
                        <Typography variant="body2" fontWeight={600}>
                          {assigned.name}
                        </Typography>
                      </Box>
                    ) : (
                      <Chip
                        label="පත් කර නැත"
                        size="small"
                        color="warning"
                        variant="outlined"
                        sx={{ fontSize: "0.72rem", fontWeight: 600 }}
                      />
                    )}
                  </TableCell>
                  <TableCell
                    sx={{
                      py: 1.1,
                      display: { xs: "none", sm: "table-cell" },
                      color: "text.secondary",
                    }}
                  >
                    {assigned?.area || "-"}
                  </TableCell>
                  <TableCell
                    align="center"
                    sx={{ py: 1.1, whiteSpace: "nowrap" }}
                  >
                    {assigned ? (
                      <Tooltip
                        title={
                          streakYears > 1
                            ? `${assigned.consecutiveSinceYear} – ${currentYear} අඛණ්ඩව`
                            : `${currentYear} (පළමු වසර)`
                        }
                      >
                        <Chip
                          label={`වසර ${streakYears}`}
                          size="small"
                          color={
                            streakYears >= 3
                              ? "warning"
                              : streakYears >= 2
                              ? "info"
                              : "default"
                          }
                          variant="outlined"
                          sx={{
                            fontWeight: 700,
                            fontSize: "0.75rem",
                          }}
                        />
                      </Tooltip>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  )

  const quickNavCards = [
    {
      title: "නිලධාරීන් කළමනාකරණය",
      subtitle: "Officer Management",
      description:
        "වාර්ෂික ප්‍රධාන නිලධාරීන් සහ වසම් නිලධාරීන් පත් කිරීම, වෙනස් කිරීම හා පසුගිය වසරින් පිටපත් කිරීම.",
      icon: <PeopleIcon sx={{ fontSize: 26, color: "#4338ca" }} />,
      iconBg: "#eef2ff",
      accent: "#c7d2fe",
      path: "/admin/role-management",
    },
    {
      title: "පද්ධති සැකසුම්",
      subtitle: "System Settings",
      description:
        "සාමාජික ගාස්තු, දඩ මුදල්, මරණ ප්‍රතිලාභ, ණය නීති සහ නිදහස් තත්ත්ව සැකසුම් කළමනාකරණය.",
      icon: <SettingsIcon sx={{ fontSize: 26, color: "#7e22ce" }} />,
      iconBg: "#f3e8ff",
      accent: "#e9d5ff",
      path: "/admin/system-settings",
    },
    {
      title: "WhatsApp Bot",
      subtitle: "Cloud API Integration",
      description:
        "WhatsApp Cloud API අක්තපත්‍ර සහ පණිවිඩ යැවීමේ සැකසුම් වින්‍යාස කිරීම.",
      icon: <WhatsAppIcon sx={{ fontSize: 26, color: "#15803d" }} />,
      iconBg: "#dcfce7",
      accent: "#bbf7d0",
      path: "/admin/whatsapp-bot",
      statusChip: isWhatsAppConfigured
        ? { label: "සැකසී ඇත", color: "success" }
        : { label: "සැකසී නැත", color: "warning" },
    },
  ]

  return (
    <AuthComponent allowedRoles={["super-admin"]}>
      <Layout>
        <Box sx={{ maxWidth: 1280, mx: "auto", px: { xs: 1.5, sm: 3 }, py: 3 }}>
          {/* Hero Header Banner */}
          <Paper
            elevation={0}
            sx={{
              p: { xs: 2.5, sm: 3 },
              mb: 3,
              borderRadius: 3,
              background: "linear-gradient(135deg, #4338ca 0%, #6d28d9 100%)",
              color: "#fff",
            }}
          >
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 2,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Avatar
                  sx={{
                    bgcolor: "rgba(255,255,255,0.2)",
                    width: 52,
                    height: 52,
                    flexShrink: 0,
                  }}
                >
                  <SupervisorIcon sx={{ fontSize: 30, color: "#fff" }} />
                </Avatar>
                <Box>
                  <Typography
                    variant="h5"
                    sx={{
                      fontWeight: 700,
                      fontSize: { xs: "1.2rem", sm: "1.55rem" },
                    }}
                  >
                    ප්‍රධාන පරිපාලක පුවරුව
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      opacity: 0.9,
                      mt: 0.3,
                      fontSize: { xs: "0.8rem", sm: "0.9rem" },
                    }}
                  >
                    Super Admin Dashboard • වර්ෂය {currentYear}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<PeopleIcon />}
                  onClick={() => navigate("/admin/role-management")}
                  sx={{
                    bgcolor: "rgba(255,255,255,0.2)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.45)",
                    fontWeight: 700,
                    borderRadius: 2,
                    textTransform: "none",
                    "&:hover": { bgcolor: "rgba(255,255,255,0.3)" },
                  }}
                >
                  නිලධාරීන් කළමනාකරණය
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<SettingsIcon />}
                  onClick={() => navigate("/admin/system-settings")}
                  sx={{
                    bgcolor: "rgba(255,255,255,0.2)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.45)",
                    fontWeight: 700,
                    borderRadius: 2,
                    textTransform: "none",
                    "&:hover": { bgcolor: "rgba(255,255,255,0.3)" },
                  }}
                >
                  පද්ධති සැකසුම්
                </Button>
                <Tooltip title="යළි පූරණය කරන්න">
                  <IconButton
                    size="small"
                    onClick={fetchDashboardData}
                    disabled={loading}
                    sx={{
                      color: "#fff",
                      border: "1px solid rgba(255,255,255,0.4)",
                      borderRadius: 2,
                    }}
                  >
                    <RefreshIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>
          </Paper>

          {loading && <LinearProgress sx={{ mb: 2.5, borderRadius: 1 }} />}

          {loadErrors.length > 0 && !loading && (
            <Alert severity="warning" sx={{ mb: 2.5, borderRadius: 2 }}>
              පහත දත්ත ලබා ගැනීමේදී ගැටලුවක් ඇති විය: {loadErrors.join(", ")}.
              කරුණාකර යළි උත්සාහ කරන්න.
            </Alert>
          )}

          {/* 4 Uniform KPI Summary Cards */}
          <Grid2 container spacing={2} sx={{ mb: 3 }}>
            {kpiCards.map((card) => (
              <Grid2 key={card.label} size={{ xs: 12, sm: 6, md: 3 }}>
                <Card
                  elevation={0}
                  sx={{
                    borderRadius: 3,
                    border: `1px solid ${card.borderColor}`,
                    bgcolor: card.bg,
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <CardContent
                    sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                      <Avatar
                        sx={{
                          bgcolor: card.avatarBg,
                          width: 42,
                          height: 42,
                          flexShrink: 0,
                        }}
                      >
                        {card.icon}
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography
                          sx={{
                            fontWeight: 800,
                            color: card.valueColor,
                            fontSize: "1.25rem",
                            lineHeight: 1.2,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {loading ? "—" : card.value}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ fontSize: "0.8rem", lineHeight: 1.25, mt: 0.25 }}
                        >
                          {card.label}
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Grid2>
            ))}
          </Grid2>

          {/* Quick Admin Navigation Cards */}
          <Grid2 container spacing={2} sx={{ mb: 3 }}>
            {quickNavCards.map((item) => (
              <Grid2 key={item.path} size={{ xs: 12, md: 4 }}>
                <Card
                  elevation={0}
                  sx={{
                    borderRadius: 3,
                    border: `1px solid ${item.accent}`,
                    height: "100%",
                    transition: "transform 0.15s ease, box-shadow 0.15s ease",
                    "&:hover": {
                      transform: "translateY(-2px)",
                      boxShadow: "0 6px 20px rgba(15, 23, 42, 0.08)",
                    },
                  }}
                >
                  <CardActionArea
                    onClick={() => navigate(item.path)}
                    sx={{ height: "100%", p: 2.25 }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        flexDirection: "column",
                        height: "100%",
                        gap: 1.25,
                      }}
                    >
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 1,
                        }}
                      >
                        <Avatar
                          sx={{
                            bgcolor: item.iconBg,
                            width: 44,
                            height: 44,
                            flexShrink: 0,
                          }}
                        >
                          {item.icon}
                        </Avatar>
                        {item.statusChip && !loading && (
                          <Chip
                            label={item.statusChip.label}
                            color={item.statusChip.color}
                            size="small"
                            variant="outlined"
                            sx={{ fontWeight: 700 }}
                          />
                        )}
                      </Box>
                      <Box sx={{ flexGrow: 1 }}>
                        <Typography
                          variant="subtitle1"
                          sx={{ fontWeight: 700, color: "#0f172a" }}
                        >
                          {item.title}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block", mb: 0.75, fontWeight: 600 }}
                        >
                          {item.subtitle}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {item.description}
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 0.5,
                          color: "primary.main",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                        }}
                      >
                        විවෘත කරන්න
                        <ArrowForwardIcon sx={{ fontSize: 16 }} />
                      </Box>
                    </Box>
                  </CardActionArea>
                </Card>
              </Grid2>
            ))}
          </Grid2>

          {/* Main Content Grid */}
          <Grid2 container spacing={3}>
            {/* Left: Main Admin Roles + Supporting / Sub Roles Tables */}
            <Grid2 size={{ xs: 12, lg: 8 }}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {renderRoleTableCard({
                  title: `${currentYear} ප්‍රධාන නිලධාරී මණ්ඩලය`,
                  roleList: MAIN_ADMIN_ROLES,
                  assignedCount: assignedMainCount,
                  icon: <GroupsIcon color="primary" fontSize="small" />,
                })}
                {renderRoleTableCard({
                  title: `${currentYear} සහායක / අනු නිලධාරීන්`,
                  subtitle: "සාමාජිකයෙකුට සහායක / අනු තනතුරු කිහිපයක් දැරිය හැක",
                  roleList: SUB_OFFICER_ROLES,
                  assignedCount: assignedSubCount,
                  icon: <PeopleIcon color="secondary" fontSize="small" />,
                })}
                {/* Adjudication Panel Table (5 members, no consecutive-year limit) */}
                <Paper
                  elevation={0}
                  sx={{
                    borderRadius: 3,
                    border: "1px solid #e2e8f0",
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{
                      px: 2.5,
                      py: 1.75,
                      bgcolor: "#f8fafc",
                      borderBottom: "1px solid #e2e8f0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 1.5,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          flexWrap: "wrap",
                        }}
                      >
                        <GavelIcon sx={{ color: "#6d28d9" }} fontSize="small" />
                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                          {currentYear} විනිශ්චය මණ්ඩලය
                        </Typography>
                        <Chip
                          size="small"
                          color={adjudicationPanel.length === 5 ? "success" : "primary"}
                          variant="outlined"
                          label={`${adjudicationPanel.length} / 5 පත් කර ඇත`}
                          sx={{ fontWeight: 700, bgcolor: "#fff" }}
                        />
                      </Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mt: 0.35 }}
                      >
                        ප්‍රධාන නිලධාරී / කාරක සභික නොවන සාමාජිකයන් 5 • අඛණ්ඩ වසර සීමාවක් නොමැත
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<EditIcon />}
                      onClick={() => navigate("/admin/role-management")}
                      sx={{
                        borderRadius: 2,
                        textTransform: "none",
                        fontWeight: 600,
                      }}
                    >
                      සංස්කරණය කරන්න
                    </Button>
                  </Box>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                          <TableCell sx={{ fontWeight: 700, py: 1.25, width: 48 }}>#</TableCell>
                          <TableCell sx={{ fontWeight: 700, py: 1.25 }}>සාමාජිකයා</TableCell>
                          <TableCell
                            sx={{
                              fontWeight: 700,
                              py: 1.25,
                              display: { xs: "none", sm: "table-cell" },
                            }}
                          >
                            වසම
                          </TableCell>
                          <TableCell
                            align="center"
                            sx={{ fontWeight: 700, py: 1.25, whiteSpace: "nowrap" }}
                          >
                            අඛණ්ඩ වසර
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {adjudicationPanel.length > 0 ? (
                          adjudicationPanel.map((member, idx) => {
                            const streakYears = member.consecutiveYears || 1
                            return (
                              <TableRow key={member.memberId} hover>
                                <TableCell sx={{ py: 1.1, color: "text.secondary", fontWeight: 700 }}>
                                  {idx + 1}
                                </TableCell>
                                <TableCell sx={{ py: 1.1 }}>
                                  <Box
                                    sx={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 1,
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <Chip
                                      label={`#${member.memberId}`}
                                      size="small"
                                      variant="outlined"
                                      sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700 }}
                                    />
                                    <Typography variant="body2" fontWeight={600}>
                                      {member.name}
                                    </Typography>
                                  </Box>
                                </TableCell>
                                <TableCell
                                  sx={{
                                    py: 1.1,
                                    display: { xs: "none", sm: "table-cell" },
                                    color: "text.secondary",
                                  }}
                                >
                                  {member.area || "-"}
                                </TableCell>
                                <TableCell align="center" sx={{ py: 1.1, whiteSpace: "nowrap" }}>
                                  <Tooltip
                                    title={
                                      streakYears > 1
                                        ? `${member.consecutiveSinceYear} – ${currentYear} (අඛණ්ඩ වසර සීමාවක් නොමැත)`
                                        : `${currentYear} (පළමු වසර • සීමාවක් නොමැත)`
                                    }
                                  >
                                    <Chip
                                      label={`වසර ${streakYears}`}
                                      size="small"
                                      color={streakYears >= 2 ? "info" : "default"}
                                      variant="outlined"
                                      sx={{ fontWeight: 700, fontSize: "0.75rem" }}
                                    />
                                  </Tooltip>
                                </TableCell>
                              </TableRow>
                            )
                          })
                        ) : (
                          <TableRow>
                            <TableCell colSpan={4} sx={{ py: 2.5, textAlign: "center" }}>
                              <Typography variant="body2" color="text.secondary">
                                විනිශ්චය මණ්ඩලය සඳහා තවමත් සාමාජිකයන් පත් කර නැත
                              </Typography>
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
              </Box>
            </Grid2>

            {/* Right: Super Admin Account + Conditional Legacy Accounts */}
            <Grid2 size={{ xs: 12, lg: 4 }}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <Card
                  elevation={0}
                  sx={{
                    borderRadius: 3,
                    border: "1px solid #c7d2fe",
                  }}
                >
                  <CardContent sx={{ p: 2.5 }}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1.25,
                        mb: 2,
                      }}
                    >
                      <Avatar sx={{ bgcolor: "#4338ca", width: 44, height: 44 }}>
                        <AdminIcon />
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography
                          variant="subtitle1"
                          sx={{ fontWeight: 700, lineHeight: 1.2 }}
                        >
                          ප්‍රධාන පරිපාලක ගිණුම
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Super Admin Account
                        </Typography>
                      </Box>
                    </Box>

                    {loading ? (
                      <Box sx={{ py: 2, textAlign: "center" }}>
                        <CircularProgress size={24} />
                      </Box>
                    ) : superAdminAccount ? (
                      <>
                        <Divider sx={{ mb: 2 }} />
                        <Typography
                          variant="h6"
                          sx={{ fontWeight: 700, color: "#0f172a" }}
                        >
                          {superAdminAccount.name}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mb: 1.5 }}
                        >
                          ID: {superAdminAccount.member_id}
                        </Typography>
                        <Box
                          sx={{
                            display: "flex",
                            gap: 1,
                            flexWrap: "wrap",
                            mb: 2.5,
                          }}
                        >
                          <Chip
                            label="ස්ථිර"
                            size="small"
                            color="info"
                            variant="outlined"
                            sx={{ fontWeight: 600 }}
                          />
                          <Chip
                            label={
                              superAdminAccount.isActive ? "සක්‍රීය" : "අක්‍රීය"
                            }
                            size="small"
                            color={
                              superAdminAccount.isActive ? "success" : "error"
                            }
                            sx={{ fontWeight: 600 }}
                          />
                        </Box>
                        <Button
                          fullWidth
                          variant="contained"
                          startIcon={<LockResetIcon />}
                          onClick={handleOpenEditAccount}
                          sx={{
                            borderRadius: 2,
                            fontWeight: 700,
                            textTransform: "none",
                          }}
                        >
                          නම / මුරපදය වෙනස් කරන්න
                        </Button>
                      </>
                    ) : (
                      <Alert severity="info" sx={{ borderRadius: 2 }}>
                        ප්‍රධාන පරිපාලක ගිණුම් තොරතුරු ලබා ගත නොහැක.
                      </Alert>
                    )}
                  </CardContent>
                </Card>

                {/* Conditional Legacy Accounts Card (hidden when empty) */}
                {legacyOfficers.length > 0 && (
                  <Card
                    elevation={0}
                    sx={{
                      borderRadius: 3,
                      border: "1px solid #fde68a",
                      bgcolor: "#fffbeb",
                    }}
                  >
                    <CardContent sx={{ p: 2.5 }}>
                      <Typography
                        variant="subtitle2"
                        sx={{ fontWeight: 700, color: "#92400e", mb: 0.5 }}
                      >
                        පැරණි නිලධාරී ගිණුම් ({legacyOfficers.length})
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mb: 1.5 }}
                      >
                        මෙම ගිණුම් පැරණි පද්ධතියෙන් ඉතිරි වූ ඒවා වේ. අවශ්‍ය නැතිනම්
                        අක්‍රීය හෝ ඉවත් කළ හැක.
                      </Typography>

                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 1.25,
                        }}
                      >
                        {legacyOfficers.map((officer) => (
                          <Paper
                            key={officer._id}
                            elevation={0}
                            sx={{
                              p: 1.5,
                              borderRadius: 2,
                              border: "1px solid #fde68a",
                              bgcolor: "#fff",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 1,
                              flexWrap: "wrap",
                            }}
                          >
                            <Box sx={{ minWidth: 0 }}>
                              <Typography
                                variant="body2"
                                sx={{ fontWeight: 700 }}
                              >
                                {officer.name} (#{officer.member_id})
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                {officer.role} •{" "}
                                {officer.isActive ? "සක්‍රීය" : "අක්‍රීය"}
                              </Typography>
                            </Box>
                            <Box sx={{ display: "flex", gap: 0.5 }}>
                              {officer.isActive && (
                                <Tooltip title="අක්‍රීය කරන්න">
                                  <IconButton
                                    size="small"
                                    color="warning"
                                    onClick={() =>
                                      setConfirmState({
                                        open: true,
                                        type: "deactivate",
                                        officer,
                                      })
                                    }
                                  >
                                    <BlockIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="ඉවත් කරන්න">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() =>
                                    setConfirmState({
                                      open: true,
                                      type: "delete",
                                      officer,
                                    })
                                  }
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Box>
                          </Paper>
                        ))}
                      </Box>
                    </CardContent>
                  </Card>
                )}
              </Box>
            </Grid2>
          </Grid2>

          {/* Edit Super Admin Account Dialog */}
          <Dialog
            open={editDialogOpen}
            onClose={handleCloseEditAccount}
            maxWidth="xs"
            fullWidth
          >
            <DialogTitle sx={{ fontWeight: 700 }}>
              ප්‍රධාන පරිපාලක ගිණුම සංස්කරණය
            </DialogTitle>
            <DialogContent dividers>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 0.5 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="නම (Name)"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  error={!trimmedEditName}
                  helperText={!trimmedEditName ? "නම ඇතුළත් කිරීම අනිවාර්යයි" : ""}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="නව මුරපදය (New Password)"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  helperText="මුරපදය වෙනස් නොකරන්නේ නම් හිස්ව තබන්න"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            onClick={() => setShowPassword((prev) => !prev)}
                            edge="end"
                          >
                            {showPassword ? (
                              <VisibilityOffIcon fontSize="small" />
                            ) : (
                              <ViewIcon fontSize="small" />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                {newPassword && (
                  <TextField
                    fullWidth
                    size="small"
                    label="නව මුරපදය තහවුරු කරන්න (Confirm Password)"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    error={passwordMismatch}
                    helperText={
                      passwordMismatch ? "මුරපද දෙක නොගැළපේ" : ""
                    }
                  />
                )}
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={handleCloseEditAccount} disabled={savingAccount}>
                අවලංගු කරන්න
              </Button>
              <Button
                variant="contained"
                onClick={handleSaveAccount}
                disabled={!canSaveAccount}
                startIcon={
                  savingAccount ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : null
                }
              >
                {savingAccount ? "සුරකිමින්..." : "යාවත්කාලීන කරන්න"}
              </Button>
            </DialogActions>
          </Dialog>

          {/* Legacy Officer Deactivate / Delete Confirm Dialog */}
          <ConfirmDialog
            open={confirmState.open}
            title={
              confirmState.type === "delete"
                ? "පැරණි ගිණුම ඉවත් කිරීම"
                : "පැරණි ගිණුම අක්‍රීය කිරීම"
            }
            message={
              confirmState.officer
                ? confirmState.type === "delete"
                  ? `"${confirmState.officer.name}" (#${confirmState.officer.member_id}) පැරණි ගිණුම ස්ථිරවම ඉවත් කරන්නද?`
                  : `"${confirmState.officer.name}" (#${confirmState.officer.member_id}) පැරණි ගිණුම අක්‍රීය කරන්නද?`
                : ""
            }
            details={
              confirmState.type === "delete"
                ? "මෙම ක්‍රියාව ආපසු හැරවිය නොහැක."
                : undefined
            }
            confirmLabel={
              confirmState.type === "delete" ? "ඉවත් කරන්න" : "අක්‍රීය කරන්න"
            }
            cancelLabel="අවලංගු කරන්න"
            confirmColor={confirmState.type === "delete" ? "error" : "warning"}
            loading={actionLoading}
            onClose={() =>
              setConfirmState({ open: false, type: null, officer: null })
            }
            onConfirm={handleConfirmLegacyAction}
          />

          {/* Notification Snackbar */}
          <Snackbar
            open={snackbar.open}
            autoHideDuration={5000}
            onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
            anchorOrigin={{ vertical: "top", horizontal: "center" }}
          >
            <Alert
              onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
              severity={snackbar.severity}
              sx={{ borderRadius: 2 }}
            >
              {snackbar.message}
            </Alert>
          </Snackbar>
        </Box>
      </Layout>
    </AuthComponent>
  )
}

export default AdminDashboard
