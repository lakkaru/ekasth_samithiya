import React, { useCallback, useEffect, useState } from "react"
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
  Add as AddIcon,
  Assessment as AssessmentIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Save as SaveIcon,
  Search as SearchIcon,
  SwapHoriz as SwapIcon,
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

const VIEWER_ROLES = [
  "loan-treasurer",
  "auditor",
  "chairman",
  "super-admin",
  "secretary",
  "vice-chairman",
]

const TX_TYPE_OPTIONS = [
  {
    value: "other_expense",
    label: "අමතර වියදම් (Extra Expense)",
    shortLabel: "අමතර වියදම්",
    color: "error",
    effectLabel: "− අත ඉතිරි",
    requiresDescription: true,
  },
  {
    value: "other_income",
    label: "අමතර ආදායම් (Extra Income)",
    shortLabel: "අමතර ආදායම්",
    color: "success",
    effectLabel: "+ අත ඉතිරි",
    requiresDescription: true,
  },
  {
    value: "bank_deposit",
    label: "බැංකු තැන්පතු (Bank Deposit)",
    shortLabel: "බැංකු තැන්පතු",
    color: "info",
    effectLabel: "− අත ඉතිරි | + බැංකු",
    requiresDescription: false,
  },
  {
    value: "bank_withdrawal",
    label: "බැංකු මුදල් ආපසු ගැනීම (Bank Withdrawal)",
    shortLabel: "බැංකු ආපසු ගැනීම",
    color: "secondary",
    effectLabel: "+ අත ඉතිරි | − බැංකු",
    requiresDescription: false,
  },
  {
    value: "bank_interest",
    label: "බැංකු පොලී ආදායම (Bank Interest)",
    shortLabel: "බැංකු පොලී ආදායම",
    color: "success",
    effectLabel: "+ බැංකු",
    requiresDescription: false,
  },
  {
    value: "bank_charge",
    label: "බැංකු ගාස්තු (Bank Charges)",
    shortLabel: "බැංකු ගාස්තු",
    color: "error",
    effectLabel: "− බැංකු",
    requiresDescription: false,
  },
]

const TX_TYPE_MAP = TX_TYPE_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt
  return acc
}, {})

const EXPENSE_CATEGORIES = [
  "ලිපිද්‍රව්‍ය / කාර්යාල වියදම්",
  "මුද්‍රණ / ඡායාපිටපත්",
  "ප්‍රවාහන වියදම්",
  "සභා / සංග්‍රහ වියදම්",
  "වෙනත් වියදම්",
]

const INCOME_CATEGORIES = [
  "අයදුම්පත් ගාස්තු",
  "පරිත්‍යාග",
  "ප්‍රධාන අරමුදලින් ලැබීම්",
  "මුද්දර / ලිපිද්‍රව්‍ය ගාස්තු",
  "වෙනත් ආදායම්",
]

const getCategoriesForType = (type) => {
  if (type === "other_expense") return EXPENSE_CATEGORIES
  if (type === "other_income") return INCOME_CATEGORIES
  return []
}

