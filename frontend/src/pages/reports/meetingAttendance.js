import React, { useEffect, useState, useMemo } from "react"
import Layout from "../../components/layout"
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
  MenuItem,
  Paper,
  Select,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material"
import {
  Check as CheckIcon,
  Close as CloseIcon,
  EventNote as EventNoteIcon,
  Gavel as GavelIcon,
  Group as GroupIcon,
  Remove as RemoveIcon,
  RestartAlt as RestartAltIcon,
  Search as SearchIcon,
  TrendingUp as TrendingUpIcon,
  WarningAmber as WarningAmberIcon,
} from "@mui/icons-material"

import dayjs from "dayjs"
import api from "../../utils/api"

const baseUrl = process.env.GATSBY_API_BASE_URL

const formatLocalDateKey = (dateValue) =>
  dateValue && dayjs(dateValue).isValid()
    ? dayjs(dateValue).format("YYYY-MM-DD")
    : ""

const EXEMPT_TYPE_META = {
  free: {
    label: "නිදහස්",
    bg: "#eff6ff",
    color: "#1d4ed8",
    border: "#bfdbfe",
  },
  "attendance-free": {
    label: "පැමිණීමෙන් නිදහස්",
    bg: "#fff7ed",
    color: "#c2410c",
    border: "#fed7aa",
  },
  "paid-free": {
    label: "මුදල් ගෙවා නිදහස්",
    bg: "#ecfeff",
    color: "#0e7490",
    border: "#a5f3fc",
  },
  officer: {
    label: "නිලධාරී",
    bg: "#f0fdf4",
    color: "#15803d",
    border: "#bbf7d0",
  },
  "funeral-free": {
    label: "අවමංගල්‍ය නිදහස්",
    bg: "#faf5ff",
    color: "#7e22ce",
    border: "#e9d5ff",
  },
}

const formatShortDate = (dateStr) => {
  const parts = String(dateStr || "").split("-")
  if (parts.length !== 3) return dateStr
  return `${parts[1]}/${parts[2]}`
}

