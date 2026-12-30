import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import {
  Box,
  Typography,
  Button,
  Checkbox,
  Paper,
  Grid2,
  Alert,
  CircularProgress,
  FormControl,
  FormHelperText,
  InputLabel,
  Select,
  MenuItem,
  ListSubheader,
  Chip,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material"
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import CompactGridIcon from "@mui/icons-material/Apps"
import CheckCircleIcon from "@mui/icons-material/CheckCircle"
import ColumnsViewIcon from "@mui/icons-material/ViewAgenda"
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff"

import dayjs from "dayjs"
import Axios from "axios"

import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"
import BasicDatePicker from "./basicDatePicker"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

// const Axios = require("axios")
const baseUrl = process.env.GATSBY_API_BASE_URL

export default function AttendanceChart({
  chartName,
  saveAttendance,
  onMeetingDataChange,
  onMeetingLoadingStart,
  finedMembers = [],
  onMemberIdsLoaded,
  importedAttendance = null,
  readOnly = false,
  afterDateSelector = null,
}) {
  const COLUMN_SIZE = 28 // 28 members per printing column
  const [memberIds, setMemberIds] = useState([])
  const [exemptMemberIdSet, setExemptMemberIdSet] = useState(() => new Set())
  const [attendance, setAttendance] = useState([])
  const [selectedDate, setSelectedDate] = useState(dayjs()) // Initialize with today's date
  const [meetingDates, setMeetingDates] = useState([])
  const [memberIdMap, setMemberIdMap] = useState({}) // Map for quick lookup
  const [existingMeeting, setExistingMeeting] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isFetching, setIsFetching] = useState(false)
  const [loadingMembers, setLoadingMembers] = useState(true)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [finedMemberIds, setFinedMemberIds] = useState(new Set())
  const [reconciledMismatchIds, setReconciledMismatchIds] = useState(new Set())
  const [layoutMode, setLayoutMode] = useState("columns") // "columns" | "compact"
  const [hideInactive, setHideInactive] = useState(false)
  const [quickMemberId, setQuickMemberId] = useState("")
  const [quickHint, setQuickHint] = useState("")
  const [highlightedId, setHighlightedId] = useState(null)
  const requestSeqRef = useRef(0)
  const membersReqSeqRef = useRef(0)
  const exemptMemberIdSetRef = useRef(new Set())
  const highlightTimeoutRef = useRef(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const saved = window.localStorage.getItem("meetingAttendanceLayoutMode")
      if (saved === "compact" || saved === "columns") {
        setLayoutMode(saved)
      }
    } catch {
      // Ignore storage errors
    }
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current)
      }
    }
  }, [])

  const handleLayoutModeChange = (_, nextMode) => {
    if (!nextMode) return
    setLayoutMode(nextMode)
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("meetingAttendanceLayoutMode", nextMode)
      } catch {
        // Ignore storage errors
      }
    }
  }

  const memberIndexMap = useMemo(() => {
    const map = new Map()
    memberIds.forEach((id, idx) => map.set(Number(id), idx))
    return map
  }, [memberIds])

  const fetchMeetingDates = useCallback((selectLatest = false) => {
    api
      .get(`${baseUrl}/meeting/attendance`)
      .then(response => {
        const records = response.data?.attendanceRecords || []
        const sorted = records
          .map(m => dayjs(m.date).format("YYYY-MM-DD"))
          .filter(Boolean)
          .sort((a, b) => (a < b ? 1 : -1))
        const uniqueDates = Array.from(new Set(sorted))
        setMeetingDates(uniqueDates)
        if (selectLatest && uniqueDates.length > 0) {
          setSelectedDate(dayjs(uniqueDates[0]))
        }
      })
      .catch(() => {})
  }, [])

  // Fetch marked meeting dates so users can quickly select any recorded meeting
  useEffect(() => {
    fetchMeetingDates(readOnly)
  }, [fetchMeetingDates, readOnly])

  const groupedMeetingDates = useMemo(() => {
    const groups = meetingDates.reduce((acc, dateStr) => {
      const year = dateStr.slice(0, 4)
      if (!acc[year]) acc[year] = []
      acc[year].push(dateStr)
      return acc
    }, {})
    return Object.entries(groups).sort((a, b) => Number(b[0]) - Number(a[0]))
  }, [meetingDates])

  const [expandedYears, setExpandedYears] = useState(
    () => new Set([String(new Date().getFullYear())])
  )

  useEffect(() => {
    if (groupedMeetingDates.length === 0) return
    const hasMatch = groupedMeetingDates.some(([yr]) => expandedYears.has(yr))
    if (!hasMatch) {
      setExpandedYears(new Set([groupedMeetingDates[0][0]]))
    }
  }, [groupedMeetingDates])

  const toggleYear = (year) => {
    setExpandedYears(prev => {
      const next = new Set(prev)
      if (next.has(year)) {
        next.delete(year)
      } else {
        next.add(year)
      }
      return next
    })
  }

  const selectedDateStr =
    selectedDate && dayjs(selectedDate).isValid()
      ? dayjs(selectedDate).format("YYYY-MM-DD")
      : ""

  // Fetch member IDs for meeting attendance (evaluated as of selectedDate)
  useEffect(() => {
    const reqId = ++membersReqSeqRef.current
    const dateQuery = selectedDateStr ? `?date=${encodeURIComponent(selectedDateStr)}` : ""
    setLoadingMembers(true)
    api
      .get(`${baseUrl}/member/getMembersForMeetingAttendance${dateQuery}`)
      .then(response => {
        if (reqId !== membersReqSeqRef.current) return
        const ids = response.data.memberIds || []
        const exemptSet = new Set((response.data.exemptMemberIds || []).map(Number))
        exemptMemberIdSetRef.current = exemptSet
        setExemptMemberIdSet(exemptSet)
        setMemberIds(ids)
        const idMap = {}
        ids.forEach(id => {
          idMap[id] = true // Mark valid member IDs
        })
        setMemberIdMap(idMap)
        setAttendance(ids.map(() => false)) // Initialize attendance only for valid IDs
        if (onMemberIdsLoaded) {
          onMemberIdsLoaded(ids, Array.from(exemptSet))
        }
      })
      .catch(error => {
        if (reqId !== membersReqSeqRef.current) return
        setMessage({ type: 'error', text: 'Failed to load member data' })
      })
      .finally(() => {
        if (reqId === membersReqSeqRef.current) {
          setLoadingMembers(false)
        }
      })
  }, [selectedDateStr])

  // Apply verified attendance imported from dual-sheet JSON reconciliation
  useEffect(() => {
    if (!importedAttendance || memberIds.length === 0) return

    const presentSet = new Set(importedAttendance.presentIds || [])
    setAttendance(memberIds.map(id => presentSet.has(id)))
    setReconciledMismatchIds(new Set(importedAttendance.mismatchIds || []))
    setMessage({
      type: 'success',
      text: `Verified attendance loaded (${presentSet.size} present, ${(importedAttendance.mismatchIds || []).length} mismatch(es) reviewed). Review and click "${existingMeeting ? 'Update Attendance' : 'Submit Attendance'}" to save.`,
    })
  }, [importedAttendance, memberIds])

  // Update fined member IDs when finedMembers changes
  useEffect(() => {
    const finedIds = new Set(finedMembers.map(member => member.member_id))
    setFinedMemberIds(finedIds)
  }, [finedMembers])

  // Fetch existing meeting data when date changes
  useEffect(() => {
    if (selectedDate && memberIds.length > 0) {
      fetchMeetingByDate(selectedDate.format("YYYY-MM-DD"))
    }
  }, [selectedDate, memberIds])

  const fetchMeetingByDate = async (date, { silentRefresh = false } = {}) => {
    const reqId = ++requestSeqRef.current
    if (!silentRefresh) {
      setIsFetching(true)
      setExistingMeeting(null)
      setAttendance(memberIds.map(() => false))
      setReconciledMismatchIds(new Set())
      setMessage({ type: '', text: '' })
      if (onMeetingLoadingStart) {
        onMeetingLoadingStart()
      }
    }
    
    try {
      const response = await api.get(`${baseUrl}/meeting/attendance/date?date=${date}`)
      if (reqId !== requestSeqRef.current) return
      const meetingData = response.data.meeting
      
      if (meetingData) {
        setExistingMeeting(meetingData)
        // Update attendance based on saved absents (non-exempt) and exemptPresents (exempt)
        const savedAbsentSet = new Set((meetingData.absents || []).map(Number))
        const savedExemptPresentSet = new Set((meetingData.exemptPresents || []).map(Number))
        const currentExemptSet = exemptMemberIdSetRef.current
        const updatedAttendance = memberIds.map(memberId => {
          const numId = Number(memberId)
          if (currentExemptSet.has(numId)) {
            return savedExemptPresentSet.has(numId)
          }
          return !savedAbsentSet.has(numId)
        })
        setAttendance(updatedAttendance)
        setMessage({ 
          type: 'info', 
          text: `Loaded existing meeting data for ${dayjs(meetingData.date).format('YYYY-MM-DD')}` 
        })
      } else {
        setExistingMeeting(null)
        // Reset attendance for new date
        setAttendance(memberIds.map(() => false))
        setMessage({ type: 'info', text: 'No existing meeting found for this date' })
      }
      
      // Notify parent component about meeting data change
      if (onMeetingDataChange) {
        await onMeetingDataChange(meetingData, dayjs(date))
      }
    } catch (error) {
      if (reqId !== requestSeqRef.current) return
      setExistingMeeting(null)
      setAttendance(memberIds.map(() => false))
      setMessage({ type: 'error', text: 'Failed to load meeting data' })
    } finally {
      if (reqId === requestSeqRef.current) {
        setIsFetching(false)
      }
    }
  }

  // Calculate total attendance (checked cells, including exempt members who attended)
  const totalAttendance = attendance.filter(value => value).length
  const exemptPresentCount = useMemo(
    () =>
      memberIds.filter(
        (id, index) => exemptMemberIdSet.has(Number(id)) && Boolean(attendance[index])
      ).length,
    [memberIds, exemptMemberIdSet, attendance]
  )

  // Detect whether current attendance differs from the saved meeting
  const hasAttendanceChanges = useMemo(() => {
    if (!existingMeeting) return true
    const savedAbsentSet = new Set((existingMeeting.absents || []).map(Number))
    const savedExemptPresentSet = new Set((existingMeeting.exemptPresents || []).map(Number))
    return memberIds.some((id, index) => {
      const numId = Number(id)
      const expected = exemptMemberIdSet.has(numId)
        ? savedExemptPresentSet.has(numId)
        : !savedAbsentSet.has(numId)
      return Boolean(attendance[index]) !== expected
    })
  }, [existingMeeting, memberIds, exemptMemberIdSet, attendance])

  // Toggle individual checkbox
  const handleToggle = index => {
    if (readOnly || index === undefined || index < 0) return
    const updatedAttendance = [...attendance]
    updatedAttendance[index] = !updatedAttendance[index]
    setAttendance(updatedAttendance)
    setMessage({ type: '', text: '' }) // Clear messages when user interacts
  }

  const handleQuickToggleSubmit = (e) => {
    e.preventDefault()
    if (readOnly || isLoading) return
    const parsedId = parseInt(quickMemberId.trim(), 10)
    if (!Number.isInteger(parsedId) || parsedId <= 0 || !memberIndexMap.has(parsedId)) {
      setQuickHint("වලංගු / සක්‍රීය සාමාජික අංකයක් ඇතුළත් කරන්න")
      return
    }
    handleToggle(memberIndexMap.get(parsedId))
    setQuickMemberId("")
    setQuickHint("")
    setHighlightedId(parsedId)
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current)
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedId(null)
    }, 1500)
    if (typeof document !== "undefined") {
      const cellEl = document.querySelector(`[data-member-cell="${parsedId}"]`)
      if (cellEl) {
        cellEl.scrollIntoView({ behavior: "smooth", block: "nearest" })
      }
    }
  }

  // Check all checkboxes (only for enabled cells)
  const handleCheckAll = () => {
    setAttendance(attendance.map((_, index) => memberIdMap[memberIds[index]]))
    setMessage({ type: '', text: '' })
  }

  // Uncheck all checkboxes
  const handleUncheckAll = () => {
    setAttendance(attendance.map(() => false)) // Uncheck all cells
    setMessage({ type: '', text: '' })
  }

  // Check all checkboxes in a specific printing column
  const handleCheckColumn = (startId, endId) => {
    setAttendance(prev => {
      const next = [...prev]
      memberIds.forEach((id, idx) => {
        if (id >= startId && id <= endId && memberIdMap[id]) {
          next[idx] = true
        }
      })
      return next
    })
    setMessage({ type: '', text: '' })
  }

  // Uncheck all checkboxes in a specific printing column
  const handleUncheckColumn = (startId, endId) => {
    setAttendance(prev => {
      const next = [...prev]
      memberIds.forEach((id, idx) => {
        if (id >= startId && id <= endId) {
          next[idx] = false
        }
      })
      return next
    })
    setMessage({ type: '', text: '' })
  }

  const handleSubmit = async () => {
    setIsLoading(true)
    setMessage({ type: '', text: '' })

    try {
      // Partition into absent non-exempt members (fineable) and present exempt members (no fines)
      const absentMemberIds = []
      const exemptPresentMemberIds = []
      const currentExemptSet = exemptMemberIdSetRef.current
      memberIds.forEach((id, index) => {
        const numId = Number(id)
        const isChecked = Boolean(attendance[index])
        if (currentExemptSet.has(numId)) {
          if (isChecked) exemptPresentMemberIds.push(numId)
        } else if (!isChecked) {
          absentMemberIds.push(numId)
        }
      })

      const wasExistingMeeting = Boolean(existingMeeting)

      // Pass absent non-exempt IDs, present exempt IDs, and date to saveAttendance
      const result = await saveAttendance({
        absentMemberIds,
        exemptPresentMemberIds,
        selectedDate,
      })
      
      const actionText = wasExistingMeeting ? 'updated' : 'saved'
      setMessage({ 
        type: 'success', 
        text: `Meeting attendance ${actionText} successfully!` 
      })
      
      // Refresh meeting & fines once using the returned meeting doc when available
      if (result?.meeting) {
        setExistingMeeting(result.meeting)
        if (onMeetingDataChange) {
          await onMeetingDataChange(result.meeting, selectedDate)
        }
      } else {
        await fetchMeetingByDate(selectedDate.format("YYYY-MM-DD"), { silentRefresh: true })
      }
      if (!wasExistingMeeting) {
        fetchMeetingDates(false)
      }
      
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save attendance' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleDateChange = (newDate) => {
    setSelectedDate(newDate)
    setMessage({ type: '', text: '' })
  }

  // Get background color based on member exemption / fine status
  const getCellBackgroundColor = (cell) => {
    if (!cell.isEnabled) {
      return "#e0e0e0" // Disabled / inactive color
    }

    // Exempt members (free / attendance-free / paid-free / exempt officers) — never fined
    if (cell.isExempt) {
      return cell.isChecked ? "#dcedc8" : "#e8eaf6"
    }
    
    // Check if member is fined (show with distinct color)
    if (finedMemberIds.has(cell.id)) {
      return cell.isChecked ? "#ffebcd" : "#8B0000" // Light orange for present fined, dark red for absent fined
    }
    
    // Normal active members
    return cell.isChecked ? "#e0fffa" : "#FF6600" // Present (light cyan) and Absent (orange)
  }

  // Generate cells based on maximum member ID, grouped by 28-member printing columns
  const maxMemberId = memberIds.length ? Math.max(...memberIds) : 0
  const totalCells = Math.max(COLUMN_SIZE, Math.ceil(maxMemberId / COLUMN_SIZE) * COLUMN_SIZE)
  
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const id = i + 1
    const idx = memberIndexMap.get(id)
    return {
      id,
      isEnabled: memberIdMap[id] || false,
      isExempt: exemptMemberIdSet.has(id),
      isChecked: idx !== undefined ? Boolean(attendance[idx]) : false,
    }
  })

  const columnChunks = Array.from(
    { length: Math.ceil(cells.length / COLUMN_SIZE) },
    (_, i) => {
      const chunkCells = cells.slice(i * COLUMN_SIZE, (i + 1) * COLUMN_SIZE)
      const startId = i * COLUMN_SIZE + 1
      const endId = (i + 1) * COLUMN_SIZE
      const activeMembers = chunkCells.filter(c => c.isEnabled)
      const presentMembers = activeMembers.filter(c => c.isChecked)
      const absentMembers = activeMembers.filter(c => !c.isExempt && !c.isChecked)
      return {
        colIndex: i + 1,
        startId,
        endId,
        cells: chunkCells,
        activeCount: activeMembers.length,
        presentCount: presentMembers.length,
        absentCount: absentMembers.length,
      }
    }
  )

  return (
    <Box sx={{ padding: 2 }}>
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          mb: 2.5,
          borderRadius: 2,
          bgcolor: "#f8fafc",
          borderColor: "#cbd5e1",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.25,
            flexWrap: "wrap",
            mb: 2,
          }}
        >
          <CalendarMonthIcon color="primary" />
          <Typography variant="h6" fontWeight={700}>
            {chartName}
          </Typography>
          {!isFetching && (
            existingMeeting ? (
              <Chip
                label={readOnly ? "වාර්තාගත රැස්වීමක්" : "සටහන් කළ රැස්වීමක් (සංස්කරණය)"}
                color="info"
                size="small"
              />
            ) : (
              !readOnly && (
                <Chip
                  label="නව මහා සභා දිනයක්"
                  color="success"
                  size="small"
                />
              )
            )
          )}
        </Box>
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          {!readOnly && (
            <Box sx={{ minWidth: { xs: "100%", sm: 260 } }}>
              <BasicDatePicker
                heading="පැමිණීම සලකුණු කරන දිනය"
                selectedDate={selectedDate}
                setSelectedDate={handleDateChange}
                size="small"
                fullWidth
                helperText="නව මහා සභාවක් සලකුණු කිරීමට දිනය තෝරන්න"
              />
            </Box>
          )}
          {!readOnly && meetingDates.length > 0 && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ alignSelf: "center", fontWeight: 600, py: { xs: 0, sm: 1 } }}
            >
              හෝ
            </Typography>
          )}
          {meetingDates.length > 0 && (
            <FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 260 } }}>
              <InputLabel id="marked-meeting-date-label">සටහන් කළ පසුගිය මහා සභා දිනය</InputLabel>
              <Select
                labelId="marked-meeting-date-label"
                label="සටහන් කළ පසුගිය මහා සභා දිනය"
                value={
                  selectedDate && meetingDates.includes(selectedDate.format("YYYY-MM-DD"))
                    ? selectedDate.format("YYYY-MM-DD")
                    : ""
                }
                renderValue={(val) => val}
                MenuProps={{ PaperProps: { sx: { maxHeight: 360 } } }}
                onChange={(e) => {
                  if (e.target.value) handleDateChange(dayjs(e.target.value))
                }}
              >
                {groupedMeetingDates.flatMap(([year, dates]) => {
                  const isExpanded = expandedYears.has(year)
                  return [
                    <ListSubheader
                      key={`year-${year}`}
                      sx={{
                        p: 0,
                        lineHeight: "normal",
                        bgcolor: "#f1f5f9",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <Box
                        role="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          toggleYear(year)
                        }}
                        sx={{
                          px: 2,
                          py: 1,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontWeight: "bold",
                          cursor: "pointer",
                          userSelect: "none",
                          "&:hover": { bgcolor: "#e2e8f0" },
                        }}
                      >
                        <span>{`${year} (${dates.length})`}</span>
                        {isExpanded ? (
                          <ExpandLessIcon fontSize="small" />
                        ) : (
                          <ExpandMoreIcon fontSize="small" />
                        )}
                      </Box>
                    </ListSubheader>,
                    ...(isExpanded
                      ? dates.map((d) => (
                          <MenuItem key={d} value={d} sx={{ pl: 3 }}>
                            {d}
                          </MenuItem>
                        ))
                      : dates
                          .filter((d) => d === selectedDateStr)
                          .map((d) => (
                            <MenuItem key={d} value={d} sx={{ display: "none" }}>
                              {d}
                            </MenuItem>
                          ))),
                  ]
                })}
              </Select>
              <FormHelperText>
                {readOnly
                  ? "නැරඹීමට පසුගිය මහා සභා දිනයක් තෝරන්න"
                  : "පෙර සටහන් කළ රැස්වීමක් බැලීමට / වෙනස් කිරීමට තෝරන්න"}
              </FormHelperText>
            </FormControl>
          )}
        </Box>
      </Paper>

      {afterDateSelector}

      {loadingMembers || isFetching ? (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 6, gap: 2 }}>
          <CircularProgress />
          <Typography color="text.secondary">
            පැමිණීම් තොරතුරු ලබා ගනිමින් පවතී...
          </Typography>
        </Box>
      ) : (
        <>
          {/* Status Messages */}
      {message.text && (
        <Box sx={{ marginBottom: 2 }}>
          <Alert severity={message.type} onClose={() => setMessage({ type: '', text: '' })}>
            {message.text}
          </Alert>
        </Box>
      )}

      {/* Meeting Status */}
      {existingMeeting && (
        <Box sx={{ marginBottom: 2, textAlign: 'center' }}>
          <Typography variant="body1" color="primary">
            {readOnly
              ? `මහා සභා පැමිණීමේ වාර්තාව: ${dayjs(existingMeeting.date).format('YYYY-MM-DD')}`
              : `Editing existing meeting from ${dayjs(existingMeeting.date).format('YYYY-MM-DD')}`}
          </Typography>
        </Box>
      )}

      {/* Total Attendance */}
      <Typography variant="h6" align="center" gutterBottom sx={{ fontWeight: 700 }}>
        Total Attendance: {totalAttendance} / {memberIds.length}
        {exemptPresentCount > 0 ? ` (නිදහස් පැමිණි: ${exemptPresentCount})` : ""}
      </Typography>

      {/* Status Color Legend */}
      <Box sx={{ mb: 2, p: 2, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
        <Typography variant="subtitle2" gutterBottom align="center">
          Member Status Color Guide
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e0fffa', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#FF6600', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#dcedc8', border: '1px solid #aaa', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Exempt / නිදහස්)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e8eaf6', border: '1px solid #aaa', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Exempt - No Fine)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#ffebcd', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#8B0000', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e0e0e0', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Inactive Member</Typography>
          </Box>
        </Box>
        <Typography variant="caption" display="block" align="center" sx={{ mt: 1, color: 'text.secondary' }}>
          Fined members are highlighted to show their current fine status for consecutive meeting absences.
        </Typography>
      </Box>

      {/* Arrangement Switcher & Check/Uncheck All Toolbar */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.5,
          marginBottom: 2,
        }}
      >
        <ToggleButtonGroup
          size="small"
          color="primary"
          exclusive
          value={layoutMode}
          onChange={handleLayoutModeChange}
        >
          <ToggleButton
            value="columns"
            sx={{ textTransform: "none", fontWeight: 600, px: 1.5 }}
          >
            <ColumnsViewIcon fontSize="small" sx={{ mr: 0.75 }} />
            මුද්‍රිත තීරු (28 බැගින්)
          </ToggleButton>
          <ToggleButton
            value="compact"
            sx={{ textTransform: "none", fontWeight: 600, px: 1.5 }}
          >
            <CompactGridIcon fontSize="small" sx={{ mr: 0.75 }} />
            සංයුක්ත ජාලය (මාර්ගගත)
          </ToggleButton>
        </ToggleButtonGroup>

        {!readOnly && (
          <Box sx={{ display: "flex", gap: 1.5 }}>
            <Button
              onClick={handleCheckAll}
              variant="contained"
              color="primary"
              disabled={isLoading}
            >
              Check All
            </Button>
            <Button
              onClick={handleUncheckAll}
              variant="outlined"
              color="secondary"
              disabled={isLoading}
            >
              Uncheck All
            </Button>
          </Box>
        )}
      </Box>

      {layoutMode === "columns" ? (
        /* Render groups matching 28-member printing columns */
        columnChunks.map(chunk => (
          <Paper
            key={chunk.colIndex}
            elevation={2}
            sx={{
              padding: 2,
              marginBottom: 2.5,
              borderRadius: 2,
              border: '1px solid #e0e0e0',
              backgroundColor: '#ffffff',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', md: 'row' },
                alignItems: { xs: 'stretch', md: 'flex-start' },
                gap: 2,
              }}
            >
              {/* Left-Side Column Attendance Summary Box */}
              <Box
                sx={{
                  minWidth: { xs: '100%', md: 175 },
                  maxWidth: { md: 195 },
                  backgroundColor: '#f8fafc',
                  border: '2px solid #1976d2',
                  borderRadius: 2,
                  padding: 1.5,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  boxShadow: '0 2px 8px rgba(25, 118, 210, 0.08)',
                  flexShrink: 0,
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#1565c0', textAlign: 'center' }}>
                  තීරුව {chunk.colIndex} ({chunk.startId} - {chunk.endId})
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.72rem', mb: 0.5 }}>
                  Printing Column {chunk.colIndex}
                </Typography>

                <Box
                  sx={{
                    backgroundColor: '#e8f5e9',
                    border: '1px solid #a5d6a7',
                    borderRadius: 1.5,
                    padding: '4px 10px',
                    textAlign: 'center',
                    width: '100%',
                    my: 0.5,
                  }}
                >
                  <Typography variant="caption" display="block" sx={{ color: '#2e7d32', fontWeight: 700, fontSize: '0.72rem' }}>
                    පැමිණීම (Present)
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: '#1b5e20', lineHeight: 1.2 }}>
                    {chunk.presentCount} <Typography component="span" variant="body2" sx={{ color: '#388e3c', fontWeight: 700 }}>/ {chunk.activeCount}</Typography>
                  </Typography>
                </Box>

                {chunk.absentCount > 0 && (
                  <Typography variant="caption" sx={{ color: '#d32f2f', fontWeight: 700, mt: 0.3 }}>
                    නොපැමිණි (Absent): {chunk.absentCount}
                  </Typography>
                )}

                {/* Quick toggle controls for column */}
                {!readOnly && (
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 1, width: '100%' }}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="primary"
                      onClick={() => handleCheckColumn(chunk.startId, chunk.endId)}
                      disabled={isLoading}
                      sx={{ fontSize: '0.65rem', py: 0.3, px: 0.5, flex: 1, minWidth: 0, fontWeight: 700 }}
                    >
                      Check
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="secondary"
                      onClick={() => handleUncheckColumn(chunk.startId, chunk.endId)}
                      disabled={isLoading}
                      sx={{ fontSize: '0.65rem', py: 0.3, px: 0.5, flex: 1, minWidth: 0 }}
                    >
                      Uncheck
                    </Button>
                  </Box>
                )}
              </Box>

              {/* Member Cells Grid (28 cells per block) */}
              <Box sx={{ flexGrow: 1 }}>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                    pb: 0.75,
                    mb: 1.25,
                    borderBottom: '1px solid #e2e8f0',
                  }}
                >
                  <CalendarMonthIcon fontSize="small" color="primary" />
                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                    මහා සභා දිනය: {selectedDate ? selectedDate.format('YYYY/MM/DD') : '-'}
                  </Typography>
                  <Chip
                    label={existingMeeting ? 'සටහන් කළ රැස්වීමක්' : 'නව රැස්වීමක්'}
                    color={existingMeeting ? 'info' : 'success'}
                    size="small"
                    variant="outlined"
                    sx={{ height: 22, fontSize: '0.72rem', fontWeight: 600 }}
                  />
                </Box>
                <Grid2 container spacing={1} justifyContent="flex-start">
                  {chunk.cells.map(cell => {
                    const isLastInCol = cell.id % COLUMN_SIZE === 0
                    const isReconciledMismatch = reconciledMismatchIds.has(cell.id)
                    return (
                      <Grid2 key={cell.id}>
                        <Box
                          sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            border: isReconciledMismatch
                              ? "2px dashed #9c27b0"
                              : isLastInCol
                              ? "2px solid #1976d2"
                              : "2px solid #ddd",
                            padding: 0.5,
                            width: 48,
                            height: 52,
                            justifyContent: "center",
                            borderRadius: "4px",
                            backgroundColor: getCellBackgroundColor(cell),
                            opacity: isLoading ? 0.6 : 1,
                            boxShadow: isLastInCol ? '0 0 4px rgba(25, 118, 210, 0.4)' : 'none'
                          }}
                        >
                          <Typography
                            variant="body2"
                            sx={{
                              marginBottom: 0.2,
                              fontWeight: isLastInCol ? 800 : 500,
                              fontSize: '0.8rem',
                              color: isLastInCol ? '#1565c0' : 'inherit'
                            }}
                          >
                            {cell.id}
                          </Typography>
                          <Checkbox
                            checked={cell.isChecked}
                            disabled={!cell.isEnabled || isLoading || readOnly}
                            onChange={() => handleToggle(memberIndexMap.get(cell.id))}
                            size="small"
                            color="primary"
                            sx={{ p: 0 }}
                          />
                        </Box>
                      </Grid2>
                    )
                  })}
                </Grid2>
              </Box>
            </Box>
          </Paper>
        ))
      ) : (
        /* Compact unified online marking grid */
        <Paper
          elevation={2}
          sx={{
            p: { xs: 1.25, sm: 2 },
            mb: 2.5,
            borderRadius: 2,
            border: "1px solid #e0e0e0",
            bgcolor: "#ffffff",
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.25,
              pb: 1.25,
              mb: 1.5,
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1,
              }}
            >
              <CalendarMonthIcon fontSize="small" color="primary" />
              <Typography variant="body2" sx={{ fontWeight: 700, color: "#1e293b" }}>
                මහා සභා දිනය: {selectedDate ? selectedDate.format("YYYY/MM/DD") : "-"}
              </Typography>
              <Chip
                label={existingMeeting ? "සටහන් කළ රැස්වීමක්" : "නව රැස්වීමක්"}
                color={existingMeeting ? "info" : "success"}
                size="small"
                variant="outlined"
                sx={{ height: 22, fontSize: "0.72rem", fontWeight: 600 }}
              />
              <Chip
                label={`පැමිණි: ${totalAttendance} / ${memberIds.length}`}
                color="success"
                size="small"
                sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700 }}
              />
            </Box>

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1,
              }}
            >
              {!readOnly && (
                <Box component="form" onSubmit={handleQuickToggleSubmit}>
                  <TextField
                    size="small"
                    type="number"
                    placeholder="අංකය (Enter)"
                    value={quickMemberId}
                    onChange={(e) => {
                      setQuickMemberId(e.target.value)
                      if (quickHint) setQuickHint("")
                    }}
                    disabled={isLoading}
                    inputProps={{ min: 1, "aria-label": "සාමාජික අංකය" }}
                    sx={{ width: 145 }}
                  />
                </Box>
              )}
              <Chip
                icon={<VisibilityOffIcon fontSize="small" />}
                label="අක්‍රීය සඟවන්න"
                clickable
                size="small"
                color={hideInactive ? "primary" : "default"}
                variant={hideInactive ? "filled" : "outlined"}
                onClick={() => setHideInactive((prev) => !prev)}
                sx={{ fontWeight: 600 }}
              />
            </Box>
          </Box>

          {quickHint && (
            <Typography
              variant="caption"
              color="warning.main"
              sx={{ display: "block", mb: 1, fontWeight: 600 }}
            >
              {quickHint}
            </Typography>
          )}

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "repeat(auto-fill, minmax(44px, 1fr))",
                sm: "repeat(auto-fill, minmax(50px, 1fr))",
              },
              gap: "4px",
            }}
          >
            {(hideInactive ? cells.filter((c) => c.isEnabled) : cells).map((cell) => {
              const isInteractive = cell.isEnabled && !isLoading && !readOnly
              const isAbsentFined =
                cell.isEnabled && !cell.isExempt && finedMemberIds.has(cell.id) && !cell.isChecked
              const isReconciledMismatch = reconciledMismatchIds.has(cell.id)
              const isHighlighted = highlightedId === cell.id

              return (
                <Box
                  key={cell.id}
                  data-member-cell={cell.id}
                  role="button"
                  tabIndex={isInteractive ? 0 : -1}
                  aria-pressed={cell.isChecked}
                  aria-disabled={!isInteractive}
                  onClick={() => {
                    if (isInteractive) handleToggle(memberIndexMap.get(cell.id))
                  }}
                  onKeyDown={(e) => {
                    if (isInteractive && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault()
                      handleToggle(memberIndexMap.get(cell.id))
                    }
                  }}
                  sx={{
                    height: { xs: 42, sm: 44 },
                    borderRadius: "5px",
                    userSelect: "none",
                    backgroundColor: getCellBackgroundColor(cell),
                    color: isAbsentFined
                      ? "#ffffff"
                      : !cell.isEnabled
                      ? "#9e9e9e"
                      : "#0f172a",
                    border: isHighlighted
                      ? "2px solid #2563eb"
                      : isReconciledMismatch
                      ? "2px dashed #9c27b0"
                      : cell.isChecked
                      ? "1.5px solid #15803d"
                      : "1px solid rgba(0,0,0,0.2)",
                    boxShadow: isHighlighted
                      ? "0 0 0 3px rgba(37, 99, 235, 0.35)"
                      : "none",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "2px",
                    cursor: isInteractive ? "pointer" : "default",
                    opacity: isLoading ? 0.6 : 1,
                    transition: "transform 0.08s ease, box-shadow 0.15s ease",
                    "&:active": isInteractive ? { transform: "scale(0.95)" } : undefined,
                  }}
                >
                  <Typography
                    component="span"
                    sx={{
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      lineHeight: 1.05,
                    }}
                  >
                    {cell.id}
                  </Typography>
                  {cell.isChecked ? (
                    <CheckCircleIcon sx={{ fontSize: 13, color: "#15803d" }} />
                  ) : cell.isEnabled ? (
                    <Box
                      sx={{
                        width: 11,
                        height: 11,
                        borderRadius: "2px",
                        border: isAbsentFined
                          ? "1.5px solid rgba(255,255,255,0.85)"
                          : "1.5px solid rgba(15,23,42,0.5)",
                      }}
                    />
                  ) : null}
                </Box>
              )
            })}
          </Box>
        </Paper>
      )}

      {/* Submit Button */}
      {!readOnly && (
        <Box sx={{ display: "flex", justifyContent: "center", marginTop: 2 }}>
          <Button 
            onClick={handleSubmit} 
            variant="contained" 
            color="success"
            disabled={isLoading || (Boolean(existingMeeting) && !hasAttendanceChanges)}
          >
            {isLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                Processing...
                <CircularProgress size={16} sx={{ color: 'white' }} />
              </Box>
            ) : (
              existingMeeting ? 'Update Attendance' : 'Submit Attendance'
            )}
          </Button>
        </Box>
      )}
        </>
      )}
    </Box>
  )
}

