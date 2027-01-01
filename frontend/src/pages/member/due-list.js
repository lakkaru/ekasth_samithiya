import React, { useState, useEffect, useMemo } from "react"
import {
  Box,
  Button,
  Chip,
  Typography,
  Alert,
  Snackbar,
  Paper,
  CircularProgress,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Grid2,
  IconButton,
} from "@mui/material"
import {
  AttachMoney as MoneyIcon,
  Print as PrintIcon,
  MailOutline as MailOutlineIcon,
  Close as CloseIcon,
} from "@mui/icons-material"
import dayjs from "dayjs"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { LOAN_DATE_FORMAT } from "../../utils/dateFormat"
import Layout from "../../components/layout"
import StickyHeadTable from "../../components/StickyHeadTable"
import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const hasArrearsLimitReason = (member) => {
  const reasons = member?.membershipStanding?.reasons || []
  if (
    reasons.some((r) => r.code === "deactivated" || r.code === "manual-canceled")
  ) {
    return false
  }
  return reasons.some((r) => r.code === "arrears-limit")
}

const formatLkrPlain = (amount) =>
  `රු. ${Math.round(Math.abs(Number(amount || 0))).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const formatDisplayDate = (dateVal) => {
  if (!dateVal || !dayjs(dateVal).isValid()) return "-"
  return dayjs(dateVal).format(LOAN_DATE_FORMAT)
}

function ArrearsNoticeLetter({
  member,
  letterDate,
  deadlineDate,
  secretaryName,
  customNote,
  dueMeta,
}) {
  if (!member) return null

  const arrearsMultiplier = Number(dueMeta?.arrearsMultiplier || 0)
  const arrearsLimit = Number(dueMeta?.arrearsLimit || 0)
  const memDue = Number(member.membershipDue || 0)
  const fineDue = Number(member.fineDue || 0)
  const totalDue = Number(member.dueWithoutLoan || 0)

  return (
    <Box
      sx={{
        fontFamily: "'Noto Sans Sinhala', sans-serif",
        color: "#000",
        lineHeight: 1.7,
        fontSize: "11.5pt",
      }}
    >
      {/* Letterhead */}
      <Box sx={{ textAlign: "center", pb: 1.5, borderBottom: "2px solid #000", mb: 3 }}>
        <Typography sx={{ fontWeight: 700, fontSize: "15.5pt", lineHeight: 1.3 }}>
          විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය
        </Typography>
        <Typography sx={{ fontSize: "10.5pt", mt: 0.25 }}>
          ප්‍රධාන ලේකම් කාර්යාලය
        </Typography>
      </Box>

      {/* Date & Member ID */}
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 3, fontSize: "11pt" }}>
        <span>
          <strong>දිනය:</strong> {formatDisplayDate(letterDate)}
        </span>
        <span>
          <strong>සාමාජික අංකය:</strong> #{member.member_id}
        </span>
      </Box>

      {/* Recipient Block */}
      <Box sx={{ mb: 3, fontSize: "11pt", lineHeight: 1.6 }}>
        <Box sx={{ fontWeight: 700 }}>{member.name}</Box>
        {member.address && <Box sx={{ whiteSpace: "pre-line" }}>{member.address}</Box>}
        {member.area && <Box>ප්‍රදේශය: {member.area}</Box>}
        {member.mobile && <Box>දුරකථන: {member.mobile}</Box>}
      </Box>

      {/* Subject */}
      <Typography
        sx={{
          fontWeight: 700,
          fontSize: "11.5pt",
          textDecoration: "underline",
          mb: 2,
          lineHeight: 1.5,
        }}
      >
        හිඟ මුදල් සීමාව ඉක්මවීම හේතුවෙන් සාමාජිකත්වය තාවකාලිකව අත්හිටුවීම සහ අහෝසි වීම පිළිබඳ දැනුම්දීම
      </Typography>

      {/* Salutation */}
      <Typography sx={{ mb: 1.5 }}>මහත්මයාණනි / මහත්මියනි,</Typography>

      {/* Opening paragraph */}
      <Typography sx={{ mb: 2, textAlign: "justify" }}>
        විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතියේ ව්‍යවස්ථාවට අනුව සාමාජිකයෙකුගේ මුළු හිඟ මුදල
        මාසික සාමාජික ගාස්තුව මෙන්{" "}
        <strong>{arrearsMultiplier > 0 ? `${arrearsMultiplier} ගුණය` : "නියමිත සීමාව"}</strong>
        {arrearsLimit > 0 ? ` (${formatLkrPlain(arrearsLimit)})` : ""} ඉක්මවා නොයා යුතුය.
        එහෙත් <strong>{formatDisplayDate(letterDate)}</strong> දිනට ඔබගේ සාමාජික ගිණුමේ හිඟ මුදල්
        පහත පරිදි නියමිත සීමාව ඉක්මවා ගොස් ඇති බව කාරුණිකව දන්වා සිටිමු:
      </Typography>

      {/* Breakdown Table */}
      <Box
        component="table"
        sx={{
          width: "100%",
          borderCollapse: "collapse",
          mb: 2.5,
          fontSize: "11pt",
          "& th, & td": {
            border: "1px solid #000",
            padding: "8px 12px",
          },
        }}
      >
        <thead>
          <tr style={{ backgroundColor: "#f2f2f2" }}>
            <th style={{ textAlign: "left" }}>විස්තරය</th>
            <th style={{ textAlign: "right", width: "35%" }}>මුදල</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>සාමාජික මුදල් හිඟය</td>
            <td style={{ textAlign: "right" }}>
              {memDue > 0 ? formatLkrPlain(memDue) : memDue < 0 ? `(${formatLkrPlain(memDue)} ඉතිරි)` : "රු. 0.00"}
            </td>
          </tr>
          <tr>
            <td>දඩ සහ පැරණි හිඟ</td>
            <td style={{ textAlign: "right" }}>
              {fineDue > 0 ? formatLkrPlain(fineDue) : fineDue < 0 ? `(${formatLkrPlain(fineDue)} ඉතිරි)` : "රු. 0.00"}
            </td>
          </tr>
          <tr style={{ backgroundColor: "#f9f9f9", fontWeight: "bold" }}>
            <td>මුළු හිඟ මුදල</td>
            <td style={{ textAlign: "right" }}>{formatLkrPlain(totalDue)}</td>
          </tr>
        </tbody>
      </Box>

      {/* Suspension / Termination Warning */}
      <Typography sx={{ mb: 2, textAlign: "justify" }}>
        ඒ අනුව, සමිති ව්‍යවස්ථාව ප්‍රකාරව ඔබගේ සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇති අතර, මෙම
        දැනුම්දීමේ දිනයේ සිට මාස 03ක් ඇතුළත — එනම්{" "}
        <strong>{formatDisplayDate(deadlineDate)}</strong> දින හෝ ඊට පෙර — ඉහත සඳහන් සම්පූර්ණ හිඟ
        මුදල ගෙවා ඔබගේ සාමාජිකත්වය යළි සක්‍රීය කර නොගතහොත්, ඔබගේ සාමාජිකත්වය{" "}
        <strong>ස්ථිරවම අහෝසි (Terminated)</strong> වන අතර ඉන්පසු සමිතිය විසින් කිසිදු
        ප්‍රතිලාභ ගෙවීමක් සිදු කරනු නොලබන බව දන්වා සිටිමු.
      </Typography>

      <Typography sx={{ mb: 2, textAlign: "justify" }}>
        මෙම මුදල දැනටමත් ගෙවා ඇත්නම්, කරුණාකර අදාළ ලදුපත සමඟ ප්‍රධාන ලේකම් හෝ භාණ්ඩාගාරික
        හමුවී ගිණුම යාවත්කාලීන කරගන්න.
      </Typography>

      {customNote?.trim() && (
        <Typography sx={{ mb: 2, textAlign: "justify" }}>
          <strong>විශේෂ සටහන:</strong> {customNote.trim()}
        </Typography>
      )}

      {/* Closing & Signature */}
      <Box sx={{ mt: 5 }}>
        <Typography sx={{ mb: 6 }}>මෙයට විශ්වාසී,</Typography>
        <Box sx={{ width: 260, borderTop: "1px dotted #000", pt: 0.75 }}>
          <Typography sx={{ fontWeight: 700, fontSize: "11pt" }}>
            {secretaryName?.trim() || "................................................"}
          </Typography>
          <Typography sx={{ fontSize: "10.5pt" }}>ප්‍රධාන ලේකම්</Typography>
          <Typography sx={{ fontSize: "10pt" }}>
            විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}

export default function DueList({ location }) {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loggedInName, setLoggedInName] = useState("")

  const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })
  const [loading, setLoading] = useState(false)
  const [members, setMembers] = useState([])
  const [dueMeta, setDueMeta] = useState({
    arrearsMultiplier: 0,
    currentMonthlyRate: 0,
    arrearsLimit: 0,
    secretaryName: "",
  })
  const [systemSecretaryName, setSystemSecretaryName] = useState("")

  const [isArrearsLettersMode, setIsArrearsLettersMode] = useState(false)
  const [standingFilter, setStandingFilter] = useState("all")

  // Arrears Notice Letter state (Secretary only)
  const [letterDate, setLetterDate] = useState(dayjs())
  const [deadlineDate, setDeadlineDate] = useState(dayjs().add(3, "month"))
  const [customNote, setCustomNote] = useState("")
  const [previewMember, setPreviewMember] = useState(null)
  const [printMembers, setPrintMembers] = useState([])

  const isSecretary = Array.isArray(roles) && roles.includes("secretary")
  const showArrearsLettersMode = isSecretary && isArrearsLettersMode
  const resolvedSecretaryName = useMemo(
    () =>
      systemSecretaryName ||
      dueMeta.secretaryName ||
      (isSecretary ? loggedInName : ""),
    [systemSecretaryName, dueMeta.secretaryName, isSecretary, loggedInName]
  )

  useEffect(() => {
    const search =
      location?.search ||
      (typeof window !== "undefined" ? window.location.search : "")
    const params = new URLSearchParams(search)
    if (params.get("mode") === "arrears-letters") {
      setIsArrearsLettersMode(true)
      setStandingFilter("arrears-limit")
    } else {
      setIsArrearsLettersMode(false)
    }
  }, [location?.search])

  const handleAuthStateChange = ({
    isAuthenticated: auth,
    roles: userRoles,
    memberName,
  }) => {
    setIsAuthenticated(auth)
    setRoles(userRoles || [])
    if (memberName) {
      setLoggedInName(memberName)
    }
    const allowedRoles = [
      "vice-secretary",
      "treasurer",
      "chairman",
      "super-admin",
      "secretary",
      "auditor",
      "vice-chairman",
    ]
    if (!auth || !(userRoles || []).some((role) => allowedRoles.includes(role))) {
      navigate("/login/user-login")
    }
  }

  const handleCloseAlert = () => {
    setAlert((prev) => ({ ...prev, open: false }))
  }

  const showAlert = (message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }

  useEffect(() => {
    if (isAuthenticated) {
      fetchMembersDue()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated])

  const fetchMembersDue = async () => {
    setLoading(true)
    try {
      const currentYear = new Date().getFullYear()
      const [response, officersRes] = await Promise.all([
        api.get(`${baseUrl}/member/getAllMembersDue`),
        api
          .get(`${baseUrl}/admin-management/officers-view?year=${currentYear}`)
          .catch(() => ({ data: null })),
      ])

      const officersSecName =
        officersRes?.data?.mainOfficers?.find((o) => o.role === "secretary")
          ?.name || ""
      if (officersSecName) {
        setSystemSecretaryName(officersSecName)
      }

      if (response.data.success) {
        setMembers(response.data.members || [])
        if (response.data.meta) {
          setDueMeta(response.data.meta)
        }
        showAlert(
          `සාමාජිකයන් ${response.data.count} දෙනෙකුගේ විස්තර ලබා ගන්නා ලදී`,
          "success"
        )
      }
    } catch (error) {
      console.error("Error fetching members due:", error)
      const errorMessage =
        error.response?.data?.message ||
        "සාමාජික හිඟ විස්තර ලබා ගැනීමේදී දෝෂයක් සිදුවිය"
      showAlert(errorMessage, "error")
      setMembers([])
    } finally {
      setLoading(false)
    }
  }

  const handleLetterDateChange = (nextDate) => {
    setLetterDate(nextDate)
    if (nextDate && dayjs(nextDate).isValid()) {
      setDeadlineDate(dayjs(nextDate).add(3, "month"))
    }
  }

  const triggerPrintLetters = (targetList) => {
    if (!Array.isArray(targetList) || targetList.length === 0) return
    setPrintMembers(targetList)
    setTimeout(() => {
      window.print()
    }, 120)
  }

  const columnsArray = useMemo(() => {
    const base = [
      { id: "member_id", label: "සා.අංකය", minWidth: 55 },
      { id: "name", label: "නම", minWidth: 160 },
      { id: "status", label: "තත්ත්වය", minWidth: 68 },
      { id: "membershipDue", label: "සාමාජික හිඟ", minWidth: 105, align: "right" },
      { id: "fineDue", label: "දඩ/පැරණි හිඟ", minWidth: 105, align: "right" },
      { id: "amount", label: "මුළු හිඟ මුදල", minWidth: 110, align: "right" },
      { id: "loanInstallment", label: "ණය වාරිකය", minWidth: 105, align: "right" },
    ]
    if (isSecretary) {
      base.push({ id: "letterAction", label: "ලිපිය", minWidth: 95, align: "center" })
    }
    return base
  }, [isSecretary])

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("si-LK", {
      style: "currency",
      currency: "LKR",
      minimumFractionDigits: 2,
    }).format(Math.abs(amount) || 0)

  const renderDueCell = (value) => {
    const num = Number(value || 0)
    if (num === 0) {
      return <Box sx={{ color: "#999" }}>-</Box>
    }
    return (
      <Box sx={{ color: num > 0 ? "#d32f2f" : "#2e7d32", fontWeight: "bold" }}>
        {formatCurrency(num)}
      </Box>
    )
  }

  const suspendedCount = members.filter(
    (m) => m.membershipStanding?.standing === "suspended"
  ).length
  const terminatedCount = members.filter(
    (m) => m.membershipStanding?.standing === "terminated"
  ).length
  const arrearsExceededMembers = useMemo(
    () => members.filter((m) => hasArrearsLimitReason(m)),
    [members]
  )
  const arrearsExceededCount = arrearsExceededMembers.length

  const filteredMembers = members.filter((m) => {
    if (standingFilter === "suspended")
      return m.membershipStanding?.standing === "suspended"
    if (standingFilter === "terminated")
      return m.membershipStanding?.standing === "terminated"
    if (standingFilter === "arrears-limit") return hasArrearsLimitReason(m)
    return true
  })

  const tableData = filteredMembers.map((member) => {
    const isDue = member.dueWithoutLoan > 0
    const isExtra = member.dueWithoutLoan < 0

    let statusColor = "#666"
    let statusEmoji = "⚪"
    let statusText = "හිඟ"

    if (isDue) {
      statusColor = "#d32f2f"
      statusEmoji = "🔴"
      statusText = "හිඟ"
    } else if (isExtra) {
      statusColor = "#2e7d32"
      statusEmoji = "🟢"
      statusText = "ඉතිරි"
    }

    const standingObj = member.membershipStanding
    const hasAlertStanding = standingObj && standingObj.standing !== "active"
    const fullReasonsTooltip = hasAlertStanding
      ? (standingObj.reasons || []).map((r) => `• ${r.text}`).join("\n")
      : ""
    const primaryReason = hasAlertStanding ? standingObj.reasons?.[0]?.text : ""

    const row = {
      member_id: member.member_id,
      name: (
        <Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
            <span>{member.name}</span>
            {hasAlertStanding && (
              <Tooltip
                title={<span style={{ whiteSpace: "pre-line" }}>{fullReasonsTooltip}</span>}
                arrow
              >
                <Chip
                  size="small"
                  color={standingObj.isTerminated ? "error" : "warning"}
                  label={standingObj.isTerminated ? "අහෝසි" : "අත්හිටුවා ඇත"}
                  sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
                />
              </Tooltip>
            )}
          </Box>
          {primaryReason && (
            <Typography
              variant="caption"
              display="block"
              sx={{
                color: standingObj.isTerminated ? "#c62828" : "#e65100",
                fontSize: "0.72rem",
                lineHeight: 1.25,
                mt: 0.25,
              }}
            >
              {primaryReason}
              {(standingObj.reasons || []).length > 1
                ? ` (+${standingObj.reasons.length - 1})`
                : ""}
            </Typography>
          )}
        </Box>
      ),
      status: (
        <Box
          sx={{
            color: statusColor,
            fontWeight: "bold",
            display: "flex",
            alignItems: "center",
            gap: 0.5,
          }}
        >
          <span>{statusEmoji}</span>
          <span>{statusText}</span>
        </Box>
      ),
      membershipDue: renderDueCell(member.membershipDue),
      fineDue: renderDueCell(member.fineDue),
      loanInstallment:
        member.loanInstallment > 0 ? (
          <Box sx={{ color: "#1976d2", fontWeight: "bold" }}>
            {formatCurrency(member.loanInstallment)}
          </Box>
        ) : (
          <Box sx={{ color: "#999" }}>-</Box>
        ),
      amount: (
        <Box sx={{ color: statusColor, fontWeight: "bold" }}>
          {formatCurrency(member.dueWithoutLoan)}
        </Box>
      ),
      onClick: () => navigate(`/member/fullDetails?memberId=${member.member_id}`),
    }

    if (isSecretary) {
      row.letterAction = hasArrearsLimitReason(member) ? (
        <Button
          size="small"
          variant="outlined"
          color="error"
          startIcon={<PrintIcon sx={{ fontSize: 15 }} />}
          onClick={(e) => {
            e.stopPropagation()
            setPreviewMember(member)
          }}
          sx={{ textTransform: "none", fontWeight: 700, py: 0.25, px: 1 }}
        >
          ලිපිය
        </Button>
      ) : (
        <Box sx={{ color: "#bbb" }}>-</Box>
      )
    }

    return row
  })

  // Summary statistics across all members
  const membershipDueTotal = members
    .filter((m) => (m.membershipDue || 0) > 0)
    .reduce((sum, m) => sum + m.membershipDue, 0)
  const fineDueTotal = members
    .filter((m) => (m.fineDue || 0) > 0)
    .reduce((sum, m) => sum + m.fineDue, 0)
  const totalDue = members
    .filter((m) => m.dueWithoutLoan > 0)
    .reduce((sum, m) => sum + m.dueWithoutLoan, 0)
  const totalExtra = members
    .filter((m) => m.dueWithoutLoan < 0)
    .reduce((sum, m) => sum + Math.abs(m.dueWithoutLoan), 0)
  const totalLoanInstallment = members.reduce(
    (sum, m) => sum + (m.loanInstallment || 0),
    0
  )
  const grandTotalDue = totalDue + totalLoanInstallment
  const membersWithLoans = members.filter((m) => (m.loanInstallment || 0) > 0).length
  const dueCount = members.filter((m) => m.dueWithoutLoan > 0).length
  const extraCount = members.filter((m) => m.dueWithoutLoan < 0).length
  const zeroCount = members.filter((m) => m.dueWithoutLoan === 0).length

  // Footer sums for currently filtered table rows
  const sumPositive = (arr, fn) =>
    arr.reduce((s, m) => {
      const v = fn(m)
      return v > 0 ? s + v : s
    }, 0)
  const sumNegativeAbs = (arr, fn) =>
    arr.reduce((s, m) => {
      const v = fn(m)
      return v < 0 ? s + Math.abs(v) : s
    }, 0)
  const filteredMembershipDueTotal = sumPositive(
    filteredMembers,
    (m) => m.membershipDue || 0
  )
  const filteredMembershipExtraTotal = sumNegativeAbs(
    filteredMembers,
    (m) => m.membershipDue || 0
  )
  const filteredTotalMembershipDue = filteredMembers.reduce(
    (s, m) => s + (m.membershipDue || 0),
    0
  )
  const filteredFineDueTotal = sumPositive(filteredMembers, (m) => m.fineDue || 0)
  const filteredFineExtraTotal = sumNegativeAbs(
    filteredMembers,
    (m) => m.fineDue || 0
  )
  const filteredTotalFineDue = filteredMembers.reduce(
    (s, m) => s + (m.fineDue || 0),
    0
  )
  const filteredTotalDue = sumPositive(
    filteredMembers,
    (m) => m.dueWithoutLoan || 0
  )
  const filteredTotalExtra = sumNegativeAbs(
    filteredMembers,
    (m) => m.dueWithoutLoan || 0
  )
  const filteredNetDueWithoutLoan = filteredTotalDue - filteredTotalExtra
  const filteredTotalLoanInstallment = filteredMembers.reduce(
    (s, m) => s + (m.loanInstallment || 0),
    0
  )

  const renderNetFooterCell = (netValue) => {
    if (netValue === 0) return formatCurrency(0)
    return (
      <Box sx={{ lineHeight: 1.2 }}>
        <Box>{formatCurrency(netValue)}</Box>
        <Box sx={{ fontSize: "0.72rem", opacity: 0.9 }}>
          {netValue > 0 ? "(හිඟ)" : "(ඉතිරි)"}
        </Box>
      </Box>
    )
  }

  const baseFooterCellSx = {
    padding: "8px 6px",
    fontWeight: 700,
    fontSize: "0.875rem",
    color: "#ffffff",
    whiteSpace: "nowrap",
  }

  const footerExtra = isSecretary ? { letterAction: "" } : {}

  const footerRows = [
    {
      member_id: "",
      name: "මුළු හිඟ (Due)",
      status: "",
      membershipDue:
        filteredMembershipDueTotal > 0 ? formatCurrency(filteredMembershipDueTotal) : "-",
      fineDue: filteredFineDueTotal > 0 ? formatCurrency(filteredFineDueTotal) : "-",
      amount: filteredTotalDue > 0 ? formatCurrency(filteredTotalDue) : "-",
      loanInstallment:
        filteredTotalLoanInstallment > 0
          ? formatCurrency(filteredTotalLoanInstallment)
          : "-",
      ...footerExtra,
      rowSx: {
        backgroundColor: "#c62828",
        borderTop: "3px solid #263238",
        borderBottom: "1px solid rgba(255, 255, 255, 0.25)",
        "& .MuiTableCell-root": baseFooterCellSx,
        "&:hover": { backgroundColor: "#b71c1c !important" },
        "&:hover .MuiTableCell-root": { color: "#ffffff !important" },
      },
    },
    {
      member_id: "",
      name: "මුළු ඉතිරි (Remaining)",
      status: "",
      membershipDue:
        filteredMembershipExtraTotal > 0
          ? formatCurrency(filteredMembershipExtraTotal)
          : "-",
      fineDue:
        filteredFineExtraTotal > 0 ? formatCurrency(filteredFineExtraTotal) : "-",
      amount: filteredTotalExtra > 0 ? formatCurrency(filteredTotalExtra) : "-",
      loanInstallment: "-",
      ...footerExtra,
      rowSx: {
        backgroundColor: "#2e7d32",
        borderBottom: "1px solid rgba(255, 255, 255, 0.25)",
        "& .MuiTableCell-root": baseFooterCellSx,
        "&:hover": { backgroundColor: "#1b5e20 !important" },
        "&:hover .MuiTableCell-root": { color: "#ffffff !important" },
      },
    },
    {
      isNetTotal: true,
      member_id: "",
      name: "ශුද්ධ එකතුව",
      status: "",
      membershipDue: renderNetFooterCell(filteredTotalMembershipDue),
      fineDue: renderNetFooterCell(filteredTotalFineDue),
      amount: renderNetFooterCell(filteredNetDueWithoutLoan),
      loanInstallment:
        filteredTotalLoanInstallment > 0
          ? formatCurrency(filteredTotalLoanInstallment)
          : "-",
      ...footerExtra,
      rowSx: {
        backgroundColor: "#00695c",
        borderTop: "2px solid rgba(255, 255, 255, 0.4)",
        "& .MuiTableCell-root": baseFooterCellSx,
        "&:hover": { backgroundColor: "#004d40 !important" },
        "&:hover .MuiTableCell-root": { color: "#ffffff !important" },
      },
    },
  ]

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section className="no-print">
        <Snackbar
          open={alert.open}
          autoHideDuration={6000}
          onClose={handleCloseAlert}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          sx={{ marginTop: "25vh" }}
        >
          <Alert onClose={handleCloseAlert} severity={alert.severity}>
            {alert.message}
          </Alert>
        </Snackbar>

        <Box sx={{ maxWidth: "1400px", margin: "20px auto", padding: "20px" }}>
          <Typography
            variant="h5"
            sx={{
              marginBottom: "20px",
              textAlign: "center",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 1,
            }}
          >
            {showArrearsLettersMode ? <MailOutlineIcon color="error" /> : <MoneyIcon />}
            {showArrearsLettersMode
              ? "හිඟ මුදල් දැනුම්දීම් ලිපි (සීමාව ඉක්මවූ සාමාජිකයින්)"
              : "සියලු සාමාජික හිඟ/ඉතිරි ලැයිස්තුව"}
          </Typography>

          {/* Summary Section */}
          <Paper elevation={2} sx={{ padding: "20px", marginBottom: "20px", bgcolor: "#f5f7fa" }}>
            <Typography variant="h6" sx={{ marginBottom: "15px" }}>
              සාරාංශය
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  මුළු සාමාජිකයන්
                </Typography>
                <Typography variant="h6">{members.length} කි</Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  හිඟ ඇති සාමාජිකයන්
                </Typography>
                <Typography variant="h6" sx={{ color: "#d32f2f" }}>
                  🔴 {dueCount} කි
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  ඉතිරි ඇති සාමාජිකයන්
                </Typography>
                <Typography variant="h6" sx={{ color: "#2e7d32" }}>
                  🟢 {extraCount} කි
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  හිඟ නැති සාමාජිකයන්
                </Typography>
                <Typography variant="h6">⚪ {zeroCount} කි</Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  තාවකාලිකව අත්හිටුවන ලද
                </Typography>
                <Typography variant="h6" sx={{ color: "#e65100" }}>
                  ⚠️ {suspendedCount} කි
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  අහෝසි වී ඇති
                </Typography>
                <Typography variant="h6" sx={{ color: "#c62828" }}>
                  ⛔ {terminatedCount} කි
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  හිඟ සීමාව ඉක්මවූ
                </Typography>
                <Typography variant="h6" sx={{ color: "#b71c1c", fontWeight: 700 }}>
                  ✉️ {arrearsExceededCount} කි
                </Typography>
              </Box>
            </Box>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 3,
                mt: 2,
                pt: 2,
                borderTop: "1px solid #ddd",
              }}
            >
              <Box>
                <Typography variant="body2" color="text.secondary">
                  මුළු සාමාජික හිඟ
                </Typography>
                <Typography variant="h6" sx={{ color: "#d32f2f" }}>
                  {formatCurrency(membershipDueTotal)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  මුළු දඩ/පැරණි හිඟ
                </Typography>
                <Typography variant="h6" sx={{ color: "#d32f2f" }}>
                  {formatCurrency(fineDueTotal)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  මුළු හිඟ මුදල
                </Typography>
                <Typography variant="h6" sx={{ color: "#d32f2f" }}>
                  {formatCurrency(totalDue)}
                </Typography>
              </Box>
              {totalLoanInstallment > 0 && (
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    මුළු ණය වාරික ({membersWithLoans} දෙනා)
                  </Typography>
                  <Typography variant="h6" sx={{ color: "#1976d2" }}>
                    {formatCurrency(totalLoanInstallment)}
                  </Typography>
                </Box>
              )}
              <Box>
                <Typography variant="body2" color="text.secondary">
                  මුළු අයවිය යුතු එකතුව
                </Typography>
                <Typography variant="h6" sx={{ color: "#b71c1c", fontWeight: "bold" }}>
                  {formatCurrency(grandTotalDue)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  මුළු ඉතිරි මුදල
                </Typography>
                <Typography variant="h6" sx={{ color: "#2e7d32" }}>
                  {formatCurrency(totalExtra)}
                </Typography>
              </Box>
            </Box>
          </Paper>

          {/* Secretary Arrears Letter Toolbar */}
          {isSecretary &&
            (standingFilter === "arrears-limit" || showArrearsLettersMode) && (
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  mb: 2.5,
                  borderRadius: 2.5,
                  border: "1px solid #fecaca",
                  bgcolor: "#fff5f5",
                }}
              >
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
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      flexWrap: "wrap",
                    }}
                  >
                    <MailOutlineIcon color="error" />
                    <Typography variant="subtitle1" fontWeight={700} color="#991b1b">
                      ලිපි සැකසුම් සහ මුද්‍රණය (හිඟ සීමාව ඉක්මවූ සාමාජිකයින්)
                    </Typography>
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`ප්‍රධාන ලේකම්: ${resolvedSecretaryName || "පත් කර නැත"}`}
                      sx={{ bgcolor: "#fff", fontWeight: 600 }}
                    />
                  </Box>
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<PrintIcon />}
                    disabled={arrearsExceededMembers.length === 0 || loading}
                    onClick={() => triggerPrintLetters(arrearsExceededMembers)}
                    sx={{ textTransform: "none", fontWeight: 700 }}
                  >
                    සියලු ලිපි මුද්‍රණය කරන්න ({arrearsExceededMembers.length})
                  </Button>
                </Box>
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <Grid2 container spacing={2} alignItems="center">
                    <Grid2 size={{ xs: 12, sm: 4, md: 3 }}>
                      <DatePicker
                        label="ලිපි දිනය"
                        format={LOAN_DATE_FORMAT}
                        value={letterDate}
                        onChange={handleLetterDateChange}
                        slotProps={{
                          textField: {
                            fullWidth: true,
                            size: "small",
                            sx: { bgcolor: "#fff" },
                          },
                        }}
                      />
                    </Grid2>
                    <Grid2 size={{ xs: 12, sm: 4, md: 3 }}>
                      <DatePicker
                        label="ගෙවිය යුතු අවසාන දිනය"
                        format={LOAN_DATE_FORMAT}
                        value={deadlineDate}
                        onChange={(newVal) => setDeadlineDate(newVal)}
                        slotProps={{
                          textField: {
                            fullWidth: true,
                            size: "small",
                            sx: { bgcolor: "#fff" },
                          },
                        }}
                      />
                    </Grid2>
                    <Grid2 size={{ xs: 12, sm: 4, md: 6 }}>
                      <TextField
                        fullWidth
                        size="small"
                        label="විශේෂ සටහන (විකල්ප)"
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                        sx={{ bgcolor: "#fff" }}
                      />
                    </Grid2>
                  </Grid2>
                </LocalizationProvider>
              </Paper>
            )}

          {/* Filter & Refresh Bar */}
          <Box
            sx={{
              marginBottom: "20px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              <Chip
                label={`සියල්ල (${members.length})`}
                color={standingFilter === "all" ? "primary" : "default"}
                variant={standingFilter === "all" ? "filled" : "outlined"}
                onClick={() => setStandingFilter("all")}
              />
              <Chip
                label={`හිඟ සීමාව ඉක්මවූ (${arrearsExceededCount})`}
                color={standingFilter === "arrears-limit" ? "error" : "default"}
                variant={standingFilter === "arrears-limit" ? "filled" : "outlined"}
                onClick={() => setStandingFilter("arrears-limit")}
              />
              <Chip
                label={`තාවකාලිකව අත්හිටුවන ලද (${suspendedCount})`}
                color={standingFilter === "suspended" ? "warning" : "default"}
                variant={standingFilter === "suspended" ? "filled" : "outlined"}
                onClick={() => setStandingFilter("suspended")}
              />
              <Chip
                label={`අහෝසි වී ඇති (${terminatedCount})`}
                color={standingFilter === "terminated" ? "error" : "default"}
                variant={standingFilter === "terminated" ? "filled" : "outlined"}
                onClick={() => setStandingFilter("terminated")}
              />
            </Box>
            <Button
              variant="contained"
              color="primary"
              onClick={fetchMembersDue}
              disabled={loading}
              sx={{ textTransform: "none" }}
            >
              {loading ? "යාවත්කාලීන කරමින්..." : "යාවත්කාලීන කරන්න"}
            </Button>
          </Box>

          {/* Results Section */}
          <Paper elevation={3} sx={{ padding: "20px" }}>
            <Typography variant="h6" sx={{ marginBottom: "15px" }}>
              සාමාජික ලැයිස්තුව
            </Typography>

            {loading ? (
              <Box sx={{ display: "flex", justifyContent: "center", padding: "40px" }}>
                <CircularProgress />
              </Box>
            ) : filteredMembers.length > 0 ? (
              <StickyHeadTable
                columnsArray={columnsArray}
                dataArray={tableData}
                headingAlignment="left"
                dataAlignment="left"
                totalRow={false}
                footerRows={footerRows}
                hidePagination={false}
              />
            ) : (
              <Box sx={{ textAlign: "center", padding: "40px", color: "text.secondary" }}>
                <Typography variant="body1">
                  {members.length > 0
                    ? "තෝරාගත් පෙරහනට ගැලපෙන සාමාජිකයින් නොමැත"
                    : "සාමාජික විස්තර ලබා ගත නොහැකි විය"}
                </Typography>
              </Box>
            )}
          </Paper>
        </Box>
      </section>

      {/* Single Letter Preview Dialog */}
      <Dialog
        open={isSecretary && Boolean(previewMember)}
        onClose={() => setPreviewMember(null)}
        maxWidth="md"
        fullWidth
        className="no-print"
      >
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontWeight: 700,
          }}
        >
          <span>
            දැනුම්දීම් ලිපිය — #{previewMember?.member_id} {previewMember?.name}
          </span>
          <IconButton size="small" onClick={() => setPreviewMember(null)} aria-label="Close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Grid2 container spacing={2} sx={{ mb: 2.5 }}>
              <Grid2 size={{ xs: 12, sm: 6 }}>
                <DatePicker
                  label="ලිපි දිනය"
                  format={LOAN_DATE_FORMAT}
                  value={letterDate}
                  onChange={handleLetterDateChange}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      size: "small",
                    },
                  }}
                />
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 6 }}>
                <DatePicker
                  label="ගෙවිය යුතු අවසාන දිනය"
                  format={LOAN_DATE_FORMAT}
                  value={deadlineDate}
                  onChange={(newVal) => setDeadlineDate(newVal)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      size: "small",
                    },
                  }}
                />
              </Grid2>
              <Grid2 size={12}>
                <TextField
                  fullWidth
                  size="small"
                  label="විශේෂ සටහන (විකල්ප)"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                />
              </Grid2>
            </Grid2>
          </LocalizationProvider>

          <Paper
            variant="outlined"
            sx={{ p: { xs: 2.5, sm: 4 }, bgcolor: "#fff", borderColor: "#cbd5e1" }}
          >
            <ArrearsNoticeLetter
              member={previewMember}
              letterDate={letterDate}
              deadlineDate={deadlineDate}
              secretaryName={resolvedSecretaryName}
              customNote={customNote}
              dueMeta={dueMeta}
            />
          </Paper>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setPreviewMember(null)}>වසන්න</Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<PrintIcon />}
            onClick={() => triggerPrintLetters([previewMember])}
          >
            මුද්‍රණය කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Print-only A4 Letters Container */}
      <Box className="print-letters-root">
        {isSecretary &&
          printMembers.map((m, idx) => (
          <Box
            key={m.member_id}
            className="letter-page"
            sx={{
              width: "210mm",
              minHeight: "297mm",
              padding: "18mm 18mm 18mm 22mm",
              boxSizing: "border-box",
              bgcolor: "#fff",
              color: "#000",
              pageBreakAfter: idx < printMembers.length - 1 ? "always" : "auto",
              breakAfter: idx < printMembers.length - 1 ? "page" : "auto",
            }}
          >
            <ArrearsNoticeLetter
              member={m}
              letterDate={letterDate}
              deadlineDate={deadlineDate}
              secretaryName={resolvedSecretaryName}
              customNote={customNote}
              dueMeta={dueMeta}
            />
          </Box>
        ))}
      </Box>

      <style>{`
        @media screen {
          .print-letters-root {
            display: none !important;
          }
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 0;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
          body * {
            visibility: hidden;
          }
          header, nav, footer, .no-print, .MuiDialog-root, .MuiModal-root {
            display: none !important;
          }
          .print-letters-root, .print-letters-root * {
            visibility: visible;
          }
          .print-letters-root {
            display: block !important;
            position: absolute;
            left: 0;
            top: 0;
            width: 210mm;
            margin: 0;
            padding: 0;
          }
          .letter-page {
            width: 210mm;
            min-height: 297mm;
            box-sizing: border-box;
          }
        }
      `}</style>
    </Layout>
  )
}
