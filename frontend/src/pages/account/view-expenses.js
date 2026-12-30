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
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid2,
  IconButton,
  LinearProgress,
  ListSubheader,
  MenuItem,
  Paper,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  AccountBalanceWallet as WalletIcon,
  Add as AddIcon,
  CalendarMonth as CalendarIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  FormatListBulleted as ListIcon,
  KeyboardArrowDown as ExpandMoreIcon,
  KeyboardArrowUp as ExpandLessIcon,
  ReceiptLong as ReceiptIcon,
  Search as SearchIcon,
  Summarize as SummarizeIcon,
  TrendingDown as TrendingDownIcon,
  Visibility as ViewIcon,
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns"

import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import api from "../../utils/api"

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

const subheaderSx = {
  fontWeight: 700,
  lineHeight: "32px",
  bgcolor: "#f1f5f9",
  color: "#334155",
  fontSize: "0.78rem",
}

const getCategoryGroup = (category) => {
  const memberBenefitCategories = [
    "මරණ ප්‍රතිලාභ ගෙවීම්",
    "ක්ෂණික ප්‍රතිලාභ ගෙවීම්",
    "මළවුන් රැගෙන යාමේ ගාස්තු",
    "ද්‍රව්‍ය ආධාර හිග",
    "කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්",
  ]
  const serviceCategories = [
    "කූඩාරම් හසුරුවීම - කම්කරු ගාස්තු",
    "පිඟන් නිකුත් කිරීම",
    "පුටු නිකුත් කිරීම",
    "බුෆේ සෙට් නිකුත් කිරීම",
    "ශබ්ද විකාශන හසුරුවීම",
  ]
  const administrativeCategories = [
    "කාර්යාල වියදම්",
    "සභා වියදම්",
    "සේවකයින්ගේ වැටුප්",
    "ප්‍රවාහන වියදම්",
  ]
  const financialCategories = ["බැංකු තැන්පතු", "විදුලි බිල්පත්"]
  const purchaseMaintenanceCategories = [
    "මිලදී ගැනීම්",
    "කම්කරු ගාස්තු",
    "නඩත්තු වියදම්",
  ]

  if (memberBenefitCategories.includes(category)) return "සාමාජික ප්‍රතිලාභ"
  if (serviceCategories.includes(category)) return "සේවා වියදම්"
  if (administrativeCategories.includes(category)) return "පරිපාලන වියදම්"
  if (financialCategories.includes(category)) return "මූල්‍ය වියදම්"
  if (purchaseMaintenanceCategories.includes(category)) return "මිලදී ගැනීම් සහ නඩත්තු"
  return "අනෙකුත් වියදම්"
}