export default function LoanFundTransactions() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Add form state (default: extra expense)
  const [form, setForm] = useState({
    date: dayjs(),
    type: "other_expense",
    category: EXPENSE_CATEGORIES[0],
    amount: "",
    description: "",
  })

  // Filter & history state
  const [filterStart, setFilterStart] = useState(dayjs().startOf("year"))
  const [filterEnd, setFilterEnd] = useState(dayjs())
  const [filterType, setFilterType] = useState("")
  const [transactions, setTransactions] = useState([])
  const [totals, setTotals] = useState({
    bank_deposit: 0,
    bank_withdrawal: 0,
    bank_interest: 0,
    bank_charge: 0,
    other_income: 0,
    other_expense: 0,
    totalCount: 0,
  })

  // Edit dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingTx, setEditingTx] = useState(null)
  const [editForm, setEditForm] = useState({
    date: dayjs(),
    type: "other_expense",
    category: "",
    amount: "",
    description: "",
  })

  // Delete confirm state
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

  const handleAuthStateChange = useCallback(({ isAuthenticated: auth, roles: userRoles }) => {
    setIsAuthenticated(auth)
    setRoles(userRoles || [])
    if (!auth || !(userRoles || []).some((r) => VIEWER_ROLES.includes(r))) {
      navigate("/login/user-login")
    }
  }, [])

  const fetchTransactions = useCallback(
    async (s = filterStart, e = filterEnd, t = filterType) => {
      setLoading(true)
      try {
        const params = {}
        if (s && dayjs(s).isValid()) params.startDate = dayjs(s).toISOString()
        if (e && dayjs(e).isValid()) params.endDate = dayjs(e).toISOString()
        if (t) params.type = t

        const res = await api.get(`${baseUrl}/loan-balance/transactions`, { params })
        if (res.data?.success) {
          setTransactions(res.data.transactions || [])
          setTotals(
            res.data.totals || {
              bank_deposit: 0,
              bank_withdrawal: 0,
              bank_interest: 0,
              bank_charge: 0,
              other_income: 0,
              other_expense: 0,
              totalCount: 0,
            }
          )
        }
      } catch (err) {
        console.error("Error loading loan fund transactions:", err)
        showMessage(
          err.response?.data?.message || "ගනුදෙනු ලබා ගැනීමේදී දෝෂයක් සිදුවිය",
          "error"
        )
      } finally {
        setLoading(false)
      }
    },
    [filterStart, filterEnd, filterType]
  )

  useEffect(() => {
    if (!isAuthenticated) return
    if (!roles.some((r) => VIEWER_ROLES.includes(r))) return
    fetchTransactions(filterStart, filterEnd, filterType)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, roles])

  const handleTypeChange = (nextType) => {
    const cats = getCategoriesForType(nextType)
    setForm((prev) => ({
      ...prev,
      type: nextType,
      category: cats.length > 0 ? cats[0] : "",
    }))
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    const amountNum = Number(form.amount)
    const typeInfo = TX_TYPE_MAP[form.type]

    if (!form.date || !dayjs(form.date).isValid()) {
      showMessage("වලංගු දිනයක් තෝරන්න", "warning")
      return
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showMessage("ධන මුදල් අගයක් ඇතුළත් කරන්න", "warning")
      return
    }
    if (typeInfo?.requiresDescription && !form.description.trim()) {
      showMessage("කරුණාකර ගනුදෙනුවේ විස්තරය ඇතුළත් කරන්න", "warning")
      return
    }

    setSaving(true)
    try {
      await api.post(`${baseUrl}/loan-balance/transactions`, {
        date: dayjs(form.date).toISOString(),
        type: form.type,
        category: getCategoriesForType(form.type).length > 0 ? form.category : "",
        amount: amountNum,
        description: form.description.trim(),
      })
      showMessage("ගනුදෙනුව සාර්ථකව එක් කරන ලදී")
      setForm((prev) => ({
        ...prev,
        amount: "",
        description: "",
      }))
      await fetchTransactions(filterStart, filterEnd, filterType)
    } catch (err) {
      showMessage(err.response?.data?.message || "ගනුදෙනුව එක් කිරීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSaving(false)
    }
  }

  const handleOpenEdit = (tx) => {
    const cats = getCategoriesForType(tx.type)
    setEditingTx(tx)
    setEditForm({
      date: dayjs(tx.date),
      type: tx.type,
      category: tx.category || (cats.length > 0 ? cats[0] : ""),
      amount: String(tx.amount),
      description: tx.description || "",
    })
    setEditDialogOpen(true)
  }

  const handleSaveEdit = async () => {
    const amountNum = Number(editForm.amount)
    const typeInfo = TX_TYPE_MAP[editForm.type]

    if (!editForm.date || !dayjs(editForm.date).isValid()) {
      showMessage("වලංගු දිනයක් තෝරන්න", "warning")
      return
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showMessage("ධන මුදල් අගයක් ඇතුළත් කරන්න", "warning")
      return
    }
    if (typeInfo?.requiresDescription && !editForm.description.trim()) {
      showMessage("කරුණාකර ගනුදෙනුවේ විස්තරය ඇතුළත් කරන්න", "warning")
      return
    }

    setSaving(true)
    try {
      await api.put(`${baseUrl}/loan-balance/transactions/${editingTx._id}`, {
        date: dayjs(editForm.date).toISOString(),
        type: editForm.type,
        category: getCategoriesForType(editForm.type).length > 0 ? editForm.category : "",
        amount: amountNum,
        description: editForm.description.trim(),
      })
      showMessage("ගනුදෙනුව සාර්ථකව යාවත්කාලීන කරන ලදී")
      setEditDialogOpen(false)
      setEditingTx(null)
      await fetchTransactions(filterStart, filterEnd, filterType)
    } catch (err) {
      showMessage(err.response?.data?.message || "ගනුදෙනුව යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (tx) => {
    const label = TX_TYPE_MAP[tx.type]?.shortLabel || tx.type
    setConfirmState({
      open: true,
      title: "ගනුදෙනුව ඉවත් කිරීම",
      message: `${formatLoanDate(tx.date)} — ${label} (${formatCurrency(tx.amount)}) ඉවත් කරන්නද?`,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }))
        setSaving(true)
        try {
          await api.delete(`${baseUrl}/loan-balance/transactions/${tx._id}`)
          showMessage("ගනුදෙනුව සාර්ථකව ඉවත් කරන ලදී")
          await fetchTransactions(filterStart, filterEnd, filterType)
        } catch (err) {
          showMessage(err.response?.data?.message || "ගනුදෙනුව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය", "error")
        } finally {
          setSaving(false)
        }
      },
    })
  }

  if (!isAuthenticated) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Box sx={{ p: 4, textAlign: "center" }}>
          <Typography>පුරනය වන්න...</Typography>
        </Box>
      </Layout>
    )
  }

  const activeTypeInfo = TX_TYPE_MAP[form.type]

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ maxWidth: 1280, mx: "auto", px: { xs: 1.5, sm: 3 }, py: 3 }}>
        {/* Header Banner */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            mb: 3,
            borderRadius: 3,
            color: "#fff",
            background: "linear-gradient(135deg, #0f766e 0%, #1d4ed8 100%)",
          }}
        >
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 2,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Avatar sx={{ bgcolor: "rgba(255,255,255,0.2)", width: 52, height: 52 }}>
                <SwapIcon sx={{ fontSize: 28, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 700, fontSize: { xs: "1.2rem", sm: "1.55rem" } }}>
                  ණය අරමුදල් ආදායම්, වියදම් සහ බැංකු ගනුදෙනු
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.9, mt: 0.3 }}>
                  මෙහි සටහන් කරන සියලු ගනුදෙනු ණය ගෙවීම් වාර්තාවේ අත ඉතිරි සහ බැංකු ශේෂයට ස්වයංක්‍රීයව බලපායි.
                </Typography>
              </Box>
            </Box>

            <Button
              variant="contained"
              startIcon={<AssessmentIcon />}
              onClick={() => navigate("/loan/payments-report")}
              sx={{
                bgcolor: "rgba(255,255,255,0.2)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.45)",
                textTransform: "none",
                fontWeight: 700,
                borderRadius: 2,
                "&:hover": { bgcolor: "rgba(255,255,255,0.3)" },
              }}
            >
              ණය අරමුදල් වාර්තාව
            </Button>
          </Box>
        </Paper>

        {/* Add Form Card (loan-treasurer only) */}
        {isLoanTreasurer && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1,
                  mb: 2.5,
                }}
              >
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f766e" }}>
                  නව ආදායමක් / වියදමක් / බැංකු ගනුදෙනුවක් එක් කරන්න
                </Typography>
                {activeTypeInfo && (
                  <Chip
                    size="small"
                    color={activeTypeInfo.color}
                    variant="outlined"
                    label={`බලපෑම: ${activeTypeInfo.effectLabel}`}
                    sx={{ fontWeight: 700 }}
                  />
                )}
              </Box>

              <Box component="form" onSubmit={handleCreate}>
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <Grid2 container spacing={2} alignItems="flex-start">
                    <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                      <DatePicker
                        label="දිනය"
                        value={form.date}
                        onChange={(val) => setForm((prev) => ({ ...prev, date: val }))}
                        format={LOAN_DATE_FORMAT}
                        slotProps={{ textField: { fullWidth: true } }}
                      />
                    </Grid2>
                    <Grid2 size={{ xs: 12, sm: 6, md: 4 }}>
                      <FormControl fullWidth>
                        <InputLabel>ගනුදෙනු වර්ගය</InputLabel>
                        <Select
                          label="ගනුදෙනු වර්ගය"
                          value={form.type}
                          onChange={(e) => handleTypeChange(e.target.value)}
                        >
                          {TX_TYPE_OPTIONS.map((opt) => (
                            <MenuItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </Grid2>
                    <Grid2 size={{ xs: 12, sm: 6, md: 2.5 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="මුදල (LKR)"
                        inputProps={{ min: 0, step: "0.01" }}
                        value={form.amount}
                        onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                      />
                    </Grid2>
                    {getCategoriesForType(form.type).length > 0 && (
                      <Grid2 size={{ xs: 12, sm: 6, md: 2.5 }}>
                        <FormControl fullWidth>
                          <InputLabel>
                            {form.type === "other_income" ? "ආදායම් කාණ්ඩය" : "වියදම් කාණ්ඩය"}
                          </InputLabel>
                          <Select
                            label={
                              form.type === "other_income" ? "ආදායම් කාණ්ඩය" : "වියදම් කාණ්ඩය"
                            }
                            value={form.category}
                            onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                          >
                            {getCategoriesForType(form.type).map((cat) => (
                              <MenuItem key={cat} value={cat}>
                                {cat}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid2>
                    )}
                    <Grid2 size={{ xs: 12, md: 9.5 }}>
                      <TextField
                        fullWidth
                        label={
                          activeTypeInfo?.requiresDescription
                            ? "විස්තරය (අත්‍යවශ්‍යයි)"
                            : "විස්තරය (විකල්ප)"
                        }
                        placeholder="උදා: අයදුම්පත් ගාස්තු, රිසිට් පොත් මිලදී ගැනීම, බැංකු තැන්පතු..."
                        value={form.description}
                        onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                      />
                    </Grid2>
                    <Grid2 size={{ xs: 12, md: 2.5 }}>
                      <Button
                        type="submit"
                        fullWidth
                        variant="contained"
                        disabled={saving}
                        startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <AddIcon />}
                        sx={{
                          height: 56,
                          borderRadius: 2,
                          textTransform: "none",
                          fontWeight: 700,
                          bgcolor: "#0f766e",
                          "&:hover": { bgcolor: "#115e59" },
                        }}
                      >
                        එක් කරන්න
                      </Button>
                    </Grid2>
                  </Grid2>
                </LocalizationProvider>
              </Box>
            </CardContent>
          </Card>
        )}

        {/* Filter & History Table */}
        <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a", mb: 2 }}>
              ගනුදෙනු ඉතිහාසය
            </Typography>

            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <Grid2 container spacing={2} alignItems="center" sx={{ mb: 2.5 }}>
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <DatePicker
                    label="ආරම්භක දිනය"
                    value={filterStart}
                    onChange={(val) => {
                      setFilterStart(val)
                      fetchTransactions(val, filterEnd, filterType)
                    }}
                    format={LOAN_DATE_FORMAT}
                    slotProps={{ textField: { fullWidth: true, size: "small" } }}
                  />
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <DatePicker
                    label="අවසාන දිනය"
                    value={filterEnd}
                    onChange={(val) => {
                      setFilterEnd(val)
                      fetchTransactions(filterStart, val, filterType)
                    }}
                    format={LOAN_DATE_FORMAT}
                    slotProps={{ textField: { fullWidth: true, size: "small" } }}
                  />
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 8, md: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>වර්ගය</InputLabel>
                    <Select
                      label="වර්ගය"
                      value={filterType}
                      onChange={(e) => {
                        const next = e.target.value
                        setFilterType(next)
                        fetchTransactions(filterStart, filterEnd, next)
                      }}
                    >
                      <MenuItem value="">සියලු ගනුදෙනු</MenuItem>
                      {TX_TYPE_OPTIONS.map((opt) => (
                        <MenuItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 4, md: 2 }}>
                  <Button
                    fullWidth
                    variant="outlined"
                    startIcon={<SearchIcon />}
                    onClick={() => fetchTransactions(filterStart, filterEnd, filterType)}
                    disabled={loading}
                    sx={{ height: 40, textTransform: "none", fontWeight: 600 }}
                  >
                    සොයන්න
                  </Button>
                </Grid2>
              </Grid2>
            </LocalizationProvider>

            {/* Summary Chips */}
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 2.5 }}>
              <Chip
                label={`අමතර ආදායම්: ${formatCurrency(totals.other_income)}`}
                color="success"
                variant="outlined"
                sx={{ fontWeight: 700 }}
              />
              <Chip
                label={`අමතර වියදම්: ${formatCurrency(totals.other_expense)}`}
                color="error"
                variant="outlined"
                sx={{ fontWeight: 700 }}
              />
              <Chip
                label={`බැංකු තැන්පතු: ${formatCurrency(totals.bank_deposit)}`}
                color="info"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
              <Chip
                label={`බැංකු ආපසු ගැනීම්: ${formatCurrency(totals.bank_withdrawal)}`}
                color="secondary"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
              <Chip
                label={`බැංකු පොලී: ${formatCurrency(totals.bank_interest)}`}
                color="success"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
              <Chip
                label={`බැංකු ගාස්තු: ${formatCurrency(totals.bank_charge)}`}
                color="error"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
            </Box>

            {loading ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
                <CircularProgress />
              </Box>
            ) : transactions.length === 0 ? (
              <Alert severity="info" sx={{ borderRadius: 2 }}>
                තෝරාගත් කාල සීමාව තුළ ගනුදෙනු සටහන් කර නොමැත.
              </Alert>
            ) : (
              <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                      <TableCell sx={{ fontWeight: 700 }}>දිනය</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>වර්ගය</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>කාණ්ඩය</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>විස්තරය</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>මුදල</TableCell>
                      {isLoanTreasurer && (
                        <TableCell align="center" sx={{ fontWeight: 700 }}>ක්‍රියා</TableCell>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {transactions.map((tx) => {
                      const info = TX_TYPE_MAP[tx.type] || { shortLabel: tx.type, color: "default" }
                      return (
                        <TableRow key={tx._id} hover>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>{formatLoanDate(tx.date)}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={info.shortLabel}
                              color={info.color}
                              variant="outlined"
                              sx={{ fontWeight: 600 }}
                            />
                          </TableCell>
                          <TableCell>{tx.category || "-"}</TableCell>
                          <TableCell>{tx.description || "-"}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                            {formatCurrency(tx.amount)}
                          </TableCell>
                          {isLoanTreasurer && (
                            <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>
                              <Tooltip title="සංස්කරණය">
                                <IconButton size="small" color="primary" onClick={() => handleOpenEdit(tx)}>
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="ඉවත් කරන්න">
                                <IconButton size="small" color="error" onClick={() => handleDelete(tx)}>
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </Box>

      {/* Edit Transaction Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>ගනුදෙනුව සංස්කරණය</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
              <DatePicker
                label="දිනය"
                value={editForm.date}
                onChange={(val) => setEditForm((prev) => ({ ...prev, date: val }))}
                format={LOAN_DATE_FORMAT}
                slotProps={{ textField: { fullWidth: true } }}
              />
              <FormControl fullWidth>
                <InputLabel>ගනුදෙනු වර්ගය</InputLabel>
                <Select
                  label="ගනුදෙනු වර්ගය"
                  value={editForm.type}
                  onChange={(e) => {
                    const nextType = e.target.value
                    const cats = getCategoriesForType(nextType)
                    setEditForm((prev) => ({
                      ...prev,
                      type: nextType,
                      category: cats.length > 0 ? cats[0] : "",
                    }))
                  }}
                >
                  {TX_TYPE_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {getCategoriesForType(editForm.type).length > 0 && (
                <FormControl fullWidth>
                  <InputLabel>
                    {editForm.type === "other_income" ? "ආදායම් කාණ්ඩය" : "වියදම් කාණ්ඩය"}
                  </InputLabel>
                  <Select
                    label={
                      editForm.type === "other_income" ? "ආදායම් කාණ්ඩය" : "වියදම් කාණ්ඩය"
                    }
                    value={editForm.category}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, category: e.target.value }))}
                  >
                    {getCategoriesForType(editForm.type).map((cat) => (
                      <MenuItem key={cat} value={cat}>
                        {cat}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
              <TextField
                fullWidth
                type="number"
                label="මුදල (LKR)"
                inputProps={{ min: 0, step: "0.01" }}
                value={editForm.amount}
                onChange={(e) => setEditForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
              <TextField
                fullWidth
                label="විස්තරය"
                value={editForm.description}
                onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>අවලංගු කරන්න</Button>
          <Button onClick={handleSaveEdit} variant="contained" disabled={saving} startIcon={<SaveIcon />}>
            සුරකින්න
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
    </Layout>
  )
}
