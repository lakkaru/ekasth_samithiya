import React, { useState, useEffect, useMemo } from "react"
import {
  Box,
  Button,
  TextField,
  Typography,
  MenuItem,
  Alert,
  Snackbar,
  Paper,
  Grid2,
  IconButton,
  Tooltip,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  InputAdornment,
} from "@mui/material"
import {
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  Print as PrintIcon,
  Download as DownloadIcon,
  Search as SearchIcon,
  Clear as ClearIcon,
} from "@mui/icons-material"
import Layout from "../../components/layout"
import MemberDetailView from "../../components/member/MemberDetailView"
import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const AREAS = [
  "අලුත්වතු ගංගොඩ",
  "වලව් ගංගොඩ 1",
  "වලව් ගංගොඩ 2",
  "ගොඩවිටිගෙදර",
  "කහඹිලියාව",
  "කොලොන්ගස්යාය",
  "මහවතු ගංගොඩ 1",
  "මහවතු ගංගොඩ 2",
  "මැද ගංගොඩ",
  "වැව ඉහළ",
]

const STATUS_META = {
  regular: { label: "සාමාන්‍ය", color: "primary" },
  "funeral-free": { label: "අවමංගල්‍ය වැඩවලින් නිදහස්", color: "secondary" },
  "attendance-free": { label: "පැමිණීමෙන් නිදහස්", color: "warning" },
  "paid-free": { label: "මුදල් ගෙවීම මගින් නිදහස් වූ", color: "info" },
  free: { label: "නිදහස්", color: "success" },
  suspended: { label: "තාවකාලිකව අත්හිටුවන ලද", color: "error" },
  canceled: { label: "අවලංගු කරන ලද", color: "error" },
  deactivated: { label: "අක්‍රීය", color: "default" },
  deceased: { label: "මියගිය", color: "default" },
}

const getStatusLabel = (status) => STATUS_META[status]?.label || status || "-"
const getStatusColor = (status) => STATUS_META[status]?.color || "default"