export default function ViewExpenses() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [alert, setAlert] = useState({
    open: false,
    message: "",
    severity: "success",
  })
  const [totalAmount, setTotalAmount] = useState(0)
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [viewMode, setViewMode] = useState("summary")
  const [expandedCategories, setExpandedCategories] = useState({})

  // Date range filters
  const [startDate, setStartDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  )
  const [endDate, setEndDate] = useState(() => new Date())
  const [activePreset, setActivePreset] = useState("this-month")
  const [lastFetchedQuery, setLastFetchedQuery] = useState(null)

  // Delete confirmation dialog
  const [deleteDialog, setDeleteDialog] = useState({ open: false, expense: null })

  // View details dialog
  const [viewDialog, setViewDialog] = useState({ open: false, expense: null })

  const isTreasurer = roles.includes("treasurer")
  const canView =
    roles.includes("treasurer") ||
    roles.includes("auditor") ||
    roles.includes("chairman") ||
    roles.includes("super-admin") ||
    roles.includes("secretary") ||
    roles.includes("vice-chairman")

  const showAlert = useCallback((message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }, [])

  const handleCloseAlert = () => {
    setAlert((prev) => ({ ...prev, open: false }))
  }

  const handleAuthStateChange = ({ isAuthenticated: auth, roles: userRoles }) => {
    setIsAuthenticated(auth)
    setRoles(userRoles || [])
    if (!auth) {
      navigate("/login/user-login")
    } else if (
      !userRoles?.includes("treasurer") &&
      !userRoles?.includes("auditor") &&
      !userRoles?.includes("chairman") &&
      !userRoles?.includes("super-admin") &&
      !userRoles?.includes("secretary") &&
      !userRoles?.includes("vice-chairman")
    ) {
      showAlert(
        "ඔබට මෙම පිටුව බැලීමට අවසර නැත. භාණ්ඩාගාරික, විගණක හෝ සභාපතිවරුන්ට පමණක් මෙම තොරතුරු ප්‍රවේශ විය හැක.",
        "error"
      )
    }
  }

  const fetchExpenses = useCallback(
    async (
      overrideStart = startDate,
      overrideEnd = endDate,
      overrideCategory = categoryFilter
    ) => {
      if (!overrideStart || !overrideEnd) {
        showAlert("කරුණාකර දින පරාසය තෝරන්න", "error")
        return
      }

      const startKey = toDateKey(overrideStart)
      const endKey = toDateKey(overrideEnd)
      if (!startKey || !endKey) {
        showAlert("වලංගු දින පරාසයක් තෝරන්න", "error")
        return
      }

      setLoading(true)
      try {
        const params = {
          startDate: startKey,
          endDate: endKey,
        }
        if (overrideCategory && overrideCategory !== "all") {
          params.category = overrideCategory
        }

        const response = await api.get(`${baseUrl}/account/expenses/all`, {
          params,
        })

        if (response.data.success) {
          setExpenses(response.data.expenses || [])
          setTotalAmount(response.data.totalAmount || 0)
          setExpandedCategories({})
          setLastFetchedQuery({
            startKey,
            endKey,
            category: overrideCategory,
          })
        }
      } catch (error) {
        console.error("Error fetching expenses:", error)

        if (error.response?.status === 403) {
          showAlert("ඔබට මෙම තොරතුරු බැලීමට අවසර නැත.", "error")
        } else if (error.response?.status === 401) {
          showAlert("ඔබගේ ප්‍රවේශ කාලය අවසන් වී ඇත", "error")
        } else {
          showAlert("වියදම් ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
        }
      } finally {
        setLoading(false)
      }
    },
    [startDate, endDate, categoryFilter, showAlert]
  )

  // Load expenses on auth confirmation
  useEffect(() => {
    if (isAuthenticated && canView) {
      fetchExpenses()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, canView])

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
    setExpenses([])
    setTotalAmount(0)
    setExpandedCategories({})
    fetchExpenses(nextStart, nextEnd, categoryFilter)
  }

  const currentStartKey = toDateKey(startDate)
  const currentEndKey = toDateKey(endDate)
  const hasValidRange = Boolean(currentStartKey && currentEndKey)
  const hasFilterChanged =
    !lastFetchedQuery ||
    lastFetchedQuery.startKey !== currentStartKey ||
    lastFetchedQuery.endKey !== currentEndKey ||
    lastFetchedQuery.category !== categoryFilter

  const handleFilterChange = (setter, value, { clearPreset = false } = {}) => {
    if (clearPreset) setActivePreset("")
    setter(value)
    setExpenses([])
    setTotalAmount(0)
    setExpandedCategories({})
  }

  const categorySummary = useMemo(() => {
    const grouped = new Map()
    expenses.forEach((expense) => {
      const cat = expense.category || "අනෙකුත්"
      if (!grouped.has(cat)) {
        grouped.set(cat, {
          category: cat,
          group: getCategoryGroup(cat),
          count: 0,
          total: 0,
          items: [],
        })
      }
      const entry = grouped.get(cat)
      entry.count += 1
      entry.total += Number(expense.amount || 0)
      entry.items.push(expense)
    })

    return Array.from(grouped.values())
      .map((entry) => ({
        ...entry,
        percentage: totalAmount > 0 ? (entry.total / totalAmount) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total || b.count - a.count)
  }, [expenses, totalAmount])

  const allCategoriesExpanded =
    categorySummary.length > 0 &&
    categorySummary.every((row) => Boolean(expandedCategories[row.category]))

  const toggleCategory = (category) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }))
  }

  const expandAllCategories = () => {
    const next = {}
    categorySummary.forEach((row) => {
      next[row.category] = true
    })
    setExpandedCategories(next)
  }

  const collapseAllCategories = () => {
    setExpandedCategories({})
  }

  const handleConfirmDelete = async () => {
    const expenseId = deleteDialog.expense?._id
    if (!expenseId) return
    setDeleting(true)
    try {
      const response = await api.delete(`${baseUrl}/account/expense/${expenseId}`)

      if (response.data.success) {
        const deletedExpense = expenses.find((expense) => expense._id === expenseId)
        setExpenses((prev) => prev.filter((expense) => expense._id !== expenseId))
        setTotalAmount((prev) =>
          Math.max(
            0,
            Number((prev - Number(deletedExpense?.amount || 0)).toFixed(2))
          )
        )
        setDeleteDialog({ open: false, expense: null })
        showAlert("වියදම සාර්ථකව මකා දමන ලදී", "success")
      }
    } catch (error) {
      console.error("Error deleting expense:", error)
      showAlert("වියදම මකා දැමීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setDeleting(false)
    }
  }

  const getCategoryChipColor = (category) => {
    const memberBenefitCategories = [
      "මරණ ප්‍රතිලාභ ගෙවීම්",
      "ක්ෂණික ප්‍රතිලාභ ගෙවීම්",
      "මළවුන් රැගෙන යාමේ ගාස්තු",
      "ද්‍රව්‍ය ආධාර හිග",
      "කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්",
    ]
    const serviceCategories = [
      "කූඩාරම් හසුරුවීම - කම්කරු ගාස්තු",
      "පිඟන් නිකුත් කිරීම",
      "පුටු නිකුත් කිරීම",
      "බුෆේ සෙට් නිකුත් කිරීම",
      "ශබ්ද විකාශන හසුරුවීම",
    ]
    const administrativeCategories = [
      "කාර්යාල වියදම්",
      "සභා වියදම්",
      "සේවකයින්ගේ වැටුප්",
      "ප්‍රවාහන වියදම්",
    ]
    const financialCategories = ["බැංකු තැන්පතු", "විදුලි බිල්පත්"]
    const purchaseMaintenanceCategories = [
      "මිලදී ගැනීම්",
      "කම්කරු ගාස්තු",
      "නඩත්තු වියදම්",
    ]

    if (memberBenefitCategories.includes(category)) return "error"
    if (serviceCategories.includes(category)) return "warning"
    if (administrativeCategories.includes(category)) return "info"
    if (financialCategories.includes(category)) return "success"
    if (purchaseMaintenanceCategories.includes(category)) return "secondary"
    return "default"
  }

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
              වියදම් වාර්තා බැලීමට ඔබට අවසර නැත. මෙම තොරතුරු භාණ්ඩාගාරික,
              විගණක හෝ සභාපතිවරුන්ට පමණක් ප්‍රවේශ විය හැක.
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

  const valueTypographySx = {
    fontWeight: 700,
    lineHeight: 1.2,
    fontSize: { xs: "1.15rem", md: "1.02rem", lg: "1.12rem" },
    whiteSpace: "nowrap",
  }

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
            background: "linear-gradient(135deg, #be123c 0%, #e11d48 100%)",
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
                <TrendingDownIcon sx={{ fontSize: 30, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.2rem", sm: "1.55rem" },
                  }}
                >
                  වියදම් වාර්තාව
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    opacity: 0.9,
                    mt: 0.3,
                    fontSize: { xs: "0.8rem", sm: "0.9rem" },
                  }}
                >
                  දින පරාසය සහ ප්‍රවර්ගය අනුව සමිතියේ වියදම් පරීක්ෂා කිරීම
                </Typography>
              </Box>
            </Box>
            {isTreasurer ? (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => navigate("/account/add-expense")}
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
                නව වියදමක් එක් කරන්න
              </Button>
            ) : (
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

        {/* Filter Card */}
        <Card
          elevation={0}
          sx={{
            mb: 3,
            borderRadius: 3,
            border: "1px solid #e2e8f0",
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            {/* Quick Date Presets */}
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexWrap: "wrap",
                mb: 2,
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
                  color={activePreset === p.key ? "error" : "default"}
                  variant={activePreset === p.key ? "filled" : "outlined"}
                  onClick={() => applyPreset(p.key)}
                  sx={{ fontWeight: 600 }}
                />
              ))}
            </Box>

            <LocalizationProvider dateAdapter={AdapterDateFns}>
              <Grid2 container spacing={2} alignItems="center">
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <DatePicker
                    label="ආරම්භක දිනය"
                    value={startDate}
                    onChange={(val) =>
                      handleFilterChange(setStartDate, val, { clearPreset: true })
                    }
                    format="yyyy/MM/dd"
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        size: "small",
                      },
                    }}
                  />
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                  <DatePicker
                    label="අවසාන දිනය"
                    value={endDate}
                    onChange={(val) =>
                      handleFilterChange(setEndDate, val, { clearPreset: true })
                    }
                    format="yyyy/MM/dd"
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        size: "small",
                      },
                    }}
                  />
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 7, md: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    select
                    label="වියදම් වර්ගය"
                    value={categoryFilter}
                    onChange={(e) =>
                      handleFilterChange(setCategoryFilter, e.target.value)
                    }
                  >
                    <MenuItem value="all">සියලුම වියදම්</MenuItem>

                    <ListSubheader sx={subheaderSx}>
                      සාමාජික ප්‍රතිලාභ
                    </ListSubheader>
                    <MenuItem value="මරණ ප්‍රතිලාභ ගෙවීම්" sx={{ pl: 3 }}>
                      මරණ ප්‍රතිලාභ ගෙවීම්
                    </MenuItem>
                    <MenuItem value="ක්ෂණික ප්‍රතිලාභ ගෙවීම්" sx={{ pl: 3 }}>
                      ක්ෂණික ප්‍රතිලාභ ගෙවීම්
                    </MenuItem>
                    <MenuItem value="මළවුන් රැගෙන යාමේ ගාස්තු" sx={{ pl: 3 }}>
                      මළවුන් රැගෙන යාමේ ගාස්තු
                    </MenuItem>
                    <MenuItem value="ද්‍රව්‍ය ආධාර හිග" sx={{ pl: 3 }}>
                      ද්‍රව්‍ය ආධාර හිග
                    </MenuItem>
                    <MenuItem
                      value="කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්"
                      sx={{ pl: 3 }}
                    >
                      කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්
                    </MenuItem>

                    <ListSubheader sx={subheaderSx}>සේවා වියදම්</ListSubheader>
                    <MenuItem
                      value="කූඩාරම් හසුරුවීම - කම්කරු ගාස්තු"
                      sx={{ pl: 3 }}
                    >
                      කූඩාරම් හසුරුවීම - කම්කරු ගාස්තු
                    </MenuItem>
                    <MenuItem value="පිඟන් නිකුත් කිරීම" sx={{ pl: 3 }}>
                      පිඟන් නිකුත් කිරීම
                    </MenuItem>
                    <MenuItem value="පුටු නිකුත් කිරීම" sx={{ pl: 3 }}>
                      පුටු නිකුත් කිරීම
                    </MenuItem>
                    <MenuItem value="බුෆේ සෙට් නිකුත් කිරීම" sx={{ pl: 3 }}>
                      බුෆේ සෙට් නිකුත් කිරීම
                    </MenuItem>
                    <MenuItem value="ශබ්ද විකාශන හසුරුවීම" sx={{ pl: 3 }}>
                      ශබ්ද විකාශන හසුරුවීම
                    </MenuItem>

                    <ListSubheader sx={subheaderSx}>
                      පරිපාලන වියදම්
                    </ListSubheader>
                    <MenuItem value="කාර්යාල වියදම්" sx={{ pl: 3 }}>
                      කාර්යාල වියදම්
                    </MenuItem>
                    <MenuItem value="සභා වියදම්" sx={{ pl: 3 }}>
                      සභා වියදම්
                    </MenuItem>
                    <MenuItem value="සේවකයින්ගේ වැටුප්" sx={{ pl: 3 }}>
                      සේවකයින්ගේ වැටුප්
                    </MenuItem>
                    <MenuItem value="ප්‍රවාහන වියදම්" sx={{ pl: 3 }}>
                      ප්‍රවාහන වියදම්
                    </MenuItem>

                    <ListSubheader sx={subheaderSx}>මූල්‍ය වියදම්</ListSubheader>
                    <MenuItem value="බැංකු තැන්පතු" sx={{ pl: 3 }}>
                      බැංකු තැන්පතු
                    </MenuItem>
                    <MenuItem value="විදුලි බිල්පත්" sx={{ pl: 3 }}>
                      විදුලි බිල්පත්
                    </MenuItem>

                    <ListSubheader sx={subheaderSx}>
                      මිලදී ගැනීම් සහ නඩත්තු
                    </ListSubheader>
                    <MenuItem value="මිලදී ගැනීම්" sx={{ pl: 3 }}>
                      මිලදී ගැනීම්
                    </MenuItem>
                    <MenuItem value="කම්කරු ගාස්තු" sx={{ pl: 3 }}>
                      කම්කරු ගාස්තු
                    </MenuItem>
                    <MenuItem value="නඩත්තු වියදම්" sx={{ pl: 3 }}>
                      නඩත්තු වියදම්
                    </MenuItem>

                    <ListSubheader sx={subheaderSx}>
                      අනෙකුත් වියදම්
                    </ListSubheader>
                    <MenuItem value="අනෙකුත්" sx={{ pl: 3 }}>
                      අනෙකුත්
                    </MenuItem>
                  </TextField>
                </Grid2>
                <Grid2 size={{ xs: 12, sm: 5, md: 2 }}>
                  <Button
                    fullWidth
                    variant="contained"
                    color="error"
                    startIcon={
                      loading ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <SearchIcon />
                      )
                    }
                    onClick={() => fetchExpenses()}
                    disabled={loading || !hasValidRange || !hasFilterChanged}
                    sx={{
                      height: 40,
                      borderRadius: 2,
                      fontWeight: 700,
                      textTransform: "none",
                      whiteSpace: "nowrap",
                    }}
                  >
                    සොයන්න
                  </Button>
                </Grid2>
              </Grid2>
            </LocalizationProvider>
          </CardContent>
        </Card>

        {loading && (
          <LinearProgress color="error" sx={{ mb: 2, borderRadius: 1 }} />
        )}

        {hasFilterChanged && !loading ? (
          <Paper
            elevation={0}
            sx={{
              p: 5,
              textAlign: "center",
              borderRadius: 3,
              border: "1px dashed #fda4af",
              bgcolor: "#fff1f2",
            }}
          >
            <SearchIcon sx={{ fontSize: 42, color: "#e11d48", mb: 1 }} />
            <Typography
              variant="subtitle1"
              sx={{ fontWeight: 600, color: "#881337" }}
            >
              තෝරාගත් දින පරාසය / වියදම් වර්ගය සඳහා වියදම් බැලීමට &apos;සොයන්න&apos; බොත්තම ඔබන්න.
            </Typography>
          </Paper>
        ) : (
          !hasFilterChanged && (
            <>
              {/* 3 Uniform KPI Summary Cards */}
              <Grid2 container spacing={2} sx={{ mb: 3 }}>
                <Grid2 size={{ xs: 12, sm: 4 }}>
                  <Card
                    elevation={0}
                    sx={{
                      borderRadius: 3,
                      border: "1px solid #e2e8f0",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <CardContent
                      sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                    >
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <Avatar
                          sx={{
                            bgcolor: "#2196f3",
                            width: 42,
                            height: 42,
                            flexShrink: 0,
                          }}
                        >
                          <ReceiptIcon fontSize="small" />
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ ...valueTypographySx, color: "#2196f3" }}>
                            {expenses.length}
                          </Typography>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ fontSize: "0.82rem", lineHeight: 1.25 }}
                          >
                            වියදම් වාර්තා
                          </Typography>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 4 }}>
                  <Card
                    elevation={0}
                    sx={{
                      borderRadius: 3,
                      border: "1px solid #e2e8f0",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <CardContent
                      sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}
                    >
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <Avatar
                          sx={{
                            bgcolor: "#4338ca",
                            width: 42,
                            height: 42,
                            flexShrink: 0,
                          }}
                        >
                          <CalendarIcon fontSize="small" />
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            sx={{
                              fontWeight: 700,
                              color: "#312e81",
                              lineHeight: 1.2,
                              fontSize: { xs: "0.95rem", lg: "1rem" },
                              whiteSpace: "nowrap",
                            }}
                          >
                            {formatDate(startDate)} – {formatDate(endDate)}
                          </Typography>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ fontSize: "0.82rem", lineHeight: 1.25 }}
                          >
                            තෝරාගත් කාල සීමාව
                          </Typography>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 4 }}>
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
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <Avatar
                          sx={{
                            bgcolor: "#e11d48",
                            width: 42,
                            height: 42,
                            flexShrink: 0,
                          }}
                        >
                          <WalletIcon fontSize="small" />
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ ...valueTypographySx, color: "#9f1239" }}>
                            {formatCurrency(totalAmount)}
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{
                              fontSize: "0.82rem",
                              lineHeight: 1.25,
                              color: "#be123c",
                            }}
                          >
                            මුළු වියදම
                          </Typography>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                </Grid2>
              </Grid2>

              {/* Expenses View Toolbar & Table */}
              {expenses.length > 0 ? (
                <>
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
                      color="error"
                      exclusive
                      value={viewMode}
                      onChange={(_, next) => {
                        if (next) setViewMode(next)
                      }}
                    >
                      <ToggleButton
                        value="summary"
                        sx={{ textTransform: "none", fontWeight: 600, px: 1.75 }}
                      >
                        <SummarizeIcon fontSize="small" sx={{ mr: 0.75 }} />
                        වර්ගය අනුව සාරාංශය
                      </ToggleButton>
                      <ToggleButton
                        value="detailed"
                        sx={{ textTransform: "none", fontWeight: 600, px: 1.75 }}
                      >
                        <ListIcon fontSize="small" sx={{ mr: 0.75 }} />
                        විස්තරාත්මක ලැයිස්තුව
                      </ToggleButton>
                    </ToggleButtonGroup>

                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        flexWrap: "wrap",
                      }}
                    >
                      <Chip
                        label={`වර්ග ${categorySummary.length} • වාර්තා ${expenses.length}`}
                        size="small"
                        variant="outlined"
                        sx={{ fontWeight: 600 }}
                      />
                      {viewMode === "summary" && categorySummary.length > 0 && (
                        <Button
                          size="small"
                          variant="text"
                          color="error"
                          onClick={
                            allCategoriesExpanded
                              ? collapseAllCategories
                              : expandAllCategories
                          }
                          sx={{ textTransform: "none", fontWeight: 600 }}
                        >
                          {allCategoriesExpanded
                            ? "සියල්ල හකුළන්න"
                            : "සියල්ල විවෘත කරන්න"}
                        </Button>
                      )}
                    </Box>
                  </Box>

                  {viewMode === "summary" ? (
                    <Paper
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border: "1px solid #e2e8f0",
                        overflow: "hidden",
                      }}
                    >
                      <TableContainer sx={{ maxHeight: "65vh" }}>
                        <Table size="small" stickyHeader sx={{ minWidth: 640 }}>
                          <TableHead>
                            <TableRow>
                              <TableCell
                                sx={{
                                  width: 48,
                                  py: 1.5,
                                  bgcolor: "#f1f5f9",
                                }}
                              />
                              <TableCell
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                වියදම් වර්ගය
                              </TableCell>
                              <TableCell
                                align="center"
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  width: 130,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                වාර්තා ගණන
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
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
                                  py: 1.5,
                                  width: 170,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                මුළු මුදල (රු.)
                              </TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {categorySummary.map((row) => {
                              const isExpanded = Boolean(
                                expandedCategories[row.category]
                              )
                              return (
                                <React.Fragment key={row.category}>
                                  <TableRow
                                    hover
                                    onClick={() => toggleCategory(row.category)}
                                    sx={{
                                      cursor: "pointer",
                                      bgcolor: isExpanded ? "#fff1f2" : "inherit",
                                    }}
                                  >
                                    <TableCell sx={{ width: 48, pr: 0 }}>
                                      <IconButton
                                        size="small"
                                        aria-label={
                                          isExpanded
                                            ? "හකුළන්න"
                                            : "විවෘත කරන්න"
                                        }
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          toggleCategory(row.category)
                                        }}
                                      >
                                        {isExpanded ? (
                                          <ExpandLessIcon fontSize="small" />
                                        ) : (
                                          <ExpandMoreIcon fontSize="small" />
                                        )}
                                      </IconButton>
                                    </TableCell>
                                    <TableCell>
                                      <Box
                                        sx={{
                                          display: "flex",
                                          flexDirection: "column",
                                          alignItems: "flex-start",
                                          gap: 0.35,
                                        }}
                                      >
                                        <Chip
                                          label={row.category}
                                          color={getCategoryChipColor(
                                            row.category
                                          )}
                                          size="small"
                                          sx={{ fontWeight: 600 }}
                                        />
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                          sx={{ lineHeight: 1.2 }}
                                        >
                                          {row.group}
                                        </Typography>
                                      </Box>
                                    </TableCell>
                                    <TableCell align="center">
                                      <Chip
                                        label={row.count}
                                        size="small"
                                        variant="outlined"
                                        sx={{ fontWeight: 700, minWidth: 36 }}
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
                                      {row.percentage.toFixed(1)}%
                                    </TableCell>
                                    <TableCell
                                      align="right"
                                      sx={{
                                        fontWeight: 700,
                                        color: "#be123c",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {formatAmount(row.total)}
                                    </TableCell>
                                  </TableRow>
                                  <TableRow>
                                    <TableCell
                                      colSpan={5}
                                      sx={{
                                        p: 0,
                                        borderBottom: isExpanded ? undefined : 0,
                                      }}
                                    >
                                      <Collapse
                                        in={isExpanded}
                                        timeout="auto"
                                        unmountOnExit
                                      >
                                        <Box
                                          sx={{
                                            px: { xs: 1.5, sm: 3 },
                                            py: 1.5,
                                            bgcolor: "#f8fafc",
                                            borderBottom: "1px solid #e2e8f0",
                                          }}
                                        >
                                          <Table size="small">
                                            <TableHead>
                                              <TableRow>
                                                <TableCell
                                                  sx={{
                                                    fontWeight: 700,
                                                    width: 115,
                                                    color: "#475569",
                                                  }}
                                                >
                                                  දිනය
                                                </TableCell>
                                                <TableCell
                                                  sx={{
                                                    fontWeight: 700,
                                                    color: "#475569",
                                                  }}
                                                >
                                                  විස්තර
                                                </TableCell>
                                                <TableCell
                                                  align="right"
                                                  sx={{
                                                    fontWeight: 700,
                                                    width: 150,
                                                    color: "#475569",
                                                  }}
                                                >
                                                  මුදල (රු.)
                                                </TableCell>
                                                <TableCell
                                                  align="right"
                                                  sx={{
                                                    fontWeight: 700,
                                                    width: 130,
                                                    color: "#475569",
                                                  }}
                                                >
                                                  ක්‍රියා
                                                </TableCell>
                                              </TableRow>
                                            </TableHead>
                                            <TableBody>
                                              {row.items.map((item) => (
                                                <TableRow key={item._id} hover>
                                                  <TableCell
                                                    sx={{
                                                      whiteSpace: "nowrap",
                                                      fontWeight: 500,
                                                    }}
                                                  >
                                                    {formatDate(item.date)}
                                                  </TableCell>
                                                  <TableCell>
                                                    {item.beneficiaryMemberId && (
                                                      <Typography
                                                        variant="body2"
                                                        sx={{ mb: 0.25 }}
                                                      >
                                                        <strong>
                                                          සාමාජික අංකය:
                                                        </strong>{" "}
                                                        {item.beneficiaryMemberId}
                                                      </Typography>
                                                    )}
                                                    {item.description && (
                                                      <Typography
                                                        variant="body2"
                                                        sx={{ mb: 0.25 }}
                                                      >
                                                        <strong>විස්තරය:</strong>{" "}
                                                        {item.description}
                                                      </Typography>
                                                    )}
                                                    {item.paidTo && (
                                                      <Typography variant="body2">
                                                        <strong>
                                                          ගෙවන ලද තැන:
                                                        </strong>{" "}
                                                        {item.paidTo}
                                                      </Typography>
                                                    )}
                                                    {!item.beneficiaryMemberId &&
                                                      !item.description &&
                                                      !item.paidTo &&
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
                                                    {formatAmount(item.amount)}
                                                  </TableCell>
                                                  <TableCell align="right">
                                                    <Box
                                                      sx={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: 0.5,
                                                        flexWrap: "nowrap",
                                                      }}
                                                    >
                                                      <Tooltip title="විස්තර බලන්න">
                                                        <IconButton
                                                          onClick={() =>
                                                            setViewDialog({
                                                              open: true,
                                                              expense: item,
                                                            })
                                                          }
                                                          color="primary"
                                                          size="small"
                                                        >
                                                          <ViewIcon fontSize="small" />
                                                        </IconButton>
                                                      </Tooltip>
                                                      {isTreasurer && (
                                                        <>
                                                          <Tooltip title="සංස්කරණය">
                                                            <IconButton
                                                              onClick={() =>
                                                                navigate(
                                                                  `/account/edit-expense?id=${item._id}`
                                                                )
                                                              }
                                                              color="warning"
                                                              size="small"
                                                            >
                                                              <EditIcon fontSize="small" />
                                                            </IconButton>
                                                          </Tooltip>
                                                          <Tooltip title="ඉවත් කරන්න">
                                                            <IconButton
                                                              onClick={() =>
                                                                setDeleteDialog({
                                                                  open: true,
                                                                  expense: item,
                                                                })
                                                              }
                                                              color="error"
                                                              size="small"
                                                            >
                                                              <DeleteIcon fontSize="small" />
                                                            </IconButton>
                                                          </Tooltip>
                                                        </>
                                                      )}
                                                    </Box>
                                                  </TableCell>
                                                </TableRow>
                                              ))}
                                            </TableBody>
                                          </Table>
                                        </Box>
                                      </Collapse>
                                    </TableCell>
                                  </TableRow>
                                </React.Fragment>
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
                                colSpan={2}
                                sx={{
                                  fontWeight: 700,
                                  color: "#9f1239",
                                  py: 1.5,
                                }}
                              >
                                මුළු වියදම (වර්ග {categorySummary.length})
                              </TableCell>
                              <TableCell
                                align="center"
                                sx={{
                                  fontWeight: 800,
                                  color: "#9f1239",
                                }}
                              >
                                {expenses.length}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: 700,
                                  color: "#9f1239",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {totalAmount > 0 ? "100.0%" : "0.0%"}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: 800,
                                  color: "#9f1239",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {formatAmount(totalAmount)}
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Paper>
                  ) : (
                    <Paper
                      elevation={0}
                      sx={{
                        borderRadius: 3,
                        border: "1px solid #e2e8f0",
                        overflow: "hidden",
                      }}
                    >
                      <TableContainer sx={{ maxHeight: "65vh" }}>
                        <Table size="small" stickyHeader sx={{ minWidth: 720 }}>
                          <TableHead>
                            <TableRow>
                              <TableCell
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  width: 120,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                දිනය
                              </TableCell>
                              <TableCell
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  width: 240,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                වර්ගය
                              </TableCell>
                              <TableCell
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                විස්තර
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  width: 160,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                මුදල (රු.)
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: 700,
                                  py: 1.5,
                                  width: 140,
                                  bgcolor: "#f1f5f9",
                                }}
                              >
                                ක්‍රියා
                              </TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {expenses.map((expense) => (
                              <TableRow key={expense._id} hover>
                                <TableCell
                                  sx={{ whiteSpace: "nowrap", fontWeight: 500 }}
                                >
                                  {formatDate(expense.date)}
                                </TableCell>
                                <TableCell>
                                  <Chip
                                    label={expense.category}
                                    color={getCategoryChipColor(expense.category)}
                                    size="small"
                                    sx={{ fontWeight: 600 }}
                                  />
                                </TableCell>
                                <TableCell>
                                  {expense.beneficiaryMemberId && (
                                    <Typography variant="body2" sx={{ mb: 0.25 }}>
                                      <strong>සාමාජික අංකය:</strong>{" "}
                                      {expense.beneficiaryMemberId}
                                    </Typography>
                                  )}
                                  {expense.description && (
                                    <Typography variant="body2" sx={{ mb: 0.25 }}>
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
                                <TableCell align="right">
                                  <Box
                                    sx={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 0.5,
                                      flexWrap: "nowrap",
                                    }}
                                  >
                                    <Tooltip title="විස්තර බලන්න">
                                      <IconButton
                                        onClick={() =>
                                          setViewDialog({ open: true, expense })
                                        }
                                        color="primary"
                                        size="small"
                                      >
                                        <ViewIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                    {isTreasurer && (
                                      <>
                                        <Tooltip title="සංස්කරණය">
                                          <IconButton
                                            onClick={() =>
                                              navigate(
                                                `/account/edit-expense?id=${expense._id}`
                                              )
                                            }
                                            color="warning"
                                            size="small"
                                          >
                                            <EditIcon fontSize="small" />
                                          </IconButton>
                                        </Tooltip>
                                        <Tooltip title="ඉවත් කරන්න">
                                          <IconButton
                                            onClick={() =>
                                              setDeleteDialog({
                                                open: true,
                                                expense,
                                              })
                                            }
                                            color="error"
                                            size="small"
                                          >
                                            <DeleteIcon fontSize="small" />
                                          </IconButton>
                                        </Tooltip>
                                      </>
                                    )}
                                  </Box>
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
                                  fontWeight: 700,
                                  color: "#9f1239",
                                  py: 1.5,
                                }}
                              >
                                මුළු වියදම ({expenses.length} වාර්තා)
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{
                                  fontWeight: 800,
                                  color: "#9f1239",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {formatAmount(totalAmount)}
                              </TableCell>
                              <TableCell />
                            </TableRow>
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Paper>
                  )}
                </>
              ) : (
                !loading && (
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
                    <TrendingDownIcon
                      sx={{ fontSize: 44, color: "#94a3b8", mb: 1 }}
                    />
                    <Typography
                      variant="subtitle1"
                      sx={{ fontWeight: 600, color: "#475569" }}
                    >
                      තෝරාගත් දින පරාසයේ වියදම් සොයා ගත නොහැක
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mt: 0.5 }}
                    >
                      වෙනත් දින පරාසයක් හෝ වියදම් වර්ගයක් තෝරා නැවත සොයන්න.
                    </Typography>
                  </Paper>
                )
              )}
            </>
          )
        )}
      </Box>

      {/* View Details Dialog */}
      <Dialog
        open={viewDialog.open}
        onClose={() => setViewDialog({ open: false, expense: null })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>වියදම් විස්තර</DialogTitle>
        <DialogContent dividers>
          {viewDialog.expense && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1,
                }}
              >
                <Chip
                  label={viewDialog.expense.category}
                  color={getCategoryChipColor(viewDialog.expense.category)}
                  size="small"
                  sx={{ fontWeight: 600 }}
                />
                <Typography variant="h6" sx={{ fontWeight: 800, color: "#be123c" }}>
                  {formatCurrency(viewDialog.expense.amount)}
                </Typography>
              </Box>
              <Divider />
              <Typography variant="body2">
                <strong>දිනය:</strong> {formatDate(viewDialog.expense.date)}
              </Typography>
              {viewDialog.expense.beneficiaryMemberId && (
                <Typography variant="body2">
                  <strong>ප්‍රතිලාභ ලබන සාමාජික අංකය:</strong>{" "}
                  {viewDialog.expense.beneficiaryMemberId}
                </Typography>
              )}
              {viewDialog.expense.description && (
                <Typography variant="body2">
                  <strong>විස්තරය:</strong> {viewDialog.expense.description}
                </Typography>
              )}
              {viewDialog.expense.paidTo && (
                <Typography variant="body2">
                  <strong>ගෙවන ලද තැන:</strong> {viewDialog.expense.paidTo}
                </Typography>
              )}
              {viewDialog.expense.created_at && (
                <Typography variant="caption" color="text.secondary">
                  එක් කළ දිනය: {formatDate(viewDialog.expense.created_at)}
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setViewDialog({ open: false, expense: null })}>
            වසන්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteDialog.open}
        title="වියදම ඉවත් කිරීම"
        message={
          deleteDialog.expense
            ? `${formatDate(deleteDialog.expense.date)} දින "${deleteDialog.expense.category}" (${formatCurrency(deleteDialog.expense.amount)}) වියදම් සටහන ඉවත් කරන්නද?`
            : "මෙම වියදම් සටහන ඉවත් කරන්නද?"
        }
        details="මෙම ක්‍රියාව ආපසු හැරවිය නොහැක."
        confirmLabel="ඉවත් කරන්න"
        loading={deleting}
        onClose={() => setDeleteDialog({ open: false, expense: null })}
        onConfirm={handleConfirmDelete}
      />

      {/* Alert Snackbar */}
      <Snackbar
        open={alert.open}
        autoHideDuration={5000}
        onClose={handleCloseAlert}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={handleCloseAlert}
          severity={alert.severity}
          sx={{ borderRadius: 2 }}
        >
          {alert.message}
        </Alert>
      </Snackbar>
    </Layout>
  )
}
