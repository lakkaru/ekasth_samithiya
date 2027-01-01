import React, { useState, useEffect, useCallback, useMemo } from "react"
import { navigate } from "gatsby"
import loadable from "@loadable/component"
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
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
  FormControlLabel,
  Grid2,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  AccountBalance as LoanIcon,
  AccountBalanceWallet as WalletIcon,
  AttachMoney as MoneyIcon,
  Block as RuleIcon,
  Clear as ClearIcon,
  Close as CloseIcon,
  Dashboard as DashboardIcon,
  Edit as EditIcon,
  ExpandMore as ExpandMoreIcon,
  Gavel as FineIcon,
  History as HistoryIcon,
  PersonAdd as JoiningFeeIcon,
  PersonOff as ExemptionIcon,
  Refresh as RefreshIcon,
  Save as SaveIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  WhatsApp as WhatsAppIcon,
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"

import Layout from "../../components/layout"
import api from "../../utils/api"
import { formatLoanDate, LOAN_DATE_FORMAT } from "../../utils/dateFormat"
import {
  EXEMPTION_STATUS_OPTIONS,
  OFFICER_EXEMPTION_OPTIONS,
  EXEMPTION_STATUS_LABELS,
  clearExemptionSettingsCache,
} from "../../utils/exemptionSettings"
import {
  DEFAULT_JOINING_FEE_SETTINGS,
  JOINING_FEE_FIELD_LABELS,
  JOINING_FEE_SETTING_ORDER,
  clearJoiningFeeSettingsCache,
  formatJoiningFeeSettingSummary,
} from "../../utils/joiningFeeSettings"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const EXPECTED_SETTING_NAMES = [
  "MEETING_ABSENT_FINE_VALUE",
  "PAID_FREE_ANNUAL_FEE",
  "MEMBERSHIP_EXEMPT_STATUSES",
  "MEETING_EXEMPT_STATUSES",
  "COMMON_WORK_EXEMPT_STATUSES",
  "FUNERAL_ASSIGNMENT_EXEMPT_STATUSES",
  "FUNERAL_ATTENDANCE_EXEMPT_STATUSES",
  "COLLECTION_EXEMPT_STATUSES",
  "EXTRA_DONATION_EXEMPT_STATUSES",
  "NEW_MEMBERSHIP_CATEGORY_1",
  "NEW_MEMBERSHIP_CATEGORY_2",
  "NEW_MEMBERSHIP_CATEGORY_3",
  "SUSPEND_CONSECUTIVE_MEETING_ABSENTS",
  "TERMINATE_ADDITIONAL_MEETING_ABSENTS",
  "SUSPEND_ARREARS_MONTHLY_MULTIPLIER",
  "JOINING_FEE_GRACE_MEETINGS",
  "LOAN_MONTHLY_INTEREST_RATE",
  "LOAN_PENALTY_INTEREST_RATE",
  "LOAN_SUSPEND_BORROWER_MONTHS",
  "LOAN_SUSPEND_GUARANTOR_MONTHS",
  "LOAN_MAX_DURATION_MONTHS",
  "LOAN_OVERDUE_BAN_MONTHS",
  "LOAN_MAX_GUARANTEES_PER_MEMBER",
  "REGULAR_FUNERAL_BENEFIT_PAYMENT",
  "FUNERAL_BENEFIT_COCONUTS",
  "FUNERAL_BENEFIT_RICE_KG",
  "FUNERAL_STORE_KEEPER_CHARGE",
  "FUNERAL_SPEAKER_OPERATOR_CHARGE",
  "FUNERAL_SPEAKER_HIRE_CHARGE",
]

const LOAN_RATE_SETTING_NAMES = [
  "LOAN_MONTHLY_INTEREST_RATE",
  "LOAN_PENALTY_INTEREST_RATE",
]

const NUMERIC_GENERAL_SETTING_NAMES = [
  "FUNERAL_BENEFIT_COCONUTS",
  "FUNERAL_BENEFIT_RICE_KG",
]

const CATEGORY_ORDER = [
  "financial",
  "loan",
  "exemption",
  "fine",
  "joining_fee",
  "membership_rules",
  "general",
]

const EXEMPTION_DISPLAY_ORDER = [
  "MEMBERSHIP_EXEMPT_STATUSES",
  "EXTRA_DONATION_EXEMPT_STATUSES",
  "COLLECTION_EXEMPT_STATUSES",
  "MEETING_EXEMPT_STATUSES",
  "COMMON_WORK_EXEMPT_STATUSES",
  "FUNERAL_ASSIGNMENT_EXEMPT_STATUSES",
  "FUNERAL_ATTENDANCE_EXEMPT_STATUSES",
]

const LOAN_SETTING_DISPLAY_ORDER = [
  "LOAN_MONTHLY_INTEREST_RATE",
  "LOAN_PENALTY_INTEREST_RATE",
  "LOAN_MAX_DURATION_MONTHS",
  "LOAN_OVERDUE_BAN_MONTHS",
  "LOAN_SUSPEND_BORROWER_MONTHS",
  "LOAN_SUSPEND_GUARANTOR_MONTHS",
  "LOAN_MAX_GUARANTEES_PER_MEMBER",
]

const MEMBERSHIP_RULE_DISPLAY_ORDER = [
  "SUSPEND_CONSECUTIVE_MEETING_ABSENTS",
  "TERMINATE_ADDITIONAL_MEETING_ABSENTS",
  "SUSPEND_ARREARS_MONTHLY_MULTIPLIER",
  "JOINING_FEE_GRACE_MEETINGS",
]

