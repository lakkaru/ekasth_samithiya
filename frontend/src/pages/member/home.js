import React, { useEffect, useState } from "react"
import { formatLoanDate } from "../../utils/dateFormat"
import {
  Box,
  Typography,
  Paper,
  List,
  ListItem,
  ListItemText,
  Divider,
  Grid2,
  Card,
  CardContent,
  Chip,
  Container,
  CircularProgress,
  Alert,
  Avatar,
} from "@mui/material"
import {
  Person as PersonIcon,
  Home as HomeIcon,
  Phone as PhoneIcon,
  Email as EmailIcon,
  AccountBalance as AccountBalanceIcon,
  Warning as WarningIcon,
  TrendingUp as TrendingUpIcon,
  Group as GroupIcon,
  Gavel as GavelIcon,
  EventBusy as EventBusyIcon,
  Security as SecurityIcon,
  LocationOn as LocationOnIcon,
  WhatsApp as WhatsAppIcon,
  Assignment as AssignmentIcon,
  VerifiedUser as VerifiedUserIcon,
  CheckCircle as CheckCircleIcon,
  Block as BlockIcon,
  CreditCard as CreditCardIcon,
} from "@mui/icons-material"
import api from "../../utils/api"
import { navigate } from "gatsby"

import { useMember } from "../../context/MemberContext"
import Layout from "../../components/layout"
import { getEffectiveRepresentativeIndex } from "../../utils/representativeHelper"
import MemberHistorySection, {
  MEMBER_STATUS_LABELS,
  getActiveStatusFromHistory,
  getScheduledStatusFromHistory,
} from "../../components/member/MemberHistorySection"

const baseUrl = process.env.GATSBY_API_BASE_URL

