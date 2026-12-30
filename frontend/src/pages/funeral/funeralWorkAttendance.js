import React, { useState, useEffect, useRef, useMemo } from "react"
import {
  Avatar,
  Box,
  Button,
  Typography,
  Select,
  MenuItem,
  ListSubheader,
  FormControl,
  InputLabel,
  Chip,
  Collapse,
  Divider,
  Grid,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  Alert,
  Paper,
  CircularProgress
} from "@mui/material"
import CalendarIcon from "@mui/icons-material/CalendarToday"
import CheckBoxIcon from "@mui/icons-material/CheckBox"
import CheckBoxOutlineBlankIcon from "@mui/icons-material/CheckBoxOutlineBlank"
import EngineeringIcon from "@mui/icons-material/Engineering"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import LocationIcon from "@mui/icons-material/LocationOn"
import PersonIcon from "@mui/icons-material/Person"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import SaveIcon from "@mui/icons-material/Save"
import Layout from "../../components/layout"
import { navigate } from "gatsby"
import api from "../../utils/api"
import { getFineSettings } from "../../utils/settingsHelper"
import { groupByYear } from "../../utils/groupByYear"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function FuneralWorkAttendance() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Funeral selection
  const [availableFunerals, setAvailableFunerals] = useState([])
  const [selectedFuneralId, setSelectedFuneralId] = useState("")
  const [selectedFuneral, setSelectedFuneral] = useState(null)
  const [loading, setLoading] = useState(false)
  const [fetchingFuneral, setFetchingFuneral] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const requestSeqRef = useRef(0)

  // Fine amounts from database
  const [fineAmounts, setFineAmounts] = useState({
    funeralWorkFine: 1000,
    cemeteryWorkFine: 1000,
    funeralAttendanceFine: 100
  })

  // Attendance tracking
  const [cemeteryAttendance, setCemeteryAttendance] = useState({})
  const [funeralAttendance, setFuneralAttendance] = useState({})
  const [funeralWorkAbsents, setFuneralWorkAbsents] = useState([])
  const [cemeteryWorkAbsents, setCemeteryWorkAbsents] = useState([])
  const [originalFuneralWorkAbsents, setOriginalFuneralWorkAbsents] = useState([])
  const [originalCemeteryWorkAbsents, setOriginalCemeteryWorkAbsents] = useState([])
  const [hasChanges, setHasChanges] = useState(false)
  const [showFinedMembers, setShowFinedMembers] = useState(false)

  const isViceSecretary = roles.includes("vice-secretary")
  const groupedFunerals = useMemo(() => groupByYear(availableFunerals), [availableFunerals])
  const recentFunerals = useMemo(() => availableFunerals.slice(0, 6), [availableFunerals])

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    console.log("Auth state change:", { isAuthenticated, roles })
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("vice-chairman"))) {
      console.log("Access denied: not authenticated or insufficient roles")
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("vice-chairman"))) {
      console.log("Waiting for authentication...")
      return
    }

    console.log("Fetching available funerals and fine settings...")
    fetchAvailableFunerals()
    fetchFineSettings()
  }, [isAuthenticated, roles])

  const fetchFineSettings = async () => {
    try {
      const settings = await getFineSettings()
      setFineAmounts(settings)
      console.log("Fine settings loaded:", settings)
    } catch (error) {
      console.error("Error fetching fine settings:", error)
      // Keep default values if fetch fails
    }
  }

  const fetchAvailableFunerals = async () => {
    try {
      setLoading(true)
      setError("")
      const response = await api.get(`${baseUrl}/funeral/getAvailableFunerals`)
      console.log("Funerals response:", response.data)
      setAvailableFunerals(response.data.funerals || [])
    } catch (error) {
      console.error("Error fetching funerals:", error)
      if (error.response?.status === 401 || error.response?.status === 403) {
        setError("ඔබට මෙම තොරතුරු බලන්න අවසරයක් නොමැත")
        navigate("/login/user-login")
      } else if (error.response?.status === 500) {
        setError("සේවාදායක දෝෂයක්: " + (error.response?.data?.error || "අනාමික දෝෂයක්"))
      } else {
        setError("අවමංගල්‍ය උත්සව ලබා ගැනීමේදී දෝෂයක් ඇති විය: " + (error.message || "නොදන්නා දෝෂයක්"))
      }
    } finally {
      setLoading(false)
    }
  }

  const clearFuneralWorkDetails = () => {
    setSelectedFuneral(null)
    setCemeteryAttendance({})
    setFuneralAttendance({})
    setFuneralWorkAbsents([])
    setCemeteryWorkAbsents([])
    setOriginalFuneralWorkAbsents([])
    setOriginalCemeteryWorkAbsents([])
    setHasChanges(false)
  }

  const fetchFuneralDetails = async (funeralId) => {
    const reqId = ++requestSeqRef.current
    try {
      setFetchingFuneral(true)
      setError("")
      console.log("Fetching funeral details for ID:", funeralId)
      const response = await api.get(`${baseUrl}/funeral/getFuneralById/${funeralId}`)
      if (reqId !== requestSeqRef.current) return
      console.log("Funeral details response:", response.data)
      const funeral = response.data.funeral
      setSelectedFuneral(funeral)
      
      // Fetch actual fine amounts for this funeral from member documents
      try {
        const fineResponse = await api.get(`${baseUrl}/funeral/workFineAmounts/${funeralId}`)
        if (reqId !== requestSeqRef.current) return
        console.log("Fine amounts response:", fineResponse.data)
        if (fineResponse.data.success && fineResponse.data.fineAmounts) {
          setFineAmounts(prev => ({
            ...prev,
            funeralWorkFine: fineResponse.data.fineAmounts.funeralWorkFine,
            cemeteryWorkFine: fineResponse.data.fineAmounts.cemeteryWorkFine
          }))
          console.log("Updated fine amounts from member documents:", fineResponse.data.fineAmounts)
        }
      } catch (fineError) {
        console.error("Error fetching fine amounts, using current settings:", fineError)
        // Keep existing fine amounts from settings if fetch fails
      }
      
      // Initialize attendance states with current saved data
      const cemeteryAtt = {}
      const funeralAtt = {}
      const funeralAbsents = funeral.funeralWorkAbsents || []
      const cemeteryAbsents = funeral.cemeteryWorkAbsents || []
      
      funeral.cemeteryAssignments?.forEach(member => {
        cemeteryAtt[member.member_id] = !cemeteryAbsents.includes(member.member_id)
      })
      
      funeral.funeralAssignments?.forEach(member => {
        funeralAtt[member.member_id] = !funeralAbsents.includes(member.member_id)
      })
      
      setCemeteryAttendance(cemeteryAtt)
      setFuneralAttendance(funeralAtt)
      setFuneralWorkAbsents([...funeralAbsents])
      setCemeteryWorkAbsents([...cemeteryAbsents])
      setOriginalFuneralWorkAbsents([...funeralAbsents])
      setOriginalCemeteryWorkAbsents([...cemeteryAbsents])
      setHasChanges(false)
      
    } catch (error) {
      if (reqId !== requestSeqRef.current) return
      console.error("Error fetching funeral details:", error)
      if (error.response?.status === 404) {
        setError("අවමංගල්‍ය උත්සවය සොයා ගත නොහැක")
      } else if (error.response?.status === 401 || error.response?.status === 403) {
        setError("ඔබට මෙම තොරතුරු බලන්න අවසරයක් නොමැත")
        navigate("/login/user-login")
      } else if (error.response?.status === 500) {
        setError("සේවාදායක දෝෂයක්: " + (error.response?.data?.error || "අනාමික දෝෂයක්"))
      } else {
        setError("අවමංගල්‍ය තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය: " + (error.message || "නොදන්නා දෝෂයක්"))
      }
    } finally {
      if (reqId === requestSeqRef.current) {
        setFetchingFuneral(false)
      }
    }
  }

  const selectFuneralById = (funeralId) => {
    setSelectedFuneralId(funeralId)
    clearFuneralWorkDetails()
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

  const resetSelection = () => {
    requestSeqRef.current++
    setFetchingFuneral(false)
    setSelectedFuneralId("")
    clearFuneralWorkDetails()
    setShowFinedMembers(false)
    setError("")
    setSuccess("")
  }

  const handleSetAllCemetery = (isPresent) => {
    if (!isViceSecretary || !selectedFuneral?.cemeteryAssignments) return
    const nextAtt = {}
    const nextAbsents = []
    selectedFuneral.cemeteryAssignments.forEach((member) => {
      nextAtt[member.member_id] = isPresent
      if (!isPresent) nextAbsents.push(member.member_id)
    })
    setCemeteryAttendance(nextAtt)
    setCemeteryWorkAbsents(nextAbsents)
    const funeralChanged =
      JSON.stringify([...funeralWorkAbsents].sort()) !==
      JSON.stringify([...originalFuneralWorkAbsents].sort())
    const cemeteryChanged =
      JSON.stringify([...nextAbsents].sort()) !==
      JSON.stringify([...originalCemeteryWorkAbsents].sort())
    setHasChanges(funeralChanged || cemeteryChanged)
  }

  const handleSetAllFuneral = (isPresent) => {
    if (!isViceSecretary || !selectedFuneral?.funeralAssignments) return
    const nextAtt = {}
    const nextAbsents = []
    selectedFuneral.funeralAssignments.forEach((member) => {
      nextAtt[member.member_id] = isPresent
      if (!isPresent) nextAbsents.push(member.member_id)
    })
    setFuneralAttendance(nextAtt)
    setFuneralWorkAbsents(nextAbsents)
    const funeralChanged =
      JSON.stringify([...nextAbsents].sort()) !==
      JSON.stringify([...originalFuneralWorkAbsents].sort())
    const cemeteryChanged =
      JSON.stringify([...cemeteryWorkAbsents].sort()) !==
      JSON.stringify([...originalCemeteryWorkAbsents].sort())
    setHasChanges(funeralChanged || cemeteryChanged)
  }

  const handleCemeteryAttendanceChange = (memberId, isPresent) => {
    if (!isViceSecretary) return
    setCemeteryAttendance(prev => ({
      ...prev,
      [memberId]: isPresent
    }))
    
    // Update cemetery work absents
    const newAbsents = isPresent
      ? cemeteryWorkAbsents.filter(id => id !== memberId)
      : cemeteryWorkAbsents.includes(memberId) ? cemeteryWorkAbsents : [...cemeteryWorkAbsents, memberId]
    
    setCemeteryWorkAbsents(newAbsents)
    
    // Check if there are changes
    const funeralChanged = JSON.stringify([...funeralWorkAbsents].sort()) !== JSON.stringify([...originalFuneralWorkAbsents].sort())
    const cemeteryChanged = JSON.stringify([...newAbsents].sort()) !== JSON.stringify([...originalCemeteryWorkAbsents].sort())
    setHasChanges(funeralChanged || cemeteryChanged)
  }

  const handleFuneralAttendanceChange = (memberId, isPresent) => {
    if (!isViceSecretary) return
    setFuneralAttendance(prev => ({
      ...prev,
      [memberId]: isPresent
    }))
    
    // Update funeral work absents
    const newAbsents = isPresent
      ? funeralWorkAbsents.filter(id => id !== memberId)
      : funeralWorkAbsents.includes(memberId) ? funeralWorkAbsents : [...funeralWorkAbsents, memberId]
    
    setFuneralWorkAbsents(newAbsents)
    
    // Check if there are changes
    const funeralChanged = JSON.stringify([...newAbsents].sort()) !== JSON.stringify([...originalFuneralWorkAbsents].sort())
    const cemeteryChanged = JSON.stringify([...cemeteryWorkAbsents].sort()) !== JSON.stringify([...originalCemeteryWorkAbsents].sort())
    setHasChanges(funeralChanged || cemeteryChanged)
  }

  const handleSaveAttendance = async () => {
    if (!selectedFuneralId) {
      setError("අවමංගල්‍ය උත්සවයක් තෝරන්න")
      return
    }

    try {
      setLoading(true)
      setError("")
      setSuccess("")
      
      const attendanceData = {
        funeralId: selectedFuneralId,
        funeralWorkAbsents: funeralWorkAbsents,
        cemeteryWorkAbsents: cemeteryWorkAbsents
      }

      const response = await api.post(`${baseUrl}/funeral/updateWorkAttendance`, attendanceData)
      
      const { 
        funeralFinesAdded = 0, 
        funeralFinesRemoved = 0,
        cemeteryFinesAdded = 0,
        cemeteryFinesRemoved = 0,
        eventFinesRemoved = 0
      } = response.data
      
      let successMsg = "සුසාන භුමි කටයුතු පැමිණීම සාර්ථකව යාවත්කාලීන කරන ලදී"
      
      const totalFinesAdded = funeralFinesAdded + cemeteryFinesAdded
      const totalFinesRemoved = funeralFinesRemoved + cemeteryFinesRemoved + eventFinesRemoved
      
      if (totalFinesAdded > 0 && totalFinesRemoved > 0) {
        let msg = ` (දඩ ${totalFinesAdded}ක් එකතු කර ${totalFinesRemoved}ක් ඉවත් කරන ලදී`
        if (eventFinesRemoved > 0) {
          msg += `, අවමංගල්‍ය දඩ ${eventFinesRemoved}ක් වැඩ දඩය සමග ප්‍රතිස්ථාපනය කරන ලදී`
        }
        msg += ')'
        successMsg += msg
      } else if (totalFinesAdded > 0) {
        let msg = ` (දඩ ${totalFinesAdded}ක් එකතු කරන ලදී`
        if (eventFinesRemoved > 0) {
          msg += `, අවමංගල්‍ය දඩ ${eventFinesRemoved}ක් ප්‍රතිස්ථාපනය කරන ලදී`
        }
        msg += ')'
        successMsg += msg
      } else if (totalFinesRemoved > 0) {
        successMsg += ` (දඩ ${totalFinesRemoved}ක් ඉවත් කරන ලදී)`
      }
      
      setSuccess(successMsg)
      
      // Update original data to reflect current state
      setOriginalFuneralWorkAbsents([...funeralWorkAbsents])
      setOriginalCemeteryWorkAbsents([...cemeteryWorkAbsents])
      setHasChanges(false)
      
      // Clear success message after 5 seconds
      setTimeout(() => setSuccess(""), 5000)
      
    } catch (error) {
      console.error("Error saving attendance:", error)
      setError(error.response?.data?.message || "පැමිණීම සුරැකීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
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
    
    console.log("Getting deceased name for:", funeral.deceased_id, funeral.member_id._id)
    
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

  const cemPresent = Object.values(cemeteryAttendance).filter(Boolean).length
  const cemTotal = selectedFuneral?.cemeteryAssignments?.length || 0
  const funPresent = Object.values(funeralAttendance).filter(Boolean).length
  const funTotal = selectedFuneral?.funeralAssignments?.length || 0
  const totalAbsentWorkers = funeralWorkAbsents.length + cemeteryWorkAbsents.length
  const totalWorkFine =
    funeralWorkAbsents.length * fineAmounts.funeralWorkFine +
    cemeteryWorkAbsents.length * fineAmounts.cemeteryWorkFine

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
                <EngineeringIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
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
                  සුසන භූමි කටයුතු පැමිණීම
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.5, fontSize: { xs: "0.82rem", sm: "0.9rem" } }}
                >
                  සුසන භූමි හා අවමංගල්‍ය කටයුතු පැවරීම් පැමිණීම සලකුණු කිරීම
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

        {/* Funeral Selection */}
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
                onClick={resetSelection}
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

        {/* Empty State Quick-Pick Cards */}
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
                සුසන භූමි හා අවමංගල්‍ය කටයුතු පැමිණීම බැලීමට හෝ සටහන් කිරීමට අවමංගල්‍යයක් තෝරන්න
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

        {!fetchingFuneral && selectedFuneral && (
          <>
            {/* Combined Funeral Details & KPI Summary */}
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
                      {getDeceasedName(selectedFuneral)}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    <Chip
                      size="small"
                      icon={<PersonIcon sx={{ fontSize: 16 }} />}
                      label={`${selectedFuneral.member_id?.member_id ? `#${selectedFuneral.member_id.member_id} - ` : ""}${selectedFuneral.member_id?.name || ""}`}
                      sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 600 }}
                    />
                    <Chip
                      size="small"
                      icon={<CalendarIcon sx={{ fontSize: 14 }} />}
                      label={formatDate(selectedFuneral.date)}
                      sx={{ bgcolor: "#f1f5f9", color: "#334155", fontWeight: 600 }}
                    />
                    {selectedFuneral.member_id?.area && (
                      <Chip
                        size="small"
                        icon={<LocationIcon sx={{ fontSize: 16 }} />}
                        label={selectedFuneral.member_id.area}
                        sx={{ bgcolor: "#f1f5f9", color: "#334155", fontWeight: 600 }}
                      />
                    )}
                  </Box>
                </Box>

                <Divider sx={{ my: 2 }} />

                <Grid container spacing={1.5}>
                  <Grid item xs={6} sm={3}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#eef2ff", border: "1px solid #e0e7ff" }}>
                      <Typography variant="caption" sx={{ color: "#4338ca", fontWeight: 600 }}>
                        සුසන භූමි පැමිණි
                      </Typography>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e1b4b", lineHeight: 1.2 }}>
                        {cemPresent} / {cemTotal}
                      </Typography>
                      {cemeteryWorkAbsents.length > 0 && (
                        <Typography variant="caption" sx={{ color: "#b91c1c", fontWeight: 600 }}>
                          නොපැමිණි: {cemeteryWorkAbsents.length}
                        </Typography>
                      )}
                    </Box>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#ecfdf5", border: "1px solid #d1fae5" }}>
                      <Typography variant="caption" sx={{ color: "#047857", fontWeight: 600 }}>
                        අවමංගල්‍ය පැමිණි
                      </Typography>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: "#064e3b", lineHeight: 1.2 }}>
                        {funPresent} / {funTotal}
                      </Typography>
                      {funeralWorkAbsents.length > 0 && (
                        <Typography variant="caption" sx={{ color: "#b91c1c", fontWeight: 600 }}>
                          නොපැමිණි: {funeralWorkAbsents.length}
                        </Typography>
                      )}
                    </Box>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fef2f2", border: "1px solid #fee2e2" }}>
                      <Typography variant="caption" sx={{ color: "#b91c1c", fontWeight: 600 }}>
                        මුළු නොපැමිණි
                      </Typography>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: "#7f1d1d", lineHeight: 1.2 }}>
                        {totalAbsentWorkers}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fff7ed", border: "1px solid #fed7aa" }}>
                      <Typography variant="caption" sx={{ color: "#c2410c", fontWeight: 600 }}>
                        මුළු දඩ මුදල
                      </Typography>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: "#7c2d12", lineHeight: 1.2 }}>
                        රු. {totalWorkFine.toLocaleString()}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "#9a3412", fontSize: "0.7rem" }}>
                        සුසන: {(cemeteryWorkAbsents.length * fineAmounts.cemeteryWorkFine).toLocaleString()} | අව.: {(funeralWorkAbsents.length * fineAmounts.funeralWorkFine).toLocaleString()}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>

                {/* Collapsible Fined Members */}
                {totalAbsentWorkers > 0 && (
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
                        දඩ ගෙවන සාමාජිකයන් ({totalAbsentWorkers}) — රු. {totalWorkFine.toLocaleString()}
                      </Typography>
                      {showFinedMembers ? (
                        <ExpandLessIcon fontSize="small" color="error" />
                      ) : (
                        <ExpandMoreIcon fontSize="small" color="error" />
                      )}
                    </Box>
                    <Collapse in={showFinedMembers}>
                      <Box sx={{ p: 1.5, borderTop: "1px solid #fecaca", display: "flex", flexDirection: "column", gap: 1.5 }}>
                        {cemeteryWorkAbsents.length > 0 && (
                          <Box>
                            <Typography variant="caption" sx={{ color: "error.main", fontWeight: 700, display: "block", mb: 0.75 }}>
                              සුසන භූමි කටයුතු ({cemeteryWorkAbsents.length})
                            </Typography>
                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                              {[...cemeteryWorkAbsents]
                                .sort((a, b) => Number(a) - Number(b))
                                .map((memberId) => (
                                  <Chip
                                    key={`cem-${memberId}`}
                                    label={`${memberId} (රු.${fineAmounts.cemeteryWorkFine.toLocaleString()})`}
                                    size="small"
                                    color="error"
                                    variant="outlined"
                                    sx={{ fontSize: "0.75rem", bgcolor: "#fff" }}
                                  />
                                ))}
                            </Box>
                          </Box>
                        )}
                        {funeralWorkAbsents.length > 0 && (
                          <Box>
                            <Typography variant="caption" sx={{ color: "error.main", fontWeight: 700, display: "block", mb: 0.75 }}>
                              අවමංගල්‍ය කටයුතු ({funeralWorkAbsents.length})
                            </Typography>
                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                              {[...funeralWorkAbsents]
                                .sort((a, b) => Number(a) - Number(b))
                                .map((memberId) => (
                                  <Chip
                                    key={`fun-${memberId}`}
                                    label={`${memberId} (රු.${fineAmounts.funeralWorkFine.toLocaleString()})`}
                                    size="small"
                                    color="error"
                                    variant="outlined"
                                    sx={{ fontSize: "0.75rem", bgcolor: "#fff" }}
                                  />
                                ))}
                            </Box>
                          </Box>
                        )}
                      </Box>
                    </Collapse>
                  </Box>
                )}
              </CardContent>
            </Card>

            {/* Cemetery Assignments */}
            {selectedFuneral.cemeteryAssignments && selectedFuneral.cemeteryAssignments.length > 0 && (
              <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
                <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 1.5,
                      mb: 2,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                      <Typography variant="h6" sx={{ fontWeight: 700, color: "#1e293b" }}>
                        සුසන භූමි කටයුතු පැවරීම්
                      </Typography>
                      <Chip
                        size="small"
                        label={`දඩ රු. ${fineAmounts.cemeteryWorkFine.toLocaleString()}`}
                        color="warning"
                        variant="outlined"
                      />
                    </Box>
                    {isViceSecretary && (
                      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="success"
                          startIcon={<CheckBoxIcon />}
                          onClick={() => handleSetAllCemetery(true)}
                          disabled={loading}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          සියල්ල පැමිණි
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<CheckBoxOutlineBlankIcon />}
                          onClick={() => handleSetAllCemetery(false)}
                          disabled={loading}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          සියල්ල නොපැමිණි
                        </Button>
                      </Box>
                    )}
                  </Box>
                  <Grid container spacing={1.5}>
                    {selectedFuneral.cemeteryAssignments.map((member) => {
                      const isPresent = Boolean(cemeteryAttendance[member.member_id])
                      return (
                        <Grid item xs={12} sm={6} md={4} key={member._id}>
                          <Paper
                            variant="outlined"
                            onClick={() => {
                              if (!isViceSecretary || loading) return
                              handleCemeteryAttendanceChange(member.member_id, !isPresent)
                            }}
                            sx={{
                              p: 1.25,
                              borderRadius: 2,
                              bgcolor: isPresent ? "#f0fdf4" : "#fef2f2",
                              borderColor: isPresent ? "#86efac" : "#fca5a5",
                              cursor: isViceSecretary && !loading ? "pointer" : "default",
                              transition: "all 0.15s ease",
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                              "&:hover": isViceSecretary && !loading ? {
                                borderColor: isPresent ? "#22c55e" : "#ef4444",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                              } : {},
                            }}
                          >
                            <Checkbox
                              checked={isPresent}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => handleCemeteryAttendanceChange(member.member_id, e.target.checked)}
                              color={isPresent ? "success" : "error"}
                              disabled={!isViceSecretary || loading}
                              sx={{ p: 0.5 }}
                            />
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, color: "#0f172a" }}>
                                {member.member_id} - {member.name}
                              </Typography>
                              {!isPresent ? (
                                <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                  <Chip size="small" color="error" label="නොපැමිණි" sx={{ height: 20, fontSize: "0.7rem" }} />
                                  <Chip size="small" color="warning" label={`රු.${fineAmounts.cemeteryWorkFine.toLocaleString()}`} sx={{ height: 20, fontSize: "0.7rem" }} />
                                </Box>
                              ) : (
                                <Typography variant="caption" sx={{ color: "#15803d", fontWeight: 600 }}>
                                  පැමිණි
                                </Typography>
                              )}
                            </Box>
                          </Paper>
                        </Grid>
                      )
                    })}
                  </Grid>
                </CardContent>
              </Card>
            )}

            {/* Funeral Assignments */}
            {selectedFuneral.funeralAssignments && selectedFuneral.funeralAssignments.length > 0 && (
              <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
                <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 1.5,
                      mb: 2,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                      <Typography variant="h6" sx={{ fontWeight: 700, color: "#1e293b" }}>
                        අවමංගල්‍ය උත්සව කටයුතු පැවරීම්
                      </Typography>
                      <Chip
                        size="small"
                        label={`දඩ රු. ${fineAmounts.funeralWorkFine.toLocaleString()}`}
                        color="warning"
                        variant="outlined"
                      />
                    </Box>
                    {isViceSecretary && (
                      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="success"
                          startIcon={<CheckBoxIcon />}
                          onClick={() => handleSetAllFuneral(true)}
                          disabled={loading}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          සියල්ල පැමිණි
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<CheckBoxOutlineBlankIcon />}
                          onClick={() => handleSetAllFuneral(false)}
                          disabled={loading}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          සියල්ල නොපැමිණි
                        </Button>
                      </Box>
                    )}
                  </Box>
                  <Grid container spacing={1.5}>
                    {selectedFuneral.funeralAssignments.map((member) => {
                      const isPresent = Boolean(funeralAttendance[member.member_id])
                      return (
                        <Grid item xs={12} sm={6} md={4} key={member._id}>
                          <Paper
                            variant="outlined"
                            onClick={() => {
                              if (!isViceSecretary || loading) return
                              handleFuneralAttendanceChange(member.member_id, !isPresent)
                            }}
                            sx={{
                              p: 1.25,
                              borderRadius: 2,
                              bgcolor: isPresent ? "#f0fdf4" : "#fef2f2",
                              borderColor: isPresent ? "#86efac" : "#fca5a5",
                              cursor: isViceSecretary && !loading ? "pointer" : "default",
                              transition: "all 0.15s ease",
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                              "&:hover": isViceSecretary && !loading ? {
                                borderColor: isPresent ? "#22c55e" : "#ef4444",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                              } : {},
                            }}
                          >
                            <Checkbox
                              checked={isPresent}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => handleFuneralAttendanceChange(member.member_id, e.target.checked)}
                              color={isPresent ? "success" : "error"}
                              disabled={!isViceSecretary || loading}
                              sx={{ p: 0.5 }}
                            />
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, color: "#0f172a" }}>
                                {member.member_id} - {member.name}
                              </Typography>
                              {!isPresent ? (
                                <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                  <Chip size="small" color="error" label="නොපැමිණි" sx={{ height: 20, fontSize: "0.7rem" }} />
                                  <Chip size="small" color="warning" label={`රු.${fineAmounts.funeralWorkFine.toLocaleString()}`} sx={{ height: 20, fontSize: "0.7rem" }} />
                                </Box>
                              ) : (
                                <Typography variant="caption" sx={{ color: "#15803d", fontWeight: 600 }}>
                                  පැමිණි
                                </Typography>
                              )}
                            </Box>
                          </Paper>
                        </Grid>
                      )
                    })}
                  </Grid>
                </CardContent>
              </Card>
            )}

            {/* Save Button / Sticky Save Bar */}
            {isViceSecretary && (
              <Box
                sx={
                  hasChanges
                    ? {
                        position: "sticky",
                        bottom: 12,
                        zIndex: 20,
                        mt: 2,
                      }
                    : { textAlign: "center", mt: 2 }
                }
              >
                {hasChanges ? (
                  <Paper
                    elevation={6}
                    sx={{
                      px: 2.5,
                      py: 1.5,
                      borderRadius: 3,
                      bgcolor: "#1e293b",
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 1.5,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      සුරැකීමට නොගත් වෙනස්කම් ඇත
                    </Typography>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
                      onClick={handleSaveAttendance}
                      disabled={loading}
                      sx={{ px: 3, py: 1, borderRadius: 2, fontWeight: 700, textTransform: "none" }}
                    >
                      පැමිණීම සුරකින්න
                    </Button>
                  </Paper>
                ) : (
                  <>
                    <Button
                      variant="contained"
                      color="primary"
                      size="large"
                      startIcon={<SaveIcon />}
                      onClick={handleSaveAttendance}
                      disabled={loading || !hasChanges}
                      sx={{ px: 4, py: 1.25, borderRadius: 2, textTransform: "none", fontWeight: 700 }}
                    >
                      පැමිණීම සුරකින්න
                    </Button>
                    {!loading && (
                      <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                        වෙනස්කම් කිරීමෙන් පසුව සුරකින්න
                      </Typography>
                    )}
                  </>
                )}
              </Box>
            )}
          </>
        )}
      </section>
    </Layout>
  )
}