const getCategoryMeta = (type) => {
  switch (type) {
    case "financial":
      return {
        label: "මූල්‍ය සැකසුම්",
        color: "primary",
        icon: <MoneyIcon color="primary" />,
      }
    case "loan":
      return {
        label: "ණය සැකසුම්",
        color: "success",
        icon: <LoanIcon color="success" />,
      }
    case "fine":
      return {
        label: "දඩ සැකසුම්",
        color: "warning",
        icon: <FineIcon color="warning" />,
      }
    case "exemption":
      return {
        label: "සාමාජික තත්ත්ව නිදහස් කිරීම්",
        color: "secondary",
        icon: <ExemptionIcon color="secondary" />,
      }
    case "joining_fee":
      return {
        label: "නව සාමාජිකත්ව ඇතුළත් වීමේ ගාස්තු",
        color: "info",
        icon: <JoiningFeeIcon color="info" />,
      }
    case "membership_rules":
      return {
        label: "සාමාජිකත්ව අත්හිටුවීම් සහ අහෝසි කිරීම් සැකසුම්",
        color: "error",
        icon: <RuleIcon color="error" />,
      }
    default:
      return {
        label: "සාමාන්‍ය සැකසුම්",
        color: "default",
        icon: <SettingsIcon color="action" />,
      }
  }
}

