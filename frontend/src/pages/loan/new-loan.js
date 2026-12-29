import React, { useEffect, useState } from "react"
import {
  Box,
  Button,
  TextField,
  Typography,
  Alert,
  Snackbar,
  Card,
  CardContent,
  Grid2,
  Chip,
  Divider,
  Avatar,
  Paper,
  IconButton,
  Tooltip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material"
import {
  PersonSearch as PersonSearchIcon,
  AccountBalance as AccountBalanceIcon,
  Person as PersonIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  Money as MoneyIcon,
  CalendarToday as CalendarIcon,
  Security as SecurityIcon,
  Refresh as RefreshIcon,
  ExpandMore as ExpandMoreIcon,
  Block as BlockIcon,
} from "@mui/icons-material"
import Layout from "../../components/layout"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { DemoContainer } from "@mui/x-date-pickers/internals/demo"
import dayjs from "dayjs"

import { navigate } from "gatsby"
import api from "../../utils/api"
import { formatLoanDate, LOAN_DATE_FORMAT } from "../../utils/dateFormat"

//un authorized access preventing
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)
const baseUrl = process.env.GATSBY_API_BASE_URL
// const token = localStorage.getItem("authToken")
let token = null

if (typeof window !== "undefined") {
  token = localStorage.getItem("authToken")
}

