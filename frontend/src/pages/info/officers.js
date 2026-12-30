import React, { useState, useEffect, useCallback, useMemo } from "react"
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
  Grid2,
  IconButton,
  MenuItem,
  Paper,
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
  Gavel as GavelIcon,
  Groups as GroupsIcon,
  LocationOn as LocationIcon,
  Phone as PhoneIcon,
  Print as PrintIcon,
  Refresh as RefreshIcon,
  Shield as ShieldIcon,
  SupervisorAccount as SupervisorIcon,
  WhatsApp as WhatsAppIcon,
} from "@mui/icons-material"
import loadable from "@loadable/component"
import Layout from "../../components/layout"
import api from "../../utils/api"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const PRIMARY_ROLES = [
  { value: "chairman", label: "සභාපති", en: "Chairman", color: "#1976d2" },
  { value: "viceChairman", label: "උප සභාපති", en: "Vice Chairman", color: "#7b1fa2" },
  { value: "secretary", label: "ලේකම්", en: "Secretary", color: "#388e3c" },
  { value: "viceSecretary", label: "උප ලේකම්", en: "Vice Secretary", color: "#5d4037" },
  { value: "treasurer", label: "භාණ්ඩාගාරික", en: "Treasurer", color: "#f57c00" },
  { value: "loanTreasurer", label: "ණය භාණ්ඩාගාරික", en: "Loan Treasurer", color: "#c2185b" },
]

const SUB_ROLES = [
  { value: "auditor", label: "විගණක", en: "Auditor", color: "#00796b" },
  { value: "speakerHandler", label: "ශබ්ද විකාශන භාරකරු", en: "Speaker Handler", color: "#455a64" },
  { value: "cemeteryInspector", label: "සුසන භුමි කටයුතු පරීක්ෂක", en: "Cemetery Inspector", color: "#6a1b9a" },
  { value: "storeKeeper", label: "ගබඩා භාරකරු", en: "Store Keeper", color: "#0277bd" },
]

const DEFAULT_AREAS = [
  "අලුත්වතු ගංගොඩ",
  "වලව් ගංගොඩ",
  "ගොඩවිටිගෙදර",
  "කහඹිලියාව",
  "කොලොන්ගස්යාය",
  "මහවතු ගංගොඩ",
  "මැද ගංගොඩ",
  "වැව ඉහළ",
]

const renderContactInfo = (person) => {
  const contactNum = person?.mobile || person?.phone
  const whatsApp = person?.whatsApp
  if (!contactNum && !whatsApp) {
    return (
      <Typography variant="caption" color="text.secondary">
        -
      </Typography>
    )
  }
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
      {contactNum && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: "text.secondary" }}>
          <PhoneIcon sx={{ fontSize: 13 }} />
          <Typography variant="caption">{contactNum}</Typography>
        </Box>
      )}
      {whatsApp && whatsApp !== contactNum && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: "#15803d" }}>
          <WhatsAppIcon sx={{ fontSize: 13 }} />
          <Typography variant="caption">{whatsApp}</Typography>
        </Box>
      )}
    </Box>
  )
}