export default function AllMembersList() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const canEditMembers = roles.includes("secretary")

  const [members, setMembers] = useState([])
  const [summary, setSummary] = useState({})
  const [loading, setLoading] = useState(false)
  const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })

  // Filters
  const [statusFilter, setStatusFilter] = useState("active")
  const [areaFilter, setAreaFilter] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")

  // Detail modal state
  const [detailDialogOpen, setDetailDialogOpen] = useState(false)
  const [selectedMember, setSelectedMember] = useState(null)

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || (!roles.includes("vice-secretary") && !roles.includes("chairman") && !roles.includes("super-admin") && !roles.includes("secretary") && !roles.includes("auditor") && !roles.includes("vice-chairman"))) {
      navigate("/login/user-login")
    }
  }

  const showAlert = (message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }

  const handleCloseAlert = () => {
    setAlert((prev) => ({ ...prev, open: false }))
  }

  const fetchAllMembers = async () => {
    setLoading(true)
    try {
      const response = await api.get(`${baseUrl}/member/allWithStatus`)
      if (response.data.success) {
        setMembers(response.data.members || [])
        setSummary(response.data.summary || {})
      } else {
        showAlert("සාමාජික ලැයිස්තුව ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      console.error("Error fetching all members:", error)
      const errorMessage =
        error.response?.data?.error || "සාමාජික ලැයිස්තුව ලබා ගැනීමේදී දෝෂයක් සිදුවිය"
      showAlert(errorMessage, "error")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isAuthenticated && (roles.includes("vice-secretary") || roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("auditor") || roles.includes("vice-chairman"))) {
      fetchAllMembers()
    }
  }, [isAuthenticated, roles])

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return members.filter((member) => {
      if (statusFilter === "active") {
        if (member.isInactive || member.isDeactivated || member.isDeceased) return false
      } else if (statusFilter !== "all") {
        if (member.status !== statusFilter) return false
      }

      if (areaFilter !== "all" && member.area !== areaFilter) {
        return false
      }

      if (q) {
        const idStr = String(member.member_id || "").toLowerCase()
        const nameStr = String(member.name || "").toLowerCase()
        const mobileStr = String(member.mobile || "").toLowerCase()
        const whatsappStr = String(member.whatsApp || "").toLowerCase()
        if (
          !idStr.includes(q) &&
          !nameStr.includes(q) &&
          !mobileStr.includes(q) &&
          !whatsappStr.includes(q)
        ) {
          return false
        }
      }

      return true
    })
  }, [members, statusFilter, areaFilter, searchQuery])

  const handleViewMember = async (memberId) => {
    try {
      const response = await api.get(`${baseUrl}/member/get/${memberId}`)
      if (response.data.success) {
        setSelectedMember(response.data.member)
        setDetailDialogOpen(true)
      } else {
        showAlert("සාමාජික විස්තර ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      console.error("Error fetching member details:", error)
      showAlert("සාමාජික විස්තර ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
    }
  }

  const handleUpdateMember = (memberId) => {
    navigate(`/member/update-member?id=${memberId}`)
  }

  const handleExportCsv = () => {
    if (typeof window === "undefined") return
    const headers = [
      "සාමාජික අංකය",
      "නම",
      "ප්‍රදේශය",
      "ජංගම දුරකථනය",
      "WhatsApp",
      "සාමාජික තත්වය",
    ]
    const escapeCell = (val) => {
      const str = String(val ?? "")
      return `"${str.replace(/"/g, '""')}"`
    }
    const rows = filteredMembers.map((m) =>
      [
        m.member_id,
        m.name || "",
        m.area || "",
        m.mobile || "",
        m.whatsApp || "",
        getStatusLabel(m.status),
      ]
        .map(escapeCell)
        .join(",")
    )
    const csvContent = `\uFEFF${headers.map(escapeCell).join(",")}\n${rows.join("\n")}`
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.setAttribute("download", `members-status-${statusFilter}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  }

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print()
    }
  }

  const statusChipItems = [
    {
      key: "active",
      label: `සක්‍රීය සියල්ල (${summary.activeTotal ?? 0})`,
      color: "primary",
    },
    {
      key: "all",
      label: `සියලුම (${summary.grandTotal ?? 0})`,
      color: "default",
    },
    {
      key: "regular",
      label: `${STATUS_META.regular.label} (${summary.regular ?? 0})`,
      color: STATUS_META.regular.color,
    },
    {
      key: "funeral-free",
      label: `${STATUS_META["funeral-free"].label} (${summary["funeral-free"] ?? 0})`,
      color: STATUS_META["funeral-free"].color,
    },
    {
      key: "attendance-free",
      label: `${STATUS_META["attendance-free"].label} (${summary["attendance-free"] ?? 0})`,
      color: STATUS_META["attendance-free"].color,
    },
    {
      key: "paid-free",
      label: `${STATUS_META["paid-free"].label} (${summary["paid-free"] ?? 0})`,
      color: STATUS_META["paid-free"].color,
    },
    {
      key: "free",
      label: `${STATUS_META.free.label} (${summary.free ?? 0})`,
      color: STATUS_META.free.color,
    },
    ...((summary.suspended || 0) > 0
      ? [
          {
            key: "suspended",
            label: `${STATUS_META.suspended.label} (${summary.suspended})`,
            color: STATUS_META.suspended.color,
          },
        ]
      : []),
    ...((summary.canceled || 0) > 0
      ? [
          {
            key: "canceled",
            label: `${STATUS_META.canceled.label} (${summary.canceled})`,
            color: STATUS_META.canceled.color,
          },
        ]
      : []),
    {
      key: "deactivated",
      label: `${STATUS_META.deactivated.label} (${summary.deactivatedTotal ?? summary.deactivated ?? 0})`,
      color: STATUS_META.deactivated.color,
    },
    {
      key: "deceased",
      label: `${STATUS_META.deceased.label} (${summary.deceasedTotal ?? summary.deceased ?? 0})`,
      color: STATUS_META.deceased.color,
    },
  ]

  const filterSummaryText = [
    statusFilter === "active"
      ? "සක්‍රීය සාමාජිකයන්"
      : statusFilter === "all"
      ? "සියලුම සාමාජිකයන් (අක්‍රීය/මියගිය ඇතුළුව)"
      : getStatusLabel(statusFilter),
    areaFilter !== "all" ? `ප්‍රදේශය: ${areaFilter}` : null,
    searchQuery.trim() ? `සෙවුම: "${searchQuery.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(" | ")

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />

      <MemberDetailView
        open={detailDialogOpen}
        onClose={() => {
          setDetailDialogOpen(false)
          setSelectedMember(null)
        }}
        member={selectedMember}
        onEdit={canEditMembers ? handleUpdateMember : undefined}
      />

      <Snackbar
        open={alert.open}
        autoHideDuration={5000}
        onClose={handleCloseAlert}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert onClose={handleCloseAlert} severity={alert.severity}>
          {alert.message}
        </Alert>
      </Snackbar>

      <Box sx={{ maxWidth: "1280px", margin: "20px auto", padding: "16px" }}>
        {/* Screen Heading */}
        <Typography
          variant="h5"
          className="no-print"
          sx={{ marginBottom: "16px", textAlign: "center", fontWeight: "bold" }}
        >
          සියලුම සාමාජික ලැයිස්තුව සහ සාමාජික තත්වය
        </Typography>

        {/* Print Header */}
        <Box className="print-only-header" sx={{ display: "none", mb: 1.5, textAlign: "center" }}>
          <Typography variant="h6" sx={{ fontWeight: "bold", fontSize: "16px" }}>
            විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය — සාමාජික ලැයිස්තුව
          </Typography>
          <Typography variant="body2" sx={{ fontSize: "12px" }}>
            {filterSummaryText} | මුළු ගණන: {filteredMembers.length}
          </Typography>
        </Box>

        {/* Summary Status Filter Chips */}
        <Paper className="no-print" elevation={2} sx={{ p: 2, mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, color: "text.secondary" }}>
            සාමාජික තත්වය අනුව තෝරන්න:
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            {statusChipItems.map((item) => {
              const isSelected = statusFilter === item.key
              return (
                <Chip
                  key={item.key}
                  label={item.label}
                  color={item.color}
                  variant={isSelected ? "filled" : "outlined"}
                  onClick={() => setStatusFilter(item.key)}
                  sx={{
                    fontWeight: isSelected ? "bold" : "normal",
                    cursor: "pointer",
                  }}
                />
              )
            })}
          </Box>
        </Paper>

        {/* Filter & Actions Bar */}
        <Paper className="no-print" elevation={2} sx={{ p: 2, mb: 2 }}>
          <Grid2 container spacing={2} alignItems="center">
            <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                fullWidth
                size="small"
                select
                label="සාමාජික තත්වය"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="active">සක්‍රීය සියල්ල</MenuItem>
                <MenuItem value="all">සියලුම (අක්‍රීය/මියගිය ඇතුළුව)</MenuItem>
                <MenuItem value="regular">{STATUS_META.regular.label}</MenuItem>
                <MenuItem value="funeral-free">{STATUS_META["funeral-free"].label}</MenuItem>
                <MenuItem value="attendance-free">{STATUS_META["attendance-free"].label}</MenuItem>
                <MenuItem value="paid-free">{STATUS_META["paid-free"].label}</MenuItem>
                <MenuItem value="free">{STATUS_META.free.label}</MenuItem>
                <MenuItem value="suspended">{STATUS_META.suspended.label}</MenuItem>
                <MenuItem value="canceled">{STATUS_META.canceled.label}</MenuItem>
                <MenuItem value="deactivated">{STATUS_META.deactivated.label}</MenuItem>
                <MenuItem value="deceased">{STATUS_META.deceased.label}</MenuItem>
              </TextField>
            </Grid2>

            <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                fullWidth
                size="small"
                select
                label="ප්‍රදේශය"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
              >
                <MenuItem value="all">සියලුම ප්‍රදේශ</MenuItem>
                {AREAS.map((area) => (
                  <MenuItem key={area} value={area}>
                    {area}
                  </MenuItem>
                ))}
              </TextField>
            </Grid2>

            <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                fullWidth
                size="small"
                label="අංකය, නම හෝ දුරකථන අංකය"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: searchQuery ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setSearchQuery("")}
                        aria-label="සෙවුම හිස් කරන්න"
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />
            </Grid2>

            <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
              <Box sx={{ display: "flex", gap: 1, justifyContent: { xs: "flex-start", md: "flex-end" }, flexWrap: "wrap" }}>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<DownloadIcon />}
                  onClick={handleExportCsv}
                  disabled={loading || filteredMembers.length === 0}
                  sx={{ textTransform: "none" }}
                >
                  CSV බාගන්න
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<PrintIcon />}
                  onClick={handlePrint}
                  disabled={loading || filteredMembers.length === 0}
                  sx={{ textTransform: "none" }}
                >
                  මුද්‍රණය කරන්න
                </Button>
              </Box>
            </Grid2>
          </Grid2>
        </Paper>

        {/* Result Count */}
        <Box
          className="no-print"
          sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1, px: 0.5 }}
        >
          <Typography variant="body2" color="text.secondary">
            පෙන්වන සාමාජිකයන්: <strong>{filteredMembers.length}</strong> ({filterSummaryText})
          </Typography>
          {(statusFilter !== "active" || areaFilter !== "all" || searchQuery) && (
            <Button
              size="small"
              onClick={() => {
                setStatusFilter("active")
                setAreaFilter("all")
                setSearchQuery("")
              }}
              sx={{ textTransform: "none" }}
            >
              පෙරහන් යළි සකසන්න
            </Button>
          )}
        </Box>

        {/* Members Table */}
        <Paper elevation={3}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", py: 6 }}>
              <CircularProgress />
            </Box>
          ) : (
            <TableContainer sx={{ maxHeight: "70vh" }} className="members-table-container">
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: "bold", width: 90 }}>සාමාජික අංකය</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>නම</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>ප්‍රදේශය</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>ජංගම දුරකථනය</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>සාමාජික තත්වය</TableCell>
                    <TableCell
                      className="no-print"
                      align="center"
                      sx={{ fontWeight: "bold", width: 100 }}
                    >
                      ක්‍රියා
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredMembers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                        තෝරාගත් පෙරහන් වලට ගැලපෙන සාමාජිකයන් හමු නොවීය
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMembers.map((member) => (
                      <TableRow key={member.member_id} hover>
                        <TableCell sx={{ fontWeight: "medium" }}>{member.member_id}</TableCell>
                        <TableCell>{member.name || "-"}</TableCell>
                        <TableCell>{member.area || "-"}</TableCell>
                        <TableCell>{member.mobile || "-"}</TableCell>
                        <TableCell>
                          <Chip
                            className="no-print"
                            label={getStatusLabel(member.status)}
                            color={getStatusColor(member.status)}
                            size="small"
                            variant={member.status === "regular" ? "outlined" : "filled"}
                          />
                          <span className="print-only-status" style={{ display: "none" }}>
                            {getStatusLabel(member.status)}
                          </span>
                        </TableCell>
                        <TableCell className="no-print" align="center">
                          <Box sx={{ display: "flex", justifyContent: "center", gap: 0.5 }}>
                            <Tooltip title="විස්තර බලන්න">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => handleViewMember(member.member_id)}
                              >
                                <VisibilityIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            {canEditMembers && (
                              <Tooltip title="සංස්කරණය කරන්න">
                                <IconButton
                                  size="small"
                                  color="success"
                                  onClick={() => handleUpdateMember(member.member_id)}
                                >
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      </Box>

      <style jsx global>{`
        @media print {
          .no-print,
          header,
          nav,
          footer {
            display: none !important;
          }
          .print-only-header {
            display: block !important;
          }
          .print-only-status {
            display: inline !important;
          }
          .members-table-container {
            max-height: none !important;
            overflow: visible !important;
          }
          table {
            border-collapse: collapse !important;
            width: 100% !important;
          }
          th,
          td {
            border: 1px solid #999 !important;
            padding: 3px 6px !important;
            font-size: 11px !important;
          }
        }
      `}</style>
    </Layout>
  )
}
