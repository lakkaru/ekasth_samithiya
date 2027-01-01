import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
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
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  AccountBalance as BankIcon,
  AccountBalanceWallet as WalletIcon,
  Add as AddIcon,
  Cancel as CancelIcon,
  Delete as DeleteIcon,
  Download as DownloadIcon,
  Edit as EditIcon,
  ExpandMore as ExpandMoreIcon,
  History as HistoryIcon,
  Payments as PaymentsIcon,
  Print as PrintIcon,
  Refresh as RefreshIcon,
  Save as SaveIcon,
  SwapHoriz as SwapIcon,
  TrendingDown as TrendingDownIcon,
  Warning as WarningIcon,
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"
import { navigate } from "gatsby"

import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import api from "../../utils/api"
import { formatLoanDate, LOAN_DATE_FORMAT } from "../../utils/dateFormat"

const baseUrl = process.env.GATSBY_API_BASE_URL

const TX_TYPE_OPTIONS = [
  { value: "bank_deposit", label: "බැංකු තැන්පතු", color: "info", cashSign: "-", bankSign: "+" },
  { value: "bank_withdrawal", label: "බැංකු මුදල් ආපසු ගැනීම", color: "secondary", cashSign: "+", bankSign: "-" },
  { value: "bank_interest", label: "බැංකු පොලී ආදායම", color: "success", cashSign: "", bankSign: "+" },
  { value: "bank_charge", label: "බැංකු ගාස්තු", color: "error", cashSign: "", bankSign: "-" },
  { value: "other_income", label: "වෙනත් ආදායම්", color: "success", cashSign: "+", bankSign: "" },
  { value: "other_expense", label: "වෙනත් වියදම්", color: "error", cashSign: "-", bankSign: "" },
]

const TX_TYPE_MAP = TX_TYPE_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt
  return acc
}, {})

