import React, { useState, useMemo } from "react"
import { navigate } from "gatsby"
import loadable from "@loadable/component"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  Grid2,
  InputAdornment,
  InputLabel,
  ListSubheader,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  TextField,
  Typography,
} from "@mui/material"
import {
  Clear as ClearIcon,
  ListAlt as ListAltIcon,
  Save as SaveIcon,
  TrendingDown as TrendingDownIcon,
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns"

import Layout from "../../components/layout"
import api from "../../utils/api"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const MEMBER_BENEFIT_CATEGORIES = [
  "මරණ ප්‍රතිලාභ ගෙවීම්",
  "ක්ෂණික ප්‍රතිලාභ ගෙවීම්",
  "මළවුන් රැගෙන යාමේ ගාස්තු",
  "ද්‍රව්‍ය ආධාර හිග",
  "කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්",
]

const SERVICE_CATEGORIES = [
  "කූඩාරම් හසුරුවීම - කම්කරු ගාස්තු",
  "පිඟන් නිකුත් කිරීම",
  "පුටු නිකුත් කිරීම",
  "බුෆේ සෙට් නිකුත් කිරීම",
  "ශබ්ද විකාශන හසුරුවීම",
]

const ADMINISTRATIVE_CATEGORIES = [
  "කාර්යාල වියදම්",
  "සභා වියදම්",
  "සේවකයින්ගේ වැටුප්",
  "ප්‍රවාහන වියදම්",
]

const FINANCIAL_CATEGORIES = ["බැංකු තැන්පතු", "විදුලි බිල්පත්"]

const PURCHASE_MAINTENANCE_CATEGORIES = [
  "මිලදී ගැනීම්",
  "කම්කරු ගාස්තු",
  "නඩත්තු වියදම්",
]

const OTHER_CATEGORIES = ["අනෙකුත්"]

// Matches backend expenseController.js (description required, paidTo not required)
const DESCRIPTION_ONLY_CATEGORIES = [...SERVICE_CATEGORIES, "විදුලි බිල්පත්"]

const subheaderSx = {
  fontWeight: 700,
  lineHeight: "32px",
  bgcolor: "#f1f5f9",
  color: "#334155",
  fontSize: "0.78rem",
}

const toSriLankaIsoMidday = (dateVal) => {
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}T12:00:00.000+05:30`
}

export default function AddExpense() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [alert, setAlert] = useState({
    open: false,
    message: "",
    severity: "success",
  })

  const [formData, setFormData] = useState({
    date: new Date(),
    category: "",
    description: "",
    amount: "",
    paidTo: "",
    beneficiaryMemberId: "",
  })

  const handleAuthStateChange = ({ isAuthenticated: auth, roles: userRoles }) => {
    setIsAuthenticated(auth)
    setRoles(userRoles || [])
    if (!auth || !userRoles?.includes("treasurer")) {
      navigate("/login/user-login")
    }
  }

  const showAlert = (message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }

  const handleCloseAlert = () => {
    setAlert((prev) => ({ ...prev, open: false }))
  }

  const handleInputChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value }
      if (field === "category") {
        if (MEMBER_BENEFIT_CATEGORIES.includes(value)) {
          next.description = ""
          next.paidTo = ""
        } else if (DESCRIPTION_ONLY_CATEGORIES.includes(value)) {
          next.beneficiaryMemberId = ""
          next.paidTo = ""
        } else {
          next.beneficiaryMemberId = ""
        }
      }
      return next
    })
  }

  const resetForm = () => {
    setFormData({
      date: new Date(),
      category: "",
      description: "",
      amount: "",
      paidTo: "",
      beneficiaryMemberId: "",
    })
  }

  const isMemberBenefit = MEMBER_BENEFIT_CATEGORIES.includes(formData.category)
  const isDescriptionOnly = DESCRIPTION_ONLY_CATEGORIES.includes(formData.category)
  const needsPaidTo =
    Boolean(formData.category) && !isMemberBenefit && !isDescriptionOnly

  const categoryMeta = useMemo(() => {
    const cat = formData.category
    if (!cat) return null
    if (MEMBER_BENEFIT_CATEGORIES.includes(cat)) {
      return {
        label: "සාමාජික ප්‍රතිලාභ",
        color: "secondary",
        hint: "ප්‍රතිලාභ ලබන සාමාජික අංකය අනිවාර්යයි.",
      }
    }
    if (SERVICE_CATEGORIES.includes(cat) || cat === "විදුලි බිල්පත්") {
      return {
        label: SERVICE_CATEGORIES.includes(cat) ? "සේවා වියදම්" : "මූල්‍ය වියදම්",
        color: "info",
        hint: "විස්තරය අනිවාර්යයි.",
      }
    }
    if (ADMINISTRATIVE_CATEGORIES.includes(cat)) {
      return {
        label: "පරිපාලන වියදම්",
        color: "primary",
        hint: "ගෙවන ලද තැන/පුද්ගලයා සහ විස්තරය අනිවාර්යයි.",
      }
    }
    if (FINANCIAL_CATEGORIES.includes(cat)) {
      return {
        label: "මූල්‍ය වියදම්",
        color: "warning",
        hint: "ගෙවන ලද තැන/පුද්ගලයා සහ විස්තරය අනිවාර්යයි.",
      }
    }
    if (PURCHASE_MAINTENANCE_CATEGORIES.includes(cat)) {
      return {
        label: "මිලදී ගැනීම් සහ නඩත්තු",
        color: "error",
        hint: "ගෙවන ලද තැන/පුද්ගලයා සහ විස්තරය අනිවාර්යයි.",
      }
    }
    return {
      label: "අනෙකුත් වියදම්",
      color: "default",
      hint: "ගෙවන ලද තැන/පුද්ගලයා සහ විස්තරය අනිවාර්යයි.",
    }
  }, [formData.category])

  const hasAnyInput = Boolean(
    formData.category ||
      formData.amount ||
      formData.description.trim() ||
      formData.paidTo.trim() ||
      formData.beneficiaryMemberId
  )

  const isValidDate =
    formData.date instanceof Date && !Number.isNaN(formData.date.getTime())
  const parsedAmount = Number(formData.amount)
  const parsedMemberId = parseInt(formData.beneficiaryMemberId, 10)
  const isFormValid =
    isValidDate &&
    Boolean(formData.category) &&
    formData.amount !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    (isMemberBenefit
      ? Number.isInteger(parsedMemberId) && parsedMemberId > 0
      : isDescriptionOnly
        ? Boolean(formData.description.trim())
        : Boolean(formData.description.trim()) && Boolean(formData.paidTo.trim()))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isFormValid || loading) return

    setLoading(true)
    try {
      const expenseData = {
        date: toSriLankaIsoMidday(formData.date),
        category: formData.category,
        amount: parsedAmount,
      }

      if (isMemberBenefit) {
        expenseData.beneficiaryMemberId = parsedMemberId
      } else if (isDescriptionOnly) {
        expenseData.description = formData.description.trim()
      } else {
        expenseData.description = formData.description.trim()
        expenseData.paidTo = formData.paidTo.trim()
      }

      const response = await api.post(`${baseUrl}/account/expense`, expenseData)

      if (response.data.success) {
        showAlert("වියදම සාර්ථකව ඇතුළත් කරන ලදී!", "success")
        resetForm()
      }
    } catch (error) {
      console.error("Error adding expense:", error)
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.message ||
        "වියදම ඇතුළත් කිරීමේදී දෝෂයක් සිදුවිය"
      showAlert(errorMessage, "error")
    } finally {
      setLoading(false)
    }
  }

  if (!isAuthenticated || !roles.includes("treasurer")) {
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

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ maxWidth: 860, mx: "auto", px: { xs: 1.5, sm: 3 }, py: 3 }}>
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
                  නව වියදමක් ඇතුළත් කරන්න
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    opacity: 0.9,
                    mt: 0.3,
                    fontSize: { xs: "0.8rem", sm: "0.9rem" },
                  }}
                >
                  සාමාජික ප්‍රතිලාභ, සේවා, පරිපාලන සහ වෙනත් වියදම් සටහන් කිරීම
                </Typography>
              </Box>
            </Box>
            <Button
              variant="contained"
              startIcon={<ListAltIcon />}
              onClick={() => navigate("/account/view-expenses")}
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
              වියදම් බලන්න
            </Button>
          </Box>
        </Paper>

        {/* Form Card */}
        <Card
          elevation={0}
          sx={{
            borderRadius: 3,
            border: "1px solid #e2e8f0",
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <LocalizationProvider dateAdapter={AdapterDateFns}>
              <form onSubmit={handleSubmit}>
                <Grid2 container spacing={2.5}>
                  {/* Date */}
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <DatePicker
                      label="දිනය"
                      value={formData.date}
                      onChange={(newValue) => handleInputChange("date", newValue)}
                      format="yyyy/MM/dd"
                      slotProps={{
                        textField: {
                          fullWidth: true,
                          size: "small",
                          required: true,
                        },
                      }}
                    />
                  </Grid2>

                  {/* Category */}
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <FormControl fullWidth size="small" required>
                      <InputLabel id="add-expense-category-label">
                        වියදම් වර්ගය
                      </InputLabel>
                      <Select
                        labelId="add-expense-category-label"
                        value={formData.category}
                        label="වියදම් වර්ගය"
                        onChange={(e) =>
                          handleInputChange("category", e.target.value)
                        }
                      >
                        <ListSubheader sx={subheaderSx}>
                          සාමාජික ප්‍රතිලාභ
                        </ListSubheader>
                        {MEMBER_BENEFIT_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}

                        <ListSubheader sx={subheaderSx}>
                          සේවා වියදම්
                        </ListSubheader>
                        {SERVICE_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}

                        <ListSubheader sx={subheaderSx}>
                          පරිපාලන වියදම්
                        </ListSubheader>
                        {ADMINISTRATIVE_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}

                        <ListSubheader sx={subheaderSx}>
                          මූල්‍ය වියදම්
                        </ListSubheader>
                        {FINANCIAL_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}

                        <ListSubheader sx={subheaderSx}>
                          මිලදී ගැනීම් සහ නඩත්තු
                        </ListSubheader>
                        {PURCHASE_MAINTENANCE_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}

                        <ListSubheader sx={subheaderSx}>
                          අනෙකුත් වියදම්
                        </ListSubheader>
                        {OTHER_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid2>

                  {/* Amount */}
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      required
                      type="number"
                      label="මුදල"
                      value={formData.amount}
                      onChange={(e) =>
                        handleInputChange("amount", e.target.value)
                      }
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">රු.</InputAdornment>
                        ),
                      }}
                      inputProps={{ min: 0, step: 0.01 }}
                    />
                  </Grid2>

                  {/* Selected Category Hint */}
                  {categoryMeta && (
                    <Grid2 size={{ xs: 12 }}>
                      <Box
                        sx={{
                          px: 1.75,
                          py: 1,
                          borderRadius: 2,
                          bgcolor: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 1.25,
                        }}
                      >
                        <Chip
                          size="small"
                          label={categoryMeta.label}
                          color={categoryMeta.color}
                          sx={{ fontWeight: 600 }}
                        />
                        <Typography variant="caption" color="text.secondary">
                          {categoryMeta.hint}
                        </Typography>
                      </Box>
                    </Grid2>
                  )}

                  {/* Beneficiary Member ID - for member benefit categories */}
                  {isMemberBenefit && (
                    <Grid2 size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        size="small"
                        required
                        type="number"
                        label="ප්‍රතිලාභ ලබන සාමාජික අංකය"
                        placeholder="උදා: 212"
                        value={formData.beneficiaryMemberId}
                        onChange={(e) =>
                          handleInputChange("beneficiaryMemberId", e.target.value)
                        }
                        inputProps={{ min: 1 }}
                      />
                    </Grid2>
                  )}

                  {/* Paid To - for categories requiring payee */}
                  {needsPaidTo && (
                    <Grid2 size={{ xs: 12 }}>
                      <TextField
                        fullWidth
                        size="small"
                        required
                        label="ගෙවන ලද තැන / පුද්ගලයා"
                        placeholder="ගෙවීම් ලබන ආයතනය හෝ පුද්ගලයා"
                        value={formData.paidTo}
                        onChange={(e) =>
                          handleInputChange("paidTo", e.target.value)
                        }
                      />
                    </Grid2>
                  )}

                  {/* Description - for non-member benefit categories */}
                  {!isMemberBenefit && (
                    <Grid2 size={{ xs: 12 }}>
                      <TextField
                        fullWidth
                        size="small"
                        required
                        multiline
                        rows={3}
                        label="විස්තරය"
                        placeholder="වියදම සම්බන්ධයෙන් විස්තර ලියන්න..."
                        value={formData.description}
                        onChange={(e) =>
                          handleInputChange("description", e.target.value)
                        }
                      />
                    </Grid2>
                  )}

                  <Grid2 size={{ xs: 12 }}>
                    <Divider />
                  </Grid2>

                  {/* Actions */}
                  <Grid2 size={{ xs: 12 }}>
                    <Box
                      sx={{
                        display: "flex",
                        gap: 1.5,
                        justifyContent: "flex-end",
                        flexWrap: "wrap",
                      }}
                    >
                      <Button
                        type="button"
                        variant="outlined"
                        color="inherit"
                        onClick={() => navigate("/account/view-expenses")}
                        disabled={loading}
                        sx={{ borderRadius: 2, textTransform: "none" }}
                      >
                        අවලංගු කරන්න
                      </Button>
                      {hasAnyInput && (
                        <Button
                          type="button"
                          variant="outlined"
                          startIcon={<ClearIcon />}
                          onClick={resetForm}
                          disabled={loading}
                          sx={{ borderRadius: 2, textTransform: "none" }}
                        >
                          හිස් කරන්න
                        </Button>
                      )}
                      <Button
                        type="submit"
                        variant="contained"
                        color="error"
                        disabled={!isFormValid || loading}
                        startIcon={
                          loading ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <SaveIcon />
                          )
                        }
                        sx={{
                          minWidth: 160,
                          borderRadius: 2,
                          fontWeight: 700,
                          textTransform: "none",
                        }}
                      >
                        {loading ? "සුරකිමින්..." : "ඇතුළත් කරන්න"}
                      </Button>
                    </Box>
                  </Grid2>
                </Grid2>
              </form>
            </LocalizationProvider>
          </CardContent>
        </Card>
      </Box>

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
