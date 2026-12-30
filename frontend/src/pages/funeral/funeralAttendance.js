import React, { useState, useEffect, useRef, useMemo } from "react"
import {
  Avatar,
  Box,
  Button,
  Typography,
  Select,
  MenuItem,
  ListSubheader,
  Alert,
  Card,
  CardContent,
  Collapse,
  Divider,
  Grid,
  Chip,
  FormControl,
  InputLabel,
  Paper,
  Switch,
  FormControlLabel,
  TextField,
  CircularProgress
} from "@mui/material"
import Layout from "../../components/layout"

import FuneralAttChart from "../../components/common/FuneralAttChart"
import FuneralAttendanceJsonImporter from "../../components/funeral/FuneralAttendanceJsonImporter"
import TwoColumnCameraScannerModal from "../../components/common/TwoColumnCameraScannerModal"
import PlaylistAddCheckIcon from "@mui/icons-material/PlaylistAddCheck"
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera"
import CalendarIcon from "@mui/icons-material/CalendarToday"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import FactCheckIcon from "@mui/icons-material/FactCheck"
import LocationIcon from "@mui/icons-material/LocationOn"
import PersonIcon from "@mui/icons-material/Person"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import TuneIcon from "@mui/icons-material/Tune"

import { navigate } from "gatsby"
import api from "../../utils/api"
import { getFineSettings } from "../../utils/settingsHelper"
import { groupByYear } from "../../utils/groupByYear"
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

function parseExemptMemberIds(raw) {
  if (!raw || !raw.trim()) return []
  const ids = raw
    .split(/[\s,;]+/)
    .map((token) => parseInt(token.trim(), 10))
    .filter((num) => Number.isInteger(num) && num > 0)
  return Array.from(new Set(ids)).sort((a, b) => a - b)
}