export default function LoanPaymentsReport() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [savingReport, setSavingReport] = useState(false)
  const [hasLoadedReport, setHasLoadedReport] = useState(false)

  // Date range filters
  const [startDate, setStartDate] = useState(dayjs().startOf("month"))
  const [endDate, setEndDate] = useState(dayjs())

  // Payments & balance data
  const [payments, setPayments] = useState([])
  const [balanceSummary, setBalanceSummary] = useState(null)
  const [summary, setSummary] = useState({
    totalPayments: 0,
    totalAmount: 0,
    totalPrincipal: 0,
    totalInterest: 0,
    totalPenaltyInterest: 0,
  })

  // Saved periods & opening balance
  const [openingBalance, setOpeningBalance] = useState(null)
  const [savedBalances, setSavedBalances] = useState([])
  const [expandedYears, setExpandedYears] = useState({})
  const [defaultStartApplied, setDefaultStartApplied] = useState(false)

  // Opening balance dialog
  const [openingDialogOpen, setOpeningDialogOpen] = useState(false)
  const [openingForm, setOpeningForm] = useState({
    asOfDate: dayjs().startOf("month").subtract(1, "day"),
    cashOnHand: "0",
    bankDeposit: "0",
  })

  // Edit saved report dates dialog
  const [editReportDialogOpen, setEditReportDialogOpen] = useState(false)
  const [editReportForm, setEditReportForm] = useState({
    id: "",
    startDate: dayjs(),
    endDate: dayjs(),
  })

  // Fund transaction dialog
  const [txDialogOpen, setTxDialogOpen] = useState(false)
  const [editingTx, setEditingTx] = useState(null)
  const [txForm, setTxForm] = useState({
    date: dayjs(),
    type: "bank_deposit",
    amount: "",
    description: "",
  })

  // Edit/Delete loan payment functionality
  const [editingPayment, setEditingPayment] = useState(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [paymentToDelete, setPaymentToDelete] = useState(null)
  const [editFormData, setEditFormData] = useState({
    principalAmount: "",
    interestAmount: "",
    penaltyInterestAmount: "",
    paymentDate: dayjs(),
  })

  // Generic confirm dialog for report & transaction deletions
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: "",
    message: "",
    onConfirm: null,
  })

  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  })

  const isLoanTreasurer = roles.includes("loan-treasurer")

  const showMessage = (message, severity = "success") => {
    setSnackbar({ open: true, message, severity })
  }

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("si-LK", {
      style: "currency",
      currency: "LKR",
    }).format(Number(amount || 0))

  const formatDate = (date) => formatLoanDate(date)

  const handleAuthStateChange = useCallback(({ isAuthenticated: auth, roles: userRoles }) => {
    setIsAuthenticated(auth)
    setRoles(userRoles || [])
    if (
      !auth ||
      (!(userRoles || []).includes("loan-treasurer") &&
        !(userRoles || []).includes("auditor") &&
        !(userRoles || []).includes("chairman") &&
        !(userRoles || []).includes("super-admin") &&
        !(userRoles || []).includes("secretary") &&
        !(userRoles || []).includes("vice-chairman"))
    ) {
      navigate("/login/user-login")
    }
  }, [])

  const fetchSavedBalances = useCallback(async (applyDefaultStart = false) => {
    try {
      const res = await api.get(`${baseUrl}/loan-balance/all`)
      if (res.data?.success) {
        const ob = res.data.openingBalance || null
        const list = res.data.balances || []
        setOpeningBalance(ob)
        setSavedBalances(list)

        if (applyDefaultStart) {
          const latestEnd = list.length > 0 ? list[0].periodEndDate : ob?.periodEndDate
          if (latestEnd) {
            setStartDate(dayjs(latestEnd).add(1, "day"))
          }
          setDefaultStartApplied(true)
        }
      }
    } catch (err) {
      console.error("Error fetching saved loan balances:", err)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return
    fetchSavedBalances(!defaultStartApplied)
  }, [isAuthenticated, defaultStartApplied, fetchSavedBalances])

  const fetchReportData = useCallback(
    async (customStart = startDate, customEnd = endDate) => {
      if (!customStart || !customEnd || !dayjs(customStart).isValid() || !dayjs(customEnd).isValid()) {
        showMessage("කරුණාකර වලංගු දින පරාසයක් තෝරන්න", "warning")
        return
      }
      if (dayjs(customStart).isAfter(dayjs(customEnd), "day")) {
        showMessage("ආරම්භක දිනය අවසාන දිනයට වඩා පසු දිනයක් විය නොහැක.", "warning")
        return
      }

      setLoading(true)
      try {
        const params = {
          startDate: dayjs(customStart).toISOString(),
          endDate: dayjs(customEnd).toISOString(),
        }
        const [paymentsRes, balanceRes] = await Promise.all([
          api.get(`${baseUrl}/loan/payments-report`, { params }),
          api.get(`${baseUrl}/loan-balance/summary`, { params }),
        ])

        if (paymentsRes.data?.success) {
          const paymentsData = paymentsRes.data.payments || []
          setPayments(paymentsData)
          setSummary({
            totalPayments: paymentsData.length,
            totalAmount: paymentsData.reduce((sum, p) => sum + Number(p.amount || 0), 0),
            totalPrincipal: paymentsData.reduce((sum, p) => sum + Number(p.principalAmount || 0), 0),
            totalInterest: paymentsData.reduce((sum, p) => sum + Number(p.interestAmount || 0), 0),
            totalPenaltyInterest: paymentsData.reduce(
              (sum, p) => sum + Number(p.penaltyInterestAmount || 0),
              0
            ),
          })
        }

        if (balanceRes.data?.success) {
          setBalanceSummary(balanceRes.data)
        }
        setHasLoadedReport(true)
      } catch (err) {
        console.error("Error fetching loan report:", err)
        showMessage(
          err.response?.data?.message || "ණය වාර්තා දත්ත ලබා ගැනීමේදී දෝෂයක් සිදුවිය",
          "error"
        )
      } finally {
        setLoading(false)
      }
    },
    [startDate, endDate]
  )

  // Group saved reports by year descending
  const savedBalancesByYear = useMemo(() => {
    const groups = new Map()
    savedBalances.forEach((doc) => {
      const yr = dayjs(doc.periodEndDate).year()
      if (!groups.has(yr)) groups.set(yr, [])
      groups.get(yr).push(doc)
    })
    return Array.from(groups.entries()).sort((a, b) => b[0] - a[0])
  }, [savedBalances])

  const formatSavedLabel = (report) =>
    `${formatDate(report.periodStartDate)} – ${formatDate(report.periodEndDate)} (අත ඉතිරි: ${formatCurrency(
      report.endingCashOnHand || 0
    )})`

  const handleSelectSavedReport = (report) => {
    const s = dayjs(report.periodStartDate)
    const e = dayjs(report.periodEndDate)
    setStartDate(s)
    setEndDate(e)
    fetchReportData(s, e)
  }

  // Opening balance dialog handlers
  const handleOpenOpeningDialog = () => {
    setOpeningForm({
      asOfDate: openingBalance?.periodEndDate
        ? dayjs(openingBalance.periodEndDate)
        : dayjs().startOf("month").subtract(1, "day"),
      cashOnHand: String(openingBalance?.endingCashOnHand ?? 0),
      bankDeposit: String(openingBalance?.endingBankDeposit ?? 0),
    })
    setOpeningDialogOpen(true)
  }

  const handleSaveOpeningBalance = async () => {
    if (!openingForm.asOfDate || !dayjs(openingForm.asOfDate).isValid()) {
      showMessage("වලංගු දිනයක් තෝරන්න", "warning")
      return
    }
    const cash = Number(openingForm.cashOnHand)
    const bank = Number(openingForm.bankDeposit)
    if (!Number.isFinite(cash) || !Number.isFinite(bank)) {
      showMessage("වලංගු මුදල් අගයන් ඇතුළත් කරන්න", "warning")
      return
    }

    try {
      setSavingReport(true)
      const res = await api.put(`${baseUrl}/loan-balance/opening`, {
        asOfDate: dayjs(openingForm.asOfDate).toISOString(),
        cashOnHand: cash,
        bankDeposit: bank,
      })
      showMessage(res.data?.message || "ආරම්භක ශේෂය සුරකින ලදී")
      setOpeningDialogOpen(false)
      await fetchSavedBalances(false)
      if (hasLoadedReport) {
        await fetchReportData()
      } else if (!savedBalances.length) {
        setStartDate(dayjs(openingForm.asOfDate).add(1, "day"))
      }
    } catch (err) {
      showMessage(err.response?.data?.message || "ආරම්භක ශේෂය සුරැකීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSavingReport(false)
    }
  }

  // Save / sync / edit / delete saved period reports
  const handleSavePeriodReport = async () => {
    if (!startDate || !endDate) return
    try {
      setSavingReport(true)
      const res = await api.post(`${baseUrl}/loan-balance/save`, {
        periodStartDate: dayjs(startDate).toISOString(),
        periodEndDate: dayjs(endDate).toISOString(),
      })
      showMessage(res.data?.message || "ණය වාර්තාව සුරකින ලදී")
      await fetchSavedBalances(false)
      await fetchReportData()
    } catch (err) {
      showMessage(err.response?.data?.message || "ණය වාර්තාව සුරැකීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSavingReport(false)
    }
  }

  const handleSyncSavedReport = async (savedReport) => {
    if (!savedReport?._id) return
    try {
      setSavingReport(true)
      const res = await api.put(`${baseUrl}/loan-balance/${savedReport._id}`, {
        periodStartDate: savedReport.periodStartDate,
        periodEndDate: savedReport.periodEndDate,
      })
      showMessage(res.data?.message || "ශේෂය යාවත්කාලීන කරන ලදී")
      await fetchSavedBalances(false)
      await fetchReportData()
    } catch (err) {
      showMessage(err.response?.data?.message || "ශේෂය යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSavingReport(false)
    }
  }

  const handleOpenEditReportDates = (report) => {
    setEditReportForm({
      id: report._id,
      startDate: dayjs(report.periodStartDate),
      endDate: dayjs(report.periodEndDate),
    })
    setEditReportDialogOpen(true)
  }

  const handleSaveEditReportDates = async () => {
    if (!editReportForm.startDate?.isValid() || !editReportForm.endDate?.isValid()) {
      showMessage("වලංගු දින පරාසයක් තෝරන්න", "warning")
      return
    }
    try {
      setSavingReport(true)
      const res = await api.put(`${baseUrl}/loan-balance/${editReportForm.id}`, {
        periodStartDate: editReportForm.startDate.toISOString(),
        periodEndDate: editReportForm.endDate.toISOString(),
      })
      showMessage(res.data?.message || "වාර්තා දින යාවත්කාලීන කරන ලදී")
      setEditReportDialogOpen(false)
      setStartDate(editReportForm.startDate)
      setEndDate(editReportForm.endDate)
      await fetchSavedBalances(false)
      await fetchReportData(editReportForm.startDate, editReportForm.endDate)
    } catch (err) {
      showMessage(err.response?.data?.message || "දින යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSavingReport(false)
    }
  }

  const handleDeleteSavedReport = (report) => {
    setConfirmState({
      open: true,
      title: "සුරැකි ණය වාර්තාව ඉවත් කිරීම",
      message: `${formatSavedLabel(report)} වාර්තාව ඉවත් කරන්නද? පසුකාලීන වාර්තාවල ශේෂයන් ස්වයංක්‍රීයව නැවත ගණනය කෙරේ.`,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }))
        try {
          setSavingReport(true)
          await api.delete(`${baseUrl}/loan-balance/${report._id}`)
          showMessage("ණය වාර්තාව සාර්ථකව ඉවත් කරන ලදී")
          await fetchSavedBalances(false)
          if (hasLoadedReport) await fetchReportData()
        } catch (err) {
          showMessage(err.response?.data?.message || "වාර්තාව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය", "error")
        } finally {
          setSavingReport(false)
        }
      },
    })
  }

  // Fund Transaction handlers
  const handleOpenAddTx = () => {
    setEditingTx(null)
    setTxForm({
      date: endDate && dayjs(endDate).isValid() ? dayjs(endDate) : dayjs(),
      type: "bank_deposit",
      amount: "",
      description: "",
    })
    setTxDialogOpen(true)
  }

  const handleOpenEditTx = (tx) => {
    setEditingTx(tx)
    setTxForm({
      date: dayjs(tx.date),
      type: tx.type,
      amount: String(tx.amount),
      description: tx.description || "",
    })
    setTxDialogOpen(true)
  }

  const handleSaveTx = async () => {
    const amountNum = Number(txForm.amount)
    if (!txForm.date?.isValid()) {
      showMessage("වලංගු දිනයක් තෝරන්න", "warning")
      return
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showMessage("ධන මුදල් අගයක් ඇතුළත් කරන්න", "warning")
      return
    }
    try {
      setSavingReport(true)
      const payload = {
        date: txForm.date.toISOString(),
        type: txForm.type,
        amount: amountNum,
        description: txForm.description,
      }
      if (editingTx?._id) {
        await api.put(`${baseUrl}/loan-balance/transactions/${editingTx._id}`, payload)
        showMessage("ගනුදෙනුව සාර්ථකව යාවත්කාලීන කරන ලදී")
      } else {
        await api.post(`${baseUrl}/loan-balance/transactions`, payload)
        showMessage("ගනුදෙනුව සාර්ථකව එක් කරන ලදී")
      }
      setTxDialogOpen(false)
      if (hasLoadedReport) await fetchReportData()
    } catch (err) {
      showMessage(err.response?.data?.message || "ගනුදෙනුව සුරැකීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSavingReport(false)
    }
  }

  const handleDeleteTx = (tx) => {
    setConfirmState({
      open: true,
      title: "ගනුදෙනුව ඉවත් කිරීම",
      message: `${formatDate(tx.date)} — ${TX_TYPE_MAP[tx.type]?.label || tx.type} (${formatCurrency(
        tx.amount
      )}) ඉවත් කරන්නද?`,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }))
        try {
          setSavingReport(true)
          await api.delete(`${baseUrl}/loan-balance/transactions/${tx._id}`)
          showMessage("ගනුදෙනුව සාර්ථකව ඉවත් කරන ලදී")
          if (hasLoadedReport) await fetchReportData()
        } catch (err) {
          showMessage(err.response?.data?.message || "ගනුදෙනුව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය", "error")
        } finally {
          setSavingReport(false)
        }
      },
    })
  }

  // Existing loan payment Edit / Delete
  const handleEditPayment = (payment) => {
    setEditingPayment(payment)
    setEditFormData({
      principalAmount: payment.principalAmount,
      interestAmount: payment.interestAmount,
      penaltyInterestAmount: payment.penaltyInterestAmount,
      paymentDate: dayjs(payment.paymentDate),
    })
  }

  const handleSaveEdit = async () => {
    try {
      const principalAmount = parseFloat(editFormData.principalAmount) || 0
      const interestAmount = parseFloat(editFormData.interestAmount) || 0
      const penaltyInterestAmount = parseFloat(editFormData.penaltyInterestAmount) || 0
      const updatedAmount = principalAmount + interestAmount + penaltyInterestAmount

      const response = await api.put(`${baseUrl}/loan/payment/${editingPayment._id}`, {
        principalAmount,
        interestAmount,
        penaltyInterestAmount,
        paymentDate: editFormData.paymentDate.toISOString(),
        amount: updatedAmount,
      })

      if (response.data.success) {
        showMessage("ගෙවීම සාර්ථකව යාවත්කාලීන කරන ලදී")
        setEditingPayment(null)
        await fetchReportData()
      }
    } catch (error) {
      console.error("Error updating payment:", error)
      showMessage("ගෙවීම යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය", "error")
    }
  }

  const handleCancelEdit = () => {
    setEditingPayment(null)
    setEditFormData({
      principalAmount: "",
      interestAmount: "",
      penaltyInterestAmount: "",
      paymentDate: dayjs(),
    })
  }

  const handleDeleteClick = (payment) => {
    setPaymentToDelete(payment)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    try {
      const response = await api.delete(`${baseUrl}/loan/payment/${paymentToDelete._id}`)
      if (response.data.success) {
        showMessage("ගෙවීම සාර්ථකව ඉවත් කරන ලදී")
        setDeleteDialogOpen(false)
        setPaymentToDelete(null)
        await fetchReportData()
      }
    } catch (error) {
      console.error("Error deleting payment:", error)
      showMessage("ගෙවීම ඉවත් කිරීමේදී දෝෂයක් සිදුවිය", "error")
    }
  }

  const handleDeleteCancel = () => {
    setDeleteDialogOpen(false)
    setPaymentToDelete(null)
  }

  const handlePrint = () => window.print()

  if (!isAuthenticated) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Box sx={{ padding: "20px", textAlign: "center" }}>
          <Typography>පුරනය වන්න...</Typography>
        </Box>
      </Layout>
    )
  }

  const metrics = balanceSummary?.metrics || null
  const issuedLoans = balanceSummary?.issuedLoans || []
  const fundTransactions = balanceSummary?.fundTransactions || []
  const savedReport = balanceSummary?.savedReport || null
  const outOfSync = Boolean(balanceSummary?.outOfSync)

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section style={{ padding: "0", margin: "0 auto", width: "100%" }} className="loan-payments-report-section">
        <Box sx={{ maxWidth: 1320, mx: "auto", px: { xs: 1.5, sm: 2.5 }, py: 3 }} className="loan-payments-report-container">
          {/* Header & Controls */}
          <Paper
            elevation={0}
            className="no-print"
            sx={{
              p: { xs: 2, sm: 3 },
              borderRadius: 3,
              mb: 3,
              border: "1px solid #cbd5e1",
              background: "linear-gradient(135deg, #eef2ff 0%, #e0f2fe 100%)",
            }}
          >
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 2,
                mb: 2.5,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <DownloadIcon sx={{ fontSize: 34, color: "#1565c0" }} />
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 700, color: "#1565c0" }}>
                    ණය ගෙවීම් සහ අරමුදල් වාර්තාව
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    අත ඉතිරි මුදල, බැංකු ශේෂය, ණය ගෙවීම් සහ නිකුත් කළ නව ණය
                  </Typography>
                </Box>
              </Box>

              {/* Opening Balance Status Chip */}
              <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                {openingBalance ? (
                  <Chip
                    icon={<WalletIcon />}
                    label={`ආරම්භක (${formatDate(openingBalance.periodEndDate)}): අත ${formatCurrency(
                      openingBalance.endingCashOnHand
                    )} | බැංකු ${formatCurrency(openingBalance.endingBankDeposit)}`}
                    color="primary"
                    variant="outlined"
                    sx={{ bgcolor: "#fff", fontWeight: 600 }}
                  />
                ) : (
                  <Chip
                    icon={<WarningIcon />}
                    label="ආරම්භක ශේෂය තවමත් සකසා නැත"
                    color="warning"
                    variant="outlined"
                    sx={{ bgcolor: "#fff", fontWeight: 600 }}
                  />
                )}
                {isLoanTreasurer && (
                  <Button
                    size="small"
                    variant={openingBalance ? "outlined" : "contained"}
                    color={openingBalance ? "primary" : "warning"}
                    startIcon={openingBalance ? <EditIcon fontSize="small" /> : <AddIcon />}
                    onClick={handleOpenOpeningDialog}
                    sx={{ textTransform: "none", fontWeight: 600, bgcolor: openingBalance ? "#fff" : undefined }}
                  >
                    {openingBalance ? "ආරම්භක ශේෂය" : "ආරම්භක ශේෂය සකසන්න"}
                  </Button>
                )}
              </Box>
            </Box>

            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <Grid2 container spacing={2} alignItems="center">
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <DatePicker
                    label="ආරම්භක දිනය"
                    value={startDate}
                    onChange={(val) => {
                      setStartDate(val)
                      setHasLoadedReport(false)
                      setBalanceSummary(null)
                      setPayments([])
                    }}
                    format={LOAN_DATE_FORMAT}
                    slotProps={{ textField: { fullWidth: true, sx: { bgcolor: "#fff", borderRadius: 1 } } }}
                  />
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <DatePicker
                    label="අවසාන දිනය"
                    value={endDate}
                    onChange={(val) => {
                      setEndDate(val)
                      setHasLoadedReport(false)
                      setBalanceSummary(null)
                      setPayments([])
                    }}
                    format={LOAN_DATE_FORMAT}
                    slotProps={{ textField: { fullWidth: true, sx: { bgcolor: "#fff", borderRadius: 1 } } }}
                  />
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 4, md: 2 }}>
                  <Button
                    variant="contained"
                    onClick={() => fetchReportData()}
                    disabled={loading}
                    fullWidth
                    sx={{ height: 56, fontWeight: 700, borderRadius: 2, textTransform: "none" }}
                  >
                    {loading ? <CircularProgress size={22} color="inherit" /> : "වාර්තාව සකසන්න"}
                  </Button>
                </Grid2>
                <Grid2 size={{ xs: 6, sm: 4, md: 2 }}>
                  <Button
                    variant="outlined"
                    startIcon={<PrintIcon />}
                    onClick={handlePrint}
                    disabled={!hasLoadedReport}
                    fullWidth
                    sx={{ height: 56, fontWeight: 700, borderRadius: 2, textTransform: "none", bgcolor: "#fff" }}
                  >
                    මුද්‍රණය කරන්න
                  </Button>
                </Grid2>
                {isLoanTreasurer && (
                  <Grid2 size={{ xs: 6, sm: 4, md: 2 }}>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={savingReport ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
                      onClick={handleSavePeriodReport}
                      disabled={!hasLoadedReport || savingReport}
                      fullWidth
                      sx={{ height: 56, fontWeight: 700, borderRadius: 2, textTransform: "none" }}
                    >
                      {savedReport ? "යළි සුරකින්න" : "වාර්තාව සුරකින්න"}
                    </Button>
                  </Grid2>
                )}
              </Grid2>
            </LocalizationProvider>

            {/* Saved Reports Collapsible History */}
            {savedBalances.length > 0 && (
              <Accordion
                elevation={0}
                sx={{
                  mt: 2.5,
                  borderRadius: "10px !important",
                  border: "1px solid #cbd5e1",
                  bgcolor: "#fff",
                  "&:before": { display: "none" },
                }}
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <HistoryIcon color="primary" fontSize="small" />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#1565c0" }}>
                      සුරකින ලද ණය වාර්තා ({savedBalances.length})
                    </Typography>
                  </Box>
                </AccordionSummary>
                <AccordionDetails sx={{ pt: 0 }}>
                  {savedBalancesByYear.map(([year, docs]) => {
                    const isOpen = expandedYears[year] ?? year === savedBalancesByYear[0][0]
                    return (
                      <Box key={year} sx={{ mb: 1 }}>
                        <Button
                          size="small"
                          onClick={() => setExpandedYears((prev) => ({ ...prev, [year]: !isOpen }))}
                          endIcon={
                            <ExpandMoreIcon
                              sx={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "0.2s" }}
                            />
                          }
                          sx={{ textTransform: "none", fontWeight: 700, color: "#334155", mb: 0.5 }}
                        >
                          {year} වසර ({docs.length})
                        </Button>
                        {isOpen && (
                          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, pl: 1 }}>
                            {docs.map((report) => {
                              const isActive = savedReport?._id === report._id
                              return (
                                <Box
                                  key={report._id}
                                  sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    flexWrap: "wrap",
                                    gap: 1,
                                    p: 1,
                                    borderRadius: 1.5,
                                    border: isActive ? "1.5px solid #1976d2" : "1px solid #e2e8f0",
                                    bgcolor: isActive ? "#e3f2fd" : "#f8fafc",
                                  }}
                                >
                                  <Button
                                    size="small"
                                    onClick={() => handleSelectSavedReport(report)}
                                    sx={{ textTransform: "none", fontWeight: 600, textAlign: "left" }}
                                  >
                                    {formatSavedLabel(report)}
                                  </Button>
                                  {isLoanTreasurer && (
                                    <Box sx={{ display: "flex", gap: 0.5 }}>
                                      <Tooltip title="දින සංස්කරණය">
                                        <IconButton
                                          size="small"
                                          color="primary"
                                          onClick={() => handleOpenEditReportDates(report)}
                                        >
                                          <EditIcon fontSize="small" />
                                        </IconButton>
                                      </Tooltip>
                                      <Tooltip title="ඉවත් කරන්න">
                                        <IconButton
                                          size="small"
                                          color="error"
                                          onClick={() => handleDeleteSavedReport(report)}
                                        >
                                          <DeleteIcon fontSize="small" />
                                        </IconButton>
                                      </Tooltip>
                                    </Box>
                                  )}
                                </Box>
                              )
                            })}
                          </Box>
                        )}
                      </Box>
                    )
                  })}
                </AccordionDetails>
              </Accordion>
            )}
          </Paper>

          {/* Out-of-sync Banner */}
          {outOfSync && savedReport && (
            <Alert
              severity="warning"
              className="no-print"
              sx={{ mb: 3, borderRadius: 2 }}
              action={
                isLoanTreasurer ? (
                  <Button
                    color="warning"
                    size="small"
                    variant="contained"
                    startIcon={<RefreshIcon />}
                    disabled={savingReport}
                    onClick={() => handleSyncSavedReport(savedReport)}
                    sx={{ textTransform: "none", fontWeight: 700 }}
                  >
                    ශේෂය යාවත්කාලීන කරන්න
                  </Button>
                ) : null
              }
            >
              සුරැකි ශේෂය (අත ඉතිරි: {formatCurrency(savedReport.endingCashOnHand)} | බැංකු:{" "}
              {formatCurrency(savedReport.endingBankDeposit)}) වත්මන් දත්ත සමඟ වෙනස් වී ඇත (නව අත ඉතිරි:{" "}
              {formatCurrency(balanceSummary?.endingCashOnHand)} | නව බැංකු:{" "}
              {formatCurrency(balanceSummary?.endingBankDeposit)}).
            </Alert>
          )}

          {/* Print-only Header & Summary */}
          <Box className="print-only print-report-header">
            <Typography variant="h5" sx={{ fontWeight: "bold", textAlign: "center", color: "#000" }}>
              විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: "bold", textAlign: "center", color: "#000", mt: 0.5 }}>
              ණය ගෙවීම් සහ අරමුදල් වාර්තාව
            </Typography>
            <Typography variant="body2" sx={{ textAlign: "center", color: "#333", mt: 0.5 }}>
              කාල සීමාව: {startDate ? dayjs(startDate).format(LOAN_DATE_FORMAT) : "-"} සිට{" "}
              {endDate ? dayjs(endDate).format(LOAN_DATE_FORMAT) : "-"} දක්වා
            </Typography>
            {balanceSummary && metrics && (
              <Box className="print-summary-bar">
                <span><strong>ආරම්භක අත ඉතිරි:</strong> {formatCurrency(balanceSummary.openingCashOnHand)}</span>
                <span><strong>ආරම්භක බැංකු:</strong> {formatCurrency(balanceSummary.openingBankDeposit)}</span>
                <span><strong>මුළු ගෙවීම්:</strong> {formatCurrency(metrics.totalRepayments)}</span>
                <span><strong>නිකුත් කළ නව ණය:</strong> {formatCurrency(metrics.totalLoansIssued)}</span>
                <span><strong>අවසන් අත ඉතිරි:</strong> {formatCurrency(balanceSummary.endingCashOnHand)}</span>
                <span><strong>අවසන් බැංකු ශේෂය:</strong> {formatCurrency(balanceSummary.endingBankDeposit)}</span>
                <span><strong>මුළු අරමුදල:</strong> {formatCurrency(balanceSummary.totalFundAssets)}</span>
              </Box>
            )}
          </Box>

          {/* Cash-on-Hand & Summary Cards */}
          {hasLoadedReport && balanceSummary && metrics && (
            <>
              <Grid2 container spacing={2} sx={{ mb: 3 }} className="no-print">
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card elevation={0} sx={{ bgcolor: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 3, height: "100%" }}>
                    <CardContent>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                        <WalletIcon sx={{ color: "#047857", fontSize: 20 }} />
                        <Typography variant="caption" sx={{ color: "#047857", fontWeight: 700 }}>
                          අත ඉතිරි මුදල (Cash on Hand)
                        </Typography>
                      </Box>
                      <Typography variant="h6" sx={{ color: "#065f46", fontWeight: 800 }}>
                        {formatCurrency(balanceSummary.endingCashOnHand)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                        ආරම්භක: {formatCurrency(balanceSummary.openingCashOnHand)} | ශුද්ධ:{" "}
                        {metrics.netCashFlow >= 0 ? "+" : ""}
                        {formatCurrency(metrics.netCashFlow)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card elevation={0} sx={{ bgcolor: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 3, height: "100%" }}>
                    <CardContent>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                        <BankIcon sx={{ color: "#1d4ed8", fontSize: 20 }} />
                        <Typography variant="caption" sx={{ color: "#1d4ed8", fontWeight: 700 }}>
                          බැංකු ශේෂය (Bank Balance)
                        </Typography>
                      </Box>
                      <Typography variant="h6" sx={{ color: "#1e40af", fontWeight: 800 }}>
                        {formatCurrency(balanceSummary.endingBankDeposit)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                        ආරම්භක: {formatCurrency(balanceSummary.openingBankDeposit)} | මුළු අරමුදල:{" "}
                        {formatCurrency(balanceSummary.totalFundAssets)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card elevation={0} sx={{ bgcolor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 3, height: "100%" }}>
                    <CardContent>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                        <PaymentsIcon sx={{ color: "#15803d", fontSize: 20 }} />
                        <Typography variant="caption" sx={{ color: "#15803d", fontWeight: 700 }}>
                          මුළු ණය ගෙවීම් ({summary.totalPayments})
                        </Typography>
                      </Box>
                      <Typography variant="h6" sx={{ color: "#166534", fontWeight: 800 }}>
                        {formatCurrency(metrics.totalRepayments)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                        ණය: {formatCurrency(metrics.totalPrincipal)} | පොලී:{" "}
                        {formatCurrency(metrics.totalInterest + metrics.totalPenaltyInterest)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card elevation={0} sx={{ bgcolor: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 3, height: "100%" }}>
                    <CardContent>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                        <TrendingDownIcon sx={{ color: "#c2410c", fontSize: 20 }} />
                        <Typography variant="caption" sx={{ color: "#c2410c", fontWeight: 700 }}>
                          නිකුත් කළ නව ණය ({metrics.loansIssuedCount})
                        </Typography>
                      </Box>
                      <Typography variant="h6" sx={{ color: "#9a3412", fontWeight: 800 }}>
                        {formatCurrency(metrics.totalLoansIssued)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                        තැන්පතු: {formatCurrency(metrics.bankDeposits)} | ආපසු ගැනීම්:{" "}
                        {formatCurrency(metrics.bankWithdrawals)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>
              </Grid2>

              {/* Step-by-step Cash & Bank Breakdown */}
              <Paper
                elevation={0}
                className="no-print"
                sx={{ p: 2.5, borderRadius: 3, mb: 3, border: "1px solid #e2e8f0", bgcolor: "#f8fafc" }}
              >
                <Grid2 container spacing={3}>
                  <Grid2 size={{ xs: 12, md: 6 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#065f46", mb: 1 }}>
                      අත ඉතිරි මුදල් ගණනය (Cash Flow)
                    </Typography>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, fontSize: "0.85rem" }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                        <span>ආරම්භක අත ඉතිරි මුදල</span>
                        <strong>{formatCurrency(balanceSummary.openingCashOnHand)}</strong>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                        <span>+ ණය ගෙවීම් (මූලික + පොලී + දඩ පොලී)</span>
                        <span>+ {formatCurrency(metrics.totalRepayments)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                        <span>+ බැංකු මුදල් ආපසු ගැනීම</span>
                        <span>+ {formatCurrency(metrics.bankWithdrawals)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                        <span>+ වෙනත් ආදායම්</span>
                        <span>+ {formatCurrency(metrics.otherIncome)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#b91c1c" }}>
                        <span>− නිකුත් කළ නව ණය</span>
                        <span>− {formatCurrency(metrics.totalLoansIssued)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#b91c1c" }}>
                        <span>− බැංකු තැන්පතු</span>
                        <span>− {formatCurrency(metrics.bankDeposits)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#b91c1c" }}>
                        <span>− වෙනත් වියදම්</span>
                        <span>− {formatCurrency(metrics.otherExpense)}</span>
                      </Box>
                      <Divider sx={{ my: 0.5 }} />
                      <Box sx={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: "#065f46" }}>
                        <span>අවසන් අත ඉතිරි මුදල</span>
                        <span>{formatCurrency(balanceSummary.endingCashOnHand)}</span>
                      </Box>
                    </Box>
                  </Grid2>

                  <Grid2 size={{ xs: 12, md: 6 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#1e40af", mb: 1 }}>
                      බැංකු ගිණුම් ගණනය (Bank Account Flow)
                    </Typography>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, fontSize: "0.85rem" }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                        <span>ආරම්භක බැංකු ශේෂය</span>
                        <strong>{formatCurrency(balanceSummary.openingBankDeposit)}</strong>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                        <span>+ බැංකු තැන්පතු</span>
                        <span>+ {formatCurrency(metrics.bankDeposits)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
                        <span>+ බැංකු පොලී ආදායම</span>
                        <span>+ {formatCurrency(metrics.bankInterest)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#b91c1c" }}>
                        <span>− බැංකු මුදල් ආපසු ගැනීම</span>
                        <span>− {formatCurrency(metrics.bankWithdrawals)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", color: "#b91c1c" }}>
                        <span>− බැංකු ගාස්තු</span>
                        <span>− {formatCurrency(metrics.bankCharges)}</span>
                      </Box>
                      <Divider sx={{ my: 0.5 }} />
                      <Box sx={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: "#1e40af" }}>
                        <span>අවසන් බැංකු ශේෂය</span>
                        <span>{formatCurrency(balanceSummary.endingBankDeposit)}</span>
                      </Box>
                      <Box sx={{ display: "flex", justifyContent: "space-between", fontWeight: 800, color: "#0f172a", mt: 0.5 }}>
                        <span>මුළු ණය අරමුදල (අත ඉතිරි + බැංකු)</span>
                        <span>{formatCurrency(balanceSummary.totalFundAssets)}</span>
                      </Box>
                    </Box>
                  </Grid2>
                </Grid2>
              </Paper>
            </>
          )}

          {/* Loan Repayments Table */}
          <Paper elevation={0} className="print-table-paper" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 3, mb: 3, border: "1px solid #e2e8f0" }}>
            <Typography variant="subtitle1" className="print-section-title" sx={{ mb: 1.5, color: "#1565c0", fontWeight: 700 }}>
              1. ණය ගෙවීම් විස්තර
            </Typography>
            {payments.length > 0 ? (
              <TableContainer className="print-table-wrapper" sx={{ borderRadius: 2 }}>
                <Table size="small" className="print-table">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: "#e3f2fd" }}>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>දිනය</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>සා. අංකය</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>සාමාජිකයා</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>ණය අංකය</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>මුළු මුදල</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>ණය මුදල</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>පොලිය</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>දඩ පොලිය</TableCell>
                      {isLoanTreasurer && (
                        <TableCell align="center" sx={{ fontWeight: 700, fontSize: "0.78rem" }} className="no-print">ක්‍රියා</TableCell>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {payments.map((payment, index) => (
                      <TableRow key={payment._id || index} hover>
                        <TableCell sx={{ fontSize: "0.78rem", whiteSpace: "nowrap" }}>{formatDate(payment.paymentDate)}</TableCell>
                        <TableCell sx={{ fontSize: "0.78rem" }}>{payment.memberId?.member_id || "N/A"}</TableCell>
                        <TableCell sx={{ fontSize: "0.78rem" }}>{payment.memberId?.name || "N/A"}</TableCell>
                        <TableCell sx={{ fontSize: "0.78rem" }}>{payment.loanId?.loanNumber || "N/A"}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem", whiteSpace: "nowrap" }}>
                          {formatCurrency(payment.amount)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: "0.78rem", whiteSpace: "nowrap" }}>
                          {formatCurrency(payment.principalAmount)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: "0.78rem", whiteSpace: "nowrap" }}>
                          {formatCurrency(payment.interestAmount)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: "0.78rem", whiteSpace: "nowrap" }}>
                          {formatCurrency(payment.penaltyInterestAmount)}
                        </TableCell>
                        {isLoanTreasurer && (
                          <TableCell align="center" className="no-print" sx={{ whiteSpace: "nowrap" }}>
                            <IconButton size="small" color="primary" onClick={() => handleEditPayment(payment)}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton size="small" color="error" onClick={() => handleDeleteClick(payment)}>
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                    <TableRow sx={{ backgroundColor: "#f1f5f9" }}>
                      <TableCell colSpan={4} sx={{ fontWeight: 700 }}>මුළු එකතුව</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{formatCurrency(summary.totalAmount)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{formatCurrency(summary.totalPrincipal)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{formatCurrency(summary.totalInterest)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{formatCurrency(summary.totalPenaltyInterest)}</TableCell>
                      {isLoanTreasurer && <TableCell className="no-print" />}
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
                {hasLoadedReport
                  ? "තෝරාගත් කාල සීමාව තුළ ණය ගෙවීම් නොමැත."
                  : "දින පරාසය තෝරා \"වාර්තාව සකසන්න\" ක්ලික් කරන්න."}
              </Typography>
            )}
          </Paper>

          {/* New Loans Issued Table */}
          {hasLoadedReport && (
            <Paper
              elevation={0}
              className={`print-table-paper ${issuedLoans.length === 0 ? "no-print" : ""}`}
              sx={{ p: { xs: 2, sm: 3 }, borderRadius: 3, mb: 3, border: "1px solid #e2e8f0" }}
            >
              <Typography variant="subtitle1" className="print-section-title" sx={{ mb: 1.5, color: "#c2410c", fontWeight: 700 }}>
                2. නිකුත් කළ නව ණය ({issuedLoans.length})
              </Typography>
              {issuedLoans.length > 0 ? (
                <TableContainer className="print-table-wrapper">
                  <Table size="small" className="print-table">
                    <TableHead>
                      <TableRow sx={{ backgroundColor: "#fff7ed" }}>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>දිනය</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>ණය අංකය</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>සා. අංකය</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>සාමාජිකයා</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem" }}>ණය මුදල</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {issuedLoans.map((loan) => (
                        <TableRow key={loan._id} hover>
                          <TableCell sx={{ fontSize: "0.78rem", whiteSpace: "nowrap" }}>{formatDate(loan.loanDate)}</TableCell>
                          <TableCell sx={{ fontSize: "0.78rem" }}>{loan.loanNumber}</TableCell>
                          <TableCell sx={{ fontSize: "0.78rem" }}>{loan.memberId?.member_id || "N/A"}</TableCell>
                          <TableCell sx={{ fontSize: "0.78rem" }}>{loan.memberId?.name || "N/A"}</TableCell>
                          <TableCell align="right" sx={{ fontSize: "0.78rem", fontWeight: 700, whiteSpace: "nowrap" }}>
                            {formatCurrency(loan.loanAmount)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ backgroundColor: "#f1f5f9" }}>
                        <TableCell colSpan={4} sx={{ fontWeight: 700 }}>මුළු නිකුත් කළ ණය මුදල</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                          {formatCurrency(metrics?.totalLoansIssued || 0)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
                  තෝරාගත් කාල සීමාව තුළ නව ණය නිකුත් කර නොමැත.
                </Typography>
              )}
            </Paper>
          )}

          {/* Bank & Loan Fund Transactions Table */}
          {hasLoadedReport && (
            <Paper
              elevation={0}
              className={`print-table-paper ${fundTransactions.length === 0 ? "no-print" : ""}`}
              sx={{ p: { xs: 2, sm: 3 }, borderRadius: 3, mb: 3, border: "1px solid #e2e8f0" }}
            >
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1.5, mb: 1.5 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <SwapIcon color="primary" fontSize="small" className="no-print" />
                  <Typography variant="subtitle1" className="print-section-title" sx={{ color: "#1e40af", fontWeight: 700 }}>
                    3. බැංකු සහ ණය අරමුදල් ගනුදෙනු ({fundTransactions.length})
                  </Typography>
                </Box>
                {isLoanTreasurer && (
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={handleOpenAddTx}
                    className="no-print"
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    ගනුදෙනුවක් එක් කරන්න
                  </Button>
                )}
              </Box>
              {fundTransactions.length > 0 ? (
                <TableContainer className="print-table-wrapper">
                  <Table size="small" className="print-table">
                    <TableHead>
                      <TableRow sx={{ backgroundColor: "#eff6ff" }}>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>දිනය</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>වර්ගය</TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.78rem" }}>විස්තරය</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.78rem" }}>මුදල</TableCell>
                        {isLoanTreasurer && (
                          <TableCell align="center" sx={{ fontWeight: 700, fontSize: "0.78rem" }} className="no-print">ක්‍රියා</TableCell>
                        )}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {fundTransactions.map((tx) => {
                        const info = TX_TYPE_MAP[tx.type] || { label: tx.type, color: "default" }
                        return (
                          <TableRow key={tx._id} hover>
                            <TableCell sx={{ fontSize: "0.78rem", whiteSpace: "nowrap" }}>{formatDate(tx.date)}</TableCell>
                            <TableCell sx={{ fontSize: "0.78rem" }}>
                              <Chip size="small" label={info.label} color={info.color} variant="outlined" />
                            </TableCell>
                            <TableCell sx={{ fontSize: "0.78rem" }}>{tx.description || "-"}</TableCell>
                            <TableCell align="right" sx={{ fontSize: "0.78rem", fontWeight: 700, whiteSpace: "nowrap" }}>
                              {formatCurrency(tx.amount)}
                            </TableCell>
                            {isLoanTreasurer && (
                              <TableCell align="center" className="no-print" sx={{ whiteSpace: "nowrap" }}>
                                <IconButton size="small" color="primary" onClick={() => handleOpenEditTx(tx)}>
                                  <EditIcon fontSize="small" />
                                </IconButton>
                                <IconButton size="small" color="error" onClick={() => handleDeleteTx(tx)}>
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </TableCell>
                            )}
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
                  තෝරාගත් කාල සීමාව තුළ බැංකු හෝ අමතර අරමුදල් ගනුදෙනු නොමැත.
                </Typography>
              )}
            </Paper>
          )}

          {/* Report Footer for print */}
          <Box sx={{ mt: 4, textAlign: "center" }} className="print-only">
            <Typography variant="body2" color="textSecondary">
              වාර්තාව සකස් කළ දිනය: {dayjs().format(LOAN_DATE_FORMAT)}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය - ණය භාණ්ඩාගාරික වාර්තාව
            </Typography>
          </Box>
        </Box>
      </section>

      {/* Opening Balance Dialog */}
      <Dialog open={openingDialogOpen} onClose={() => setOpeningDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>ණය අරමුදල් ආරම්භක ශේෂය</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
              <Alert severity="info" sx={{ fontSize: "0.8rem" }}>
                මෙම දිනය අවසානයේ පැවති අත ඉතිරි හා බැංකු ශේෂය ඇතුළත් කරන්න. ඊළඟ දිනයේ සිට සියලු ගනුදෙනු මෙයට එකතු/අඩු කෙරේ.
              </Alert>
              <DatePicker
                label="ශේෂය අදාළ දිනය"
                value={openingForm.asOfDate}
                onChange={(val) => setOpeningForm((prev) => ({ ...prev, asOfDate: val }))}
                format={LOAN_DATE_FORMAT}
                slotProps={{ textField: { fullWidth: true } }}
              />
              <TextField
                fullWidth
                type="number"
                label="ආරම්භක අත ඉතිරි මුදල (LKR)"
                value={openingForm.cashOnHand}
                onChange={(e) => setOpeningForm((prev) => ({ ...prev, cashOnHand: e.target.value }))}
              />
              <TextField
                fullWidth
                type="number"
                label="ආරම්භක බැංකු ශේෂය (LKR)"
                value={openingForm.bankDeposit}
                onChange={(e) => setOpeningForm((prev) => ({ ...prev, bankDeposit: e.target.value }))}
              />
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpeningDialogOpen(false)}>අවලංගු කරන්න</Button>
          <Button onClick={handleSaveOpeningBalance} variant="contained" disabled={savingReport} startIcon={<SaveIcon />}>
            සුරකින්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Saved Report Dates Dialog */}
      <Dialog open={editReportDialogOpen} onClose={() => setEditReportDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>වාර්තා දින සංස්කරණය</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
              <DatePicker
                label="ආරම්භක දිනය"
                value={editReportForm.startDate}
                onChange={(val) => setEditReportForm((prev) => ({ ...prev, startDate: val }))}
                format={LOAN_DATE_FORMAT}
                slotProps={{ textField: { fullWidth: true } }}
              />
              <DatePicker
                label="අවසාන දිනය"
                value={editReportForm.endDate}
                onChange={(val) => setEditReportForm((prev) => ({ ...prev, endDate: val }))}
                format={LOAN_DATE_FORMAT}
                slotProps={{ textField: { fullWidth: true } }}
              />
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditReportDialogOpen(false)}>අවලංගු කරන්න</Button>
          <Button onClick={handleSaveEditReportDates} variant="contained" disabled={savingReport} startIcon={<SaveIcon />}>
            යාවත්කාලීන කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add / Edit Loan Fund Transaction Dialog */}
      <Dialog open={txDialogOpen} onClose={() => setTxDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editingTx ? "ගනුදෙනුව සංස්කරණය" : "නව අරමුදල් ගනුදෙනුවක්"}</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
              <DatePicker
                label="දිනය"
                value={txForm.date}
                onChange={(val) => setTxForm((prev) => ({ ...prev, date: val }))}
                format={LOAN_DATE_FORMAT}
                slotProps={{ textField: { fullWidth: true } }}
              />
              <FormControl fullWidth>
                <InputLabel>ගනුදෙනු වර්ගය</InputLabel>
                <Select
                  label="ගනුදෙනු වර්ගය"
                  value={txForm.type}
                  onChange={(e) => setTxForm((prev) => ({ ...prev, type: e.target.value }))}
                >
                  {TX_TYPE_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                fullWidth
                type="number"
                label="මුදල (LKR)"
                inputProps={{ min: 0 }}
                value={txForm.amount}
                onChange={(e) => setTxForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
              <TextField
                fullWidth
                label="විස්තරය (විකල්ප)"
                value={txForm.description}
                onChange={(e) => setTxForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTxDialogOpen(false)}>අවලංගු කරන්න</Button>
          <Button onClick={handleSaveTx} variant="contained" disabled={savingReport} startIcon={<SaveIcon />}>
            සුරකින්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Payment Dialog */}
      <Dialog open={editingPayment !== null} onClose={handleCancelEdit} maxWidth="sm" fullWidth>
        <DialogTitle>ගෙවීම සංස්කරණය කරන්න</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 2 }}>
              <DatePicker
                label="ගෙවීමේ දිනය"
                value={editFormData.paymentDate}
                onChange={(newValue) => setEditFormData({ ...editFormData, paymentDate: newValue })}
                format={LOAN_DATE_FORMAT}
                slotProps={{ textField: { fullWidth: true } }}
              />
              <TextField
                fullWidth
                label="ණය මුදල"
                type="number"
                value={editFormData.principalAmount}
                onChange={(e) => {
                  const value = e.target.value
                  setEditFormData({
                    ...editFormData,
                    principalAmount: value === "" ? "" : parseFloat(value) || 0,
                  })
                }}
              />
              <TextField
                fullWidth
                label="පොලිය"
                type="number"
                value={editFormData.interestAmount}
                onChange={(e) => {
                  const value = e.target.value
                  setEditFormData({
                    ...editFormData,
                    interestAmount: value === "" ? "" : parseFloat(value) || 0,
                  })
                }}
              />
              <TextField
                fullWidth
                label="දඩ පොලිය"
                type="number"
                value={editFormData.penaltyInterestAmount}
                onChange={(e) => {
                  const value = e.target.value
                  setEditFormData({
                    ...editFormData,
                    penaltyInterestAmount: value === "" ? "" : parseFloat(value) || 0,
                  })
                }}
              />
              <Typography variant="h6" sx={{ marginTop: 1 }}>
                මුළු මුදල:{" "}
                {formatCurrency(
                  (parseFloat(editFormData.principalAmount) || 0) +
                    (parseFloat(editFormData.interestAmount) || 0) +
                    (parseFloat(editFormData.penaltyInterestAmount) || 0)
                )}
              </Typography>
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelEdit} startIcon={<CancelIcon />}>
            අවලංගු කරන්න
          </Button>
          <Button
            onClick={handleSaveEdit}
            variant="contained"
            startIcon={<SaveIcon />}
            disabled={
              !editingPayment ||
              !editFormData.paymentDate?.isValid() ||
              !(
                (parseFloat(editFormData.principalAmount) || 0) !==
                  (parseFloat(editingPayment.principalAmount) || 0) ||
                (parseFloat(editFormData.interestAmount) || 0) !==
                  (parseFloat(editingPayment.interestAmount) || 0) ||
                (parseFloat(editFormData.penaltyInterestAmount) || 0) !==
                  (parseFloat(editingPayment.penaltyInterestAmount) || 0) ||
                editFormData.paymentDate.format("YYYY-MM-DD") !==
                  (editingPayment.paymentDate && dayjs(editingPayment.paymentDate).isValid()
                    ? dayjs(editingPayment.paymentDate).format("YYYY-MM-DD")
                    : "")
              )
            }
          >
            සුරකින්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Payment Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={handleDeleteCancel}>
        <DialogTitle>ගෙවීම ඉවත් කරන්න</DialogTitle>
        <DialogContent>
          <Typography>ඔබට මෙම ගෙවීම ස්ථිරවම ඉවත් කිරීමට අවශ්‍යද?</Typography>
          {paymentToDelete && (
            <Box sx={{ marginTop: 2, padding: 2, backgroundColor: "#f5f5f5", borderRadius: 1 }}>
              <Typography><strong>සාමාජිකයා:</strong> {paymentToDelete.memberId?.name}</Typography>
              <Typography><strong>ණය අංකය:</strong> {paymentToDelete.loanId?.loanNumber}</Typography>
              <Typography><strong>මුදල:</strong> {formatCurrency(paymentToDelete.amount)}</Typography>
              <Typography><strong>දිනය:</strong> {formatDate(paymentToDelete.paymentDate)}</Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>අවලංගු කරන්න</Button>
          <Button onClick={handleDeleteConfirm} variant="contained" color="error" startIcon={<DeleteIcon />}>
            ඉවත් කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onClose={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={confirmState.onConfirm || (() => {})}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4500}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
          severity={snackbar.severity}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }

          header,
          nav,
          footer,
          .site-header,
          .site-nav,
          .MuiAppBar-root,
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
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .loan-payments-report-section,
          .loan-payments-report-container {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
          }

          .print-report-header {
            border-bottom: 2px solid #000;
            padding-bottom: 8px;
            margin-bottom: 12px;
          }

          .print-summary-bar {
            display: flex !important;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 6px 12px;
            margin-top: 8px;
            padding: 6px 8px;
            border: 1px solid #999;
            background: #f5f5f5 !important;
            font-size: 10px;
          }

          .print-section-title {
            color: #000 !important;
            font-size: 12px !important;
            margin: 10px 0 6px !important;
          }

          .print-table-paper {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 0 10px 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
          }

          .print-table-wrapper {
            overflow: visible !important;
            max-width: 100% !important;
            min-width: 0 !important;
            width: 100% !important;
            border-radius: 0 !important;
          }

          .print-table {
            table-layout: auto !important;
            min-width: 0 !important;
            width: 100% !important;
            border-collapse: collapse !important;
          }

          .print-table thead {
            display: table-header-group;
          }

          .print-table tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }

          .print-table th,
          .print-table td {
            border: 1px solid #999 !important;
            padding: 4px 6px !important;
            font-size: 10.5px !important;
            color: #000 !important;
            white-space: normal !important;
            overflow: visible !important;
            text-overflow: clip !important;
          }

          .print-table thead th {
            background-color: #e8e8e8 !important;
            font-weight: bold !important;
          }
        }

        @media screen {
          .print-only {
            display: none !important;
          }
        }
      `}</style>
    </Layout>
  )
}
