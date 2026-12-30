import React, { useState, useEffect, useCallback, useMemo } from "react"
import { navigate } from "gatsby"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid2,
  IconButton,
  InputLabel,
  LinearProgress,
  ListSubheader,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material"
import {
  AccountBalance as BankIcon,
  AccountBalanceWallet as WalletIcon,
  Assessment as AssessmentIcon,
  Close as CloseIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  FormatListBulleted as ListIcon,
  History as HistoryIcon,
  KeyboardArrowDown as ExpandMoreIcon,
  KeyboardArrowUp as ExpandLessIcon,
  Payments as CashIcon,
  Print as PrintIcon,
  Refresh as RefreshIcon,
  Save as SaveIcon,
  Summarize as SummarizeIcon,
  SwapVert as FlowIcon,
  TrendingDown as TrendingDownIcon,
  TrendingUp as TrendingUpIcon,
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns"

import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import api from "../../utils/api"
import { groupByYear } from "../../utils/groupByYear"

const baseUrl = process.env.GATSBY_API_BASE_URL

const formatCurrency = (amount) => {
  const num = Number(amount || 0)
  return `රු. ${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

const formatAmount = (amount) => {
  const num = Number(amount || 0)
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

const formatDate = (dateInput) => {
  if (!dateInput) return "-"
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) return String(dateInput)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}/${m}/${day}`
}

const toDateKey = (dateInput) => {
  if (!dateInput) return ""
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ""
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

const summarizeByCategory = (items = []) => {
  const map = new Map()
  items.forEach((item) => {
    const category = item.category || "වෙනත්"
    if (!map.has(category)) {
      map.set(category, { category, count: 0, amount: 0 })
    }
    const entry = map.get(category)
    entry.count += 1
    entry.amount += Number(item.amount || 0)
  })
  return Array.from(map.values()).sort(
    (a, b) => b.amount - a.amount || b.count - a.count
  )
}

const getIncomeColor = (category = "") => {
  if (category === "සාමාජික ගාස්තු" || category === "දඩ මුදල්") return "info"
  if (category.includes("කුලිය")) return "primary"
  if (category.includes("බැංකු") || category === "අවමංගල්‍යයක් සඳහා අතිරේක ආධාර")
    return "success"
  if (category.includes("පරිත්‍යාග") || category === "රජයේ ආධාර")
    return "secondary"
  return "default"
}

const getExpenseColor = (category = "") => {
  const memberBenefitCategories = [
    "මරණ ප්‍රතිලාභ ගෙවීම්",
    "ක්ෂණික ප්‍රතිලාභ ගෙවීම්",
    "මළවුන් රැගෙන යාමේ ගාස්තු",
    "ද්‍රව්‍ය ආධාර හිග",
    "කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්",
  ]
  if (
    memberBenefitCategories.includes(category) ||
    category.includes("ප්‍රතිලාභ") ||
    category.includes("ආධාර")
  ) {
    return "error"
  }
  if (category.includes("කම්කරු") || category.includes("සේවා")) return "warning"
  if (category.includes("කාර්යාල") || category.includes("සභා")) return "info"
  if (category.includes("බැංකු") || category === "විදුලි බිල්පත්")
    return "success"
  return "default"
}

export default function MonthlyReport() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [savingBalance, setSavingBalance] = useState(false)
  const [reportData, setReportData] = useState(null)
  const [printMode, setPrintMode] = useState("full") // 'full' or 'summary'
  const [screenTableMode, setScreenTableMode] = useState("summary") // 'summary' or 'detailed'

  // View mode state - auditors (without treasurer) can only view saved reports
  const [viewMode, setViewMode] = useState("new") // 'new' or 'saved'
  const [savedReports, setSavedReports] = useState([])
  const [selectedSavedReport, setSelectedSavedReport] = useState("")
  const [loadingSavedReports, setLoadingSavedReports] = useState(false)
  const [deletingReport, setDeletingReport] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [updatingReport, setUpdatingReport] = useState(false)
  const [editDatesDialog, setEditDatesDialog] = useState({
    open: false,
    startDate: null,
    endDate: null,
    initialStartKey: "",
    initialEndKey: "",
  })
  const [expandedYears, setExpandedYears] = useState(
    () => new Set([String(new Date().getFullYear())])
  )

  const formatSavedReportLabel = (report) =>
    report.periodStartDate
      ? `${formatDate(report.periodStartDate)} – ${formatDate(
          report.periodEndDate
        )} (අත ඉතිරි: ${formatCurrency(report.endingCashOnHand || 0)})`
      : `${formatDate(report.periodEndDate)} (අත ඉතිරි: ${formatCurrency(
          report.endingCashOnHand || 0
        )}) [සීමිත දත්ත]`

  const groupedSavedReports = useMemo(
    () => groupByYear(savedReports, (report) => report?.periodEndDate),
    [savedReports]
  )

  useEffect(() => {
    if (groupedSavedReports.length === 0) return
    const hasMatch = groupedSavedReports.some(([yr]) =>
      expandedYears.has(String(yr))
    )
    if (!hasMatch) {
      setExpandedYears(new Set([String(groupedSavedReports[0][0])]))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupedSavedReports])

  const toggleYear = (year) => {
    const yearKey = String(year)
    setExpandedYears((prev) => {
      const next = new Set(prev)
      if (next.has(yearKey)) {
        next.delete(yearKey)
      } else {
        next.add(yearKey)
      }
      return next
    })
  }

  // Notification state
  const [notification, setNotification] = useState({
    open: false,
    message: "",
    severity: "info",
  })

  // Date range filters
  const [startDate, setStartDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  )
  const [endDate, setEndDate] = useState(() => new Date())
  const [activePreset, setActivePreset] = useState("this-month")
  const [lastFetchedPeriod, setLastFetchedPeriod] = useState(null)

  const isTreasurer = roles.includes("treasurer")
  const canView =
    roles.includes("treasurer") ||
    roles.includes("auditor") ||
    roles.includes("chairman") ||
    roles.includes("super-admin") ||
    roles.includes("secretary") ||
    roles.includes("vice-chairman")

  const showNotification = useCallback((message, severity = "info") => {
    setNotification({ open: true, message, severity })
  }, [])

  const handleCloseNotification = (_, reason) => {
    if (reason === "clickaway") return
    setNotification((prev) => ({ ...prev, open: false }))
  }

  const handleAuthStateChange = ({ isAuthenticated: auth, roles: userRoles }) => {
    const safeRoles = userRoles || []
    setIsAuthenticated(auth)
    setRoles(safeRoles)
    if (!auth) {
      navigate("/login/user-login")
    } else if (
      !safeRoles.includes("treasurer") &&
      !safeRoles.includes("auditor") &&
      !safeRoles.includes("chairman") &&
      !safeRoles.includes("super-admin") &&
      !safeRoles.includes("secretary") &&
      !safeRoles.includes("vice-chairman")
    ) {
      showNotification(
        "ඔබට මෙම පිටුව බැලීමට අවසර නැත. භාණ්ඩාගාරික, ගණකාධිකාරී හෝ සභාපතිවරුන්ට පමණක් මෙම තොරතුරු ප්‍රවේශ විය හැක.",
        "error"
      )
    }
    if (
      !safeRoles.includes("treasurer") &&
      (safeRoles.includes("auditor") ||
        safeRoles.includes("chairman") ||
        safeRoles.includes("super-admin") ||
        safeRoles.includes("secretary") ||
        safeRoles.includes("vice-chairman"))
    ) {
      setViewMode("saved")
    }
  }

  // Fetch saved reports when switching to saved mode
  const fetchSavedReports = useCallback(async () => {
    if (!isAuthenticated || !canView) return []

    setLoadingSavedReports(true)
    try {
      const response = await api.get(`${baseUrl}/period-balance/all-balances`)
      if (response.data.success) {
        const list = response.data.balances || []
        setSavedReports(list)
        return list
      } else {
        showNotification("සුරකින ලද වාර්තා ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
        return []
      }
    } catch (error) {
      console.error("Error fetching saved reports:", error)
      showNotification("සුරකින ලද වාර්තා ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
      return []
    } finally {
      setLoadingSavedReports(false)
    }
  }, [isAuthenticated, canView, showNotification])

  useEffect(() => {
    if (
      isAuthenticated &&
      (roles.includes("auditor") ||
        roles.includes("chairman") ||
        roles.includes("super-admin") ||
        roles.includes("secretary") ||
        roles.includes("vice-chairman")) &&
      !roles.includes("treasurer") &&
      viewMode === "saved"
    ) {
      fetchSavedReports()
    }
  }, [isAuthenticated, roles, viewMode, fetchSavedReports])

  // Load a saved report and regenerate full details
  const loadSavedReport = async (savedReportId, reportsListOverride = null) => {
    if (!savedReportId) {
      setReportData(null)
      return
    }

    setLoading(true)
    try {
      const listToSearch = Array.isArray(reportsListOverride)
        ? reportsListOverride
        : savedReports
      const selectedReport = listToSearch.find(
        (report) => report._id === savedReportId
      )
      if (!selectedReport) {
        showNotification("තෝරාගත් වාර්තාව සොයා ගැනීමට නොහැකි විය", "error")
        return
      }

      if (!selectedReport.periodStartDate) {
        showNotification(
          "මෙම වාර්තාවට කාල සීමාවේ ආරම්භක දිනය නොමැත. සම්පූර්ණ විස්තර ලබා ගත නොහැක.",
          "warning"
        )

        setReportData({
          period: {
            startDate: new Date(selectedReport.createdAt),
            endDate: new Date(selectedReport.periodEndDate),
          },
          incomes: [],
          expenses: [],
          totals: {
            totalIncome: selectedReport.totalIncome || 0,
            totalExpense: selectedReport.totalExpense || 0,
            netCashFlow: selectedReport.netCashFlow || 0,
            currentCashOnHand: selectedReport.endingCashOnHand || 0,
            currentBankDeposit: selectedReport.endingBankDeposit || 0,
            periodStartCashOnHand: 0,
            periodStartBankDeposit: 0,
            periodBankDeposits: 0,
            periodBankWithdrawals: 0,
          },
          isSavedReport: true,
        })
        return
      }

      const savedStartDate = new Date(selectedReport.periodStartDate)
      const savedEndDate = new Date(selectedReport.periodEndDate)

      const [incomesResponse, expensesResponse, lastBalanceResponse] =
        await Promise.all([
          api.get(`${baseUrl}/account/incomes`, {
            params: {
              startDate: savedStartDate.toISOString(),
              endDate: savedEndDate.toISOString(),
            },
          }),
          api.get(`${baseUrl}/account/expenses/all`, {
            params: {
              startDate: savedStartDate.toISOString(),
              endDate: savedEndDate.toISOString(),
            },
          }),
          api
            .get(`${baseUrl}/period-balance/last-balance`, {
              params: {
                beforeDate: savedStartDate.toISOString(),
              },
            })
            .catch((balanceError) => {
              console.warn(
                "Failed to fetch last balance for saved report, using initial values:",
                balanceError.message
              )
              const initialCashOnHand = parseFloat(
                process.env.GATSBY_INITIAL_CASH_ON_HAND || 0
              )
              const initialBankDeposit = parseFloat(
                process.env.GATSBY_INITIAL_BANK_DEPOSIT || 0
              )

              return {
                data: {
                  success: true,
                  balance: {
                    endingCashOnHand: initialCashOnHand,
                    endingBankDeposit: initialBankDeposit,
                    periodEndDate: new Date("2024-12-31"),
                    isInitial: true,
                  },
                },
              }
            }),
        ])

      if (
        incomesResponse.data.success &&
        expensesResponse.data.success &&
        lastBalanceResponse.data.success
      ) {
        const incomes = incomesResponse.data.incomes || []
        const expenses = expensesResponse.data.expenses || []
        const lastBalance = lastBalanceResponse.data.balance

        const periodStartCashOnHand = lastBalance.endingCashOnHand
        const periodStartBankDeposit = lastBalance.endingBankDeposit

        const periodBankDeposits = expenses
          .filter((expense) => expense.category === "බැංකු තැන්පතු")
          .reduce((sum, expense) => sum + Number(expense.amount || 0), 0)

        const periodBankWithdrawals = incomes
          .filter((income) => income.category === "බැංකු මුදල් ආපසු ගැනීම")
          .reduce((sum, income) => sum + Number(income.amount || 0), 0)

        const totalIncome = incomesResponse.data.totalAmount || 0
        const totalExpense = expensesResponse.data.totalAmount || 0
        const netCashFlow = totalIncome - totalExpense

        const currentBankDeposit =
          periodStartBankDeposit + periodBankDeposits - periodBankWithdrawals
        const currentCashOnHand = periodStartCashOnHand + netCashFlow

        setReportData({
          period: { startDate: savedStartDate, endDate: savedEndDate },
          incomes,
          expenses,
          totals: {
            totalIncome,
            totalExpense,
            netCashFlow,
            periodBankDeposits,
            periodBankWithdrawals,
            currentCashOnHand,
            currentBankDeposit,
            periodStartCashOnHand,
            periodStartBankDeposit,
          },
          isRegeneratedFromSaved: true,
          savedSnapshot: {
            _id: selectedReport._id,
            periodStartDate: selectedReport.periodStartDate,
            periodEndDate: selectedReport.periodEndDate,
            totalIncome: Number(selectedReport.totalIncome || 0),
            totalExpense: Number(selectedReport.totalExpense || 0),
            netCashFlow: Number(selectedReport.netCashFlow || 0),
            endingCashOnHand: Number(selectedReport.endingCashOnHand || 0),
            endingBankDeposit: Number(selectedReport.endingBankDeposit || 0),
          },
        })
        showNotification(
          "සුරකින ලද වාර්තාව සම්පූර්ණ විස්තර සහිතව සාර්ථකව පූරණය විය",
          "success"
        )
      } else {
        showNotification("සුරකින ලද වාර්තාව පූරණය කිරීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      console.error("Error loading saved report:", error)
      showNotification("සුරකින ලද වාර්තාව පූරණය කිරීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setLoading(false)
    }
  }

  const handleViewModeChange = (_, newMode) => {
    if (!newMode || newMode === viewMode) return
    setViewMode(newMode)
    setReportData(null)
    setLastFetchedPeriod(null)
    setSelectedSavedReport("")

    if (newMode === "saved") {
      fetchSavedReports()
    }
  }

  const fetchReportData = useCallback(
    async (overrideStart = startDate, overrideEnd = endDate) => {
      if (!overrideStart || !overrideEnd) {
        showNotification("කරුණාකර දින පරාසය තෝරන්න", "warning")
        return
      }

      const startKey = toDateKey(overrideStart)
      const endKey = toDateKey(overrideEnd)
      if (!startKey || !endKey) {
        showNotification("වලංගු දින පරාසයක් තෝරන්න", "warning")
        return
      }

      setLoading(true)
      try {
        const incomesResponse = await api.get(`${baseUrl}/account/incomes`, {
          params: { startDate: startKey, endDate: endKey },
        })

        const expensesResponse = await api.get(
          `${baseUrl}/account/expenses/all`,
          {
            params: { startDate: startKey, endDate: endKey },
          }
        )

        let lastBalanceResponse
        try {
          lastBalanceResponse = await api.get(
            `${baseUrl}/period-balance/last-balance`,
            {
              params: { beforeDate: startKey },
              timeout: 10000,
            }
          )
        } catch (balanceError) {
          console.warn(
            "Failed to fetch last balance, using initial values from environment:",
            balanceError.message
          )
          const initialCashOnHand = parseFloat(
            process.env.GATSBY_INITIAL_CASH_ON_HAND || 0
          )
          const initialBankDeposit = parseFloat(
            process.env.GATSBY_INITIAL_BANK_DEPOSIT || 0
          )
          lastBalanceResponse = {
            data: {
              success: true,
              balance: {
                endingCashOnHand: initialCashOnHand,
                endingBankDeposit: initialBankDeposit,
                periodEndDate: new Date("2024-12-31"),
                isInitial: true,
              },
            },
          }
        }

        if (
          incomesResponse.data.success &&
          expensesResponse.data.success &&
          lastBalanceResponse.data.success
        ) {
          const incomes = incomesResponse.data.incomes || []
          const expenses = expensesResponse.data.expenses || []
          const lastBalance = lastBalanceResponse.data.balance

          const periodStartCashOnHand = lastBalance.endingCashOnHand
          const periodStartBankDeposit = lastBalance.endingBankDeposit

          const periodBankDeposits = expenses
            .filter((expense) => expense.category === "බැංකු තැන්පතු")
            .reduce((sum, expense) => sum + Number(expense.amount || 0), 0)

          const periodBankWithdrawals = incomes
            .filter((income) => income.category === "බැංකු මුදල් ආපසු ගැනීම")
            .reduce((sum, income) => sum + Number(income.amount || 0), 0)

          const totalIncome = incomesResponse.data.totalAmount || 0
          const totalExpense = expensesResponse.data.totalAmount || 0
          const netCashFlow = totalIncome - totalExpense

          const currentBankDeposit =
            periodStartBankDeposit + periodBankDeposits - periodBankWithdrawals
          const currentCashOnHand = periodStartCashOnHand + netCashFlow

          setReportData({
            period: { startDate: overrideStart, endDate: overrideEnd },
            incomes,
            expenses,
            totals: {
              totalIncome,
              totalExpense,
              netCashFlow,
              periodBankDeposits,
              periodBankWithdrawals,
              currentCashOnHand,
              currentBankDeposit,
              periodStartCashOnHand,
              periodStartBankDeposit,
            },
          })
          setLastFetchedPeriod({ startKey, endKey })
        } else {
          showNotification("API ප්‍රතිචාරවල දෝෂයක් සිදුවිය", "error")
        }
      } catch (error) {
        console.error("Error fetching report data:", error)
        showNotification(
          `වාර්තා දත්ත ලබා ගැනීමේදී දෝෂයක් සිදුවිය: ${
            error.response?.data?.message || error.message
          }`,
          "error"
        )
      } finally {
        setLoading(false)
      }
    },
    [startDate, endDate, showNotification]
  )

  const applyPreset = (preset) => {
    const now = new Date()
    let nextStart
    let nextEnd
    if (preset === "this-month") {
      nextStart = new Date(now.getFullYear(), now.getMonth(), 1)
      nextEnd = now
    } else if (preset === "last-month") {
      nextStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      nextEnd = new Date(now.getFullYear(), now.getMonth(), 0)
    } else {
      nextStart = new Date(now.getFullYear(), 0, 1)
      nextEnd = now
    }
    setActivePreset(preset)
    setStartDate(nextStart)
    setEndDate(nextEnd)
    setReportData(null)
    fetchReportData(nextStart, nextEnd)
  }

  const handleDateChange = (setter, value) => {
    setActivePreset("")
    setter(value)
    setReportData(null)
  }

  const currentStartKey = toDateKey(startDate)
  const currentEndKey = toDateKey(endDate)
  const hasValidRange = Boolean(currentStartKey && currentEndKey)
  const hasDateChanged =
    !lastFetchedPeriod ||
    lastFetchedPeriod.startKey !== currentStartKey ||
    lastFetchedPeriod.endKey !== currentEndKey

  const triggerPrint = (mode) => {
    setPrintMode(mode)
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.print()
        })
      })
    }
  }

  const handlePrint = () => triggerPrint("full")
  const handleSummaryPrint = () => triggerPrint("summary")

  const handleSaveBalance = async () => {
    if (!reportData) return

    setSavingBalance(true)
    try {
      const dataToSave = {
        periodStartDate: toDateKey(reportData.period.startDate),
        periodEndDate: toDateKey(reportData.period.endDate),
        endingCashOnHand: reportData.totals.currentCashOnHand,
        endingBankDeposit: reportData.totals.currentBankDeposit,
        totalIncome: reportData.totals.totalIncome,
        totalExpense: reportData.totals.totalExpense,
        netCashFlow: reportData.totals.netCashFlow,
      }

      const response = await api.post(
        `${baseUrl}/period-balance/save-balance`,
        dataToSave,
        { timeout: 15000 }
      )

      if (response.data.success) {
        showNotification("කාල සීමාවේ ශේෂය සාර්ථකව සුරකින ලදී!", "success")
        fetchSavedReports()
      } else {
        showNotification("ශේෂය සුරැකීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      console.error("Error saving balance:", error)
      const backendMsg = error.response?.data?.message
      const errorMessage =
        backendMsg ||
        error.response?.data?.error ||
        error.message
      showNotification(
        backendMsg ? backendMsg : `ශේෂය සුරැකීමේදී දෝෂයක් සිදුවිය: ${errorMessage}`,
        error.response?.status === 409 ? "warning" : "error"
      )
    } finally {
      setSavingBalance(false)
    }
  }

  const handleDeleteSavedReport = async () => {
    if (!selectedSavedReport || !isTreasurer) return
    setDeletingReport(true)
    try {
      const response = await api.delete(
        `${baseUrl}/period-balance/${selectedSavedReport}`
      )
      if (response.data?.success) {
        setDeleteDialogOpen(false)
        setSelectedSavedReport("")
        setReportData(null)
        showNotification(
          response.data.message || "සුරකින ලද වාර්තාව සාර්ථකව ඉවත් කරන ලදී",
          "success"
        )
        fetchSavedReports()
      } else {
        showNotification("වාර්තාව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      console.error("Error deleting saved report:", error)
      showNotification(
        error.response?.data?.message || "වාර්තාව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය",
        "error"
      )
    } finally {
      setDeletingReport(false)
    }
  }

  const handleOpenEditDates = () => {
    const selectedReport = savedReports.find(
      (r) => r._id === selectedSavedReport
    )
    if (!selectedReport) return
    const sDate = selectedReport.periodStartDate
      ? new Date(selectedReport.periodStartDate)
      : new Date(selectedReport.periodEndDate)
    const eDate = new Date(selectedReport.periodEndDate)
    setEditDatesDialog({
      open: true,
      startDate: sDate,
      endDate: eDate,
      initialStartKey: toDateKey(sDate),
      initialEndKey: toDateKey(eDate),
    })
  }

  const handleUpdateSavedReport = async ({ startDate, endDate } = {}) => {
    if (!selectedSavedReport || !isTreasurer) return
    const payload = {}
    if (startDate && endDate) {
      const sKey = toDateKey(startDate)
      const eKey = toDateKey(endDate)
      if (!sKey || !eKey || sKey > eKey) {
        showNotification(
          "ආරම්භක දිනය අවසාන දිනයට වඩා පසු දිනයක් විය නොහැක.",
          "error"
        )
        return
      }
      payload.periodStartDate = sKey
      payload.periodEndDate = eKey
    }

    setUpdatingReport(true)
    try {
      const response = await api.put(
        `${baseUrl}/period-balance/${selectedSavedReport}`,
        payload
      )
      if (response.data?.success) {
        setEditDatesDialog((prev) => ({ ...prev, open: false }))
        showNotification(
          response.data.message || "සුරකින ලද වාර්තාව සාර්ථකව යාවත්කාලීන කරන ලදී",
          "success"
        )
        const freshList = await fetchSavedReports()
        await loadSavedReport(selectedSavedReport, freshList)
      } else {
        showNotification("වාර්තාව යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      console.error("Error updating saved report:", error)
      const msg =
        error.response?.data?.message ||
        "වාර්තාව යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය"
      showNotification(msg, error.response?.status === 409 ? "warning" : "error")
    } finally {
      setUpdatingReport(false)
    }
  }

  const savedReportOutOfSync = useMemo(() => {
    if (viewMode !== "saved" || !reportData?.savedSnapshot || !reportData?.totals) {
      return false
    }
    const s = reportData.savedSnapshot
    const t = reportData.totals
    const diff = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) > 0.01
    return (
      diff(s.totalIncome, t.totalIncome) ||
      diff(s.totalExpense, t.totalExpense) ||
      diff(s.netCashFlow, t.netCashFlow) ||
      diff(s.endingCashOnHand, t.currentCashOnHand) ||
      diff(s.endingBankDeposit, t.currentBankDeposit)
    )
  }, [viewMode, reportData])

  const incomeSummaryRows = useMemo(
    () => summarizeByCategory(reportData?.incomes || []),
    [reportData?.incomes]
  )
  const expenseSummaryRows = useMemo(
    () => summarizeByCategory(reportData?.expenses || []),
    [reportData?.expenses]
  )

  if (!isAuthenticated) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Box sx={{ p: 4, textAlign: "center" }}>
          <CircularProgress size={28} sx={{ mb: 1.5 }} />
          <Typography color="text.secondary">පුරනය වන්න...</Typography>
        </Box>
      </Layout>
    )
  }

  if (!canView) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Box sx={{ p: 3, textAlign: "center" }}>
          <Paper
            elevation={0}
            sx={{
              p: 5,
              borderRadius: 3,
              border: "1px solid #fecaca",
              bgcolor: "#fef2f2",
              maxWidth: 600,
              mx: "auto",
            }}
          >
            <Typography
              variant="h5"
              gutterBottom
              sx={{ color: "#dc2626", fontWeight: 700, mb: 1.5 }}
            >
              ප්‍රවේශ අවසරයක් නැත
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
              මාසික වාර්තා බැලීමට ඔබට අවසර නැත. මෙම තොරතුරු භාණ්ඩාගාරික,
              ගණකාධිකාරී හෝ සභාපතිවරුන්ට පමණක් ප්‍රවේශ විය හැක.
            </Typography>
            <Button
              variant="contained"
              onClick={() => navigate("/member/home")}
              sx={{ borderRadius: 2 }}
            >
              මුල් පිටුවට යන්න
            </Button>
          </Paper>
        </Box>
      </Layout>
    )
  }

  const openingCashOnHand = Number(
    reportData?.totals?.periodStartCashOnHand || 0
  )
  const totalIncomeWithOpeningCash =
    Number(reportData?.totals?.totalIncome || 0) + openingCashOnHand
  const totalAssets =
    Number(reportData?.totals?.currentBankDeposit || 0) +
    Number(reportData?.totals?.currentCashOnHand || 0)

  const kpiValueSx = {
    fontWeight: 700,
    lineHeight: 1.2,
    fontSize: { xs: "1.1rem", md: "0.98rem", lg: "1.08rem" },
    whiteSpace: "nowrap",
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section className="report-page-section">
        <Box
          sx={{ maxWidth: 1280, mx: "auto", px: { xs: 1.5, sm: 3 }, py: 3 }}
          className="report-outer-box"
        >
          <Box className="no-print">
            {/* Header Banner */}
            <Paper
              elevation={0}
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 3,
                borderRadius: 3,
                background: "linear-gradient(135deg, #1e3a8a 0%, #3730a3 100%)",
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
                    <AssessmentIcon sx={{ fontSize: 30, color: "#fff" }} />
                  </Avatar>
                  <Box>
                    <Typography
                      variant="h5"
                      sx={{
                        fontWeight: 700,
                        fontSize: { xs: "1.2rem", sm: "1.55rem" },
                      }}
                    >
                      මාසික ආදායම් / වියදම් වාර්තාව
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        opacity: 0.9,
                        mt: 0.3,
                        fontSize: { xs: "0.8rem", sm: "0.9rem" },
                      }}
                    >
                      තෝරාගත් කාල සීමාවේ ආදායම්, වියදම්, බැංකු හා අත ඉතිරි ශේෂ
                      වාර්තාව
                    </Typography>
                  </Box>
                </Box>
                {!isTreasurer && (
                  <Chip
                    label="බැලීමට පමණි (Read-only)"
                    size="small"
                    sx={{
                      bgcolor: "rgba(255,255,255,0.2)",
                      color: "#fff",
                      border: "1px solid rgba(255,255,255,0.45)",
                      fontWeight: 600,
                    }}
                  />
                )}
              </Box>
            </Paper>

            {/* Controls Card */}
            <Card
              elevation={0}
              sx={{
                mb: 3,
                borderRadius: 3,
                border: "1px solid #e2e8f0",
              }}
            >
              <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                {/* Mode Toggle & Quick Presets */}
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
                  <ToggleButtonGroup
                    size="small"
                    color="primary"
                    exclusive
                    value={viewMode}
                    onChange={handleViewModeChange}
                  >
                    <ToggleButton
                      value="new"
                      sx={{ textTransform: "none", fontWeight: 600, px: 1.75 }}
                    >
                      නව වාර්තාවක්
                    </ToggleButton>
                    <ToggleButton
                      value="saved"
                      sx={{ textTransform: "none", fontWeight: 600, px: 1.75 }}
                    >
                      <HistoryIcon fontSize="small" sx={{ mr: 0.75 }} />
                      සුරකින ලද වාර්තා
                    </ToggleButton>
                  </ToggleButtonGroup>

                  {viewMode === "new" && (
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        flexWrap: "wrap",
                      }}
                    >
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ fontWeight: 700, mr: 0.5 }}
                      >
                        ඉක්මන් තේරීම්:
                      </Typography>
                      {[
                        { key: "this-month", label: "මෙම මාසය" },
                        { key: "last-month", label: "පසුගිය මාසය" },
                        { key: "this-year", label: "මෙම වසර" },
                      ].map((p) => (
                        <Chip
                          key={p.key}
                          label={p.label}
                          size="small"
                          clickable
                          color={activePreset === p.key ? "primary" : "default"}
                          variant={
                            activePreset === p.key ? "filled" : "outlined"
                          }
                          onClick={() => applyPreset(p.key)}
                          sx={{ fontWeight: 600 }}
                        />
                      ))}
                    </Box>
                  )}
                </Box>

                <LocalizationProvider dateAdapter={AdapterDateFns}>
                  {viewMode === "new" ? (
                    <Grid2 container spacing={2} alignItems="center">
                      <Grid2 size={{ xs: 12, sm: 6, md: 4 }}>
                        <DatePicker
                          label="ආරම්භක දිනය"
                          value={startDate}
                          onChange={(val) => handleDateChange(setStartDate, val)}
                          format="yyyy/MM/dd"
                          slotProps={{
                            textField: { fullWidth: true, size: "small" },
                          }}
                        />
                      </Grid2>
                      <Grid2 size={{ xs: 12, sm: 6, md: 4 }}>
                        <DatePicker
                          label="අවසාන දිනය"
                          value={endDate}
                          onChange={(val) => handleDateChange(setEndDate, val)}
                          format="yyyy/MM/dd"
                          slotProps={{
                            textField: { fullWidth: true, size: "small" },
                          }}
                        />
                      </Grid2>
                      <Grid2 size={{ xs: 12, sm: 12, md: 4 }}>
                        <Button
                          fullWidth
                          variant="contained"
                          startIcon={
                            loading ? (
                              <CircularProgress size={16} color="inherit" />
                            ) : (
                              <AssessmentIcon />
                            )
                          }
                          onClick={() => fetchReportData()}
                          disabled={loading || !hasValidRange || !hasDateChanged}
                          sx={{
                            height: 40,
                            borderRadius: 2,
                            fontWeight: 700,
                            textTransform: "none",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {loading ? "සකසමින්..." : "වාර්තාව සකසන්න"}
                        </Button>
                      </Grid2>
                    </Grid2>
                  ) : (
                    <Grid2 container spacing={2} alignItems="center">
                      <Grid2 size={{ xs: 12, sm: 8, md: 5 }}>
                        <FormControl
                          fullWidth
                          size="small"
                          sx={{ width: "100%", maxWidth: 460 }}
                        >
                          <InputLabel>සුරකින ලද වාර්තාවක් තෝරන්න</InputLabel>
                          <Select
                            value={selectedSavedReport}
                            label="සුරකින ලද වාර්තාවක් තෝරන්න"
                            onChange={(e) => {
                              setSelectedSavedReport(e.target.value)
                              loadSavedReport(e.target.value)
                            }}
                            disabled={loadingSavedReports}
                            MenuProps={{
                              PaperProps: {
                                sx: {
                                  maxHeight: 420,
                                  maxWidth: 460,
                                },
                              },
                            }}
                          >
                            {groupedSavedReports.flatMap(([year, reports]) => {
                              const yearKey = String(year)
                              const isExpanded = expandedYears.has(yearKey)
                              return [
                                <ListSubheader
                                  key={`year-${yearKey}`}
                                  sx={{
                                    p: 0,
                                    lineHeight: "normal",
                                    bgcolor: "#f1f5f9",
                                    borderBottom: "1px solid #e2e8f0",
                                    zIndex: 2,
                                  }}
                                >
                                  <Box
                                    role="button"
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      toggleYear(yearKey)
                                    }}
                                    sx={{
                                      px: 2,
                                      py: 1,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      userSelect: "none",
                                      color: "primary.main",
                                      "&:hover": { bgcolor: "#e2e8f0" },
                                    }}
                                  >
                                    <span>{`${yearKey} (${reports.length})`}</span>
                                    {isExpanded ? (
                                      <ExpandLessIcon fontSize="small" />
                                    ) : (
                                      <ExpandMoreIcon fontSize="small" />
                                    )}
                                  </Box>
                                </ListSubheader>,
                                ...(isExpanded
                                  ? reports.map((report) => (
                                      <MenuItem
                                        key={report._id}
                                        value={report._id}
                                        sx={{ pl: 3 }}
                                      >
                                        {formatSavedReportLabel(report)}
                                      </MenuItem>
                                    ))
                                  : reports
                                      .filter(
                                        (report) =>
                                          report._id === selectedSavedReport
                                      )
                                      .map((report) => (
                                        <MenuItem
                                          key={report._id}
                                          value={report._id}
                                          sx={{ display: "none" }}
                                        >
                                          {formatSavedReportLabel(report)}
                                        </MenuItem>
                                      ))),
                              ]
                            })}
                          </Select>
                        </FormControl>
                      </Grid2>
                      <Grid2 size={{ xs: 12, sm: 4, md: 2.5 }}>
                        <Button
                          fullWidth
                          variant="contained"
                          startIcon={
                            loadingSavedReports ? (
                              <CircularProgress size={16} color="inherit" />
                            ) : (
                              <RefreshIcon />
                            )
                          }
                          onClick={fetchSavedReports}
                          disabled={loadingSavedReports}
                          sx={{
                            height: 40,
                            borderRadius: 2,
                            fontWeight: 700,
                            textTransform: "none",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {loadingSavedReports ? "පූරණය වේ..." : "යළි පූරණය"}
                        </Button>
                      </Grid2>
                      {isTreasurer && selectedSavedReport && (
                        <>
                          <Grid2 size={{ xs: 6, sm: 4, md: 2.25 }}>
                            <Button
                              fullWidth
                              variant="outlined"
                              color="primary"
                              startIcon={<EditIcon />}
                              onClick={handleOpenEditDates}
                              disabled={updatingReport || deletingReport}
                              sx={{
                                height: 40,
                                borderRadius: 2,
                                fontWeight: 700,
                                textTransform: "none",
                                whiteSpace: "nowrap",
                              }}
                            >
                              දින සංස්කරණය
                            </Button>
                          </Grid2>
                          <Grid2 size={{ xs: 6, sm: 4, md: 2.25 }}>
                            <Button
                              fullWidth
                              variant="outlined"
                              color="error"
                              startIcon={<DeleteIcon />}
                              onClick={() => setDeleteDialogOpen(true)}
                              disabled={deletingReport || updatingReport}
                              sx={{
                                height: 40,
                                borderRadius: 2,
                                fontWeight: 700,
                                textTransform: "none",
                                whiteSpace: "nowrap",
                              }}
                            >
                              ඉවත් කරන්න
                            </Button>
                          </Grid2>
                        </>
                      )}
                    </Grid2>
                  )}
                </LocalizationProvider>

                {/* Action Bar */}
                <Divider sx={{ my: 2 }} />
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    flexWrap: "wrap",
                    gap: 1.5,
                  }}
                >
                  <Button
                    variant="outlined"
                    startIcon={<PrintIcon />}
                    onClick={handlePrint}
                    disabled={!reportData}
                    sx={{
                      height: 38,
                      borderRadius: 2,
                      fontWeight: 600,
                      textTransform: "none",
                    }}
                  >
                    මුද්‍රණය කරන්න
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    startIcon={<PrintIcon />}
                    onClick={handleSummaryPrint}
                    disabled={!reportData}
                    sx={{
                      height: 38,
                      borderRadius: 2,
                      fontWeight: 600,
                      textTransform: "none",
                    }}
                  >
                    සාරාංශය මුද්‍රණය
                  </Button>
                  {isTreasurer && viewMode === "new" && (
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={
                        savingBalance ? (
                          <CircularProgress size={16} color="inherit" />
                        ) : (
                          <SaveIcon />
                        )
                      }
                      onClick={handleSaveBalance}
                      disabled={!reportData || savingBalance}
                      sx={{
                        height: 38,
                        borderRadius: 2,
                        fontWeight: 700,
                        textTransform: "none",
                      }}
                    >
                      {savingBalance ? "සුරකිමින්..." : "ශේෂය සුරකින්න"}
                    </Button>
                  )}
                  {isTreasurer &&
                    viewMode === "saved" &&
                    selectedSavedReport &&
                    reportData &&
                    !reportData.isSavedReport && (
                      <Button
                        variant="contained"
                        color="warning"
                        startIcon={
                          updatingReport ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <SaveIcon />
                          )
                        }
                        onClick={() => handleUpdateSavedReport()}
                        disabled={!savedReportOutOfSync || updatingReport}
                        sx={{
                          height: 38,
                          borderRadius: 2,
                          fontWeight: 700,
                          textTransform: "none",
                        }}
                      >
                        {updatingReport
                          ? "යාවත්කාලීන වේ..."
                          : "ශේෂය යාවත්කාලීන කරන්න"}
                      </Button>
                    )}
                </Box>
              </CardContent>
            </Card>

            {savedReportOutOfSync && reportData?.savedSnapshot && (
              <Alert
                severity="warning"
                sx={{ mb: 2.5, borderRadius: 2 }}
                action={
                  isTreasurer && (
                    <Button
                      color="warning"
                      size="small"
                      variant="contained"
                      onClick={() => handleUpdateSavedReport()}
                      disabled={updatingReport}
                      sx={{ whiteSpace: "nowrap", fontWeight: 700, textTransform: "none" }}
                    >
                      {updatingReport ? "යාවත්කාලීන වේ..." : "දැන් යාවත්කාලීන කරන්න"}
                    </Button>
                  )
                }
              >
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  සුරකින ලද ශේෂය සහ වත්මන් ගනුදෙනු අතර වෙනසක් හමුවී ඇත
                </Typography>
                <Typography variant="caption">
                  සුරැකි ශුද්ධ: {formatCurrency(reportData.savedSnapshot.netCashFlow)} →
                  නව ශුද්ධ: {formatCurrency(reportData.totals.netCashFlow)} | සුරැකි අත ඉතිරි:{" "}
                  {formatCurrency(reportData.savedSnapshot.endingCashOnHand)} → නව:{" "}
                  {formatCurrency(reportData.totals.currentCashOnHand)}
                </Typography>
              </Alert>
            )}

            {loading && <LinearProgress sx={{ mb: 2.5, borderRadius: 1 }} />}

            {!reportData && !loading && (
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
                <AssessmentIcon
                  sx={{ fontSize: 44, color: "#94a3b8", mb: 1 }}
                />
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 600, color: "#334155" }}
                >
                  {viewMode === "new"
                    ? 'දින පරාසය තෝරා "වාර්තාව සකසන්න" බොත්තම ඔබන්න.'
                    : "බැලීමට සුරකින ලද වාර්තාවක් තෝරන්න."}
                </Typography>
              </Paper>
            )}
          </Box>

          {reportData && (
            <>
              {/* Screen View */}
              <Box id="report-content" className="no-print">
                {/* Period Header Strip */}
                <Paper
                  elevation={0}
                  sx={{
                    px: 2.5,
                    py: 1.5,
                    mb: 2.5,
                    borderRadius: 2.5,
                    border: "1px solid #e2e8f0",
                    bgcolor: "#f8fafc",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 1,
                  }}
                >
                  <Typography
                    variant="subtitle1"
                    sx={{ fontWeight: 700, color: "#1e293b" }}
                  >
                    {formatDate(reportData.period.startDate)} සිට{" "}
                    {formatDate(reportData.period.endDate)} දක්වා
                  </Typography>
                  {reportData.isRegeneratedFromSaved && (
                    <Chip
                      label="සුරකින ලද වාර්තාවෙන් නැවත ජනනය කරන ලදී"
                      color="primary"
                      size="small"
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                  )}
                  {reportData.isSavedReport &&
                    !reportData.isRegeneratedFromSaved && (
                      <Chip
                        label="සීමිත දත්ත සහිත සුරකින ලද වාර්තාව"
                        color="warning"
                        size="small"
                        variant="outlined"
                        sx={{ fontWeight: 600 }}
                      />
                    )}
                </Paper>

                {/* 4 KPI Summary Cards */}
                <Grid2 container spacing={2} sx={{ mb: 2.5 }}>
                  <Grid2 size={{ xs: 12, sm: 6, lg: 3 }}>
                    <Card
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border: "1px solid #86efac",
                        bgcolor: "#f0fdf4",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <CardContent
                        sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                      >
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                        >
                          <Avatar
                            sx={{
                              bgcolor: "#16a34a",
                              width: 42,
                              height: 42,
                              flexShrink: 0,
                            }}
                          >
                            <TrendingUpIcon fontSize="small" />
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              sx={{ ...kpiValueSx, color: "#14532d" }}
                            >
                              {formatCurrency(reportData.totals.totalIncome)}
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontSize: "0.82rem",
                                color: "#15803d",
                                lineHeight: 1.25,
                              }}
                            >
                              මුළු ආදායම
                            </Typography>
                          </Box>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid2>

                  <Grid2 size={{ xs: 12, sm: 6, lg: 3 }}>
                    <Card
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border: "1px solid #fda4af",
                        bgcolor: "#fff1f2",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <CardContent
                        sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                      >
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                        >
                          <Avatar
                            sx={{
                              bgcolor: "#e11d48",
                              width: 42,
                              height: 42,
                              flexShrink: 0,
                            }}
                          >
                            <TrendingDownIcon fontSize="small" />
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              sx={{ ...kpiValueSx, color: "#9f1239" }}
                            >
                              {formatCurrency(reportData.totals.totalExpense)}
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontSize: "0.82rem",
                                color: "#be123c",
                                lineHeight: 1.25,
                              }}
                            >
                              මුළු වියදම
                            </Typography>
                          </Box>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid2>

                  <Grid2 size={{ xs: 12, sm: 6, lg: 3 }}>
                    <Card
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border:
                          reportData.totals.netCashFlow >= 0
                            ? "1px solid #86efac"
                            : "1px solid #fda4af",
                        bgcolor:
                          reportData.totals.netCashFlow >= 0
                            ? "#f0fdf4"
                            : "#fff1f2",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <CardContent
                        sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                      >
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                        >
                          <Avatar
                            sx={{
                              bgcolor:
                                reportData.totals.netCashFlow >= 0
                                  ? "#16a34a"
                                  : "#e11d48",
                              width: 42,
                              height: 42,
                              flexShrink: 0,
                            }}
                          >
                            <FlowIcon fontSize="small" />
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              sx={{
                                ...kpiValueSx,
                                color:
                                  reportData.totals.netCashFlow >= 0
                                    ? "#14532d"
                                    : "#9f1239",
                              }}
                            >
                              {formatCurrency(reportData.totals.netCashFlow)}
                            </Typography>
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.75,
                                flexWrap: "wrap",
                                mt: 0.2,
                              }}
                            >
                              <Typography
                                variant="body2"
                                sx={{
                                  fontSize: "0.78rem",
                                  color:
                                    reportData.totals.netCashFlow >= 0
                                      ? "#15803d"
                                      : "#be123c",
                                  lineHeight: 1.2,
                                }}
                              >
                                ශුද්ධ මුදල් ප්‍රවාහය
                              </Typography>
                              <Chip
                                label={
                                  reportData.totals.netCashFlow >= 0
                                    ? "ධනාත්මක"
                                    : "ඍණාත්මක"
                                }
                                size="small"
                                color={
                                  reportData.totals.netCashFlow >= 0
                                    ? "success"
                                    : "error"
                                }
                                variant="outlined"
                                sx={{
                                  height: 18,
                                  fontSize: "0.66rem",
                                  fontWeight: 700,
                                  bgcolor: "#fff",
                                }}
                              />
                            </Box>
                          </Box>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid2>

                  <Grid2 size={{ xs: 12, sm: 6, lg: 3 }}>
                    <Card
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border: "1px solid #c7d2fe",
                        bgcolor: "#eef2ff",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <CardContent
                        sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                      >
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                        >
                          <Avatar
                            sx={{
                              bgcolor: "#4338ca",
                              width: 42,
                              height: 42,
                              flexShrink: 0,
                            }}
                          >
                            <WalletIcon fontSize="small" />
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              sx={{ ...kpiValueSx, color: "#312e81" }}
                            >
                              {formatCurrency(totalAssets)}
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontSize: "0.78rem",
                                color: "#4338ca",
                                lineHeight: 1.25,
                              }}
                            >
                              මුළු වත්කම් (බැංකු + අත ඉතිරි)
                            </Typography>
                          </Box>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid2>
                </Grid2>

                {/* 2 Balance Breakdown Cards */}
                <Grid2 container spacing={2} sx={{ mb: 3 }}>
                  <Grid2 size={{ xs: 12, md: 6 }}>
                    <Card
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border: "1px solid #bfdbfe",
                        height: "100%",
                      }}
                    >
                      <CardContent sx={{ p: 2.5 }}>
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.25,
                            mb: 1.5,
                          }}
                        >
                          <Avatar
                            sx={{
                              bgcolor: "#eff6ff",
                              color: "#1d4ed8",
                              width: 38,
                              height: 38,
                            }}
                          >
                            <BankIcon fontSize="small" />
                          </Avatar>
                          <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 700, color: "#1e3a8a" }}
                          >
                            වර්තමාන බැංකු තැන්පතු
                          </Typography>
                        </Box>
                        {!reportData.isSavedReport ? (
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 0.75,
                              mb: 1.5,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                කාල සීමාව ආරම්භයේ:
                              </Typography>
                              <Typography variant="body2" fontWeight={600}>
                                {formatCurrency(
                                  reportData.totals.periodStartBankDeposit
                                )}
                              </Typography>
                            </Box>
                            <Box
                              sx={{
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                කාල සීමාවේ තැන්පතු:
                              </Typography>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{ color: "#15803d" }}
                              >
                                +
                                {formatCurrency(
                                  reportData.totals.periodBankDeposits
                                )}
                              </Typography>
                            </Box>
                            <Box
                              sx={{
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                කාල සීමාවේ ආපසු ගැනීම්:
                              </Typography>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{ color: "#be123c" }}
                              >
                                -
                                {formatCurrency(
                                  reportData.totals.periodBankWithdrawals
                                )}
                              </Typography>
                            </Box>
                          </Box>
                        ) : (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ mb: 1.5 }}
                          >
                            කාල සීමාව අවසානයේ ශේෂය
                          </Typography>
                        )}
                        <Divider sx={{ mb: 1.5 }} />
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 700, color: "#1e3a8a" }}
                          >
                            අවසාන බැංකු ශේෂය
                          </Typography>
                          <Typography
                            variant="h6"
                            sx={{ fontWeight: 800, color: "#1d4ed8" }}
                          >
                            {formatCurrency(
                              reportData.totals.currentBankDeposit
                            )}
                          </Typography>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid2>

                  <Grid2 size={{ xs: 12, md: 6 }}>
                    <Card
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border:
                          reportData.totals.currentCashOnHand >= 0
                            ? "1px solid #bbf7d0"
                            : "1px solid #fecdd3",
                        height: "100%",
                      }}
                    >
                      <CardContent sx={{ p: 2.5 }}>
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.25,
                            mb: 1.5,
                          }}
                        >
                          <Avatar
                            sx={{
                              bgcolor:
                                reportData.totals.currentCashOnHand >= 0
                                  ? "#f0fdf4"
                                  : "#fff1f2",
                              color:
                                reportData.totals.currentCashOnHand >= 0
                                  ? "#15803d"
                                  : "#be123c",
                              width: 38,
                              height: 38,
                            }}
                          >
                            <CashIcon fontSize="small" />
                          </Avatar>
                          <Typography
                            variant="subtitle1"
                            sx={{
                              fontWeight: 700,
                              color:
                                reportData.totals.currentCashOnHand >= 0
                                  ? "#14532d"
                                  : "#881337",
                            }}
                          >
                            වර්තමාන අත ඉතිරි මුදල
                          </Typography>
                        </Box>
                        {!reportData.isSavedReport ? (
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 0.75,
                              mb: 1.5,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                කාල සීමාව ආරම්භයේ:
                              </Typography>
                              <Typography variant="body2" fontWeight={600}>
                                {formatCurrency(
                                  reportData.totals.periodStartCashOnHand
                                )}
                              </Typography>
                            </Box>
                            <Box
                              sx={{
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                කාල සීමාවේ ශුද්ධ ප්‍රවාහය:
                              </Typography>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{
                                  color:
                                    reportData.totals.netCashFlow >= 0
                                      ? "#15803d"
                                      : "#be123c",
                                }}
                              >
                                {reportData.totals.netCashFlow >= 0 ? "+" : ""}
                                {formatCurrency(reportData.totals.netCashFlow)}
                              </Typography>
                            </Box>
                          </Box>
                        ) : (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ mb: 1.5 }}
                          >
                            කාල සීමාව අවසානයේ ශේෂය
                          </Typography>
                        )}
                        <Divider sx={{ mb: 1.5 }} />
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              color:
                                reportData.totals.currentCashOnHand >= 0
                                  ? "#14532d"
                                  : "#881337",
                            }}
                          >
                            අවසාන අත ඉතිරි ශේෂය
                          </Typography>
                          <Typography
                            variant="h6"
                            sx={{
                              fontWeight: 800,
                              color:
                                reportData.totals.currentCashOnHand >= 0
                                  ? "#15803d"
                                  : "#be123c",
                            }}
                          >
                            {formatCurrency(
                              reportData.totals.currentCashOnHand
                            )}
                          </Typography>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid2>
                </Grid2>

                {/* Income and Expense Details */}
                {!reportData.isSavedReport ||
                reportData.isRegeneratedFromSaved ? (
                  <>
                    {/* Screen View Mode Toggle */}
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
                      <ToggleButtonGroup
                        size="small"
                        color="primary"
                        exclusive
                        value={screenTableMode}
                        onChange={(_, next) => {
                          if (next) setScreenTableMode(next)
                        }}
                      >
                        <ToggleButton
                          value="summary"
                          sx={{
                            textTransform: "none",
                            fontWeight: 600,
                            px: 1.75,
                          }}
                        >
                          <SummarizeIcon fontSize="small" sx={{ mr: 0.75 }} />
                          වර්ගය අනුව සාරාංශය
                        </ToggleButton>
                        <ToggleButton
                          value="detailed"
                          sx={{
                            textTransform: "none",
                            fontWeight: 600,
                            px: 1.75,
                          }}
                        >
                          <ListIcon fontSize="small" sx={{ mr: 0.75 }} />
                          විස්තරාත්මක ලැයිස්තුව
                        </ToggleButton>
                      </ToggleButtonGroup>

                      <Chip
                        label={`ආදායම් වාර්තා ${reportData.incomes.length} • වියදම් වාර්තා ${reportData.expenses.length}`}
                        size="small"
                        variant="outlined"
                        sx={{ fontWeight: 600 }}
                      />
                    </Box>

                    {/* Income Table */}
                    <Paper
                      elevation={0}
                      sx={{
                        mb: 3,
                        borderRadius: 3,
                        border: "1px solid #e2e8f0",
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          px: 2.5,
                          py: 1.5,
                          bgcolor: "#ecfdf5",
                          borderBottom: "1px solid #bbf7d0",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 1,
                        }}
                      >
                        <Typography
                          variant="subtitle1"
                          sx={{ fontWeight: 700, color: "#065f46" }}
                        >
                          ආදායම් සාරාංශය
                        </Typography>
                        <Chip
                          label={
                            screenTableMode === "summary"
                              ? `වර්ග ${incomeSummaryRows.length}`
                              : `වාර්තා ${reportData.incomes.length}`
                          }
                          size="small"
                          color="success"
                          variant="outlined"
                          sx={{ fontWeight: 600, bgcolor: "#fff" }}
                        />
                      </Box>

                      <TableContainer sx={{ maxHeight: "55vh" }}>
                        {screenTableMode === "summary" ? (
                          <Table size="small" stickyHeader>
                            <TableHead>
                              <TableRow>
                                <TableCell
                                  sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}
                                >
                                  ප්‍රවර්ගය
                                </TableCell>
                                <TableCell
                                  align="center"
                                  sx={{
                                    fontWeight: 700,
                                    width: 120,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  වාර්තා ගණන
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    width: 110,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  ප්‍රතිශතය
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    width: 170,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  මුදල (රු.)
                                </TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              <TableRow sx={{ bgcolor: "#f0fdf4" }}>
                                <TableCell>
                                  <Chip
                                    label="පෙර අත ඉතිරිය"
                                    color="success"
                                    variant="outlined"
                                    size="small"
                                    sx={{ fontWeight: 600 }}
                                  />
                                </TableCell>
                                <TableCell align="center">-</TableCell>
                                <TableCell align="right">-</TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    color: "#15803d",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(openingCashOnHand)}
                                </TableCell>
                              </TableRow>
                              {incomeSummaryRows.map((row) => {
                                const pct =
                                  reportData.totals.totalIncome > 0
                                    ? (row.amount /
                                        reportData.totals.totalIncome) *
                                      100
                                    : 0
                                return (
                                  <TableRow key={row.category} hover>
                                    <TableCell>
                                      <Chip
                                        label={row.category}
                                        color={getIncomeColor(row.category)}
                                        size="small"
                                        sx={{ fontWeight: 600 }}
                                      />
                                    </TableCell>
                                    <TableCell align="center">
                                      <Chip
                                        label={row.count}
                                        size="small"
                                        variant="outlined"
                                        sx={{ fontWeight: 700, minWidth: 34 }}
                                      />
                                    </TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{
                                        color: "text.secondary",
                                        fontWeight: 600,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {pct.toFixed(1)}%
                                    </TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{
                                        fontWeight: 700,
                                        color: "#15803d",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {formatAmount(row.amount)}
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                              <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                <TableCell
                                  colSpan={3}
                                  sx={{ fontWeight: 700, color: "#334155" }}
                                >
                                  කාල සීමාවේ මුළු ආදායම
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    color: "#15803d",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(reportData.totals.totalIncome)}
                                </TableCell>
                              </TableRow>
                              <TableRow
                                sx={{
                                  bgcolor: "#ecfdf5",
                                  "& td": {
                                    position: "sticky",
                                    bottom: 0,
                                    bgcolor: "#ecfdf5",
                                    borderTop: "2px solid #86efac",
                                    zIndex: 2,
                                  },
                                }}
                              >
                                <TableCell
                                  colSpan={3}
                                  sx={{
                                    fontWeight: 800,
                                    color: "#065f46",
                                    py: 1.5,
                                  }}
                                >
                                  මුළු එකතුව (පෙර අත ඉතිරිය සහිතව)
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 800,
                                    color: "#065f46",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(totalIncomeWithOpeningCash)}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        ) : (
                          <Table
                            size="small"
                            stickyHeader
                            sx={{ minWidth: 680 }}
                          >
                            <TableHead>
                              <TableRow>
                                <TableCell
                                  sx={{
                                    fontWeight: 700,
                                    width: 115,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  දිනය
                                </TableCell>
                                <TableCell
                                  sx={{
                                    fontWeight: 700,
                                    width: 220,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  ප්‍රවර්ගය
                                </TableCell>
                                <TableCell
                                  sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}
                                >
                                  විස්තර / මූලාශ්‍රය
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    width: 160,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  මුදල (රු.)
                                </TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              <TableRow sx={{ bgcolor: "#f0fdf4" }}>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                  {formatDate(reportData.period.startDate)}
                                </TableCell>
                                <TableCell>
                                  <Chip
                                    label="පෙර අත ඉතිරිය"
                                    color="success"
                                    variant="outlined"
                                    size="small"
                                    sx={{ fontWeight: 600 }}
                                  />
                                </TableCell>
                                <TableCell>
                                  <Typography variant="body2">
                                    පෙර කාල සීමාවෙන් ඉදිරියට ගෙන ආ අත ඉතිරි මුදල
                                  </Typography>
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    color: "#15803d",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(openingCashOnHand)}
                                </TableCell>
                              </TableRow>
                              {reportData.incomes.map((income, index) => (
                                <TableRow key={income._id || index} hover>
                                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {income.date
                                      ? formatDate(income.date)
                                      : "-"}
                                  </TableCell>
                                  <TableCell>
                                    <Chip
                                      label={income.category}
                                      color={getIncomeColor(income.category)}
                                      size="small"
                                      sx={{ fontWeight: 600 }}
                                    />
                                  </TableCell>
                                  <TableCell>
                                    {income.source && (
                                      <Typography
                                        variant="body2"
                                        sx={{ mb: 0.25 }}
                                      >
                                        <strong>මූලාශ්‍රය:</strong>{" "}
                                        {income.source}
                                      </Typography>
                                    )}
                                    {income.description && (
                                      <Typography variant="body2">
                                        <strong>විස්තරය:</strong>{" "}
                                        {income.description}
                                      </Typography>
                                    )}
                                    {!income.source &&
                                      !income.description &&
                                      "-"}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={{
                                      fontWeight: 700,
                                      color: "#15803d",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {formatAmount(income.amount)}
                                  </TableCell>
                                </TableRow>
                              ))}
                              <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                <TableCell
                                  colSpan={3}
                                  sx={{ fontWeight: 700, color: "#334155" }}
                                >
                                  කාල සීමාවේ මුළු ආදායම
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    color: "#15803d",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(reportData.totals.totalIncome)}
                                </TableCell>
                              </TableRow>
                              <TableRow
                                sx={{
                                  bgcolor: "#ecfdf5",
                                  "& td": {
                                    position: "sticky",
                                    bottom: 0,
                                    bgcolor: "#ecfdf5",
                                    borderTop: "2px solid #86efac",
                                    zIndex: 2,
                                  },
                                }}
                              >
                                <TableCell
                                  colSpan={3}
                                  sx={{
                                    fontWeight: 800,
                                    color: "#065f46",
                                    py: 1.5,
                                  }}
                                >
                                  මුළු එකතුව (පෙර අත ඉතිරිය සහිතව)
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 800,
                                    color: "#065f46",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(totalIncomeWithOpeningCash)}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        )}
                      </TableContainer>
                    </Paper>

                    {/* Expense Table */}
                    <Paper
                      elevation={0}
                      sx={{
                        mb: 2,
                        borderRadius: 3,
                        border: "1px solid #e2e8f0",
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          px: 2.5,
                          py: 1.5,
                          bgcolor: "#fff1f2",
                          borderBottom: "1px solid #fecdd3",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 1,
                        }}
                      >
                        <Typography
                          variant="subtitle1"
                          sx={{ fontWeight: 700, color: "#9f1239" }}
                        >
                          වියදම් සාරාංශය
                        </Typography>
                        <Chip
                          label={
                            screenTableMode === "summary"
                              ? `වර්ග ${expenseSummaryRows.length}`
                              : `වාර්තා ${reportData.expenses.length}`
                          }
                          size="small"
                          color="error"
                          variant="outlined"
                          sx={{ fontWeight: 600, bgcolor: "#fff" }}
                        />
                      </Box>

                      <TableContainer sx={{ maxHeight: "55vh" }}>
                        {screenTableMode === "summary" ? (
                          <Table size="small" stickyHeader>
                            <TableHead>
                              <TableRow>
                                <TableCell
                                  sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}
                                >
                                  ප්‍රවර්ගය
                                </TableCell>
                                <TableCell
                                  align="center"
                                  sx={{
                                    fontWeight: 700,
                                    width: 120,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  වාර්තා ගණන
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    width: 110,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  ප්‍රතිශතය
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    width: 170,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  මුදල (රු.)
                                </TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {expenseSummaryRows.map((row) => {
                                const pct =
                                  reportData.totals.totalExpense > 0
                                    ? (row.amount /
                                        reportData.totals.totalExpense) *
                                      100
                                    : 0
                                return (
                                  <TableRow key={row.category} hover>
                                    <TableCell>
                                      <Chip
                                        label={row.category}
                                        color={getExpenseColor(row.category)}
                                        size="small"
                                        sx={{ fontWeight: 600 }}
                                      />
                                    </TableCell>
                                    <TableCell align="center">
                                      <Chip
                                        label={row.count}
                                        size="small"
                                        variant="outlined"
                                        sx={{ fontWeight: 700, minWidth: 34 }}
                                      />
                                    </TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{
                                        color: "text.secondary",
                                        fontWeight: 600,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {pct.toFixed(1)}%
                                    </TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{
                                        fontWeight: 700,
                                        color: "#be123c",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {formatAmount(row.amount)}
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                              <TableRow
                                sx={{
                                  bgcolor: "#fff1f2",
                                  "& td": {
                                    position: "sticky",
                                    bottom: 0,
                                    bgcolor: "#fff1f2",
                                    borderTop: "2px solid #fda4af",
                                    zIndex: 2,
                                  },
                                }}
                              >
                                <TableCell
                                  colSpan={3}
                                  sx={{
                                    fontWeight: 800,
                                    color: "#9f1239",
                                    py: 1.5,
                                  }}
                                >
                                  මුළු වියදම
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 800,
                                    color: "#9f1239",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(reportData.totals.totalExpense)}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        ) : (
                          <Table
                            size="small"
                            stickyHeader
                            sx={{ minWidth: 680 }}
                          >
                            <TableHead>
                              <TableRow>
                                <TableCell
                                  sx={{
                                    fontWeight: 700,
                                    width: 115,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  දිනය
                                </TableCell>
                                <TableCell
                                  sx={{
                                    fontWeight: 700,
                                    width: 220,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  ප්‍රවර්ගය
                                </TableCell>
                                <TableCell
                                  sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}
                                >
                                  විස්තර / ප්‍රතිලාභලාභී / ගෙවන ලද තැන
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 700,
                                    width: 160,
                                    bgcolor: "#f1f5f9",
                                  }}
                                >
                                  මුදල (රු.)
                                </TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {reportData.expenses.map((expense, index) => (
                                <TableRow key={expense._id || index} hover>
                                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {expense.date
                                      ? formatDate(expense.date)
                                      : "-"}
                                  </TableCell>
                                  <TableCell>
                                    <Chip
                                      label={expense.category}
                                      color={getExpenseColor(expense.category)}
                                      size="small"
                                      sx={{ fontWeight: 600 }}
                                    />
                                  </TableCell>
                                  <TableCell>
                                    {expense.beneficiaryMemberId && (
                                      <Typography
                                        variant="body2"
                                        sx={{ mb: 0.25 }}
                                      >
                                        <strong>
                                          ප්‍රතිලාභලාභී සාමාජික ID:
                                        </strong>{" "}
                                        {expense.beneficiaryMemberId}
                                      </Typography>
                                    )}
                                    {expense.description && (
                                      <Typography
                                        variant="body2"
                                        sx={{ mb: 0.25 }}
                                      >
                                        <strong>විස්තරය:</strong>{" "}
                                        {expense.description}
                                      </Typography>
                                    )}
                                    {expense.paidTo && (
                                      <Typography variant="body2">
                                        <strong>ගෙවන ලද තැන:</strong>{" "}
                                        {expense.paidTo}
                                      </Typography>
                                    )}
                                    {!expense.beneficiaryMemberId &&
                                      !expense.description &&
                                      !expense.paidTo &&
                                      "-"}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={{
                                      fontWeight: 700,
                                      color: "#be123c",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {formatAmount(expense.amount)}
                                  </TableCell>
                                </TableRow>
                              ))}
                              <TableRow
                                sx={{
                                  bgcolor: "#fff1f2",
                                  "& td": {
                                    position: "sticky",
                                    bottom: 0,
                                    bgcolor: "#fff1f2",
                                    borderTop: "2px solid #fda4af",
                                    zIndex: 2,
                                  },
                                }}
                              >
                                <TableCell
                                  colSpan={3}
                                  sx={{
                                    fontWeight: 800,
                                    color: "#9f1239",
                                    py: 1.5,
                                  }}
                                >
                                  මුළු වියදම
                                </TableCell>
                                <TableCell
                                  align="right"
                                  sx={{
                                    fontWeight: 800,
                                    color: "#9f1239",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {formatAmount(reportData.totals.totalExpense)}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        )}
                      </TableContainer>
                    </Paper>
                  </>
                ) : (
                  <Alert severity="info" sx={{ borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      මෙය සීමිත දත්ත සහිත සුරකින ලද වාර්තාවකි. විස්තරාත්මක
                      ගනුදෙනු දත්ත ලබා ගත නොහැක.
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      සම්පූර්ණ ගනුදෙනු විස්තර සඳහා නව වාර්තාවක් ජනනය කරන්න හෝ
                      කාල සීමා ආරම්භක දිනය සහිත වාර්තාවක් තෝරන්න.
                    </Typography>
                  </Alert>
                )}
              </Box>

              {/* B&W Laser Printer Optimized Print View */}
              <Box className="print-only laser-report">
                <div className="laser-header">
                  <h1>එක්සත් අවමංගල්‍යාධාර සමිතිය</h1>
                  <h2>
                    {reportData.isRegeneratedFromSaved
                      ? "සුරකින ලද කාල සීමාවේ සම්පූර්ණ "
                      : reportData.isSavedReport
                      ? "සුරකින ලද "
                      : ""}
                    {printMode === "summary"
                      ? "ආදායම් / වියදම් සාරාංශ වාර්තාව"
                      : "මාසික ආදායම් / වියදම් වාර්තාව"}
                  </h2>
                  <div className="laser-period">
                    වාර්තා කාල සීමාව:{" "}
                    <strong>{formatDate(reportData.period.startDate)}</strong>{" "}
                    සිට{" "}
                    <strong>{formatDate(reportData.period.endDate)}</strong>{" "}
                    දක්වා
                  </div>
                </div>

                {/* Financial Summary Grid */}
                <table className="laser-table laser-summary-table">
                  <thead>
                    <tr>
                      <th>මුළු ආදායම</th>
                      <th>මුළු වියදම</th>
                      <th>ශුද්ධ මුදල් ප්‍රවාහය</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="laser-amount">
                        {formatCurrency(reportData.totals.totalIncome)}
                      </td>
                      <td className="laser-amount">
                        {formatCurrency(reportData.totals.totalExpense)}
                      </td>
                      <td className="laser-amount">
                        {formatCurrency(reportData.totals.netCashFlow)}{" "}
                        <span>
                          (
                          {reportData.totals.netCashFlow >= 0
                            ? "ධනාත්මක"
                            : "ඍණාත්මක"}
                          )
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Balances Breakdown */}
                <table className="laser-table laser-balance-table">
                  <thead>
                    <tr>
                      <th>බැංකු තැන්පතු විස්තර</th>
                      <th>අත ඉතිරි මුදල් විස්තර</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        {!reportData.isSavedReport ? (
                          <div className="laser-kv-list">
                            <div>
                              <span>කාල සීමාව ආරම්භයේ ශේෂය:</span>
                              <span>
                                {formatCurrency(
                                  reportData.totals.periodStartBankDeposit
                                )}
                              </span>
                            </div>
                            <div>
                              <span>කාල සීමාවේ තැන්පතු (+):</span>
                              <span>
                                {formatCurrency(
                                  reportData.totals.periodBankDeposits
                                )}
                              </span>
                            </div>
                            <div>
                              <span>කාල සීමාවේ ආපසු ගැනීම් (-):</span>
                              <span>
                                {formatCurrency(
                                  reportData.totals.periodBankWithdrawals
                                )}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div>කාල සීමාව අවසානයේ ශේෂය:</div>
                        )}
                        <div className="laser-kv-total">
                          <span>වර්තමාන බැංකු තැන්පතු:</span>
                          <strong>
                            {formatCurrency(
                              reportData.totals.currentBankDeposit
                            )}
                          </strong>
                        </div>
                      </td>
                      <td>
                        {!reportData.isSavedReport ? (
                          <div className="laser-kv-list">
                            <div>
                              <span>කාල සීමාව ආරම්භයේ ශේෂය:</span>
                              <span>
                                {formatCurrency(
                                  reportData.totals.periodStartCashOnHand
                                )}
                              </span>
                            </div>
                            <div>
                              <span>කාල සීමාවේ ශුද්ධ ප්‍රවාහය:</span>
                              <span>
                                {reportData.totals.netCashFlow >= 0 ? "+" : ""}
                                {formatCurrency(reportData.totals.netCashFlow)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div>කාල සීමාව අවසානයේ ශේෂය:</div>
                        )}
                        <div className="laser-kv-total">
                          <span>වර්තමාන අත ඉතිරි මුදල:</span>
                          <strong>
                            {formatCurrency(
                              reportData.totals.currentCashOnHand
                            )}
                          </strong>
                        </div>
                      </td>
                    </tr>
                    <tr className="laser-total-row">
                      <td colSpan={2} style={{ textAlign: "center" }}>
                        මුළු වත්කම් (බැංකු තැන්පතු + අත ඉතිරි):{" "}
                        {formatCurrency(totalAssets)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Income & Expense Tables */}
                {!reportData.isSavedReport ||
                reportData.isRegeneratedFromSaved ? (
                  printMode === "summary" ? (
                    <>
                      {[
                        {
                          title: "ප්‍රවර්ගය අනුව ආදායම් සාරාංශය",
                          rows: [
                            {
                              category: "පෙර මාසයේ අත ඉතිරි මුදල",
                              amount: openingCashOnHand,
                            },
                            ...incomeSummaryRows,
                          ],
                          emptyText: "මෙම කාල සීමාව තුළ ආදායම් වාර්තා නොමැත",
                          subtotalLabel: "කාල සීමාවේ මුළු ආදායම",
                          subtotalAmount: reportData.totals.totalIncome,
                          totalLabel: "මුළු එකතුව (පෙර අත ඉතිරිය සහිතව)",
                          totalAmount: totalIncomeWithOpeningCash,
                        },
                        {
                          title: "ප්‍රවර්ගය අනුව වියදම් සාරාංශය",
                          rows: expenseSummaryRows,
                          emptyText: "මෙම කාල සීමාව තුළ වියදම් වාර්තා නොමැත",
                          totalLabel: "මුළු වියදම",
                          totalAmount: reportData.totals.totalExpense,
                        },
                      ].map((section) => (
                        <div className="laser-section" key={section.title}>
                          <h3>{section.title}</h3>
                          <table className="laser-table">
                            <thead>
                              <tr>
                                <th
                                  style={{ width: "40px", textAlign: "center" }}
                                >
                                  #
                                </th>
                                <th>ප්‍රවර්ගය</th>
                                <th
                                  style={{ width: "160px", textAlign: "right" }}
                                >
                                  මුදල
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {section.rows.length > 0 ? (
                                section.rows.map((row, idx) => (
                                  <tr key={row.category || idx}>
                                    <td style={{ textAlign: "center" }}>
                                      {idx + 1}
                                    </td>
                                    <td>{row.category}</td>
                                    <td className="laser-amount">
                                      {formatCurrency(row.amount)}
                                    </td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={3} style={{ textAlign: "center" }}>
                                    {section.emptyText}
                                  </td>
                                </tr>
                              )}
                              {section.subtotalLabel && (
                                <tr>
                                  <td
                                    colSpan={2}
                                    style={{
                                      textAlign: "right",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {section.subtotalLabel}
                                  </td>
                                  <td
                                    className="laser-amount"
                                    style={{ fontWeight: 600 }}
                                  >
                                    {formatCurrency(section.subtotalAmount)}
                                  </td>
                                </tr>
                              )}
                              <tr className="laser-total-row">
                                <td colSpan={2} style={{ textAlign: "right" }}>
                                  {section.totalLabel}
                                </td>
                                <td className="laser-amount">
                                  {formatCurrency(section.totalAmount)}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <div className="laser-section">
                        <h3>ආදායම් සාරාංශය</h3>
                        <table className="laser-table">
                          <thead>
                            <tr>
                              <th style={{ width: "36px", textAlign: "center" }}>
                                #
                              </th>
                              <th style={{ width: "90px" }}>දිනය</th>
                              <th style={{ width: "160px" }}>ප්‍රවර්ගය</th>
                              <th>විස්තර / මූලාශ්‍රය</th>
                              <th style={{ width: "120px", textAlign: "right" }}>
                                මුදල
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td style={{ textAlign: "center" }}>-</td>
                              <td>{formatDate(reportData.period.startDate)}</td>
                              <td>පෙර අත ඉතිරිය</td>
                              <td>
                                පෙර කාල සීමාවෙන් ඉදිරියට ගෙන ආ අත ඉතිරි මුදල
                              </td>
                              <td className="laser-amount">
                                {formatCurrency(openingCashOnHand)}
                              </td>
                            </tr>
                            {reportData.incomes.length > 0 ? (
                              reportData.incomes.map((income, index) => (
                                <tr key={income._id || index}>
                                  <td style={{ textAlign: "center" }}>
                                    {index + 1}
                                  </td>
                                  <td>
                                    {income.date
                                      ? formatDate(income.date)
                                      : "-"}
                                  </td>
                                  <td>{income.category}</td>
                                  <td>
                                    {[
                                      income.source
                                        ? `මූලාශ්‍රය: ${income.source}`
                                        : "",
                                      income.description || "",
                                    ]
                                      .filter(Boolean)
                                      .join(" — ") || "-"}
                                  </td>
                                  <td className="laser-amount">
                                    {formatCurrency(income.amount)}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={5} style={{ textAlign: "center" }}>
                                  මෙම කාල සීමාව තුළ ආදායම් වාර්තා නොමැත
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td
                                colSpan={4}
                                style={{ textAlign: "right", fontWeight: 600 }}
                              >
                                කාල සීමාවේ මුළු ආදායම
                              </td>
                              <td
                                className="laser-amount"
                                style={{ fontWeight: 600 }}
                              >
                                {formatCurrency(reportData.totals.totalIncome)}
                              </td>
                            </tr>
                            <tr className="laser-total-row">
                              <td colSpan={4} style={{ textAlign: "right" }}>
                                මුළු එකතුව (පෙර අත ඉතිරිය සහිතව)
                              </td>
                              <td className="laser-amount">
                                {formatCurrency(totalIncomeWithOpeningCash)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="laser-section">
                        <h3>වියදම් සාරාංශය</h3>
                        <table className="laser-table">
                          <thead>
                            <tr>
                              <th style={{ width: "36px", textAlign: "center" }}>
                                #
                              </th>
                              <th style={{ width: "90px" }}>දිනය</th>
                              <th style={{ width: "160px" }}>ප්‍රවර්ගය</th>
                              <th>විස්තර / ප්‍රතිලාභලාභී / ගෙවන ලද තැන</th>
                              <th style={{ width: "120px", textAlign: "right" }}>
                                මුදල
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {reportData.expenses.length > 0 ? (
                              reportData.expenses.map((expense, index) => (
                                <tr key={expense._id || index}>
                                  <td style={{ textAlign: "center" }}>
                                    {index + 1}
                                  </td>
                                  <td>
                                    {expense.date
                                      ? formatDate(expense.date)
                                      : "-"}
                                  </td>
                                  <td>{expense.category}</td>
                                  <td>
                                    {[
                                      expense.beneficiaryMemberId
                                        ? `සාමාජික ID: ${expense.beneficiaryMemberId}`
                                        : "",
                                      expense.description || "",
                                      expense.paidTo
                                        ? `ගෙවන ලද තැන: ${expense.paidTo}`
                                        : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" — ") || "-"}
                                  </td>
                                  <td className="laser-amount">
                                    {formatCurrency(expense.amount)}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={5} style={{ textAlign: "center" }}>
                                  මෙම කාල සීමාව තුළ වියදම් වාර්තා නොමැත
                                </td>
                              </tr>
                            )}
                            <tr className="laser-total-row">
                              <td colSpan={4} style={{ textAlign: "right" }}>
                                මුළු වියදම
                              </td>
                              <td className="laser-amount">
                                {formatCurrency(reportData.totals.totalExpense)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </>
                  )
                ) : (
                  <div className="laser-notice">
                    මෙය සීමිත දත්ත සහිත සුරකින ලද වාර්තාවකි. විස්තරාත්මක ගනුදෙනු
                    දත්ත නොමැත.
                  </div>
                )}

                <div className="laser-footer">
                  <div className="laser-signatures">
                    <div>
                      <div className="laser-sig-line" />
                      <div>භාණ්ඩාගාරික</div>
                    </div>
                    <div>
                      <div className="laser-sig-line" />
                      <div>ගණකාධිකාරී / සභාපති</div>
                    </div>
                  </div>
                  <div className="laser-meta">
                    වාර්තාව මුද්‍රණය කළ දිනය: {formatDate(new Date())} | එක්සත්
                    අවමංගල්‍යාධාර සමිතිය
                  </div>
                </div>
              </Box>
            </>
          )}
        </Box>
      </section>

      <Dialog
        open={editDatesDialog.open}
        onClose={() => setEditDatesDialog((prev) => ({ ...prev, open: false }))}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>වාර්තා දින පරාසය සංස්කරණය</span>
          <IconButton
            size="small"
            onClick={() =>
              setEditDatesDialog((prev) => ({ ...prev, open: false }))
            }
            disabled={updatingReport}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <LocalizationProvider dateAdapter={AdapterDateFns}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
              <DatePicker
                label="ආරම්භක දිනය"
                value={editDatesDialog.startDate}
                onChange={(val) =>
                  setEditDatesDialog((prev) => ({ ...prev, startDate: val }))
                }
                format="yyyy/MM/dd"
                slotProps={{ textField: { fullWidth: true, size: "small" } }}
              />
              <DatePicker
                label="අවසාන දිනය"
                value={editDatesDialog.endDate}
                onChange={(val) =>
                  setEditDatesDialog((prev) => ({ ...prev, endDate: val }))
                }
                format="yyyy/MM/dd"
                slotProps={{ textField: { fullWidth: true, size: "small" } }}
              />
              <Typography variant="caption" color="text.secondary">
                දින වෙනස් කර සුරකින විට මෙම වාර්තාව සහ ඉන් පසු සුරැකි වාර්තා සියල්ල ස්වයංක්‍රීයව නැවත ගණනය වේ.
              </Typography>
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() =>
              setEditDatesDialog((prev) => ({ ...prev, open: false }))
            }
            disabled={updatingReport}
          >
            අවලංගු කරන්න
          </Button>
          <Button
            variant="contained"
            startIcon={
              updatingReport ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <SaveIcon />
              )
            }
            disabled={
              updatingReport ||
              !editDatesDialog.startDate ||
              !editDatesDialog.endDate ||
              toDateKey(editDatesDialog.startDate) >
                toDateKey(editDatesDialog.endDate) ||
              (toDateKey(editDatesDialog.startDate) ===
                editDatesDialog.initialStartKey &&
                toDateKey(editDatesDialog.endDate) ===
                  editDatesDialog.initialEndKey)
            }
            onClick={() =>
              handleUpdateSavedReport({
                startDate: editDatesDialog.startDate,
                endDate: editDatesDialog.endDate,
              })
            }
          >
            යාවත්කාලීන කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        title="සුරකින ලද මාසික වාර්තාව ඉවත් කරන්නද?"
        message={(() => {
          const target = savedReports.find((r) => r._id === selectedSavedReport)
          const label = target ? formatSavedReportLabel(target) : ""
          return `මෙම සුරකින ලද වාර්තාව (${label}) ස්ථිරවම ඉවත් වේ. මෙම ක්‍රියාව ආපසු හැරවිය නොහැක.`
        })()}
        confirmLabel="ඔව්, ඉවත් කරන්න"
        cancelLabel="අවලංගු කරන්න"
        confirmColor="error"
        loading={deletingReport}
        onConfirm={handleDeleteSavedReport}
        onClose={() => setDeleteDialogOpen(false)}
      />

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }

          header,
          footer,
          .no-print {
            display: none !important;
          }

          .print-only {
            display: block !important;
          }

          body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .report-page-section,
          .report-outer-box {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
          }

          .laser-report {
            color: #000000;
            font-size: 11px;
            line-height: 1.4;
          }

          .laser-header {
            text-align: center;
            border-bottom: 2px solid #000000;
            padding-bottom: 8px;
            margin-bottom: 12px;
          }

          .laser-header h1 {
            margin: 0 0 2px 0;
            font-size: 18px;
            font-weight: 700;
          }

          .laser-header h2 {
            margin: 0 0 6px 0;
            font-size: 14px;
            font-weight: 600;
          }

          .laser-period {
            display: inline-block;
            border: 1px solid #000000;
            padding: 3px 12px;
            font-size: 12px;
          }

          .laser-section {
            margin-top: 12px;
          }

          .laser-section h3 {
            margin: 0 0 5px 0;
            font-size: 13px;
            font-weight: 700;
            border-bottom: 1px solid #000000;
            padding-bottom: 2px;
          }

          .laser-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 10px;
          }

          .laser-table thead {
            display: table-header-group;
          }

          .laser-table tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .laser-table th,
          .laser-table td {
            border: 1px solid #000000;
            padding: 4px 6px;
            vertical-align: top;
            text-align: left;
            color: #000000;
          }

          .laser-table th {
            background-color: #f0f0f0 !important;
            font-weight: 700;
          }

          .laser-summary-table th,
          .laser-summary-table td {
            width: 33.33%;
            text-align: center;
          }

          .laser-summary-table td.laser-amount {
            text-align: center;
            font-size: 13px;
            font-weight: 700;
          }

          .laser-amount {
            text-align: right !important;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
          }

          .laser-kv-list div,
          .laser-kv-total {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 2px;
          }

          .laser-kv-total {
            margin-top: 4px;
            padding-top: 4px;
            border-top: 1px dashed #000000;
            font-size: 12px;
          }

          .laser-total-row td {
            background-color: #f0f0f0 !important;
            font-weight: 700;
          }

          .laser-notice {
            border: 1px solid #000000;
            padding: 8px;
            margin: 10px 0;
            text-align: center;
          }

          .laser-footer {
            margin-top: 22px;
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .laser-signatures {
            display: flex;
            justify-content: space-between;
            margin-bottom: 14px;
            padding: 0 20px;
            text-align: center;
          }

          .laser-sig-line {
            width: 170px;
            border-bottom: 1px solid #000000;
            margin: 24px auto 4px auto;
          }

          .laser-meta {
            text-align: center;
            font-size: 10px;
            border-top: 1px solid #000000;
            padding-top: 6px;
          }
        }

        @media screen {
          .print-only {
            display: none !important;
          }
        }
      `}</style>

      {/* Notification Snackbar */}
      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={handleCloseNotification}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={handleCloseNotification}
          severity={notification.severity}
          sx={{ borderRadius: 2 }}
        >
          {notification.message}
        </Alert>
      </Snackbar>
    </Layout>
  )
}
