import React, { useEffect, useState } from "react"
import {
  Box,
  Button,
  TextField,
  Typography,
  Alert,
  Snackbar,
  MenuItem,
  Grid2,
  Paper,
  Divider,
} from "@mui/material"
import DependentForm from "../../components/member/DependentForm"
import PaidFreeYearsSection from "../../components/member/PaidFreeYearsSection"
import Layout from "../../components/layout"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"
import utc from "dayjs/plugin/utc"
import timezone from "dayjs/plugin/timezone"

import { navigate } from "gatsby"
import api from "../../utils/api"
import {
  DEFAULT_JOINING_FEE_SETTINGS,
  MEMBERSHIP_CATEGORY_INFO,
  calculateJoiningFee,
  computeElapsedMonths,
  fetchJoiningFeeSettings,
} from "../../utils/joiningFeeSettings"
import {
  calculateAge,
  getRepresentativeEligibility,
} from "../../utils/representativeHelper"

//un authorized access preventing
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

// Initialize dayjs plugins
dayjs.extend(utc)
dayjs.extend(timezone)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function AddMember() {
  //un authorized access preventing
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })
  const [loading, setLoading] = useState(false)


  // Form state
  const [memberData, setMemberData] = useState({
    member_id: "",
    name: "",
    area: "",
    phone: "",
    mobile: "",
    whatsApp: "",
    address: "",
    email: "",
    nic: "",
    birthday: null,
    siblingsCount: 0,
    status: "regular",
    paidFreeYears: [],
    membershipCategory: "category-1",
    joiningReferenceDate: null,
    joiningExtraMonths: "0",
  })
  const [paidFreeAnnualFee, setPaidFreeAnnualFee] = useState(15000)

  const [joiningFeeSettings, setJoiningFeeSettings] = useState({
    monthlyMembershipRate: 300,
    annualMembershipRate: 3600,
    categories: {
      "category-1": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1 },
      "category-2": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2 },
      "category-3": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3 },
    },
  })

  // Dependents state
  const [dependents, setDependents] = useState([
    { name: "", relationship: "", birthday: null, nic: "", dateOfDeath: null, isRepresentative: false }
  ])

  const repEligibility = getRepresentativeEligibility(dependents)
  const selectedRepIndex = dependents.findIndex(d => Boolean(d.isRepresentative))

  // Keep representative nomination valid as dependents/relationships/birthdays change
  useEffect(() => {
    if (repEligibility.mode === "spouse") {
      const targetIdx = repEligibility.eligibleIndices[0]
      const currentIsValidSpouse =
        selectedRepIndex !== -1 && repEligibility.eligibleIndices.includes(selectedRepIndex)
      if (!currentIsValidSpouse) {
        setDependents(prev =>
          prev.map((d, i) => ({ ...d, isRepresentative: i === targetIdx }))
        )
      }
    } else if (
      selectedRepIndex !== -1 &&
      !repEligibility.eligibleIndices.includes(selectedRepIndex)
    ) {
      setDependents(prev =>
        prev.map(d => (d.isRepresentative ? { ...d, isRepresentative: false } : d))
      )
    }
  }, [dependents, repEligibility.mode, repEligibility.eligibleIndices.join(","), selectedRepIndex])

  // Calculate siblings count from dependents
  const getSiblingsCount = () => {
    return dependents.filter(dep => 
      dep.relationship === "සහෝදරයා" || dep.relationship === "සහෝදරිය"
    ).length
  }

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !roles.includes("vice-secretary")) {
      navigate("/login/user-login")
    }
  }

  const handleCloseAlert = () => {
    setAlert({ ...alert, open: false })
  }

  const showAlert = (message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }

  // Get next member ID, joining fee settings, & paid-free annual fee on component mount
  useEffect(() => {
    if (isAuthenticated && roles.includes("vice-secretary")) {
      fetchNextMemberId()
      fetchJoiningFeeSettings(true).then((settings) => {
        if (settings) setJoiningFeeSettings(settings)
      })
      api
        .get(`${baseUrl}/system-settings/paid-free`)
        .then((res) => {
          const fee = Number(res.data?.paidFreeAnnualFee)
          if (Number.isFinite(fee) && fee >= 0) {
            setPaidFreeAnnualFee(fee)
          }
        })
        .catch(() => {})
    }
  }, [isAuthenticated, roles])

  const feeCalc = calculateJoiningFee({
    category: memberData.membershipCategory,
    referenceDate: memberData.joiningReferenceDate,
    extraMonthsOverride: memberData.joiningExtraMonths,
    joiningFeeSettings,
  })

  const fetchNextMemberId = async () => {
    try {
      const response = await api.get(`${baseUrl}/member/getNextId`)
      setMemberData(prev => ({
        ...prev,
        member_id: response.data.nextMemberId
      }))
    } catch (error) {
      console.error("Error fetching next member ID:", error)
      showAlert("Error fetching next member ID", "error")
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    if (name === "membershipCategory") {
      const cfg = joiningFeeSettings.categories?.[value] || {}
      const grace = Number(cfg.gracePeriodMonths || 0)
      const elapsed = computeElapsedMonths(memberData.joiningReferenceDate)
      setMemberData(prev => ({
        ...prev,
        membershipCategory: value,
        joiningExtraMonths: value === "category-1" ? "0" : String(Math.max(0, elapsed - grace)),
      }))
      return
    }
    if (name === "status" && value === "paid-free") {
      const currentYear = new Date().getFullYear()
      setMemberData(prev => {
        const existing = Array.isArray(prev.paidFreeYears) ? prev.paidFreeYears : []
        const hasCurrent = existing.some(entry => Number(entry.year) === currentYear)
        return {
          ...prev,
          status: value,
          paidFreeYears: hasCurrent
            ? existing
            : [...existing, { year: currentYear, amount: paidFreeAnnualFee }],
        }
      })
      return
    }
    setMemberData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleDateChange = (date) => {
    setMemberData(prev => ({
      ...prev,
      birthday: date
    }))
  }

  const handleJoiningRefDateChange = (date) => {
    const cfg = joiningFeeSettings.categories?.[memberData.membershipCategory] || {}
    const grace = Number(cfg.gracePeriodMonths || 0)
    const elapsed = computeElapsedMonths(date)
    setMemberData(prev => ({
      ...prev,
      joiningReferenceDate: date,
      joiningExtraMonths: String(Math.max(0, elapsed - grace)),
    }))
  }

  const resetForm = () => {
    setMemberData({
      member_id: "",
      name: "",
      area: "",
      phone: "",
      mobile: "",
      whatsApp: "",
      address: "",
      email: "",
      nic: "",
      birthday: null,
      siblingsCount: 0,
      status: "regular",
      paidFreeYears: [],
      membershipCategory: "category-1",
      joiningReferenceDate: null,
      joiningExtraMonths: "0",
    })
    setDependents([{ name: "", relationship: "", birthday: null, nic: "", dateOfDeath: null, isRepresentative: false }])
    fetchNextMemberId() // Get next ID for new member
  }

  const validateForm = () => {
    if (!memberData.member_id || !memberData.name) {
      showAlert("සාමාජික අංකය සහ නම අවශ්‍යයි", "error")
      return false
    }
    if (
      (memberData.membershipCategory === "category-2" || memberData.membershipCategory === "category-3") &&
      !memberData.joiningReferenceDate
    ) {
      showAlert(
        memberData.membershipCategory === "category-2"
          ? "විවාහ වූ / බලප්‍රදේශයේ පදිංචියට පැමිණි දිනය ඇතුලත් කරන්න"
          : "බල ප්‍රදේශය තුළ පදිංචි වූ දිනය ඇතුලත් කරන්න",
        "error"
      )
      return false
    }
    if (!feeCalc.eligible) {
      showAlert(feeCalc.ineligibleReason || "තෝරාගත් කාණ්ඩය යටතේ අයදුම් කළ නොහැක", "error")
      return false
    }
    const trimmedEmail = (memberData.email || "").trim()
    const trimmedMobile = (memberData.mobile || "").trim()
    const trimmedNic = (memberData.nic || "").trim()

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showAlert("වලංගු Email ලිපිනයක් ඇතුලත් කරන්න", "error")
      return false
    }
    if (trimmedMobile && !/^[0-9]{10}$/.test(trimmedMobile)) {
      showAlert("වලංගු ජංගම දුරකථන අංකයක් ඇතුලත් කරන්න (10 digits)", "error")
      return false
    }
    if (trimmedNic && !/^([0-9]{9}[vVxX]|[0-9]{12})$/.test(trimmedNic)) {
      showAlert("වලංගු ජාතික හැඳුනුම්පත් අංකයක් ඇතුලත් කරන්න", "error")
      return false
    }
    // Validate dependents
    for (let i = 0; i < dependents.length; i++) {
      const d = dependents[i]
      if (!d.name || !d.relationship || !d.birthday) {
        showAlert(`ආශ්‍රිතයා ${i + 1} සඳහා නම, සබඳතාවය සහ උපන් දිනය අවශ්‍යයි`, "error")
        return false
      }
    }
    if (repEligibility.eligibleIndices.length > 0 && selectedRepIndex === -1) {
      showAlert("කරුණාකර සාමාජිකත්ව නියෝජිතයා තෝරන්න", "error")
      return false
    }
    return true
  }

  const handleSubmit = async () => {
    if (!validateForm()) return

    setLoading(true)

    try {
      const submitData = {
        ...memberData,
        email: memberData.email.trim() || undefined,
        nic: memberData.nic.trim() || undefined,
        birthday: memberData.birthday ? memberData.birthday.format("YYYY-MM-DD") : null,
        joiningReferenceDate: memberData.joiningReferenceDate
          ? memberData.joiningReferenceDate.format("YYYY-MM-DD")
          : null,
        joiningExtraMonths: Number(memberData.joiningExtraMonths) || 0,
        siblingsCount: getSiblingsCount(), // Auto-calculated from dependents
        dependents: dependents.map(d => ({
          ...d,
          nic: d.nic ? d.nic.trim() : "",
          birthday: d.birthday ? d.birthday.format("YYYY-MM-DD") : null,
          dateOfDeath: d.dateOfDeath ? d.dateOfDeath.format("YYYY-MM-DD") : null,
          isRepresentative: Boolean(d.isRepresentative),
        }))
      }

      const response = await api.post(`${baseUrl}/member/create`, submitData)
      
      if (response.data.success) {
        const savedFee = response.data.member?.joiningFee ?? feeCalc.totalFee
        showAlert(
          `සාමාජික ${memberData.name} සාර්ථකව ඇතුලත් කරන ලදී! (ඇතුලත් වීමේ ගාස්තුව: රු. ${Number(savedFee || 0).toLocaleString()})`,
          "success"
        )
        resetForm()
      }
    } catch (error) {
      console.error("Error creating member:", error)
      const errorMessage = error.response?.data?.error || "සාමාජික ඇතුලත් කිරීමේදී දෝෂයක් සිදුවිය"
      showAlert(errorMessage, "error")
    } finally {
      setLoading(false)
    }
  }

  const areas = [
    "අලුත්වතු ගංගොඩ",
    "වලව් ගංගොඩ 1",
    "වලව් ගංගොඩ 2",
    "ගොඩවිටිගෙදර",
    "කහඹිලියාව",
    "කොලොන්ගස්යාය",
    "මහවතු ගංගොඩ 1",
    "මහවතු ගංගොඩ 2",
    "මැද ගංගොඩ",
    "වැව ඉහළ",
  ]

  const statusOptions = [
    { value: "regular", label: "සාමාන්‍ය" },
    { value: "funeral-free", label: "අවමංගල්‍ය වැඩවලින් නිදහස්" },
    { value: "attendance-free", label: "පැමිණීමෙන් නිදහස්" },
    { value: "paid-free", label: "මුදල් ගෙවීම මගින් නිදහස් වූ" },
    { value: "free", label: "නිදහස්" },
  ]

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section>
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

        <Box
          sx={{
            maxWidth: "800px",
            margin: "20px auto",
            padding: { xs: "16px", sm: "28px" },
            border: "1px solid #e2e8f0",
            borderRadius: 3,
            background: "#fff",
            boxShadow: "0 2px 12px rgba(15, 23, 42, 0.05)",
          }}
        >
          <Typography
            variant="h5"
            sx={{ marginBottom: "24px", textAlign: "center", fontWeight: 700 }}
          >
            නව සාමාජිකයෙකු ඇතුලත් කිරීම
          </Typography>

          <Grid2 container spacing={2.5} alignItems="flex-start">
            {/* Member fields ...existing code... */}
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="සාමාජික අංකය"
                name="member_id"
                type="number"
                value={memberData.member_id}
                onChange={handleInputChange}
                required
                disabled // Auto-generated
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="නම"
                name="name"
                value={memberData.name}
                onChange={handleInputChange}
                required
                placeholder="සම්පූර්ණ නම ඇතුලත් කරන්න"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                select
                label="බල ප්‍රදේශය"
                name="area"
                value={memberData.area}
                onChange={handleInputChange}
                placeholder="ගම/ප්‍රදේශය"
              >
                {areas.map((area) => (
                  <MenuItem key={area} value={area}>
                    {area}
                  </MenuItem>
                ))}
              </TextField>
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                select
                label="තත්වය"
                name="status"
                value={memberData.status}
                onChange={handleInputChange}
              >
                {statusOptions.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="නිවසේ දුරකථන අංකය"
                name="phone"
                value={memberData.phone}
                onChange={handleInputChange}
                placeholder="නිවසේ දුරකථන අංකය"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="ජංගම දුරකථන අංකය"
                name="mobile"
                value={memberData.mobile}
                onChange={handleInputChange}
                placeholder="0712345678"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="WhatsApp අංකය"
                name="whatsApp"
                value={memberData.whatsApp}
                onChange={handleInputChange}
                placeholder="0712345678"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Email"
                name="email"
                type="email"
                value={memberData.email}
                onChange={handleInputChange}
                placeholder="example@email.com"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="ජාතික හැඳුනුම්පත් අංකය (විකල්ප)"
                name="nic"
                value={memberData.nic}
                onChange={handleInputChange}
                placeholder="123456789V හෝ 123456789012"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6 }}>
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <DatePicker
                  label="උපන් දිනය"
                  value={memberData.birthday}
                  onChange={handleDateChange}
                  views={["year", "month", "day"]}
                  format="YYYY-MM-DD"
                  slotProps={{
                    textField: {
                      fullWidth: true,
                    },
                    actionBar: { actions: ["today", "clear"] },
                  }}
                />
              </LocalizationProvider>
            </Grid2>
            <Grid2 size={12}>
              <TextField
                fullWidth
                label="ලිපිනය"
                name="address"
                value={memberData.address}
                onChange={handleInputChange}
                multiline
                rows={3}
                placeholder="සම්පූර්ණ ලිපිනය ඇතුලත් කරන්න"
              />
            </Grid2>

            {(memberData.status === "paid-free" ||
              (memberData.paidFreeYears || []).length > 0) && (
              <Grid2 size={12}>
                <PaidFreeYearsSection
                  paidFreeYears={memberData.paidFreeYears}
                  paidFreeAnnualFee={paidFreeAnnualFee}
                  onChange={(nextYears) =>
                    setMemberData((prev) => ({
                      ...prev,
                      paidFreeYears: nextYears,
                    }))
                  }
                />
              </Grid2>
            )}

            {/* Membership Category & Joining Fee Section */}
            <Grid2 size={12}>
              <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, background: "#f8fbff", borderColor: "#bbdefb" }}>
                <Typography variant="h6" sx={{ mb: 1.5, color: "#1565c0" }}>
                  නව සාමාජිකත්ව කාණ්ඩය සහ ඇතුලත් වීමේ ගාස්තුව
                </Typography>

                <Grid2 container spacing={2}>
                  <Grid2 size={12}>
                    <TextField
                      fullWidth
                      select
                      label="නව සාමාජිකත්ව කාණ්ඩය"
                      name="membershipCategory"
                      value={memberData.membershipCategory}
                      onChange={handleInputChange}
                    >
                      {Object.values(MEMBERSHIP_CATEGORY_INFO).map((cat) => (
                        <MenuItem key={cat.value} value={cat.value}>
                          {cat.title}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid2>

                  <Grid2 size={12}>
                    <Typography variant="body2" color="text.secondary" sx={{ bgcolor: "#fff", p: 1.5, borderRadius: 1, border: "1px solid #e3f2fd" }}>
                      {MEMBERSHIP_CATEGORY_INFO[memberData.membershipCategory]?.summary}
                    </Typography>
                  </Grid2>

                  {(memberData.membershipCategory === "category-2" ||
                    memberData.membershipCategory === "category-3") && (
                    <>
                      <Grid2 size={{ xs: 12, sm: 7 }}>
                        <LocalizationProvider dateAdapter={AdapterDayjs}>
                          <DatePicker
                            label={
                              memberData.membershipCategory === "category-2"
                                ? "විවාහ වූ / බලප්‍රදේශයේ පදිංචියට පැමිණි දිනය *"
                                : "බල ප්‍රදේශය තුළ පදිංචි වූ දිනය *"
                            }
                            value={memberData.joiningReferenceDate}
                            onChange={handleJoiningRefDateChange}
                            views={["year", "month", "day"]}
                            format="YYYY-MM-DD"
                            slotProps={{
                              textField: {
                                fullWidth: true,
                                helperText:
                                  memberData.membershipCategory === "category-2"
                                    ? "විවාහ වූ දිනය තහවුරු කිරීම අවශ්‍ය වූ විට එය ලබාදීම ඉල්ලුම්කරුගේ වගකීමකි."
                                    : "පදිංචි වූ දිනය අනුව සහන කාලය සහ ප්‍රමාද මාස ගණනය වේ.",
                              },
                              actionBar: { actions: ["today", "clear"] },
                            }}
                          />
                        </LocalizationProvider>
                      </Grid2>
                      <Grid2 size={{ xs: 12, sm: 5 }}>
                        <TextField
                          fullWidth
                          type="number"
                          label={
                            memberData.membershipCategory === "category-2"
                              ? "සභාවාර 3 ඉක්මවූ පසු මාස ගණන"
                              : "මාස 3 ඉක්මවූ පසු මාස ගණන"
                          }
                          name="joiningExtraMonths"
                          inputProps={{ min: 0 }}
                          value={memberData.joiningExtraMonths}
                          onChange={handleInputChange}
                          helperText={`දිනය අනුව ගණනය: මාස ${feeCalc.elapsedMonths} (අමතර ${feeCalc.derivedExtraMonths ?? 0})`}
                        />
                      </Grid2>
                    </>
                  )}

                  {!feeCalc.eligible ? (
                    <Grid2 size={12}>
                      <Alert severity="error">{feeCalc.ineligibleReason}</Alert>
                    </Grid2>
                  ) : (
                    <Grid2 size={12}>
                      <Box sx={{ p: 2, borderRadius: 1.5, bgcolor: "#fff", border: "1px solid #90caf9" }}>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                          වර්තමාන මාසික සාමාජික ගාස්තුව: රු. {feeCalc.monthlyRate.toLocaleString()} | වාර්ෂික ගාස්තුව: රු. {feeCalc.annualRate.toLocaleString()}
                        </Typography>
                        <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                          <Typography variant="body2">මූලික ඇතුලත් වීමේ ගාස්තුව:</Typography>
                          <Typography variant="body2" fontWeight="bold">
                            රු. {feeCalc.baseFee.toLocaleString()}
                          </Typography>
                        </Box>
                        {feeCalc.extraMonths > 0 && (
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                            <Typography variant="body2">
                              ප්‍රමාද මාස ගාස්තුව ({feeCalc.extraMonths} × රු. {feeCalc.lateMonthlyFee.toLocaleString()}):
                            </Typography>
                            <Typography variant="body2" fontWeight="bold">
                              රු. {feeCalc.lateFee.toLocaleString()}
                            </Typography>
                          </Box>
                        )}
                        <Divider sx={{ my: 1 }} />
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5 }}>
                          <Typography variant="subtitle1" fontWeight="bold" color="primary">
                            මුළු ඇතුලත් වීමේ ගාස්තුව:
                          </Typography>
                          <Typography variant="h6" fontWeight="bold" color="primary">
                            රු. {feeCalc.totalFee.toLocaleString()}
                          </Typography>
                        </Box>
                        <Typography variant="body2" sx={{ color: feeCalc.benefitWaitingMonths === 0 ? "#2e7d32" : "#ed6c02", fontWeight: 600 }}>
                          {feeCalc.benefitWaitingMonths === 0
                            ? "සාමාජික වරප්‍රසාද: ඇතුලත් වීමේ ගාස්තුව ගෙවූ දින සිට හිමිවේ."
                            : `සාමාජික වරප්‍රසාද හිමිවන දිනය: ${dayjs(feeCalc.benefitEligibleDate).format("YYYY-MM-DD")} (මාස ${feeCalc.benefitWaitingMonths} කට පසු)`}
                        </Typography>
                      </Box>
                    </Grid2>
                  )}
                </Grid2>
              </Paper>
            </Grid2>

            {/* Dependents section */}
            <Grid2 size={12}>
              <Box sx={{ mt: 3, mb: 2, p: 2, border: "1px solid #eee", borderRadius: 2, background: "#f9f9f9" }}>
                <Typography variant="h6" sx={{ mb: 2 }}>
                  යැපෙන්නන් {getSiblingsCount() > 0 && `(සහෝදර සහෝදරියන්: ${getSiblingsCount()})`}
                </Typography>
                {dependents.map((dep, idx) => (
                  <DependentForm
                    key={idx}
                    dependent={dep}
                    onChange={e => {
                      const { name, value } = e.target
                      setDependents(prev => prev.map((d, i) => i === idx ? { ...d, [name]: value } : d))
                    }}
                    onRemove={() => setDependents(prev => prev.filter((_, i) => i !== idx))}
                    showRemove={dependents.length > 1}
                  />
                ))}
                <Button
                  variant="outlined"
                  onClick={() => setDependents(prev => ([...prev, { name: "", relationship: "", birthday: null, nic: "", dateOfDeath: null, isRepresentative: false }]))}
                  sx={{ mt: 1 }}
                >
                  තවත් අයෙකු එක් කරන්න
                </Button>

                {/* Representative Nomination Section */}
                <Paper variant="outlined" sx={{ mt: 2.5, p: 2, bgcolor: "#f0f7ff", borderColor: "#90caf9" }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1, color: "#1565c0" }}>
                    සාමාජිකත්ව නියෝජිතයා (Nominated Representative)
                  </Typography>
                  {repEligibility.mode === "none" ? (
                    <Alert severity="info">
                      නියෝජිතයෙකු ලෙස නම් කිරීමට කලත්‍රයා (බිරිඳ / සැමියා) හෝ වයස අවුරුදු 18–70 අතර යැපෙන්නෙකු දැනට නොමැත.
                    </Alert>
                  ) : (
                    <TextField
                      fullWidth
                      select
                      required
                      label="සාමාජිකත්ව නියෝජිතයා"
                      value={selectedRepIndex !== -1 ? String(selectedRepIndex) : ""}
                      onChange={e => {
                        const chosenIdx = Number(e.target.value)
                        setDependents(prev =>
                          prev.map((d, i) => ({ ...d, isRepresentative: i === chosenIdx }))
                        )
                      }}
                      helperText={
                        repEligibility.mode === "spouse"
                          ? "කලත්‍රයා (බිරිඳ / සැමියා) සිටින බැවින් නියෝජිතයා ලෙස කලත්‍රයා නම් කෙරේ."
                          : "කලත්‍රයා නොමැති බැවින් අවුරුදු 18 ත් 70 ත් අතර යැපෙන්නෙකු නියෝජිතයා ලෙස තෝරන්න."
                      }
                      sx={{ bgcolor: "#fff" }}
                    >
                      {repEligibility.eligibleIndices.map(idx => {
                        const dep = dependents[idx]
                        const age = calculateAge(dep?.birthday)
                        const ageText = age !== null ? ` — අවු. ${age}` : ""
                        return (
                          <MenuItem key={idx} value={String(idx)}>
                            {`${dep?.name || `යැපෙන්නා ${idx + 1}`} (${dep?.relationship || "-"}${ageText})`}
                          </MenuItem>
                        )
                      })}
                    </TextField>
                  )}
                </Paper>
              </Box>
            </Grid2>

            {/* Submit Buttons */}
            <Grid2 size={12} sx={{ textAlign: "center", paddingTop: "20px" }}>
              <Box sx={{ display: "flex", gap: "10px", justifyContent: "center" }}>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleSubmit}
                  disabled={loading}
                  sx={{ textTransform: "none", minWidth: "120px" }}
                >
                  {loading ? "ඇතුලත් කරමින්..." : "සාමාජිකයා ඇතුලත් කරන්න"}
                </Button>
                <Button
                  variant="outlined"
                  color="secondary"
                  onClick={resetForm}
                  disabled={loading}
                  sx={{ textTransform: "none", minWidth: "120px" }}
                >
                  පිරිසිදු කරන්න
                </Button>
              </Box>
            </Grid2>
          </Grid2>
        </Box>
      </section>
    </Layout>
  )
}