const getRateColors = (rate) => {
  if (rate >= 80) return { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" }
  if (rate >= 60) return { bg: "#fffbeb", color: "#b45309", border: "#fde68a" }
  return { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" }
}

export default function MeetingAttendance() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [memberIds, setMemberIds] = useState([])
  const [membersMap, setMembersMap] = useState({})
  const [selectedYear, setSelectedYear] = useState("all")

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedArea, setSelectedArea] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all") // all | fined | atRisk | perfect | exempt

  useEffect(() => {
    const fetchAttendance = async () => {
      try {
        const attendance = await api.get(`${baseUrl}/meeting/attendance`)
        const records = attendance.data.attendanceRecords || []
        const ids = attendance.data.memberIds || []
        const membersList = attendance.data.members || []
        const nextMap = {}
        membersList.forEach((m) => {
          nextMap[m.member_id] = {
            name: m.name || "",
            area: m.area || "",
            status: m.status || "regular",
            exemptType: m.exemptType || null,
            isExempt: Boolean(m.isExempt),
          }
        })

        setAttendanceRecords(records)
        setMemberIds(ids)
        setMembersMap(nextMap)

        if (records.length > 0) {
          const years = Array.from(
            new Set(
              records.map((m) =>
                formatLocalDateKey(m.date).slice(0, 4)
              )
            )
          ).sort((a, b) => Number(b) - Number(a))
          if (years.length > 0) {
            setSelectedYear(years[0])
          }
        }
      } catch (err) {
        console.error("Error fetching attendance data:", err)
        setError("මහා සභා පැමිණීම් දත්ත ලබා ගැනීමේදී දෝෂයක් සිදුවිය. කරුණාකර නැවත උත්සාහ කරන්න.")
        setAttendanceRecords([])
      } finally {
        setLoading(false)
      }
    }
    fetchAttendance()
  }, [])

  const hasMemberNames = useMemo(
    () => Object.values(membersMap).some((m) => Boolean(m?.name)),
    [membersMap]
  )

  const allDateHeaders = useMemo(
    () =>
      (attendanceRecords || []).map(
        (meeting) => formatLocalDateKey(meeting.date)
      ),
    [attendanceRecords]
  )

  const { availableYears, yearCounts } = useMemo(() => {
    const counts = {}
    allDateHeaders.forEach((dateStr) => {
      const year = dateStr.slice(0, 4)
      counts[year] = (counts[year] || 0) + 1
    })
    const years = Object.keys(counts).sort((a, b) => Number(b) - Number(a))
    return { availableYears: years, yearCounts: counts }
  }, [allDateHeaders])

  const activeTabValue =
    availableYears.includes(selectedYear) || selectedYear === "all"
      ? selectedYear
      : "all"

  const visibleDateHeaders = useMemo(() => {
    if (activeTabValue === "all") return allDateHeaders
    return allDateHeaders.filter((dateStr) =>
      dateStr.startsWith(`${activeTabValue}-`)
    )
  }, [allDateHeaders, activeTabValue])

  const availableAreas = useMemo(() => {
    const set = new Set()
    Object.values(membersMap).forEach((m) => {
      if (m.area) set.add(m.area)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, "si"))
  }, [membersMap])

  // Build chronological member attendance rows with lifetime consecutive-absence fine tracking
  const allRows = useMemo(() => {
    const recs = attendanceRecords || []
    const ids = memberIds || []
    const rowList = ids.map((id) => ({
      memberId: id,
      name: membersMap[id]?.name || "",
      area: membersMap[id]?.area || "",
      exemptType: membersMap[id]?.exemptType || null,
      isExempt: Boolean(membersMap[id]?.isExempt),
      attendanceByDate: {},
      _finedDates: new Set(),
      currentStreak: 0,
    }))
    const rowById = {}
    rowList.forEach((r) => {
      rowById[r.memberId] = r
    })

    recs.forEach((meeting) => {
      const dateKey = formatLocalDateKey(meeting.date)
      ;(meeting.attendance || []).forEach((att) => {
        const row = rowById[att.memberId]
        if (row) {
          row.attendanceByDate[dateKey] = {
            present: Boolean(att.present),
            exempt: Boolean(att.exempt),
          }
        }
      })
    })

    rowList.forEach((row) => {
      let consecutiveCount = 0
      allDateHeaders.forEach((d) => {
        const cell = row.attendanceByDate[d]
        if (!cell || cell.exempt) {
          // Skip exempt meetings — never increment streak or fine
          return
        }
        if (cell.present === false) {
          consecutiveCount++
          if (consecutiveCount % 3 === 0) {
            row._finedDates.add(d)
          }
        } else {
          consecutiveCount = 0
        }
      })
      row.currentStreak = consecutiveCount
    })

    return rowList
  }, [attendanceRecords, memberIds, membersMap, allDateHeaders])

  // Enrich rows & columns with visible period stats
  const { enrichedRows, columnStats, kpis } = useMemo(() => {
    const colRegularPresent = {}
    const colRegularTotal = {}
    const colExemptPresent = {}
    visibleDateHeaders.forEach((d) => {
      colRegularPresent[d] = 0
      colRegularTotal[d] = 0
      colExemptPresent[d] = 0
    })

    let finedMembersCount = 0
    let atRiskCount = 0
    let exemptMembersCount = 0

    const rows = allRows.map((row) => {
      let visibleRegularPresent = 0
      let visibleRegularTotal = 0
      let visibleExemptPresent = 0
      let visibleExemptTotal = 0
      let visibleFinedCount = 0

      visibleDateHeaders.forEach((d) => {
        const cell = row.attendanceByDate[d]
        if (!cell) return
        if (cell.exempt) {
          visibleExemptTotal++
          if (cell.present) {
            visibleExemptPresent++
            colExemptPresent[d]++
          }
        } else {
          visibleRegularTotal++
          colRegularTotal[d]++
          if (cell.present) {
            visibleRegularPresent++
            colRegularPresent[d]++
          }
          if (row._finedDates.has(d)) {
            visibleFinedCount++
          }
        }
      })

      const isRowExempt = row.isExempt || visibleExemptTotal > 0
      if (isRowExempt) exemptMembersCount++
      if (visibleFinedCount > 0) finedMembersCount++
      const isAtRisk = !row.isExempt && row.currentStreak > 0 && row.currentStreak % 3 === 2
      if (isAtRisk) atRiskCount++

      const visibleRate =
        visibleRegularTotal > 0
          ? Math.round((visibleRegularPresent / visibleRegularTotal) * 100)
          : null

      return {
        ...row,
        visibleRegularPresent,
        visibleRegularTotal,
        visibleExemptPresent,
        visibleExemptTotal,
        visibleRate,
        visibleFinedCount,
        isAtRisk,
        isRowExempt,
      }
    })

    const colStats = {}
    let sumRates = 0
    let countedCols = 0
    visibleDateHeaders.forEach((d) => {
      const regularTotal = colRegularTotal[d]
      const regularPresent = colRegularPresent[d]
      const absent = regularTotal - regularPresent
      const exemptPresent = colExemptPresent[d]
      const rate = regularTotal > 0 ? Math.round((regularPresent / regularTotal) * 100) : 0
      colStats[d] = { regularPresent, absent, regularTotal, exemptPresent, rate }
      if (regularTotal > 0) {
        sumRates += rate
        countedCols++
      }
    })

    return {
      enrichedRows: rows,
      columnStats: colStats,
      kpis: {
        meetingsCount: visibleDateHeaders.length,
        avgAttendanceRate: countedCols > 0 ? Math.round(sumRates / countedCols) : 0,
        finedMembersCount,
        atRiskCount,
        exemptMembersCount,
      },
    }
  }, [allRows, visibleDateHeaders])

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return enrichedRows.filter((row) => {
      if (selectedArea !== "all" && row.area !== selectedArea) return false
      if (statusFilter === "fined" && row.visibleFinedCount === 0) return false
      if (statusFilter === "atRisk" && !row.isAtRisk) return false
      if (statusFilter === "exempt" && !row.isRowExempt) return false
      if (
        statusFilter === "perfect" &&
        !(row.visibleRegularTotal > 0 && row.visibleRegularPresent === row.visibleRegularTotal)
      ) {
        return false
      }
      if (q) {
        const idStr = String(row.memberId)
        const nameStr = (row.name || "").toLowerCase()
        const areaStr = (row.area || "").toLowerCase()
        const exemptLabel = row.exemptType
          ? (EXEMPT_TYPE_META[row.exemptType]?.label || "").toLowerCase()
          : ""
        if (
          !idStr.includes(q) &&
          !nameStr.includes(q) &&
          !areaStr.includes(q) &&
          !exemptLabel.includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [enrichedRows, searchQuery, selectedArea, statusFilter])

  const hasActiveFilters =
    searchQuery.trim() !== "" || selectedArea !== "all" || statusFilter !== "all"

  const resetFilters = () => {
    setSearchQuery("")
    setSelectedArea("all")
    setStatusFilter("all")
  }

  const memberColSx = hasMemberNames
    ? {
        minWidth: { xs: 132, sm: 205 },
        maxWidth: { xs: 155, sm: 245 },
      }
    : {
        minWidth: 68,
        maxWidth: 84,
      }

  return (
    <Layout>
      {/* Gradient Hero Banner */}
      <Paper
        elevation={0}
        sx={{
          borderRadius: 3,
          p: { xs: 2.25, sm: 3 },
          mb: 2.5,
          background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          color: "white",
          boxShadow: "0 6px 24px rgba(102, 126, 234, 0.28)",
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
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}>
            <Avatar
              sx={{
                bgcolor: "rgba(255,255,255,0.95)",
                color: "#667eea",
                width: { xs: 44, sm: 50 },
                height: { xs: 44, sm: 50 },
                flexShrink: 0,
              }}
            >
              <EventNoteIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="h5"
                component="h1"
                sx={{
                  fontWeight: 700,
                  fontSize: { xs: "1.2rem", sm: "1.55rem" },
                  lineHeight: 1.25,
                }}
              >
                මහා සභා පැමිණීම් වාර්තාව
              </Typography>
              <Typography
                variant="body2"
                sx={{ opacity: 0.9, mt: 0.35, fontSize: { xs: "0.8rem", sm: "0.88rem" } }}
              >
                වසර අනුව පැමිණීම් ඉතිහාසය, නිදහස් සාමාජිකයන් සහ අඛණ්ඩ නොපැමිණීම් දඩ නිරීක්ෂණය
              </Typography>
            </Box>
          </Box>
          {!loading && (
            <Chip
              icon={<GroupIcon sx={{ color: "#fff !important", fontSize: 18 }} />}
              label={`සාමාජිකයන් ${memberIds.length}`}
              size="small"
              sx={{
                bgcolor: "rgba(255,255,255,0.18)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.4)",
                fontWeight: 700,
              }}
            />
          )}
        </Box>
      </Paper>

      {error && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              py: 8,
              gap: 2,
            }}
          >
            <CircularProgress size={36} />
            <Typography color="text.secondary">
              මහා සභා පැමිණීම් වාර්තාව ලබා ගනිමින් පවතී...
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* KPI Summary Cards */}
          <Grid2 container spacing={1.5} sx={{ mb: 2.5 }}>
            <Grid2 size={{ xs: 6, md: 3 }}>
              <Card
                elevation={0}
                sx={{
                  borderRadius: 2.5,
                  border: "1px solid #e2e8f0",
                  bgcolor: "#f8fafc",
                  height: "100%",
                }}
              >
                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>
                      මහා සභා ගණන
                    </Typography>
                    <EventNoteIcon sx={{ fontSize: 18, color: "#64748b" }} />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#0f172a", mt: 0.5 }}>
                    {kpis.meetingsCount}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {activeTabValue === "all" ? "සියලුම වසර" : `${activeTabValue} වසර`}
                  </Typography>
                </CardContent>
              </Card>
            </Grid2>

            <Grid2 size={{ xs: 6, md: 3 }}>
              <Card
                elevation={0}
                sx={{
                  borderRadius: 2.5,
                  border: "1px solid #bbf7d0",
                  bgcolor: "#f0fdf4",
                  height: "100%",
                }}
              >
                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <Typography variant="caption" sx={{ color: "#166534", fontWeight: 600 }}>
                      සාමාන්‍ය පැමිණීම
                    </Typography>
                    <TrendingUpIcon sx={{ fontSize: 18, color: "#16a34a" }} />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#14532d", mt: 0.5 }}>
                    {kpis.avgAttendanceRate}%
                  </Typography>
                  <Typography variant="caption" sx={{ color: "#15803d" }}>
                    නිදහස් හැර සාමාන්‍යය
                  </Typography>
                </CardContent>
              </Card>
            </Grid2>

            <Grid2 size={{ xs: 6, md: 3 }}>
              <Card
                elevation={0}
                onClick={() =>
                  setStatusFilter((prev) => (prev === "fined" ? "all" : "fined"))
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    setStatusFilter((prev) => (prev === "fined" ? "all" : "fined"))
                  }
                }}
                sx={{
                  borderRadius: 2.5,
                  border: statusFilter === "fined" ? "2px solid #dc2626" : "1px solid #fecaca",
                  bgcolor: "#fef2f2",
                  height: "100%",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  "&:hover": { boxShadow: "0 2px 10px rgba(220,38,38,0.12)" },
                }}
              >
                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <Typography variant="caption" sx={{ color: "#991b1b", fontWeight: 600 }}>
                      දඩ අය වූ සාමාජිකයන්
                    </Typography>
                    <GavelIcon sx={{ fontSize: 18, color: "#dc2626" }} />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#7f1d1d", mt: 0.5 }}>
                    {kpis.finedMembersCount}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "#b91c1c" }}>
                    {statusFilter === "fined" ? "පෙරහන ක්‍රියාත්මකයි ✓" : "පෙරීමට ක්ලික් කරන්න"}
                  </Typography>
                </CardContent>
              </Card>
            </Grid2>

            <Grid2 size={{ xs: 6, md: 3 }}>
              <Card
                elevation={0}
                onClick={() =>
                  setStatusFilter((prev) => (prev === "atRisk" ? "all" : "atRisk"))
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    setStatusFilter((prev) => (prev === "atRisk" ? "all" : "atRisk"))
                  }
                }}
                sx={{
                  borderRadius: 2.5,
                  border: statusFilter === "atRisk" ? "2px solid #d97706" : "1px solid #fde68a",
                  bgcolor: "#fffbeb",
                  height: "100%",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  "&:hover": { boxShadow: "0 2px 10px rgba(217,119,6,0.12)" },
                }}
              >
                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <Typography variant="caption" sx={{ color: "#92400e", fontWeight: 600 }}>
                      අවදානම් (අඛණ්ඩ 2)
                    </Typography>
                    <WarningAmberIcon sx={{ fontSize: 18, color: "#d97706" }} />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#78350f", mt: 0.5 }}>
                    {kpis.atRiskCount}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "#b45309" }}>
                    {statusFilter === "atRisk" ? "පෙරහන ක්‍රියාත්මකයි ✓" : "ඊළඟ නොපැමිණීමෙන් දඩ"}
                  </Typography>
                </CardContent>
              </Card>
            </Grid2>
          </Grid2>

          {/* Year Tabs + Filter Toolbar */}
          <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", mb: 2 }}>
            <Box
              sx={{
                px: { xs: 1.5, sm: 2 },
                pt: 1,
                pb: 0.5,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1.5,
              }}
            >
              {availableYears.length > 0 && (
                <Tabs
                  value={activeTabValue}
                  onChange={(_, newValue) => setSelectedYear(newValue)}
                  variant="scrollable"
                  scrollButtons="auto"
                  allowScrollButtonsMobile
                  sx={{ minHeight: 40 }}
                >
                  {availableYears.map((year) => (
                    <Tab
                      key={year}
                      value={year}
                      label={`${year} (${yearCounts[year]})`}
                      sx={{ fontWeight: 700, minHeight: 40, py: 0.75 }}
                    />
                  ))}
                  <Tab
                    value="all"
                    label={`සියලු වසර (${allDateHeaders.length})`}
                    sx={{ fontWeight: 700, minHeight: 40, py: 0.75 }}
                  />
                </Tabs>
              )}

              {/* Compact Inline Legend */}
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center", py: 0.5 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      bgcolor: "#ecfdf5",
                      color: "#059669",
                      border: "1px solid #a7f3d0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <CheckIcon sx={{ fontSize: 13 }} />
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: "#334155" }}>
                    පැමිණි
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      bgcolor: "#fff1f2",
                      color: "#e11d48",
                      border: "1px solid #fecdd3",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <CloseIcon sx={{ fontSize: 13 }} />
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: "#334155" }}>
                    නොපැමිණි
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      bgcolor: "#dc2626",
                      color: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <CloseIcon sx={{ fontSize: 13 }} />
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: "#991b1b" }}>
                    දඩ (3 වන)
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      bgcolor: "#eff6ff",
                      color: "#1d4ed8",
                      border: "1px solid #93c5fd",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <CheckIcon sx={{ fontSize: 13 }} />
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: "#1e40af" }}>
                    පැමිණි (නිදහස්)
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
                  <Box
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      bgcolor: "#f1f5f9",
                      color: "#64748b",
                      border: "1px dashed #cbd5e1",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <RemoveIcon sx={{ fontSize: 13 }} />
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: "#475569" }}>
                    නිදහස් (දඩ නැත)
                  </Typography>
                </Box>
              </Box>
            </Box>

            <Divider />

            <Box
              sx={{
                p: { xs: 1.5, sm: 2 },
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 1.5,
              }}
            >
              <TextField
                size="small"
                placeholder="සාමාජික අංකය හෝ නම සොයන්න..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ minWidth: { xs: "100%", sm: 240 }, flex: { sm: "1 1 240px" }, maxWidth: { sm: 320 } }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: searchQuery ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery("")}
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />

              {availableAreas.length > 0 && (
                <FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 190 } }}>
                  <Select
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                    displayEmpty
                  >
                    <MenuItem value="all">සියලු බල ප්‍රදේශ</MenuItem>
                    {availableAreas.map((area) => (
                      <MenuItem key={area} value={area}>
                        {area}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}

              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, alignItems: "center" }}>
                {[
                  { key: "all", label: "සියල්ල", color: "primary" },
                  { key: "fined", label: `දඩ අය වූ (${kpis.finedMembersCount})`, color: "error" },
                  { key: "atRisk", label: `අවදානම් (${kpis.atRiskCount})`, color: "warning" },
                  { key: "exempt", label: `නිදහස් (${kpis.exemptMembersCount})`, color: "info" },
                  { key: "perfect", label: "100% පැමිණි", color: "success" },
                ].map((opt) => (
                  <Chip
                    key={opt.key}
                    size="small"
                    label={opt.label}
                    color={statusFilter === opt.key ? opt.color : "default"}
                    variant={statusFilter === opt.key ? "filled" : "outlined"}
                    onClick={() => setStatusFilter(opt.key)}
                    sx={{ fontWeight: 600 }}
                  />
                ))}
              </Box>

              <Box sx={{ ml: "auto", display: "flex", alignItems: "center", gap: 1 }}>
                <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600, whiteSpace: "nowrap" }}>
                  පෙන්වන්නේ: {filteredRows.length} / {enrichedRows.length}
                </Typography>
                {hasActiveFilters && (
                  <Button
                    size="small"
                    startIcon={<RestartAltIcon />}
                    onClick={resetFilters}
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    පෙරහන් ඉවත් කරන්න
                  </Button>
                )}
              </Box>
            </Box>
          </Card>

          {/* Matrix Table */}
          <Paper
            elevation={0}
            sx={{
              borderRadius: 3,
              border: "1px solid #e2e8f0",
              overflow: "hidden",
            }}
          >
            {filteredRows.length === 0 ? (
              <Box sx={{ py: 6, px: 2, textAlign: "center" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#334155", mb: 0.5 }}>
                  ගැළපෙන සාමාජිකයන් හමු නොවීය
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  වෙනත් සෙවුම් පදයක් හෝ පෙරහනක් උත්සාහ කරන්න.
                </Typography>
                {hasActiveFilters && (
                  <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={resetFilters}>
                    පෙරහන් ඉවත් කරන්න
                  </Button>
                )}
              </Box>
            ) : (
              <TableContainer sx={{ maxHeight: "68vh", maxWidth: "100%", overflow: "auto" }}>
                <Table size="small" stickyHeader sx={{ borderCollapse: "separate", borderSpacing: 0 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell
                        align={hasMemberNames ? "left" : "center"}
                        sx={{
                          position: "sticky",
                          left: 0,
                          zIndex: 4,
                          bgcolor: "#f1f5f9",
                          borderBottom: "2px solid #cbd5e1",
                          borderRight: "1px solid #e2e8f0",
                          boxShadow: "2px 0 6px -2px rgba(15,23,42,0.12)",
                          fontWeight: 700,
                          color: "#1e293b",
                          ...memberColSx,
                          py: 1.25,
                          px: hasMemberNames ? 1.25 : 0.75,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {hasMemberNames ? "සාමාජිකයා" : "අංකය"}
                      </TableCell>
                      <TableCell
                        align="center"
                        sx={{
                          zIndex: 3,
                          bgcolor: "#f1f5f9",
                          borderBottom: "2px solid #cbd5e1",
                          borderRight: "2px solid #cbd5e1",
                          fontWeight: 700,
                          color: "#1e293b",
                          minWidth: 104,
                          py: 0.75,
                          px: 1,
                          whiteSpace: "nowrap",
                        }}
                      >
                        <Typography
                          variant="caption"
                          display="block"
                          sx={{ fontWeight: 700, color: "#1e293b", fontSize: "0.82rem", lineHeight: 1.2 }}
                        >
                          පැමිණීම
                        </Typography>
                        <Typography
                          variant="caption"
                          display="block"
                          sx={{ fontSize: "0.66rem", fontWeight: 600, color: "#64748b", lineHeight: 1.15 }}
                        >
                          {activeTabValue === "all" ? "සියලු වසර" : `${activeTabValue} වසර`}
                        </Typography>
                      </TableCell>
                      {visibleDateHeaders.map((date) => {
                        const stat = columnStats[date] || {
                          regularPresent: 0,
                          absent: 0,
                          regularTotal: 0,
                          exemptPresent: 0,
                          rate: 0,
                        }
                        const yearStr = date.slice(0, 4)
                        return (
                          <TableCell
                            key={date}
                            align="center"
                            title={`${date} — පැමිණි: ${stat.regularPresent}${stat.exemptPresent > 0 ? ` (+නිදහස්: ${stat.exemptPresent})` : ""} / නොපැමිණි: ${stat.absent} (${stat.rate}%)`}
                            sx={{
                              zIndex: 3,
                              bgcolor: "#f8fafc",
                              borderBottom: "2px solid #cbd5e1",
                              borderRight: "1px solid #f1f5f9",
                              minWidth: 54,
                              py: 0.75,
                              px: 0.5,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {activeTabValue === "all" && (
                              <Typography
                                variant="caption"
                                display="block"
                                sx={{ fontSize: "0.62rem", color: "#64748b", lineHeight: 1 }}
                              >
                                {yearStr}
                              </Typography>
                            )}
                            <Typography
                              variant="caption"
                              display="block"
                              sx={{ fontWeight: 700, color: "#1e293b", fontSize: "0.78rem", lineHeight: 1.25 }}
                            >
                              {formatShortDate(date)}
                            </Typography>
                            <Typography
                              variant="caption"
                              display="block"
                              sx={{
                                fontSize: "0.66rem",
                                fontWeight: 600,
                                color: stat.rate >= 80 ? "#059669" : stat.rate >= 60 ? "#d97706" : "#dc2626",
                                lineHeight: 1.15,
                              }}
                            >
                              {stat.rate}%
                            </Typography>
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredRows.map((row, rowIndex) => {
                      const rowBg = rowIndex % 2 === 1 ? "#f8fafc" : "#ffffff"
                      const rateColors =
                        row.visibleRate !== null ? getRateColors(row.visibleRate) : null
                      const exemptMeta = row.exemptType ? EXEMPT_TYPE_META[row.exemptType] : null
                      const fullyExemptVisible =
                        row.visibleRegularTotal === 0 && row.visibleExemptTotal > 0

                      return (
                        <TableRow
                          key={row.memberId}
                          sx={{
                            backgroundColor: rowBg,
                            "&:hover td": {
                              backgroundColor: "#eef2ff",
                            },
                            "&:hover td.fined-cell": {
                              backgroundColor: "#fecaca",
                            },
                          }}
                        >
                          <TableCell
                            align={hasMemberNames ? "left" : "center"}
                            title={`${row.memberId}${row.name ? ` — ${row.name}` : ""}${row.area ? ` (${row.area})` : ""}${exemptMeta ? ` [${exemptMeta.label}]` : ""}`}
                            sx={{
                              position: "sticky",
                              left: 0,
                              zIndex: 2,
                              backgroundColor: rowBg,
                              borderRight: "1px solid #e2e8f0",
                              borderBottom: "1px solid #e2e8f0",
                              boxShadow: "2px 0 6px -2px rgba(15,23,42,0.12)",
                              py: 0.75,
                              px: hasMemberNames ? 1.25 : 0.75,
                              ...memberColSx,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: hasMemberNames ? "flex-start" : "center",
                                gap: 1,
                                minWidth: 0,
                              }}
                            >
                              <Box
                                component="span"
                                sx={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minWidth: 34,
                                  px: 0.75,
                                  py: 0.2,
                                  borderRadius: 1.5,
                                  bgcolor: exemptMeta ? exemptMeta.bg : "#eef2ff",
                                  color: exemptMeta ? exemptMeta.color : "#3730a3",
                                  border: exemptMeta ? `1px solid ${exemptMeta.border}` : "none",
                                  fontWeight: 800,
                                  fontSize: "0.78rem",
                                  flexShrink: 0,
                                }}
                              >
                                {row.memberId}
                              </Box>
                              {row.name && (
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Typography
                                    variant="body2"
                                    noWrap
                                    sx={{
                                      fontWeight: 600,
                                      color: "#0f172a",
                                      fontSize: "0.82rem",
                                      lineHeight: 1.25,
                                    }}
                                  >
                                    {row.name}
                                  </Typography>
                                  <Box
                                    sx={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 0.5,
                                      flexWrap: "wrap",
                                      mt: 0.15,
                                    }}
                                  >
                                    {row.area && (
                                      <Typography
                                        variant="caption"
                                        noWrap
                                        sx={{
                                          color: "#64748b",
                                          fontSize: "0.68rem",
                                          lineHeight: 1.15,
                                        }}
                                      >
                                        {row.area}
                                      </Typography>
                                    )}
                                    {exemptMeta && (
                                      <Box
                                        component="span"
                                        sx={{
                                          px: 0.6,
                                          py: 0.05,
                                          borderRadius: 1,
                                          fontSize: "0.62rem",
                                          fontWeight: 700,
                                          bgcolor: exemptMeta.bg,
                                          color: exemptMeta.color,
                                          border: `1px solid ${exemptMeta.border}`,
                                          lineHeight: 1.2,
                                          whiteSpace: "nowrap",
                                        }}
                                      >
                                        {exemptMeta.label}
                                      </Box>
                                    )}
                                  </Box>
                                </Box>
                              )}
                            </Box>
                          </TableCell>

                          <TableCell
                            align="center"
                            sx={{
                              borderRight: "2px solid #cbd5e1",
                              borderBottom: "1px solid #e2e8f0",
                              py: 0.5,
                              px: 0.75,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {fullyExemptVisible ? (
                              <Box
                                sx={{
                                  display: "flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  gap: 0.25,
                                }}
                              >
                                <Box
                                  component="span"
                                  sx={{
                                    px: 0.7,
                                    py: 0.1,
                                    borderRadius: 1,
                                    fontSize: "0.66rem",
                                    fontWeight: 700,
                                    bgcolor: exemptMeta ? exemptMeta.bg : "#eff6ff",
                                    color: exemptMeta ? exemptMeta.color : "#1d4ed8",
                                    border: `1px solid ${exemptMeta ? exemptMeta.border : "#bfdbfe"}`,
                                  }}
                                >
                                  නිදහස්
                                </Box>
                                <Typography variant="caption" sx={{ fontSize: "0.66rem", color: "#475569", fontWeight: 600 }}>
                                  පැමිණි: {row.visibleExemptPresent}
                                </Typography>
                              </Box>
                            ) : (
                              <Box
                                sx={{
                                  display: "flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  gap: 0.35,
                                }}
                              >
                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                  <Typography variant="caption" sx={{ fontWeight: 700, color: "#334155" }}>
                                    {row.visibleRegularPresent}/{row.visibleRegularTotal}
                                  </Typography>
                                  {rateColors && (
                                    <Box
                                      component="span"
                                      sx={{
                                        px: 0.6,
                                        py: 0.1,
                                        borderRadius: 1,
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        bgcolor: rateColors.bg,
                                        color: rateColors.color,
                                        border: `1px solid ${rateColors.border}`,
                                      }}
                                    >
                                      {row.visibleRate}%
                                    </Box>
                                  )}
                                </Box>
                                {row.visibleFinedCount > 0 ? (
                                  <Box
                                    component="span"
                                    sx={{
                                      px: 0.6,
                                      py: 0.05,
                                      borderRadius: 1,
                                      fontSize: "0.64rem",
                                      fontWeight: 700,
                                      bgcolor: "#fee2e2",
                                      color: "#991b1b",
                                    }}
                                  >
                                    දඩ ×{row.visibleFinedCount}
                                  </Box>
                                ) : row.isAtRisk ? (
                                  <Box
                                    component="span"
                                    sx={{
                                      px: 0.6,
                                      py: 0.05,
                                      borderRadius: 1,
                                      fontSize: "0.64rem",
                                      fontWeight: 700,
                                      bgcolor: "#fef3c7",
                                      color: "#92400e",
                                    }}
                                  >
                                    අඛණ්ඩ 2
                                  </Box>
                                ) : null}
                              </Box>
                            )}
                          </TableCell>

                          {visibleDateHeaders.map((date) => {
                            const cell = row.attendanceByDate[date]
                            const isExemptCell = Boolean(cell?.exempt)
                            const isPresent = Boolean(cell?.present)
                            const isFined = !isExemptCell && row._finedDates.has(date)

                            const titleText = isExemptCell
                              ? isPresent
                                ? `#${row.memberId} — ${date}: පැමිණි (නිදහස්)`
                                : `#${row.memberId} — ${date}: නිදහස් (දඩ අය නොවේ)`
                              : isPresent
                                ? `#${row.memberId} — ${date}: පැමිණි`
                                : isFined
                                  ? `#${row.memberId} — ${date}: නොපැමිණි (අඛණ්ඩ 3 වන — දඩ අය වේ)`
                                  : `#${row.memberId} — ${date}: නොපැමිණි`

                            return (
                              <TableCell
                                key={date}
                                align="center"
                                className={isFined ? "fined-cell" : undefined}
                                title={titleText}
                                sx={{
                                  borderRight: "1px solid #f1f5f9",
                                  borderBottom: "1px solid #e2e8f0",
                                  py: 0.6,
                                  px: 0.4,
                                  ...(isFined ? { backgroundColor: "#fee2e2" } : {}),
                                }}
                              >
                                {isExemptCell ? (
                                  isPresent ? (
                                    <Box
                                      sx={{
                                        width: 24,
                                        height: 24,
                                        mx: "auto",
                                        borderRadius: "50%",
                                        bgcolor: "#eff6ff",
                                        color: "#1d4ed8",
                                        border: "1px solid #93c5fd",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "0.78rem",
                                        fontWeight: 800,
                                      }}
                                    >
                                      ✓
                                    </Box>
                                  ) : (
                                    <Box
                                      sx={{
                                        width: 24,
                                        height: 24,
                                        mx: "auto",
                                        borderRadius: "50%",
                                        bgcolor: "#f1f5f9",
                                        color: "#64748b",
                                        border: "1px dashed #cbd5e1",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "0.75rem",
                                        fontWeight: 700,
                                      }}
                                    >
                                      —
                                    </Box>
                                  )
                                ) : isPresent ? (
                                  <Box
                                    sx={{
                                      width: 24,
                                      height: 24,
                                      mx: "auto",
                                      borderRadius: "50%",
                                      bgcolor: "#ecfdf5",
                                      color: "#059669",
                                      border: "1px solid #a7f3d0",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "0.78rem",
                                      fontWeight: 800,
                                    }}
                                  >
                                    ✓
                                  </Box>
                                ) : isFined ? (
                                  <Box
                                    sx={{
                                      width: 24,
                                      height: 24,
                                      mx: "auto",
                                      borderRadius: "50%",
                                      bgcolor: "#dc2626",
                                      color: "#ffffff",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "0.75rem",
                                      fontWeight: 800,
                                    }}
                                  >
                                    ✕
                                  </Box>
                                ) : (
                                  <Box
                                    sx={{
                                      width: 24,
                                      height: 24,
                                      mx: "auto",
                                      borderRadius: "50%",
                                      bgcolor: "#fff1f2",
                                      color: "#e11d48",
                                      border: "1px solid #fecdd3",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "0.72rem",
                                      fontWeight: 700,
                                    }}
                                  >
                                    ✕
                                  </Box>
                                )}
                              </TableCell>
                            )
                          })}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </>
      )}
    </Layout>
  )
}
