import React, { useState, useEffect, useMemo } from "react"
import {
  Box,
  Typography,
  Button,
  Checkbox,
  Paper,
  Grid2,
  CircularProgress,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  IconButton,
  Alert
} from "@mui/material"
import { Edit as EditIcon, Settings as SettingsIcon, RotateLeft as RotateLeftIcon, Add as AddIcon, Delete as DeleteIcon } from "@mui/icons-material"

import dayjs from "dayjs"
import Axios from "axios"

import { navigate } from "gatsby"
import api from "../../utils/api"
import ConfirmDialog from "./ConfirmDialog"
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const DEFAULT_FUNERAL_RANGES = [
  { startId: 1, endId: 45 },
  { startId: 46, endId: 100 },
  { startId: 101, endId: 151 },
  { startId: 152, endId: 200 },
  { startId: 201, endId: 244 },
  { startId: 245, endId: 300 }
]

export default function FuneralAttChart({
  chartName,
  saveAttendance,
  initialAbsents = [],
  initialExemptPresents = [],
  deceasedArea = "",
  eventDate = null,
  loading = false,
  finedMembers = [],
  onMembersLoaded,
  importedAttendance = null,
  readOnly = false,
  hasExternalChanges = false,
}) {
  const [memberIds, setMemberIds] = useState([])
  const [membersWithStatus, setMembersWithStatus] = useState([])
  const [exemptMemberIdSet, setExemptMemberIdSet] = useState(() => new Set())
  const [attendance, setAttendance] = useState([])
  const [memberIdMap, setMemberIdMap] = useState({}) // Map for quick lookup
  const [statusMap, setStatusMap] = useState({}) // Map for member statuses
  const [finedMemberIds, setFinedMemberIds] = useState(new Set())
  const [importNotice, setImportNotice] = useState("")

  // Custom column ranges state with localStorage persistence
  const [customRanges, setCustomRanges] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("funeral_column_ranges")
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed) && parsed.length > 0) return parsed
        }
      } catch (e) {}
    }
    return DEFAULT_FUNERAL_RANGES
  })

  // Range editor dialog states
  const [isRangeDialogOpen, setIsRangeDialogOpen] = useState(false)
  const [editingRanges, setEditingRanges] = useState([])
  const [rangeError, setRangeError] = useState("")
  const [rangeDeleteIdx, setRangeDeleteIdx] = useState(null)

  const openRangeDialog = () => {
    setEditingRanges(JSON.parse(JSON.stringify(customRanges)))
    setRangeError("")
    setIsRangeDialogOpen(true)
  }

  const handleSaveRanges = () => {
    for (let i = 0; i < editingRanges.length; i++) {
      const r = editingRanges[i]
      const start = parseInt(r.startId, 10)
      const end = parseInt(r.endId, 10)
      if (isNaN(start) || isNaN(end) || start <= 0 || end <= 0) {
        setRangeError(`තීරුව ${i + 1} සඳහා වලංගු අංක ඇතුළත් කරන්න.`)
        return
      }
      if (start > end) {
        setRangeError(`තීරුව ${i + 1}: ආරම්භක අංකය (${start}) අවසාන අංකයට (${end}) වඩා වැඩි විය නොහැක.`)
        return
      }
    }
    const formatted = editingRanges.map(r => ({
      startId: parseInt(r.startId, 10),
      endId: parseInt(r.endId, 10)
    }))
    setCustomRanges(formatted)
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("funeral_column_ranges", JSON.stringify(formatted))
      } catch (e) {}
    }
    setIsRangeDialogOpen(false)
  }

  const handleResetRanges = () => {
    setCustomRanges(DEFAULT_FUNERAL_RANGES)
    setEditingRanges(JSON.parse(JSON.stringify(DEFAULT_FUNERAL_RANGES)))
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("funeral_column_ranges")
      } catch (e) {}
    }
    setRangeError("")
  }

  const handleAddRangeRow = () => {
    const last = editingRanges[editingRanges.length - 1]
    const nextStart = last ? parseInt(last.endId, 10) + 1 : 1
    const nextEnd = nextStart + 49
    setEditingRanges([...editingRanges, { startId: nextStart, endId: nextEnd }])
  }

  const handleDeleteRangeRow = (idx) => {
    if (editingRanges.length <= 1) return
    setEditingRanges(editingRanges.filter((_, i) => i !== idx))
  }

  const handleRangeInputChange = (idx, field, value) => {
    const next = [...editingRanges]
    next[idx] = { ...next[idx], [field]: value }
    setEditingRanges(next)
  }

  const eventDateStr =
    eventDate && dayjs(eventDate).isValid()
      ? dayjs(eventDate).format("YYYY-MM-DD")
      : ""

  useEffect(() => {
    const params = new URLSearchParams()
    if (deceasedArea) params.set("area", deceasedArea)
    if (eventDateStr) params.set("date", eventDateStr)
    const queryStr = params.toString() ? `?${params.toString()}` : ""
    api.get(`${baseUrl}/member/getMemberIdsForFuneralAttendance${queryStr}`).then(
      response => {
        const ids = response.data.memberIds || []
        const membersWithStatusData = response.data.membersWithStatus || []
        const exemptList = Array.isArray(response.data.exemptMemberIds)
          ? response.data.exemptMemberIds
          : membersWithStatusData
              .filter(member => member.isExempt || member.showStatus)
              .map(member => member.member_id)
        const exemptSet = new Set(exemptList.map(Number))
        
        setMemberIds(ids)
        setMembersWithStatus(membersWithStatusData)
        setExemptMemberIdSet(exemptSet)
        
        const idMap = {}
        const nextStatusMap = {}
        
        ids.forEach(id => {
          idMap[id] = true // Mark valid member IDs
        })
        
        membersWithStatusData.forEach(member => {
          const isExempt = Boolean(member.isExempt ?? member.showStatus)
          nextStatusMap[member.member_id] = {
            status: member.status,
            showStatus: Boolean(member.showStatus),
            isExempt,
            isOfficer: Boolean(member.isOfficer),
          }
        })
        
        setMemberIdMap(idMap)
        setStatusMap(nextStatusMap)
        
        // Initialize attendance: regular from initialAbsents, exempt from initialExemptPresents (default unchecked)
        const absentSet = new Set((initialAbsents || []).map(Number))
        const exemptPresentSet = new Set((initialExemptPresents || []).map(Number))
        const initialAttendance = ids.map(id => {
          const numId = Number(id)
          if (exemptSet.has(numId)) {
            return exemptPresentSet.has(numId)
          }
          return !absentSet.has(numId)
        })
        setAttendance(initialAttendance)
      }
    )
  }, [deceasedArea, eventDateStr])

  // Update attendance when initialAbsents, initialExemptPresents, or member list changes
  useEffect(() => {
    if (memberIds.length > 0) {
      const absentSet = new Set((initialAbsents || []).map(Number))
      const exemptPresentSet = new Set((initialExemptPresents || []).map(Number))
      const updatedAttendance = memberIds.map(id => {
        const numId = Number(id)
        if (exemptMemberIdSet.has(numId)) {
          return exemptPresentSet.has(numId)
        }
        return !absentSet.has(numId)
      })
      setAttendance(updatedAttendance)
      setImportNotice("")
    }
  }, [initialAbsents, initialExemptPresents, memberIds, exemptMemberIdSet])

  // Notify parent about loaded members and active column ranges
  useEffect(() => {
    if (onMembersLoaded && memberIds.length > 0) {
      const maxId = Math.max(...memberIds)
      onMembersLoaded({
        memberIds,
        membersWithStatus,
        columnRanges: getFuneralColumnRanges(maxId),
      })
    }
  }, [memberIds, membersWithStatus, customRanges])

  // Apply imported attendance from NotebookLM JSON verifier (includes exempt members)
  useEffect(() => {
    if (!importedAttendance || memberIds.length === 0) return

    const presentSet = new Set((importedAttendance.presentIds || []).map(Number))
    setAttendance(memberIds.map(id => presentSet.has(Number(id))))
    const summary = importedAttendance.summary || {}
    setImportNotice(
      `Imported funeral attendance loaded (${summary.presentCount ?? presentSet.size} present, ${summary.absentCount ?? 0} absent). Review and click "පැමිණීම සුරකින්න" to save.`
    )
  }, [importedAttendance, memberIds])

  // Update fined member IDs when finedMembers changes
  useEffect(() => {
    const finedIds = new Set(finedMembers.map(member => member.member_id))
    setFinedMemberIds(finedIds)
  }, [finedMembers])

  const getExemptBorderColor = (cell) => {
    if (cell.memberStatus?.isOfficer) return "#4caf50"
    switch (cell.memberStatus?.status) {
      case 'free':
        return "#2196f3"
      case 'attendance-free':
        return "#ff9800"
      case 'paid-free':
        return "#0288d1"
      case 'funeral-free':
        return "#7b1fa2"
      default:
        return "#3949ab"
    }
  }

  // Get background color based on member status
  const getCellBackgroundColor = (cell) => {
    if (!cell.isEnabled) {
      return "#e0e0e0" // Disabled color
    }
    
    // Check if member is fined (show with distinct color)
    if (finedMemberIds.has(cell.id)) {
      return cell.isChecked ? "#ffebcd" : "#8B0000" // Light orange for present fined, dark red for absent fined
    }
    
    // Exempt members are markable: light green when present, light indigo when absent (no fine)
    if (cell.isExempt) {
      return cell.isChecked ? "#dcedc8" : "#e8eaf6"
    }
    
    // Normal active members
    return cell.isChecked ? "#e0fffa" : "#FF6600" // Present and Absent colors
  }

  // Only inactive / non-existent cells are disabled; exempt members are editable without fines
  const isCellDisabled = (cell) => !cell.isEnabled

  // Calculate total attendance (checked cells, including exempt attendees)
  const totalAttendance = attendance.filter(value => value).length
  const exemptPresentCount = memberIds.filter(
    (id, index) => exemptMemberIdSet.has(Number(id)) && Boolean(attendance[index])
  ).length

  // Toggle individual checkbox
  const handleToggle = index => {
    if (readOnly) return
    const updatedAttendance = [...attendance]
    updatedAttendance[index] = !updatedAttendance[index]
    setAttendance(updatedAttendance)
  }

  const baselineAttendance = useMemo(() => {
    if (memberIds.length === 0) return []
    const absentSet = new Set((initialAbsents || []).map(Number))
    const exemptPresentSet = new Set((initialExemptPresents || []).map(Number))
    return memberIds.map(id => {
      const numId = Number(id)
      if (exemptMemberIdSet.has(numId)) {
        return exemptPresentSet.has(numId)
      }
      return !absentSet.has(numId)
    })
  }, [memberIds, exemptMemberIdSet, initialAbsents, initialExemptPresents])

  const hasAttendanceChanges =
    memberIds.length > 0 &&
    attendance.length === baselineAttendance.length &&
    attendance.some((val, idx) => val !== baselineAttendance[idx])

  // Check all checkboxes (regular active members only; leaves exempt members unchanged)
  const handleCheckAll = () => {
    setAttendance(prev =>
      prev.map((current, index) => {
        const memberId = memberIds[index]
        if (!memberIdMap[memberId]) return false
        if (exemptMemberIdSet.has(Number(memberId))) return current
        return true
      })
    )
  }

  // Uncheck all checkboxes (clears both regular and exempt active members)
  const handleUncheckAll = () => {
    setAttendance(attendance.map(() => false))
  }

  // Check all checkboxes in a specific printing column (regular members only)
  const handleCheckColumn = (startId, endId) => {
    setAttendance(prev => {
      const next = [...prev]
      memberIds.forEach((id, idx) => {
        if (id >= startId && id <= endId && memberIdMap[id] && !exemptMemberIdSet.has(Number(id))) {
          next[idx] = true
        }
      })
      return next
    })
  }

  // Uncheck all checkboxes in a specific printing column (both regular and exempt)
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
  }

  const handleSubmit = () => {
    const absentMemberIds = []
    const exemptPresentMemberIds = []

    attendance.forEach((checked, index) => {
      const memberId = memberIds[index]
      if (!memberIdMap[memberId]) return
      if (exemptMemberIdSet.has(Number(memberId))) {
        if (checked) exemptPresentMemberIds.push(memberId)
      } else if (!checked) {
        absentMemberIds.push(memberId)
      }
    })

    setImportNotice("")
    saveAttendance({ absentMemberIds, exemptPresentMemberIds })
  }

  // Generate fine-tuned cells grouped into exact printing column ranges
  const getFuneralColumnRanges = (maxId) => {
    const ranges = customRanges.map(r => ({ ...r }))
    if (!ranges.length) return DEFAULT_FUNERAL_RANGES

    const highestConfiguredEnd = Math.max(...ranges.map(r => r.endId))
    if (maxId > highestConfiguredEnd) {
      let currentStart = highestConfiguredEnd + 1
      while (currentStart <= maxId) {
        ranges.push({
          startId: currentStart,
          endId: currentStart + 49
        })
        currentStart += 50
      }
    }
    return ranges
  }

  const maxMemberId = memberIds.length ? Math.max(...memberIds) : 0
  const funeralRanges = getFuneralColumnRanges(maxMemberId)
  const lastRange = funeralRanges[funeralRanges.length - 1]
  const totalCells = Math.max(lastRange ? lastRange.endId : 300, maxMemberId)

  const cells = Array.from({ length: totalCells }, (_, i) => {
    const cellId = i + 1
    const isEnabled = Boolean(memberIdMap[cellId])
    const memberIndex = isEnabled ? memberIds.indexOf(cellId) : -1
    const memberStatus = statusMap[cellId] || null
    const isExempt = isEnabled && exemptMemberIdSet.has(cellId)
    return {
      id: cellId,
      isEnabled,
      isExempt,
      isChecked: memberIndex >= 0 ? Boolean(attendance[memberIndex]) : false,
      memberStatus,
    }
  })

  const columnChunks = funeralRanges
    .map((range, i) => {
      const chunkCells = cells.slice(range.startId - 1, range.endId)
      const allActive = chunkCells.filter(c => c.isEnabled)
      const presentMembers = allActive.filter(c => c.isChecked)
      const absentMembers = allActive.filter(c => !c.isExempt && !c.isChecked)
      return {
        colIndex: i + 1,
        pageIndex: Math.floor(i / 2) + 1,
        pageColIndex: (i % 2) + 1,
        startId: range.startId,
        endId: range.endId,
        cells: chunkCells,
        activeCount: allActive.length,
        presentCount: presentMembers.length,
        absentCount: absentMembers.length,
      }
    })
    .filter(chunk => chunk.cells.length > 0)

  return (
    <Box sx={{ padding: 2 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "end",
          justifyContent: "center",
          gap: 4,
        }}
      >
        <Typography variant="h5" align="center" gutterBottom>
          {chartName}
        </Typography>
      </Box>

      {/* Total Attendance */}
      <Typography variant="h6" align="center" gutterBottom sx={{ fontWeight: 700 }}>
        Total Attendance: {totalAttendance} / {memberIds.length}
        {exemptPresentCount > 0 ? ` (නිදහස්: ${exemptPresentCount})` : ""}
      </Typography>

      {importNotice && (
        <Alert severity="success" onClose={() => setImportNotice("")} sx={{ mb: 2 }}>
          {importNotice}
        </Alert>
      )}

      {/* Status Color Legend */}
      <Box sx={{ mb: 2, p: 2, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
        <Typography variant="subtitle2" gutterBottom align="center">
          Member Status Color Guide
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e0fffa', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Regular)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#FF6600', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Regular)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#ffebcd', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#8B0000', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#dcedc8', border: '2px solid #4caf50', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Exempt / නිදහස්)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e8eaf6', border: '2px solid #3949ab', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Exempt - No Fine)</Typography>
          </Box>
        </Box>
        <Typography variant="caption" display="block" align="center" sx={{ mt: 1, color: 'text.secondary' }}>
          Note: Exempt members can be marked for attendance count and are never fined for absence.<br/>
          Fined members are shown with special colors to indicate their current fine status.
        </Typography>
      </Box>

      {/* Buttons to check/uncheck all and edit column ranges */}
      {!readOnly && (
        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 2, marginBottom: 2, flexWrap: "wrap" }}>
          <Button
            onClick={handleCheckAll}
            variant="contained"
            color="primary"
            disabled={loading}
          >
            Check All
          </Button>
          <Button onClick={handleUncheckAll} variant="outlined" color="secondary" disabled={loading}>
            Uncheck All
          </Button>
          <Button
            onClick={openRangeDialog}
            variant="outlined"
            color="info"
            startIcon={<SettingsIcon />}
            sx={{ fontWeight: 600 }}
          >
            තීරු සීමා වෙනස් කරන්න (Edit Ranges)
          </Button>
        </Box>
      )}

      {/* Render groups matching fine-tuned funeral printing columns */}
      {columnChunks.map(chunk => (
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
              alignItems: { xs: 'stretch', md: 'center' },
              gap: 2,
            }}
          >
            {/* Left-Side Column Attendance Summary Box */}
            <Box
              sx={{
                minWidth: { xs: '100%', md: 180 },
                maxWidth: { md: 200 },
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
                position: 'relative'
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, width: '100%' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#1565c0', textAlign: 'center' }}>
                  තීරුව {chunk.colIndex} ({chunk.startId} - {chunk.endId})
                </Typography>
                {!readOnly && (
                  <IconButton size="small" onClick={openRangeDialog} title="Edit Range Numbers" sx={{ p: 0.3, color: '#1976d2' }}>
                    <EditIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                )}
              </Box>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.72rem', mb: 0.5 }}>
                Page {chunk.pageIndex} - Column {chunk.pageColIndex}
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
                    disabled={loading}
                    sx={{ fontSize: '0.65rem', py: 0.3, px: 0.5, flex: 1, minWidth: 0, fontWeight: 700 }}
                  >
                    Check
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="secondary"
                    onClick={() => handleUncheckColumn(chunk.startId, chunk.endId)}
                    disabled={loading}
                    sx={{ fontSize: '0.65rem', py: 0.3, px: 0.5, flex: 1, minWidth: 0 }}
                  >
                    Uncheck
                  </Button>
                </Box>
              )}
            </Box>

            {/* Member Cells Grid for this column */}
            <Box sx={{ flexGrow: 1 }}>
              <Grid2 container spacing={1} justifyContent="flex-start">
                {chunk.cells.map(cell => {
                  const isLastInCol = cell.id === chunk.endId
                  const borderColor = isLastInCol
                    ? "#1976d2"
                    : cell.isExempt
                      ? getExemptBorderColor(cell)
                      : "#ddd"
                  const labelColor = isLastInCol
                    ? "#1565c0"
                    : cell.isExempt
                      ? (cell.isChecked ? "#1b5e20" : "#3949ab")
                      : "inherit"
                  return (
                    <Grid2 key={cell.id}>
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          border: `2px solid ${borderColor}`,
                          padding: 0.5,
                          width: 48,
                          height: 52,
                          justifyContent: "center",
                          borderRadius: "4px",
                          backgroundColor: getCellBackgroundColor(cell),
                          boxShadow: isLastInCol ? '0 0 4px rgba(25, 118, 210, 0.4)' : 'none'
                        }}
                      >
                        <Typography
                          variant="body2"
                          sx={{
                            marginBottom: 0.2,
                            fontWeight: isLastInCol ? 800 : 500,
                            fontSize: '0.8rem',
                            color: labelColor
                          }}
                        >
                          {cell.id}
                        </Typography>
                        <Checkbox
                          checked={cell.isChecked}
                          disabled={!cell.isEnabled || isCellDisabled(cell) || readOnly}
                          onChange={() => {
                            if (!isCellDisabled(cell)) {
                              handleToggle(memberIds.indexOf(cell.id));
                            }
                          }}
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
      ))}

      {/* Submit Button */}
      {!readOnly && (
        <Box sx={{ textAlign: "center" }}>
          <Button
            variant="contained"
            color="primary"
            size="large"
            onClick={handleSubmit}
            disabled={loading || (!hasAttendanceChanges && !hasExternalChanges)}
            sx={{ 
              px: 4, 
              py: 1.5,
              fontSize: '1.1rem'
            }}
          >
            {loading ? <CircularProgress size={24} color="inherit" /> : "පැමිණීම සුරකින්න"}
          </Button>
        </Box>
      )}

      {/* Column Ranges Editor Dialog */}
      <Dialog
        open={isRangeDialogOpen}
        onClose={() => setIsRangeDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>තීරු සීමා අංක වෙනස් කිරීම (Edit Column Ranges)</span>
          <Button
            size="small"
            color="warning"
            startIcon={<RotateLeftIcon />}
            onClick={handleResetRanges}
          >
            Reset
          </Button>
        </DialogTitle>

        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            නව සාමාජිකයන් එකතු වීමත් සමඟ මුද්‍රණ තීරුවල ආරම්භක සහ අවසාන සාමාජික අංක වෙනස් කළ හැක.
          </Typography>

          {rangeError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {rangeError}
            </Alert>
          )}

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {editingRanges.map((range, idx) => (
              <Box
                key={idx}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  p: 1,
                  backgroundColor: '#f9fafb',
                  borderRadius: 1,
                  border: '1px solid #e5e7eb'
                }}
              >
                <Typography variant="subtitle2" sx={{ width: 90, fontWeight: 700 }}>
                  තීරුව {idx + 1}
                </Typography>
                <TextField
                  label="Start ID"
                  type="number"
                  size="small"
                  value={range.startId}
                  onChange={(e) => handleRangeInputChange(idx, 'startId', e.target.value)}
                  sx={{ width: 100 }}
                />
                <Typography variant="body2">-</Typography>
                <TextField
                  label="End ID"
                  type="number"
                  size="small"
                  value={range.endId}
                  onChange={(e) => handleRangeInputChange(idx, 'endId', e.target.value)}
                  sx={{ width: 100 }}
                />
                {editingRanges.length > 1 && (
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() => setRangeDeleteIdx(idx)}
                    title="Delete column range"
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                )}
              </Box>
            ))}

            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddRangeRow}
              sx={{ mt: 1, alignSelf: 'flex-start' }}
            >
              තීරුවක් එකතු කරන්න (Add Column)
            </Button>
          </Box>
        </DialogContent>

        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setIsRangeDialogOpen(false)} color="inherit">
            අවලංගු කරන්න (Cancel)
          </Button>
          <Button onClick={handleSaveRanges} variant="contained" color="primary">
            සුරකින්න (Save Ranges)
          </Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={rangeDeleteIdx !== null}
        title="තීරු සීමාව ඉවත් කිරීම"
        message={
          rangeDeleteIdx !== null && editingRanges[rangeDeleteIdx]
            ? `තීරුව ${rangeDeleteIdx + 1} (${editingRanges[rangeDeleteIdx].startId}–${editingRanges[rangeDeleteIdx].endId}) ඉවත් කරන්නද?`
            : "මෙම තීරු සීමාව ඉවත් කරන්නද?"
        }
        onClose={() => setRangeDeleteIdx(null)}
        onConfirm={() => {
          if (rangeDeleteIdx !== null) {
            handleDeleteRangeRow(rangeDeleteIdx)
          }
          setRangeDeleteIdx(null)
        }}
      />
    </Box>
  )
}

