import React, { useState, useEffect, useRef, useCallback } from "react"
import Layout from "../../components/layout"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  TextField,
  Typography,
} from "@mui/material"
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import CloseIcon from '@mui/icons-material/Close';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import SearchIcon from '@mui/icons-material/Search';
import SummarizeIcon from '@mui/icons-material/Summarize';
import GroupIcon from '@mui/icons-material/Group';
import GavelIcon from '@mui/icons-material/Gavel';
import PaymentsIcon from '@mui/icons-material/Payments';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import PhoneIcon from '@mui/icons-material/Phone';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { formatLoanDate } from "../../utils/dateFormat";
import { getEffectiveRepresentativeIndex } from "../../utils/representativeHelper";
import MemberHistorySection from "../../components/member/MemberHistorySection";
import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"
import StickyHeadTable from "../../components/StickyHeadTable"

/**
 * Format Sri Lankan phone/WhatsApp numbers with readable spaces.
 */
const formatPhoneNumber = (value) => {
  if (!value) return "-"
  const trimmed = String(value).trim()
  if (!trimmed) return "-"
  const hasPlus94 = trimmed.startsWith("+94")
  const digits = trimmed.replace(/[^\d]/g, "")
  if (digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`
  }
  if ((hasPlus94 || digits.startsWith("94")) && digits.length === 11) {
    return `+94 ${digits.slice(2, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return trimmed
}

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

export default function FullDetails() {
  //un authorized access preventing
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [memberId, setMemberId] = useState("")
  const [member, setMember] = useState({})
  const [hasSearched, setHasSearched] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [fetchError, setFetchError] = useState("")
  const [editOpeningDialogOpen, setEditOpeningDialogOpen] = useState(false)
  const [openingBalanceInput, setOpeningBalanceInput] = useState("")
  const [initialOpeningBalance, setInitialOpeningBalance] = useState("")
  const [savingOpeningBalance, setSavingOpeningBalance] = useState(false)
  const [collapsedYears, setCollapsedYears] = useState(() => new Set())

  const toggleLedgerYear = (year) => {
    const key = String(year)
    setCollapsedYears((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  const [openingBalanceError, setOpeningBalanceError] = useState("")
  const activeAbortRef = useRef(null)
  const isTreasurer = roles.includes("treasurer")

  const fetchMemberDetails = useCallback(async (targetId) => {
    if (!targetId) return

    if (activeAbortRef.current) {
      activeAbortRef.current.abort()
    }
    const controller = new AbortController()
    activeAbortRef.current = controller

    setHasSearched(true)
    setIsSearching(true)
    setFetchError("")
    setMember({})

    try {
      const response = await api.get(
        `/member/getMemberAllInfoById?member_id=${targetId}`,
        { signal: controller.signal }
      )
      if (activeAbortRef.current !== controller) return
      setMember(response?.data?.memberData || {})
    } catch (error) {
      if (error?.name === "CanceledError" || error?.code === "ERR_CANCELED") {
        return
      }
      if (activeAbortRef.current !== controller) return
      setMember({})
      if (error?.response?.status !== 404) {
        console.error("Axios error: ", error)
        setFetchError("සාමාජික තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න.")
      }
    } finally {
      if (activeAbortRef.current === controller) {
        setIsSearching(false)
      }
    }
  }, [])

  // Check for memberId in URL parameters and auto-fetch member data
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const memberIdFromUrl = params.get('memberId')
      if (memberIdFromUrl) {
        setMemberId(memberIdFromUrl)
        fetchMemberDetails(memberIdFromUrl)
      }
    }
    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort()
      }
    }
  }, [fetchMemberDetails])

  // Normalize and parse deactivated date from various possible shapes
  // Only treat member as deactivated when the field parses to a valid date.
  const getDeactivatedInfo = (m) => {
    if (!m) return { isDeactivated: false, dateText: null }
    const raw = m.deactivated_at ?? m.memberDetails?.deactivated_at ?? m.memberDetails?.deactivatedAt ?? m.memberDetails?.member?.deactivated_at
    if (!raw) return { isDeactivated: false, dateText: null }

    // Normalize different shapes returned by Mongo/JSON
    let iso = null
    if (typeof raw === 'string') iso = raw
    else if (raw instanceof Date) iso = raw.toISOString()
    else if (raw && raw.$date) {
      if (typeof raw.$date === 'string') iso = raw.$date
      else if (raw.$date && raw.$date.$numberLong) iso = Number(raw.$date.$numberLong)
      else iso = String(raw.$date)
    } else if (raw && raw.$numberLong) {
      iso = Number(raw.$numberLong)
    } else if (typeof raw === 'number') {
      iso = raw
    } else {
      iso = String(raw)
    }

    const dateObj = new Date(iso)
    // If parsing failed, do NOT consider the member deactivated (avoids showing "Deactivated: Active" for non-date values)
    if (isNaN(dateObj)) return { isDeactivated: false, dateText: null }

    return { isDeactivated: true, dateText: dateObj.toLocaleDateString(), dateObj }
  }

  const [loan, setLoan] = useState(null)
  const [earlyPayments, setEarlyPayments] = useState([])
  const [calculatedInterest, setCalculatedInterest] = useState(null)

  // background color for member info: use warning tint only for deactivated members
  const deactInfo = getDeactivatedInfo(member)
  const memberWarningBg = deactInfo.isDeactivated ? '#f48b7bff' : '#f5f7fa'

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    const allowedRoles = ["vice-secretary", "treasurer", "loan-treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]
    if (!isAuthenticated || !roles.some(role => allowedRoles.includes(role))) {
      navigate("/login/user-login")
    }
  }

  const getMemberById = () => {
    fetchMemberDetails(memberId)
  }

  const handleOpenEditOpeningBalance = () => {
    const val = String(member.memberDetails?.due2023 ?? 0)
    setOpeningBalanceInput(val)
    setInitialOpeningBalance(val)
    setOpeningBalanceError("")
    setEditOpeningDialogOpen(true)
  }

  const handleSaveOpeningBalance = async () => {
    const trimmed = String(openingBalanceInput).trim()
    const parsed = Number(trimmed)
    if (trimmed === "" || !Number.isFinite(parsed)) {
      setOpeningBalanceError("වලංගු මුදලක් ඇතුළත් කරන්න.")
      return
    }
    const targetMemberId = member.memberDetails?.member_id
    if (!targetMemberId) return

    setSavingOpeningBalance(true)
    setOpeningBalanceError("")
    try {
      await api.put(`/member/opening2024Balance/${targetMemberId}`, { due2023: parsed })
      setEditOpeningDialogOpen(false)
      await fetchMemberDetails(targetMemberId)
    } catch (error) {
      setOpeningBalanceError(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          "2024 ආරම්භක ශේෂය යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setSavingOpeningBalance(false)
    }
  }

  const dependentsColumnsArray = [
    {
      id: "name",
      label: "නම",
      minWidth: 50,
    },
    { id: "relationship", label: "නෑකම", minWidth: 50 },
    { id: "death", label: "", minWidth: 50 },
  ]
  const dependentsList = member.memberDetails?.dependents || []
  const representativeIndex = getEffectiveRepresentativeIndex(dependentsList)
  const dependentsDataArray = dependentsList.map((dependent, index) => {
    return {
      name:
        index === representativeIndex
          ? `${dependent.name} (නියෝජිතයා)`
          : dependent.name,
      relationship: dependent.relationship,
      death: dependent.dateOfDeath != null ? "මිය ගොස් ඇත" : "",
    }
  })
  // format currency in LKR (Sinhala locale)
  const formatCurrency = (v) => new Intl.NumberFormat("si-LK", { style: "currency", currency: "LKR" }).format(v || 0)
  const currentYear = new Date().getFullYear()
  const monthsElapsed = new Date().getMonth() // 0 for Jan
  const carryForwardMap = member.yearlyCarryForward || {}

  const renderBalanceCell = (amount) => {
    const val = Number(amount || 0)
    if (val === 0) return formatCurrency(0)
    if (val > 0) {
      return (
        <Box
          component="span"
          sx={{
            bgcolor: "#ffebee",
            color: "#c62828 !important",
            fontWeight: 800,
            px: 1,
            py: 0.25,
            borderRadius: 1,
            display: "inline-block",
          }}
        >
          {`හිඟ: ${formatCurrency(val)}`}
        </Box>
      )
    }
    return `ඉතිරි: ${formatCurrency(Math.abs(val))}`
  }

  const renderCarryBadge = (amount, positivePrefix, negativePrefix) => {
    if (!amount) return null
    return (
      <div
        style={{
          fontSize: "0.75rem",
          fontWeight: 600,
          color: amount > 0 ? "#d32f2f" : "#2e7d32",
        }}
      >
        {amount > 0
          ? `${positivePrefix}: ${formatCurrency(amount)}`
          : `${negativePrefix}: ${formatCurrency(Math.abs(amount))}`}
      </div>
    )
  }

  const MONTH_SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const formatRateSegments = (segments) => {
    if (!Array.isArray(segments) || segments.length <= 1) return null
    return segments
      .map(seg => {
        const startLabel = MONTH_SHORT_NAMES[seg.startMonth - 1] || seg.startMonth
        const endLabel = MONTH_SHORT_NAMES[seg.endMonth - 1] || seg.endMonth
        const rangeLabel = seg.startMonth === seg.endMonth ? startLabel : `${startLabel}–${endLabel}`
        if (seg.isExempt || Number(seg.monthlyRate) === 0) {
          return `${rangeLabel}: LKR 0 (නිදහස්)`
        }
        return `${rangeLabel}: ${seg.monthlyRate}`
      })
      .join(" | ")
  }

  const renderMembershipHeader = (expectedBase, openingMem, rateSegments) => {
    const segmentSummary = formatRateSegments(rateSegments)
    return (
      <>
        <div>සාමාජික මුදල් ගෙවීම්</div>
        <div style={{ fontSize: "0.82rem", fontWeight: 400 }}>{`(${formatCurrency(expectedBase)})`}</div>
        {segmentSummary && (
          <div style={{ fontSize: "0.72rem", fontWeight: 500, color: "#1565c0" }}>
            {segmentSummary}
          </div>
        )}
        {renderCarryBadge(openingMem, "+ පෙර හිඟ", "- පෙර ඉතිරි")}
      </>
    )
  }

  const renderFineChargedHeader = (openingFine) => (
    <>
      <div>දඩ/හිඟ මුදල</div>
      {openingFine > 0 && renderCarryBadge(openingFine, "+ පෙර හිඟ", "")}
    </>
  )

  const renderFinePaidHeader = (label, openingFine) => (
    <>
      <div>{label}</div>
      {openingFine < 0 && renderCarryBadge(openingFine, "", "+ පෙර ඉතිරි")}
    </>
  )

  const buildYearLedger = (year) => {
    const rawFines = (member.fines?.[year]?.fines || []).filter(r => r.fineType !== "Total")
    const rawPayments = (member.groupedPayments?.[year]?.payments || []).filter(r => r.date !== "Total")
    const yearCarry = carryForwardMap[year] || { openingMem: 0, openingFine: 0 }
    const openingMem = Number(yearCarry.openingMem || 0)
    const openingFine = Number(yearCarry.openingFine || 0)
    const opening2024Balance = Number(
      yearCarry.opening2024Balance ?? (parseInt(year, 10) === 2024 ? member.memberDetails?.due2023 : 0) ?? 0
    )
    const monthsForYear = parseInt(year, 10) === currentYear ? monthsElapsed : 12
    const expectedForYear =
      yearCarry.expectedBase ??
      member.groupedPayments?.[year]?.expectedMembershipPayment ??
      ((yearCarry.monthlyBaseRate ?? member.groupedPayments?.[year]?.monthlyBaseRate ?? member.membershipRate ?? 0) * monthsForYear)

    const entries = []

    rawFines.forEach((f) => {
      const normalizedDate = String(f.date || "").replace(/-/g, "/")
      entries.push({
        date: normalizedDate,
        sortOrder: 1,
        reason: (f.fineType || "").trim() || "දඩ අයකිරීම",
        memAmount: 0,
        fineCharged: Number(f.fineAmount || 0),
        fineAmount: 0,
      })
    })

    rawPayments.forEach((p) => {
      const normalizedDate = String(p.date || "").replace(/-/g, "/")
      const memAmt = Number(p.memAmount || 0)
      const fineAmt = Number(p.fineAmount || 0)
      if (memAmt > 0) {
        entries.push({
          date: normalizedDate,
          sortOrder: 2,
          reason: yearCarry.isPaidFreeYear
            ? "සාමාජික මුදල් ගෙවීම (මුදල් ගෙවීම මගින් නිදහස්)"
            : "සාමාජික මුදල් ගෙවීම",
          memAmount: memAmt,
          fineCharged: 0,
          fineAmount: 0,
        })
      }
      if (fineAmt > 0) {
        entries.push({
          date: normalizedDate,
          sortOrder: 3,
          reason: "දඩ/හිඟ ගෙවීම",
          memAmount: 0,
          fineCharged: 0,
          fineAmount: fineAmt,
        })
      }
    })

    let totalMem = 0
    let totalFineCharged = 0
    let totalFinePaid = 0

    const rows = entries
      .sort((a, b) => a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder)
      .map((item) => {
        totalMem += item.memAmount
        totalFineCharged += item.fineCharged
        totalFinePaid += item.fineAmount
        return {
          date: item.date,
          fineType: item.reason,
          memAmount: item.memAmount,
          fineCharged: item.fineCharged > 0 ? (
            <Box sx={{ color: "#d32f2f", fontWeight: 700 }}>{item.fineCharged}</Box>
          ) : 0,
          fineAmount: item.fineAmount > 0 ? (
            <Box sx={{ color: "#2e7d32", fontWeight: 700 }}>{item.fineAmount}</Box>
          ) : 0,
        }
      })

    if (parseInt(year, 10) === 2024 && opening2024Balance !== 0) {
      const openingCharge = opening2024Balance > 0 ? opening2024Balance : 0
      const openingCredit = opening2024Balance < 0 ? Math.abs(opening2024Balance) : 0
      totalFineCharged += openingCharge
      totalFinePaid += openingCredit
      const openingLabel = opening2024Balance > 0 ? "2024 ආරම්භක හිඟ" : "2024 ආරම්භක ඉතිරිය"
      rows.unshift({
        date: "2024/01/01",
        fineType: isTreasurer ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <span>{openingLabel}</span>
            <IconButton
              size="small"
              color="primary"
              onClick={handleOpenEditOpeningBalance}
              aria-label="Edit 2024 starting balance"
              sx={{ p: 0.25 }}
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Box>
        ) : (
          openingLabel
        ),
        memAmount: 0,
        fineCharged: openingCharge > 0 ? (
          <Box sx={{ color: "#d32f2f", fontWeight: 700 }}>{openingCharge}</Box>
        ) : 0,
        fineAmount: openingCredit > 0 ? (
          <Box sx={{ color: "#2e7d32", fontWeight: 700 }}>{openingCredit}</Box>
        ) : 0,
      })
    }

    const rawMem = expectedForYear + openingMem - totalMem
    const rawFine = openingFine + totalFineCharged - totalFinePaid
    const fallbackOffset = rawFine < 0 && rawMem > 0 ? Math.min(rawMem, Math.abs(rawFine)) : 0
    const offsetToMembership = yearCarry.offsetToMembership ?? fallbackOffset
    const closingMem = yearCarry.closingMem ?? (rawMem - fallbackOffset)
    const closingFine = yearCarry.closingFine ?? (rawFine + fallbackOffset)

    const footerRow = {
      date: "Balance",
      fineType: "",
      memAmount: renderBalanceCell(closingMem),
      fineCharged: closingFine > 0 ? renderBalanceCell(closingFine) : closingFine === 0 ? formatCurrency(0) : "-",
      fineAmount:
        closingFine < 0 ? (
          renderBalanceCell(closingFine)
        ) : offsetToMembership > 0 ? (
          <Box>
            <div>{formatCurrency(0)}</div>
            <Typography variant="caption" sx={{ display: "block", fontSize: "0.7rem", opacity: 0.9 }}>
              {`(සා. හිඟයෙන් ${formatCurrency(offsetToMembership)} අඩු කළා)`}
            </Typography>
          </Box>
        ) : closingFine === 0 ? (
          formatCurrency(0)
        ) : (
          "-"
        ),
    }

    return { rows, footerRow, openingMem, openingFine, expectedForYear }
  }

  const allLedgerYears = Array.from(
    new Set([
      ...Object.keys(member.groupedPayments || {}),
      ...Object.keys(member.fines || {}),
      ...Object.keys(carryForwardMap).filter(
        y =>
          Number(carryForwardMap[y]?.openingMem || 0) !== 0 ||
          Number(carryForwardMap[y]?.openingFine || 0) !== 0 ||
          Number(carryForwardMap[y]?.opening2024Balance || 0) !== 0 ||
          Number(carryForwardMap[y]?.expectedBase || 0) > 0
      ),
    ])
  ).sort((a, b) => Number(b) - Number(a))

  const loanColumns = [
    { id: "date", label: "ණය වු දිනය", minWidth: 50 },
    { id: "id", label: "අංකය", minWidth: 50 },
    // { id: "amount", label: "Loan Amount", minWidth: 50 },
    { id: "remaining", label: "ඉතිරි මුදල", minWidth: 50 },
    { id: "interest", label: "පොලිය", minWidth: 50 },
    { id: "penaltyInterest", label: "දඩ පොලිය", minWidth: 50 },
    { id: "installment", label: "වාරිකය", minWidth: 50 },
    { id: "due", label: "මුළු මුදල", minWidth: 50, align: "right" },
  ]
  const loanPaymentColumns = [
    { id: "date", label: "දිනය", minWidth: 50 },
    { id: "payedTotal", label: "මුළු මුදල", minWidth: 50 },
    { id: "amount", label: "ණය මුදල", minWidth: 50 },
    { id: "interest", label: "පොලිය", minWidth: 50 },
    { id: "penaltyInterest", label: "දඩ පොලිය", minWidth: 50 },
    { id: "actions", label: "", minWidth: 50 },
  ]
  //   console.log("dependentsDataArray:", dependentsDataArray)
  const getBalanceCardStyle = (amount, { emphasized = false, isFine = false } = {}) => {
    const num = Number(amount || 0)
    if (num < 0) {
      return {
        bgcolor: "#ecfdf5",
        borderColor: emphasized ? "#16a34a" : "#bbf7d0",
        labelColor: "#047857",
        valueColor: "#064e3b",
      }
    }
    if (num > 0) {
      if (isFine) {
        return {
          bgcolor: "#fef2f2",
          borderColor: emphasized ? "#ef4444" : "#fecaca",
          labelColor: "#b91c1c",
          valueColor: "#7f1d1d",
        }
      }
      return {
        bgcolor: "#fff7ed",
        borderColor: emphasized ? "#ea580c" : "#fed7aa",
        labelColor: "#c2410c",
        valueColor: "#7c2d12",
      }
    }
    return {
      bgcolor: "#f8fafc",
      borderColor: emphasized ? "#94a3b8" : "#e2e8f0",
      labelColor: "#475569",
      valueColor: "#1e293b",
    }
  }

  const hasInstallment = Boolean(member.loanInfo?.calculatedInterest?.installment > 0)
  const memStyle = getBalanceCardStyle(member.currentMembershipDue)
  const fineStyle = getBalanceCardStyle(member.currentFineDue, { isFine: true })
  const totalStyle = getBalanceCardStyle(member.totalDue, {
    emphasized: true,
    isFine: Number(member.totalDue || 0) > 0,
  })

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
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
              <AccountCircleIcon sx={{ fontSize: { xs: 26, sm: 30 } }} />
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
                සාමාජික මුල්‍ය තොරතුරු
              </Typography>
              <Typography
                variant="body2"
                sx={{ opacity: 0.9, mt: 0.5, fontSize: { xs: "0.82rem", sm: "0.9rem" } }}
              >
                සාමාජික ගිණුම් ශේෂය, වාර්ෂික අයවීම් / ගෙවීම්, යැපෙන්නන් සහ ණය තොරතුරු
              </Typography>
            </Box>
          </Box>
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(-1)}
            sx={{
              color: "#fff",
              borderColor: "rgba(255,255,255,0.65)",
              bgcolor: "rgba(255,255,255,0.14)",
              fontWeight: 600,
              borderRadius: 2,
              textTransform: "none",
              "&:hover": {
                borderColor: "#fff",
                bgcolor: "rgba(255,255,255,0.24)",
              },
            }}
          >
            ආපසු යන්න
          </Button>
        </Box>
      </Paper>

      {/* Member Search */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2, sm: 2.5 },
          mb: 3,
          borderRadius: 3,
          border: "1px solid #e2e8f0",
          bgcolor: "#fff",
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.5,
            alignItems: { xs: "stretch", sm: "center" },
          }}
        >
          <TextField
            id="outlined-basic"
            size="small"
            label="සාමාජික අංකය"
            placeholder="සාමාජික අංකය ඇතුළත් කර Enter ඔබන්න..."
            variant="outlined"
            type="number"
            value={memberId}
            onChange={e => {
              const v = e.target.value
              setMemberId(v)
              if (activeAbortRef.current) activeAbortRef.current.abort()
              setHasSearched(false)
              setMember({})
              setIsSearching(false)
              setFetchError("")
              setEditOpeningDialogOpen(false)
              setCollapsedYears(new Set())
            }}
            onKeyDown={e => {
              if (e.key === "Enter" && memberId && !isSearching) {
                e.preventDefault()
                e.target.blur()
                getMemberById()
              }
            }}
            onWheel={e => e.target.blur()}
            inputProps={{ onWheel: e => e.currentTarget.blur() }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
              endAdornment: memberId ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Clear member ID"
                    onClick={() => {
                      setMemberId("")
                      if (activeAbortRef.current) activeAbortRef.current.abort()
                      setHasSearched(false)
                      setMember({})
                      setIsSearching(false)
                      setFetchError("")
                      setEditOpeningDialogOpen(false)
                      setCollapsedYears(new Set())
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
            fullWidth
          />
          <Button
            variant="contained"
            onClick={getMemberById}
            disabled={!memberId || isSearching}
            startIcon={
              isSearching ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <SearchIcon />
              )
            }
            sx={{
              flexShrink: 0,
              height: 40,
              px: 3,
              borderRadius: 2,
              textTransform: "none",
              fontWeight: 700,
              minWidth: { xs: "100%", sm: 140 },
            }}
          >
            {isSearching ? "සොයමින්..." : "සොයන්න"}
          </Button>
        </Box>
        {isSearching && <LinearProgress sx={{ mt: 1.5, borderRadius: 1 }} />}
      </Paper>

      {fetchError && (
        <Alert
          severity="error"
          sx={{ mb: 2.5, borderRadius: 2 }}
          action={
            <Button color="inherit" size="small" onClick={getMemberById}>
              නැවත උත්සාහ කරන්න
            </Button>
          }
        >
          {fetchError}
        </Alert>
      )}

      {isSearching ? (
        <Paper
          elevation={0}
          sx={{
            p: 5,
            mb: 3,
            textAlign: "center",
            borderRadius: 3,
            border: "1px solid #e2e8f0",
          }}
        >
          <CircularProgress size={38} sx={{ mb: 2 }} />
          <Typography variant="h6" color="text.secondary">
            සාමාජික තොරතුරු පූරණය වෙමින් පවතී...
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            කරුණාකර මදක් රැඳී සිටින්න
          </Typography>
        </Paper>
      ) : !member.memberDetails ? (
        hasSearched && !fetchError ? (
          <Alert severity="warning" sx={{ mb: 3, borderRadius: 2 }}>
            සාමාජික අංක <strong>{memberId}</strong> සඳහා සාමාජිකයෙකු හමු නොවීය.
          </Alert>
        ) : !fetchError ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 4, sm: 5 },
              mb: 3,
              borderRadius: 3,
              border: "1px dashed #cbd5e1",
              bgcolor: "#f8fafc",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: 1.25,
            }}
          >
            <Avatar sx={{ bgcolor: "#eef2ff", color: "#4f46e5", width: 52, height: 52 }}>
              <AccountCircleIcon fontSize="large" />
            </Avatar>
            <Typography variant="subtitle1" align="center" sx={{ fontWeight: 700, color: "#1e293b" }}>
              සාමාජික තොරතුරු බැලීමට ඉහත සාමාජික අංකය ඇතුළත් කර සොයන්න
            </Typography>
          </Paper>
        ) : null
      ) : (
        <>
          {/* Member Basic Info Profile Card */}
          <Paper
            elevation={0}
            sx={{
              p: { xs: 2, sm: 3 },
              mb: 2.5,
              borderRadius: 3,
              border: "1px solid #e2e8f0",
              bgcolor: memberWarningBg || "#fff",
            }}
          >
            {(() => {
              const deact = getDeactivatedInfo(member)
              const STATUS_LABELS = {
                regular: "සාමාන්‍ය",
                "funeral-free": "අවමංගල්‍ය වැඩවලින් නිදහස්",
                "attendance-free": "පැමිණීමෙන් නිදහස්",
                "paid-free": "මුදල් ගෙවීම මගින් නිදහස් වූ",
                free: "නිදහස්",
                suspended: "තාවකාලිකව අත්හිටුවන ලද",
                canceled: "අවලංගු කරන ලද",
              }
              const rawStatus = member.activeStatus || member.memberDetails?.status
              const statusLabel = deact.isDeactivated
                ? "අක්‍රීය"
                : STATUS_LABELS[rawStatus] || rawStatus || "-"
              const statusColor =
                deact.isDeactivated || rawStatus === "canceled"
                  ? "error"
                  : rawStatus === "suspended"
                  ? "warning"
                  : rawStatus === "regular"
                  ? "success"
                  : "info"

              return (
                <>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: 2,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                        <Chip
                          size="small"
                          label={`#${member.memberDetails?.member_id ?? memberId}`}
                          sx={{
                            bgcolor: "#eef2ff",
                            color: "#3730a3",
                            fontWeight: 800,
                            fontSize: "0.82rem",
                          }}
                        />
                        <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                          {member.memberDetails?.name}
                        </Typography>
                        <Chip size="small" color={statusColor} label={statusLabel} sx={{ fontWeight: 600 }} />
                        {member.memberDetails?.dateOfDeath && !deact.isDeactivated && (
                          <Chip
                            size="small"
                            color="error"
                            variant="outlined"
                            label={`මියගොස් ඇත: ${formatLoanDate(member.memberDetails.dateOfDeath)}`}
                            sx={{ fontWeight: 700 }}
                          />
                        )}
                      </Box>

                      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
                        {member.memberDetails?.nominalMember?.name && !deact.isDeactivated && (
                          <Chip
                            size="small"
                            color="info"
                            variant="outlined"
                            label={`නාමික සාමාජිකයා: ${member.memberDetails.nominalMember.name}${member.memberDetails.nominalMember.relationship ? ` (${member.memberDetails.nominalMember.relationship})` : ""}`}
                            sx={{ fontWeight: 600 }}
                          />
                        )}
                        {member.scheduledStatusChange && !deact.isDeactivated && (
                          <Chip
                            size="small"
                            color="info"
                            variant="outlined"
                            label={`${member.scheduledStatusChange.effectiveYear}-${String(member.scheduledStatusChange.effectiveMonth).padStart(2, "0")} සිට: ${STATUS_LABELS[member.scheduledStatusChange.status] || member.scheduledStatusChange.status}`}
                          />
                        )}
                        {Array.isArray(member.memberDetails?.paidFreeYears) &&
                          member.memberDetails.paidFreeYears.length > 0 && (
                            <Chip
                              size="small"
                              color="info"
                              variant="outlined"
                              label={`නිදහස් වසර: ${member.memberDetails.paidFreeYears.map((e) => e.year).join(", ")}`}
                            />
                          )}
                      </Box>
                    </Box>

                    <Box
                      sx={{
                        px: 2,
                        py: 1,
                        borderRadius: 2,
                        bgcolor: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        textAlign: { xs: "left", sm: "right" },
                      }}
                    >
                      <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 600, display: "block" }}>
                        මාසික සාමාජික මුදල
                      </Typography>
                      <Typography variant="subtitle1" sx={{ fontWeight: 800, color: "#0f172a", lineHeight: 1.2 }}>
                        රු. {member.membershipRate ?? "-"}
                      </Typography>
                      {member.scheduledSiblingsChange && (
                        <Typography variant="caption" color="info.main" display="block" sx={{ fontWeight: 600 }}>
                          {`${member.scheduledSiblingsChange.effectiveYear}-${String(member.scheduledSiblingsChange.effectiveMonth).padStart(2, "0")} සිට: රු. ${member.scheduledSiblingsChange.monthlyRate}`}
                        </Typography>
                      )}
                    </Box>
                  </Box>

                  <Divider sx={{ my: 1.75 }} />

                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: { xs: 1.5, sm: 3 }, alignItems: "center" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <LocationOnIcon sx={{ fontSize: 18, color: "#667eea" }} />
                      <Typography variant="body2">
                        <strong>ප්‍රදේශය:</strong> {member.memberDetails?.area || "-"}
                      </Typography>
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <PhoneIcon sx={{ fontSize: 18, color: "#667eea" }} />
                      <Typography variant="body2">
                        <strong>ජංගම දුරකථනය:</strong>{" "}
                        {member.memberDetails.mobile ? (
                          <a
                            href={`tel:${String(member.memberDetails.mobile).replace(/[\s-]/g, "")}`}
                            style={{ color: "inherit", textDecoration: "none", letterSpacing: "0.02em" }}
                          >
                            {formatPhoneNumber(member.memberDetails.mobile)}
                          </a>
                        ) : (
                          "-"
                        )}
                      </Typography>
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <WhatsAppIcon sx={{ fontSize: 18, color: "#25D366" }} />
                      <Typography variant="body2" sx={{ letterSpacing: "0.02em" }}>
                        <strong>WhatsApp:</strong> {formatPhoneNumber(member.memberDetails.whatsApp)}
                      </Typography>
                    </Box>
                    {deact.isDeactivated && (
                      <Typography variant="body2" color="error" sx={{ fontWeight: 600 }}>
                        අක්‍රීය කළ දිනය: {deact.dateText ?? "(වලංගු නොවන දිනය)"}
                      </Typography>
                    )}
                  </Box>
                </>
              )
            })()}
            <MemberHistorySection
              mode="status"
              statusHistory={member.memberDetails.statusHistory}
              paidFreeYears={member.memberDetails.paidFreeYears}
              compact
            />
            <MemberHistorySection
              mode="membership"
              membershipHistory={member.memberDetails.membershipHistory}
              transferHistory={member.memberDetails.transferHistory}
              dateOfDeath={member.memberDetails.dateOfDeath}
              deactivatedAt={member.memberDetails.deactivated_at}
              membershipTransferredDate={member.memberDetails.membershipTransferredDate}
              memberName={member.memberDetails.name}
              compact
            />
            <MemberHistorySection
              mode="officer"
              officerHistory={member.memberDetails.officerHistory}
              compact
            />
          </Paper>

          {member.membershipStanding &&
            member.membershipStanding.standing !== "active" &&
            !member.memberDetails?.deactivated_at &&
            !member.memberDetails?.dateOfDeath &&
            member.memberDetails?.status !== "canceled" &&
            member.memberDetails?.activeStatus !== "canceled" && (
              <Alert
                severity={member.membershipStanding.isTerminated ? "error" : "warning"}
                sx={{
                  mb: 2.5,
                  borderRadius: 2,
                  border: "1px solid",
                  borderColor: member.membershipStanding.isTerminated ? "#ef5350" : "#ff9800",
                }}
              >
                <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                  {member.membershipStanding.isTerminated
                    ? "සාමාජිකත්වය අහෝසි වීමේ කොන්දේසි සපුරා ඇත"
                    : "සාමාජිකත්වය තාවකාලිකව අත්හිටුවීමේ කොන්දේසි සපුරා ඇත"}
                </Typography>
                <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
                  {(member.membershipStanding.reasons || []).map((r, idx) => (
                    <li key={idx}>
                      <Typography variant="body2">
                        {member.membershipStanding.isTerminated && r.severity === "suspended"
                          ? `[අත්හිටුවීම් කොන්දේසිය] ${r.text}`
                          : r.text}
                      </Typography>
                    </li>
                  ))}
                </Box>
                <Typography variant="caption" display="block" sx={{ mt: 1, fontWeight: 600 }}>
                  {member.membershipStanding.isTerminated
                    ? "ව්‍යවස්ථාව අනුව: සාමාජිකත්වය අහෝසි වූ පසු සමිතිය විසින් කිසිදු ගෙවීමක් සිදු කරනු නොලැබේ."
                    : (member.membershipStanding.reasons || []).some((r) => r.code === "arrears-limit")
                    ? "ව්‍යවස්ථාව අනුව: අත්හිටුවීමේ ලිපියේ සිට මාස 3ක් ඇතුළත සියලු හිඟ ගෙවා සක්‍රීය නොකළහොත් සාමාජිකත්වය අහෝසි වේ."
                    : "අදාළ ගෙවීම් හෝ පැමිණීම් සම්පූර්ණ කර සාමාජිකත්වය යළි සක්‍රීය කරගත හැක."}
                </Typography>
              </Alert>
            )}

          {/* Account Summary KPI Cards */}
          <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
            <Grid item xs={12} sm={6} md={hasInstallment ? 3 : 4}>
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  bgcolor: memStyle.bgcolor,
                  border: "1px solid",
                  borderColor: memStyle.borderColor,
                  height: "100%",
                }}
              >
                <Typography variant="caption" sx={{ color: memStyle.labelColor, fontWeight: 700 }}>
                  {(member.currentMembershipDue || 0) < 0 ? "සාමාජික මුදල් ඉතිරිය" : "සාමාජික මුදල් හිඟ"}
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 800, color: memStyle.valueColor, mt: 0.25 }}>
                  රු. {Math.abs(member.currentMembershipDue || 0).toLocaleString()}
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={12} sm={6} md={hasInstallment ? 3 : 4}>
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  bgcolor: fineStyle.bgcolor,
                  border: "1px solid",
                  borderColor: fineStyle.borderColor,
                  height: "100%",
                }}
              >
                <Typography variant="caption" sx={{ color: fineStyle.labelColor, fontWeight: 700 }}>
                  {(member.currentFineDue || 0) < 0 ? "දඩ මුදල් ඉතිරිය" : "දඩ මුදල් හිඟ"}
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 800, color: fineStyle.valueColor, mt: 0.25 }}>
                  රු. {Math.abs(member.currentFineDue || 0).toLocaleString()}
                </Typography>
              </Paper>
            </Grid>
            {hasInstallment && (
              <Grid item xs={12} sm={6} md={3}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 2,
                    borderRadius: 2.5,
                    bgcolor: "#eef2ff",
                    border: "1px solid #c7d2fe",
                    height: "100%",
                  }}
                >
                  <Typography variant="caption" sx={{ color: "#3730a3", fontWeight: 700 }}>
                    ණය වාරිකය
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e1b4b", mt: 0.25 }}>
                    රු. {Number(member.loanInfo.calculatedInterest.installment).toLocaleString()}
                  </Typography>
                </Paper>
              </Grid>
            )}
            <Grid item xs={12} sm={6} md={hasInstallment ? 3 : 4}>
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  bgcolor: totalStyle.bgcolor,
                  border: "1.5px solid",
                  borderColor: totalStyle.borderColor,
                  height: "100%",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                  <AccountBalanceWalletIcon sx={{ fontSize: 16, color: totalStyle.labelColor }} />
                  <Typography variant="caption" sx={{ color: totalStyle.labelColor, fontWeight: 700 }}>
                    {(member.totalDue || 0) < 0 ? "මුළු ඉතිරි මුදල" : "මුළු හිඟ එකතුව"}
                  </Typography>
                </Box>
                <Typography variant="h5" sx={{ fontWeight: 800, color: totalStyle.valueColor, mt: 0.25 }}>
                  රු. {Math.abs(member.totalDue || 0).toLocaleString()}
                </Typography>
              </Paper>
            </Grid>
          </Grid>

          {/* Guarantor Info */}
          {member.loanInfo?.asGuarantor?.length > 0 && (
            <Paper
              elevation={0}
              sx={{
                p: { xs: 2, sm: 2.5 },
                mb: 2.5,
                borderRadius: 3,
                border: "1px solid #e2e8f0",
                bgcolor: "#fff",
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.25 }}>
                <GavelIcon color="primary" fontSize="small" />
                <Typography variant="subtitle1" fontWeight={700}>
                  ඇපවීම් ({member.loanInfo.asGuarantor.length})
                </Typography>
              </Box>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                {member.loanInfo.asGuarantor.map((val, key) => (
                  <Chip
                    key={key}
                    variant="outlined"
                    color="primary"
                    label={`${val.memberId.name} — ණය #${val.loanNumber}`}
                    sx={{ fontWeight: 600 }}
                  />
                ))}
              </Box>
            </Paper>
          )}

          {/* Dependents */}
          <Paper
            elevation={0}
            sx={{
              mb: 3,
              borderRadius: 3,
              border: "1px solid #e2e8f0",
              overflow: "hidden",
              bgcolor: "#fff",
            }}
          >
            <Box
              sx={{
                px: { xs: 2, sm: 2.5 },
                py: 1.5,
                bgcolor: "#f8fafc",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <GroupIcon color="primary" fontSize="small" />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                  යැපෙන්නන්
                </Typography>
              </Box>
              <Chip
                size="small"
                label={`${dependentsDataArray.length}`}
                sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 700 }}
              />
            </Box>
            <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
              <StickyHeadTable
                columnsArray={dependentsColumnsArray}
                dataArray={dependentsDataArray}
                totalRow={false}
                headingAlignment={"left"}
                dataAlignment={"left"}
              />
              <MemberHistorySection
                mode="dependents"
                dependentHistory={member.memberDetails?.dependentHistory}
                siblingsHistory={member.memberDetails?.siblingsHistory}
              />
            </Box>
          </Paper>

          {/* Annual Ledger Cards */}
          {allLedgerYears.map(year => {
            const { rows, footerRow, openingMem, openingFine, expectedForYear } = buildYearLedger(year)
            const monthlyRateSegments = carryForwardMap[year]?.monthlyRateSegments || []
            const isExpanded = !collapsedYears.has(String(year))

            const yearColumns = [
              { id: "date", label: "දිනය", minWidth: 95, align: "center" },
              { id: "fineType", label: "කාරණය", minWidth: 160, align: "left" },
              {
                id: "memAmount",
                label: renderMembershipHeader(expectedForYear, openingMem, monthlyRateSegments),
                minWidth: 135,
                align: "center",
              },
              { id: "fineCharged", label: renderFineChargedHeader(openingFine), minWidth: 115, align: "center" },
              { id: "fineAmount", label: renderFinePaidHeader("දඩ/හිඟ ගෙවීම්", openingFine), minWidth: 120, align: "center" },
            ]

            return (
              <Paper
                key={`ledger-${year}`}
                elevation={0}
                sx={{
                  mb: 3,
                  borderRadius: 3,
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  bgcolor: "#fff",
                }}
              >
                <Box
                  onClick={() => toggleLedgerYear(year)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      toggleLedgerYear(year)
                    }
                  }}
                  sx={{
                    px: { xs: 2, sm: 2.5 },
                    py: 1.25,
                    bgcolor: "#eef2ff",
                    borderBottom: isExpanded ? "1px solid #e0e7ff" : "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 1,
                    cursor: "pointer",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                    <SummarizeIcon sx={{ fontSize: 20, color: "#4338ca" }} />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#1e1b4b" }}>
                      {year} - වසරේ අයවීම් හා ගෙවීම්
                    </Typography>
                    {carryForwardMap[year]?.isPaidFreeYear && (
                      <Chip
                        size="small"
                        color="info"
                        label="මුදල් ගෙවීම මගින් නිදහස්"
                        sx={{ fontWeight: 600 }}
                      />
                    )}
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    {isTreasurer && parseInt(year, 10) === 2024 && member.memberDetails && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditIcon />}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleOpenEditOpeningBalance()
                        }}
                        sx={{ textTransform: "none", bgcolor: "white", borderRadius: 2 }}
                      >
                        2024 ආරම්භක ශේෂය
                      </Button>
                    )}
                    <IconButton
                      size="small"
                      aria-label={isExpanded ? "Collapse year" : "Expand year"}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleLedgerYear(year)
                      }}
                    >
                      {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    </IconButton>
                  </Box>
                </Box>
                <Collapse in={isExpanded}>
                  <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
                    <StickyHeadTable
                      columnsArray={yearColumns}
                      dataArray={rows}
                      footerRow={footerRow}
                      headingAlignment={"left"}
                      dataAlignment={"left"}
                      hidePagination={true}
                    />
                  </Box>
                </Collapse>
              </Paper>
            )
          })}

          {/* Loan & Loan Payments Cards */}
          {member.loanInfo?.loan && (
            <>
              <Paper
                elevation={0}
                sx={{
                  mb: 3,
                  borderRadius: 3,
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  bgcolor: "#fff",
                }}
              >
                <Box
                  sx={{
                    px: { xs: 2, sm: 2.5 },
                    py: 1.5,
                    bgcolor: "#f8fafc",
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  <MonetizationOnIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    ණය ලබා ගැනීම්
                  </Typography>
                </Box>
                <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
                  <StickyHeadTable
                    columnsArray={loanColumns}
                    totalRow={false}
                    hidePagination={true}
                    dataArray={[
                      {
                        date: formatLoanDate(member.loanInfo.loan.loanDate),
                        id: member.loanInfo.loan.loanNumber,
                        remaining: member.loanInfo.loan.loanRemainingAmount || "-",
                        interest: member.loanInfo.calculatedInterest.int || "-",
                        penaltyInterest:
                          member.loanInfo.calculatedInterest.penInt || "-",
                        installment:
                          member.loanInfo.calculatedInterest.installment || "",
                        due:
                          member.loanInfo.loan.loanRemainingAmount +
                            member.loanInfo.calculatedInterest.int +
                            member.loanInfo.calculatedInterest.penInt || "-",
                      },
                    ]}
                  />
                </Box>
              </Paper>

              <Paper
                elevation={0}
                sx={{
                  mb: 3,
                  borderRadius: 3,
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  bgcolor: "#fff",
                }}
              >
                <Box
                  sx={{
                    px: { xs: 2, sm: 2.5 },
                    py: 1.5,
                    bgcolor: "#f8fafc",
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  <PaymentsIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    ණය ගෙවීම්
                  </Typography>
                </Box>
                <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
                  <StickyHeadTable
                    columnsArray={loanPaymentColumns}
                    totalRow={false}
                    dataArray={member.loanInfo.groupedPayments.map(val => ({
                      date: formatLoanDate(val.date),
                      payedTotal:
                        val.principleAmount +
                        val.interestAmount +
                        val.penaltyInterestAmount,
                      amount: val.principleAmount,
                      interest: val.interestAmount || "-",
                      penaltyInterest: val.penaltyInterestAmount || "-",
                    }))}
                  />
                </Box>
              </Paper>
            </>
          )}
        </>
      )}
      {isTreasurer && member.memberDetails && !allLedgerYears.includes("2024") && !isSearching && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 2 }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<EditIcon />}
            onClick={handleOpenEditOpeningBalance}
          >
            2024 ආරම්භක ශේෂය ඇතුළත් කරන්න
          </Button>
        </Box>
      )}
      <Dialog
        open={editOpeningDialogOpen}
        onClose={() => !savingOpeningBalance && setEditOpeningDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>2024 ආරම්භක ශේෂය සංස්කරණය</DialogTitle>
        <DialogContent>
          {openingBalanceError && (
            <Alert severity="error" sx={{ mb: 2, mt: 1 }}>
              {openingBalanceError}
            </Alert>
          )}
          <TextField
            autoFocus
            margin="dense"
            label="2024 ආරම්භක ශේෂය (රු.)"
            type="number"
            fullWidth
            value={openingBalanceInput}
            onChange={(e) => setOpeningBalanceInput(e.target.value)}
            disabled={savingOpeningBalance}
            helperText="හිඟ මුදල් සඳහා ධන (+) අගයද, ඉතිරි මුදල් සඳහා සෘණ (-) අගයද යොදන්න."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditOpeningDialogOpen(false)} disabled={savingOpeningBalance}>
            අවලංගු කරන්න
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveOpeningBalance}
            disabled={
              savingOpeningBalance ||
              String(openingBalanceInput).trim() === "" ||
              !Number.isFinite(Number(String(openingBalanceInput).trim())) ||
              (member.memberDetails?.due2023 !== undefined &&
                member.memberDetails?.due2023 !== null &&
                Number(String(openingBalanceInput).trim()) ===
                  Number(String(initialOpeningBalance).trim()))
            }
          >
            {savingOpeningBalance ? "සුරකිමින්..." : "සුරකින්න"}
          </Button>
        </DialogActions>
      </Dialog>
    </Layout>
  )
}
