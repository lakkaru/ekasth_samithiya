import React, { useState, useEffect } from "react"
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Checkbox,
  FormGroup,
  FormControlLabel
} from "@mui/material"
import {
  Edit as EditIcon,
  History as HistoryIcon,
  Settings as SettingsIcon,
  AttachMoney as MoneyIcon,
  Gavel as FineIcon,
  PersonOff as ExemptionIcon,
  PersonAdd as JoiningFeeIcon,
  Block as RuleIcon,
  AccountBalance as LoanIcon,
  ExpandMore as ExpandMoreIcon
} from "@mui/icons-material"
import Layout from "../../components/layout"
import { navigate } from "gatsby"
import api from "../../utils/api"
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
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function SystemSettings() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [settings, setSettings] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  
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

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    
    // Only redirect if explicitly not authenticated (not just waiting for auth)
    if (isAuthenticated === false) {
      console.log("User is not authenticated, redirecting to login")
      navigate("/login/user-login")
      return
    }
    
    // Check for super-admin role only after authentication is confirmed
    if (isAuthenticated && !roles.includes("super-admin")) {
      console.log("Access denied: user authenticated but not super-admin")
      setError("ඔබට මෙම පිටුව බලන්න අවසරයක් නොමැත. Super Admin ප්‍රවේශයක් අවශ්‍ය වේ.")
      setTimeout(() => navigate("/"), 3000)
    }
  }

  useEffect(() => {
    // Only fetch settings if user is properly authenticated as super-admin
    if (isAuthenticated === true && roles.includes("super-admin")) {
      console.log("User authenticated as super-admin, fetching settings...")
      fetchSettings()
    } else if (isAuthenticated === true && !roles.includes("super-admin")) {
      console.log("User authenticated but not super-admin")
      // Error message already set in handleAuthStateChange
    } else {
      console.log("Waiting for authentication...", { isAuthenticated, roles })
    }
  }, [isAuthenticated, roles])

  const fetchSettings = async () => {
    try {
      setLoading(true)
      setError("")
      console.log("Attempting to fetch settings...")
      const response = await api.get(`${baseUrl}/system-settings`)
      console.log("Settings response:", response.data)
      setSettings(response.data.settings || [])
    } catch (error) {
      console.error("Error fetching settings:", error)
      console.error("Error response:", error.response)
      if (error.response?.status === 401) {
        setError("සත්‍යාපනය අසාර්ථකයි. කරුණාකර නැවත ලොග් වන්න.")
        setTimeout(() => navigate("/login/user-login"), 2000)
      } else if (error.response?.status === 403) {
        setError("ප්‍රවේශය ප්‍රතික්ෂේප විය. ඔබට මෙම සම්පත් වලට ප්‍රවේශ වීමට අවසරයක් නොමැත.")
      } else {
        setError("සැකසුම් ලබා ගැනීමේදී දෝෂයක් ඇති විය: " + (error.response?.data?.message || error.message))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleEditClick = (setting) => {
    setCurrentSetting(setting)
    if (setting.settingType === 'exemption') {
      const rawArr = Array.isArray(setting.settingValue) ? setting.settingValue : []
      const normalized = rawArr.flatMap((v) =>
        v === 'area-admin-helpers' ? ['area-admin', 'area-helper'] : [v]
      )
      const uniq = Array.from(new Set(normalized))
      setEditValue(uniq)
      setInitialEditValue([...uniq])
    } else if (setting.settingType === 'joining_fee') {
      const defaults = DEFAULT_JOINING_FEE_SETTINGS[setting.settingName] || {}
      const val = setting.settingValue && typeof setting.settingValue === 'object' ? setting.settingValue : {}
      const next = {}
      Object.keys(defaults).forEach((k) => {
        next[k] = val[k] !== undefined && val[k] !== null ? String(val[k]) : String(defaults[k])
      })
      setEditValue(next)
      setInitialEditValue({ ...next })
    } else {
      const strVal = setting.settingValue.toString()
      setEditValue(strVal)
      setInitialEditValue(strVal)
    }
    setEditReason("")
    setEditDialog(true)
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
      ...(prev && typeof prev === 'object' ? prev : {}),
      [fieldKey]: rawVal,
    }))
  }

  const handleSaveEdit = async () => {
    if (!currentSetting) return
    if (
      currentSetting.settingType !== 'exemption' &&
      currentSetting.settingType !== 'joining_fee' &&
      (editValue === "" || editValue === null || editValue === undefined)
    ) {
      setError("සැකසුම් අගය අවශ්‍ය වේ")
      return
    }

    try {
      setSaving(true)
      setError("")

      // Convert value to appropriate type
      let value = editValue
      if (currentSetting.settingType === 'financial' || currentSetting.settingType === 'fine') {
        value = parseFloat(editValue)
        if (isNaN(value)) {
          setError("වලංගු සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
      } else if (currentSetting.settingType === 'loan') {
        const parsedNum = Number(editValue)
        if (['LOAN_MONTHLY_INTEREST_RATE', 'LOAN_PENALTY_INTEREST_RATE'].includes(currentSetting.settingName)) {
          if (!Number.isFinite(parsedNum) || parsedNum < 0 || parsedNum > 100) {
            setError("0 සිට 100 අතර වලංගු ප්‍රතිශත අගයක් ඇතුළත් කරන්න")
            return
          }
        } else if (!Number.isInteger(parsedNum) || parsedNum < 1) {
          setError("1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
        value = parsedNum
      } else if (currentSetting.settingType === 'membership_rules') {
        const parsedInt = Number(editValue)
        if (!Number.isInteger(parsedInt) || parsedInt < 1) {
          setError("1 හෝ ඊට වැඩි පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න")
          return
        }
        value = parsedInt
      } else if (currentSetting.settingType === 'exemption') {
        value = Array.isArray(editValue) ? editValue : []
      } else if (currentSetting.settingType === 'joining_fee') {
        const defaults = DEFAULT_JOINING_FEE_SETTINGS[currentSetting.settingName] || {}
        const parsedObj = {}
        for (const k of Object.keys(defaults)) {
          const rawField = editValue?.[k]
          const num = rawField === "" || rawField === null || rawField === undefined ? NaN : Number(rawField)
          if (!Number.isFinite(num) || num < 0) {
            setError("සියලුම ක්ෂේත්‍ර සඳහා 0 හෝ ඊට වැඩි වලංගු සංඛ්‍යා ඇතුළත් කරන්න")
            return
          }
          parsedObj[k] = num
        }
        value = parsedObj
      }

      const response = await api.put(`${baseUrl}/system-settings/${currentSetting.settingName}`, {
        settingValue: value,
        updateReason: editReason
      })

      clearExemptionSettingsCache()
      clearJoiningFeeSettingsCache()
      setSuccess(response.data.message)
      setEditDialog(false)
      fetchSettings() // Refresh the list
      
      // Clear success message after 5 seconds
      setTimeout(() => setSuccess(""), 5000)
    } catch (error) {
      console.error("Error updating setting:", error)
      setError(error.response?.data?.message || "සැකසුම යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය")
    } finally {
      setSaving(false)
    }
  }

  const handleHistoryClick = async (setting) => {
    try {
      setLoading(true)
      const response = await api.get(`${baseUrl}/system-settings/${setting.settingName}`)
      setHistorySetting(response.data.setting)
      setHistoryDialog(true)
    } catch (error) {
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
    } catch (error) {
      setError(error.response?.data?.message || "සැකසුම් ආරම්භ කිරීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('si-LK', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const activeMonthlyMembershipRate = (() => {
    const yearKey = `MONTHLY_MEMBERSHIP_RATE_${new Date().getFullYear()}`
    const yearDoc = settings.find((s) => s.settingName === yearKey)
    if (yearDoc && (!yearDoc.effectiveFrom || new Date() >= new Date(yearDoc.effectiveFrom))) {
      const n = Number(yearDoc.settingValue)
      if (Number.isFinite(n) && n > 0) return n
    }
    const baseDoc = settings.find((s) => s.settingName === 'MONTHLY_MEMBERSHIP_RATE')
    const baseVal = Number(baseDoc?.settingValue)
    return Number.isFinite(baseVal) && baseVal > 0 ? baseVal : 300
  })()

  const formatValue = (value, type, settingName = '') => {
    if (type === 'financial' || type === 'fine') {
      return `රු. ${parseFloat(value).toLocaleString()}`
    }
    if (type === 'exemption') {
      const arr = Array.isArray(value) ? value : []
      if (arr.length === 0) return 'කිසිදු තත්ත්වයක් නිදහස් නැත'
      return arr.map((s) => EXEMPTION_STATUS_LABELS[s] || s).join(', ')
    }
    if (type === 'joining_fee') {
      if (!value || typeof value !== 'object') return ''
      const summaryLines = formatJoiningFeeSettingSummary(settingName, value, activeMonthlyMembershipRate)
      if (summaryLines.length > 0) return summaryLines.join(' | ')
      return JSON.stringify(value)
    }
    if (type === 'loan' || type === 'membership_rules') {
      const n = Number(value)
      if (
        settingName === 'LOAN_MONTHLY_INTEREST_RATE' ||
        settingName === 'LOAN_PENALTY_INTEREST_RATE'
      ) {
        return `${n}%`
      }
      if (settingName === 'SUSPEND_ARREARS_MONTHLY_MULTIPLIER') {
        const limitRs = n * activeMonthlyMembershipRate
        return `${n} ගුණයක් (රු. ${limitRs.toLocaleString()})`
      }
      if (
        settingName === 'LOAN_SUSPEND_BORROWER_MONTHS' ||
        settingName === 'LOAN_SUSPEND_GUARANTOR_MONTHS' ||
        settingName === 'LOAN_MAX_DURATION_MONTHS'
      ) {
        return `මාස ${n}`
      }
      if (settingName === 'LOAN_OVERDUE_BAN_MONTHS') {
        return n % 12 === 0 ? `මාස ${n} (වසර ${n / 12})` : `මාස ${n}`
      }
      if (settingName === 'LOAN_MAX_GUARANTEES_PER_MEMBER') {
        return `ණය ${n}`
      }
      return `වාර ${n}`
    }
    if (settingName === 'FUNERAL_BENEFIT_COCONUTS') {
      return `ගෙඩි ${Number(value).toLocaleString()}`
    }
    if (settingName === 'FUNERAL_BENEFIT_RICE_KG') {
      return `${Number(value).toLocaleString()} kg`
    }
    return value?.toString?.() ?? ''
  }

  const LOAN_RATE_SETTING_NAMES = ['LOAN_MONTHLY_INTEREST_RATE', 'LOAN_PENALTY_INTEREST_RATE']

  const getTypeIcon = (type) => {
    switch (type) {
      case 'financial':
        return <MoneyIcon color="primary" />
      case 'loan':
        return <LoanIcon color="success" />
      case 'fine':
        return <FineIcon color="warning" />
      case 'exemption':
        return <ExemptionIcon color="secondary" />
      case 'joining_fee':
        return <JoiningFeeIcon color="info" />
      case 'membership_rules':
        return <RuleIcon color="error" />
      default:
        return <SettingsIcon color="action" />
    }
  }

  const getTypeColor = (type) => {
    switch (type) {
      case 'financial':
        return 'primary'
      case 'loan':
        return 'success'
      case 'fine':
        return 'warning'
      case 'exemption':
        return 'secondary'
      case 'joining_fee':
        return 'info'
      case 'membership_rules':
        return 'error'
      default:
        return 'default'
    }
  }

  const expectedSettingNames = [
    'MEETING_ABSENT_FINE_VALUE',
    'PAID_FREE_ANNUAL_FEE',
    'MEMBERSHIP_EXEMPT_STATUSES',
    'MEETING_EXEMPT_STATUSES',
    'COMMON_WORK_EXEMPT_STATUSES',
    'FUNERAL_ASSIGNMENT_EXEMPT_STATUSES',
    'FUNERAL_ATTENDANCE_EXEMPT_STATUSES',
    'COLLECTION_EXEMPT_STATUSES',
    'EXTRA_DONATION_EXEMPT_STATUSES',
    'NEW_MEMBERSHIP_CATEGORY_1',
    'NEW_MEMBERSHIP_CATEGORY_2',
    'NEW_MEMBERSHIP_CATEGORY_3',
    'SUSPEND_CONSECUTIVE_MEETING_ABSENTS',
    'TERMINATE_ADDITIONAL_MEETING_ABSENTS',
    'SUSPEND_ARREARS_MONTHLY_MULTIPLIER',
    'JOINING_FEE_GRACE_MEETINGS',
    'LOAN_MONTHLY_INTEREST_RATE',
    'LOAN_PENALTY_INTEREST_RATE',
    'LOAN_SUSPEND_BORROWER_MONTHS',
    'LOAN_SUSPEND_GUARANTOR_MONTHS',
    'LOAN_MAX_DURATION_MONTHS',
    'LOAN_OVERDUE_BAN_MONTHS',
    'LOAN_MAX_GUARANTEES_PER_MEMBER',
    'REGULAR_FUNERAL_BENEFIT_PAYMENT',
    'FUNERAL_BENEFIT_COCONUTS',
    'FUNERAL_BENEFIT_RICE_KG',
    'FUNERAL_STORE_KEEPER_CHARGE',
    'FUNERAL_SPEAKER_OPERATOR_CHARGE',
    'FUNERAL_SPEAKER_HIRE_CHARGE',
  ]
  const hasMissingDefaultSettings = expectedSettingNames.some(
    (name) => !settings.some((s) => s.settingName === name)
  )

  const EXEMPTION_DISPLAY_ORDER = [
    'MEMBERSHIP_EXEMPT_STATUSES',
    'EXTRA_DONATION_EXEMPT_STATUSES',
    'COLLECTION_EXEMPT_STATUSES',
    'MEETING_EXEMPT_STATUSES',
    'COMMON_WORK_EXEMPT_STATUSES',
    'FUNERAL_ASSIGNMENT_EXEMPT_STATUSES',
    'FUNERAL_ATTENDANCE_EXEMPT_STATUSES',
  ]
  const LOAN_SETTING_DISPLAY_ORDER = [
    'LOAN_MONTHLY_INTEREST_RATE',
    'LOAN_PENALTY_INTEREST_RATE',
    'LOAN_MAX_DURATION_MONTHS',
    'LOAN_OVERDUE_BAN_MONTHS',
    'LOAN_SUSPEND_BORROWER_MONTHS',
    'LOAN_SUSPEND_GUARANTOR_MONTHS',
    'LOAN_MAX_GUARANTEES_PER_MEMBER',
  ]
  const MEMBERSHIP_RULE_DISPLAY_ORDER = [
    'SUSPEND_CONSECUTIVE_MEETING_ABSENTS',
    'TERMINATE_ADDITIONAL_MEETING_ABSENTS',
    'SUSPEND_ARREARS_MONTHLY_MULTIPLIER',
    'JOINING_FEE_GRACE_MEETINGS',
  ]

  const groupedSettings = settings.reduce((acc, setting) => {
    if (!acc[setting.settingType]) {
      acc[setting.settingType] = []
    }
    acc[setting.settingType].push(setting)
    return acc
  }, {})

  if (groupedSettings.loan) {
    groupedSettings.loan.sort((a, b) => {
      const idxA = LOAN_SETTING_DISPLAY_ORDER.indexOf(a.settingName)
      const idxB = LOAN_SETTING_DISPLAY_ORDER.indexOf(b.settingName)
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
    })
  }
  if (groupedSettings.exemption) {
    groupedSettings.exemption.sort((a, b) => {
      const idxA = EXEMPTION_DISPLAY_ORDER.indexOf(a.settingName)
      const idxB = EXEMPTION_DISPLAY_ORDER.indexOf(b.settingName)
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
    })
  }
  if (groupedSettings.joining_fee) {
    groupedSettings.joining_fee.sort((a, b) => {
      const idxA = JOINING_FEE_SETTING_ORDER.indexOf(a.settingName)
      const idxB = JOINING_FEE_SETTING_ORDER.indexOf(b.settingName)
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
    })
  }
  if (groupedSettings.membership_rules) {
    groupedSettings.membership_rules.sort((a, b) => {
      const idxA = MEMBERSHIP_RULE_DISPLAY_ORDER.indexOf(a.settingName)
      const idxB = MEMBERSHIP_RULE_DISPLAY_ORDER.indexOf(b.settingName)
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB)
    })
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ p: 3, maxWidth: 1400, mx: "auto" }}>
        <Typography variant="h4" component="h1" gutterBottom sx={{ mb: 4, textAlign: "center" }}>
          පද්ධති සැකසුම් කළමනාකරණය
        </Typography>

        {/* Debug Info - Remove in production */}
        {/* {process.env.NODE_ENV === 'development' && (
          <Card sx={{ mb: 2, backgroundColor: '#f5f5f5' }}>
            <CardContent>
              <Typography variant="body2">
                <strong>Debug Info:</strong> Authenticated: {isAuthenticated?.toString()}, Roles: {JSON.stringify(roles)}
              </Typography>
            </CardContent>
          </Card>
        )} */}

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

        {/* Initialize Button (shown when no settings or new default keys are missing) */}
        {(settings.length === 0 || hasMissingDefaultSettings) && !loading && (
          <Card sx={{ mb: 3 }}>
            <CardContent sx={{ textAlign: 'center' }}>
              <Typography variant="h6" gutterBottom>
                {settings.length === 0 ? "සැකසුම් ආරම්භ කරන්න" : "නව පද්ධති සැකසුම් එක් කරන්න"}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {settings.length === 0
                  ? "පද්ධතිය සඳහා මූලික සැකසුම් ආරම්භ කරන්න"
                  : "නව මූලික සැකසුම් (ණය අසාදු ලේඛන / සාමාජිකත්ව රීති / නිදහස් කිරීම්) දත්ත ගබඩාවට එක් කරන්න"}
              </Typography>
              <Button
                variant="contained"
                onClick={handleInitializeSettings}
                disabled={loading}
                startIcon={<SettingsIcon />}
              >
                {settings.length === 0 ? "මූලික සැකසුම් ආරම්භ කරන්න" : "නව මූලික සැකසුම් එක් කරන්න"}
              </Button>
            </CardContent>
          </Card>
        )}

        {loading && settings.length === 0 && (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {/* Settings by Type (Collapsible Sections) */}
        {Object.entries(groupedSettings)
          .sort(([a], [b]) => {
            const order = ['financial', 'loan', 'exemption', 'fine', 'joining_fee', 'membership_rules', 'general']
            const ia = order.indexOf(a)
            const ib = order.indexOf(b)
            return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
          })
          .map(([type, typeSettings]) => (
          <Accordion key={type} defaultExpanded={false} sx={{ mb: 2, borderRadius: 1, '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box sx={{ display: 'flex', alignItems: 'center', width: '100%', pr: 1 }}>
                {getTypeIcon(type)}
                <Typography variant="h6" sx={{ ml: 1, flexGrow: 1 }}>
                  {type === 'financial' ? 'මූල්‍ය සැකසුම්' : 
                   type === 'loan' ? 'ණය සැකසුම්' :
                   type === 'fine' ? 'දඩ සැකසුම්' :
                   type === 'exemption' ? 'සාමාජික තත්ත්ව නිදහස් කිරීම්' :
                   type === 'joining_fee' ? 'නව සාමාජිකත්ව ඇතුලත් වීමේ ගාස්තු' :
                   type === 'membership_rules' ? 'සාමාජිකත්ව අත්හිටුවීම් සහ අහෝසි කිරීම් සැකසුම්' : 'සාමාන්‍ය සැකසුම්'}
                </Typography>
                <Chip
                  label={`${typeSettings.length}`}
                  color={getTypeColor(type)}
                  size="small"
                  variant="outlined"
                />
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <Grid container spacing={2}>
                {typeSettings.map((setting) => (
                  <Grid item xs={12} md={6} key={setting._id}>
                    <Card variant="outlined">
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                          <Box sx={{ flex: 1 }}>
                            <Typography variant="h6" component="div">
                              {setting.description}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {setting.settingName}
                            </Typography>
                          </Box>
                          <Chip 
                            label={getTypeColor(setting.settingType)} 
                            color={getTypeColor(setting.settingType)}
                            size="small"
                          />
                        </Box>
                        
                        {setting.settingType === 'exemption' ? (
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
                            {Array.isArray(setting.settingValue) && setting.settingValue.length > 0 ? (
                              setting.settingValue.map((statusKey) => (
                                <Chip
                                  key={statusKey}
                                  label={EXEMPTION_STATUS_LABELS[statusKey] || statusKey}
                                  color="secondary"
                                  variant="outlined"
                                  size="small"
                                />
                              ))
                            ) : (
                              <Typography variant="body2" color="text.secondary">
                                කිසිදු තත්ත්වයක් නිදහස් නැත
                              </Typography>
                            )}
                          </Box>
                        ) : setting.settingType === 'joining_fee' ? (
                          <Box sx={{ mb: 2, p: 1.5, backgroundColor: '#e3f2fd', borderRadius: 1 }}>
                            {formatJoiningFeeSettingSummary(
                              setting.settingName,
                              setting.settingValue,
                              activeMonthlyMembershipRate
                            ).map((line, i) => (
                              <Typography key={i} variant="body2" sx={{ color: '#0d47a1', fontWeight: 500, mb: 0.4 }}>
                                • {line}
                              </Typography>
                            ))}
                          </Box>
                        ) : (
                          <Typography variant="h5" color="primary" sx={{ mb: 2 }}>
                            {formatValue(setting.settingValue, setting.settingType, setting.settingName)}
                          </Typography>
                        )}
                        
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                          අවසන් වරට යාවත්කාලීන: {formatDate(setting.lastUpdateDate)}
                        </Typography>
                        
                        {/* Show latest update info instead of just updatedBy */}
                        {setting.updateHistory && setting.updateHistory.length > 0 ? (
                          <Box sx={{ mb: 2, p: 1, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
                            <Typography variant="body2" color="text.secondary">
                              <strong>අවසන් වෙනස:</strong>
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {formatValue(setting.updateHistory[setting.updateHistory.length - 1].previousValue, setting.settingType, setting.settingName)} → {formatValue(setting.updateHistory[setting.updateHistory.length - 1].newValue, setting.settingType, setting.settingName)}
                            </Typography>
                            {setting.updateHistory[setting.updateHistory.length - 1].updateReason && (
                              <Typography variant="body2" color="text.secondary">
                                හේතුව: {setting.updateHistory[setting.updateHistory.length - 1].updateReason}
                              </Typography>
                            )}
                            <Typography variant="body2" color="text.secondary">
                              වෙනස් කිරීම් ගණන: {setting.updateHistory.length}
                            </Typography>
                          </Box>
                        ) : (
                          <Box sx={{ mb: 2, p: 1, backgroundColor: '#e8f5e8', borderRadius: 1 }}>
                            <Typography variant="body2" color="text.secondary">
                              <strong>මූලික සැකසුම:</strong> තවම වෙනස් කර නොමැත
                            </Typography>
                          </Box>
                        )}
                        
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<EditIcon />}
                            onClick={() => handleEditClick(setting)}
                          >
                            සංස්කරණය
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<HistoryIcon />}
                            onClick={() => handleHistoryClick(setting)}
                          >
                            ඉතිහාසය
                          </Button>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </AccordionDetails>
          </Accordion>
        ))}

        {/* Edit Dialog */}
        <Dialog open={editDialog} onClose={() => setEditDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle>සැකසුම සංස්කරණය</DialogTitle>
          <DialogContent>
            {currentSetting && (
              <Box sx={{ pt: 1 }}>
                <Typography variant="body1" sx={{ mb: 2 }}>
                  <strong>{currentSetting.description}</strong>
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  වර්තමාන අගය: {formatValue(currentSetting.settingValue, currentSetting.settingType, currentSetting.settingName)}
                </Typography>
                
                {currentSetting.settingType === 'exemption' ? (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      නිදහස් කළ යුතු සාමාජික තත්ත්ව තෝරන්න:
                    </Typography>
                    <Grid container spacing={0.5}>
                      {[...EXEMPTION_STATUS_OPTIONS, ...OFFICER_EXEMPTION_OPTIONS].map((opt) => (
                        <Grid item xs={12} sm={6} key={opt.value}>
                          <FormControlLabel
                            control={
                              <Checkbox
                                checked={Array.isArray(editValue) && editValue.includes(opt.value)}
                                onChange={() => handleToggleExemptionStatus(opt.value)}
                              />
                            }
                            label={opt.label}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </Box>
                ) : currentSetting.settingType === 'joining_fee' ? (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                      වර්තමාන මාසික සාමාජික ගාස්තුව: රු. {activeMonthlyMembershipRate.toLocaleString()} (වාර්ෂික: රු. {(activeMonthlyMembershipRate * 12).toLocaleString()})
                    </Typography>
                    <Grid container spacing={1.5}>
                      {(JOINING_FEE_FIELD_LABELS[currentSetting.settingName] || []).map((field) => (
                        <Grid item xs={12} sm={6} key={field.key}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label={field.label}
                            inputProps={{ min: 0 }}
                            value={editValue?.[field.key] ?? ''}
                            onChange={(e) => handleJoiningFeeFieldChange(field.key, e.target.value)}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </Box>
                ) : (
                  <TextField
                    fullWidth
                    label="නව අගය"
                    type="number"
                    inputProps={
                      LOAN_RATE_SETTING_NAMES.includes(currentSetting.settingName)
                        ? { min: 0, max: 100, step: 'any' }
                        : ['FUNERAL_BENEFIT_COCONUTS', 'FUNERAL_BENEFIT_RICE_KG'].includes(currentSetting.settingName)
                          ? { min: 0, step: 'any' }
                          : (currentSetting.settingType === 'membership_rules' || currentSetting.settingType === 'loan')
                            ? { min: 1, step: 1 }
                            : undefined
                    }
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    sx={{ mb: 2 }}
                    InputProps={{
                      startAdornment: (currentSetting.settingType === 'financial' || currentSetting.settingType === 'fine') ? 'රු. ' : undefined,
                      endAdornment: LOAN_RATE_SETTING_NAMES.includes(currentSetting.settingName)
                        ? '%'
                        : currentSetting.settingName === 'FUNERAL_BENEFIT_COCONUTS'
                          ? 'ගෙඩි'
                          : currentSetting.settingName === 'FUNERAL_BENEFIT_RICE_KG'
                            ? 'kg'
                            : undefined,
                    }}
                  />
                )}
                
                <TextField
                  fullWidth
                  label="වෙනස් කිරීමට හේතුව (අතිරේක)"
                  multiline
                  rows={3}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditDialog(false)}>අවලංගු කරන්න</Button>
            <Button 
              onClick={handleSaveEdit} 
              variant="contained"
              disabled={
                saving ||
                (currentSetting?.settingType !== 'exemption' &&
                  currentSetting?.settingType !== 'joining_fee' &&
                  (editValue === '' || editValue === null || editValue === undefined)) ||
                (currentSetting?.settingType === 'exemption'
                  ? JSON.stringify([...(Array.isArray(editValue) ? editValue : [])].sort()) ===
                    JSON.stringify([...(Array.isArray(initialEditValue) ? initialEditValue : [])].sort())
                  : currentSetting?.settingType === 'joining_fee'
                    ? JSON.stringify(editValue || {}) === JSON.stringify(initialEditValue || {})
                    : String(editValue).trim() === String(initialEditValue).trim())
              }
            >
              {saving ? <CircularProgress size={20} /> : "සුරකින්න"}
            </Button>
          </DialogActions>
        </Dialog>

        {/* History Dialog */}
        <Dialog open={historyDialog} onClose={() => setHistoryDialog(false)} maxWidth="md" fullWidth>
          <DialogTitle>සැකසුම් ඉතිහාසය</DialogTitle>
          <DialogContent>
            {historySetting && (
              <Box sx={{ pt: 1 }}>
                <Typography variant="h6" sx={{ mb: 2 }}>
                  {historySetting.description}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  වර්තමාන අගය: {formatValue(historySetting.settingValue, historySetting.settingType, historySetting.settingName)}
                </Typography>
                
                {historySetting.updateHistory && historySetting.updateHistory.length > 0 ? (
                  <TableContainer component={Paper}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>දිනය</TableCell>
                          <TableCell>පෙර අගය</TableCell>
                          <TableCell>නව අගය</TableCell>
                          <TableCell>හේතුව</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {historySetting.updateHistory.map((history, index) => (
                          <TableRow key={index}>
                            <TableCell>{formatDate(history.updateDate)}</TableCell>
                            <TableCell>{formatValue(history.previousValue, historySetting.settingType, historySetting.settingName)}</TableCell>
                            <TableCell>{formatValue(history.newValue, historySetting.settingType, historySetting.settingName)}</TableCell>
                            <TableCell>{history.updateReason || '-'}</TableCell>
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
          <DialogActions>
            <Button onClick={() => setHistoryDialog(false)}>වසන්න</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Layout>
  )
}
