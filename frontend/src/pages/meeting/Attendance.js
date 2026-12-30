import React, { useState, useEffect, useRef, useMemo } from "react"
import {
  Avatar,
  Box,
  Button,
  TextField,
  Typography,
  Select,
  MenuItem,
  Alert,
  Card,
  CardContent,
  Collapse,
  Divider,
  Grid,
  Chip,
  Paper,
  CircularProgress
} from "@mui/material"
import Layout from "../../components/layout"

import AttendanceChart from "../../components/common/attendanceChart"
import AttendancePhotoVerifier from "../../components/meeting/AttendancePhotoVerifier"
import MeetingCameraScannerModal from "../../components/meeting/MeetingCameraScannerModal"
import CalendarIcon from "@mui/icons-material/CalendarToday"
import CompareArrowsIcon from "@mui/icons-material/CompareArrows"
import CameraAltIcon from "@mui/icons-material/CameraAlt"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import GroupsIcon from "@mui/icons-material/Groups"

import { navigate } from "gatsby"
import api from "../../utils/api"
import { getFineSettings } from "../../utils/settingsHelper"
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

// const Axios = require("axios")
const baseUrl = process.env.GATSBY_API_BASE_URL

export default function Attendance() {
  // Authentication
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Meeting and member data
  const [totalMembers, setTotalMembers] = useState(0)
  const [currentMeeting, setCurrentMeeting] = useState(null)
  const [finedMembers, setFinedMembers] = useState([])
  const [selectedDate, setSelectedDate] = useState(null)

  // UI states
  const [loading, setLoading] = useState(false)
  const [fetchingMeeting, setFetchingMeeting] = useState(false)
  const [showFinedMembers, setShowFinedMembers] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [verifierOpen, setVerifierOpen] = useState(false)
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false)
  const [eligibleMemberIds, setEligibleMemberIds] = useState([])
  const [exemptMemberIds, setExemptMemberIds] = useState([])
  const [importedAttendance, setImportedAttendance] = useState(null)
  const finesReqSeqRef = useRef(0)
  const fetchTimeoutRef = useRef(null)

  useEffect(() => {
    return () => {
      if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current)
    }
  }, [])

  // Fine settings
  const [fineSettings, setFineSettings] = useState({
    meetingAttendanceFine: 500
  })

  const isViceSecretary = roles.includes("vice-secretary")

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

    // Fetch fine settings
    const loadFineSettings = async () => {
      try {
        const settings = await getFineSettings()
        setFineSettings(settings)
      } catch (error) {
        // Keep default values if fetch fails
      }
    }
    loadFineSettings()

    // Getting number of members
    api
      .get(`${baseUrl}/member/getNextId`)
      .then(response => {
        setTotalMembers(response?.data?.nextMemberId - 1 || "Not Available")
      })
      .catch(error => {
        // Handle error
      })
  }, [isAuthenticated, roles])

  // Load fined members for a specific meeting
  const loadFinedMembers = async (meetingId) => {
    const reqId = ++finesReqSeqRef.current
    try {
      console.log(`Loading fined members for meeting: ${meetingId}`);
      const response = await api.get(`${baseUrl}/meeting/fines/${meetingId}`)
      if (reqId !== finesReqSeqRef.current) return
      console.log('Fined members response:', response.data);
      console.log('Fined members array:', response.data.finedMembers);
      setFinedMembers(response.data.finedMembers || [])
    } catch (error) {
      if (reqId !== finesReqSeqRef.current) return
      console.error('Error loading fined members:', error);
      setFinedMembers([])
    }
  }

  const handleMeetingLoadingStart = () => {
    finesReqSeqRef.current++
    if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current)
    setFetchingMeeting(true)
    setShowFinedMembers(false)
    setCurrentMeeting(null)
    setFinedMembers([])
    setSelectedDate(null)
    // Safety clear in case AttendanceChart hits an error path without invoking onMeetingDataChange
    fetchTimeoutRef.current = setTimeout(() => {
      setFetchingMeeting(false)
    }, 15000)
  }

  // Handle meeting data changes from AttendanceChart
  const handleMeetingDataChange = async (meetingData, date) => {
    if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current)
    setCurrentMeeting(meetingData)
    setSelectedDate(date)
    
    if (meetingData && meetingData._id) {
      await loadFinedMembers(meetingData._id)
    } else {
      setFinedMembers([])
    }
    setFetchingMeeting(false)
  }

