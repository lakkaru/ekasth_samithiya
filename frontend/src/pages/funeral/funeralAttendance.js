import React, { useState, useEffect, useRef, useMemo } from "react"
import {
  Box,
  Button,
  Typography,
  Select,
  MenuItem,
  ListSubheader,
  Alert,
  Card,
  CardContent,
  Grid,
  Chip,
  FormControl,
  InputLabel,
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
  const [chartMeta, setChartMeta] = useState({
    memberIds: [],
    membersWithStatus: [],
    columnRanges: [],
  })
  const [importedAttendance, setImportedAttendance] = useState(null)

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
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman"))) {
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman"))) {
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

  const handleFuneralChange = (event) => {
    const funeralId = event.target.value
    setSelectedFuneralId(funeralId)
    clearFuneralDetails()
    setError("")
    setSuccess("")
    if (funeralId) {
      fetchFuneralDetails(funeralId)
    } else {
      requestSeqRef.current++
      setFetchingFuneral(false)
    }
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

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section>
        <Typography variant="h4" component="h1" gutterBottom sx={{ mb: 4, textAlign: "center" }}>
          අවමංගල්‍ය උත්සව පැමිණීම
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        {/* Funeral Selection Section */}
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <FormControl fullWidth sx={{ mb: 2 }}>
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
                      bgcolor: "#f5f5f5",
                      color: "primary.main",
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

            <Box sx={{ display: 'flex', gap: 2 }}>
              <Button
                variant="outlined"
                onClick={resetForm}
                disabled={loading || !selectedFuneralId}
              >
                Reset
              </Button>
            </Box>
          </CardContent>
        </Card>

        {/* Loading State */}
        {fetchingFuneral && (
          <Card sx={{ mb: 3 }}>
            <CardContent sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 5, gap: 2 }}>
              <CircularProgress />
              <Typography color="text.secondary">
                අවමංගල්‍ය තොරතුරු ලබා ගනිමින් පවතී...
              </Typography>
            </CardContent>
          </Card>
        )}

        {/* Funeral Information */}
        {currentFuneral && (
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1 }}>
                <Typography variant="h6">
                  අවමංගල්‍ය තොරතුරු
                </Typography>
                {currentFuneral.skipAttendanceFines && (
                  <Chip
                    label="නොපැමිණීම් දඩ අය නොකෙරේ"
                    color="warning"
                    size="small"
                    sx={{ fontWeight: 700 }}
                  />
                )}
              </Box>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <Typography><strong>දිනය:</strong> {formatDate(currentFuneral.date)}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography><strong>මියගත් අයගේ නම:</strong> {getDeceasedName(currentFuneral)}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography>
                    <strong>සාමාජිකයා:</strong> {currentFuneral.member_id?.member_id ? `#${currentFuneral.member_id.member_id} - ` : ""}{currentFuneral.member_id?.name}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography><strong>ප්‍රදේශය:</strong> {currentFuneral.member_id?.area}</Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography><strong>මුළු නොපැමිණි සාමාජිකයන්:</strong> {calculateFineEligibleAbsents().totalAbsents}</Typography>
                  {currentFuneral.exemptEventPresents?.length > 0 && (
                    <Typography color="success.main" sx={{ mt: 0.5 }}>
                      <strong>පැමිණි නිදහස් සාමාජිකයන්:</strong> {currentFuneral.exemptEventPresents.length}
                    </Typography>
                  )}
                  <Typography color="error" sx={{ fontSize: '0.9rem', mt: 1 }}>
                    <strong>දඩ මුදල (එක් අයෙකු සඳහා):</strong> රු. {process.env.GATSBY_FUNERAL_ATTENDANCE_FINE_VALUE || 100}
                  </Typography>
                  <Typography color="error" sx={{ fontSize: '0.9rem' }}>
                    <strong>මුළු දඩ මුදල:</strong> රු. {finedMembers.filter(member => member.fineAmount > 0).reduce((sum, member) => sum + member.fineAmount, 0)}
                  </Typography>

                  {roles.includes("vice-secretary") && (
                    <Box
                      sx={{
                        mt: 2,
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: skipAttendanceFines ? "#fff8e1" : "#f8fafc",
                        border: "1px solid",
                        borderColor: skipAttendanceFines ? "warning.main" : "#e0e0e0"
                      }}
                    >
                      <FormControlLabel
                        control={
                          <Switch
                            color="warning"
                            checked={skipAttendanceFines}
                            onChange={(e) => setSkipAttendanceFines(e.target.checked)}
                            disabled={loading}
                          />
                        }
                        label="මෙම අවමංගල්‍යය සඳහා නොපැමිණි සාමාජිකයන්ට දඩ අය නොකරන්න (Avoid assigning attendance fines for this funeral)"
                      />

                      {skipAttendanceFines ? (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                          නොපැමිණි සාමාජිකයන් සටහන් කළත් අවමංගල්‍ය පැමිණීමේ දඩ එකතු නොවේ (දැනට ඇති පැමිණීමේ දඩ ද සුරැකීමේදී ඉවත් කෙරේ).
                        </Alert>
                      ) : (
                        <TextField
                          size="small"
                          fullWidth
                          sx={{ mt: 1 }}
                          label="දඩයෙන් නිදහස් කළ යුතු සාමාජික අංක (Optional — Exempt specific IDs, e.g. 12, 45)"
                          value={fineExemptInput}
                          onChange={(e) => setFineExemptInput(e.target.value)}
                          disabled={loading}
                          helperText={
                            parseExemptMemberIds(fineExemptInput).length > 0
                              ? `නිදහස් කරන ලද සාමාජික අංක (${parseExemptMemberIds(fineExemptInput).length}): ${parseExemptMemberIds(fineExemptInput).join(", ")}`
                              : "විශේෂ හේතු මත දඩයෙන් නිදහස් කළ යුතු නොපැමිණි සාමාජික අංක කොමාවකින් වෙන් කර ඇතුළත් කරන්න."
                          }
                        />
                      )}

                      <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>
                        මෙම දඩ සැකසුම් වෙනස්කම් සුරැකීමට පහත &ldquo;පැමිණීම සුරකින්න&rdquo; බොත්තම ඔබන්න.
                      </Typography>
                    </Box>
                  )}
                </Grid>

                {/* Show fined members if any exist with non-zero fine amounts */}
                {finedMembers.filter(member => member.fineAmount > 0).length > 0 && (
                  <Grid item xs={12}>
                    <Typography variant="h6" sx={{ mt: 2, mb: 1, color: 'error.main' }}>
                      අවමංගල්‍ය නොපැමිණීම් දඩ ගෙවන සාමාජිකයන් ({finedMembers.filter(member => member.fineAmount > 0).length})
                    </Typography>
                    <Box sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 1,
                      maxHeight: '200px',
                      overflowY: 'auto',
                      p: 1.5,
                      border: '1px solid',
                      borderColor: 'error.main',
                      borderRadius: 1,
                      bgcolor: '#ffebee'
                    }}>
                      {finedMembers
                        .filter(member => member.fineAmount > 0)
                        .sort((a, b) => a.member_id - b.member_id)
                        .map(member => (
                          <Chip
                            key={member.member_id}
                            label={`${member.member_id} (රු.${member.fineAmount})`}
                            size="small"
                            color="error"
                            variant="outlined"
                            sx={{ fontSize: '0.75rem' }}
                          />
                        ))}
                    </Box>
                  </Grid>
                )}
              </Grid>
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

        {/* Show helpful message when no funeral is selected */}
        {!selectedFuneralId && !fetchingFuneral && (
          <Card sx={{ mt: 3, textAlign: 'center', py: 4 }}>
            <CardContent>
              <Typography variant="h6" color="text.secondary" gutterBottom>
                {isViceSecretary
                  ? "අවමංගල්‍ය පැමිණීම සටහන් කිරීම සඳහා"
                  : "අවමංගල්‍ය පැමිණීම සහ දඩ විස්තර බැලීම සඳහා"}
              </Typography>
              <Typography color="text.secondary">
                කරුණාකර ඉහත අවමංගල්‍ය උත්සවයක් තෝරන්න
              </Typography>
            </CardContent>
          </Card>
        )}
      </section>
    </Layout>
  )
}