const MemberHomePage = () => {
  const { memberData, setMemberData } = useMember()
  const [loading, setLoading] = useState(
    !memberData ||
      memberData.membershipStanding === undefined ||
      memberData.borrowerLoanGuarantorImpact === undefined
  )
  const [error, setError] = useState("")

  useEffect(() => {
    if (typeof window === "undefined" || !localStorage.getItem("authToken")) {
      navigate("/login/user-login", { replace: true })
      return
    }

    // Refresh if context is empty or predates the standing/guarantor-impact fields
    if (
      memberData &&
      memberData.membershipStanding !== undefined &&
      memberData.borrowerLoanGuarantorImpact !== undefined
    ) {
      setLoading(false)
      return
    }

    const fetchMemberData = async () => {
      try {
        setLoading(true)
        const response = await api.get(`${baseUrl}/member/info`)
        setMemberData(response.data)
      } catch (err) {
        console.error("Error fetching member data:", err)
        setError("සාමාජික තොරතුරු ලබා ගැනීමේදී දෝෂයක් සිදුවිය. කරුණාකර නැවත උත්සාහ කරන්න.")
        setMemberData(null)
      } finally {
        setLoading(false)
      }
    }
    fetchMemberData()
  }, [memberData, setMemberData])

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("si-LK", {
      style: "currency",
      currency: "LKR",
    }).format(Math.abs(Number(amount || 0)))

  const getStatusColor = (amount) => {
    if (amount < 0) return "success"
    if (amount > 0) return "error"
    return "info"
  }

  const getStatusIcon = (amount) => {
    if (amount < 0) return <TrendingUpIcon />
    if (amount > 0) return <WarningIcon />
    return <AccountBalanceIcon />
  }

  if (loading) {
    return (
      <Layout>
        <Container maxWidth="lg" sx={{ padding: "40px 20px", textAlign: "center" }}>
          <CircularProgress size={60} />
          <Typography variant="h6" sx={{ marginTop: "20px", color: "#666" }}>
            සාමාජික තොරතුරු පූරණය වේ...
          </Typography>
        </Container>
      </Layout>
    )
  }

  if (error) {
    return (
      <Layout>
        <Container maxWidth="lg" sx={{ padding: "40px 20px" }}>
          <Alert severity="error" sx={{ marginBottom: "20px" }}>
            {error}
          </Alert>
        </Container>
      </Layout>
    )
  }

  if (!memberData) {
    if (typeof window !== "undefined" && !localStorage.getItem("authToken")) {
      return null
    }
    return (
      <Layout>
        <Container maxWidth="lg" sx={{ padding: "40px 20px", textAlign: "center" }}>
          <Alert severity="warning" sx={{ marginBottom: "20px" }}>
            සාමාජික තොරතුරු ලබා ගත නොහැක. කරුණාකර නැවත උත්සාහ කරන්න.
          </Alert>
        </Container>
      </Layout>
    )
  }

  const currentYear = new Date().getFullYear()
  const isPaidFreeThisYear =
    Array.isArray(memberData.paidFreeYears) &&
    memberData.paidFreeYears.some((e) => Number(e.year) === currentYear)
  const rawActiveStatus = getActiveStatusFromHistory(memberData)
  const activeStatus =
    isPaidFreeThisYear && rawActiveStatus === "regular" ? "paid-free" : rawActiveStatus
  const scheduledStatus = getScheduledStatusFromHistory(memberData)

  const standingObj = memberData.membershipStanding || null
  const loanElig = memberData.loanEligibility || null
  const isDeactivated = Boolean(memberData.deactivated_at)
  const isDeceased = Boolean(memberData.dateOfDeath)
  const isCanceled = activeStatus === "canceled" || memberData.status === "canceled"
  const isTerminated = Boolean(standingObj?.isTerminated)
  const isSuspended = Boolean(standingObj?.isSuspended || activeStatus === "suspended")

  const standingBadge = isDeactivated
    ? { label: "අක්‍රීය සාමාජිකත්වය", color: "error", icon: <BlockIcon fontSize="small" /> }
    : isDeceased
    ? { label: "මියගොස් ඇත", color: "error", icon: <BlockIcon fontSize="small" /> }
    : isCanceled
    ? { label: "අවලංගු කර ඇත", color: "error", icon: <BlockIcon fontSize="small" /> }
    : isTerminated
    ? { label: "අහෝසි වී ඇත (Terminated)", color: "error", icon: <BlockIcon fontSize="small" /> }
    : isSuspended
    ? { label: "තාවකාලිකව අත්හිටුවා ඇත", color: "warning", icon: <WarningIcon fontSize="small" /> }
    : { label: "සක්‍රීය සාමාජිකත්වය", color: "success", icon: <CheckCircleIcon fontSize="small" /> }

  // Balances matching /member/fullDetails (fallback cleanly if legacy fields only)
  const prevYearBalance =
    memberData.previousYearCarryForward !== undefined
      ? Number(memberData.previousYearCarryForward)
      : Number(memberData.due2023 || 0)
  const currentYearMembershipBalance =
    memberData.currentYearMembershipDue !== undefined
      ? Number(memberData.currentYearMembershipDue)
      : Number(memberData.membershipDue || 0)
  const fineBalance =
    memberData.currentFineDue !== undefined
      ? Number(memberData.currentFineDue)
      : Number(memberData.fineDue ?? memberData.fineTotal ?? 0)
  const totalBalance =
    memberData.totalDue !== undefined
      ? Number(memberData.totalDue)
      : prevYearBalance + currentYearMembershipBalance + fineBalance

  const cardTone = (amount) => {
    if (amount < 0) {
      return { bgcolor: "#ecfdf5", borderColor: "#6ee7b7", textColor: "#065f46" }
    }
    if (amount > 0) {
      return { bgcolor: "#fef2f2", borderColor: "#fca5a5", textColor: "#991b1b" }
    }
    return { bgcolor: "#f0f9ff", borderColor: "#93c5fd", textColor: "#1e40af" }
  }

  const prevTone = cardTone(prevYearBalance)
  const memTone = cardTone(currentYearMembershipBalance)
  const fineTone = cardTone(fineBalance)
  const totalTone = cardTone(totalBalance)

  return (
    <Layout>
      <Container maxWidth="lg" sx={{ py: 3, px: { xs: 1.5, sm: 3 } }}>
        {/* Page Header */}
        <Box sx={{ textAlign: "center", mb: 2.5 }}>
          <Avatar
            sx={{
              width: 72,
              height: 72,
              margin: "0 auto 12px",
              background: "linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)",
            }}
          >
            <PersonIcon fontSize="large" />
          </Avatar>
          <Typography variant="h4" sx={{ fontWeight: "bold", color: "#1e293b", mb: 0.5 }}>
            සාමාජික මුල් පිටුව
          </Typography>
          <Typography variant="subtitle1" color="text.secondary">
            ඔබගේ සමිති සාමාජිකත්වයේ සම්පූර්ණ විස්තර
          </Typography>

          {/* Status & Standing Chip Strip */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 1,
              mt: 2,
            }}
          >
            <Chip
              icon={standingBadge.icon}
              label={standingBadge.label}
              color={standingBadge.color}
              sx={{ fontWeight: 700 }}
            />
            <Chip
              label={`තත්වය: ${MEMBER_STATUS_LABELS[activeStatus] || activeStatus}`}
              color={activeStatus === "regular" ? "primary" : activeStatus === "canceled" || activeStatus === "suspended" ? "warning" : "info"}
              variant="outlined"
              sx={{ fontWeight: 600, bgcolor: "#fff" }}
            />
            {memberData.membershipRate !== undefined && (
              <Chip
                label={`මාසික ගාස්තුව: ${formatCurrency(memberData.membershipRate)}`}
                variant="outlined"
                sx={{ fontWeight: 600, bgcolor: "#fff" }}
              />
            )}
            {loanElig && (
              <Chip
                icon={<CreditCardIcon fontSize="small" />}
                label={loanElig.canApplyForLoan ? "නව ණය: සුදුසුයි" : "නව ණය: අවහිරයි"}
                color={loanElig.canApplyForLoan ? "success" : "error"}
                variant="outlined"
                sx={{ fontWeight: 600, bgcolor: "#fff" }}
              />
            )}
          </Box>
          {scheduledStatus && (
            <Typography variant="caption" color="info.main" sx={{ display: "block", mt: 1, fontWeight: 600 }}>
              ඉදිරි තත්ව වෙනස: {scheduledStatus.effectiveYear}-
              {String(scheduledStatus.effectiveMonth).padStart(2, "0")} සිට{" "}
              {MEMBER_STATUS_LABELS[scheduledStatus.status] || scheduledStatus.status}
            </Typography>
          )}
        </Box>

        {/* Prominent Standing / Termination / Suspension / Blacklist Alerts */}
        {isDeactivated && (
          <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight="bold">
              මෙම සාමාජිකත්වය අක්‍රීය කර ඇත — දිනය: {formatLoanDate(memberData.deactivated_at)}
            </Typography>
          </Alert>
        )}

        {isDeceased && (
          <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight="bold">
              මෙම සාමාජිකයා මියගොස් ඇත — මරණ දිනය: {formatLoanDate(memberData.dateOfDeath)}
              {memberData.nominalMember?.name
                ? ` | නාමික සාමාජික: ${memberData.nominalMember.name}`
                : ""}
            </Typography>
          </Alert>
        )}

        {!isDeactivated && !isDeceased && isCanceled && (
          <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight="bold">
              මෙම සාමාජිකත්වය අවලංගු කර ඇත.
            </Typography>
          </Alert>
        )}

        {!isDeactivated &&
          !isDeceased &&
          !isCanceled &&
          standingObj &&
          standingObj.standing !== "active" && (
            <Alert
              severity={isTerminated ? "error" : "warning"}
              sx={{
                mb: 2.5,
                borderRadius: 2,
                border: "1px solid",
                borderColor: isTerminated ? "#ef5350" : "#ff9800",
              }}
            >
              <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                {isTerminated
                  ? "සාමාජිකත්වය අහෝසි වීමේ කොන්දේසි සපුරා ඇත"
                  : "සාමාජිකත්වය තාවකාලිකව අත්හිටුවීමේ කොන්දේසි සපුරා ඇත"}
              </Typography>
              <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
                {(standingObj.reasons || []).map((r, idx) => (
                  <li key={idx}>
                    <Typography variant="body2">
                      {isTerminated && r.severity === "suspended"
                        ? `[අත්හිටුවීම් කොන්දේසිය] ${r.text}`
                        : r.text}
                    </Typography>
                  </li>
                ))}
              </Box>
              <Typography variant="caption" display="block" sx={{ mt: 1, fontWeight: 600 }}>
                {isTerminated
                  ? "ව්‍යවස්ථාව අනුව: සාමාජිකත්වය අහෝසි වූ පසු සමිතිය විසින් කිසිදු ගෙවීමක් සිදු කරනු නොලැබේ."
                  : (standingObj.reasons || []).some((r) => r.code === "arrears-limit")
                  ? "ව්‍යවස්ථාව අනුව: අත්හිටුවීමේ ලිපියේ සිට මාස 3ක් ඇතුළත සියලු හිඟ ගෙවා සක්‍රීය නොකළහොත් සාමාජිකත්වය අහෝසි වේ."
                  : "අදාළ ගෙවීම් හෝ පැමිණීම් සම්පූර්ණ කර සාමාජිකත්වය යළි සක්‍රීය කරගත හැක."}
              </Typography>
            </Alert>
          )}

        {memberData.borrowerLoanGuarantorImpact && (() => {
          const impact = memberData.borrowerLoanGuarantorImpact
          const guarantors = Array.isArray(impact.guarantors) ? impact.guarantors : []
          return impact.guarantorsSuspended ? (
            <Alert
              severity="error"
              sx={{
                mb: 2.5,
                borderRadius: 2,
                border: "1.5px solid #ef5350",
              }}
            >
              <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                ඔබගේ ණය (අංක {impact.loanNumber}) හේතුවෙන් ඇපකරුවන්ගේ සාමාජිකත්වය ද අත්හිටුවී ඇත
              </Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>
                මාස {impact.unpaidMonths} ක් පොලිය නොගෙවීම නිසා (ඇපකරු සීමාව: මාස{" "}
                {impact.guarantorSuspendMonths}+), ඔබගේ ණය සඳහා ඇප වූ පහත සාමාජිකයින්ගේ
                සාමාජිකත්වය ද තාවකාලිකව අත්හිටුවීමට ලක්ව ඇත:
              </Typography>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 1 }}>
                {guarantors.map((g, idx) => (
                  <Chip
                    key={`${g.member_id || idx}`}
                    color="error"
                    variant="outlined"
                    size="small"
                    label={`#${g.member_id} — ${g.name}`}
                    sx={{ bgcolor: "#fff", fontWeight: 700 }}
                  />
                ))}
              </Box>
              <Typography variant="caption" display="block" sx={{ fontWeight: 600 }}>
                කරුණාකර හිඟ ණය පොලිය හැකි ඉක්මනින් ගෙවා ඔබගේ සහ ඇපකරුවන්ගේ සාමාජිකත්වය යළි සක්‍රීය කරගන්න.
              </Typography>
            </Alert>
          ) : (
            <Alert
              severity="warning"
              sx={{
                mb: 2.5,
                borderRadius: 2,
                border: "1px solid #ff9800",
              }}
            >
              <Typography variant="body2" fontWeight={600}>
                ඔබගේ ණය (අංක {impact.loanNumber}) පොලිය තව මාස{" "}
                {impact.monthsUntilGuarantorSuspension} ක් නොගෙවුවහොත් (සීමාව: මාස{" "}
                {impact.guarantorSuspendMonths}+), ඇපකරුවන් (
                {guarantors.map((g) => `#${g.member_id} ${g.name}`).join(", ")}) ගේ
                සාමාජිකත්වය ද අත්හිටුවීමට ලක්වේ.
              </Typography>
            </Alert>
          )
        })()}

        {loanElig?.loanOverdueBan?.isBanned && (
          <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight="bold">
              {loanElig.loanOverdueBan.manual
                ? "ඔබගේ ගිණුම නව ණය සඳහා අසාදු ලේඛනගත (Blacklist) කර ඇත."
                : `පසුගිය ණය (${loanElig.loanOverdueBan.loanNumber}) කාල සීමාව ඉක්මවූ නිසා නව ණය සඳහා අසාදු ලේඛනගත (Blacklist) කර ඇත.`}
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              තහනම අවසන් වන දිනය: <strong>{formatLoanDate(loanElig.loanOverdueBan.banUntil)}</strong>
            </Typography>
          </Alert>
        )}

        {/* Financial Summary Cards */}
        <Grid2 container spacing={2.5} sx={{ mb: 3 }}>
          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
            <Card
              elevation={0}
              sx={{
                height: "100%",
                bgcolor: prevTone.bgcolor,
                border: `1.5px solid ${prevTone.borderColor}`,
                borderRadius: 3,
              }}
            >
              <CardContent sx={{ textAlign: "center", p: 2.5 }}>
                <Box sx={{ display: "flex", justifyContent: "center", mb: 1, color: prevTone.textColor }}>
                  {getStatusIcon(prevYearBalance)}
                </Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.75 }}>
                  පසුගිය වසර ({currentYear - 1})
                </Typography>
                <Chip
                  label={prevYearBalance < 0 ? "ඉතිරිය" : prevYearBalance > 0 ? "හිඟය" : "ගෙවා ඇත"}
                  color={getStatusColor(prevYearBalance)}
                  size="small"
                  sx={{ mb: 1 }}
                />
                <Typography variant="h6" sx={{ fontWeight: 800, color: prevTone.textColor }}>
                  {formatCurrency(prevYearBalance)}
                </Typography>
              </CardContent>
            </Card>
          </Grid2>

          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
            <Card
              elevation={0}
              sx={{
                height: "100%",
                bgcolor: memTone.bgcolor,
                border: `1.5px solid ${memTone.borderColor}`,
                borderRadius: 3,
              }}
            >
              <CardContent sx={{ textAlign: "center", p: 2.5 }}>
                <Box sx={{ display: "flex", justifyContent: "center", mb: 1, color: memTone.textColor }}>
                  {getStatusIcon(currentYearMembershipBalance)}
                </Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.75 }}>
                  සාමාජික මුදල් ({currentYear})
                </Typography>
                <Chip
                  label={
                    currentYearMembershipBalance < 0
                      ? "ඉතිරිය"
                      : currentYearMembershipBalance > 0
                      ? "හිඟය"
                      : "ගෙවා ඇත"
                  }
                  color={getStatusColor(currentYearMembershipBalance)}
                  size="small"
                  sx={{ mb: 1 }}
                />
                <Typography variant="h6" sx={{ fontWeight: 800, color: memTone.textColor }}>
                  {formatCurrency(currentYearMembershipBalance)}
                </Typography>
              </CardContent>
            </Card>
          </Grid2>

          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
            <Card
              elevation={0}
              sx={{
                height: "100%",
                bgcolor: fineTone.bgcolor,
                border: `1.5px solid ${fineTone.borderColor}`,
                borderRadius: 3,
              }}
            >
              <CardContent sx={{ textAlign: "center", p: 2.5 }}>
                <Box sx={{ display: "flex", justifyContent: "center", mb: 1, color: fineTone.textColor }}>
                  <GavelIcon />
                </Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.75 }}>
                  දඩ මුදල් (හිඟ)
                </Typography>
                <Chip
                  label={fineBalance > 0 ? "දඩ හිඟ" : "හිඟ නැත"}
                  color={fineBalance > 0 ? "error" : "success"}
                  size="small"
                  sx={{ mb: 1 }}
                />
                <Typography variant="h6" sx={{ fontWeight: 800, color: fineTone.textColor }}>
                  {formatCurrency(fineBalance)}
                </Typography>
              </CardContent>
            </Card>
          </Grid2>

          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
            <Card
              elevation={0}
              sx={{
                height: "100%",
                bgcolor: totalTone.bgcolor,
                border: `1.5px solid ${totalTone.borderColor}`,
                borderRadius: 3,
              }}
            >
              <CardContent sx={{ textAlign: "center", p: 2.5 }}>
                <Box sx={{ display: "flex", justifyContent: "center", mb: 1, color: totalTone.textColor }}>
                  {getStatusIcon(totalBalance)}
                </Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.75 }}>
                  සම්පූර්ණ ශේෂය
                </Typography>
                <Chip
                  label={totalBalance < 0 ? "මුළු ඉතිරිය" : totalBalance > 0 ? "මුළු හිඟය" : "ශුන්‍ය"}
                  color={getStatusColor(totalBalance)}
                  size="small"
                  sx={{ mb: 1 }}
                />
                <Typography variant="h6" sx={{ fontWeight: 800, color: totalTone.textColor }}>
                  {formatCurrency(totalBalance)}
                </Typography>
              </CardContent>
            </Card>
          </Grid2>
        </Grid2>

        <Divider sx={{ my: 3 }} />

        {/* Information Sections */}
        <Grid2 container spacing={3}>
          {/* Contact Information */}
          <Grid2 size={{ xs: 12, md: 6 }}>
            <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", height: "100%", overflow: "hidden" }}>
              <Box
                sx={{
                  background: "linear-gradient(135deg, #2196f3 0%, #42a5f5 100%)",
                  color: "white",
                  p: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ fontWeight: "bold", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <PersonIcon sx={{ mr: 1 }} />
                  සම්බන්ධතා තොරතුරු
                </Typography>
              </Box>
              <CardContent sx={{ p: 2.5 }}>
                <List disablePadding>
                  <ListItem sx={{ py: 1.25, px: 0 }}>
                    <LocationOnIcon sx={{ mr: 2, color: "#64748b" }} />
                    <ListItemText
                      primary="බල ප්‍රදේශය"
                      secondary={memberData?.area || "ලබා දී නැත"}
                      primaryTypographyProps={{ fontWeight: "bold" }}
                    />
                  </ListItem>
                  <Divider />
                  <ListItem sx={{ py: 1.25, px: 0 }}>
                    <HomeIcon sx={{ mr: 2, color: "#64748b" }} />
                    <ListItemText
                      primary="ලිපිනය"
                      secondary={memberData?.address || "ලබා දී නැත"}
                      primaryTypographyProps={{ fontWeight: "bold" }}
                    />
                  </ListItem>
                  <Divider />
                  <ListItem sx={{ py: 1.25, px: 0 }}>
                    <PhoneIcon sx={{ mr: 2, color: "#64748b" }} />
                    <ListItemText
                      primary="ජංගම දුරකථන"
                      secondary={memberData?.mobile || "ලබා දී නැත"}
                      primaryTypographyProps={{ fontWeight: "bold" }}
                    />
                  </ListItem>
                  <Divider />
                  <ListItem sx={{ py: 1.25, px: 0 }}>
                    <WhatsAppIcon sx={{ mr: 2, color: "#25D366" }} />
                    <ListItemText
                      primary="WhatsApp"
                      secondary={memberData?.whatsApp || "ලබා දී නැත"}
                      primaryTypographyProps={{ fontWeight: "bold" }}
                    />
                  </ListItem>
                  <Divider />
                  <ListItem sx={{ py: 1.25, px: 0 }}>
                    <EmailIcon sx={{ mr: 2, color: "#64748b" }} />
                    <ListItemText
                      primary="Email"
                      secondary={memberData?.email || "ලබා දී නැත"}
                      primaryTypographyProps={{ fontWeight: "bold" }}
                    />
                  </ListItem>
                </List>
              </CardContent>
            </Card>
          </Grid2>

          {/* Activity & Status Information */}
          <Grid2 size={{ xs: 12, md: 6 }}>
            <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", height: "100%", overflow: "hidden" }}>
              <Box
                sx={{
                  background: "linear-gradient(135deg, #ff9800 0%, #ffb74d 100%)",
                  color: "white",
                  p: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ fontWeight: "bold", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <AssignmentIcon sx={{ mr: 1 }} />
                  සමිති ක්‍රියාකාරකම් සහ තත්ත්වය
                </Typography>
              </Box>
              <CardContent sx={{ p: 2.5 }}>
                <List disablePadding>
                  <ListItem sx={{ py: 1.25, px: 0 }}>
                    <EventBusyIcon sx={{ mr: 2, color: "#f44336" }} />
                    <ListItemText
                      primary="නොකඩවා මහා සභා නොපැමිණීම්"
                      secondary={
                        <Chip
                          label={memberData?.meetingAbsents ? `${memberData.meetingAbsents} වතාවක්` : "නැත"}
                          color={memberData?.meetingAbsents > 0 ? "error" : "success"}
                          size="small"
                        />
                      }
                      primaryTypographyProps={{ fontWeight: "bold" }}
                    />
                  </ListItem>
                  <Divider />
                  <ListItem sx={{ py: 1.25, px: 0, flexDirection: "column", alignItems: "flex-start" }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 0.75 }}>
                      සාමාජික තත්වය
                    </Typography>
                    <Chip
                      label={MEMBER_STATUS_LABELS[activeStatus] || activeStatus}
                      color={activeStatus === "regular" ? "success" : "info"}
                      size="small"
                    />
                    {scheduledStatus && (
                      <Typography variant="caption" color="info.main" sx={{ mt: 0.5, fontWeight: 600 }}>
                        {`${scheduledStatus.effectiveYear}-${String(scheduledStatus.effectiveMonth).padStart(
                          2,
                          "0"
                        )} සිට: ${MEMBER_STATUS_LABELS[scheduledStatus.status] || scheduledStatus.status}`}
                      </Typography>
                    )}
                  </ListItem>
                  <Divider />
                  <ListItem sx={{ py: 1.25, px: 0, flexDirection: "column", alignItems: "flex-start" }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 0.75 }}>
                      සාමාජිකත්ව ස්ථාවරත්වය
                    </Typography>
                    <Chip
                      icon={standingBadge.icon}
                      label={standingBadge.label}
                      color={standingBadge.color}
                      size="small"
                      sx={{ fontWeight: 700 }}
                    />
                  </ListItem>
                  {loanElig && (
                    <>
                      <Divider />
                      <ListItem sx={{ py: 1.25, px: 0, flexDirection: "column", alignItems: "flex-start" }}>
                        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 0.75 }}>
                          ණය සුදුසුකම
                        </Typography>
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                          <Chip
                            label={loanElig.canApplyForLoan ? "නව ණය: සුදුසුයි" : "නව ණය: අවහිරයි"}
                            color={loanElig.canApplyForLoan ? "success" : "error"}
                            size="small"
                          />
                          <Chip
                            label={`ඇපවීම්: ${loanElig.activeGuarantorCount || 0} / ${loanElig.maxGuarantees || 2}`}
                            variant="outlined"
                            size="small"
                          />
                        </Box>
                        {memberData.activeLoan && (
                          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, fontWeight: 600 }}>
                            සක්‍රීය ණය #{memberData.activeLoan.loanNumber} — ඉතිරි මුදල:{" "}
                            {formatCurrency(memberData.activeLoan.loanRemainingAmount)}
                          </Typography>
                        )}
                      </ListItem>
                    </>
                  )}
                </List>
                <MemberHistorySection
                  mode="status"
                  statusHistory={memberData?.statusHistory}
                  paidFreeYears={memberData?.paidFreeYears}
                  compact
                />
                <MemberHistorySection
                  mode="membership"
                  membershipHistory={memberData?.membershipHistory}
                  transferHistory={memberData?.transferHistory}
                  dateOfDeath={memberData?.dateOfDeath}
                  deactivatedAt={memberData?.deactivated_at}
                  membershipTransferredDate={memberData?.membershipTransferredDate}
                  memberName={memberData?.name}
                  compact
                />
                <MemberHistorySection
                  mode="officer"
                  officerHistory={memberData?.officerHistory}
                  compact
                />
              </CardContent>
            </Card>
          </Grid2>
        </Grid2>

        {/* Loan Guarantor Information */}
        {memberData?.loanDetailsAsGuarantor && memberData.loanDetailsAsGuarantor.length > 0 && (
          <>
            <Divider sx={{ my: 3 }} />
            <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", overflow: "hidden" }}>
              <Box
                sx={{
                  background: "linear-gradient(135deg, #9c27b0 0%, #ba68c8 100%)",
                  color: "white",
                  p: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ fontWeight: "bold", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <SecurityIcon sx={{ mr: 1 }} />
                  ණය ඇපකරු විස්තර
                </Typography>
              </Box>
              <CardContent sx={{ p: 2.5 }}>
                {memberData.loanDetailsAsGuarantor.map((loan, key) => {
                  let unpaidMonths =
                    loan.unpaidInterestMonths !== null && loan.unpaidInterestMonths !== undefined
                      ? Number(loan.unpaidInterestMonths)
                      : null

                  if (unpaidMonths === null) {
                    const currentDate = new Date()
                    const loanStartObj = loan.loanDate ? new Date(loan.loanDate) : null
                    let paidThroughDate = loanStartObj
                      ? new Date(loanStartObj.getFullYear(), loanStartObj.getMonth(), loanStartObj.getDate())
                      : null

                    if (paidThroughDate && loan.lastIntPaymentDate) {
                      const lastIntObj = new Date(loan.lastIntPaymentDate)
                      if (!Number.isNaN(lastIntObj.getTime())) {
                        let paidMonths =
                          (lastIntObj.getFullYear() - paidThroughDate.getFullYear()) * 12 +
                          (lastIntObj.getMonth() - paidThroughDate.getMonth())
                        if (lastIntObj.getDate() - paidThroughDate.getDate() > 0) {
                          paidMonths += 1
                        }
                        paidMonths = Math.max(0, paidMonths)
                        const rawMonthIndex = paidThroughDate.getMonth() + paidMonths
                        const targetYear = paidThroughDate.getFullYear() + Math.floor(rawMonthIndex / 12)
                        const targetMonth = ((rawMonthIndex % 12) + 12) % 12
                        const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate()
                        paidThroughDate = new Date(targetYear, targetMonth, Math.min(paidThroughDate.getDate(), lastDay))
                      }
                    }

                    unpaidMonths = 0
                    if (paidThroughDate) {
                      unpaidMonths =
                        (currentDate.getFullYear() - paidThroughDate.getFullYear()) * 12 +
                        (currentDate.getMonth() - paidThroughDate.getMonth())
                      if (currentDate.getDate() < paidThroughDate.getDate()) {
                        unpaidMonths -= 1
                      }
                      unpaidMonths = Math.max(0, unpaidMonths)
                    }
                  }

                  return (
                    <Card
                      key={key}
                      variant="outlined"
                      sx={{
                        mb: 1.5,
                        border: unpaidMonths >= 3 ? "2px solid #f44336" : "1px solid #e0e0e0",
                        borderRadius: 2,
                      }}
                    >
                      <CardContent>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 1 }}>
                          <Typography variant="h6" sx={{ fontWeight: "bold" }}>
                            ණය {loan.loanNumber ? `#${loan.loanNumber}` : `#${key + 1}`}
                          </Typography>
                          <Chip
                            label={unpaidMonths >= 3 ? "අවදානම්" : "සාමාන්‍ය"}
                            color={unpaidMonths >= 3 ? "error" : "success"}
                            size="small"
                          />
                        </Box>
                        <Typography variant="body1" sx={{ mb: 0.75 }}>
                          <strong>ණය ගන්නා:</strong> {loan.loanMember?.member_id} - {loan.loanMember?.name}
                        </Typography>
                        <Typography variant="body1" sx={{ mb: 0.75 }}>
                          <strong>ඉතිරි මුදල:</strong> {formatCurrency(loan.loanRemainingAmount)}
                        </Typography>
                        <Typography variant="body1" sx={{ mb: 0.75 }}>
                          <strong>ණය ගත් දිනය:</strong> {formatLoanDate(loan.loanDate)}
                        </Typography>
                        <Typography
                          variant="body1"
                          sx={{
                            color: unpaidMonths >= 3 ? "#f44336" : "inherit",
                            fontWeight: unpaidMonths >= 3 ? "bold" : "normal",
                          }}
                        >
                          <strong>නොගෙවු මාස:</strong> {unpaidMonths > 0 ? `${unpaidMonths} මාසය` : "නැත"}
                        </Typography>
                      </CardContent>
                    </Card>
                  )
                })}
              </CardContent>
            </Card>
          </>
        )}

        {/* Dependents Information */}
        {memberData?.dependents && memberData.dependents.length > 0 ? (
          <>
            <Divider sx={{ my: 3 }} />
            <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", overflow: "hidden" }}>
              <Box
                sx={{
                  background: "linear-gradient(135deg, #4caf50 0%, #81c784 100%)",
                  color: "white",
                  p: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ fontWeight: "bold", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <GroupIcon sx={{ mr: 1 }} />
                  යැපෙන්නන් ලේඛනය
                </Typography>
              </Box>
              <CardContent sx={{ p: 2.5 }}>
                {(() => {
                  const representativeIndex = getEffectiveRepresentativeIndex(memberData.dependents)
                  return (
                    <Grid2 container spacing={2}>
                      {memberData.dependents.map((dependent, index) => {
                        const isRepresentative = index === representativeIndex
                        const isDeceasedDep = Boolean(dependent.dateOfDeath)
                        return (
                          <Grid2 size={{ xs: 12, sm: 6, md: 4 }} key={index}>
                            <Card
                              variant="outlined"
                              sx={{
                                borderRadius: 2,
                                height: "100%",
                                borderColor: isRepresentative ? "#1976d2" : undefined,
                                borderWidth: isRepresentative ? 2 : 1,
                                background: isRepresentative
                                  ? "linear-gradient(135deg, #f0f7ff 0%, #ffffff 100%)"
                                  : undefined,
                              }}
                            >
                              <CardContent sx={{ textAlign: "center", p: 2 }}>
                                <Avatar
                                  sx={{
                                    width: 48,
                                    height: 48,
                                    margin: "0 auto 10px",
                                    background: isRepresentative
                                      ? "linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)"
                                      : "linear-gradient(135deg, #4caf50 0%, #81c784 100%)",
                                  }}
                                >
                                  <PersonIcon />
                                </Avatar>
                                <Typography variant="subtitle1" sx={{ fontWeight: "bold", mb: 0.75 }}>
                                  {dependent.name}
                                </Typography>
                                <Box
                                  sx={{
                                    display: "flex",
                                    justifyContent: "center",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                    gap: 0.75,
                                  }}
                                >
                                  <Chip label={dependent.relationship} color="primary" size="small" />
                                  {isRepresentative && (
                                    <Chip
                                      icon={<VerifiedUserIcon sx={{ fontSize: 16 }} />}
                                      label="සාමාජිකත්ව නියෝජිතයා"
                                      color="success"
                                      size="small"
                                      sx={{ fontWeight: 700 }}
                                    />
                                  )}
                                  {isDeceasedDep && (
                                    <Chip
                                      label="මියගොස් ඇත"
                                      color="error"
                                      variant="outlined"
                                      size="small"
                                    />
                                  )}
                                </Box>
                              </CardContent>
                            </Card>
                          </Grid2>
                        )
                      })}
                    </Grid2>
                  )
                })()}
                <MemberHistorySection
                  mode="dependents"
                  dependentHistory={memberData?.dependentHistory}
                  siblingsHistory={memberData?.siblingsHistory}
                />
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <Divider sx={{ my: 3 }} />
            <Paper
              elevation={0}
              sx={{
                p: 5,
                textAlign: "center",
                borderRadius: 3,
                border: "1px solid #e2e8f0",
                bgcolor: "#f8fafc",
              }}
            >
              <GroupIcon sx={{ fontSize: 56, color: "#cbd5e1", mb: 1.5 }} />
              <Typography variant="h6" color="text.secondary" gutterBottom>
                යැපෙන්නන් නොමැත
              </Typography>
              <Typography variant="body2" color="text.secondary">
                ඔබට ලියාපදිංචි යැපෙන්නන් නොමැත
              </Typography>
            </Paper>
            <MemberHistorySection
              mode="dependents"
              dependentHistory={memberData?.dependentHistory}
              siblingsHistory={memberData?.siblingsHistory}
            />
          </>
        )}
      </Container>
    </Layout>
  )
}

export default MemberHomePage