const formatDate = (dateString) => {
  if (!dateString) return "-"
  const d = new Date(dateString)
  if (Number.isNaN(d.getTime())) return String(dateString)
  return d.toLocaleString("si-LK", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export default function SystemSettings() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [settings, setSettings] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [expandedTypes, setExpandedTypes] = useState({})

  // Edit dialog state
  const [editDialog, setEditDialog] = useState(false)
  const [currentSetting, setCurrentSetting] = useState(null)
  const [editValue, setEditValue] = useState("")
  const [initialEditValue, setInitialEditValue] = useState("")
  const [editReason, setEditReason] = useState("")
  const [saving, setSaving] = useState(false)

  // History dialog state
  const [historyDialog, setHistoryDialog] = useState(false)
  const [historySetting, setHistorySetting] = useState(null)

  // Loan Fund Initial / Opening Balance state
  const [loanOpeningBalance, setLoanOpeningBalance] = useState(null)
  const [openingDialogOpen, setOpeningDialogOpen] = useState(false)
  const [savingOpening, setSavingOpening] = useState(false)
  const [openingForm, setOpeningForm] = useState({
    asOfDate: dayjs().startOf("month").subtract(1, "day"),
    cashOnHand: "0",
    bankDeposit: "0",
  })

  const handleAuthStateChange = ({ isAuthenticated: auth, roles: userRoles }) => {
    const safeRoles = userRoles || []
    setIsAuthenticated(auth)
    setRoles(safeRoles)

    if (auth === false) {
      navigate("/login/user-login")
      return
    }

    if (auth && !safeRoles.includes("super-admin")) {
      setError(
        "ඔබට මෙම පිටුව බලන්න අවසරයක් නොමැත. Super Admin ප්‍රවේශයක් අවශ්‍ය වේ."
      )
      setTimeout(() => navigate("/"), 3000)
    }
  }

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true)
      setError("")
      const [settingsRes, loanBalanceRes] = await Promise.all([
        api.get(`${baseUrl}/system-settings`),
        api.get(`${baseUrl}/loan-balance/all`).catch(() => ({ data: null })),
      ])
      setSettings(settingsRes.data.settings || [])
      if (loanBalanceRes?.data?.success) {
        setLoanOpeningBalance(loanBalanceRes.data.openingBalance || null)
      }
    } catch (err) {
      console.error("Error fetching settings:", err)
      if (err.response?.status === 401) {
        setError("සත්‍යාපනය අසාර්ථකයි. කරුණාකර නැවත ලොග් වන්න.")
        setTimeout(() => navigate("/login/user-login"), 2000)
      } else if (err.response?.status === 403) {
        setError(
          "ප්‍රවේශය ප්‍රතික්ෂේප විය. ඔබට මෙම සම්පත් වලට ප්‍රවේශ වීමට අවසරයක් නොමැත."
        )
      } else {
        setError(
          "සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය: " +
            (err.response?.data?.message || err.message)
        )
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated === true && roles.includes("super-admin")) {
      fetchSettings()
    }
  }, [isAuthenticated, roles, fetchSettings])

  const handleOpenLoanOpeningDialog = () => {
    setOpeningForm({
      asOfDate: loanOpeningBalance?.periodEndDate
        ? dayjs(loanOpeningBalance.periodEndDate)
        : dayjs().startOf("month").subtract(1, "day"),
      cashOnHand: String(loanOpeningBalance?.endingCashOnHand ?? 0),
      bankDeposit: String(loanOpeningBalance?.endingBankDeposit ?? 0),
    })
    setOpeningDialogOpen(true)
  }

  const handleSaveLoanOpeningBalance = async () => {
    if (!openingForm.asOfDate || !dayjs(openingForm.asOfDate).isValid()) {
      setError("වලංගු දිනයක් තෝරන්න.")
      return
    }
    const cash = Number(openingForm.cashOnHand)
    const bank = Number(openingForm.bankDeposit)
    if (!Number.isFinite(cash) || !Number.isFinite(bank)) {
      setError("වලංගු මුදල් අගයන් ඇතුළත් කරන්න.")
      return
    }
    try {
      setSavingOpening(true)
      setError("")
      const res = await api.put(`${baseUrl}/loan-balance/opening`, {
        asOfDate: dayjs(openingForm.asOfDate).toISOString(),
        cashOnHand: cash,
        bankDeposit: bank,
      })
      const cascaded = res.data?.cascadedCount || 0
      setSuccess(
        cascaded > 0
          ? `ණය අරමුදල් ආරම්භක ශේෂය සුරකින ලද අතර ණය වාර්තා ${cascaded} ක් යාවත්කාලීන කරන ලදී.`
          : res.data?.message || "ණය අරමුදල් ආරම්භක ශේෂය සාර්ථකව සුරකින ලදී."
      )
      setLoanOpeningBalance(res.data?.openingBalance || null)
      setOpeningDialogOpen(false)
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "ණය අරමුදල් ආරම්භක ශේෂය සුරැකීමේදී දෝෂයක් සිදුවිය."
      )
    } finally {
      setSavingOpening(false)
    }
  }

  const formatLkr = (val) =>
    new Intl.NumberFormat("si-LK", {
      style: "currency",
      currency: "LKR",
    }).format(Number(val || 0))

  // Hide WhatsApp Cloud API credentials (managed in /admin/whatsapp-bot)
  const visibleSettings = useMemo(
    () =>
      settings.filter((s) => !s.settingName?.startsWith("WHATSAPP_CLOUD_")),
    [settings]
  )

  const hasMissingDefaultSettings = useMemo(
    () =>
      EXPECTED_SETTING_NAMES.some(
        (name) => !settings.some((s) => s.settingName === name)
      ),
    [settings]
  )

  const activeMonthlyMembershipRate = useMemo(() => {
    const yearKey = `MONTHLY_MEMBERSHIP_RATE_${new Date().getFullYear()}`
    const yearDoc = settings.find((s) => s.settingName === yearKey)
    if (
      yearDoc &&
      (!yearDoc.effectiveFrom || new Date() >= new Date(yearDoc.effectiveFrom))
    ) {
      const n = Number(yearDoc.settingValue)
      if (Number.isFinite(n) && n > 0) return n
    }
    const baseDoc = settings.find(
      (s) => s.settingName === "MONTHLY_MEMBERSHIP_RATE"
    )
    const baseVal = Number(baseDoc?.settingValue)
    return Number.isFinite(baseVal) && baseVal > 0 ? baseVal : 300
  }, [settings])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredSettings = useMemo(() => {
    if (!normalizedQuery) return visibleSettings
    return visibleSettings.filter((s) => {
      const desc = String(s.description || "").toLowerCase()
      const name = String(s.settingName || "").toLowerCase()
      return desc.includes(normalizedQuery) || name.includes(normalizedQuery)
    })
  }, [visibleSettings, normalizedQuery])

  const groupedEntries = useMemo(() => {
    const acc = filteredSettings.reduce((map, setting) => {
      const key = setting.settingType || "general"
      if (!map[key]) map[key] = []
      map[key].push(setting)
      return map
    }, {})

    const sortByList = (arr, order) => {
      arr.sort((a, b) => {
        const idxA = order.indexOf(a.settingName)
        const idxB = order.indexOf(b.settingName)
        return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
      })
    }

    if (acc.loan) sortByList(acc.loan, LOAN_SETTING_DISPLAY_ORDER)
    if (acc.exemption) sortByList(acc.exemption, EXEMPTION_DISPLAY_ORDER)
    if (acc.joining_fee) sortByList(acc.joining_fee, JOINING_FEE_SETTING_ORDER)
    if (acc.membership_rules)
      sortByList(acc.membership_rules, MEMBERSHIP_RULE_DISPLAY_ORDER)

    return Object.entries(acc).sort(([a], [b]) => {
      const ia = CATEGORY_ORDER.indexOf(a)
      const ib = CATEGORY_ORDER.indexOf(b)
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
    })
  }, [filteredSettings])

  const allExpanded =
    groupedEntries.length > 0 &&
    groupedEntries.every(([type]) => Boolean(expandedTypes[type]))

  const handleToggleAllAccordions = () => {
    if (allExpanded) {
      setExpandedTypes({})
    } else {
      const next = {}
      groupedEntries.forEach(([type]) => {
        next[type] = true
      })
      setExpandedTypes(next)
    }
  }

  const handleAccordionChange = (type) => (_, isExpanded) => {
    setExpandedTypes((prev) => ({ ...prev, [type]: isExpanded }))
  }

  const formatValue = (value, type, settingName = "") => {
    if (type === "financial" || type === "fine") {
      return `රු. ${parseFloat(value).toLocaleString()}`
    }
    if (type === "exemption") {
      const arr = Array.isArray(value) ? value : []
      if (arr.length === 0) return "කිසිදු තත්ත්වයක් නිදහස් නැත"
      return arr.map((s) => EXEMPTION_STATUS_LABELS[s] || s).join(", ")
    }
    if (type === "joining_fee") {
      if (!value || typeof value !== "object") return ""
      const summaryLines = formatJoiningFeeSettingSummary(
        settingName,
        value,
        activeMonthlyMembershipRate
      )
      if (summaryLines.length > 0) return summaryLines.join(" | ")
      return JSON.stringify(value)
    }
    if (type === "loan" || type === "membership_rules") {
      const n = Number(value)
      if (LOAN_RATE_SETTING_NAMES.includes(settingName)) {
        return `${n}%`
      }
      if (settingName === "SUSPEND_ARREARS_MONTHLY_MULTIPLIER") {
        const limitRs = n * activeMonthlyMembershipRate
        return `${n} ගුණයක් (රු. ${limitRs.toLocaleString()})`
      }
      if (
        settingName === "LOAN_SUSPEND_BORROWER_MONTHS" ||
        settingName === "LOAN_SUSPEND_GUARANTOR_MONTHS" ||
        settingName === "LOAN_MAX_DURATION_MONTHS"
      ) {
        return `මාස ${n}`
      }
      if (settingName === "LOAN_OVERDUE_BAN_MONTHS") {
        return n % 12 === 0 ? `මාස ${n} (වසර ${n / 12})` : `මාස ${n}`
      }
      if (settingName === "LOAN_MAX_GUARANTEES_PER_MEMBER") {
        return `ණය ${n}`
      }
      return `වාර ${n}`
    }
    if (settingName === "FUNERAL_BENEFIT_COCONUTS") {
      return `ගෙඩි ${Number(value).toLocaleString()}`
    }
    if (settingName === "FUNERAL_BENEFIT_RICE_KG") {
      return `${Number(value).toLocaleString()} kg`
    }
    return value?.toString?.() ?? ""
  }

  const handleEditClick = (setting) => {
    setCurrentSetting(setting)
    if (setting.settingType === "exemption") {
      const rawArr = Array.isArray(setting.settingValue)
        ? setting.settingValue
        : []
      const normalized = rawArr.flatMap((v) =>
        v === "area-admin-helpers" ? ["area-admin", "area-helper"] : [v]
      )
      const uniq = Array.from(new Set(normalized))
      setEditValue(uniq)
      setInitialEditValue([...uniq])
    } else if (setting.settingType === "joining_fee") {
      const defaults = DEFAULT_JOINING_FEE_SETTINGS[setting.settingName] || {}
      const val =
        setting.settingValue && typeof setting.settingValue === "object"
          ? setting.settingValue
          : {}
      const next = {}
      Object.keys(defaults).forEach((k) => {
        next[k] =
          val[k] !== undefined && val[k] !== null
            ? String(val[k])
            : String(defaults[k])
      })
      setEditValue(next)
      setInitialEditValue({ ...next })
    } else {
      const strVal =
        setting.settingValue !== undefined && setting.settingValue !== null
          ? String(setting.settingValue)
          : ""
      setEditValue(strVal)
      setInitialEditValue(strVal)
    }
    setEditReason("")
    setEditDialog(true)
  }

  const handleCloseEditDialog = () => {
    if (saving) return
    setEditDialog(false)
  }

  const handleToggleExemptionStatus = (statusKey) => {
    setEditValue((prev) => {
      const current = Array.isArray(prev) ? prev : []
      return current.includes(statusKey)
        ? current.filter((item) => item !== statusKey)
        : [...current, statusKey]
    })
  }

  const handleJoiningFeeFieldChange = (fieldKey, rawVal) => {
    setEditValue((prev) => ({
      ...(prev && typeof prev === "object" ? prev : {}),
      [fieldKey]: rawVal,
    }))
  }

  const handleSaveEdit = async () => {
    if (!currentSetting) return
    if (
      currentSetting.settingType !== "exemption" &&
      currentSetting.settingType !== "joining_fee" &&
      (editValue === "" || editValue === null || editValue === undefined)
    ) {
      setError("සැකසුම් අගය අවශ්‍ය වේ")
      return
    }

    try {
      setSaving(true)
      setError("")

      let value = editValue
      if (
        currentSetting.settingType === "financial" ||
        currentSetting.settingType === "fine"
      ) {
        value = parseFloat(editValue)
        if (Number.isNaN(value)) {
          setError("වලංගු සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
      } else if (NUMERIC_GENERAL_SETTING_NAMES.includes(currentSetting.settingName)) {
        const parsedNum = Number(editValue)
        if (!Number.isFinite(parsedNum) || parsedNum < 0) {
          setError("0 හෝ ඊට වැඩි වලංගු සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
        value = parsedNum
      } else if (currentSetting.settingType === "loan") {
        const parsedNum = Number(editValue)
        if (LOAN_RATE_SETTING_NAMES.includes(currentSetting.settingName)) {
          if (!Number.isFinite(parsedNum) || parsedNum < 0 || parsedNum > 100) {
            setError("0 සිට 100 අතර වලංගු ප්‍රතිශත අගයක් ඇතුළත් කරන්න")
            return
          }
        } else if (!Number.isInteger(parsedNum) || parsedNum < 1) {
          setError("1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
        value = parsedNum
      } else if (currentSetting.settingType === "membership_rules") {
        const parsedInt = Number(editValue)
        if (!Number.isInteger(parsedInt) || parsedInt < 1) {
          setError("1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
        value = parsedInt
      } else if (currentSetting.settingType === "exemption") {
        value = Array.isArray(editValue) ? editValue : []
      } else if (currentSetting.settingType === "joining_fee") {
        const defaults =
          DEFAULT_JOINING_FEE_SETTINGS[currentSetting.settingName] || {}
        const parsedObj = {}
        for (const k of Object.keys(defaults)) {
          const rawField = editValue?.[k]
          const num =
            rawField === "" || rawField === null || rawField === undefined
              ? NaN
              : Number(rawField)
          if (!Number.isFinite(num) || num < 0) {
            setError(
              "සියලුම ක්ෂේත්‍ර සඳහා 0 හෝ ඊට වැඩි වලංගු සංඛ්‍යා ඇතුළත් කරන්න"
            )
            return
          }
          parsedObj[k] = num
        }
        value = parsedObj
      }

      const response = await api.put(
        `${baseUrl}/system-settings/${currentSetting.settingName}`,
        {
          settingValue: value,
          updateReason: editReason,
        }
      )

      clearExemptionSettingsCache()
      clearJoiningFeeSettingsCache()
      setSuccess(response.data.message)
      setEditDialog(false)
      fetchSettings()
      setTimeout(() => setSuccess(""), 5000)
    } catch (err) {
      console.error("Error updating setting:", err)
      setError(
        err.response?.data?.message || "සැකසුම යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය"
      )
    } finally {
      setSaving(false)
    }
  }

  const handleHistoryClick = async (setting) => {
    try {
      setLoading(true)
      const response = await api.get(
        `${baseUrl}/system-settings/${setting.settingName}`
      )
      setHistorySetting(response.data.setting)
      setHistoryDialog(true)
    } catch (err) {
      setError("ඉතිහාසය ලබා ගැනීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
  }

  const handleInitializeSettings = async () => {
    try {
      setLoading(true)
      setError("")
      const response = await api.post(`${baseUrl}/system-settings/initialize`)
      setSuccess(response.data.message)
      fetchSettings()
      setTimeout(() => setSuccess(""), 5000)
    } catch (err) {
      setError(
        err.response?.data?.message || "සැකසුම් ආරම්භ කිරීමේදී දෝෂයක් ඇති විය"
      )
    } finally {
      setLoading(false)
    }
  }

  const isEditUnchanged = (() => {
    if (!currentSetting) return true
    if (currentSetting.settingType === "exemption") {
      const a = [...(Array.isArray(editValue) ? editValue : [])].sort()
      const b = [
        ...(Array.isArray(initialEditValue) ? initialEditValue : []),
      ].sort()
      return JSON.stringify(a) === JSON.stringify(b)
    }
    if (currentSetting.settingType === "joining_fee") {
      return JSON.stringify(editValue || {}) === JSON.stringify(initialEditValue || {})
    }
    return String(editValue).trim() === String(initialEditValue).trim()
  })()

  const newestFirstHistory = useMemo(() => {
    const arr = historySetting?.updateHistory
    return Array.isArray(arr) ? [...arr].reverse() : []
  }, [historySetting])

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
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
                <SettingsIcon sx={{ fontSize: 30, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.2rem", sm: "1.55rem" },
                  }}
                >
                  පද්ධති සැකසුම් කළමනාකරණය
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    opacity: 0.9,
                    mt: 0.3,
                    fontSize: { xs: "0.8rem", sm: "0.9rem" },
                  }}
                >
                  System Settings • සැකසුම් {visibleSettings.length}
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
                startIcon={<WhatsAppIcon />}
                onClick={() => navigate("/admin/whatsapp-bot")}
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
                WhatsApp Bot
              </Button>
              <Tooltip title="යළි පූරණය කරන්න">
                <IconButton
                  size="small"
                  onClick={fetchSettings}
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

        {loading && <LinearProgress sx={{ mb: 2.5, borderRadius: 1 }} />}

        {error && (
          <Alert
            severity="error"
            onClose={() => setError("")}
            sx={{ mb: 2.5, borderRadius: 2 }}
          >
            {error}
          </Alert>
        )}

        {success && (
          <Alert
            severity="success"
            onClose={() => setSuccess("")}
            sx={{ mb: 2.5, borderRadius: 2 }}
          >
            {success}
          </Alert>
        )}

        {/* Initialize Default Settings Banner */}
        {(visibleSettings.length === 0 || hasMissingDefaultSettings) &&
          !loading && (
            <Paper
              elevation={0}
              sx={{
                p: 2.5,
                mb: 3,
                borderRadius: 3,
                border: "1px solid #bfdbfe",
                bgcolor: "#eff6ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 2,
              }}
            >
              <Box>
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 700, color: "#1e3a8a" }}
                >
                  {visibleSettings.length === 0
                    ? "සැකසුම් ආරම්භ කරන්න"
                    : "නව පද්ධති සැකසුම් එක් කරන්න"}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {visibleSettings.length === 0
                    ? "පද්ධතිය සඳහා මූලික සැකසුම් ආරම්භ කරන්න"
                    : "නව මූලික සැකසුම් (ණය, සාමාජිකත්ව රීති, මරණ ප්‍රතිලාභ, නිදහස් කිරීම්) දත්ත ගබඩාවට එක් කරන්න"}
                </Typography>
              </Box>
              <Button
                variant="contained"
                onClick={handleInitializeSettings}
                disabled={loading}
                startIcon={<SettingsIcon />}
                sx={{ borderRadius: 2, textTransform: "none", fontWeight: 700 }}
              >
                {visibleSettings.length === 0
                  ? "මූලික සැකසුම් ආරම්භ කරන්න"
                  : "නව මූලික සැකසුම් එක් කරන්න"}
              </Button>
            </Paper>
          )}

        {/* Search & Expand/Collapse Toolbar */}
        {visibleSettings.length > 0 && (
          <Paper
            elevation={0}
            sx={{
              p: 2,
              mb: 3,
              borderRadius: 3,
              border: "1px solid #e2e8f0",
              bgcolor: "#f8fafc",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <TextField
              size="small"
              placeholder="සැකසුම සොයන්න (නම හෝ විස්තරය)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{
                minWidth: { xs: "100%", sm: 320 },
                bgcolor: "#fff",
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: searchQuery ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Clear search"
                        onClick={() => setSearchQuery("")}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                },
              }}
            />

            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              {normalizedQuery && (
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`ගැලපෙන: ${filteredSettings.length}`}
                  sx={{ fontWeight: 700, bgcolor: "#fff" }}
                />
              )}
              {!normalizedQuery && groupedEntries.length > 0 && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleToggleAllAccordions}
                  sx={{
                    borderRadius: 2,
                    textTransform: "none",
                    fontWeight: 600,
                    bgcolor: "#fff",
                  }}
                >
                  {allExpanded ? "සියල්ල හකුළන්න" : "සියල්ල විවෘත කරන්න"}
                </Button>
              )}
            </Box>
          </Paper>
        )}

        {loading && visibleSettings.length === 0 && (
          <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {/* Settings Grouped by Category */}
        {groupedEntries.map(([type, typeSettings]) => {
          const meta = getCategoryMeta(type)
          const isExpanded = normalizedQuery
            ? true
            : Boolean(expandedTypes[type])

          return (
            <Accordion
              key={type}
              expanded={isExpanded}
              onChange={handleAccordionChange(type)}
              elevation={0}
              sx={{
                mb: 2,
                borderRadius: "12px !important",
                border: "1px solid #e2e8f0",
                overflow: "hidden",
                "&:before": { display: "none" },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                sx={{
                  bgcolor: isExpanded ? "#f8fafc" : "#fff",
                  borderBottom: isExpanded ? "1px solid #e2e8f0" : "none",
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    pr: 1,
                    gap: 1.25,
                  }}
                >
                  {meta.icon}
                  <Typography
                    variant="subtitle1"
                    sx={{ fontWeight: 700, flexGrow: 1, color: "#0f172a" }}
                  >
                    {meta.label}
                  </Typography>
                  <Chip
                    label={`${typeSettings.length}`}
                    color={meta.color}
                    size="small"
                    variant="outlined"
                    sx={{ fontWeight: 700, bgcolor: "#fff" }}
                  />
                </Box>
              </AccordionSummary>
              <AccordionDetails sx={{ p: { xs: 1.5, sm: 2.5 }, bgcolor: "#fff" }}>
                {type === "loan" && (
                  <Paper
                    elevation={0}
                    sx={{
                      p: 2,
                      mb: 2.5,
                      borderRadius: 2.5,
                      border: loanOpeningBalance
                        ? "1px solid #a7f3d0"
                        : "1px solid #fde68a",
                      bgcolor: loanOpeningBalance ? "#ecfdf5" : "#fffbeb",
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 1.5,
                      }}
                    >
                      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
                        <WalletIcon
                          sx={{
                            color: loanOpeningBalance ? "#047857" : "#b45309",
                            mt: 0.25,
                          }}
                        />
                        <Box>
                          <Typography
                            variant="subtitle2"
                            sx={{
                              fontWeight: 700,
                              color: loanOpeningBalance ? "#065f46" : "#92400e",
                            }}
                          >
                            ණය අරමුදල් ආරම්භක ශේෂය (Loan Fund Initial Balance)
                          </Typography>
                          {loanOpeningBalance ? (
                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.75 }}>
                              <Chip
                                size="small"
                                label={`දිනය: ${formatLoanDate(loanOpeningBalance.periodEndDate)}`}
                                variant="outlined"
                                sx={{ bgcolor: "#fff", fontWeight: 600 }}
                              />
                              <Chip
                                size="small"
                                color="success"
                                variant="outlined"
                                label={`අත ඉතිරි: ${formatLkr(loanOpeningBalance.endingCashOnHand)}`}
                                sx={{ bgcolor: "#fff", fontWeight: 700 }}
                              />
                              <Chip
                                size="small"
                                color="primary"
                                variant="outlined"
                                label={`බැංකු ශේෂය: ${formatLkr(loanOpeningBalance.endingBankDeposit)}`}
                                sx={{ bgcolor: "#fff", fontWeight: 700 }}
                              />
                            </Box>
                          ) : (
                            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                              තවමත් සකසා නැත — ණය ගෙවීම් සහ අරමුදල් වාර්තාවේ අත ඉතිරි/බැංකු ගණනය සඳහා මෙය සකසන්න.
                            </Typography>
                          )}
                        </Box>
                      </Box>

                      <Button
                        size="small"
                        variant={loanOpeningBalance ? "outlined" : "contained"}
                        color={loanOpeningBalance ? "success" : "warning"}
                        startIcon={<EditIcon fontSize="small" />}
                        onClick={handleOpenLoanOpeningDialog}
                        sx={{
                          textTransform: "none",
                          fontWeight: 700,
                          bgcolor: loanOpeningBalance ? "#fff" : undefined,
                        }}
                      >
                        {loanOpeningBalance ? "සංස්කරණය" : "සකසන්න"}
                      </Button>
                    </Box>
                  </Paper>
                )}
                <Grid2 container spacing={2}>
                  {typeSettings.map((setting) => {
                    const lastChange =
                      Array.isArray(setting.updateHistory) &&
                      setting.updateHistory.length > 0
                        ? setting.updateHistory[setting.updateHistory.length - 1]
                        : null

                    return (
                      <Grid2 key={setting._id} size={{ xs: 12, md: 6 }}>
                        <Card
                          elevation={0}
                          sx={{
                            height: "100%",
                            borderRadius: 2.5,
                            border: "1px solid #e2e8f0",
                            display: "flex",
                            flexDirection: "column",
                          }}
                        >
                          <CardContent
                            sx={{
                              p: 2,
                              display: "flex",
                              flexDirection: "column",
                              flexGrow: 1,
                              "&:last-child": { pb: 2 },
                            }}
                          >
                            <Typography
                              variant="subtitle2"
                              sx={{ fontWeight: 700, color: "#0f172a" }}
                            >
                              {setting.description}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                display: "block",
                                mb: 1.5,
                                fontFamily: "monospace",
                              }}
                            >
                              {setting.settingName}
                            </Typography>

                            {setting.settingType === "exemption" ? (
                              <Box
                                sx={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  gap: 0.75,
                                  mb: 1.5,
                                }}
                              >
                                {Array.isArray(setting.settingValue) &&
                                setting.settingValue.length > 0 ? (
                                  setting.settingValue.map((statusKey) => (
                                    <Chip
                                      key={statusKey}
                                      label={
                                        EXEMPTION_STATUS_LABELS[statusKey] ||
                                        statusKey
                                      }
                                      color="secondary"
                                      variant="outlined"
                                      size="small"
                                      sx={{ fontWeight: 600 }}
                                    />
                                  ))
                                ) : (
                                  <Typography
                                    variant="body2"
                                    color="text.secondary"
                                  >
                                    කිසිදු තත්ත්වයක් නිදහස් නැත
                                  </Typography>
                                )}
                              </Box>
                            ) : setting.settingType === "joining_fee" ? (
                              <Box
                                sx={{
                                  mb: 1.5,
                                  p: 1.25,
                                  bgcolor: "#eff6ff",
                                  border: "1px solid #bfdbfe",
                                  borderRadius: 2,
                                }}
                              >
                                {formatJoiningFeeSettingSummary(
                                  setting.settingName,
                                  setting.settingValue,
                                  activeMonthlyMembershipRate
                                ).map((line, i) => (
                                  <Typography
                                    key={i}
                                    variant="body2"
                                    sx={{
                                      color: "#1e3a8a",
                                      fontWeight: 500,
                                      mb: 0.25,
                                    }}
                                  >
                                    • {line}
                                  </Typography>
                                ))}
                              </Box>
                            ) : (
                              <Box
                                sx={{
                                  mb: 1.5,
                                  px: 1.5,
                                  py: 0.75,
                                  borderRadius: 2,
                                  bgcolor: "#f8fafc",
                                  border: "1px solid #e2e8f0",
                                  alignSelf: "flex-start",
                                }}
                              >
                                <Typography
                                  variant="h6"
                                  color="primary.main"
                                  sx={{ fontWeight: 800, lineHeight: 1.25 }}
                                >
                                  {formatValue(
                                    setting.settingValue,
                                    setting.settingType,
                                    setting.settingName
                                  )}
                                </Typography>
                              </Box>
                            )}

                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block", mb: 1.25 }}
                            >
                              අවසන් යාවත්කාලීනය:{" "}
                              {formatDate(setting.lastUpdateDate)}
                              {lastChange?.updateReason
                                ? ` • හේතුව: ${lastChange.updateReason}`
                                : ""}
                            </Typography>

                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                                mt: "auto",
                                pt: 1,
                                borderTop: "1px solid #f1f5f9",
                              }}
                            >
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<EditIcon />}
                                onClick={() => handleEditClick(setting)}
                                sx={{
                                  borderRadius: 2,
                                  textTransform: "none",
                                  fontWeight: 600,
                                }}
                              >
                                සංස්කරණය
                              </Button>
                              <Button
                                size="small"
                                variant="text"
                                color="inherit"
                                startIcon={<HistoryIcon />}
                                onClick={() => handleHistoryClick(setting)}
                                sx={{
                                  borderRadius: 2,
                                  textTransform: "none",
                                  color: "text.secondary",
                                }}
                              >
                                ඉතිහාසය
                                {setting.updateHistory?.length
                                  ? ` (${setting.updateHistory.length})`
                                  : ""}
                              </Button>
                            </Box>
                          </CardContent>
                        </Card>
                      </Grid2>
                    )
                  })}
                </Grid2>
              </AccordionDetails>
            </Accordion>
          )
        })}

        {!loading &&
          visibleSettings.length > 0 &&
          groupedEntries.length === 0 && (
            <Paper
              elevation={0}
              sx={{
                p: 5,
                textAlign: "center",
                borderRadius: 3,
                border: "1px dashed #cbd5e1",
                bgcolor: "#f8fafc",
              }}
            >
              <SearchIcon sx={{ fontSize: 40, color: "#94a3b8", mb: 1 }} />
              <Typography variant="subtitle1" color="text.secondary">
                &quot;{searchQuery}&quot; සඳහා ගැලපෙන සැකසුම් හමු නොවීය
              </Typography>
            </Paper>
          )}

        {/* Edit Dialog */}
        <Dialog
          open={editDialog}
          onClose={handleCloseEditDialog}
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
            <span>සැකසුම සංස්කරණය</span>
            <IconButton
              size="small"
              aria-label="Close"
              onClick={handleCloseEditDialog}
              disabled={saving}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent dividers>
            {currentSetting && (
              <Box sx={{ pt: 0.5 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {currentSetting.description}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", fontFamily: "monospace", mb: 1.5 }}
                >
                  {currentSetting.settingName}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mb: 2 }}
                >
                  වර්තමාන අගය:{" "}
                  <strong>
                    {formatValue(
                      currentSetting.settingValue,
                      currentSetting.settingType,
                      currentSetting.settingName
                    )}
                  </strong>
                </Typography>

                {currentSetting.settingType === "exemption" ? (
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                      mb: 2,
                    }}
                  >
                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        border: "1px solid #e2e8f0",
                        bgcolor: "#f8fafc",
                      }}
                    >
                      <Typography
                        variant="subtitle2"
                        sx={{ fontWeight: 700, color: "#1e3a8a", mb: 0.5 }}
                      >
                        සාමාජික තත්ත්ව (Member Statuses)
                      </Typography>
                      <Divider sx={{ mb: 0.75 }} />
                      <Grid2 container spacing={0.5}>
                        {EXEMPTION_STATUS_OPTIONS.map((opt) => (
                          <Grid2 key={opt.value} size={{ xs: 12, sm: 6 }}>
                            <FormControlLabel
                              control={
                                <Checkbox
                                  size="small"
                                  checked={
                                    Array.isArray(editValue) &&
                                    editValue.includes(opt.value)
                                  }
                                  onChange={() =>
                                    handleToggleExemptionStatus(opt.value)
                                  }
                                />
                              }
                              label={
                                <Typography variant="body2">
                                  {opt.label}
                                </Typography>
                              }
                            />
                          </Grid2>
                        ))}
                      </Grid2>
                    </Box>

                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        border: "1px solid #e2e8f0",
                        bgcolor: "#f8fafc",
                      }}
                    >
                      <Typography
                        variant="subtitle2"
                        sx={{ fontWeight: 700, color: "#0f766e", mb: 0.5 }}
                      >
                        නිලධාරී තනතුරු (Officer Roles)
                      </Typography>
                      <Divider sx={{ mb: 0.75 }} />
                      <Grid2 container spacing={0.5}>
                        {OFFICER_EXEMPTION_OPTIONS.map((opt) => (
                          <Grid2 key={opt.value} size={{ xs: 12, sm: 6 }}>
                            <FormControlLabel
                              control={
                                <Checkbox
                                  size="small"
                                  checked={
                                    Array.isArray(editValue) &&
                                    editValue.includes(opt.value)
                                  }
                                  onChange={() =>
                                    handleToggleExemptionStatus(opt.value)
                                  }
                                />
                              }
                              label={
                                <Typography variant="body2">
                                  {opt.label}
                                </Typography>
                              }
                            />
                          </Grid2>
                        ))}
                      </Grid2>
                    </Box>
                  </Box>
                ) : currentSetting.settingType === "joining_fee" ? (
                  <Box sx={{ mb: 2 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      display="block"
                      sx={{ mb: 1.5 }}
                    >
                      වර්තමාන මාසික සාමාජික ගාස්තුව: රු.{" "}
                      {activeMonthlyMembershipRate.toLocaleString()} (වාර්ෂික:
                      රු. {(activeMonthlyMembershipRate * 12).toLocaleString()})
                    </Typography>
                    <Grid2 container spacing={1.5}>
                      {(
                        JOINING_FEE_FIELD_LABELS[currentSetting.settingName] ||
                        []
                      ).map((field) => (
                        <Grid2 key={field.key} size={{ xs: 12, sm: 6 }}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label={field.label}
                            inputProps={{ min: 0 }}
                            value={editValue?.[field.key] ?? ""}
                            onChange={(e) =>
                              handleJoiningFeeFieldChange(
                                field.key,
                                e.target.value
                              )
                            }
                          />
                        </Grid2>
                      ))}
                    </Grid2>
                  </Box>
                ) : (
                  <TextField
                    fullWidth
                    size="small"
                    label="නව අගය"
                    type="number"
                    inputProps={
                      LOAN_RATE_SETTING_NAMES.includes(
                        currentSetting.settingName
                      )
                        ? { min: 0, max: 100, step: "any" }
                        : NUMERIC_GENERAL_SETTING_NAMES.includes(
                            currentSetting.settingName
                          )
                        ? { min: 0, step: "any" }
                        : currentSetting.settingType === "membership_rules" ||
                          currentSetting.settingType === "loan"
                        ? { min: 1, step: 1 }
                        : undefined
                    }
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    sx={{ mb: 2 }}
                    InputProps={{
                      startAdornment:
                        currentSetting.settingType === "financial" ||
                        currentSetting.settingType === "fine"
                          ? "රු. "
                          : undefined,
                      endAdornment: LOAN_RATE_SETTING_NAMES.includes(
                        currentSetting.settingName
                      )
                        ? "%"
                        : currentSetting.settingName ===
                          "FUNERAL_BENEFIT_COCONUTS"
                        ? "ගෙඩි"
                        : currentSetting.settingName ===
                          "FUNERAL_BENEFIT_RICE_KG"
                        ? "kg"
                        : undefined,
                    }}
                  />
                )}

                <TextField
                  fullWidth
                  size="small"
                  label="වෙනස් කිරීමට හේතුව (අතිරේක)"
                  multiline
                  rows={2}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </Box>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={handleCloseEditDialog} disabled={saving}>
              අවලංගු කරන්න
            </Button>
            <Button
              onClick={handleSaveEdit}
              variant="contained"
              disabled={
                saving ||
                (currentSetting?.settingType !== "exemption" &&
                  currentSetting?.settingType !== "joining_fee" &&
                  (editValue === "" ||
                    editValue === null ||
                    editValue === undefined)) ||
                isEditUnchanged
              }
              startIcon={
                saving ? <CircularProgress size={16} color="inherit" /> : null
              }
            >
              {saving ? "සුරකිමින්..." : "සුරකින්න"}
            </Button>
          </DialogActions>
        </Dialog>

        {/* History Dialog (Newest First) */}
        <Dialog
          open={historyDialog}
          onClose={() => setHistoryDialog(false)}
          maxWidth="md"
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
            <span>සැකසුම් ඉතිහාසය</span>
            <IconButton
              size="small"
              aria-label="Close"
              onClick={() => setHistoryDialog(false)}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent dividers>
            {historySetting && (
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {historySetting.description}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mb: 2 }}
                >
                  වර්තමාන අගය:{" "}
                  <strong>
                    {formatValue(
                      historySetting.settingValue,
                      historySetting.settingType,
                      historySetting.settingName
                    )}
                  </strong>
                </Typography>

                {newestFirstHistory.length > 0 ? (
                  <TableContainer
                    component={Paper}
                    elevation={0}
                    sx={{ border: "1px solid #e2e8f0", borderRadius: 2 }}
                  >
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                          <TableCell sx={{ fontWeight: 700 }}>දිනය</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>පෙර අගය</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>නව අගය</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>හේතුව</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {newestFirstHistory.map((history, index) => (
                          <TableRow key={index} hover>
                            <TableCell sx={{ whiteSpace: "nowrap" }}>
                              {formatDate(history.updateDate)}
                            </TableCell>
                            <TableCell>
                              {formatValue(
                                history.previousValue,
                                historySetting.settingType,
                                historySetting.settingName
                              )}
                            </TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>
                              {formatValue(
                                history.newValue,
                                historySetting.settingType,
                                historySetting.settingName
                              )}
                            </TableCell>
                            <TableCell>
                              {history.updateReason || "-"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <Typography color="text.secondary">
                    කිසිදු යාවත්කාලීන ඉතිහාසයක් නොමැත
                  </Typography>
                )}
              </Box>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setHistoryDialog(false)}>වසන්න</Button>
          </DialogActions>
        </Dialog>

        {/* Loan Fund Opening Balance Dialog */}
        <Dialog
          open={openingDialogOpen}
          onClose={() => !savingOpening && setOpeningDialogOpen(false)}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontWeight: 700,
            }}
          >
            <span>ණය අරමුදල් ආරම්භක ශේෂය</span>
            <IconButton
              size="small"
              onClick={() => setOpeningDialogOpen(false)}
              disabled={savingOpening}
              aria-label="Close"
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent dividers>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
                <Alert severity="info" sx={{ fontSize: "0.82rem" }}>
                  මෙම දිනය අවසානයේ පැවති අත ඉතිරි සහ බැංකු ශේෂය ඇතුළත් කරන්න. ඊළඟ දිනයේ සිට සියලු ණය අරමුදල් ගනුදෙනු මෙයට එකතු/අඩු කෙරේ.
                </Alert>
                <DatePicker
                  label="ශේෂය අදාළ දිනය"
                  value={openingForm.asOfDate}
                  onChange={(val) =>
                    setOpeningForm((prev) => ({ ...prev, asOfDate: val }))
                  }
                  format={LOAN_DATE_FORMAT}
                  slotProps={{ textField: { fullWidth: true } }}
                />
                <TextField
                  fullWidth
                  type="number"
                  label="ආරම්භක අත ඉතිරි මුදල (LKR)"
                  value={openingForm.cashOnHand}
                  onChange={(e) =>
                    setOpeningForm((prev) => ({
                      ...prev,
                      cashOnHand: e.target.value,
                    }))
                  }
                />
                <TextField
                  fullWidth
                  type="number"
                  label="ආරම්භක බැංකු ශේෂය (LKR)"
                  value={openingForm.bankDeposit}
                  onChange={(e) =>
                    setOpeningForm((prev) => ({
                      ...prev,
                      bankDeposit: e.target.value,
                    }))
                  }
                />
              </Box>
            </LocalizationProvider>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button
              onClick={() => setOpeningDialogOpen(false)}
              disabled={savingOpening}
            >
              අවලංගු කරන්න
            </Button>
            <Button
              onClick={handleSaveLoanOpeningBalance}
              variant="contained"
              disabled={savingOpening}
              startIcon={
                savingOpening ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <SaveIcon />
                )
              }
            >
              {savingOpening ? "සුරකිමින්..." : "සුරකින්න"}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Layout>
  )
}