export default function FuneralAttendance() {
  // Authentication
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Funeral selection
  const [availableFunerals, setAvailableFunerals] = useState([])
  const [selectedFuneralId, setSelectedFuneralId] = useState("")
  const [currentFuneral, setCurrentFuneral] = useState(null)
  const [originalAbsents, setOriginalAbsents] = useState([])
  const [originalExemptPresents, setOriginalExemptPresents] = useState([])
  const [finedMembers, setFinedMembers] = useState([])

  // UI states
  const [loading, setLoading] = useState(false)
  const [fetchingFuneral, setFetchingFuneral] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const requestSeqRef = useRef(0)
  const [skipAttendanceFines, setSkipAttendanceFines] = useState(false)
  const [originalSkipAttendanceFines, setOriginalSkipAttendanceFines] = useState(false)
  const [fineExemptInput, setFineExemptInput] = useState("")
  const [originalFineExemptAbsents, setOriginalFineExemptAbsents] = useState([])
  const [importerOpen, setImporterOpen] = useState(false)
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false)
  const [showFineSettings, setShowFineSettings] = useState(false)
  const [showFinedMembers, setShowFinedMembers] = useState(false)
  const [chartMeta, setChartMeta] = useState({
    memberIds: [],
    membersWithStatus: [],
    columnRanges: [],
  })
  const [importedAttendance, setImportedAttendance] = useState(null)

  const recentFunerals = useMemo(
    () => availableFunerals.slice(0, 6),
    [availableFunerals]
  )

  const funeralExemptIds = useMemo(
    () =>
      (chartMeta.membersWithStatus || [])
        .filter((m) => m.isExempt || m.showStatus)
        .map((m) => Number(m.member_id)),
    [chartMeta.membersWithStatus]
  )

  // Fine settings
  const [fineSettings, setFineSettings] = useState({
    funeralAttendanceFine: 100,
    funeralWorkFine: 1000,
    cemeteryWorkFine: 1000
  })

  const isViceSecretary = roles.includes("vice-secretary")
  const groupedFunerals = useMemo(() => groupByYear(availableFunerals), [availableFunerals])

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("vice-chairman"))) {
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("vice-chairman"))) {
      return
    }

    // Fetch fine settings first
    const loadFineSettings = async () => {
      try {
        const settings = await getFineSettings()
        setFineSettings(settings)
      } catch (error) {
        // Keep default values if fetch fails
      }
    }
    loadFineSettings()

    // Fetch available funerals
    fetchAvailableFunerals()
  }, [isAuthenticated, roles])

  const fetchAvailableFunerals = async () => {
    try {
      setLoading(true)
      setError("")
      const response = await api.get(`${baseUrl}/funeral/getAvailableFunerals`)
      setAvailableFunerals(response.data.funerals || [])
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        setError("ඔබට මෙම තොරතුරු බලන්න අවසරයක් නොමැත")
        navigate("/login/user-login")
      } else {
        setError("අවමංගල්‍ය උත්සව ලබා ගැනීමේදී දෝෂයක් ඇති විය")
      }
    } finally {
      setLoading(false)
    }
  }

  const clearFuneralDetails = () => {
    setCurrentFuneral(null)
    setOriginalAbsents([])
    setOriginalExemptPresents([])
    setFinedMembers([])
    setImportedAttendance(null)
    setSkipAttendanceFines(false)
    setOriginalSkipAttendanceFines(false)
    setFineExemptInput("")
    setOriginalFineExemptAbsents([])
  }

  const fetchFuneralDetails = async (funeralId) => {
    const reqId = ++requestSeqRef.current
    try {
      setFetchingFuneral(true)
      setError("")
      const response = await api.get(`${baseUrl}/funeral/getFuneralById/${funeralId}`)
      if (reqId !== requestSeqRef.current) return
      const funeral = response.data.funeral
      setCurrentFuneral(funeral)
      setOriginalAbsents([...(funeral.eventAbsents || [])])
      setOriginalExemptPresents([...(funeral.exemptEventPresents || [])])
      const skipFlag = Boolean(funeral.skipAttendanceFines)
      const exemptList = Array.from(
        new Set((funeral.fineExemptAbsents || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))
      ).sort((a, b) => a - b)
      setSkipAttendanceFines(skipFlag)
      setOriginalSkipAttendanceFines(skipFlag)
      setOriginalFineExemptAbsents(exemptList)
      setFineExemptInput(exemptList.join(", "))

      // Load fined members for this funeral
      await loadFinedMembers(funeralId, reqId)
    } catch (error) {
      if (reqId !== requestSeqRef.current) return
      if (error.response?.status === 404) {
        setError("අවමංගල්‍ය උත්සවය සොයා ගත නොහැක")
      } else if (error.response?.status === 401 || error.response?.status === 403) {
        setError("ඔබට මෙම තොරතුරු බලන්න අවසරයක් නොමැත")
        navigate("/login/user-login")
      } else {
        setError("අවමංගල්‍ය තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය")
      }
    } finally {
      if (reqId === requestSeqRef.current) {
        setFetchingFuneral(false)
      }
    }
  }

  const selectFuneralById = (funeralId) => {
    setSelectedFuneralId(funeralId)
    clearFuneralDetails()
    setShowFineSettings(false)
    setShowFinedMembers(false)
    setError("")
    setSuccess("")
    if (funeralId) {
      fetchFuneralDetails(funeralId)
    } else {
      requestSeqRef.current++
      setFetchingFuneral(false)
    }
  }

  const handleFuneralChange = (event) => {
    selectFuneralById(event.target.value)
  }

  const saveAttendance = async ({ absentMemberIds, exemptPresentMemberIds = [] }) => {
    if (!selectedFuneralId) {
      setError("අවමංගල්‍ය උත්සවයක් තෝරන්න")
      return
    }

    // Check if there are changes (copy arrays before sorting to avoid state mutation)
    const currentAbsents = [...absentMemberIds].map(Number).sort((a, b) => a - b)
    const originalAbsentsSorted = [...originalAbsents].map(Number).sort((a, b) => a - b)
    const currentExemptPresents = [...exemptPresentMemberIds].map(Number).sort((a, b) => a - b)
    const originalExemptPresentsSorted = [...originalExemptPresents].map(Number).sort((a, b) => a - b)
    const parsedExemptIds = parseExemptMemberIds(fineExemptInput)
    const hasActualChanges =
      JSON.stringify(currentAbsents) !== JSON.stringify(originalAbsentsSorted) ||
      JSON.stringify(currentExemptPresents) !== JSON.stringify(originalExemptPresentsSorted) ||
      skipAttendanceFines !== originalSkipAttendanceFines ||
      JSON.stringify(parsedExemptIds) !== JSON.stringify(originalFineExemptAbsents)

    if (!hasActualChanges) {
      setError("කිසිම වෙනස්කමක් නොමැත")
      return
    }

    setLoading(true)
    setError("")
    setSuccess("")

    const absentData = {
      funeral_id: selectedFuneralId,
      absentArray: absentMemberIds,
      exemptPresentArray: exemptPresentMemberIds,
      skipAttendanceFines,
      fineExemptAbsents: parsedExemptIds
    }

    try {
      const response = await api.post(`${baseUrl}/funeral/funeralAbsents`, { absentData })
      const { finesAdded = 0, finesRemoved = 0, excludedFromFines = 0, excludedDueToExistingFines = 0 } = response.data

      let successMsg = "අවමංගල්‍ය පැමිණීම සාර්ථකව යාවත්කාලීන කරන ලදී"

      if (skipAttendanceFines) {
        successMsg += " (මෙම අවමංගල්‍යය සඳහා නොපැමිණීම් දඩ අය නොකරන ලදී)"
      }

      if (finesAdded > 0 && finesRemoved > 0) {
        successMsg += ` (දඩ ${finesAdded}ක් එකතු කර ${finesRemoved}ක් ඉවත් කරන ලදී)`
      } else if (finesAdded > 0) {
        successMsg += ` (දඩ ${finesAdded}ක් එකතු කරන ලදී)`
      } else if (finesRemoved > 0) {
        successMsg += ` (දඩ ${finesRemoved}ක් ඉවත් කරන ලදී)`
      }

      if (excludedFromFines > 0) {
        successMsg += ` (වැඩ පැවරුම්/නිදහස් සාමාජිකයන් ${excludedFromFines} දෙනෙකු දඩයෙන් හැර ගන්නා ලදී)`
      }

      if (excludedDueToExistingFines > 0) {
        successMsg += ` (දැනටමත් දඩ ඇති සාමාජිකයන් ${excludedDueToExistingFines} දෙනෙකු අමතර දඩයෙන් ගලවා ගන්නා ලදී)`
      }

      setSuccess(successMsg)
      setOriginalAbsents([...absentMemberIds])
      setOriginalExemptPresents([...exemptPresentMemberIds])
      setOriginalSkipAttendanceFines(skipAttendanceFines)
      setOriginalFineExemptAbsents(parsedExemptIds)

      // Scroll to top to show success message and updated information
      window.scrollTo({ top: 0, behavior: 'smooth' })

      // Clear success message after 5 seconds
      setTimeout(() => setSuccess(""), 5000)

      // Update current funeral data
      setCurrentFuneral(prev => ({
        ...prev,
        eventAbsents: absentMemberIds,
        exemptEventPresents: exemptPresentMemberIds,
        skipAttendanceFines,
        fineExemptAbsents: parsedExemptIds
      }))

      // Reload fined members to get updated fine status
      await loadFinedMembers(selectedFuneralId)
    } catch (error) {
      setError(error.response?.data?.message || "පැමිණීම සුරැකීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    requestSeqRef.current++
    setFetchingFuneral(false)
    setSelectedFuneralId("")
    clearFuneralDetails()
    setError("")
    setSuccess("")
  }

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('si-LK', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  const getDeceasedName = (funeral) => {
    if (!funeral || !funeral.member_id) return "නොදන්නා"

    // If deceased_id matches member_id, it's the member who died
    if (funeral.deceased_id && funeral.deceased_id.toString() === funeral.member_id._id.toString()) {
      return funeral.member_id.name || "නොදන්නා"
    }

    // Otherwise, look for the dependent
    const dependent = funeral.member_id.dependents?.find(
      dep => dep._id && dep._id.toString() === funeral.deceased_id?.toString()
    )

    return dependent?.name || "නොදන්නා"
  }

  // Calculate fine-eligible absent members (excluding assigned workers and removed members)
  const loadFinedMembers = async (funeralId, reqId = null) => {
    try {
      const response = await api.get(`${baseUrl}/funeral/getFuneralFines/${funeralId}`)
      if (reqId !== null && reqId !== requestSeqRef.current) return
      setFinedMembers(response.data.finedMembers || [])
    } catch (error) {
      if (reqId !== null && reqId !== requestSeqRef.current) return
      setFinedMembers([])
    }
  }

  const calculateFineEligibleAbsents = () => {
    if (!currentFuneral || !currentFuneral.eventAbsents) return {
      count: 0,
      totalFine: 0,
      totalAbsents: 0,
      excludedCount: 0,
      breakdown: { cemetery: 0, funeral: 0, removed: 0 }
    }

    const eventAbsents = currentFuneral.eventAbsents || []

    // Get members who should be excluded from fines
    const cemeteryAssignedIds = (currentFuneral.cemeteryAssignments || []).map(assignment => assignment.member_id)
    const funeralAssignedIds = (currentFuneral.funeralAssignments || []).map(assignment => assignment.member_id)
    const removedMemberIds = (currentFuneral.removedMembers || []).map(member => member.member_id)

    const excludedFromFines = [
      ...cemeteryAssignedIds,
      ...funeralAssignedIds,
      ...removedMemberIds
    ]

    // Count only absent members who are eligible for fines
    const fineEligibleAbsents = eventAbsents.filter(memberId => !excludedFromFines.includes(memberId))
    const fineAmount = fineSettings.funeralAttendanceFine

    // Calculate breakdown of excluded members
    const cemeteryExcluded = eventAbsents.filter(memberId => cemeteryAssignedIds.includes(memberId)).length
    const funeralExcluded = eventAbsents.filter(memberId => funeralAssignedIds.includes(memberId)).length
    const removedExcluded = eventAbsents.filter(memberId => removedMemberIds.includes(memberId)).length

    return {
      count: fineEligibleAbsents.length,
      totalFine: fineEligibleAbsents.length * fineAmount,
      totalAbsents: eventAbsents.length,
      excludedCount: eventAbsents.length - fineEligibleAbsents.length,
      breakdown: {
        cemetery: cemeteryExcluded,
        funeral: funeralExcluded,
        removed: removedExcluded
      }
    }
  }

  const positiveFinedMembers = useMemo(
    () =>
      finedMembers
        .filter((member) => member.fineAmount > 0)
        .sort((a, b) => a.member_id - b.member_id),
    [finedMembers]
  )
  const totalFineAmount = useMemo(
    () => positiveFinedMembers.reduce((sum, member) => sum + member.fineAmount, 0),
    [positiveFinedMembers]
  )
  const finePerMember = fineSettings.funeralAttendanceFine || 100
  const parsedExemptCount = parseExemptMemberIds(fineExemptInput).length

  const hasExternalFineChanges =
    skipAttendanceFines !== originalSkipAttendanceFines ||
    JSON.stringify(parseExemptMemberIds(fineExemptInput)) !==
      JSON.stringify(originalFineExemptAbsents)

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section>
        {/* Hero Header Banner */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: 3,
            p: { xs: 2.5, sm: 3.25 },
            mb: 3,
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
                  width: { xs: 44, sm: 52 },
                  height: { xs: 44, sm: 52 },
                  flexShrink: 0,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
                }}
              >
                <FactCheckIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h5"
                  component="h1"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.25rem", sm: "1.6rem" },
                    lineHeight: 1.25,
                    textShadow: "0 1px 2px rgba(0,0,0,0.15)",
                  }}
                >
                  අවමංගල්‍ය උත්සව පැමිණීම
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.5, fontSize: { xs: "0.82rem", sm: "0.9rem" } }}
                >
                  අවමංගල්‍ය පැමිණීම් සලකුණු කිරීම සහ දඩ කළමනාකරණය
                </Typography>
              </Box>
            </Box>
            {!isViceSecretary && (
              <Chip
                label="බැලීමට පමණි (Read-only)"
                size="small"
                sx={{
                  bgcolor: "rgba(255,255,255,0.18)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.45)",
                  fontWeight: 600,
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

        {success && (
          <Alert severity="success" sx={{ mb: 2, borderRadius: 2 }}>
            {success}
          </Alert>
        )}

        {/* Funeral Selection Section */}
        <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Box
              sx={{
                display: "flex",
                flexDirection: { xs: "column", sm: "row" },
                gap: 1.5,
                alignItems: { xs: "stretch", sm: "center" },
              }}
            >
              <FormControl fullWidth size="small">
                <InputLabel>අවමංගල්‍ය උත්සවය තෝරන්න</InputLabel>
                <Select
                  value={selectedFuneralId}
                  label="අවමංගල්‍ය උත්සවය තෝරන්න"
                  onChange={handleFuneralChange}
                  disabled={loading}
                >
                  <MenuItem value="">
                    <em>අවමංගල්‍ය උත්සවයක් තෝරන්න</em>
                  </MenuItem>
                  {groupedFunerals.flatMap(([year, funerals]) => [
                    <ListSubheader
                      key={`year-${year}`}
                      sx={{
                        fontWeight: "bold",
                        lineHeight: "34px",
                        bgcolor: "#eef2ff",
                        color: "#4338ca",
                      }}
                    >
                      {year}
                    </ListSubheader>,
                    ...funerals.map((funeral) => (
                      <MenuItem key={funeral._id} value={funeral._id} sx={{ pl: 3 }}>
                        {formatDate(funeral.date)} - {getDeceasedName(funeral)} ({funeral.member_id?.member_id ? `#${funeral.member_id.member_id} - ` : ""}{funeral.member_id?.name}{funeral.member_id?.area ? `, ${funeral.member_id.area}` : ""})
                      </MenuItem>
                    )),
                  ])}
                </Select>
              </FormControl>

              <Button
                variant="outlined"
                startIcon={<RestartAltIcon />}
                onClick={resetForm}
                disabled={loading || !selectedFuneralId}
                sx={{
                  flexShrink: 0,
                  height: 40,
                  borderRadius: 2,
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                යළි සකසන්න
              </Button>
            </Box>
          </CardContent>
        </Card>

        {/* Loading State */}
        {fetchingFuneral && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 5, gap: 2 }}>
              <CircularProgress size={32} />
              <Typography color="text.secondary">
                අවමංගල්‍ය තොරතුරු ලබා ගනිමින් පවතී...
              </Typography>
            </CardContent>
          </Card>
        )}

        {/* Funeral Information & KPI Summary */}
        {currentFuneral && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1.5,
                }}
              >
                <Box>
                  <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 600 }}>
                    අවමංගල්‍ය තොරතුරු
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    {getDeceasedName(currentFuneral)}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  <Chip
                    size="small"
                    icon={<PersonIcon sx={{ fontSize: 16 }} />}
                    label={`${currentFuneral.member_id?.member_id ? `#${currentFuneral.member_id.member_id} - ` : ""}${currentFuneral.member_id?.name || ""}`}
                    sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 600 }}
                  />
                  <Chip
                    size="small"
                    icon={<CalendarIcon sx={{ fontSize: 14 }} />}
                    label={formatDate(currentFuneral.date)}
                    sx={{ bgcolor: "#f1f5f9", color: "#334155", fontWeight: 600 }}
                  />
                  {currentFuneral.member_id?.area && (
                    <Chip
                      size="small"
                      icon={<LocationIcon sx={{ fontSize: 16 }} />}
                      label={currentFuneral.member_id.area}
                      sx={{ bgcolor: "#f1f5f9", color: "#334155", fontWeight: 600 }}
                    />
                  )}
                  {currentFuneral.skipAttendanceFines && (
                    <Chip
                      label="නොපැමිණීම් දඩ අය නොකෙරේ"
                      color="warning"
                      size="small"
                      sx={{ fontWeight: 700 }}
                    />
                  )}
                </Box>
              </Box>

              <Divider sx={{ my: 2 }} />

              {/* Compact KPI Stat Tiles */}
              <Grid container spacing={1.5}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fef2f2", border: "1px solid #fee2e2" }}>
                    <Typography variant="caption" sx={{ color: "#b91c1c", fontWeight: 600 }}>
                      මුළු නොපැමිණි
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#7f1d1d", lineHeight: 1.2 }}>
                      {calculateFineEligibleAbsents().totalAbsents}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#ecfdf5", border: "1px solid #d1fae5" }}>
                    <Typography variant="caption" sx={{ color: "#047857", fontWeight: 600 }}>
                      පැමිණි නිදහස්
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#064e3b", lineHeight: 1.2 }}>
                      {currentFuneral.exemptEventPresents?.length || 0}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>
                      දඩ මුදල (අයෙකුට)
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e293b", lineHeight: 1.2 }}>
                      රු. {Number(finePerMember).toLocaleString()}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fff7ed", border: "1px solid #fed7aa" }}>
                    <Typography variant="caption" sx={{ color: "#c2410c", fontWeight: 600 }}>
                      මුළු දඩ මුදල
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#7c2d12", lineHeight: 1.2 }}>
                      රු. {totalFineAmount.toLocaleString()}
                    </Typography>
                  </Box>
                </Grid>
              </Grid>

              {/* Collapsible Fine Exemption Settings (Vice-Secretary only) */}
              {roles.includes("vice-secretary") && (
                <Box
                  sx={{
                    mt: 2,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: skipAttendanceFines ? "warning.main" : "#e2e8f0",
                    bgcolor: skipAttendanceFines ? "#fffbeb" : "#f8fafc",
                    overflow: "hidden",
                  }}
                >
                  <Box
                    onClick={() => setShowFineSettings((prev) => !prev)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        setShowFineSettings((prev) => !prev)
                      }
                    }}
                    sx={{
                      px: 1.5,
                      py: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 1,
                      cursor: "pointer",
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                      <TuneIcon fontSize="small" color={skipAttendanceFines ? "warning" : "action"} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#1e293b" }}>
                        දඩ නිදහස් සැකසුම්
                      </Typography>
                      {skipAttendanceFines ? (
                        <Chip size="small" color="warning" label="දඩ අය නොකෙරේ" />
                      ) : parsedExemptCount > 0 ? (
                        <Chip size="small" color="info" variant="outlined" label={`නිදහස් අංක: ${parsedExemptCount}`} />
                      ) : null}
                    </Box>
                    {showFineSettings ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                  </Box>
                  <Collapse in={showFineSettings}>
                    <Box sx={{ px: 1.5, pb: 1.5, pt: 0.5, borderTop: "1px solid #e2e8f0" }}>
                      <FormControlLabel
                        control={
                          <Switch
                            color="warning"
                            checked={skipAttendanceFines}
                            onChange={(e) => setSkipAttendanceFines(e.target.checked)}
                            disabled={loading}
                          />
                        }
                        label="මෙම අවමංගල්‍යය සඳහා නොපැමිණි සාමාජිකයන්ට දඩ අය නොකරන්න"
                      />

                      {skipAttendanceFines ? (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                          නොපැමිණි සාමාජිකයන් සටහන් කළත් අවමංගල්‍ය පැමිණීමේ දඩ එකතු නොවේ (දැනට ඇති පැමිණීමේ දඩ ද සුරැකීමේදී ඉවත් කෙරේ).
                        </Alert>
                      ) : (
                        <TextField
                          size="small"
                          fullWidth
                          sx={{ mt: 1, bgcolor: "#fff" }}
                          label="දඩයෙන් නිදහස් කළ යුතු සාමාජික අංක (උදා: 12, 45)"
                          value={fineExemptInput}
                          onChange={(e) => setFineExemptInput(e.target.value)}
                          disabled={loading}
                          helperText={
                            parsedExemptCount > 0
                              ? `නිදහස් කරන ලද සාමාජික අංක (${parsedExemptCount}): ${parseExemptMemberIds(fineExemptInput).join(", ")}`
                              : "විශේෂ හේතු මත දඩයෙන් නිදහස් කළ යුතු නොපැමිණි සාමාජික අංක කොමාවකින් වෙන් කර ඇතුළත් කරන්න."
                          }
                        />
                      )}

                      <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>
                        මෙම දඩ සැකසුම් වෙනස්කම් සුරැකීමට පහත &ldquo;පැමිණීම සුරකින්න&rdquo; බොත්තම ඔබන්න.
                      </Typography>
                    </Box>
                  </Collapse>
                </Box>
              )}

              {/* Collapsible Fined Members Box */}
              {positiveFinedMembers.length > 0 && (
                <Box
                  sx={{
                    mt: 2,
                    border: "1px solid",
                    borderColor: "error.light",
                    borderRadius: 2,
                    bgcolor: "#fef2f2",
                    overflow: "hidden",
                  }}
                >
                  <Box
                    onClick={() => setShowFinedMembers((prev) => !prev)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        setShowFinedMembers((prev) => !prev)
                      }
                    }}
                    sx={{
                      px: 1.5,
                      py: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      cursor: "pointer",
                    }}
                  >
                    <Typography variant="subtitle2" sx={{ color: "error.main", fontWeight: 700 }}>
                      අවමංගල්‍ය නොපැමිණීම් දඩ ගෙවන සාමාජිකයන් ({positiveFinedMembers.length}) — රු. {totalFineAmount.toLocaleString()}
                    </Typography>
                    {showFinedMembers ? (
                      <ExpandLessIcon fontSize="small" color="error" />
                    ) : (
                      <ExpandMoreIcon fontSize="small" color="error" />
                    )}
                  </Box>
                  <Collapse in={showFinedMembers}>
                    <Box
                      sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 1,
                        maxHeight: "200px",
                        overflowY: "auto",
                        p: 1.5,
                        borderTop: "1px solid #fecaca",
                      }}
                    >
                      {positiveFinedMembers.map((member) => (
                        <Chip
                          key={member.member_id}
                          label={`${member.member_id} (රු.${member.fineAmount})`}
                          size="small"
                          color="error"
                          variant="outlined"
                          sx={{ fontSize: "0.75rem", bgcolor: "#fff" }}
                        />
                      ))}
                    </Box>
                  </Collapse>
                </Box>
              )}
            </CardContent>
          </Card>
        )}

        {/* Only show the attendance chart when a funeral is selected and loaded */}
        {selectedFuneralId && currentFuneral && (
          <>
            {roles.includes("vice-secretary") && (
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  flexWrap: "wrap",
                  gap: 1.5,
                  mb: 2,
                }}
              >
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<PlaylistAddCheckIcon />}
                  onClick={() => setImporterOpen(true)}
                  disabled={chartMeta.memberIds.length === 0 || loading}
                >
                  Import Attendance from JSON (NotebookLM)
                </Button>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<PhotoCameraIcon />}
                  onClick={() => setCameraScannerOpen(true)}
                  disabled={chartMeta.memberIds.length === 0 || loading}
                >
                  Scan Sheet with Camera (Offline)
                </Button>
              </Box>
            )}

            <FuneralAttChart
              chartName={"Funeral Attendance"}
              saveAttendance={saveAttendance}
              initialAbsents={originalAbsents}
              initialExemptPresents={originalExemptPresents}
              funeralId={selectedFuneralId}
              deceasedArea={currentFuneral?.member_id?.area || ""}
              eventDate={currentFuneral?.date || null}
              loading={loading}
              finedMembers={finedMembers}
              onMembersLoaded={setChartMeta}
              importedAttendance={importedAttendance}
              readOnly={!isViceSecretary}
              hasExternalChanges={hasExternalFineChanges}
            />

            {isViceSecretary && (
              <>
                <FuneralAttendanceJsonImporter
                  open={importerOpen}
                  onClose={() => setImporterOpen(false)}
                  funeralLabel={`${formatDate(currentFuneral.date)} - ${getDeceasedName(currentFuneral)}`}
                  memberIds={chartMeta.memberIds}
                  membersWithStatus={chartMeta.membersWithStatus}
                  columnRanges={chartMeta.columnRanges}
                  onApplyAttendance={(res) =>
                    setImportedAttendance({ ...res, timestamp: Date.now() })
                  }
                />
                <TwoColumnCameraScannerModal
                  open={cameraScannerOpen}
                  onClose={() => setCameraScannerOpen(false)}
                  title="Scan Funeral Attendance Sheet (Offline)"
                  sheetLabel={`${formatDate(currentFuneral.date)} - ${getDeceasedName(currentFuneral)}`}
                  activeMemberIds={chartMeta.memberIds}
                  exemptMemberIds={funeralExemptIds}
                  onApplyAttendance={(res) =>
                    setImportedAttendance({ ...res, timestamp: Date.now() })
                  }
                />
              </>
            )}
          </>
        )}

        {/* Quick recent funeral cards when none is selected */}
        {!selectedFuneralId && !fetchingFuneral && (
          <Paper
            elevation={0}
            sx={{
              borderRadius: 3,
              p: { xs: 2, sm: 2.5 },
              border: "1px solid #e2e8f0",
              bgcolor: "#fff",
            }}
          >
            <Box sx={{ mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 700, color: "#1e293b" }}>
                මෑතකාලීන අවමංගල්‍ය උත්සව
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {isViceSecretary
                  ? "අවමංගල්‍ය පැමිණීම සටහන් කිරීමට පහතින් හෝ ඉහත ලැයිස්තුවෙන් තෝරන්න"
                  : "අවමංගල්‍ය පැමිණීම සහ දඩ විස්තර බැලීමට පහතින් හෝ ඉහත ලැයිස්තුවෙන් තෝරන්න"}
              </Typography>
            </Box>
            {recentFunerals.length === 0 ? (
              <Box sx={{ py: 3, textAlign: "center", color: "text.secondary" }}>
                <Typography>කිසිදු අවමංගල්‍යයක් සොයා ගත නොහැක</Typography>
              </Box>
            ) : (
              <Grid container spacing={2}>
                {recentFunerals.map((funeral) => (
                  <Grid item xs={12} sm={6} md={4} key={funeral._id}>
                    <Paper
                      variant="outlined"
                      onClick={() => selectFuneralById(funeral._id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          selectFuneralById(funeral._id)
                        }
                      }}
                      sx={{
                        p: 2,
                        height: "100%",
                        borderRadius: 2.5,
                        borderColor: "#e2e8f0",
                        cursor: "pointer",
                        transition: "all 0.2s ease",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: 1.25,
                        "&:hover": {
                          borderColor: "#667eea",
                          bgcolor: "#f8faff",
                          transform: "translateY(-2px)",
                          boxShadow: "0 6px 18px rgba(102, 126, 234, 0.14)",
                        },
                      }}
                    >
                      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a", lineHeight: 1.35 }}>
                          {getDeceasedName(funeral)}
                        </Typography>
                        {funeral.member_id?.member_id && (
                          <Chip
                            size="small"
                            label={`#${funeral.member_id.member_id}`}
                            sx={{ bgcolor: "#eef2ff", color: "#4338ca", fontWeight: 700, fontSize: "0.72rem", flexShrink: 0 }}
                          />
                        )}
                      </Box>
                      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: "0.84rem" }}>
                          <CalendarIcon sx={{ fontSize: 15, color: "#667eea" }} />
                          <span>{formatDate(funeral.date)}</span>
                        </Box>
                        {funeral.member_id?.area && (
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: "0.84rem" }}>
                            <LocationIcon sx={{ fontSize: 15, color: "#667eea" }} />
                            <span>{funeral.member_id.area}</span>
                          </Box>
                        )}
                      </Box>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            )}
          </Paper>
        )}
      </section>
    </Layout>
  )
}
