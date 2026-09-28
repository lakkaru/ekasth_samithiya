import React, { useState, useEffect } from "react"
import { Box, Typography, Button, Checkbox, Paper, Grid2, CircularProgress, Chip } from "@mui/material"
import BasicDatePicker from "./basicDatePicker"

import dayjs from "dayjs"
import Axios from "axios"

import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

// const Axios = require("axios")
const baseUrl = process.env.GATSBY_API_BASE_URL

export default function FuneralAttChart({ chartName, saveAttendance, initialAbsents = [], loading = false, finedMembers = [] }) {
  const COLUMN_SIZE = 50 // 50 cells per printing column (2 columns per 100-member page)
  const [memberIds, setMemberIds] = useState([])
  const [membersWithStatus, setMembersWithStatus] = useState([])
  const [attendance, setAttendance] = useState([])
  const [memberIdMap, setMemberIdMap] = useState({}) // Map for quick lookup
  const [statusMap, setStatusMap] = useState({}) // Map for member statuses
  const [finedMemberIds, setFinedMemberIds] = useState(new Set())

  useEffect(() => {
    api.get(`${baseUrl}/member/getMemberIdsForFuneralAttendance`).then(
      response => {
        const ids = response.data.memberIds || []
        const membersWithStatusData = response.data.membersWithStatus || []
        
        setMemberIds(ids)
        setMembersWithStatus(membersWithStatusData)
        
        const idMap = {}
        const statusMap = {}
        
        ids.forEach(id => {
          idMap[id] = true // Mark valid member IDs
        })
        
        membersWithStatusData.forEach(member => {
          statusMap[member.member_id] = {
            status: member.status,
            showStatus: member.showStatus
          }
        })
        
        setMemberIdMap(idMap)
        setStatusMap(statusMap)
        
        // Initialize attendance based on initialAbsents
        const initialAttendance = ids.map(id => !initialAbsents.includes(id))
        setAttendance(initialAttendance)
      }
    )
  }, [])

  // Update attendance when initialAbsents changes
  useEffect(() => {
    if (memberIds.length > 0) {
      const updatedAttendance = memberIds.map(id => !initialAbsents.includes(id))
      setAttendance(updatedAttendance)
    }
  }, [initialAbsents, memberIds])

  // Update fined member IDs when finedMembers changes
  useEffect(() => {
    const finedIds = new Set(finedMembers.map(member => member.member_id))
    setFinedMemberIds(finedIds)
  }, [finedMembers])

  // Get background color based on member status
  const getCellBackgroundColor = (cell) => {
    if (!cell.isEnabled) {
      return "#e0e0e0" // Disabled color
    }
    
    // Check if member is fined (show with distinct color)
    if (finedMemberIds.has(cell.id)) {
      return cell.isChecked ? "#ffebcd" : "#8B0000" // Light orange for present fined, dark red for absent fined
    }
    
    // Check if member has special status that should be shown
    if (cell.memberStatus && cell.memberStatus.showStatus) {
      if (cell.memberStatus.status === 'attendance-free') {
        return "#fff3cd" // Light yellow for attendance-free
      } else if (cell.memberStatus.status === 'free') {
        return "#e6f3ff" // Light blue for free
      } else if (cell.memberStatus.status === 'paid-free') {
        return "#e0f7fa" // Light cyan for paid-free
      }
    }
    
    // Normal active members
    return cell.isChecked ? "#e0fffa" : "#FF6600" // Present and Absent colors
  }

  // Check if cell should be disabled (non-editable)
  const isCellDisabled = (cell) => {
    if (!cell.isEnabled) return true // Already disabled member
    
    // Disable cells for 'attendance-free', 'free', and 'paid-free' members
    if (cell.memberStatus && cell.memberStatus.showStatus) {
      return cell.memberStatus.status === 'attendance-free' || cell.memberStatus.status === 'free' || cell.memberStatus.status === 'paid-free'
    }
    
    return false // Active members are editable
  }

  // Calculate total attendance (checked cells)
  const totalAttendance = attendance.filter(value => value).length

  // Toggle individual checkbox
  const handleToggle = index => {
    const updatedAttendance = [...attendance]
    updatedAttendance[index] = !updatedAttendance[index]
    setAttendance(updatedAttendance)
  }

  // Check all checkboxes (only for enabled and editable cells)
  const handleCheckAll = () => {
    setAttendance(attendance.map((_, index) => {
      const memberId = memberIds[index];
      const memberStatus = statusMap[memberId];
      const isDisabled = memberStatus && memberStatus.showStatus && 
        (memberStatus.status === 'attendance-free' || memberStatus.status === 'free' || memberStatus.status === 'paid-free');
      
      return memberIdMap[memberId] && !isDisabled; // Only check enabled, non-disabled cells
    }));
  }

  // Uncheck all checkboxes (only for enabled and editable cells)
  const handleUncheckAll = () => {
    setAttendance(attendance.map((_, index) => {
      const memberId = memberIds[index];
      const memberStatus = statusMap[memberId];
      const isDisabled = memberStatus && memberStatus.showStatus && 
        (memberStatus.status === 'attendance-free' || memberStatus.status === 'free' || memberStatus.status === 'paid-free');
      
      return isDisabled ? attendance[index] : false; // Keep disabled cells unchanged, uncheck others
    }));
  }

  // Check all checkboxes in a specific 50-member printing column
  const handleCheckColumn = (startId, endId) => {
    setAttendance(prev => {
      const next = [...prev]
      memberIds.forEach((id, idx) => {
        if (id >= startId && id <= endId) {
          const memberStatus = statusMap[id]
          const isDisabled = memberStatus && memberStatus.showStatus && 
            (memberStatus.status === 'attendance-free' || memberStatus.status === 'free' || memberStatus.status === 'paid-free')
          if (memberIdMap[id] && !isDisabled) {
            next[idx] = true
          }
        }
      })
      return next
    })
  }

  // Uncheck all checkboxes in a specific 50-member printing column
  const handleUncheckColumn = (startId, endId) => {
    setAttendance(prev => {
      const next = [...prev]
      memberIds.forEach((id, idx) => {
        if (id >= startId && id <= endId) {
          const memberStatus = statusMap[id]
          const isDisabled = memberStatus && memberStatus.showStatus && 
            (memberStatus.status === 'attendance-free' || memberStatus.status === 'free' || memberStatus.status === 'paid-free')
          if (!isDisabled) {
            next[idx] = false
          }
        }
      })
      return next
    })
  }

  const handleSubmit = () => {
    const absentMemberIds = attendance
      .map((checked, index) => (!checked ? memberIds[index] : null))
      .filter(id => id !== null)

    saveAttendance({ absentMemberIds })
  }

  // Generate fine-tuned cells grouped into exact printing column ranges:
  // Col 1: 1 - 45 (Page 1, Col 1)
  // Col 2: 46 - 100 (Page 1, Col 2)
  // Col 3: 101 - 151 (Page 2, Col 1)
  // Col 4: 152 - 200 (Page 2, Col 2)
  // Col 5: 201 - 244 (Page 3, Col 1)
  // Col 6: 245 - 300+ (Page 3, Col 2)
  const getFuneralColumnRanges = (maxId) => {
    const baseRanges = [
      { startId: 1, endId: 45 },
      { startId: 46, endId: 100 },
      { startId: 101, endId: 151 },
      { startId: 152, endId: 200 },
      { startId: 201, endId: 244 },
      { startId: 245, endId: 300 }
    ]

    const ranges = [...baseRanges]
    let currentStart = 301
    while (currentStart <= maxId) {
      ranges.push({
        startId: currentStart,
        endId: currentStart + 49
      })
      currentStart += 50
    }
    return ranges
  }

  const maxMemberId = memberIds.length ? Math.max(...memberIds) : 0
  const funeralRanges = getFuneralColumnRanges(maxMemberId)
  const lastRange = funeralRanges[funeralRanges.length - 1]
  const totalCells = Math.max(lastRange ? lastRange.endId : 300, maxMemberId)

  const cells = Array.from({ length: totalCells }, (_, i) => ({
    id: i + 1,
    isEnabled: memberIdMap[i + 1] || false,
    isChecked: memberIdMap[i + 1]
      ? attendance[memberIds.indexOf(i + 1)]
      : false,
    memberStatus: statusMap[i + 1] || null,
  }))

  const columnChunks = funeralRanges
    .map((range, i) => {
      const chunkCells = cells.slice(range.startId - 1, range.endId)
      const activeMembers = chunkCells.filter(c => c.isEnabled && !isCellDisabled(c))
      const presentMembers = activeMembers.filter(c => c.isChecked)
      const absentMembers = activeMembers.filter(c => !c.isChecked)
      return {
        colIndex: i + 1,
        pageIndex: Math.floor(i / 2) + 1,
        pageColIndex: (i % 2) + 1,
        startId: range.startId,
        endId: range.endId,
        cells: chunkCells,
        activeCount: activeMembers.length,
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
            <Box sx={{ width: 20, height: 20, backgroundColor: '#ffebcd', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#8B0000', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#fff3cd', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Attendance-Free</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e6f3ff', border: '1px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Free</Typography>
          </Box>
        </Box>
        <Typography variant="caption" display="block" align="center" sx={{ mt: 1, color: 'text.secondary' }}>
          Note: Attendance-Free and Free members are non-editable and exempt from fines.<br/>
          Fined members are shown with special colors to indicate their current fine status.
        </Typography>
      </Box>

      {/* Buttons to check/uncheck all */}
      <Box sx={{ display: "flex", justifyContent: "center", marginBottom: 2 }}>
        <Button
          onClick={handleCheckAll}
          variant="contained"
          color="primary"
          sx={{ marginRight: 2 }}
        >
          Check All
        </Button>
        <Button onClick={handleUncheckAll} variant="outlined" color="secondary">
          Uncheck All
        </Button>
      </Box>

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
            </Box>

            {/* Member Cells Grid for this column */}
            <Box sx={{ flexGrow: 1 }}>
              <Grid2 container spacing={1} justifyContent="flex-start">
                {chunk.cells.map(cell => {
                  const isLastInCol = cell.id === chunk.endId
                  return (
                    <Grid2 key={cell.id}>
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          border: isLastInCol ? "2px solid #1976d2" : "2px solid #ddd",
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
                            color: isLastInCol ? '#1565c0' : 'inherit'
                          }}
                        >
                          {cell.id}
                        </Typography>
                        <Checkbox
                          checked={cell.isChecked}
                          disabled={!cell.isEnabled || isCellDisabled(cell)}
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
      <Box sx={{ textAlign: "center" }}>
        <Button
          variant="contained"
          color="primary"
          size="large"
          onClick={handleSubmit}
          disabled={loading}
          sx={{ 
            px: 4, 
            py: 1.5,
            fontSize: '1.1rem'
          }}
        >
          {loading ? <CircularProgress size={24} color="inherit" /> : "පැමිණීම සුරකින්න"}
        </Button>
      </Box>
    </Box>
  )
}
