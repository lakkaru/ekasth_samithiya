import React, { useState, useEffect, useCallback, useMemo } from "react"
import { navigate } from "gatsby"
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  Grid2,
  IconButton,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  Add as AddIcon,
  AdminPanelSettings as AdminIcon,
  CalendarMonth as CalendarIcon,
  Close as CloseIcon,
  ContentCopy as CopyIcon,
  Dashboard as DashboardIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Gavel as GavelIcon,
  Groups as GroupsIcon,
  LocationOn as LocationIcon,
  People as PeopleIcon,
  Phone as PhoneIcon,
  Refresh as RefreshIcon,
  WhatsApp as WhatsAppIcon,
} from "@mui/icons-material"

import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import api from "../../utils/api"

const baseUrl = process.env.GATSBY_API_BASE_URL

const MAIN_OFFICER_ROLES = [
  { value: "chairman", label: "සභාපති", en: "Chairman", color: "#1976d2" },
  { value: "viceChairman", label: "උප සභාපති", en: "Vice Chairman", color: "#7b1fa2" },
  { value: "secretary", label: "ලේකම්", en: "Secretary", color: "#2e7d32" },
  { value: "viceSecretary", label: "උප ලේකම්", en: "Vice Secretary", color: "#5d4037" },
  { value: "treasurer", label: "භාණ්ඩාගාරික", en: "Treasurer", color: "#ed6c02" },
  { value: "loanTreasurer", label: "ණය භාණ්ඩාගාරික", en: "Loan Treasurer", color: "#c2185b" },
]

const SUB_OFFICER_ROLES = [
  { value: "auditor", label: "විගණක", en: "Auditor", color: "#00796b" },
  { value: "speakerHandler", label: "ශබ්ද විකාශන භාරකරු", en: "Speaker Handler", color: "#455a64" },
  { value: "cemeteryInspector", label: "සුසන භුමි කටයුතු පරීක්ෂක", en: "Cemetery Inspector", color: "#8e24aa" },
  { value: "storeKeeper", label: "ගබඩා භාරකරු", en: "Store Keeper", color: "#00838f" },
]

const ALL_OFFICER_ROLES = [...MAIN_OFFICER_ROLES, ...SUB_OFFICER_ROLES]
const MAIN_ROLE_VALUES = MAIN_OFFICER_ROLES.map((r) => r.value)

const AREA_ROLES = [
  { value: "area-admin", label: "කාරක සභික", en: "Area Admin", color: "#e65100" },
  { value: "area-helper-1", label: "සහායක 1", en: "Helper 1", color: "#bf360c" },
  { value: "area-helper-2", label: "සහායක 2", en: "Helper 2", color: "#5d4037" },
]

const AREAS = [
  "අලුත්වතු ගංගොඩ",
  "වලව් ගංගොඩ",
  "ගොඩවිටිගෙදර",
  "කහඹිලියාව",
  "කොලොන්ගස්යාය",
  "මහවතු ගංගොඩ",
  "මැද ගංගොඩ",
  "වැව ඉහළ",
]

const getRoleLabel = (roleValue) => {
  const found =
    ALL_OFFICER_ROLES.find((r) => r.value === roleValue) ||
    AREA_ROLES.find((r) => r.value === roleValue)
  return found ? `${found.label} (${found.en})` : roleValue
}

const getRoleColor = (roleValue) => {
  const found =
    ALL_OFFICER_ROLES.find((r) => r.value === roleValue) ||
    AREA_ROLES.find((r) => r.value === roleValue)
  return found ? found.color : "#64748b"
}