const OfficersDirectoryPage = () => {
  const currentCalendarYear = new Date().getFullYear()
  const [selectedYear, setSelectedYear] = useState(currentCalendarYear)
  const [availableYears, setAvailableYears] = useState([currentCalendarYear])
  const [existsForYear, setExistsForYear] = useState(true)
  const [mainOfficers, setMainOfficers] = useState([])
  const [areaOfficers, setAreaOfficers] = useState([])
  const [adjudicationPanel, setAdjudicationPanel] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [isAuthorized, setIsAuthorized] = useState(false)

  const handleAuthStateChange = useCallback(({ isAuthenticated, roles }) => {
    const allowed =
      isAuthenticated &&
      Array.isArray(roles) &&
      (roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("auditor") || roles.includes("vice-chairman"))
    setIsAuthorized(allowed)
  }, [])

  const fetchOfficers = useCallback(async (yearToLoad) => {
    setLoading(true)
    setError("")
    try {
      const res = await api.get(
        `${baseUrl}/admin-management/officers-view?year=${encodeURIComponent(yearToLoad)}`
      )
      const data = res.data || {}
      setAvailableYears(
        Array.isArray(data.availableYears) && data.availableYears.length > 0
          ? data.availableYears
          : [yearToLoad]
      )
      setExistsForYear(data.existsForYear !== false)
      setMainOfficers(Array.isArray(data.mainOfficers) ? data.mainOfficers : [])
      setAreaOfficers(Array.isArray(data.areaOfficers) ? data.areaOfficers : [])
      setAdjudicationPanel(
        Array.isArray(data.adjudicationPanel) ? data.adjudicationPanel : []
      )
    } catch (err) {
      console.error("Error fetching officers view:", err)
      setError(
        err.response?.data?.error ||
          "නිලධාරී මණ්ඩලයේ තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAuthorized) {
      fetchOfficers(selectedYear)
    }
  }, [isAuthorized, selectedYear, fetchOfficers])

  const officerByRole = useMemo(() => {
    const map = {}
    mainOfficers.forEach((o) => {
      map[o.role] = o
    })
    return map
  }, [mainOfficers])

  const mainAssignedCount = PRIMARY_ROLES.filter((r) => officerByRole[r.value]).length
  const subAssignedCount = SUB_ROLES.filter((r) => officerByRole[r.value]).length

  const areaRows = useMemo(() => {
    const areaSet = new Set(DEFAULT_AREAS)
    areaOfficers.forEach((o) => {
      if (o.area) areaSet.add(o.area)
    })
    return Array.from(areaSet).map((area) => {
      const entries = areaOfficers.filter((o) => o.area === area)
      return {
        area,
        admin: entries.find((e) => e.role === "area-admin") || null,
        helper1: entries.find((e) => e.role === "area-helper-1") || null,
        helper2: entries.find((e) => e.role === "area-helper-2") || null,
      }
    })
  }, [areaOfficers])

  const renderRoleTable = (rolesList, headerBg) => (
    <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: "1px solid #e2e8f0" }}>
      <Table size="small" className="officers-print-table">
        <TableHead>
          <TableRow sx={{ bgcolor: headerBg }}>
            <TableCell sx={{ fontWeight: 700, minWidth: 190 }}>තනතුර</TableCell>
            <TableCell sx={{ fontWeight: 700, minWidth: 200 }}>පත් කළ සාමාජිකයා</TableCell>
            <TableCell sx={{ fontWeight: 700, minWidth: 120 }}>වසම</TableCell>
            <TableCell sx={{ fontWeight: 700, minWidth: 130 }}>සම්බන්ධතා</TableCell>
            <TableCell sx={{ fontWeight: 700, width: 130 }} align="center">
              අඛණ්ඩ වසර
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rolesList.map((role) => {
            const officer = officerByRole[role.value]
            const streakYears = officer?.consecutiveYears || 0
            return (
              <TableRow key={role.value} hover>
                <TableCell>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Box
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        bgcolor: role.color,
                        flexShrink: 0,
                      }}
                    />
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700, color: "#0f172a" }}>
                        {role.label}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {role.en}
                      </Typography>
                    </Box>
                  </Box>
                </TableCell>
                <TableCell>
                  {officer ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                      <Chip
                        size="small"
                        label={`#${officer.member_id}`}
                        variant="outlined"
                        sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700 }}
                      />
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {officer.name}
                      </Typography>
                    </Box>
                  ) : (
                    <Chip
                      size="small"
                      label="පත් කර නැත"
                      color="warning"
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.72rem" }}
                    />
                  )}
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary">
                    {officer?.area || "-"}
                  </Typography>
                </TableCell>
                <TableCell>{officer ? renderContactInfo(officer) : "-"}</TableCell>
                <TableCell align="center">
                  {officer && streakYears > 0 ? (
                    <Tooltip
                      title={
                        officer.consecutiveSinceYear
                          ? `${officer.consecutiveSinceYear} – ${selectedYear}`
                          : `${selectedYear}`
                      }
                    >
                      <Chip
                        size="small"
                        label={`වසර ${streakYears}`}
                        variant="outlined"
                        color={
                          streakYears >= 3
                            ? "warning"
                            : streakYears >= 2
                            ? "info"
                            : "default"
                        }
                        sx={{ fontWeight: 600, fontSize: "0.72rem" }}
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
  )

  const renderAreaPersonCell = (person) => {
    if (!person) {
      return (
        <Typography variant="caption" color="text.secondary">
          -
        </Typography>
      )
    }
    return (
      <Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
          <Chip
            size="small"
            label={`#${person.memberId}`}
            variant="outlined"
            sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700 }}
          />
          <Typography variant="body2" sx={{ fontWeight: 600, fontSize: "0.82rem" }}>
            {person.name}
          </Typography>
        </Box>
        <Box sx={{ mt: 0.35 }}>{renderContactInfo(person)}</Box>
      </Box>
    )
  }

  return (
    <Layout>
      <AuthComponent
        allowedRoles={["chairman", "super-admin", "secretary", "auditor", "vice-chairman"]}
        onAuthStateChange={handleAuthStateChange}
      >
        <Box
          className="officers-view-container"
          sx={{ maxWidth: 1280, mx: "auto", px: { xs: 1.5, sm: 3 }, py: 3 }}
        >
          {/* Print-only Header */}
          <Box className="print-only" sx={{ mb: 2, borderBottom: "2px solid #000", pb: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, textAlign: "center", color: "#000" }}>
              එක්සත් අවමංගල්‍යාධාර සමිතිය
            </Typography>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, textAlign: "center", color: "#000" }}>
              {selectedYear} වර්ෂයේ නිලධාරී මණ්ඩලය
            </Typography>
          </Box>

          {/* Hero Header */}
          <Paper
            elevation={0}
            className="no-print"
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
                  <GroupsIcon sx={{ fontSize: 30, color: "#fff" }} />
                </Avatar>
                <Box>
                  <Typography
                    variant="h5"
                    sx={{ fontWeight: 700, fontSize: { xs: "1.2rem", sm: "1.55rem" } }}
                  >
                    නිලධාරී මණ්ඩලය
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ opacity: 0.9, mt: 0.3, fontSize: { xs: "0.8rem", sm: "0.9rem" } }}
                  >
                    ප්‍රධාන නිලධාරීන්, උප නිලධාරීන්, විනිශ්චය මණ්ඩලය සහ වසම් නිලධාරීන් • {selectedYear}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <Chip
                  label="බැලීමට පමණි (Read-only)"
                  size="small"
                  sx={{
                    bgcolor: "rgba(255,255,255,0.2)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.45)",
                    fontWeight: 600,
                  }}
                />
                <TextField
                  select
                  size="small"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  sx={{
                    minWidth: 105,
                    bgcolor: "rgba(255,255,255,0.95)",
                    borderRadius: 2,
                    "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                  }}
                >
                  {availableYears.map((yr) => (
                    <MenuItem key={yr} value={yr}>
                      {yr}
                    </MenuItem>
                  ))}
                </TextField>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<PrintIcon />}
                  onClick={() => window.print()}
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
                  මුද්‍රණය
                </Button>
                <Tooltip title="යළි පූරණය කරන්න">
                  <IconButton
                    size="small"
                    onClick={() => fetchOfficers(selectedYear)}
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

          {error && (
            <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
              {error}
            </Alert>
          )}

          {!loading && !error && !existsForYear && (
            <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2 }}>
              {selectedYear} වර්ෂය සඳහා නිලධාරී මණ්ඩල වාර්තා තවමත් සටහන් කර නොමැත.
            </Alert>
          )}

          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
              <CircularProgress />
            </Box>
          ) : (
            <>
              {/* KPI Summary Cards */}
              <Grid2 container spacing={2} sx={{ mb: 3 }} className="no-print">
                <Grid2 size={{ xs: 6, md: 3 }}>
                  <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
                    <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        ප්‍රධාන නිලධාරීන්
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: "#1d4ed8", mt: 0.5 }}>
                        {mainAssignedCount} / {PRIMARY_ROLES.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>
                <Grid2 size={{ xs: 6, md: 3 }}>
                  <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
                    <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        උප නිලධාරීන්
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: "#0f766e", mt: 0.5 }}>
                        {subAssignedCount} / {SUB_ROLES.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>
                <Grid2 size={{ xs: 6, md: 3 }}>
                  <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
                    <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        විනිශ්චය මණ්ඩලය
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: "#6d28d9", mt: 0.5 }}>
                        {adjudicationPanel.length} / 5
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>
                <Grid2 size={{ xs: 6, md: 3 }}>
                  <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
                    <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        වසම් නිලධාරීන්
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: "#c2410c", mt: 0.5 }}>
                        {areaOfficers.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>
              </Grid2>

              {/* Section 1: Main Roles (6) */}
              <Box sx={{ mb: 4 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                  <ShieldIcon sx={{ color: "#1d4ed8" }} fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    ප්‍රධාන නිලධාරී මණ්ඩලය
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    (Main Roles)
                  </Typography>
                  <Chip
                    size="small"
                    color="primary"
                    variant="outlined"
                    label={`${mainAssignedCount} / ${PRIMARY_ROLES.length}`}
                    sx={{ fontWeight: 700 }}
                  />
                </Box>
                {renderRoleTable(PRIMARY_ROLES, "#eff6ff")}
              </Box>

              {/* Section 2: Supporting / Sub Roles (4) */}
              <Box sx={{ mb: 4 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                  <SupervisorIcon sx={{ color: "#0f766e" }} fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    උප නිලධාරීන් / සහාය තනතුරු
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    (Supporting Roles)
                  </Typography>
                  <Chip
                    size="small"
                    color="success"
                    variant="outlined"
                    label={`${subAssignedCount} / ${SUB_ROLES.length}`}
                    sx={{ fontWeight: 700 }}
                  />
                </Box>
                {renderRoleTable(SUB_ROLES, "#f0fdfa")}
              </Box>

              {/* Section 3: Adjudication Panel (5) */}
              <Box sx={{ mb: 4 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 0.5 }}>
                  <GavelIcon sx={{ color: "#6d28d9" }} fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    විනිශ්චය මණ්ඩලය
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    (Adjudication Panel)
                  </Typography>
                  <Chip
                    size="small"
                    color={adjudicationPanel.length === 5 ? "success" : "secondary"}
                    variant="outlined"
                    label={`${adjudicationPanel.length} / 5`}
                    sx={{ fontWeight: 700 }}
                  />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
                  සාමාජිකයන් 5 දෙනෙකු • අඛණ්ඩ වසර සීමාවක් නොමැත
                </Typography>

                <Grid2 container spacing={2}>
                  {Array.from({ length: 5 }, (_, slotIdx) => {
                    const member = adjudicationPanel[slotIdx] || null
                    const streakYears = member?.consecutiveYears || 1
                    return (
                      <Grid2 key={`panel-slot-${slotIdx}`} size={{ xs: 12, sm: 6, md: 4 }}>
                        <Card
                          elevation={0}
                          sx={{
                            height: "100%",
                            borderRadius: 2.5,
                            border: "1px solid #e2e8f0",
                            borderLeft: "4px solid #6d28d9",
                            bgcolor: member ? "#fff" : "#f8fafc",
                          }}
                        >
                          <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#6d28d9", mb: 0.75 }}>
                              සාමාජික {slotIdx + 1}
                            </Typography>
                            <Divider sx={{ mb: 1 }} />
                            {member ? (
                              <Box>
                                <Typography variant="body2" sx={{ fontWeight: 700, color: "#0f172a" }}>
                                  {member.name}
                                </Typography>
                                <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.75, mt: 0.75 }}>
                                  <Chip
                                    label={`#${member.memberId}`}
                                    size="small"
                                    variant="outlined"
                                    sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
                                  />
                                  {member.area && (
                                    <Typography variant="caption" color="text.secondary">
                                      {member.area}
                                    </Typography>
                                  )}
                                  <Tooltip
                                    title={
                                      streakYears > 1
                                        ? `${member.consecutiveSinceYear} – ${selectedYear} (සීමාවක් නොමැත)`
                                        : `${selectedYear} (පළමු වසර • සීමාවක් නොමැත)`
                                    }
                                  >
                                    <Chip
                                      label={`වසර ${streakYears}`}
                                      size="small"
                                      variant="outlined"
                                      color={streakYears >= 2 ? "info" : "default"}
                                      sx={{ height: 20, fontSize: "0.7rem", fontWeight: 600 }}
                                    />
                                  </Tooltip>
                                </Box>
                                <Box sx={{ mt: 0.75 }}>{renderContactInfo(member)}</Box>
                              </Box>
                            ) : (
                              <Chip
                                label="පත් කර නැත"
                                size="small"
                                color="warning"
                                variant="outlined"
                                sx={{ fontSize: "0.72rem" }}
                              />
                            )}
                          </CardContent>
                        </Card>
                      </Grid2>
                    )
                  })}
                </Grid2>
              </Box>

              {/* Section 4: Area Admins & Supporters */}
              <Box sx={{ mb: 2 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
                  <LocationIcon sx={{ color: "#c2410c" }} fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    වසම් නිලධාරීන්
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    (Area Admins &amp; Helpers)
                  </Typography>
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    label={`${areaOfficers.length} පත් කර ඇත`}
                    sx={{ fontWeight: 700 }}
                  />
                </Box>

                <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: "1px solid #e2e8f0" }}>
                  <Table size="small" className="officers-print-table">
                    <TableHead>
                      <TableRow sx={{ bgcolor: "#fff7ed" }}>
                        <TableCell sx={{ fontWeight: 700, minWidth: 150 }}>වසම</TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 190 }}>කාරක සභික (Area Admin)</TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 190 }}>සහායක 1 (Helper 1)</TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 190 }}>සහායක 2 (Helper 2)</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {areaRows.map((row) => (
                        <TableRow key={row.area} hover>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: "#9a3412" }}>
                              {row.area}
                            </Typography>
                          </TableCell>
                          <TableCell>{renderAreaPersonCell(row.admin)}</TableCell>
                          <TableCell>{renderAreaPersonCell(row.helper1)}</TableCell>
                          <TableCell>{renderAreaPersonCell(row.helper2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            </>
          )}
        </Box>

        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 12mm;
            }
            header,
            nav,
            footer,
            .site-header,
            .site-nav,
            .MuiAppBar-root,
            .no-print {
              display: none !important;
            }
            .print-only {
              display: block !important;
            }
            .officers-view-container {
              padding: 0 !important;
              margin: 0 !important;
              max-width: 100% !important;
            }
            .officers-print-table {
              border-collapse: collapse !important;
              width: 100% !important;
            }
            .officers-print-table th,
            .officers-print-table td {
              border: 1px solid #999 !important;
              padding: 4px 6px !important;
              font-size: 10px !important;
              color: #000 !important;
            }
          }
          @media screen {
            .print-only {
              display: none !important;
            }
          }
        `}</style>
      </AuthComponent>
    </Layout>
  )
}

export default OfficersDirectoryPage
