import React, { useEffect, useState, useMemo } from "react"
import Layout from "../../components/layout"
import {
  Box,
  Typography,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from "@mui/material"

import api from "../../utils/api"

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function MeetingAttendance() {
  const [loading, setLoading] = useState(true) // Handle loading state
  const [error, setError] = useState(null)

  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [memberIds, setMemberIds] = useState([])
  const [selectedYear, setSelectedYear] = useState("all")

  useEffect(() => {
    const fetchAttendance = async () => {
      try {
        const attendance = await api.get(`${baseUrl}/meeting/attendance`)
        const records = attendance.data.attendanceRecords || []
        const ids = attendance.data.memberIds || []
        setAttendanceRecords(records)
        setMemberIds(ids)
        if (records.length > 0) {
          const years = Array.from(
            new Set(records.map(m => new Date(m.date).toISOString().split("T")[0].slice(0, 4)))
          ).sort((a, b) => Number(b) - Number(a))
          if (years.length > 0) {
            setSelectedYear(years[0])
          }
        }
      } catch (err) {
        console.error("Error fetching attendance data:", err)
        setError("Failed to load attendance data. Please try again later.")
        setAttendanceRecords(null)
      } finally {
        setLoading(false)
      }
    }
    fetchAttendance()
  }, [])

  const allDateHeaders = useMemo(
    () => (attendanceRecords || []).map(meeting => new Date(meeting.date).toISOString().split("T")[0]),
    [attendanceRecords]
  )

  const { availableYears, yearCounts } = useMemo(() => {
    const counts = {}
    allDateHeaders.forEach(dateStr => {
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
    return allDateHeaders.filter(dateStr => dateStr.startsWith(`${activeTabValue}-`))
  }, [allDateHeaders, activeTabValue])

  const rows = useMemo(() => {
    const recs = attendanceRecords || []
    const ids = memberIds || []
    const rowList = ids.map(id => ({ memberId: id, _finedDates: new Set() }))
    const rowById = {}
    rowList.forEach(r => {
      rowById[r.memberId] = r
    })

    recs.forEach(meeting => {
      const dateKey = new Date(meeting.date).toISOString().split("T")[0]
      ;(meeting.attendance || []).forEach(att => {
        const row = rowById[att.memberId]
        if (row) row[dateKey] = att.present ? "✅" : "❌"
      })
    })

    // Compute consecutive 3rd-absence fines across ALL years chronologically
    rowList.forEach(row => {
      let consecutiveCount = 0
      allDateHeaders.forEach(d => {
        if (row[d] === "❌") {
          consecutiveCount++
          if (consecutiveCount % 3 === 0) {
            row._finedDates.add(d)
          }
        } else {
          consecutiveCount = 0
        }
      })
    })

    return rowList
  }, [attendanceRecords, memberIds, allDateHeaders])

  return (
    <Layout>
      <Typography variant="h5" align="center" gutterBottom sx={{ mb: 2 }}>
        මහා සභා පැමිණීම් වාර්තාව
      </Typography>

      {/* Status Color Guide */}
      <Box sx={{ mb: 2, p: 1.5, backgroundColor: "#f5f5f5", borderRadius: 1 }}>
        <Typography variant="subtitle2" align="center" gutterBottom>
          පැමිණීම් තත්ත්ව වර්ණ සටහන (Status Color Guide)
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, justifyContent: "center", alignItems: "center" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#fff",
                border: "1px solid #ddd",
                borderRadius: "4px",
                fontSize: "0.85rem",
              }}
            >
              ✅
            </Box>
            <Typography variant="caption">පැමිණි (Present)</Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#fff",
                border: "1px solid #ddd",
                borderRadius: "4px",
                fontSize: "0.85rem",
              }}
            >
              ❌
            </Box>
            <Typography variant="caption">නොපැමිණි (Absent)</Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#ffcdd2",
                border: "1px solid #ef9a9a",
                borderRadius: "4px",
                fontSize: "0.85rem",
              }}
            >
              ❌
            </Box>
            <Typography variant="caption">අඛණ්ඩ 3 වන නොපැමිණීම — දඩ අය වේ (Fined)</Typography>
          </Box>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!loading && availableYears.length > 0 && (
        <Paper sx={{ mb: 2, display: "flex", justifyContent: "center" }} elevation={1}>
          <Tabs
            value={activeTabValue}
            onChange={(_, newValue) => setSelectedYear(newValue)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
          >
            {availableYears.map(year => (
              <Tab
                key={year}
                value={year}
                label={`${year} (${yearCounts[year]})`}
                sx={{ fontWeight: 600 }}
              />
            ))}
            <Tab
              value="all"
              label={`සියලු වසර (${allDateHeaders.length})`}
              sx={{ fontWeight: 600 }}
            />
          </Tabs>
        </Paper>
      )}

      {loading ? (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 6, gap: 2 }}>
          <CircularProgress />
          <Typography color="text.secondary">
            මහා සභා පැමිණීම් වාර්තාව ලබා ගනිමින් පවතී...
          </Typography>
        </Box>
      ) : (
        <TableContainer component={Paper} sx={{ maxHeight: "70vh", maxWidth: "100%", overflow: "auto" }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell
                  align="center"
                  sx={{
                    position: "sticky",
                    left: 0,
                    backgroundColor: "background.paper",
                    zIndex: 3,
                    borderRight: "2px solid rgba(224, 224, 224, 1)",
                    fontWeight: "bold",
                    fontSize: "0.95rem",
                    whiteSpace: "nowrap",
                  }}
                >
                  සාමාජික අංකය
                </TableCell>
                {visibleDateHeaders.map(date => (
                  <TableCell
                    key={date}
                    align="center"
                    sx={{
                      fontWeight: "bold",
                      whiteSpace: "nowrap",
                      px: activeTabValue === "all" ? 2 : 1,
                    }}
                  >
                    {date}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row, rowIndex) => {
                const rowBg = rowIndex % 2 === 1 ? "#f5f7fa" : "#ffffff"
                return (
                  <TableRow key={row.memberId} sx={{ backgroundColor: rowBg }}>
                    <TableCell
                      align="center"
                      sx={{
                        position: "sticky",
                        left: 0,
                        backgroundColor: rowBg,
                        zIndex: 1,
                        borderRight: "2px solid rgba(224, 224, 224, 1)",
                        fontSize: "1.1rem",
                        fontWeight: 700,
                      }}
                    >
                      {row.memberId}
                    </TableCell>
                    {visibleDateHeaders.map(date => {
                      const isFined = row._finedDates.has(date)
                      return (
                        <TableCell
                          key={date}
                          align="center"
                          sx={{
                            px: activeTabValue === "all" ? 2 : 1,
                            ...(isFined ? { backgroundColor: "#ffcdd2" } : {}),
                          }}
                        >
                          {row[date]}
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
    </Layout>
  )
}