const RoleManagement = () => {
  const currentCalendarYear = new Date().getFullYear()
  const [selectedYear, setSelectedYear] = useState(currentCalendarYear)
  const [availableYears, setAvailableYears] = useState([currentCalendarYear])
  const [existsForYear, setExistsForYear] = useState(true)
  const [openCopyDialog, setOpenCopyDialog] = useState(false)
  const [copySourceYear, setCopySourceYear] = useState(currentCalendarYear)
  const [copyTargetYear, setCopyTargetYear] = useState(currentCalendarYear + 1)

  const [members, setMembers] = useState([])
  const [currentOfficers, setCurrentOfficers] = useState([])
  const [areaOfficers, setAreaOfficers] = useState([])
  const [adjudicationPanel, setAdjudicationPanel] = useState([])
  const [previousYearMainOfficers, setPreviousYearMainOfficers] = useState({})
  const [previousYearAreaOfficers, setPreviousYearAreaOfficers] = useState([])
  const [previousYearAdjudicationPanel, setPreviousYearAdjudicationPanel] = useState([])

  const [openDialog, setOpenDialog] = useState(false)
  const [openAreaDialog, setOpenAreaDialog] = useState(false)
  const [openPanelDialog, setOpenPanelDialog] = useState(false)
  const [selectedPanelMember, setSelectedPanelMember] = useState(null)
  const [presetRole, setPresetRole] = useState("")
  const [isEditingMember, setIsEditingMember] = useState(false)
  const [selectedMember, setSelectedMember] = useState(null)
  const [selectedRoles, setSelectedRoles] = useState([])
  const [selectedArea, setSelectedArea] = useState("")
  const [selectedAreaRole, setSelectedAreaRole] = useState("")

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [removeConfirm, setRemoveConfirm] = useState({
    open: false,
    type: null,
    member: null,
    roleValue: "",
    roleLabel: "",
    areaOfficer: null,
  })

  const prevYear = selectedYear - 1

  const fetchData = useCallback(async (yearParam = selectedYear) => {
    try {
      setLoading(true)
      const [membersResponse, adminResponse] = await Promise.all([
        api.get(`${baseUrl}/admin-management/suitable-officers`),
        api.get(`${baseUrl}/admin-management/admin-structure?year=${yearParam}`),
      ])

      setMembers(Array.isArray(membersResponse.data) ? membersResponse.data : [])
      setExistsForYear(Boolean(adminResponse.data.existsForYear))
      const years =
        Array.isArray(adminResponse.data.availableYears) &&
        adminResponse.data.availableYears.length > 0
          ? adminResponse.data.availableYears
          : [yearParam]
      setAvailableYears(years)
      setCurrentOfficers(adminResponse.data.mainOfficers || [])
      setAreaOfficers(adminResponse.data.areaOfficers || [])
      setAdjudicationPanel(adminResponse.data.adjudicationPanel || [])
      setPreviousYearMainOfficers(adminResponse.data.previousYearMainOfficers || {})
      setPreviousYearAreaOfficers(adminResponse.data.previousYearAreaOfficers || [])
      setPreviousYearAdjudicationPanel(adminResponse.data.previousYearAdjudicationPanel || [])
    } catch (err) {
      console.error("Error fetching officer data:", err)
      setError("නිලධාරී දත්ත ලබා ගැනීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
  }, [selectedYear])

  useEffect(() => {
    fetchData(selectedYear)
  }, [selectedYear, fetchData])

  const getMemberAssignedRoles = useCallback(
    (memberId) => {
      const numId = Number(memberId)
      if (!Number.isFinite(numId)) return []
      return Array.from(
        new Set(
          currentOfficers
            .filter((o) => Number(o.member_id) === numId)
            .map((o) => o.role)
            .filter(Boolean)
        )
      )
    },
    [currentOfficers]
  )

  const getOfficersByRole = useCallback(
    (roleValue) =>
      currentOfficers.filter(
        (officer) => Array.isArray(officer.roles) && officer.roles.includes(roleValue)
      ),
    [currentOfficers]
  )

  const assignedMainCount = useMemo(
    () => MAIN_OFFICER_ROLES.filter((r) => getOfficersByRole(r.value).length > 0).length,
    [getOfficersByRole]
  )
  const assignedSubCount = useMemo(
    () => SUB_OFFICER_ROLES.filter((r) => getOfficersByRole(r.value).length > 0).length,
    [getOfficersByRole]
  )

  const ineligiblePanelMemberIds = useMemo(() => {
    const blocked = new Set()
    currentOfficers.forEach((o) => {
      if (MAIN_ROLE_VALUES.includes(o.role)) {
        blocked.add(Number(o.member_id))
      }
    })
    areaOfficers.forEach((ao) => {
      if (ao.role === "area-admin") {
        blocked.add(Number(ao.memberId))
      }
    })
    adjudicationPanel.forEach((pm) => {
      blocked.add(Number(pm.memberId))
    })
    return blocked
  }, [currentOfficers, areaOfficers, adjudicationPanel])

  const eligiblePanelMembers = useMemo(
    () => members.filter((m) => !ineligiblePanelMemberIds.has(Number(m.member_id))),
    [members, ineligiblePanelMemberIds]
  )

  const copyablePrevPanelMembers = useMemo(
    () =>
      previousYearAdjudicationPanel.filter(
        (p) => !ineligiblePanelMemberIds.has(Number(p.memberId))
      ),
    [previousYearAdjudicationPanel, ineligiblePanelMemberIds]
  )

  const handleOpenPanelDialog = () => {
    setSelectedPanelMember(null)
    setOpenPanelDialog(true)
    setError("")
    setSuccess("")
  }

  const handleClosePanelDialog = () => {
    if (loading) return
    setOpenPanelDialog(false)
    setSelectedPanelMember(null)
  }

  const handleAddPanelMember = async (memberObj = selectedPanelMember) => {
    const memberIdVal = memberObj?.member_id ?? memberObj?.memberId
    if (!memberIdVal) return
    setError("")
    setSuccess("")
    try {
      setLoading(true)
      await api.put(`${baseUrl}/admin-management/adjudication-panel`, {
        member_id: Number(memberIdVal),
        name: memberObj.name || "",
        year: selectedYear,
      })
      setSuccess(`#${memberIdVal} ${memberObj.name} විනිශ්චය මණ්ඩලයට එක් කරන ලදී`)
      setOpenPanelDialog(false)
      setSelectedPanelMember(null)
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error adding adjudication panel member:", err)
      setError(
        "විනිශ්චය මණ්ඩලයට එක් කිරීමේදී දෝෂයක්: " +
          (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleRemovePanelMember = async (panelMember) => {
    if (!panelMember?.memberId) return
    setError("")
    setSuccess("")
    try {
      setLoading(true)
      await api.delete(`${baseUrl}/admin-management/adjudication-panel`, {
        data: {
          member_id: Number(panelMember.memberId),
          year: selectedYear,
        },
      })
      setSuccess(`#${panelMember.memberId} ${panelMember.name} විනිශ්චය මණ්ඩලයෙන් ඉවත් කරන ලදී`)
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error removing adjudication panel member:", err)
      setError(
        "විනිශ්චය මණ්ඩලයෙන් ඉවත් කිරීමේදී දෝෂයක්: " +
          (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const selectedMainRole =
    selectedRoles.find((r) => MAIN_ROLE_VALUES.includes(r)) || ""

  const toggleSubRole = (roleValue) => {
    setSelectedRoles((prev) =>
      prev.includes(roleValue)
        ? prev.filter((r) => r !== roleValue)
        : [...prev, roleValue]
    )
  }

  const handleOpenDialog = (member = null, roleKey = "") => {
    if (member) {
      setIsEditingMember(true)
      setPresetRole("")
      setSelectedMember(member)
      setSelectedRoles(getMemberAssignedRoles(member.member_id))
    } else {
      setIsEditingMember(false)
      setPresetRole(roleKey || "")
      setSelectedMember(null)
      setSelectedRoles(roleKey ? [roleKey] : [])
    }
    setOpenDialog(true)
    setError("")
    setSuccess("")
  }

  const handleCloseDialog = () => {
    if (loading) return
    setOpenDialog(false)
    setIsEditingMember(false)
    setPresetRole("")
    setSelectedMember(null)
    setSelectedRoles([])
  }

  const handleOpenAreaDialog = (area = "", role = "", currentOfficer = null) => {
    setSelectedArea(area)
    setSelectedAreaRole(role)
    setSelectedMember(currentOfficer)
    setOpenAreaDialog(true)
    setError("")
    setSuccess("")
  }

  const handleCloseAreaDialog = () => {
    if (loading) return
    setOpenAreaDialog(false)
    setSelectedMember(null)
    setSelectedArea("")
    setSelectedAreaRole("")
  }

  const handleAssignRoles = async () => {
    if (!selectedMember || selectedRoles.length === 0) {
      setError("කරුණාකර සාමාජිකයෙකු සහ අවම වශයෙන් එක් තනතුරක් තෝරන්න")
      return
    }

    try {
      setLoading(true)
      setError("")
      await api.put(`${baseUrl}/admin-management/assign-role`, {
        member_id: selectedMember.member_id,
        roles: ["member", ...selectedRoles],
        name: selectedMember.name,
        year: selectedYear,
      })

      setSuccess(`${selectedMember.name} වෙත තනතුරු සාර්ථකව පවරන ලදී`)
      setOpenDialog(false)
      setIsEditingMember(false)
      setPresetRole("")
      setSelectedMember(null)
      setSelectedRoles([])
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error assigning roles:", err)
      setError(
        "තනතුරු පැවරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleAssignAreaRole = async () => {
    if (!selectedMember || !selectedArea || !selectedAreaRole) {
      setError("කරුණාකර වසම, තනතුර සහ සාමාජිකයා තෝරන්න")
      return
    }

    try {
      setLoading(true)
      setError("")
      const memberIdVal = selectedMember.member_id ?? selectedMember.memberId
      await api.put(`${baseUrl}/admin-management/assign-area-role`, {
        member_id: memberIdVal,
        name: selectedMember.name,
        area: selectedArea,
        role: selectedAreaRole,
        year: selectedYear,
      })

      setSuccess(`${selectedArea} - ${selectedMember.name} වෙත තනතුර සාර්ථකව පවරන ලදී`)
      setOpenAreaDialog(false)
      setSelectedMember(null)
      setSelectedArea("")
      setSelectedAreaRole("")
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error assigning area role:", err)
      setError(
        "වසම් තනතුර පැවරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleCopyRoleFromPreviousYear = async (roleKey, roleLabel) => {
    const prev = previousYearMainOfficers?.[roleKey]
    if (!prev?.member_id) return
    setError("")
    setSuccess("")

    const existing = getMemberAssignedRoles(prev.member_id)
    if (MAIN_ROLE_VALUES.includes(roleKey)) {
      const otherMain = existing.find(
        (r) => MAIN_ROLE_VALUES.includes(r) && r !== roleKey
      )
      if (otherMain) {
        setError(
          `#${prev.member_id} ${prev.name} දැනටමත් ${selectedYear} සඳහා වෙනත් ප්‍රධාන තනතුරක් (${getRoleLabel(otherMain)}) දරයි.`
        )
        return
      }
    }

    const mergedRoles = Array.from(new Set([...existing, roleKey]))
    try {
      setLoading(true)
      await api.put(`${baseUrl}/admin-management/assign-role`, {
        member_id: prev.member_id,
        roles: ["member", ...mergedRoles],
        name: prev.name,
        year: selectedYear,
      })
      setSuccess(
        `${prevYear} වසරෙන් ${roleLabel} තනතුර #${prev.member_id} ${prev.name} වෙත පිටපත් කරන ලදී.`
      )
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error copying role from previous year:", err)
      setError(
        "තනතුර පිටපත් කිරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleCopyAreaRoleFromPreviousYear = async (area, roleValue, roleLabel) => {
    const prev = previousYearAreaOfficers.find(
      (o) => o.area === area && o.role === roleValue
    )
    if (!prev?.memberId) return
    setError("")
    setSuccess("")
    try {
      setLoading(true)
      await api.put(`${baseUrl}/admin-management/assign-area-role`, {
        member_id: prev.memberId,
        name: prev.name,
        area,
        role: roleValue,
        year: selectedYear,
      })
      setSuccess(
        `${prevYear} වසරෙන් ${area} - ${roleLabel} තනතුර #${prev.memberId} ${prev.name} වෙත පිටපත් කරන ලදී.`
      )
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error copying area role from previous year:", err)
      setError(
        "වසම් තනතුර පිටපත් කිරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveRole = async (member, roleToRemove) => {
    try {
      setLoading(true)
      const newRoles = getMemberAssignedRoles(member.member_id).filter(
        (role) => role !== roleToRemove
      )
      await api.put(`${baseUrl}/admin-management/assign-role`, {
        member_id: member.member_id,
        roles: ["member", ...newRoles],
        name: member.name,
        year: selectedYear,
      })

      setSuccess(`${member.name} ගෙන් ${getRoleLabel(roleToRemove)} තනතුර ඉවත් කරන ලදී`)
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error removing role:", err)
      setError(
        "තනතුර ඉවත් කිරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveAreaRole = async (areaOfficer) => {
    try {
      setLoading(true)
      await api.delete(`${baseUrl}/admin-management/remove-area-role`, {
        data: {
          area: areaOfficer.area,
          role: areaOfficer.role,
          year: selectedYear,
        },
      })

      setSuccess(`${areaOfficer.area} - ${getRoleLabel(areaOfficer.role)} තනතුර ඉවත් කරන ලදී`)
      fetchData(selectedYear)
    } catch (err) {
      console.error("Error removing area role:", err)
      setError(
        "වසම් තනතුර ඉවත් කිරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmRemove = async () => {
    try {
      if (removeConfirm.type === "officer" && removeConfirm.member) {
        await handleRemoveRole(removeConfirm.member, removeConfirm.roleValue)
      } else if (removeConfirm.type === "area" && removeConfirm.areaOfficer) {
        await handleRemoveAreaRole(removeConfirm.areaOfficer)
      } else if (removeConfirm.type === "panel" && removeConfirm.member) {
        await handleRemovePanelMember(removeConfirm.member)
      }
    } finally {
      setRemoveConfirm({
        open: false,
        type: null,
        member: null,
        roleValue: "",
        roleLabel: "",
        areaOfficer: null,
      })
    }
  }

  const handleOpenCopyDialog = () => {
    const preferredSource = availableYears.includes(selectedYear)
      ? selectedYear
      : availableYears[0] || currentCalendarYear
    setCopySourceYear(preferredSource)
    setCopyTargetYear(!existsForYear ? selectedYear : Number(preferredSource) + 1)
    setOpenCopyDialog(true)
  }

  const handleCloseCopyDialog = () => {
    if (loading) return
    setOpenCopyDialog(false)
  }

  const handleCopyYear = async () => {
    if (!copySourceYear || !copyTargetYear) return
    try {
      setLoading(true)
      setError("")
      const resp = await api.post(`${baseUrl}/admin-management/copy-year`, {
        sourceYear: Number(copySourceYear),
        targetYear: Number(copyTargetYear),
        overwrite: true,
      })
      const targetYr = Number(copyTargetYear)
      setSuccess(resp.data?.message || `${targetYr} වසර සඳහා නිලධාරි මණ්ඩලය සුරකින ලදී`)
      setOpenCopyDialog(false)
      if (targetYr !== selectedYear) {
        setSelectedYear(targetYr)
      } else {
        fetchData(targetYr)
      }
    } catch (err) {
      console.error("Error copying admin year:", err)
      setError(
        "වසර පිටපත් කිරීමේදී දෝෂයක්: " + (err.response?.data?.error || err.message)
      )
    } finally {
      setLoading(false)
    }
  }

  const yearOptions = Array.from(
    new Set([...availableYears, selectedYear, currentCalendarYear, currentCalendarYear + 1])
  ).sort((a, b) => b - a)

  const renderOfficerRoleCard = (role) => {
    const assignedList = getOfficersByRole(role.value)
    const prevOfficer = previousYearMainOfficers?.[role.value]
    const roleFullLabel = `${role.label} (${role.en})`

    return (
      <Card
        elevation={0}
        sx={{
          height: "100%",
          borderRadius: 3,
          border: "1px solid #e2e8f0",
          borderLeft: `4px solid ${role.color}`,
          bgcolor: assignedList.length > 0 ? "#ffffff" : "#f8fafc",
          transition: "box-shadow 0.15s ease, transform 0.15s ease",
          "&:hover": {
            boxShadow: "0 6px 18px rgba(15, 23, 42, 0.08)",
            transform: "translateY(-1px)",
          },
        }}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          {/* Card Header */}
          <Box
            sx={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 1,
              mb: 1,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, color: role.color, lineHeight: 1.25 }}
                >
                  {role.label}
                </Typography>
                <Chip
                  size="small"
                  label={selectedYear}
                  variant="outlined"
                  sx={{
                    height: 20,
                    fontSize: "0.68rem",
                    fontWeight: 700,
                    borderColor: role.color,
                    color: role.color,
                    bgcolor: "#fff",
                  }}
                />
              </Box>
              <Typography variant="caption" color="text.secondary">
                {role.en}
              </Typography>
            </Box>
            {assignedList.length > 0 && assignedList[0] && (
              <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                <Tooltip title="සංස්කරණය කරන්න">
                  <IconButton
                    size="small"
                    color="primary"
                    onClick={() => handleOpenDialog(assignedList[0])}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                {prevOfficer &&
                  Number(prevOfficer.member_id) !== Number(assignedList[0].member_id) && (
                    <Tooltip
                      title={`${prevYear} පිටපත් කරන්න: #${prevOfficer.member_id} ${prevOfficer.name}`}
                    >
                      <IconButton
                        size="small"
                        color="secondary"
                        disabled={loading}
                        onClick={() =>
                          handleCopyRoleFromPreviousYear(role.value, roleFullLabel)
                        }
                      >
                        <CopyIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                <Tooltip title="ඉවත් කරන්න">
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() =>
                      setRemoveConfirm({
                        open: true,
                        type: "officer",
                        member: assignedList[0],
                        roleValue: role.value,
                        roleLabel: roleFullLabel,
                        areaOfficer: null,
                      })
                    }
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            )}
          </Box>

          <Divider sx={{ mb: 1.25 }} />

          {assignedList.length > 0 ? (
            assignedList.map((officer) => {
              const contactNum = officer.mobile || officer.phone
              return (
                <Box key={officer.member_id}>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 700, color: "#0f172a", lineHeight: 1.3 }}
                  >
                    {officer.name}
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 0.75,
                      mt: 0.75,
                    }}
                  >
                    <Chip
                      label={`#${officer.member_id}`}
                      size="small"
                      variant="outlined"
                      sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
                    />
                    {officer.area && (
                      <Typography variant="caption" color="text.secondary">
                        {officer.area}
                      </Typography>
                    )}
                    {officer.consecutiveYears > 0 && (
                      <Chip
                        label={`වසර ${officer.consecutiveYears} අඛණ්ඩව`}
                        size="small"
                        variant="outlined"
                        color={
                          officer.consecutiveYears >= 3
                            ? "warning"
                            : officer.consecutiveYears >= 2
                            ? "info"
                            : "default"
                        }
                        sx={{ height: 20, fontSize: "0.7rem", fontWeight: 600 }}
                      />
                    )}
                  </Box>
                  {(contactNum || officer.whatsApp) && (
                    <Box
                      sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 1.25,
                        mt: 1,
                        color: "text.secondary",
                      }}
                    >
                      {contactNum && (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                          <PhoneIcon sx={{ fontSize: 13 }} />
                          <Typography variant="caption">{contactNum}</Typography>
                        </Box>
                      )}
                      {officer.whatsApp && officer.whatsApp !== contactNum && (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                          <WhatsAppIcon sx={{ fontSize: 13, color: "#16a34a" }} />
                          <Typography variant="caption">{officer.whatsApp}</Typography>
                        </Box>
                      )}
                    </Box>
                  )}
                </Box>
              )
            })
          ) : (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <Chip
                label="පත් කර නැත"
                size="small"
                color="warning"
                variant="outlined"
                sx={{ alignSelf: "flex-start", fontSize: "0.72rem", fontWeight: 600 }}
              />
              {prevOfficer && (
                <Typography variant="caption" color="text.secondary">
                  {prevYear}: #{prevOfficer.member_id} {prevOfficer.name}
                </Typography>
              )}
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.25 }}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => handleOpenDialog(null, role.value)}
                  disabled={loading}
                  sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
                >
                  පත් කරන්න
                </Button>
                {prevOfficer && (
                  <Tooltip
                    title={`${prevYear}: #${prevOfficer.member_id} ${prevOfficer.name}`}
                  >
                    <Button
                      size="small"
                      variant="outlined"
                      color="secondary"
                      startIcon={<CopyIcon />}
                      onClick={() =>
                        handleCopyRoleFromPreviousYear(role.value, roleFullLabel)
                      }
                      disabled={loading}
                      sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
                    >
                      {prevYear} පිටපත්
                    </Button>
                  </Tooltip>
                )}
              </Box>
            </Box>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <Layout>
      <AuthComponent allowedRoles={["super-admin"]}>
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
                  <AdminIcon sx={{ fontSize: 30, color: "#fff" }} />
                </Avatar>
                <Box>
                  <Typography
                    variant="h5"
                    sx={{ fontWeight: 700, fontSize: { xs: "1.2rem", sm: "1.55rem" } }}
                  >
                    නිලධාරීන් කළමනාකරණය
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ opacity: 0.9, mt: 0.3, fontSize: { xs: "0.8rem", sm: "0.9rem" } }}
                  >
                    Officer Role Management • වර්ෂය {selectedYear}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<DashboardIcon />}
                  onClick={() => navigate("/admin/dashboard")}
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
                  ප්‍රධාන පුවරුව
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<CopyIcon />}
                  onClick={handleOpenCopyDialog}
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
                  නව වසරක් / පිටපත් කරන්න
                </Button>
                <Tooltip title="යළි පූරණය කරන්න">
                  <IconButton
                    size="small"
                    onClick={() => fetchData(selectedYear)}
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

          {/* Year Control & Progress Bar */}
          <Paper
            elevation={0}
            sx={{
              p: { xs: 2, sm: 2.25 },
              mb: 3,
              borderRadius: 3,
              border: "1px solid #e2e8f0",
              bgcolor: "#f8fafc",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 2,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1.5 }}>
              <CalendarIcon color="primary" fontSize="small" />
              <FormControl size="small" sx={{ minWidth: 150, bgcolor: "#fff" }}>
                <InputLabel>බලපැවැත්වෙන වසර</InputLabel>
                <Select
                  value={selectedYear}
                  label="බලපැවැත්වෙන වසර"
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                >
                  {yearOptions.map((yr) => (
                    <MenuItem key={yr} value={yr}>
                      {yr}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {selectedYear === currentCalendarYear ? (
                <Chip
                  label="වත්මන් වසර (සක්‍රීය)"
                  color="success"
                  size="small"
                  sx={{ fontWeight: 600 }}
                />
              ) : existsForYear ? (
                <Chip
                  label={`${selectedYear} (වාර්තාගතයි)`}
                  color="info"
                  variant="outlined"
                  size="small"
                  sx={{ fontWeight: 600, bgcolor: "#fff" }}
                />
              ) : (
                <Chip
                  label={`${selectedYear} (තවමත් පත්කර නැත)`}
                  color="warning"
                  variant="outlined"
                  size="small"
                  sx={{ fontWeight: 600, bgcolor: "#fff" }}
                />
              )}
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
              <Chip
                icon={<GroupsIcon fontSize="small" />}
                label={`ප්‍රධාන: ${assignedMainCount} / ${MAIN_OFFICER_ROLES.length}`}
                size="small"
                color={assignedMainCount === MAIN_OFFICER_ROLES.length ? "success" : "primary"}
                variant="outlined"
                sx={{ fontWeight: 700, bgcolor: "#fff" }}
              />
              <Chip
                icon={<PeopleIcon fontSize="small" />}
                label={`සහායක: ${assignedSubCount} / ${SUB_OFFICER_ROLES.length}`}
                size="small"
                color={assignedSubCount === SUB_OFFICER_ROLES.length ? "success" : "secondary"}
                variant="outlined"
                sx={{ fontWeight: 700, bgcolor: "#fff" }}
              />
              <Chip
                icon={<GavelIcon fontSize="small" />}
                label={`විනිශ්චය: ${adjudicationPanel.length} / 5`}
                size="small"
                color={adjudicationPanel.length === 5 ? "success" : "primary"}
                variant="outlined"
                sx={{ fontWeight: 700, bgcolor: "#fff" }}
              />
              <Chip
                icon={<LocationIcon fontSize="small" />}
                label={`වසම්: ${areaOfficers.length} / ${AREAS.length * AREA_ROLES.length}`}
                size="small"
                color={
                  areaOfficers.length === AREAS.length * AREA_ROLES.length
                    ? "success"
                    : "default"
                }
                variant="outlined"
                sx={{ fontWeight: 700, bgcolor: "#fff" }}
              />
            </Box>
          </Paper>

          {loading && <LinearProgress sx={{ mb: 2.5, borderRadius: 1 }} />}

          {error && (
            <Alert severity="error" onClose={() => setError("")} sx={{ mb: 2.5, borderRadius: 2 }}>
              {error}
            </Alert>
          )}
          {success && (
            <Alert severity="success" onClose={() => setSuccess("")} sx={{ mb: 2.5, borderRadius: 2 }}>
              {success}
            </Alert>
          )}

          {!existsForYear && (
            <Alert severity="warning" sx={{ mb: 3, borderRadius: 2 }}>
              {selectedYear} වසර සඳහා නිලධාරි මණ්ඩල වාර්තාවක් තවම නොමැත. එක් එක් තනතුරු
              කාඩ්පතෙන් සෘජුවම පත් කිරීමට, {prevYear} පිටපත් කිරීමට හෝ ඉහළ &quot;නව වසරක් /
              පිටපත් කරන්න&quot; බොත්තම භාවිතා කරන්න.
            </Alert>
          )}

          {/* Section 1: Main Admin Roles */}
          <Box sx={{ mb: 4 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexWrap: "wrap",
                mb: 2,
              }}
            >
              <GroupsIcon color="primary" fontSize="small" />
              <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                ප්‍රධාන නිලධාරී මණ්ඩලය
              </Typography>
              <Typography variant="body2" color="text.secondary">
                (Main Admin Roles)
              </Typography>
              <Chip
                size="small"
                color={assignedMainCount === MAIN_OFFICER_ROLES.length ? "success" : "primary"}
                variant="outlined"
                label={`${assignedMainCount} / ${MAIN_OFFICER_ROLES.length}`}
                sx={{ fontWeight: 700 }}
              />
            </Box>
            <Grid2 container spacing={2}>
              {MAIN_OFFICER_ROLES.map((role) => (
                <Grid2 key={role.value} size={{ xs: 12, sm: 6, md: 4 }}>
                  {renderOfficerRoleCard(role)}
                </Grid2>
              ))}
            </Grid2>
          </Box>

          {/* Section 2: Supporting / Sub Roles */}
          <Box sx={{ mb: 4 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexWrap: "wrap",
                mb: 0.5,
              }}
            >
              <PeopleIcon color="secondary" fontSize="small" />
              <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                සහායක / අනු නිලධාරීන්
              </Typography>
              <Typography variant="body2" color="text.secondary">
                (Supporting / Sub Roles)
              </Typography>
              <Chip
                size="small"
                color={assignedSubCount === SUB_OFFICER_ROLES.length ? "success" : "secondary"}
                variant="outlined"
                label={`${assignedSubCount} / ${SUB_OFFICER_ROLES.length}`}
                sx={{ fontWeight: 700 }}
              />
            </Box>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mb: 2 }}
            >
              සාමාජිකයෙකුට අනු තනතුරු කිහිපයක් දැරිය හැක.
            </Typography>
            <Grid2 container spacing={2}>
              {SUB_OFFICER_ROLES.map((role) => (
                <Grid2 key={role.value} size={{ xs: 12, sm: 6, lg: 3 }}>
                  {renderOfficerRoleCard(role)}
                </Grid2>
              ))}
            </Grid2>
          </Box>

          {/* Section 3: Adjudication Panel (5 members, no consecutive-year limit) */}
          <Box sx={{ mb: 4 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1.5,
                mb: 0.5,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <GavelIcon sx={{ color: "#6d28d9" }} fontSize="small" />
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                  විනිශ්චය මණ්ඩලය
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  (Adjudication Panel)
                </Typography>
                <Chip
                  size="small"
                  color={adjudicationPanel.length === 5 ? "success" : "primary"}
                  variant="outlined"
                  label={`${adjudicationPanel.length} / 5`}
                  sx={{ fontWeight: 700 }}
                />
              </Box>
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={handleOpenPanelDialog}
                disabled={adjudicationPanel.length >= 5 || loading}
                sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
              >
                සාමාජිකයෙකු එක් කරන්න
              </Button>
            </Box>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mb: 1.5 }}
            >
              සාමාජිකයන් 5 දෙනෙකු • ප්‍රධාන නිලධාරී හෝ කාරක සභික (Area Admin) තනතුරු දරන අය පත් කළ නොහැක • අඛණ්ඩ වසර සීමාවක් නොමැත
            </Typography>

            {adjudicationPanel.length < 5 && copyablePrevPanelMembers.length > 0 && (
              <Paper
                elevation={0}
                sx={{
                  px: 2,
                  py: 1.25,
                  mb: 2,
                  borderRadius: 2.5,
                  border: "1px dashed #c4b5fd",
                  bgcolor: "#f5f3ff",
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1,
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: "#5b21b6" }}>
                  {prevYear} පිටපත්:
                </Typography>
                {copyablePrevPanelMembers.map((p) => (
                  <Chip
                    key={p.memberId}
                    icon={<CopyIcon sx={{ fontSize: "14px !important" }} />}
                    label={`#${p.memberId} ${p.name}`}
                    size="small"
                    clickable
                    color="secondary"
                    variant="outlined"
                    disabled={loading}
                    onClick={() => handleAddPanelMember(p)}
                    sx={{ bgcolor: "#fff", fontWeight: 600 }}
                  />
                ))}
              </Paper>
            )}

            <Grid2 container spacing={2}>
              {Array.from({ length: 5 }, (_, slotIdx) => {
                const member = adjudicationPanel[slotIdx] || null
                const contactNum = member?.mobile || member?.phone
                const streakYears = member?.consecutiveYears || 1
                return (
                  <Grid2 key={`panel-slot-${slotIdx}`} size={{ xs: 12, sm: 6, md: 4 }}>
                    <Card
                      elevation={0}
                      sx={{
                        height: "100%",
                        borderRadius: 3,
                        border: "1px solid #e2e8f0",
                        borderLeft: "4px solid #6d28d9",
                        bgcolor: member ? "#fff" : "#f8fafc",
                      }}
                    >
                      <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            mb: 1,
                          }}
                        >
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#6d28d9" }}>
                              සාමාජික {slotIdx + 1}
                            </Typography>
                            <Chip
                              size="small"
                              label={selectedYear}
                              variant="outlined"
                              sx={{
                                height: 20,
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                borderColor: "#6d28d9",
                                color: "#6d28d9",
                                bgcolor: "#fff",
                              }}
                            />
                          </Box>
                          {member && (
                            <Tooltip title="ඉවත් කරන්න">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() =>
                                  setRemoveConfirm({
                                    open: true,
                                    type: "panel",
                                    member,
                                    roleValue: "adjudication-panel",
                                    roleLabel: "විනිශ්චය මණ්ඩලය",
                                    areaOfficer: null,
                                  })
                                }
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                        <Divider sx={{ mb: 1.25 }} />
                        {member ? (
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: "#0f172a" }}>
                              {member.name}
                            </Typography>
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: 0.75,
                                mt: 0.75,
                              }}
                            >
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
                                    ? `${member.consecutiveSinceYear} – ${selectedYear} (අඛණ්ඩ වසර සීමාවක් නොමැත)`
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
                            {(contactNum || member.whatsApp) && (
                              <Box
                                sx={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  gap: 1.25,
                                  mt: 1,
                                  color: "text.secondary",
                                }}
                              >
                                {contactNum && (
                                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                                    <PhoneIcon sx={{ fontSize: 13 }} />
                                    <Typography variant="caption">{contactNum}</Typography>
                                  </Box>
                                )}
                                {member.whatsApp && member.whatsApp !== contactNum && (
                                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                                    <WhatsAppIcon sx={{ fontSize: 13, color: "#16a34a" }} />
                                    <Typography variant="caption">{member.whatsApp}</Typography>
                                  </Box>
                                )}
                              </Box>
                            )}
                          </Box>
                        ) : (
                          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <Chip
                              label="පත් කර නැත"
                              size="small"
                              color="warning"
                              variant="outlined"
                              sx={{ alignSelf: "flex-start", fontSize: "0.72rem", fontWeight: 600 }}
                            />
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<AddIcon />}
                              onClick={handleOpenPanelDialog}
                              disabled={loading}
                              sx={{
                                alignSelf: "flex-start",
                                borderRadius: 2,
                                textTransform: "none",
                                fontWeight: 600,
                              }}
                            >
                              පත් කරන්න
                            </Button>
                          </Box>
                        )}
                      </CardContent>
                    </Card>
                  </Grid2>
                )
              })}
            </Grid2>
          </Box>

          {/* Section 4: Area Officers */}
          <Box>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexWrap: "wrap",
                mb: 2,
              }}
            >
              <LocationIcon sx={{ color: "#e65100" }} fontSize="small" />
              <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                වසම් නිලධාරීන්
              </Typography>
              <Typography variant="body2" color="text.secondary">
                (Area Officers)
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={`${areaOfficers.length} / ${AREAS.length * AREA_ROLES.length}`}
                sx={{ fontWeight: 700 }}
              />
            </Box>

            {AREAS.map((area) => {
              const areaOfficersForArea = areaOfficers.filter(
                (officer) => officer.area === area
              )
              return (
                <Paper
                  key={area}
                  elevation={0}
                  sx={{
                    p: 2,
                    mb: 2.5,
                    borderRadius: 3,
                    border: "1px solid #e2e8f0",
                    bgcolor: "#f8fafc",
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 1,
                      mb: 1.5,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                      <LocationIcon color="primary" fontSize="small" />
                      <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#1e293b" }}>
                        {area}
                      </Typography>
                      <Chip
                        size="small"
                        label={selectedYear}
                        color="primary"
                        variant="outlined"
                        sx={{
                          height: 22,
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          bgcolor: "#fff",
                        }}
                      />
                    </Box>
                    <Chip
                      size="small"
                      color={areaOfficersForArea.length === AREA_ROLES.length ? "success" : "default"}
                      variant="outlined"
                      label={`${areaOfficersForArea.length} / ${AREA_ROLES.length}`}
                      sx={{ fontWeight: 700, bgcolor: "#fff" }}
                    />
                  </Box>

                  <Grid2 container spacing={2}>
                    {AREA_ROLES.map((role) => {
                      const officer = areaOfficersForArea.find(
                        (o) => o.role === role.value
                      )
                      const prevAreaOfficer = previousYearAreaOfficers.find(
                        (o) => o.area === area && o.role === role.value
                      )
                      const canCopyAreaDifferent =
                        prevAreaOfficer &&
                        Number(prevAreaOfficer.memberId) !== Number(officer?.memberId)
                      const roleFullLabel = `${role.label} (${role.en})`
                      const contactNum = officer?.mobile || officer?.phone

                      return (
                        <Grid2 key={role.value} size={{ xs: 12, sm: 4 }}>
                          <Card
                            elevation={0}
                            sx={{
                              height: "100%",
                              borderRadius: 2.5,
                              border: "1px solid #e2e8f0",
                              borderLeft: `4px solid ${role.color}`,
                              bgcolor: "#fff",
                            }}
                          >
                            <CardContent sx={{ p: 1.75, "&:last-child": { pb: 1.75 } }}>
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "flex-start",
                                  justifyContent: "space-between",
                                  gap: 0.5,
                                  mb: 1,
                                }}
                              >
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontWeight: 700, color: role.color, lineHeight: 1.25 }}
                                  >
                                    {role.label}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {role.en}
                                  </Typography>
                                </Box>
                                {officer && (
                                  <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                                    <Tooltip title="සංස්කරණය කරන්න">
                                      <IconButton
                                        size="small"
                                        color="primary"
                                        onClick={() =>
                                          handleOpenAreaDialog(area, role.value, officer)
                                        }
                                      >
                                        <EditIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                    {canCopyAreaDifferent && (
                                      <Tooltip
                                        title={`${prevYear} පිටපත් කරන්න: #${prevAreaOfficer.memberId} ${prevAreaOfficer.name}`}
                                      >
                                        <IconButton
                                          size="small"
                                          color="secondary"
                                          disabled={loading}
                                          onClick={() =>
                                            handleCopyAreaRoleFromPreviousYear(
                                              area,
                                              role.value,
                                              roleFullLabel
                                            )
                                          }
                                        >
                                          <CopyIcon fontSize="small" />
                                        </IconButton>
                                      </Tooltip>
                                    )}
                                    <Tooltip title="ඉවත් කරන්න">
                                      <IconButton
                                        size="small"
                                        color="error"
                                        onClick={() =>
                                          setRemoveConfirm({
                                            open: true,
                                            type: "area",
                                            member: null,
                                            roleValue: role.value,
                                            roleLabel: roleFullLabel,
                                            areaOfficer: officer,
                                          })
                                        }
                                      >
                                        <DeleteIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  </Box>
                                )}
                              </Box>

                              <Divider sx={{ mb: 1 }} />

                              {officer ? (
                                <Box>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: "#0f172a" }}>
                                    {officer.name}
                                  </Typography>
                                  <Box
                                    sx={{
                                      display: "flex",
                                      alignItems: "center",
                                      flexWrap: "wrap",
                                      gap: 1,
                                      mt: 0.5,
                                    }}
                                  >
                                    <Chip
                                      label={`#${officer.memberId}`}
                                      size="small"
                                      variant="outlined"
                                      sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
                                    />
                                    {contactNum && (
                                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.35, color: "text.secondary" }}>
                                        <PhoneIcon sx={{ fontSize: 12 }} />
                                        <Typography variant="caption">{contactNum}</Typography>
                                      </Box>
                                    )}
                                  </Box>
                                </Box>
                              ) : (
                                <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                                  <Chip
                                    label="පත් කර නැත"
                                    size="small"
                                    color="warning"
                                    variant="outlined"
                                    sx={{
                                      alignSelf: "flex-start",
                                      fontSize: "0.7rem",
                                      fontWeight: 600,
                                    }}
                                  />
                                  {prevAreaOfficer && (
                                    <Typography variant="caption" color="text.secondary">
                                      {prevYear}: #{prevAreaOfficer.memberId} {prevAreaOfficer.name}
                                    </Typography>
                                  )}
                                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 0.25 }}>
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      startIcon={<AddIcon />}
                                      onClick={() =>
                                        handleOpenAreaDialog(area, role.value, null)
                                      }
                                      disabled={loading}
                                      sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
                                    >
                                      පත් කරන්න
                                    </Button>
                                    {prevAreaOfficer && (
                                      <Tooltip
                                        title={`${prevYear}: #${prevAreaOfficer.memberId} ${prevAreaOfficer.name}`}
                                      >
                                        <Button
                                          size="small"
                                          variant="outlined"
                                          color="secondary"
                                          startIcon={<CopyIcon />}
                                          onClick={() =>
                                            handleCopyAreaRoleFromPreviousYear(
                                              area,
                                              role.value,
                                              roleFullLabel
                                            )
                                          }
                                          disabled={loading}
                                          sx={{
                                            borderRadius: 2,
                                            textTransform: "none",
                                            fontWeight: 600,
                                          }}
                                        >
                                          {prevYear} පිටපත්
                                        </Button>
                                      </Tooltip>
                                    )}
                                  </Box>
                                </Box>
                              )}
                            </CardContent>
                          </Card>
                        </Grid2>
                      )
                    })}
                  </Grid2>
                </Paper>
              )
            })}
          </Box>

          {/* Role Assignment Dialog */}
          <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
            <DialogTitle
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                fontWeight: 700,
              }}
            >
              <span>
                {isEditingMember && selectedMember
                  ? `${selectedMember.name} — තනතුරු සංස්කරණය`
                  : presetRole
                  ? `පත් කරන්න: ${getRoleLabel(presetRole)}`
                  : "නිලධාරී තනතුරු පැවරීම"}
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={selectedYear}
                  sx={{ ml: 1, fontWeight: 700, verticalAlign: "middle" }}
                />
              </span>
              <IconButton
                onClick={handleCloseDialog}
                aria-label="Close"
                size="small"
                disabled={loading}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box sx={{ pt: 1 }}>
                {!isEditingMember && (
                  <Autocomplete
                    options={members}
                    getOptionLabel={(option) =>
                      `${option.name} (#${option.member_id}) - ${option.area || ""}`
                    }
                    value={selectedMember}
                    onChange={(_, newValue) => {
                      setSelectedMember(newValue)
                      if (!newValue) {
                        setSelectedRoles(presetRole ? [presetRole] : [])
                        return
                      }
                      const existing = getMemberAssignedRoles(newValue.member_id)
                      if (!presetRole) {
                        setSelectedRoles(existing)
                      } else if (MAIN_ROLE_VALUES.includes(presetRole)) {
                        const keptSubs = existing.filter(
                          (r) => !MAIN_ROLE_VALUES.includes(r)
                        )
                        setSelectedRoles([presetRole, ...keptSubs])
                      } else {
                        setSelectedRoles(Array.from(new Set([...existing, presetRole])))
                      }
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="සාමාජිකයා තෝරන්න (Select Member)"
                        variant="outlined"
                        size="small"
                        fullWidth
                        sx={{ mb: 2.5 }}
                      />
                    )}
                  />
                )}

                {/* Main Admin Role (Single Select) */}
                <FormControl fullWidth size="small" sx={{ mt: 1 }}>
                  <InputLabel id="main-admin-role-label">
                    ප්‍රධාන නිලධාරී තනතුර (Main Admin Role)
                  </InputLabel>
                  <Select
                    labelId="main-admin-role-label"
                    value={selectedMainRole}
                    label="ප්‍රධාන නිලධාරී තනතුර (Main Admin Role)"
                    onChange={(e) => {
                      const nextMain = e.target.value
                      const keptSubs = selectedRoles.filter(
                        (r) => !MAIN_ROLE_VALUES.includes(r)
                      )
                      setSelectedRoles(nextMain ? [nextMain, ...keptSubs] : keptSubs)
                    }}
                  >
                    <MenuItem value="">
                      <em>නැත (None)</em>
                    </MenuItem>
                    {MAIN_OFFICER_ROLES.map((role) => (
                      <MenuItem key={role.value} value={role.value}>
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
                          <span>
                            {role.label} ({role.en})
                          </span>
                        </Box>
                      </MenuItem>
                    ))}
                  </Select>
                  <FormHelperText>
                    සාමාජිකයෙකුට ප්‍රධාන තනතුරක් එකක් පමණක් පැවරිය හැක.
                  </FormHelperText>
                </FormControl>

                {/* Supporting / Sub Roles (Checkboxes) */}
                <Box
                  sx={{
                    mt: 2.5,
                    p: 2,
                    borderRadius: 2,
                    border: "1px solid #e2e8f0",
                    bgcolor: "#f8fafc",
                  }}
                >
                  <Typography
                    variant="subtitle2"
                    sx={{ fontWeight: 700, color: "#0f766e" }}
                  >
                    සහායක / අනු නිලධාරී තනතුරු (Supporting / Sub Roles)
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: "block", mb: 1 }}
                  >
                    සාමාජිකයෙකුට අනු තනතුරු කිහිපයක් තෝරාගත හැක
                  </Typography>
                  <Divider sx={{ mb: 1 }} />
                  <FormGroup>
                    {SUB_OFFICER_ROLES.map((role) => {
                      const checked = selectedRoles.includes(role.value)
                      return (
                        <FormControlLabel
                          key={role.value}
                          control={
                            <Checkbox
                              size="small"
                              checked={checked}
                              onChange={() => toggleSubRole(role.value)}
                              sx={{
                                color: role.color,
                                "&.Mui-checked": { color: role.color },
                              }}
                            />
                          }
                          label={
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                              <Box
                                sx={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: "50%",
                                  bgcolor: role.color,
                                  flexShrink: 0,
                                }}
                              />
                              <Typography variant="body2" fontWeight={checked ? 700 : 500}>
                                {role.label} ({role.en})
                              </Typography>
                            </Box>
                          }
                        />
                      )
                    })}
                  </FormGroup>
                </Box>

                {selectedRoles.length > 0 && (
                  <Box sx={{ mt: 2 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", mb: 0.75, fontWeight: 600 }}
                    >
                      තෝරාගත් තනතුරු ({selectedRoles.length}):
                    </Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                      {selectedRoles.map((value) => (
                        <Chip
                          key={value}
                          label={getRoleLabel(value)}
                          size="small"
                          sx={{
                            backgroundColor: getRoleColor(value),
                            color: "white",
                            fontWeight: 600,
                          }}
                        />
                      ))}
                    </Box>
                  </Box>
                )}

                {selectedMember && (
                  <Box
                    sx={{
                      mt: 2,
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: "#f1f5f9",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      සාමාජික තොරතුරු
                    </Typography>
                    <Typography variant="body2" fontWeight={700}>
                      {selectedMember.name} (#{selectedMember.member_id})
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {selectedMember.area || "-"}
                      {selectedMember.mobile ? ` • ${selectedMember.mobile}` : ""}
                    </Typography>
                  </Box>
                )}
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={handleCloseDialog} disabled={loading}>
                අවලංගු කරන්න
              </Button>
              <Button
                onClick={handleAssignRoles}
                variant="contained"
                disabled={!selectedMember || selectedRoles.length === 0 || loading}
                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {loading ? "සුරකිමින්..." : "සුරකින්න"}
              </Button>
            </DialogActions>
          </Dialog>

          {/* Area Role Assignment Dialog */}
          <Dialog
            open={openAreaDialog}
            onClose={handleCloseAreaDialog}
            maxWidth="sm"
            fullWidth
          >
            <DialogTitle
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                fontWeight: 700,
              }}
            >
              <span>
                {selectedMember
                  ? `${selectedArea} — තනතුර සංස්කරණය`
                  : selectedArea && selectedAreaRole
                  ? `${selectedArea} — ${getRoleLabel(selectedAreaRole)}`
                  : "වසම් තනතුර පැවරීම"}
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={selectedYear}
                  sx={{ ml: 1, fontWeight: 700, verticalAlign: "middle" }}
                />
              </span>
              <IconButton
                onClick={handleCloseAreaDialog}
                aria-label="Close"
                size="small"
                disabled={loading}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 2.5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>වසම (Area)</InputLabel>
                  <Select
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                    label="වසම (Area)"
                  >
                    {AREAS.map((area) => (
                      <MenuItem key={area} value={area}>
                        {area}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel>තනතුර (Role)</InputLabel>
                  <Select
                    value={selectedAreaRole}
                    onChange={(e) => setSelectedAreaRole(e.target.value)}
                    label="තනතුර (Role)"
                  >
                    {AREA_ROLES.map((role) => (
                      <MenuItem key={role.value} value={role.value}>
                        {role.label} ({role.en})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <Autocomplete
                  options={members.filter((m) =>
                    selectedArea ? m.area?.startsWith(selectedArea) : true
                  )}
                  getOptionLabel={(option) =>
                    `${option.name} (#${option.member_id ?? option.memberId})${
                      option.area ? ` - ${option.area}` : ""
                    }`
                  }
                  isOptionEqualToValue={(opt, val) =>
                    Number(opt.member_id ?? opt.memberId) ===
                    Number(val?.member_id ?? val?.memberId)
                  }
                  value={selectedMember}
                  onChange={(_, newValue) => setSelectedMember(newValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="සාමාජිකයා තෝරන්න (Select Member)"
                      variant="outlined"
                      size="small"
                      fullWidth
                    />
                  )}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={handleCloseAreaDialog} disabled={loading}>
                අවලංගු කරන්න
              </Button>
              <Button
                onClick={handleAssignAreaRole}
                variant="contained"
                disabled={
                  !selectedMember || !selectedArea || !selectedAreaRole || loading
                }
                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {loading ? "සුරකිමින්..." : "සුරකින්න"}
              </Button>
            </DialogActions>
          </Dialog>

          {/* Add Adjudication Panel Member Dialog */}
          <Dialog
            open={openPanelDialog}
            onClose={handleClosePanelDialog}
            maxWidth="sm"
            fullWidth
          >
            <DialogTitle
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                fontWeight: 700,
              }}
            >
              <span>
                විනිශ්චය මණ්ඩලයට සාමාජිකයෙකු එක් කරන්න
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={selectedYear}
                  sx={{ ml: 1, fontWeight: 700, verticalAlign: "middle" }}
                />
              </span>
              <IconButton
                onClick={handleClosePanelDialog}
                aria-label="Close"
                size="small"
                disabled={loading}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box sx={{ pt: 1 }}>
                <Autocomplete
                  options={eligiblePanelMembers}
                  getOptionLabel={(option) =>
                    `${option.name} (#${option.member_id}) - ${option.area || ""}`
                  }
                  value={selectedPanelMember}
                  onChange={(_, newValue) => setSelectedPanelMember(newValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="සාමාජිකයා තෝරන්න (Select Member)"
                      variant="outlined"
                      size="small"
                      fullWidth
                      helperText="ප්‍රධාන නිලධාරීන්, කාරක සභිකයින් (Area Admin) සහ දැනටමත් මණ්ඩලයේ සිටින අය මෙම ලැයිස්තුවෙන් බැහැර කර ඇත."
                    />
                  )}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={handleClosePanelDialog} disabled={loading}>
                අවලංගු කරන්න
              </Button>
              <Button
                variant="contained"
                onClick={() => handleAddPanelMember(selectedPanelMember)}
                disabled={!selectedPanelMember || loading}
                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {loading ? "සුරකිමින්..." : "එක් කරන්න"}
              </Button>
            </DialogActions>
          </Dialog>

          {/* Copy Committee Year Dialog */}
          <Dialog
            open={openCopyDialog}
            onClose={handleCloseCopyDialog}
            maxWidth="xs"
            fullWidth
          >
            <DialogTitle
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                fontWeight: 700,
              }}
            >
              <span>නව වසරක් සඳහා මණ්ඩලය පිටපත් කරන්න</span>
              <IconButton
                onClick={handleCloseCopyDialog}
                aria-label="Close"
                size="small"
                disabled={loading}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 2.5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>මූලාශ්‍ර වසර (Source Year)</InputLabel>
                  <Select
                    value={copySourceYear}
                    label="මූලාශ්‍ර වසර (Source Year)"
                    onChange={(e) => setCopySourceYear(Number(e.target.value))}
                  >
                    {availableYears.map((yr) => (
                      <MenuItem key={yr} value={yr}>
                        {yr}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="ඉලක්ක වසර (Target Year)"
                  value={copyTargetYear}
                  onChange={(e) => setCopyTargetYear(e.target.value)}
                  inputProps={{ min: 2000, max: 2100 }}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={handleCloseCopyDialog} disabled={loading}>
                අවලංගු කරන්න
              </Button>
              <Button
                onClick={handleCopyYear}
                variant="contained"
                disabled={
                  !copySourceYear ||
                  !copyTargetYear ||
                  Number(copySourceYear) === Number(copyTargetYear) ||
                  loading
                }
                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {loading ? "සුරකිමින්..." : "පිටපත් කරන්න"}
              </Button>
            </DialogActions>
          </Dialog>
        </Box>

        <ConfirmDialog
          open={removeConfirm.open}
          title="තනතුර ඉවත් කිරීම තහවුරු කරන්න"
          message={
            removeConfirm.type === "panel"
              ? `${selectedYear} වසර සඳහා විනිශ්චය මණ්ඩලයෙන් ${removeConfirm.member?.name || ""} (#${removeConfirm.member?.memberId || ""}) ඉවත් කරන්නද?`
              : removeConfirm.type === "area"
              ? `${selectedYear} වසර සඳහා ${removeConfirm.areaOfficer?.area || ""} වසමේ ${removeConfirm.roleLabel || removeConfirm.areaOfficer?.role || ""} තනතුරින් ${removeConfirm.areaOfficer?.name || ""} ඉවත් කරන්නද?`
              : `${selectedYear} වසර සඳහා ${removeConfirm.member?.name || ""} ගෙන් ${removeConfirm.roleLabel || removeConfirm.roleValue || ""} තනතුර ඉවත් කරන්නද?`
          }
          loading={loading}
          onClose={() =>
            setRemoveConfirm({
              open: false,
              type: null,
              member: null,
              roleValue: "",
              roleLabel: "",
              areaOfficer: null,
            })
          }
          onConfirm={handleConfirmRemove}
        />
      </AuthComponent>
    </Layout>
  )
}

export default RoleManagement
