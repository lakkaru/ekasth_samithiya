import React, { useState, useEffect, useMemo, useRef } from "react"
import {
  Avatar,
  Box,
  Button,
  TextField,
  Typography,
  Select,
  MenuItem,
  ListSubheader,
  Alert,
  Card,
  CardContent,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  FormControl,
  InputLabel,
  Chip,
  Paper,
  CircularProgress
} from "@mui/material"
import Layout from "../../components/layout"
import CommonWorkAttChart from "../../components/common/CommonWorkAttChart"
import TwoColumnCameraScannerModal from "../../components/common/TwoColumnCameraScannerModal"
import BasicDatePicker from "../../components/common/basicDatePicker"
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera"
import CalendarIcon from "@mui/icons-material/CalendarToday"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import HandymanIcon from "@mui/icons-material/Handyman"
import RestartAltIcon from "@mui/icons-material/RestartAlt"

import { navigate } from "gatsby"
import api from "../../utils/api"
import { getFineSettings } from "../../utils/settingsHelper"
import dayjs from "dayjs"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function CommonWorkAttendance() {
  // Authentication
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Form data
  const [selectedDate, setSelectedDate] = useState(dayjs())
  const [title, setTitle] = useState("")
  const [remarks, setRemarks] = useState("")

  // Work and attendance data
  const [currentWork, setCurrentWork] = useState(null)
  const [workId, setWorkId] = useState("")
  const [originalAbsents, setOriginalAbsents] = useState([])
  const [originalExemptPresents, setOriginalExemptPresents] = useState([])
  // Recent works for dropdown
  const [recentWorks, setRecentWorks] = useState([])
  const [loadingRecentWorks, setLoadingRecentWorks] = useState(false)

  // UI states
  const [loading, setLoading] = useState(false)
  const [fetchingWork, setFetchingWork] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [hasChanges, setHasChanges] = useState(false)
  const [isFormValid, setIsFormValid] = useState(false)
  const [titleTouched, setTitleTouched] = useState(false)
  const [showFinedMembers, setShowFinedMembers] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletingWork, setDeletingWork] = useState(false)
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false)
  const [chartMeta, setChartMeta] = useState({ activeMemberIds: [], exemptMemberIds: [] })
  const [importedAttendance, setImportedAttendance] = useState(null)
  const requestSeqRef = useRef(0)
  const skipNextDateLoadRef = useRef(false)

  // Fine settings
  const [fineSettings, setFineSettings] = useState({
    commonWorkFine: 500
  })

  // Check form validity
  useEffect(() => {
    setIsFormValid(title.trim() !== "")
  }, [title])

  // Fetch fine settings on mount
  useEffect(() => {
    const loadFineSettings = async () => {
      try {
        const settings = await getFineSettings()
        setFineSettings(settings)
      } catch (error) {
        console.error("Error loading fine settings:", error)
      }
    }
    loadFineSettings()
  }, [])

  const isViceSecretary = roles.includes("vice-secretary")

  // Fetch recent works when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      fetchRecentWorks(!isViceSecretary)
    }
  }, [isAuthenticated, isViceSecretary])

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman") || roles.includes("super-admin") || roles.includes("secretary") || roles.includes("vice-chairman"))) {
      navigate("/login/user-login")
    }
  }

  const clearWorkDetails = () => {
    setCurrentWork(null)
    setTitle("")
    setRemarks("")
    setOriginalAbsents([])
    setOriginalExemptPresents([])
    setImportedAttendance(null)
    setTitleTouched(false)
    setShowFinedMembers(false)
    setHasChanges(false)
  }

  // Load a work by id
  const loadWorkById = async (id) => {
    if (!id) return
    const reqId = ++requestSeqRef.current
    clearWorkDetails()
    setError("")
    setSuccess("")
    setFetchingWork(true)
    try {
      const response = await api.get(`${baseUrl}/commonwork/${id}`)
      if (reqId !== requestSeqRef.current) return
      const workData = response.data.commonWork
      if (workData) {
        setCurrentWork(workData)
        setWorkId(workData._id)
        setTitle(workData.title)
        setRemarks(workData.remarks || "")
        setOriginalAbsents([...(workData.absents || [])])
        setOriginalExemptPresents([...(workData.exemptPresents || [])])
        setImportedAttendance(null)
        setTitleTouched(false)
        setShowFinedMembers(false)
        setHasChanges(false)

        // Fetch actual fine amount from member documents
        try {
          const fineResponse = await api.get(`${baseUrl}/commonwork/fineAmount/${workData._id}`)
          if (reqId !== requestSeqRef.current) return
          if (fineResponse.data.success && fineResponse.data.fineAmount) {
            setFineSettings(prev => ({
              ...prev,
              commonWorkFine: fineResponse.data.fineAmount
            }))
          }
        } catch (fineError) {
          console.error("Error fetching fine amount by id, using current settings:", fineError)
        }

        // Update selectedDate to match the work's date without triggering a duplicate date fetch
        if (workData.date) {
          skipNextDateLoadRef.current = true
          setSelectedDate(dayjs(workData.date))
        }
      }
    } catch (error) {
      if (reqId !== requestSeqRef.current) return
      setError("පවතින වැඩ තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය")
    } finally {
      if (reqId === requestSeqRef.current) {
        setFetchingWork(false)
      }
    }
  }

  // Fetch common works for dropdown
  const fetchRecentWorks = async (selectLatestIfReadOnly = false) => {
    try {
      setLoadingRecentWorks(true)
      const res = await api.get(`${baseUrl}/commonwork?limit=500`)
      const works = res.data.commonWorks || []
      setRecentWorks(works)
      if (selectLatestIfReadOnly && works.length > 0) {
        const hasDateParam =
          typeof window !== "undefined" &&
          Boolean(new URLSearchParams(window.location.search).get("date"))
        if (!hasDateParam && works[0].date && dayjs(works[0].date).isValid()) {
          setSelectedDate(dayjs(works[0].date))
        }
      }
    } catch (err) {
      console.error('Error loading recent common works', err)
    } finally {
      setLoadingRecentWorks(false)
    }
  }

  const groupedRecentWorks = useMemo(() => {
    const sorted = [...recentWorks].sort(
      (a, b) => dayjs(b.date).valueOf() - dayjs(a.date).valueOf()
    )
    const groups = sorted.reduce((acc, work) => {
      const year = dayjs(work.date).isValid()
        ? dayjs(work.date).format("YYYY")
        : "Other"
      if (!acc[year]) acc[year] = []
      acc[year].push(work)
      return acc
    }, {})
    return Object.entries(groups).sort((a, b) => Number(b[0]) - Number(a[0]))
  }, [recentWorks])

  useEffect(() => {
    // Check URL parameters for date
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search)
      const dateParam = urlParams.get('date')
      if (dateParam && dayjs(dateParam).isValid()) {
        setSelectedDate(dayjs(dateParam))
      }
    }
  }, [])

  // Load existing work data when date changes
  useEffect(() => {
    if (selectedDate && isAuthenticated) {
      if (skipNextDateLoadRef.current) {
        skipNextDateLoadRef.current = false
        return
      }
      loadExistingWorkByDate(selectedDate.format("YYYY-MM-DD"))
    }
  }, [selectedDate, isAuthenticated])

  const loadExistingWorkByDate = async (date, { preserveSuccess = false, silentRefresh = false } = {}) => {
    const reqId = ++requestSeqRef.current
    if (silentRefresh) {
      setLoading(true)
    } else {
      clearWorkDetails()
      setWorkId("")
      setFetchingWork(true)
    }
    setError("")
    if (!preserveSuccess) {
      setSuccess("")
    }
    
    try {
      const response = await api.get(`${baseUrl}/commonwork/date?date=${date}`)
      if (reqId !== requestSeqRef.current) return
      const workData = response.data.commonWork
      
      if (workData) {
        // Load existing work data into form
        setCurrentWork(workData)
        setWorkId(workData._id)
        setTitle(workData.title)
        setRemarks(workData.remarks || "")
        setOriginalAbsents([...(workData.absents || [])])
        setOriginalExemptPresents([...(workData.exemptPresents || [])])
        setImportedAttendance(null)
        setTitleTouched(false)
        setShowFinedMembers(false)
        setHasChanges(false)
        
        // Fetch actual fine amount from member documents
        try {
          const fineResponse = await api.get(`${baseUrl}/commonwork/fineAmount/${workData._id}`)
          if (reqId !== requestSeqRef.current) return
          console.log("Fine amount response:", fineResponse.data)
          if (fineResponse.data.success && fineResponse.data.fineAmount) {
            setFineSettings(prev => ({
              ...prev,
              commonWorkFine: fineResponse.data.fineAmount
            }))
            console.log("Updated fine amount from member documents:", fineResponse.data.fineAmount)
          }
        } catch (fineError) {
          console.error("Error fetching fine amount, using current settings:", fineError)
          // Keep existing fine amount from settings if fetch fails
        }
        
      } else {
        // No existing work, reset form
        clearWorkDetails()
        setWorkId("")
        setError("")
        if (!preserveSuccess) setSuccess("")
      }
    } catch (error) {
      if (reqId !== requestSeqRef.current) return
      clearWorkDetails()
      setWorkId("")
      setError("පවතින වැඩ තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය")
    } finally {
      if (reqId === requestSeqRef.current) {
        if (silentRefresh) {
          setLoading(false)
        } else {
          setFetchingWork(false)
        }
      }
    }
  }

  const resetForm = () => {
    clearWorkDetails()
    setWorkId("")
    setError("")
    setSuccess("")
  }

  const saveAttendance = async ({ absentMemberIds, exemptPresentMemberIds = [] }) => {
    if (!isViceSecretary) return
    if (!isFormValid) {
      setError("කරුණාකර අවශ්‍ය ක්ෂේත්‍ර පුරවන්න")
      return
    }

    // Check if there are changes (for updates to already-marked works)
    if (currentWork && currentWork.attendanceMarked !== false) {
      const currentAbsents = [...absentMemberIds].map(Number).sort((a, b) => a - b)
      const originalAbsentsSorted = [...originalAbsents].map(Number).sort((a, b) => a - b)
      const currentExemptPresents = [...exemptPresentMemberIds].map(Number).sort((a, b) => a - b)
      const originalExemptPresentsSorted = [...originalExemptPresents].map(Number).sort((a, b) => a - b)
      const hasAttendanceChanges =
        JSON.stringify(currentAbsents) !== JSON.stringify(originalAbsentsSorted) ||
        JSON.stringify(currentExemptPresents) !== JSON.stringify(originalExemptPresentsSorted)
      
      const hasFormChanges = 
        title !== currentWork.title ||
        remarks !== (currentWork.remarks || "")
      
      if (!hasAttendanceChanges && !hasFormChanges) {
        setError("කිසිම වෙනස්කමක් නොමැත")
        return
      }
    }

    setLoading(true)
    setError("")
    setSuccess("")
    
    const workData = {
      date: selectedDate.toDate(),
      title: title.trim(),
      remarks: remarks.trim(),
      absentArray: absentMemberIds,
      exemptPresentArray: exemptPresentMemberIds
    }
    
    try {
      const response = await api.post(`${baseUrl}/commonwork/attendance`, { workData })
      
      const { isUpdate, stats } = response.data
      
      let successMsg = isUpdate ? 
        "සාමූහික වැඩ පැමිණීම සාර්ථකව යාවත්කාලීන කරන ලදී" : 
        "සාමූහික වැඩ පැමිණීම සාර්ථකව සුරකින ලදී"
      
      if (stats) {
        successMsg += ` (පැමිණි: ${stats.totalPresentMembers}, නොපැමිණි: ${stats.totalAbsentMembers}, පැමිණීම්: ${stats.attendanceRate}%)`
      }
      
      setSuccess(successMsg)
      setOriginalAbsents([...absentMemberIds])
      setOriginalExemptPresents([...exemptPresentMemberIds])
      setHasChanges(false)
      
      // Reload the work data to get updated information and refresh dropdown
      await loadExistingWorkByDate(selectedDate.format("YYYY-MM-DD"), { preserveSuccess: true, silentRefresh: true })
      fetchRecentWorks(false)
      
      // Scroll to top to show success message
      window.scrollTo({ top: 0, behavior: 'smooth' })
      
      // Clear success message after 5 seconds
      setTimeout(() => setSuccess(""), 5000)
      
    } catch (error) {
      setError(error.response?.data?.message || "පැමිණීම සුරැකීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
  }

  const handleDateChange = (newDate) => {
    setSelectedDate(newDate)
    setError("")
    setSuccess("")
  }

  const resetToToday = () => {
    setSelectedDate(dayjs())
    setError("")
    setSuccess("")
  }

  const handleDeleteDraftWork = async () => {
    if (!currentWork?._id) return
    setDeletingWork(true)
    setError("")
    setSuccess("")
    try {
      await api.delete(`${baseUrl}/commonwork/${currentWork._id}`)
      setDeleteDialogOpen(false)
      resetForm()
      setSuccess("සාමූහික වැඩය සාර්ථකව ඉවත් කරන ලදී")
      fetchRecentWorks(false)
    } catch (err) {
      setDeleteDialogOpen(false)
      setError(err.response?.data?.message || "සාමූහික වැඩය ඉවත් කිරීමේදී දෝෂයක් ඇති විය")
    } finally {
      setDeletingWork(false)
    }
  }

  const attendancePercent =
    currentWork && currentWork.totalExpectedMembers > 0
      ? ((currentWork.totalPresentMembers / currentWork.totalExpectedMembers) * 100).toFixed(1)
      : "0"
  const commonWorkFineAmount = fineSettings.commonWorkFine || 500
  const absentListSorted = currentWork?.absents
    ? [...currentWork.absents].sort((a, b) => a - b)
    : []
  const totalCommonWorkFine = absentListSorted.length * commonWorkFineAmount
  const quickRecentWorks = useMemo(() => recentWorks.slice(0, 6), [recentWorks])
  const isInitialCommonWorkSave = !currentWork || currentWork.attendanceMarked === false
  const hasFormMetaChanges =
    Boolean(currentWork && currentWork.attendanceMarked !== false) &&
    (title !== currentWork.title || remarks !== (currentWork.remarks || ""))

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
                <HandymanIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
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
                  සාමූහික වැඩ පැමිණීම
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.5, fontSize: { xs: "0.82rem", sm: "0.9rem" } }}
                >
                  සාමූහික වැඩ පැමිණීම් සලකුණු කිරීම, කැමරා ස්කෑන් සහ දඩ තොරතුරු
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

        {/* Merged Date Selection & Work Details Card */}
        <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1.5,
                mb: 2,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                  සාමූහික වැඩ තොරතුරු
                </Typography>
                {currentWork && currentWork.attendanceMarked === false ? (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    label="පැමිණීම තවම සටහන් කර නැත"
                    sx={{ fontWeight: 600 }}
                  />
                ) : currentWork ? (
                  <Chip
                    size="small"
                    color="success"
                    variant="outlined"
                    label="සටහන් කළ වැඩක්"
                    sx={{ fontWeight: 600 }}
                  />
                ) : isViceSecretary ? (
                  <Chip
                    size="small"
                    label="නව සාමූහික වැඩක්"
                    sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 600 }}
                  />
                ) : null}
              </Box>
              {(workId || title || remarks) && (
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                  {isViceSecretary && currentWork && currentWork.attendanceMarked === false && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteOutlineIcon />}
                      onClick={() => setDeleteDialogOpen(true)}
                      disabled={loading || deletingWork}
                      sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
                    >
                      ඉවත් කරන්න
                    </Button>
                  )}
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RestartAltIcon />}
                    onClick={() => {
                      requestSeqRef.current++
                      setFetchingWork(false)
                      resetForm()
                    }}
                    disabled={loading}
                    sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}
                  >
                    {isViceSecretary ? "නව වැඩක් / යළි සකසන්න" : "යළි සකසන්න"}
                  </Button>
                </Box>
              )}
            </Box>

            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={isViceSecretary ? 7 : 12}>
                <FormControl fullWidth size="small">
                  <InputLabel id="recent-works-label">පසුගිය සාමූහික වැඩ</InputLabel>
                  <Select
                    labelId="recent-works-label"
                    label="පසුගිය සාමූහික වැඩ"
                    value={workId || ""}
                    onChange={(e) => {
                      const id = e.target.value
                      setWorkId(id)
                      if (id) {
                        loadWorkById(id)
                      } else {
                        requestSeqRef.current++
                        setFetchingWork(false)
                        clearWorkDetails()
                        setError("")
                        setSuccess("")
                      }
                    }}
                  >
                    <MenuItem value="">-- තෝරන්න --</MenuItem>
                    {loadingRecentWorks ? (
                      <MenuItem disabled>පූරණය වෙමින්...</MenuItem>
                    ) : (
                      groupedRecentWorks.flatMap(([year, works]) => [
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
                        ...works.map((w) => (
                          <MenuItem key={w._id} value={w._id} sx={{ pl: 3 }}>
                            {`${dayjs(w.date).format("YYYY-MM-DD")} — ${w.title || "මාතෘකාවක් නැත"}${w.attendanceMarked === false ? " (පැමිණීම සටහන් කර නැත)" : ""}`}
                          </MenuItem>
                        )),
                      ])
                    )}
                  </Select>
                </FormControl>
              </Grid>

              {isViceSecretary && (
                <Grid item xs={12} md={5}>
                  <BasicDatePicker
                    selectedDate={selectedDate}
                    setSelectedDate={handleDateChange}
                  />
                </Grid>
              )}
            </Grid>

            {!fetchingWork && isViceSecretary && (
              <>
                <Divider sx={{ my: 2 }} />
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      size="small"
                      label="වැඩ මාතෘකාව *"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value)
                        if (!titleTouched) setTitleTouched(true)
                      }}
                      onBlur={() => setTitleTouched(true)}
                      disabled={loading}
                      error={titleTouched && title.trim() === ""}
                      helperText={
                        titleTouched && title.trim() === ""
                          ? "මාතෘකාව අවශ්‍යයි"
                          : "පැමිණීම සටහන් කිරීමට වැඩ මාතෘකාව ඇතුළත් කරන්න"
                      }
                    />
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      size="small"
                      multiline
                      maxRows={3}
                      label="විශේෂ සටහන්"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      disabled={loading}
                    />
                  </Grid>
                </Grid>
              </>
            )}
          </CardContent>
        </Card>

        {/* Loading State */}
        {fetchingWork && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 5, gap: 2 }}>
              <CircularProgress size={32} />
              <Typography color="text.secondary">
                සාමූහික වැඩ තොරතුරු ලබා ගනිමින් පවතී...
              </Typography>
            </CardContent>
          </Card>
        )}

        {/* Work Statistics KPI Card */}
        {!fetchingWork && currentWork && currentWork.attendanceMarked !== false && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1.5,
                  mb: 2,
                }}
              >
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                  පැමිණීම් සංඛ්‍යාලේඛන
                </Typography>
                {absentListSorted.length > 0 && (
                  <Chip
                    size="small"
                    color="error"
                    variant="outlined"
                    label={`දඩ: රු. ${commonWorkFineAmount.toLocaleString()} × ${absentListSorted.length} = රු. ${totalCommonWorkFine.toLocaleString()}`}
                    sx={{ fontWeight: 700 }}
                  />
                )}
              </Box>

              <Grid container spacing={1.5}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>
                      අපේක්ෂිත සාමාජිකයන්
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e293b", lineHeight: 1.2 }}>
                      {currentWork.totalExpectedMembers}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#ecfdf5", border: "1px solid #d1fae5" }}>
                    <Typography variant="caption" sx={{ color: "#047857", fontWeight: 600 }}>
                      පැමිණි සාමාජිකයන්
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#064e3b", lineHeight: 1.2 }}>
                      {currentWork.totalPresentMembers}
                    </Typography>
                    {currentWork.exemptPresents?.length > 0 && (
                      <Typography variant="caption" sx={{ color: "#047857", fontWeight: 600 }}>
                        නිදහස්: {currentWork.exemptPresents.length}
                      </Typography>
                    )}
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fef2f2", border: "1px solid #fee2e2" }}>
                    <Typography variant="caption" sx={{ color: "#b91c1c", fontWeight: 600 }}>
                      නොපැමිණි සාමාජිකයන්
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#7f1d1d", lineHeight: 1.2 }}>
                      {absentListSorted.length}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#eef2ff", border: "1px solid #e0e7ff" }}>
                    <Typography variant="caption" sx={{ color: "#4338ca", fontWeight: 600 }}>
                      පැමිණීම් ප්‍රතිශතය
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e1b4b", lineHeight: 1.2 }}>
                      {attendancePercent}%
                    </Typography>
                  </Box>
                </Grid>
              </Grid>

              {/* Collapsible Fined Members */}
              {absentListSorted.length > 0 && (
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
                      සාමූහික වැඩ නොපැමිණීම් දඩ ගෙවන සාමාජිකයන් ({absentListSorted.length}) — රු. {totalCommonWorkFine.toLocaleString()}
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
                        maxHeight: "180px",
                        overflowY: "auto",
                        p: 1.5,
                        borderTop: "1px solid #fecaca",
                      }}
                    >
                      {absentListSorted.map((memberId) => (
                        <Chip
                          key={memberId}
                          label={`${memberId} (රු.${commonWorkFineAmount.toLocaleString()})`}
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

        {/* Attendance Chart */}
        {!fetchingWork && (isViceSecretary ? isFormValid : Boolean(currentWork)) && (
          <>
            {isViceSecretary && (
              <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<PhotoCameraIcon />}
                  onClick={() => setCameraScannerOpen(true)}
                  disabled={chartMeta.activeMemberIds.length === 0 || loading}
                >
                  Scan Sheet with Camera (Offline)
                </Button>
              </Box>
            )}

            <CommonWorkAttChart
              chartName={`${title || 'සාමූහික වැඩ'} - පැමිණීම`}
              saveAttendance={saveAttendance}
              initialAbsents={originalAbsents}
              initialExemptPresents={originalExemptPresents}
              eventDate={currentWork?.date || selectedDate}
              loading={loading}
              onMembersLoaded={setChartMeta}
              importedAttendance={importedAttendance}
              readOnly={!isViceSecretary}
              allowInitialSave={isInitialCommonWorkSave}
              hasExternalChanges={hasFormMetaChanges}
            />

            {isViceSecretary && (
              <TwoColumnCameraScannerModal
                open={cameraScannerOpen}
                onClose={() => setCameraScannerOpen(false)}
                title="Scan Common Work Attendance Sheet (Offline)"
                sheetLabel={`${selectedDate && dayjs(selectedDate).isValid() ? dayjs(selectedDate).format("YYYY-MM-DD") : ""} - ${title || "සාමූහික වැඩ"}`}
                activeMemberIds={chartMeta.activeMemberIds}
                exemptMemberIds={chartMeta.exemptMemberIds}
                onApplyAttendance={(res) =>
                  setImportedAttendance({ ...res, timestamp: Date.now() })
                }
              />
            )}
          </>
        )}

        {/* Show form validation or selection message with quick recent work cards */}
        {!fetchingWork && (isViceSecretary ? !isFormValid : !currentWork) && (
          <Paper
            elevation={0}
            sx={{
              mt: 1,
              borderRadius: 3,
              p: { xs: 2.5, sm: 3 },
              border: "1px solid #e2e8f0",
              bgcolor: "#fff",
            }}
          >
            <Box
              sx={{
                bgcolor: "#f8fafc",
                border: "1px dashed #cbd5e1",
                borderRadius: 2.5,
                p: { xs: 2.5, sm: 3 },
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                gap: 1,
              }}
            >
              <Avatar
                sx={{
                  bgcolor: "#eef2ff",
                  color: "#4f46e5",
                  width: 48,
                  height: 48,
                  mb: 0.5,
                }}
              >
                <HandymanIcon />
              </Avatar>
              <Typography variant="h6" align="center" sx={{ fontWeight: 700, color: "#1e293b" }}>
                {isViceSecretary
                  ? "සාමූහික වැඩ පැමිණීම සටහන් කිරීම සඳහා"
                  : "සාමූහික වැඩ පැමිණීම සහ දඩ විස්තර බැලීම සඳහා"}
              </Typography>
              <Typography variant="body2" color="text.secondary" align="center" sx={{ maxWidth: 520 }}>
                {isViceSecretary
                  ? "ඉහත වැඩ මාතෘකාව ඇතුළත් කරන්න — නැතහොත් පහත මෑතකාලීන සාමූහික වැඩවලින් එකක් තෝරන්න"
                  : "පහත මෑතකාලීන සාමූහික වැඩවලින් හෝ ඉහත ලැයිස්තුවෙන් වැඩක් තෝරන්න"}
              </Typography>
            </Box>

            {quickRecentWorks.length > 0 && (
              <Box sx={{ mt: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#1e293b", mb: 1.5 }}>
                  මෑතකාලීන සාමූහික වැඩ
                </Typography>
                <Grid container spacing={2}>
                  {quickRecentWorks.map((w) => {
                    const isUnmarked = w.attendanceMarked === false
                    const rate =
                      w.totalExpectedMembers > 0
                        ? ((w.totalPresentMembers / w.totalExpectedMembers) * 100).toFixed(0)
                        : "0"
                    return (
                      <Grid item xs={12} sm={6} md={4} key={w._id}>
                        <Paper
                          variant="outlined"
                          onClick={() => {
                            setWorkId(w._id)
                            loadWorkById(w._id)
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault()
                              setWorkId(w._id)
                              loadWorkById(w._id)
                            }
                          }}
                          sx={{
                            p: 2,
                            height: "100%",
                            borderRadius: 2.5,
                            borderColor: isUnmarked ? "#fcd34d" : "#e2e8f0",
                            bgcolor: isUnmarked ? "#fffbeb" : "#fff",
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
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#0f172a", lineHeight: 1.35 }}>
                              {w.title || "මාතෘකාවක් නැත"}
                            </Typography>
                            {isUnmarked ? (
                              <Chip
                                size="small"
                                color="warning"
                                variant="outlined"
                                label="පැමිණීම සටහන් කර නැත"
                                sx={{ fontSize: "0.68rem", height: 22, flexShrink: 0 }}
                              />
                            ) : (
                              <Chip
                                size="small"
                                label={`${rate}%`}
                                sx={{
                                  bgcolor: Number(rate) >= 75 ? "#dcfce7" : "#eef2ff",
                                  color: Number(rate) >= 75 ? "#166534" : "#3730a3",
                                  fontWeight: 700,
                                  fontSize: "0.72rem",
                                  height: 22,
                                  flexShrink: 0,
                                }}
                              />
                            )}
                          </Box>
                          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: "0.82rem" }}>
                              <CalendarIcon sx={{ fontSize: 14, color: "#667eea" }} />
                              <span>{dayjs(w.date).format("YYYY-MM-DD")}</span>
                            </Box>
                            {!isUnmarked && (
                              <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>
                                පැමිණි: {w.totalPresentMembers}/{w.totalExpectedMembers}
                              </Typography>
                            )}
                          </Box>
                        </Paper>
                      </Grid>
                    )
                  })}
                </Grid>
              </Box>
            )}
          </Paper>
        )}
        <Dialog
          open={deleteDialogOpen}
          onClose={() => !deletingWork && setDeleteDialogOpen(false)}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle>සාමූහික වැඩය ඉවත් කිරීම</DialogTitle>
          <DialogContent>
            <Typography>
              &ldquo;{currentWork?.title || title}&rdquo; ({currentWork?.date ? dayjs(currentWork.date).format("YYYY-MM-DD") : ""}) සාමූහික වැඩය ඉවත් කිරීමට අවශ්‍යද?
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              පැමිණීම සටහන් කර නැති බැවින් මෙම සටහන ආරක්ෂිතව ඉවත් කළ හැක.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteDialogOpen(false)} disabled={deletingWork}>
              අවලංගු කරන්න
            </Button>
            <Button
              onClick={handleDeleteDraftWork}
              color="error"
              variant="contained"
              disabled={deletingWork}
            >
              {deletingWork ? "ඉවත් කරමින්..." : "ඉවත් කරන්න"}
            </Button>
          </DialogActions>
        </Dialog>
      </section>
    </Layout>
  )
}
