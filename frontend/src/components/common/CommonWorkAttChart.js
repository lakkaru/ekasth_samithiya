import React, { useState, useEffect, useMemo } from "react"
import { Box, Typography, Button, Checkbox, Paper, Grid2, CircularProgress, Alert } from "@mui/material"

import dayjs from "dayjs"
import api from "../../utils/api"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function CommonWorkAttChart({ 
  chartName, 
  saveAttendance, 
  initialAbsents = [], 
  initialExemptPresents = [],
  eventDate = null,
  loading = false,
  onMembersLoaded,
  importedAttendance = null,
  readOnly = false,
  hasExternalChanges = false,
  allowInitialSave = false,
}) {
  const chunkSize = 100 // Define 100 cells per group
  const [memberIds, setMemberIds] = useState([])
  const [membersData, setMembersData] = useState([]) // Store complete member data with status
  const [attendance, setAttendance] = useState([])
  const [memberIdMap, setMemberIdMap] = useState({}) // Map for quick lookup
  const [commonWorkExemptStatuses, setCommonWorkExemptStatuses] = useState([])
  const [importNotice, setImportNotice] = useState("")

  const isExemptInfo = (memberInfo) => {
    if (!memberInfo) return false
    if (memberInfo.isCommonWorkExempt !== undefined) {
      return Boolean(memberInfo.isCommonWorkExempt)
    }
    return commonWorkExemptStatuses.includes(memberInfo.status) || Boolean(memberInfo.isOfficer)
  }

  const eventDateStr =
    eventDate && dayjs(eventDate).isValid()
      ? dayjs(eventDate).format("YYYY-MM-DD")
      : ""

  useEffect(() => {
    const dateQuery = eventDateStr ? `?date=${encodeURIComponent(eventDateStr)}` : ""
    // Get members for common work with status information as of the event date
    api.get(`${baseUrl}/member/getMembersForCommonWorkDocument${dateQuery}`).then(
      response => {
        const allMembers = response.data.members || []
        const exemptStatuses = response.data.exemptions?.commonWorkExemptStatuses || []
        setCommonWorkExemptStatuses(exemptStatuses)
        setMembersData(allMembers)
        
        // Get all member IDs (including special status ones)
        const ids = allMembers.map(member => member.member_id)
        setMemberIds(ids)
        
        const idMap = {}
        allMembers.forEach(member => {
          const isOfficerFlag = Boolean(member.isCommonWorkOfficer ?? member.isOfficer)
          const isExemptFlag = member.isCommonWorkExempt !== undefined
            ? Boolean(member.isCommonWorkExempt)
            : (exemptStatuses.includes(member.status) || isOfficerFlag)
          idMap[member.member_id] = {
            exists: true,
            status: member.status || 'active',
            isOfficer: isOfficerFlag,
            isCommonWorkOfficer: isOfficerFlag,
            isCommonWorkExempt: isExemptFlag,
            isDeactivated: member.isDeactivated || false,
            isDeceased: member.isDeceased || false
          }
        })
        
        setMemberIdMap(idMap)
        
        // Initialize attendance based on initialAbsents, initialExemptPresents, and member status
        const absentSet = new Set((initialAbsents || []).map(Number))
        const exemptPresentSet = new Set((initialExemptPresents || []).map(Number))
        const initialAttendance = ids.map(id => {
          const memberInfo = idMap[id]
          if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased) {
            return false // Inactive members are absent
          }
          // Exempt members default to unchecked (or loaded from initialExemptPresents)
          if (memberInfo.isCommonWorkExempt) {
            return exemptPresentSet.has(Number(id))
          }
          // Regular members based on initialAbsents
          return !absentSet.has(Number(id))
        })
        setAttendance(initialAttendance)
      }
    ).catch(error => {
      // Error fetching member IDs for common work
    })
  }, [eventDateStr])

  // Update attendance when initialAbsents or initialExemptPresents changes
  useEffect(() => {
    if (memberIds.length > 0 && Object.keys(memberIdMap).length > 0) {
      const absentSet = new Set((initialAbsents || []).map(Number))
      const exemptPresentSet = new Set((initialExemptPresents || []).map(Number))
      const updatedAttendance = memberIds.map(id => {
        const memberInfo = memberIdMap[id]
        if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased) {
          return false // Inactive members are absent
        }
        // Exempt members based on initialExemptPresents (default unchecked)
        if (isExemptInfo(memberInfo)) {
          return exemptPresentSet.has(Number(id))
        }
        // Regular members based on initialAbsents
        return !absentSet.has(Number(id))
      })
      setAttendance(updatedAttendance)
      setImportNotice("")
    }
  }, [initialAbsents, initialExemptPresents, memberIds, memberIdMap])

  // Notify parent of strictly active members (matching printed sheet 1:1)
  useEffect(() => {
    if (!onMembersLoaded || memberIds.length === 0 || Object.keys(memberIdMap).length === 0) return
    const activeMemberIds = memberIds
      .filter((id) => {
        const info = memberIdMap[id]
        return info && !info.isDeactivated && !info.isDeceased
      })
      .map(Number)
      .sort((a, b) => a - b)
    const exemptMemberIds = activeMemberIds.filter((id) => isExemptInfo(memberIdMap[id]))
    onMembersLoaded({ activeMemberIds, exemptMemberIds })
  }, [memberIds, memberIdMap, commonWorkExemptStatuses])

  // Apply scanned attendance from offline camera OMR scanner
  useEffect(() => {
    if (!importedAttendance || memberIds.length === 0 || Object.keys(memberIdMap).length === 0) return
    const presentSet = new Set((importedAttendance.presentIds || []).map(Number))
    const nextAttendance = memberIds.map((id) => {
      const info = memberIdMap[id]
      if (!info || info.isDeactivated || info.isDeceased) return false
      return presentSet.has(Number(id))
    })
    setAttendance(nextAttendance)
    const summary = importedAttendance.summary || {}
    setImportNotice(
      `Scanned attendance loaded (${summary.presentCount ?? presentSet.size} present, ${summary.absentCount ?? 0} absent). Review and click "පැමිණීම සුරකින්න" to save.`
    )
  }, [importedAttendance, memberIds, memberIdMap])

  // Calculate total attendance (checked cells for eligible members, including exempt attendees)
  const eligibleMembersCount = memberIds.filter(id => {
    const memberInfo = memberIdMap[id]
    return memberInfo && !memberInfo.isDeactivated && !memberInfo.isDeceased
  }).length
  
  const totalAttendance = attendance.filter((value, index) => {
    const memberInfo = memberIdMap[memberIds[index]]
    return value && memberInfo && !memberInfo.isDeactivated && !memberInfo.isDeceased
  }).length

  const exemptPresentCount = attendance.filter((value, index) => {
    const memberInfo = memberIdMap[memberIds[index]]
    return value && memberInfo && !memberInfo.isDeactivated && !memberInfo.isDeceased && isExemptInfo(memberInfo)
  }).length

  // Toggle individual checkbox (for any active member, including exempt members)
  const handleToggle = index => {
    if (readOnly) return
    const memberId = memberIds[index]
    const memberInfo = memberIdMap[memberId]
    
    // Don't allow toggle for inactive members
    if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased) {
      return
    }
    
    const updatedAttendance = [...attendance]
    updatedAttendance[index] = !updatedAttendance[index]
    setAttendance(updatedAttendance)
  }

  const baselineAttendance = useMemo(() => {
    if (memberIds.length === 0 || Object.keys(memberIdMap).length === 0) return []
    const absentSet = new Set((initialAbsents || []).map(Number))
    const exemptPresentSet = new Set((initialExemptPresents || []).map(Number))
    return memberIds.map(id => {
      const memberInfo = memberIdMap[id]
      if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased) {
        return false
      }
      if (isExemptInfo(memberInfo)) {
        return exemptPresentSet.has(Number(id))
      }
      return !absentSet.has(Number(id))
    })
  }, [memberIds, memberIdMap, initialAbsents, initialExemptPresents, commonWorkExemptStatuses])

  const hasAttendanceChanges =
    memberIds.length > 0 &&
    attendance.length === baselineAttendance.length &&
    attendance.some((val, idx) => val !== baselineAttendance[idx])

  // Check all checkboxes (only for eligible regular members)
  const handleCheckAll = () => {
    const updatedAttendance = attendance.map((current, index) => {
      const memberId = memberIds[index]
      const memberInfo = memberIdMap[memberId]
      
      // Keep current state for special status/exempt members, set to true for regular members
      if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased || isExemptInfo(memberInfo)) {
        return current
      }
      return true
    })
    setAttendance(updatedAttendance)
  }

  // Uncheck all checkboxes (clears both regular and exempt active members)
  const handleUncheckAll = () => {
    const updatedAttendance = attendance.map((current, index) => {
      const memberId = memberIds[index]
      const memberInfo = memberIdMap[memberId]
      
      if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased) {
        return false
      }
      return false
    })
    setAttendance(updatedAttendance)
  }

  const handleSubmit = () => {
    const absentMemberIds = []
    const exemptPresentMemberIds = []

    attendance.forEach((checked, index) => {
      const memberId = memberIds[index]
      const memberInfo = memberIdMap[memberId]
      if (!memberInfo || memberInfo.isDeactivated || memberInfo.isDeceased) {
        return
      }
      if (isExemptInfo(memberInfo)) {
        if (checked) {
          exemptPresentMemberIds.push(memberId)
        }
      } else if (!checked) {
        absentMemberIds.push(memberId)
      }
    })

    // Pass fineable absent member IDs and exempt present member IDs separately
    saveAttendance({ absentMemberIds, exemptPresentMemberIds })
  }

  // Generate cells per group with proper status handling
  const totalCells = memberIds.length > 0 ? Math.ceil(Math.max(...memberIds) / chunkSize) * chunkSize : 0
  
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const cellId = i + 1
    const memberInfo = memberIdMap[cellId]
    const memberIndex = memberIds.indexOf(cellId)
    
    let cellStatus = 'inactive' // Default for non-members
    let isEnabled = false
    let isChecked = false
    let isExempt = false
    
    if (memberInfo) {
      if (memberInfo.isDeactivated) {
        cellStatus = 'deactivated'
      } else if (memberInfo.isDeceased) {
        cellStatus = 'deceased'
      } else if (isExemptInfo(memberInfo)) {
        cellStatus = commonWorkExemptStatuses.includes(memberInfo.status)
          ? memberInfo.status
          : 'officer'
        isExempt = true
        isEnabled = true // Markable without fines
        isChecked = memberIndex >= 0 ? Boolean(attendance[memberIndex]) : false
      } else {
        cellStatus = 'regular'
        isEnabled = true
        isChecked = memberIndex >= 0 ? Boolean(attendance[memberIndex]) : false
      }
    }
    
    return {
      id: cellId,
      status: cellStatus,
      isExempt: isExempt,
      isEnabled: isEnabled,
      isChecked: isChecked,
    }
  })

  const chunks = Array.from(
    { length: Math.ceil(cells.length / chunkSize) },
    (_, i) => cells.slice(i * chunkSize, (i + 1) * chunkSize)
  )

  return (
    <Box sx={{ padding: 2 }}>
      {importNotice && (
        <Alert severity="info" onClose={() => setImportNotice("")} sx={{ mb: 2 }}>
          {importNotice}
        </Alert>
      )}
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
      <Typography variant="h6" align="center" gutterBottom>
        Total Attendance: {totalAttendance} / {eligibleMembersCount}
        {exemptPresentCount > 0 ? ` (නිදහස්: ${exemptPresentCount})` : ""}
      </Typography>

      {/* Status Color Legend */}
      <Box sx={{ mb: 2, p: 2, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
        <Typography variant="subtitle2" gutterBottom align="center">
          Attendance Status Color Guide
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e0fffa', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Regular)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#c93330', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Regular - Fined)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#dcedc8', border: '2px solid #4caf50', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Present (Exempt / නිදහස්)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e8eaf6', border: '2px solid #3949ab', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Absent (Exempt - No Fine)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 20, height: 20, backgroundColor: '#e0e0e0', border: '2px solid #ddd', borderRadius: '3px' }}></Box>
            <Typography variant="caption">Not Active</Typography>
          </Box>
        </Box>
        <Typography variant="caption" display="block" align="center" sx={{ mt: 1, color: 'text.secondary' }}>
          Note: Exempt members (officers, free, attendance-free, paid-free) can be marked for attendance count and are never fined for absence
        </Typography>
      </Box>

      {/* Buttons to check/uncheck all */}
      {!readOnly && (
        <Box sx={{ display: "flex", justifyContent: "center", marginBottom: 2 }}>
          <Button
            onClick={handleCheckAll}
            variant="contained"
            color="primary"
            sx={{ marginRight: 2 }}
            disabled={loading}
          >
            Check All
          </Button>
          <Button 
            onClick={handleUncheckAll} 
            variant="outlined" 
            color="secondary"
            disabled={loading}
          >
            Uncheck All
          </Button>
        </Box>
      )}

      {/* Render groups */}
      {chunks.map((chunk, chunkIndex) => (
        <Paper key={chunkIndex} sx={{ padding: 2, marginBottom: 2 }}>
          <Typography variant="h6" align="center" gutterBottom>
            Group {chunkIndex + 1} (Cells {chunkIndex * chunkSize + 1} to{" "}
            {(chunkIndex + 1) * chunkSize})
          </Typography>
          <Grid2 container spacing={1} justifyContent="center">
            {chunk.map(cell => {
              // Define colors based on status
              let backgroundColor = '#e0e0e0' // Default inactive color
              let textColor = '#666'
              let borderColor = '#ddd'
              const exemptBorderColors = {
                officer: '#4caf50',
                free: '#2196f3',
                'attendance-free': '#ff9800',
                'paid-free': '#0288d1',
                'funeral-free': '#7b1fa2',
              }
              
              switch(cell.status) {
                case 'regular':
                  backgroundColor = cell.isChecked ? "#e0fffa" : "#c93330" // Present/Absent for regular members
                  textColor = cell.isChecked ? '#333' : '#fff'
                  break
                case 'officer':
                case 'free':
                case 'attendance-free':
                case 'paid-free':
                case 'funeral-free':
                  backgroundColor = cell.isChecked ? "#dcedc8" : "#e8eaf6"
                  textColor = cell.isChecked ? '#1b5e20' : '#3949ab'
                  borderColor = exemptBorderColors[cell.status] || '#3949ab'
                  break
                case 'deactivated':
                case 'deceased':
                  backgroundColor = "#f5f5f5" // Light gray for inactive
                  textColor = '#999'
                  break
                default:
                  backgroundColor = "#e0e0e0" // Default gray
                  textColor = '#666'
              }
              
              return (
                <Grid2 key={cell.id}>
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      border: `2px solid ${borderColor}`,
                      padding: 1,
                      width: 50,
                      height: 50,
                      justifyContent: "center",
                      borderRadius: "4px",
                      backgroundColor: backgroundColor,
                      opacity: loading ? 0.6 : 1,
                      cursor: !readOnly && cell.isEnabled ? 'pointer' : 'default',
                    }}
                  >
                    <Typography variant="body2" sx={{ marginBottom: -1, color: textColor }}>
                      {cell.id}
                    </Typography>
                    <Checkbox
                      checked={cell.isChecked}
                      disabled={!cell.isEnabled || loading || readOnly}
                      onChange={() => handleToggle(memberIds.indexOf(cell.id))}
                      size="small"
                      color="primary"
                      sx={{
                        color: textColor,
                        '&.Mui-checked': {
                          color: textColor,
                        },
                        '&.Mui-disabled': {
                          color: textColor,
                        }
                      }}
                    />
                  </Box>
                </Grid2>
              )
            })}
          </Grid2>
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
            disabled={loading || (!allowInitialSave && !hasAttendanceChanges && !hasExternalChanges)}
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
    </Box>
  )
}