export default function NewLoan() {
  //un authorized access preventing
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [loading, setLoading] = useState(true) // Handle loading state
  const [error, setError] = useState(null)

  const [member_id, setMember_id] = useState("")
  const [member, setMember] = useState("")
  const [existingLoan, setExistingLoan] = useState(false)
  const [loanNumber, setLoanNumber] = useState("")
  const [loanAmount, setLoanAmount] = useState("")
  const [loanDate, setLoanDate] = useState(dayjs()) // Default to today
  const [guarantor1_id, setGuarantor1_id] = useState("")
  const [guarantor1, setGuarantor1] = useState("")
  const [guarantor2_id, setGuarantor2_id] = useState("")
  const [guarantor2, setGuarantor2] = useState("")

  const [blacklistedMembers, setBlacklistedMembers] = useState([])
  const [blacklistRules, setBlacklistRules] = useState({
    monthlyInterestRate: 3,
    penaltyInterestRate: 3,
    maxDurationMonths: 10,
    banMonths: 12,
    borrowerSuspendMonths: 3,
    guarantorSuspendMonths: 6,
    maxGuaranteesPerMember: 2,
  })
  const [blacklistLoading, setBlacklistLoading] = useState(false)

  const [alert, setAlert] = useState({ open: false, severity: "", message: "" }) // Alert state

  const handleCloseAlert = () =>
    setAlert({ open: false, severity: "", message: "" })

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('si-LK', {
      style: 'currency',
      currency: 'LKR'
    }).format(amount || 0)
  }

  // Function to fetch next available loan number
  const getNextLoanNumber = async () => {
    try {
      const response = await api.get(`${baseUrl}/loan/next-loan-number`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      
      if (response.data.success) {
        setLoanNumber(response.data.nextLoanNumber)
        setAlert({
          open: true,
          severity: "info",
          message: `ඊලග ණය අංකය (${response.data.nextLoanNumber}) ස්වයංක්‍රීයව පූරණය කරන ලදි`,
        })
      }
    } catch (error) {
      console.error("Error fetching next loan number:", error)
      setAlert({
        open: true,
        severity: "error",
        message: "ණය අංකය ලබා ගැනීමේදී දෝෂයක් සිදුවිය",
      })
    }
  }

  const isGuarantorInvalid = (g, otherG) => {
    if (!g || !g._id) return true
    if (member?.memberDetails?._id && String(g._id) === String(member.memberDetails._id)) {
      return true
    }
    if (otherG?._id && String(g._id) === String(otherG._id)) {
      return true
    }
    if (g.loanEligibility?.canBeGuarantor === false) return true
    if (g.membershipStanding?.isSuspended || g.membershipStanding?.isTerminated) return true
    const maxG = g.maxGuarantees ?? g.loanEligibility?.maxGuarantees ?? 2
    if ((g.guarantorCount || 0) >= maxG) return true
    return false
  }

  const getMemberInfoById = async () => {
    try {
      const loanDateParam = loanDate && dayjs(loanDate).isValid()
        ? `&loan_date=${encodeURIComponent(dayjs(loanDate).toISOString())}`
        : ""
      await api
        .get(`${baseUrl}/member/getMemberAllInfoById?member_id=${member_id}${loanDateParam}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then(response => {
          const memberData = response?.data?.memberData
          setMember(memberData || {})

          const hasActiveLoan = Boolean(
            memberData?.loanInfo?.loan &&
            memberData.loanInfo.loan.loanRemainingAmount > 0
          )
          const eligibility = memberData?.loanEligibility
          const isBlocked = eligibility ? !eligibility.canApplyForLoan : hasActiveLoan
          setExistingLoan(isBlocked)

          if (isBlocked) {
            const blockerSummary = eligibility?.borrowerBlockers?.length
              ? eligibility.borrowerBlockers.map(b => b.text).join(" | ")
              : `${memberData?.memberDetails?.name} සතුව දැනට අවසන් නොකළ ණයක් ඇත. පරණ ණය අවසන් කළ පසු නව ණයක් ලබා ගත හැක.`
            setAlert({
              open: true,
              severity: memberData?.membershipStanding?.isTerminated || eligibility?.loanOverdueBan?.isBanned ? "error" : "warning",
              message: blockerSummary,
            })
          } else {
            // Member is eligible for a loan, fetch next loan number
            getNextLoanNumber()
          }
        })
        .catch(error => {
          setAlert({
            open: true,
            severity: "error",
            message: "සාමාජිකයා සොයා ගත නොහැක.",
          })

          console.error("api error : ", error)
        })
    } catch (error) {
      // navigate('../404')
    }
  }

  const fetchGuarantorInfo = async (guarantorMemberId, setGuarantor, otherGuarantor) => {
    if (!guarantorMemberId) {
      setGuarantor({})
      return
    }
    try {
      const response = await api.get(
        `${baseUrl}/member/getMemberAllInfoById?member_id=${guarantorMemberId}&exclude_loan_installment=true`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const guarantorData = response?.data?.memberData
      const memberDetails = guarantorData?.memberDetails || {}
      const eligibility = guarantorData?.loanEligibility || null
      const standing = guarantorData?.membershipStanding || null
      const guarantorInfo = {
        ...memberDetails,
        totalDue: guarantorData?.totalDue || 0,
        membershipRate: guarantorData?.membershipRate || 0,
        currentMembershipDue: guarantorData?.currentMembershipDue || 0,
        fines: guarantorData?.fines || {},
        groupedPayments: guarantorData?.groupedPayments || {},
        loanInfo: guarantorData?.loanInfo || null,
        guarantorCount: eligibility?.activeGuarantorCount ?? (guarantorData?.loanInfo?.asGuarantor?.length || 0),
        maxGuarantees: eligibility?.maxGuarantees ?? 2,
        membershipStanding: standing,
        loanEligibility: eligibility,
      }
      setGuarantor(guarantorInfo)

      if (member?.memberDetails?._id && String(memberDetails._id) === String(member.memberDetails._id)) {
        setAlert({
          open: true,
          severity: "error",
          message: "අයදුම්කරු තමන්ටම ඇපකරුවෙකු විය නොහැක.",
        })
      } else if (otherGuarantor?._id && String(memberDetails._id) === String(otherGuarantor._id)) {
        setAlert({
          open: true,
          severity: "error",
          message: "පළමු හා දෙවන ඇපකරුවන් එකම සාමාජිකයා විය නොහැක.",
        })
      } else if (standing?.isTerminated) {
        setAlert({
          open: true,
          severity: "error",
          message: "මෙම සාමාජිකයාගේ සාමාජිකත්වය අහෝසි වී ඇති බැවින් ඇපකරුවෙකු විය නොහැක.",
        })
      } else if (standing?.isSuspended) {
        setAlert({
          open: true,
          severity: "warning",
          message: "මෙම සාමාජිකයාගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇති බැවින් ඇපකරුවෙකු විය නොහැක.",
        })
      } else if (guarantorInfo.guarantorCount >= guarantorInfo.maxGuarantees) {
        setAlert({
          open: true,
          severity: "warning",
          message: `මෙම සාමාජිකයා දැනටමත් ණය ${guarantorInfo.guarantorCount} ක් සඳහා ඇපකරුවෙකු වේ (උපරිමය: ${guarantorInfo.maxGuarantees}). තවත් ණයකට ඇපකරුවෙකු වීමට නොහැක.`,
        })
      }
    } catch (error) {
      console.error("api error : ", error)
      setAlert({
        open: true,
        severity: "error",
        message: "සාමාජික සෙවීමේදී දෝෂයක් සිදුවිය. කරුණාකර නැවත උත්සාහ කරන්න",
      })
      setGuarantor({})
    }
  }

  const getGuarantor1ById = () => fetchGuarantorInfo(guarantor1_id, setGuarantor1, guarantor2)
  const getGuarantor2ById = () => fetchGuarantorInfo(guarantor2_id, setGuarantor2, guarantor1)

  const handleApply = () => {
    if (!member?.memberDetails?._id) {
      console.error("Member ID is missing. Cannot proceed with loan creation.")
      return
    }

    if (member?.loanEligibility?.canApplyForLoan === false) {
      setAlert({
        open: true,
        severity: "error",
        message: "මෙම සාමාජිකයා නව ණයක් සඳහා සුදුසුකම් ලබා නැත.",
      })
      return
    }

    if (!guarantor1_id || !guarantor2_id) {
      console.error("Both guarantor IDs are required.")
      return
    }

    if (isGuarantorInvalid(guarantor1, guarantor2) || isGuarantorInvalid(guarantor2, guarantor1)) {
      setAlert({
        open: true,
        severity: "error",
        message: "තෝරාගත් ඇපකරුවන් නුසුදුසුය. කරුණාකර සුදුසු ඇපකරුවන් තෝරන්න.",
      })
      return
    }

    const postData = {
      memberId: member.memberDetails?._id, // Use member's ObjectId here
      guarantor1Id: guarantor1._id,
      guarantor2Id: guarantor2._id,
      loanNumber,
      loanAmount,
      loanRemainingAmount: loanAmount,
      loanDate: loanDate.toISOString(), // Ensure ISO format for the date
    }

    api
      .post(`${baseUrl}/loan/create`, postData, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(response => {
        console.log("Loan recorded successfully:", response.data)

        setAlert({
          open: true,
          severity: "success",
          message: "නව ණයක් සාර්ථකව සටහන් කර ඇත.",
        })
        resetFields()
      })
      .catch(error => {
        console.error("Error recording loan:", error)
        const errorMessage = error.response?.data?.message || "නව ණයක් සටහන් කිරීමට නොහැකි විය"
        setAlert({
          open: true,
          severity: "error",
          message: errorMessage,
        })
      })
  }

  const resetFields = () => {
    setMember_id("")
    setMember("")
    setExistingLoan(false)
    setLoanNumber("") // Clear the auto-populated loan number
    setLoanAmount("")
    setLoanDate(dayjs())
    setGuarantor1_id("")
    setGuarantor1("")
    setGuarantor2_id("")
    setGuarantor2("")
  }

  //un authorized access preventing
  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !roles.includes("loan-treasurer")) {
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    setLoading(false)
    if (!isAuthenticated) return
    const fetchBlacklistedMembers = async () => {
      setBlacklistLoading(true)
      try {
        const authToken = typeof window !== "undefined" ? localStorage.getItem("authToken") : token
        const response = await api.get(`${baseUrl}/member/blacklist`, {
          headers: { Authorization: `Bearer ${authToken}` },
        })
        if (response.data?.blacklistedMembers) {
          setBlacklistedMembers(response.data.blacklistedMembers)
        }
        if (response.data?.rules) {
          setBlacklistRules(prev => ({ ...prev, ...response.data.rules }))
        }
      } catch (err) {
        console.error("Error fetching blacklisted members:", err)
      } finally {
        setBlacklistLoading(false)
      }
    }
    fetchBlacklistedMembers()
  }, [isAuthenticated])

  const renderGuarantorDetails = (g, otherG) => {
    const maxG = g.maxGuarantees ?? g.loanEligibility?.maxGuarantees ?? 2
    const count = g.guarantorCount || 0
    const standing = g.membershipStanding
    const isSameAsBorrower = Boolean(member?.memberDetails?._id && String(g._id) === String(member.memberDetails._id))
    const isSameAsOther = Boolean(otherG?._id && String(g._id) === String(otherG._id))
    const invalid = isGuarantorInvalid(g, otherG)

    return (
      <Paper
        elevation={1}
        sx={{
          p: 3,
          borderRadius: 2,
          border: invalid ? '2px solid #f44336' : '1px solid #e0e0e0',
          bgcolor: invalid ? '#ffebee' : '#f9f9f9',
        }}
      >
        <Grid2 container spacing={3} alignItems="center">
          <Grid2 xs={12} sm={3}>
            <Box>
              <Typography variant="caption" color="textSecondary">නම</Typography>
              <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                {g.name}
              </Typography>
            </Box>
          </Grid2>
          <Grid2 xs={12} sm={3}>
            <Box>
              <Typography variant="caption" color="textSecondary">ප්‍රදේශය</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                {g.area}
              </Typography>
            </Box>
          </Grid2>
          <Grid2 xs={12} sm={3}>
            <Box>
              <Typography variant="caption" color="textSecondary">දුරකථන</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                {g.mobile}
              </Typography>
            </Box>
          </Grid2>
          <Grid2 xs={12} sm={3}>
            <Box sx={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.75 }}>
              <Chip
                label={`ඇපවීම්: ${count} / ${maxG}`}
                color={count >= maxG ? 'error' : 'success'}
                size="medium"
                sx={{ fontWeight: 'bold' }}
              />
              {standing?.isTerminated && (
                <Chip
                  label="සාමාජිකත්වය අහෝසි වී ඇත"
                  color="error"
                  size="small"
                  sx={{ fontWeight: 'bold' }}
                />
              )}
              {!standing?.isTerminated && standing?.isSuspended && (
                <Chip
                  label="සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇත"
                  color="warning"
                  size="small"
                  sx={{ fontWeight: 'bold' }}
                />
              )}
              <Chip
                label={`හිඟ: ${formatCurrency(g.totalDue || 0)}`}
                color={(g.totalDue || 0) > 0 ? 'error' : 'success'}
                size="small"
                variant="outlined"
              />
            </Box>
          </Grid2>
        </Grid2>

        {isSameAsBorrower && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
            <Typography variant="body2">
              <strong>අයදුම්කරු තමන්ටම ඇපකරුවෙකු විය නොහැක!</strong>
            </Typography>
          </Alert>
        )}

        {isSameAsOther && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
            <Typography variant="body2">
              <strong>පළමු හා දෙවන ඇපකරුවන් එකම සාමාජිකයා විය නොහැක!</strong>
            </Typography>
          </Alert>
        )}

        {(standing?.isTerminated || standing?.isSuspended) && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
            <Typography variant="body2" fontWeight="bold" gutterBottom>
              {standing.isTerminated
                ? "මෙම සාමාජිකයාගේ සාමාජිකත්වය අහෝසි වී ඇති බැවින් ඇපකරුවෙකු විය නොහැක."
                : "මෙම සාමාජිකයාගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇති බැවින් ඇපකරුවෙකු විය නොහැක."}
            </Typography>
            {standing.reasons?.length > 0 && (
              <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
                {standing.reasons.map((r, i) => (
                  <li key={i}>
                    <Typography variant="body2">{r.text}</Typography>
                  </li>
                ))}
              </Box>
            )}
          </Alert>
        )}

        {count >= maxG && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
            <Typography variant="body2">
              <strong>මෙම සාමාජිකයා දැනටමත් ණය {count} ක් සඳහා ඇපකරු ලෙස කටයුතු කරයි (උපරිමය: {maxG})!</strong>
            </Typography>
          </Alert>
        )}

        {(g.totalDue || 0) > 0 && (
          <Alert severity="warning" sx={{ mt: 2, borderRadius: 2 }}>
            <Typography variant="body2">
              <strong>ඇපකරුට හිඟ මුදලක් ඇත!</strong>
            </Typography>
          </Alert>
        )}
      </Paper>
    )
  }

  // console.log('existingLoan: ', existingLoan)
  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ 
        maxWidth: 1400, 
        mx: 'auto', 
        p: { xs: 2, md: 3 },
        background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
        minHeight: '100vh'
      }}>
        <Snackbar
          open={alert.open}
          autoHideDuration={3000}
          onClose={handleCloseAlert}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          sx={{ mt: 8 }}
        >
          <Alert onClose={handleCloseAlert} severity={alert.severity}>
            {alert.message}
          </Alert>
        </Snackbar>

        {/* Header */}
        <Paper
          elevation={3}
          sx={{
            p: 3,
            mb: 3,
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            color: 'white',
            borderRadius: 3
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar sx={{ bgcolor: 'white', color: '#667eea', width: 56, height: 56 }}>
              <AccountBalanceIcon fontSize="large" />
            </Avatar>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 'bold', mb: 1 }}>
                නව ණය අයදුම්පත්‍රය
              </Typography>
              <Typography variant="subtitle1" sx={{ opacity: 0.9 }}>
                නව ණයක් ලබා දීම සඳහා සම්පූර්ණ තොරතුරු ඇතුළත් කරන්න
              </Typography>
            </Box>
          </Box>
        </Paper>

        {/* Loan Interest Rates & Rules Summary */}
        <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
              <Avatar sx={{ bgcolor: '#2e7d32', width: 36, height: 36 }}>
                <MoneyIcon fontSize="small" />
              </Avatar>
              <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#2e7d32' }}>
                ණය පොලී සහ කොන්දේසි (Loan Interest & Rules)
              </Typography>
            </Box>
            <Grid2 container spacing={2}>
              <Grid2 xs={12} sm={6} md={3}>
                <Paper elevation={0} sx={{ p: 2, borderRadius: 2, bgcolor: '#e8f5e9', height: '100%' }}>
                  <Typography variant="caption" color="textSecondary" sx={{ fontWeight: 'bold' }}>
                    මාසික පොලී අනුපාතය
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#2e7d32', my: 0.5 }}>
                    {blacklistRules.monthlyInterestRate}%
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    ඉතිරි ණය මුදලට මාසිකව අය කෙරේ
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 xs={12} sm={6} md={3}>
                <Paper elevation={0} sx={{ p: 2, borderRadius: 2, bgcolor: '#fff3e0', height: '100%' }}>
                  <Typography variant="caption" color="textSecondary" sx={{ fontWeight: 'bold' }}>
                    දඩ පොලී අනුපාතය
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#e65100', my: 0.5 }}>
                    {blacklistRules.penaltyInterestRate}%
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    මාස {blacklistRules.maxDurationMonths} ඉක්මවූ පසු අමතරව අය කෙරේ
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 xs={12} sm={6} md={3}>
                <Paper elevation={0} sx={{ p: 2, borderRadius: 2, bgcolor: '#f3e5f5', height: '100%' }}>
                  <Typography variant="caption" color="textSecondary" sx={{ fontWeight: 'bold' }}>
                    ණය කාලය සහ තහනම
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#7b1fa2', my: 0.5 }}>
                    මාස {blacklistRules.maxDurationMonths}
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    ඉක්මවූ විට අවසන් කළ පසු{' '}
                    {blacklistRules.banMonths % 12 === 0
                      ? `වසර ${blacklistRules.banMonths / 12}`
                      : `මාස ${blacklistRules.banMonths}`}{' '}
                    අසාදු ලේඛනගත වේ
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 xs={12} sm={6} md={3}>
                <Paper elevation={0} sx={{ p: 2, borderRadius: 2, bgcolor: '#ffebee', height: '100%' }}>
                  <Typography variant="caption" color="textSecondary" sx={{ fontWeight: 'bold' }}>
                    සාමාජිකත්ව අත්හිටුවීම
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#c62828', my: 0.5 }}>
                    මාස {blacklistRules.borrowerSuspendMonths}+ / {blacklistRules.guarantorSuspendMonths}+
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    පොලිය නොගෙවූ විට ණයකරු / ඇපකරුවන් (උපරිම ඇප: {blacklistRules.maxGuaranteesPerMember})
                  </Typography>
                </Paper>
              </Grid2>
            </Grid2>
          </CardContent>
        </Card>

        {/* Member Search Section */}
        <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
              <Avatar sx={{ bgcolor: '#1976d2', width: 40, height: 40 }}>
                <PersonIcon />
              </Avatar>
              <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#1976d2' }}>
                අයදුම්කරු තොරතුරු
              </Typography>
            </Box>
            
            <Grid2 container spacing={3} alignItems="end">
              <Grid2 xs={12} sm={4}>
                <TextField
                  fullWidth
                  label="සාමාජික අංකය"
                  variant="outlined"
                  type="number"
                  value={member_id}
                  onChange={e => {
                    setMember_id(e.target.value)
                    setMember({})
                  }}
                  onKeyDown={e => {
                    if (e.key === "Enter" && member_id) {
                      e.preventDefault()
                      e.target.blur()
                      getMemberInfoById()
                    }
                  }}
                  onWheel={e => e.target.blur()}
                  onFocus={resetFields}
                  InputProps={{
                    startAdornment: <PersonIcon sx={{ mr: 1, color: '#666' }} />
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: 2,
                    }
                  }}
                />
              </Grid2>
              <Grid2 xs={12} sm={3}>
                <Button
                  variant="contained"
                  onClick={getMemberInfoById}
                  startIcon={<PersonSearchIcon />}
                  fullWidth
                  sx={{
                    py: 1.8,
                    borderRadius: 2,
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #5a6fd8 0%, #6a4190 100%)',
                    }
                  }}
                >
                  සොයන්න
                </Button>
              </Grid2>
            </Grid2>

            {/* Member Info Display */}
            {member.memberDetails?.name && (
              <Paper 
                elevation={1} 
                sx={{ 
                  p: 3, 
                  mt: 3, 
                  borderRadius: 2,
                  border: '1px solid #e0e0e0',
                  background: '#fafafa'
                }}
              >
                <Grid2 container spacing={2} alignItems="center">
                  <Grid2 xs={12} sm={3}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Avatar sx={{ bgcolor: '#4caf50', width: 32, height: 32 }}>
                        {member.memberDetails.name.charAt(0).toUpperCase()}
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
                          {member.memberDetails.name}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          සාමාජික අංකය: {member_id}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid2>
                  <Grid2 xs={12} sm={3}>
                    <Box>
                      <Typography variant="caption" color="textSecondary">
                        ප්‍රදේශය
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                        {member.memberDetails.area}
                      </Typography>
                    </Box>
                  </Grid2>
                  <Grid2 xs={12} sm={3}>
                    <Box>
                      <Typography variant="caption" color="textSecondary">
                        දුරකථන
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                        {member.memberDetails.mobile}
                      </Typography>
                    </Box>
                  </Grid2>
                  <Grid2 xs={12} sm={3}>
                    <Box sx={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.75 }}>
                      <Chip
                        icon={<MoneyIcon />}
                        label={
                          (member.totalDue || 0) >= 0 
                            ? `හිඟ: ${formatCurrency(Math.abs(member.totalDue || 0))}`
                            : `ඉතිරි: ${formatCurrency(Math.abs(member.totalDue || 0))}`
                        }
                        color={(member.totalDue || 0) >= 0 ? "error" : "success"}
                        variant="outlined"
                        size="small"
                      />
                      {member.membershipStanding?.isTerminated && (
                        <Chip
                          label="සාමාජිකත්වය අහෝසි වී ඇත"
                          color="error"
                          size="small"
                          sx={{ fontWeight: 'bold' }}
                        />
                      )}
                      {!member.membershipStanding?.isTerminated && member.membershipStanding?.isSuspended && (
                        <Chip
                          label="සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇත"
                          color="warning"
                          size="small"
                          sx={{ fontWeight: 'bold' }}
                        />
                      )}
                      {member.loanEligibility?.loanOverdueBan?.isBanned && (
                        <Chip
                          label="අසාදු ලේඛනගත (Blacklist)"
                          color="error"
                          size="small"
                          sx={{ fontWeight: 'bold' }}
                        />
                      )}
                    </Box>
                  </Grid2>
                </Grid2>
              </Paper>
            )}
          </CardContent>
        </Card>
        {/* Loan Eligibility Warning */}
        {existingLoan && (
          <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                <Avatar sx={{ bgcolor: '#d32f2f', width: 40, height: 40 }}>
                  <WarningIcon />
                </Avatar>
                <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                  ණය ලබා දීමේ සීමාවන් / නුසුදුසුකම්
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {member?.loanInfo?.loan && member?.loanInfo?.loan.loanRemainingAmount > 0 && (
                  <Alert severity="warning" sx={{ borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 2 }}>
                      {member.memberDetails?.name} සතුව දැනට අවසන් නොකළ ණයක් ඇත
                    </Typography>
                    <Grid2 container spacing={2}>
                      <Grid2 xs={12} sm={6} md={3}>
                        <Typography variant="caption" color="textSecondary">ණය අංකය</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                          {member.loanInfo.loan.loanNumber}
                        </Typography>
                      </Grid2>
                      <Grid2 xs={12} sm={6} md={3}>
                        <Typography variant="caption" color="textSecondary">ණය මුදල</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                          {formatCurrency(member.loanInfo.loan.loanAmount)}
                        </Typography>
                      </Grid2>
                      <Grid2 xs={12} sm={6} md={3}>
                        <Typography variant="caption" color="textSecondary">ඉතිරි මුදල</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                          {formatCurrency(member.loanInfo.loan.loanRemainingAmount)}
                        </Typography>
                      </Grid2>
                      <Grid2 xs={12} sm={6} md={3}>
                        <Typography variant="caption" color="textSecondary">ණය දිනය</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                          {formatLoanDate(member.loanInfo.loan.loanDate)}
                        </Typography>
                      </Grid2>
                    </Grid2>
                    <Typography variant="body2" sx={{ mt: 2, fontWeight: 'bold', color: '#d32f2f' }}>
                      පරණ ණය සම්පූර්ණයෙන් අවසන් කළ පසු නව ණයක් ලබා ගත හැක.
                    </Typography>
                  </Alert>
                )}

                {(member?.membershipStanding?.isTerminated || member?.membershipStanding?.isSuspended) && (
                  <Alert severity="error" sx={{ borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 1 }}>
                      {member.membershipStanding.isTerminated
                        ? "සාමාජිකත්වය අහෝසි වී ඇති බැවින් නව ණයක් ලබා දිය නොහැක"
                        : "සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇති බැවින් නව ණයක් ලබා දිය නොහැක"}
                    </Typography>
                    {member.membershipStanding.reasons?.length > 0 && (
                      <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
                        {member.membershipStanding.reasons.map((r, idx) => (
                          <li key={idx}>
                            <Typography variant="body2">{r.text}</Typography>
                          </li>
                        ))}
                      </Box>
                    )}
                  </Alert>
                )}

                {member?.loanEligibility?.loanOverdueBan?.isBanned && (
                  <Alert severity="error" sx={{ borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 1 }}>
                      {member.loanEligibility.loanOverdueBan.manual
                        ? "මෙම සාමාජිකයා නව ණය සඳහා අසාදු ලේඛනගත (Blacklist) කර ඇත"
                        : `පසුගිය ණය කාල සීමාව ඉක්මවීම නිසා අසාදු ලේඛනගත (Blacklist) කර ඇත (මාස ${member.loanEligibility.loanOverdueBan.banMonths} ක තහනම)`}
                    </Typography>
                    {member.loanEligibility.loanOverdueBan.manual ? (
                      <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                        තහනම අවසන් වන දිනය: {formatLoanDate(member.loanEligibility.loanOverdueBan.banUntil)}
                      </Typography>
                    ) : (
                      <Grid2 container spacing={2} sx={{ mt: 0.5 }}>
                        <Grid2 xs={12} sm={6} md={2.4}>
                          <Typography variant="caption" color="textSecondary">පසුගිය ණය අංකය</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                            {member.loanEligibility.loanOverdueBan.loanNumber}
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={2.4}>
                          <Typography variant="caption" color="textSecondary">ණය ගත් දිනය</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                            {formatLoanDate(member.loanEligibility.loanOverdueBan.loanDate)}
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={2.4}>
                          <Typography variant="caption" color="textSecondary">අවසන් කළ දිනය</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                            {formatLoanDate(member.loanEligibility.loanOverdueBan.settlementDate)}
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={2.4}>
                          <Typography variant="caption" color="textSecondary">ගත වූ කාලය</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                            මාස {member.loanEligibility.loanOverdueBan.durationMonths} (සීමාව: මාස {member.loanEligibility.loanOverdueBan.maxDurationMonths})
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={2.4}>
                          <Typography variant="caption" color="textSecondary">තහනම අවසන් වන දිනය</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                            {formatLoanDate(member.loanEligibility.loanOverdueBan.banUntil)}
                          </Typography>
                        </Grid2>
                      </Grid2>
                    )}
                  </Alert>
                )}

                {!(member?.loanInfo?.loan && member?.loanInfo?.loan.loanRemainingAmount > 0) &&
                  !member?.membershipStanding?.isTerminated &&
                  !member?.membershipStanding?.isSuspended &&
                  !member?.loanEligibility?.loanOverdueBan?.isBanned &&
                  (member?.totalDue || 0) > 0 && (
                  <Alert severity="warning" sx={{ borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 2 }}>
                      {member.memberDetails?.name} සතුව හිඟ මුදලක් ඇත
                    </Typography>
                    <Box sx={{ mb: 2 }}>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                        මුළු හිඟ මුදල: {formatCurrency(member.totalDue)}
                      </Typography>
                      <Typography variant="caption" color="textSecondary">
                        (සාමාජික මුදල්, දඩ මුදල් සහ වෙනත් හිඟකම් ඇතුළුව)
                      </Typography>
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#d32f2f' }}>
                      හිඟ මුදල් සම්පූර්ණයෙන් ගෙවා නව ණයක් ලබා ගත හැක.
                    </Typography>
                  </Alert>
                )}
              </Box>
            </CardContent>
          </Card>
        )}
        {/* Guarantor and Loan Details Section */}
        {Object.keys(member).length > 0 && !existingLoan && (
          <Box>
            {/* Guarantor 1 Section */}
            <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                  <Avatar sx={{ bgcolor: '#2196f3', width: 40, height: 40 }}>
                    <PersonIcon />
                  </Avatar>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#1976d2' }}>
                    පළමු ඇපකරු (First Guarantor)
                  </Typography>
                </Box>

                <Grid2 container spacing={3} sx={{ mb: 2 }}>
                  <Grid2 xs={12} md={4}>
                    <TextField
                      fullWidth
                      label="ඇපකරු 1 අංකය"
                      value={guarantor1_id}
                      onChange={(e) => setGuarantor1_id(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && guarantor1_id) {
                          e.preventDefault()
                          e.target.blur()
                        }
                      }}
                      onWheel={(e) => e.target.blur()}
                      onBlur={getGuarantor1ById}
                      variant="outlined"
                      size="medium"
                      type="number"
                    />
                  </Grid2>
                  <Grid2 xs={12} md={4}>
                    <Button
                      variant="outlined"
                      onClick={getGuarantor1ById}
                      disabled={!guarantor1_id}
                      startIcon={<PersonSearchIcon />}
                      sx={{ height: '56px', borderRadius: 2 }}
                      fullWidth
                    >
                      සොයන්න
                    </Button>
                  </Grid2>
                </Grid2>

                {guarantor1.name && renderGuarantorDetails(guarantor1, guarantor2)}
              </CardContent>
            </Card>

            {/* Guarantor 2 Section */}
            <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                  <Avatar sx={{ bgcolor: '#4caf50', width: 40, height: 40 }}>
                    <PersonIcon />
                  </Avatar>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#388e3c' }}>
                    දෙවන ඇපකරු (Second Guarantor)
                  </Typography>
                </Box>

                <Grid2 container spacing={3} sx={{ mb: 2 }}>
                  <Grid2 xs={12} md={4}>
                    <TextField
                      fullWidth
                      label="ඇපකරු 2 අංකය"
                      value={guarantor2_id}
                      onChange={(e) => setGuarantor2_id(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && guarantor2_id) {
                          e.preventDefault()
                          e.target.blur()
                        }
                      }}
                      onWheel={(e) => e.target.blur()}
                      onBlur={getGuarantor2ById}
                      variant="outlined"
                      size="medium"
                      type="number"
                    />
                  </Grid2>
                  <Grid2 xs={12} md={4}>
                    <Button
                      variant="outlined"
                      onClick={getGuarantor2ById}
                      disabled={!guarantor2_id}
                      startIcon={<PersonSearchIcon />}
                      sx={{ height: '56px', borderRadius: 2 }}
                      fullWidth
                    >
                      සොයන්න
                    </Button>
                  </Grid2>
                </Grid2>

                {guarantor2.name && renderGuarantorDetails(guarantor2, guarantor1)}
              </CardContent>
            </Card>

            {/* Loan Details Section */}
            <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                  <Avatar sx={{ bgcolor: '#ff9800', width: 40, height: 40 }}>
                    <MoneyIcon />
                  </Avatar>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#f57c00' }}>
                    ණය විස්තර (Loan Details)
                  </Typography>
                </Box>

                <Grid2 container spacing={3}>
                  <Grid2 xs={12} md={4}>
                    <LocalizationProvider dateAdapter={AdapterDayjs}>
                      <DemoContainer components={["DatePicker"]}>
                          <DatePicker
                            label="ණය දිනය"
                            value={loanDate}
                            onChange={(newValue) => setLoanDate(newValue)}
                            format={LOAN_DATE_FORMAT}
                            maxDate={dayjs()}
                            sx={{ width: '100%' }}
                          />
                      </DemoContainer>
                    </LocalizationProvider>
                  </Grid2>
                  <Grid2 xs={12} md={4}>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <TextField
                        fullWidth
                        label="ණය අංකය"
                        value={loanNumber}
                        onChange={(e) => setLoanNumber(e.target.value)}
                        variant="outlined"
                        size="medium"
                        type="number"
                        helperText="ස්වයංක්‍රීයව පූරණය වේ"
                        sx={{
                          '& .MuiInputBase-input': {
                            backgroundColor: loanNumber ? '#e8f5e8' : 'transparent',
                          }
                        }}
                      />
                      <Tooltip title="නව ණය අංකයක් ලබා ගන්න">
                        <IconButton
                          onClick={getNextLoanNumber}
                          sx={{ 
                            bgcolor: '#f5f5f5',
                            '&:hover': { bgcolor: '#e0e0e0' },
                            height: '56px',
                            width: '56px'
                          }}
                        >
                          <RefreshIcon />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Grid2>
                  <Grid2 xs={12} md={4}>
                    <TextField
                      fullWidth
                      label="ණය මුදල"
                      value={loanAmount}
                      onChange={(e) => setLoanAmount(e.target.value)}
                      variant="outlined"
                      size="medium"
                      type="number"
                    />
                  </Grid2>
                </Grid2>

                {Number(loanAmount) > 0 && (() => {
                  const amt = Number(loanAmount)
                  const monthlyPrincipal = Math.round(amt / (blacklistRules.maxDurationMonths || 10))
                  const firstMonthInterest = Math.round(amt * ((blacklistRules.monthlyInterestRate ?? 3) / 100))
                  const firstMonthTotal = monthlyPrincipal + firstMonthInterest
                  const combinedOverdueRate = Number(
                    ((blacklistRules.monthlyInterestRate ?? 3) + (blacklistRules.penaltyInterestRate ?? 3)).toFixed(2)
                  )
                  return (
                    <Paper elevation={0} sx={{ mt: 3, p: 2, borderRadius: 2, bgcolor: '#fff8e1', border: '1px solid #ffe082' }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#e65100', mb: 1.5 }}>
                        ඇස්තමේන්තුගත පොලී විස්තර
                      </Typography>
                      <Grid2 container spacing={2}>
                        <Grid2 xs={12} sm={6} md={3}>
                          <Typography variant="caption" color="textSecondary">
                            මාසික මූලික වාරිකය ({blacklistRules.maxDurationMonths} මාස)
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                            {formatCurrency(monthlyPrincipal)}
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={3}>
                          <Typography variant="caption" color="textSecondary">
                            පළමු මාසයේ පොලිය ({blacklistRules.monthlyInterestRate}%)
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: '#e65100' }}>
                            {formatCurrency(firstMonthInterest)}
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={3}>
                          <Typography variant="caption" color="textSecondary">
                            පළමු මාසයේ මුළු ඇස්තමේන්තු වාරිකය
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: '#2e7d32' }}>
                            {formatCurrency(firstMonthTotal)}
                          </Typography>
                        </Grid2>
                        <Grid2 xs={12} sm={6} md={3}>
                          <Typography variant="caption" color="textSecondary">
                            කාලය (මාස {blacklistRules.maxDurationMonths}) ඉක්මවූ පසු දඩ පොලිය
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#c62828' }}>
                            {blacklistRules.monthlyInterestRate}% + {blacklistRules.penaltyInterestRate}% (මුළු {combinedOverdueRate}%)
                          </Typography>
                        </Grid2>
                      </Grid2>
                    </Paper>
                  )
                })()}

                <Divider sx={{ my: 3 }} />
                
                <Box sx={{ textAlign: 'right' }}>
                  <Button
                    variant="contained"
                    onClick={handleApply}
                    disabled={
                      member?.loanEligibility?.canApplyForLoan === false ||
                      !loanAmount || Number(loanAmount) <= 0 || !loanNumber ||
                      isGuarantorInvalid(guarantor1, guarantor2) ||
                      isGuarantorInvalid(guarantor2, guarantor1)
                    }
                    startIcon={<CheckCircleIcon />}
                    sx={{ 
                      px: 4, 
                      py: 1.5, 
                      borderRadius: 2,
                      background: 'linear-gradient(45deg, #4caf50 30%, #66bb6a 90%)',
                      boxShadow: '0 3px 5px 2px rgba(76, 175, 80, .3)',
                      '&:hover': {
                        background: 'linear-gradient(45deg, #388e3c 30%, #4caf50 90%)',
                      }
                    }}
                  >
                    නිකුත් කරන්න
                  </Button>
                </Box>
              </CardContent>
            </Card>
          </Box>
        )}

        {/* Blacklisted Members Panel */}
        <Accordion defaultExpanded={false} sx={{ mt: 3, borderRadius: 2, '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%', pr: 1 }}>
              <BlockIcon color="error" />
              <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#c62828', flexGrow: 1 }}>
                අසාදු ලේඛනගත සාමාජිකයින් — නව ණය තහනම් (Blacklisted Members)
              </Typography>
              <Chip
                label={blacklistedMembers.length}
                color="error"
                size="small"
                sx={{ fontWeight: 'bold' }}
              />
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
              <Typography variant="body2">
                ණය කාල සීමාව (මාස {blacklistRules.maxDurationMonths}) ඉක්මවා ණය සම්පූර්ණ කළ පසු සාමාජිකයින් මාස{' '}
                {blacklistRules.banMonths} ක කාලයක් නව ණය සඳහා අසාදු ලේඛනගත (Blacklist) වේ.
              </Typography>
            </Alert>
            {blacklistLoading ? (
              <Typography variant="body2" color="textSecondary" sx={{ py: 2 }}>
                දත්ත පූරණය වෙමින් පවතී...
              </Typography>
            ) : blacklistedMembers.length === 0 ? (
              <Alert severity="success" sx={{ borderRadius: 2 }}>
                දැනට අසාදු ලේඛනගත සාමාජිකයින් නොමැත.
              </Alert>
            ) : (
              <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: '#ffebee' }}>
                      <TableCell sx={{ fontWeight: 'bold' }}>සා. අංකය</TableCell>
                      <TableCell sx={{ fontWeight: 'bold' }}>නම</TableCell>
                      <TableCell sx={{ fontWeight: 'bold' }}>පසුගිය ණය අංකය</TableCell>
                      <TableCell sx={{ fontWeight: 'bold' }}>ණය දිනය</TableCell>
                      <TableCell sx={{ fontWeight: 'bold' }}>අවසන් කළ දිනය</TableCell>
                      <TableCell sx={{ fontWeight: 'bold' }}>ගත වූ කාලය</TableCell>
                      <TableCell sx={{ fontWeight: 'bold' }}>තහනම අවසන් වන දිනය</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {blacklistedMembers.map((m) => (
                      <TableRow key={m._id || m.member_id} hover>
                        <TableCell sx={{ fontWeight: 'bold' }}>{m.member_id}</TableCell>
                        <TableCell>{m.name}</TableCell>
                        <TableCell>{m.loanNumber || '-'}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatLoanDate(m.loanDate)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatLoanDate(m.settlementDate)}</TableCell>
                        <TableCell>
                          {m.durationMonths ? (
                            <Chip
                              label={`මාස ${m.durationMonths}`}
                              color="error"
                              size="small"
                              variant="outlined"
                            />
                          ) : '-'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 'bold', color: '#c62828' }}>
                          {formatLoanDate(m.banUntil)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </AccordionDetails>
        </Accordion>
      </Box>
    </Layout>
  )
}
