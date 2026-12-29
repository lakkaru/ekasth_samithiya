import React, { useState, useMemo } from "react"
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
  TrendingUp as TrendingUpIcon,
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns"

import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import api from "../../utils/api"

const baseUrl = process.env.GATSBY_API_BASE_URL

const SERVICE_INCOME_CATEGORIES = [
  "කූඩාරම් කුලිය",
  "පිඟන් කුලිය",
  "පුටු කුලිය",
  "බුෆේ සෙට් කුලිය",
  "ශබ්ද විකාශන කුලිය",
]

const FINANCIAL_INCOME_CATEGORIES = [
  "බැංකු පොලී ආදායම",
  "බැංකු මුදල් ආපසු ගැනීම",
  "අවමංගල්‍යයක් සඳහා අතිරේක ආධාර",
]

const DONATION_CATEGORIES = [
  "වෙනත් සංවිධානවලින් පරිත්‍යාග",
  "පුද්ගලික පරිත්‍යාග",
  "රජයේ ආධාර",
]

const OTHER_INCOME_CATEGORIES = ["වෙනත් ආදායම්", "විශේෂ ඉසව්"]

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

export default function AddIncome() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [submitting, setSubmitting] = useState(false)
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
    source: "",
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
      if (field === "category" && !DONATION_CATEGORIES.includes(value)) {
        next.source = ""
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
      source: "",
    })
  }

  const isServiceIncome = SERVICE_INCOME_CATEGORIES.includes(formData.category)
  const isFinancialIncome = FINANCIAL_INCOME_CATEGORIES.includes(formData.category)
  const isDonation = DONATION_CATEGORIES.includes(formData.category)

  const categoryMeta = useMemo(() => {
    if (!formData.category) return null
    if (isServiceIncome) {
      return { label: "සේවා ආදායම්", color: "primary", hint: "විස්තරය අනිවාර්යයි." }
    }
    if (isFinancialIncome) {
      return { label: "මූල්‍ය ආදායම්", color: "success", hint: "විස්තරය අනිවාර්යයි." }
    }
    if (isDonation) {
      return {
        label: "පරිත්‍යාග",
        color: "secondary",
        hint: "ප්‍රභවය / පරිත්‍යාග දෙන්නා අනිවාර්යයි (විස්තරය විකල්පයි).",
      }
    }
    return { label: "අනෙකුත් ආදායම්", color: "default", hint: "විස්තරය අනිවාර්යයි." }
  }, [formData.category, isServiceIncome, isFinancialIncome, isDonation])

  const hasAnyInput = Boolean(
    formData.category ||
      formData.amount ||
      formData.description.trim() ||
      formData.source.trim()
  )

  const isValidDate =
    formData.date instanceof Date && !Number.isNaN(formData.date.getTime())
  const parsedAmount = Number(formData.amount)
  const isFormValid =
    isValidDate &&
    Boolean(formData.category) &&
    formData.amount !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    (isDonation ? Boolean(formData.source.trim()) : Boolean(formData.description.trim()))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isFormValid || submitting) return

    setSubmitting(true)
    try {
      const response = await api.post(`${baseUrl}/account/income`, {
        date: toSriLankaIsoMidday(formData.date),
        category: formData.category,
        description: formData.description.trim(),
        amount: parsedAmount,
        source: formData.source.trim(),
      })

      if (response.data.success) {
        showAlert("ආදායම සාර්ථකව ඇතුළත් කරන ලදී", "success")
        resetForm()
      }
    } catch (error) {
      console.error("Error adding income:", error)
      showAlert(
        "ආදායම ඇතුළත් කිරීමේදී දෝෂයක් සිදුවිය: " +
          (error.response?.data?.error || error.message),
        "error"
      )
    } finally {
      setSubmitting(false)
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
            background: "linear-gradient(135deg, #047857 0%, #0d9488 100%)",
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
                <TrendingUpIcon sx={{ fontSize: 30, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.2rem", sm: "1.55rem" },
                  }}
                >
                  නව ආදායමක් ඇතුළත් කරන්න
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    opacity: 0.9,
                    mt: 0.3,
                    fontSize: { xs: "0.8rem", sm: "0.9rem" },
                  }}
                >
                  සේවා, මූල්‍ය, පරිත්‍යාග සහ වෙනත් ආදායම් සටහන් කිරීම
                </Typography>
              </Box>
            </Box>
            <Button
              variant="contained"
              startIcon={<ListAltIcon />}
              onClick={() => navigate("/account/view-income")}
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
              ආදායම් බලන්න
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
                      <InputLabel id="add-income-category-label">
                        ප්‍රවර්ගය
                      </InputLabel>
                      <Select
                        labelId="add-income-category-label"
                        value={formData.category}
                        label="ප්‍රවර්ගය"
                        onChange={(e) =>
                          handleInputChange("category", e.target.value)
                        }
                      >
                        <ListSubheader sx={subheaderSx}>
                          සේවා ආදායම්
                        </ListSubheader>
                        {SERVICE_INCOME_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}
                        <ListSubheader sx={subheaderSx}>
                          මූල්‍ය ආදායම්
                        </ListSubheader>
                        {FINANCIAL_INCOME_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}
                        <ListSubheader sx={subheaderSx}>පරිත්‍යාග</ListSubheader>
                        {DONATION_CATEGORIES.map((category) => (
                          <MenuItem key={category} value={category} sx={{ pl: 3 }}>
                            {category}
                          </MenuItem>
                        ))}
                        <ListSubheader sx={subheaderSx}>වෙනත්</ListSubheader>
                        {OTHER_INCOME_CATEGORIES.map((category) => (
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

                  {/* Source - for donations */}
                  {isDonation && (
                    <Grid2 size={{ xs: 12 }}>
                      <TextField
                        fullWidth
                        size="small"
                        required
                        label="ප්‍රභවය / පරිත්‍යාග දෙන්නා"
                        value={formData.source}
                        onChange={(e) =>
                          handleInputChange("source", e.target.value)
                        }
                        placeholder="සංවිධානය, පුද්ගලයා හෝ ආයතනය"
                      />
                    </Grid2>
                  )}

                  {/* Description */}
                  <Grid2 size={{ xs: 12 }}>
                    <TextField
                      fullWidth
                      size="small"
                      required={!isDonation}
                      multiline
                      rows={3}
                      label="විස්තරය"
                      value={formData.description}
                      onChange={(e) =>
                        handleInputChange("description", e.target.value)
                      }
                      placeholder={
                        isServiceIncome
                          ? "කවුද, කුමන අවස්ථාවට, කී දිනකට ආදී විස්තර"
                          : isDonation
                            ? "පරිත්‍යාගයේ අරමුණ හෝ වෙනත් විස්තර (විකල්ප)"
                            : "ආදායමේ සම්පූර්ණ විස්තර"
                      }
                    />
                  </Grid2>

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
                        onClick={() => navigate("/account/view-income")}
                        disabled={submitting}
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
                          disabled={submitting}
                          sx={{ borderRadius: 2, textTransform: "none" }}
                        >
                          හිස් කරන්න
                        </Button>
                      )}
                      <Button
                        type="submit"
                        variant="contained"
                        color="success"
                        disabled={!isFormValid || submitting}
                        startIcon={
                          submitting ? (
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
                        {submitting ? "සුරකිමින්..." : "ඇතුළත් කරන්න"}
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