//   const getMemberById = e => {
//     console.log("search:", memberId)
//     api
//       .get(`${baseUrl}/member/getMembershipDeathById?member_id=${memberId}`)
//       .then(response => {
//         console.log(response?.data?.data)
//         const data = response?.data?.data || {}
//         setMember(data.member || {})
//         // setDependents(data.dependents || [])

//         // Prepare deceased options
//         const deceased = []
//         // console.log(data.member?.dateOfDeath)
//         if (data.member?.dateOfDeath) {
//           deceased.push({
//             name: data.member.name,
//             id: "member",
//             isMember: true,
//           })
//           // console.log(deceased)
//         }
//         data.dependents.forEach(dependent => {
//           if (dependent.dateOfDeath) {
//             deceased.push({
//               name: dependent.name,
//               id: dependent._id,
//               isMember: false,
//             })
//           }
//           // deceased.push({
//           //   name: dependent.name,
//           //   id: dependent._id,
//           //   isMember: false,
//           // });
//         })
//         setDeceasedOptions(deceased)
//       })
//       .catch(error => {
//         console.error("Axios error: ", error)
//       })
//   }

//   const handleSelectChange = event => {
//     setSelectedDeceased(event.target.value)
//     let deceased_id
//     // console.log('get funeral id', event.target.value)
//     if (event.target.value === "member") {
//       deceased_id = member._id
//     } else {
//       deceased_id = event.target.value
//     }
//     api
//       .get(`${baseUrl}/funeral/getFuneralId?deceased_id=${deceased_id}`)
//       .then(response => {
//         console.log("funeral Id : ", response.data)
//         setFuneralId(response.data)
//       })
//       .catch(error => {
//         console.error("Axios error: ", error)
//       })
//   }

  const saveAttendance = async ({ absentMemberIds, exemptPresentMemberIds = [], selectedDate }) => {
    const absentData = {
      date: new Date(selectedDate),
      absentArray: absentMemberIds,
      exemptPresentArray: exemptPresentMemberIds,
    }
    
    try {
      setLoading(true)
      setError("")
      setSuccess("")
      
      const response = await api.post(`${baseUrl}/meeting/absents`, { absentData })
      
      setSuccess("මහා සභා පැමිණීම සාර්ථකව යාවත්කාලීන කරන ලදී")
      
      // Clear success message after 5 seconds
      setTimeout(() => setSuccess(""), 5000)
      
      return response.data
    } catch (error) {
      setError("මහා සභා පැමිණීම සුරැකීමේදී දෝෂයක් ඇති විය")
      throw error
    } finally {
      setLoading(false)
    }
  }

  const positiveFinedMembers = useMemo(
    () =>
      finedMembers
        .filter((member) => member.totalFineAmount > 0)
        .sort((a, b) => a.member_id - b.member_id),
    [finedMembers]
  )
  const totalFineAmount = useMemo(
    () => positiveFinedMembers.reduce((sum, member) => sum + member.totalFineAmount, 0),
    [positiveFinedMembers]
  )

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
                <GroupsIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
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
                  මහා සභා පැමිණීම
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.5, fontSize: { xs: "0.82rem", sm: "0.9rem" } }}
                >
                  මහා සභා පැමිණීම් සලකුණු කිරීම, කැමරා ස්කෑන් සහ දඩ තොරතුරු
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

        {/* Loading indicator while switching meeting dates */}
        {fetchingMeeting && (
          <Paper
            elevation={0}
            sx={{
              mb: 3,
              p: 2.5,
              borderRadius: 3,
              border: "1px solid #e2e8f0",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 1.5,
            }}
          >
            <CircularProgress size={24} />
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              මහා සභා තොරතුරු ලබා ගනිමින් පවතී...
            </Typography>
          </Paper>
        )}

        {/* Meeting Information KPI Card */}
        {!fetchingMeeting && currentMeeting && selectedDate && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1.5,
                }}
              >
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                  මහා සභා තොරතුරු
                </Typography>
                <Chip
                  size="small"
                  icon={<CalendarIcon sx={{ fontSize: 14 }} />}
                  label={selectedDate.format("YYYY-MM-DD")}
                  sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 700 }}
                />
              </Box>

              <Divider sx={{ my: 2 }} />

              <Grid container spacing={1.5}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fef2f2", border: "1px solid #fee2e2" }}>
                    <Typography variant="caption" sx={{ color: "#b91c1c", fontWeight: 600 }}>
                      නොපැමිණි සාමාජිකයන්
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#7f1d1d", lineHeight: 1.2 }}>
                      {currentMeeting.absents?.length || 0}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#ecfdf5", border: "1px solid #d1fae5" }}>
                    <Typography variant="caption" sx={{ color: "#047857", fontWeight: 600 }}>
                      නිදහස් පැමිණි
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#064e3b", lineHeight: 1.2 }}>
                      {(currentMeeting.exemptPresents || []).length}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>
                      දඩ මුදල (අඛණ්ඩ 3වන)
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e293b", lineHeight: 1.2 }}>
                      රු. {(fineSettings.meetingAttendanceFine || 500).toLocaleString()}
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

              {/* Collapsible fined members list */}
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
                      මහා සභා නොපැමිණීම් දඩ ගෙවන සාමාජිකයන් ({positiveFinedMembers.length}) — රු. {totalFineAmount.toLocaleString()}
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
                          label={`${member.member_id} (${member.fines.map((fine) => `රු.${fine.amount}`).join(", ")})`}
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

        <AttendanceChart
          chartName={"මහා සභා දිනය තෝරන්න"}
          saveAttendance={saveAttendance}
          onMeetingDataChange={handleMeetingDataChange}
          onMeetingLoadingStart={handleMeetingLoadingStart}
          finedMembers={finedMembers}
          onMemberIdsLoaded={(ids, exemptIds = []) => {
            setEligibleMemberIds(ids)
            setExemptMemberIds(exemptIds)
          }}
          importedAttendance={importedAttendance}
          readOnly={!isViceSecretary}
          afterDateSelector={
            roles.includes("vice-secretary") ? (
              <Box sx={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 1.5, mb: 2.5 }}>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<CameraAltIcon />}
                  onClick={() => setCameraScannerOpen(true)}
                  disabled={eligibleMemberIds.length === 0}
                >
                  Scan Sheet with Camera (Offline)
                </Button>
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<CompareArrowsIcon />}
                  onClick={() => setVerifierOpen(true)}
                  disabled={eligibleMemberIds.length === 0}
                >
                  Verify & Import from Sheet JSON (NotebookLM)
                </Button>
              </Box>
            ) : null
          }
        />

        {isViceSecretary && (
          <>
            <MeetingCameraScannerModal
              open={cameraScannerOpen}
              onClose={() => setCameraScannerOpen(false)}
              eligibleMemberIds={eligibleMemberIds}
              exemptMemberIds={exemptMemberIds}
              onApplyAttendance={(result) =>
                setImportedAttendance({ ...result, timestamp: Date.now() })
              }
            />
            <AttendancePhotoVerifier
              open={verifierOpen}
              onClose={() => setVerifierOpen(false)}
              eligibleMemberIds={eligibleMemberIds}
              onApplyAttendance={(result) =>
                setImportedAttendance({ ...result, timestamp: Date.now() })
              }
            />
          </>
        )}
      </section>
    </Layout>
  )
}
