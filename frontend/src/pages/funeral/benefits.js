import React, { useState, useEffect, useMemo, useCallback } from "react"
import { navigate } from "gatsby"
import loadable from "@loadable/component"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  FormControlLabel,
  Grid2,
  InputAdornment,
  InputLabel,
  ListSubheader,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material"
import {
  AccountBalance as LoanIcon,
  CheckCircle as CheckCircleIcon,
  Delete as DeleteIcon,
  LocalFlorist as FuneralIcon,
  Person as PersonIcon,
  Print as PrintIcon,
  ReceiptLong as ReceiptIcon,
  Save as SaveIcon,
  VolumeUp as SpeakerIcon,
  Warehouse as StoreIcon,
  WarningAmber as WarningIcon,
  AutoFixHigh as AutoFixIcon,
} from "@mui/icons-material"
import Layout from "../../components/layout"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import FuneralBenefitInvoice, {
  BENEFIT_TYPE_LABELS,
} from "../../components/funeral/FuneralBenefitInvoice"
import { groupByYear } from "../../utils/groupByYear"
import api from "../../utils/api"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const toLocalDateInputValue = (value) => {
  if (!value) {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, "0")
    const d = String(now.getDate()).padStart(2, "0")
    return `${y}-${m}-${d}`
  }
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return ""
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, "0")
  const d = String(dt.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

const formatDisplayDate = (value) => {
  if (!value) return ""
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return String(value)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, "0")
  const d = String(dt.getDate()).padStart(2, "0")
  return `${y}/${m}/${d}`
}

const getDeceasedName = (funeral) => {
  if (!funeral) return ""
  if (funeral.deceased_id && funeral.member_id) {
    if (String(funeral.deceased_id) === String(funeral.member_id._id)) {
      return funeral.member_id.name || ""
    }
    const deps = Array.isArray(funeral.member_id.dependents)
      ? funeral.member_id.dependents
      : []
    const dep = deps.find((d) => String(d._id) === String(funeral.deceased_id))
    if (dep?.name) return dep.name
  }
  return funeral.member_id?.name || ""
}

const toNum = (v) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

const buildEmptyForm = () => ({
  settledDate: toLocalDateInputValue(),
  isHistoricalRecord: false,
  benefitType: "regular",
  grossBenefitAmount: "50000",
  entitledCoconuts: "200",
  givenCoconuts: "200",
  riceKg: "125",
  membershipDue: "0",
  fineDue: "0",
  useLoan: false,
  loanId: "",
  loanNumber: "",
  loanPrinciple: "0",
  loanInterest: "0",
  loanPenaltyInterest: "0",
  extraCoconutsQty: "0",
  coconutMarketPrice: "0",
  useStoreKeeper: true,
  storeKeeperCharge: "200",
  useSpeaker: false,
  speakerOperatorCharge: "0",
  speakerHireAmount: "0",
  otherDeductionAmount: "0",
  otherDeductionNote: "",
  paidToName: "",
  paidToNic: "",
  paidToRelationship: "",
  remarks: "",
})

export default function FuneralBenefitsPage() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const isTreasurer = roles.includes("treasurer")
  const canView =
    roles.includes("treasurer") ||
    roles.includes("auditor") ||
    roles.includes("chairman") ||
    roles.includes("super-admin") ||
    roles.includes("secretary") ||
    roles.includes("vice-chairman")

  const [availableFunerals, setAvailableFunerals] = useState([])
  const [loadingFunerals, setLoadingFunerals] = useState(false)
  const [selectedFuneralId, setSelectedFuneralId] = useState("")

  const [loadingDetail, setLoadingDetail] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)

  const [detail, setDetail] = useState(null)
  const [form, setForm] = useState(buildEmptyForm())
  const [initialFormSnapshot, setInitialFormSnapshot] = useState("")
  const [tab, setTab] = useState(0)

  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handleAuthStateChange = ({ isAuthenticated: auth, roles: userRoles }) => {
    setIsAuthenticated(auth)
    setRoles(userRoles || [])
    if (!auth) {
      navigate("/login/user-login")
      return
    }
    const allowed =
      userRoles?.includes("treasurer") ||
      userRoles?.includes("auditor") ||
      userRoles?.includes("chairman") ||
      userRoles?.includes("super-admin") ||
      userRoles?.includes("secretary") ||
      userRoles?.includes("vice-chairman")
    if (!allowed) {
      setError(
        "ඔබට මෙම පිටුව බැලීමට අවසර නැත. භාණ්ඩාගාරික, විගණක හෝ සභාපතිවරුන්ට පමණක් ප්‍රවේශ විය හැක."
      )
    }
  }

  const fetchAvailableFunerals = useCallback(async () => {
    setLoadingFunerals(true)
    try {
      const res = await api.get(`${baseUrl}/funeral/getAvailableFunerals`)
      setAvailableFunerals(res.data?.funerals || [])
    } catch (err) {
      console.error("Error loading funerals:", err)
      setError("අවමංගල්‍ය ලැයිස්තුව ලබා ගැනීමේදී දෝෂයක් ඇති විය.")
    } finally {
      setLoadingFunerals(false)
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated && canView) {
      fetchAvailableFunerals()
    }
  }, [isAuthenticated, canView, fetchAvailableFunerals])

  const groupedFunerals = useMemo(
    () => groupByYear(availableFunerals, (f) => f.date),
    [availableFunerals]
  )

  const hydrateFormFromResponse = (data) => {
    const defaults = data?.defaultSettings || {}
    const saved = data?.settlement
    const live = data?.liveDues || {}
    const extraInfo = data?.extraDonationSummary || {}
    const recipient = data?.suggestedRecipient || {}

    if (saved) {
      const d = saved.deductions || {}
      const loanTotal =
        toNum(d.loanPrinciple) +
        toNum(d.loanInterest) +
        toNum(d.loanPenaltyInterest)
      const hydrated = {
        settledDate: toLocalDateInputValue(saved.settledDate),
        isHistoricalRecord: Boolean(saved.isHistoricalRecord),
        benefitType: saved.benefitType || "regular",
        grossBenefitAmount: String(saved.grossBenefitAmount ?? 0),
        entitledCoconuts: String(saved.entitledCoconuts ?? 0),
        givenCoconuts: String(saved.givenCoconuts ?? 0),
        riceKg: String(saved.riceKg ?? 0),
        membershipDue: String(d.membershipDue ?? 0),
        fineDue: String(d.fineDue ?? 0),
        useLoan: loanTotal > 0,
        loanId: d.loanId || "",
        loanNumber: d.loanNumber || "",
        loanPrinciple: String(d.loanPrinciple ?? 0),
        loanInterest: String(d.loanInterest ?? 0),
        loanPenaltyInterest: String(d.loanPenaltyInterest ?? 0),
        extraCoconutsQty: String(d.extraCoconutsQty ?? 0),
        coconutMarketPrice: String(d.coconutMarketPrice ?? 0),
        useStoreKeeper: toNum(d.storeKeeperCharge) > 0,
        storeKeeperCharge: String(d.storeKeeperCharge ?? 0),
        useSpeaker:
          toNum(d.speakerOperatorCharge) > 0 || toNum(d.speakerHireAmount) > 0,
        speakerOperatorCharge: String(d.speakerOperatorCharge ?? 0),
        speakerHireAmount: String(d.speakerHireAmount ?? 0),
        otherDeductionAmount: String(d.otherDeductionAmount ?? 0),
        otherDeductionNote: d.otherDeductionNote || "",
        paidToName: saved.paidToName || "",
        paidToNic: saved.paidToNic || "",
        paidToRelationship: saved.paidToRelationship || "",
        remarks: saved.remarks || "",
      }
      setForm(hydrated)
      setInitialFormSnapshot(JSON.stringify(hydrated))
      return
    }

    const entitledCoconuts = Number(defaults.coconuts ?? 200)
    const collected = Number(extraInfo.collectedCoconuts || 0)
    const hasRecordedAreas = Number(extraInfo.recordedAreasCount || 0) > 0
    // When areas are recorded, prefill actual collected coconuts (supports both extra and shortfall)
    const initialGivenCoconuts = hasRecordedAreas ? collected : entitledCoconuts
    const initialExtraQty = Math.max(0, initialGivenCoconuts - entitledCoconuts)
    const activeLoan = live.activeLoan
    const regularAmount = Number(defaults.regularBenefitPayment ?? 50000)

    const hydrated = {
      settledDate: data?.funeral?.date
        ? toLocalDateInputValue(data.funeral.date)
        : toLocalDateInputValue(),
      isHistoricalRecord: false,
      benefitType: "regular",
      grossBenefitAmount: String(regularAmount),
      entitledCoconuts: String(entitledCoconuts),
      givenCoconuts: String(initialGivenCoconuts),
      riceKg: String(defaults.riceKg ?? 125),
      membershipDue: String(live.membershipDue ?? 0),
      fineDue: String(live.fineDue ?? 0),
      useLoan: Boolean(activeLoan),
      loanId: activeLoan?._id || "",
      loanNumber: activeLoan?.loanNumber || "",
      loanPrinciple: String(activeLoan?.loanRemainingAmount ?? 0),
      loanInterest: String(activeLoan?.unpaidInterest ?? 0),
      loanPenaltyInterest: String(activeLoan?.penaltyInterest ?? 0),
      extraCoconutsQty: String(initialExtraQty),
      coconutMarketPrice: String(extraInfo.coconutPrice ?? 0),
      useStoreKeeper: true,
      storeKeeperCharge: String(defaults.storeKeeperCharge ?? 200),
      useSpeaker: false,
      speakerOperatorCharge: "0",
      speakerHireAmount: "0",
      otherDeductionAmount: "0",
      otherDeductionNote: "",
      paidToName: recipient.name || "",
      paidToNic: recipient.nic || "",
      paidToRelationship: recipient.relationship || "",
      remarks: "",
    }
    setForm(hydrated)
    setInitialFormSnapshot(JSON.stringify(hydrated))
  }

  const loadSettlementDetail = useCallback(async (funeralId) => {
    if (!funeralId) {
      setDetail(null)
      return
    }
    setLoadingDetail(true)
    setError("")
    try {
      const res = await api.get(`${baseUrl}/funeral/benefitSettlement/${funeralId}`)
      setDetail(res.data)
      hydrateFormFromResponse(res.data)
    } catch (err) {
      console.error("Error loading benefit settlement:", err)
      setDetail(null)
      setError(
        err.response?.data?.message ||
          "අවමංගල්‍ය ප්‍රතිලාභ තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  const handleFuneralChange = (funeralId) => {
    setSelectedFuneralId(funeralId)
    setSuccess("")
    setError("")
    setTab(0)
    loadSettlementDetail(funeralId)
  }

  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value }
      if (field === "entitledCoconuts" || field === "givenCoconuts") {
        const diff = toNum(next.givenCoconuts) - toNum(next.entitledCoconuts)
        next.extraCoconutsQty = String(Math.max(0, Math.round(diff)))
      } else if (field === "extraCoconutsQty") {
        const entitled = toNum(next.entitledCoconuts)
        const extra = toNum(next.extraCoconutsQty)
        next.givenCoconuts = String(Math.round(entitled + extra))
      }
      return next
    })
  }

  const handleBenefitTypeChange = (type) => {
    const defaults = detail?.defaultSettings || {}
    const extraInfo = detail?.extraDonationSummary || {}
    const hasRecordedAreas = Number(extraInfo.recordedAreasCount || 0) > 0
    const collected = Number(extraInfo.collectedCoconuts || 0)
    const regularCash = Number(defaults.regularBenefitPayment ?? 50000)
    const defaultCoconuts = Number(defaults.coconuts ?? 200)
    const defaultRice = Number(defaults.riceKg ?? 125)

    setForm((prev) => {
      let gross = prev.grossBenefitAmount
      let coconuts = prev.entitledCoconuts
      let given = prev.givenCoconuts
      let rice = prev.riceKg

      if (type === "regular") {
        gross = String(regularCash)
        coconuts = String(defaultCoconuts)
        rice = String(defaultRice)
        if (toNum(given) === 0) {
          given = String(hasRecordedAreas ? collected : defaultCoconuts)
        }
      } else if (type === "suspended_50") {
        gross = String(Math.round(regularCash * 0.5))
        coconuts = String(defaultCoconuts)
        rice = String(defaultRice)
        if (toNum(given) === 0) {
          given = String(hasRecordedAreas ? collected : defaultCoconuts)
        }
      } else if (type === "no_ceremony") {
        gross = "25000"
        coconuts = "0"
        given = "0"
        rice = "0"
      } else if (type === "spouse_parent") {
        gross = "10000"
        coconuts = "0"
        given = "0"
        rice = "0"
      } else if (type === "guest") {
        gross = "15000"
        coconuts = "0"
        given = "0"
        rice = "0"
      }

      const extraQty = Math.max(0, Math.round(toNum(given) - toNum(coconuts)))
      return {
        ...prev,
        benefitType: type,
        grossBenefitAmount: gross,
        entitledCoconuts: coconuts,
        givenCoconuts: given,
        extraCoconutsQty: String(extraQty),
        riceKg: rice,
      }
    })
  }

  const handleToggleLoan = (checked) => {
    const loan = detail?.liveDues?.activeLoan || detail?.liveDues?.linkedLoan
    setForm((prev) => {
      if (!checked) {
        return {
          ...prev,
          useLoan: false,
          loanPrinciple: "0",
          loanInterest: "0",
          loanPenaltyInterest: "0",
        }
      }
      return {
        ...prev,
        useLoan: true,
        loanId: loan?._id || prev.loanId,
        loanNumber: loan?.loanNumber || prev.loanNumber,
        loanPrinciple: String(loan?.loanRemainingAmount ?? prev.loanPrinciple ?? 0),
        loanInterest: String(loan?.unpaidInterest ?? prev.loanInterest ?? 0),
        loanPenaltyInterest: String(
          loan?.penaltyInterest ?? prev.loanPenaltyInterest ?? 0
        ),
      }
    })
  }

  const handleToggleStoreKeeper = (checked) => {
    const defaultFee = Number(detail?.defaultSettings?.storeKeeperCharge ?? 200)
    setForm((prev) => ({
      ...prev,
      useStoreKeeper: checked,
      storeKeeperCharge: checked ? String(defaultFee) : "0",
    }))
  }

  const handleToggleSpeaker = (checked) => {
    const opFee = Number(detail?.defaultSettings?.speakerOperatorCharge ?? 750)
    const hireFee = Number(detail?.defaultSettings?.speakerHireCharge ?? 1500)
    setForm((prev) => ({
      ...prev,
      useSpeaker: checked,
      speakerOperatorCharge: checked ? String(opFee) : "0",
      speakerHireAmount: checked ? String(hireFee) : "0",
    }))
  }

  const handleApplyExtraCoconutSuggestion = () => {
    const extraInfo = detail?.extraDonationSummary || {}
    const collected = Number(extraInfo.collectedCoconuts || 0)
    const entitled = toNum(form.entitledCoconuts)
    const extraQty = Math.max(0, collected - entitled)
    const price = Number(extraInfo.coconutPrice || 0)
    setForm((prev) => ({
      ...prev,
      givenCoconuts: String(collected),
      extraCoconutsQty: String(extraQty),
      coconutMarketPrice: price > 0 ? String(price) : prev.coconutMarketPrice,
    }))
  }

  const handleFillLiveDues = () => {
    const live = detail?.liveDues || {}
    setForm((prev) => ({
      ...prev,
      membershipDue: String(live.membershipDue ?? 0),
      fineDue: String(live.fineDue ?? 0),
    }))
  }

  const computed = useMemo(() => {
    const gross = Math.round(toNum(form.grossBenefitAmount))
    const membershipDue = Math.round(toNum(form.membershipDue))
    const fineDue = Math.round(toNum(form.fineDue))
    const loanPrinciple = form.useLoan ? Math.round(toNum(form.loanPrinciple)) : 0
    const loanInterest = form.useLoan ? Math.round(toNum(form.loanInterest)) : 0
    const loanPenaltyInterest = form.useLoan
      ? Math.round(toNum(form.loanPenaltyInterest))
      : 0
    const loanTotal = loanPrinciple + loanInterest + loanPenaltyInterest
    const entitledCoconuts = Math.round(toNum(form.entitledCoconuts))
    const givenCoconuts = Math.round(toNum(form.givenCoconuts))
    const coconutDiff = givenCoconuts - entitledCoconuts
    const extraCoconutsQty = coconutDiff > 0 ? coconutDiff : 0
    const shortfallCoconutsQty = coconutDiff < 0 ? Math.abs(coconutDiff) : 0
    const coconutMarketPrice = toNum(form.coconutMarketPrice)
    const extraCoconutsAmount = Math.round(extraCoconutsQty * coconutMarketPrice)
    const coconutShortfallAmount = Math.round(shortfallCoconutsQty * coconutMarketPrice)
    const storeKeeperCharge = form.useStoreKeeper
      ? Math.round(toNum(form.storeKeeperCharge))
      : 0
    const speakerOperatorCharge = form.useSpeaker
      ? Math.round(toNum(form.speakerOperatorCharge))
      : 0
    const speakerHireAmount = form.useSpeaker
      ? Math.round(toNum(form.speakerHireAmount))
      : 0
    const otherDeductionAmount = Math.round(toNum(form.otherDeductionAmount))

    const totalCashBenefit = gross + coconutShortfallAmount
    const totalDeductions =
      membershipDue +
      fineDue +
      loanTotal +
      extraCoconutsAmount +
      storeKeeperCharge +
      speakerOperatorCharge +
      speakerHireAmount +
      otherDeductionAmount
    const netPayableAmount = totalCashBenefit - totalDeductions

    return {
      gross,
      membershipDue,
      fineDue,
      loanPrinciple,
      loanInterest,
      loanPenaltyInterest,
      loanTotal,
      entitledCoconuts,
      givenCoconuts,
      extraCoconutsQty,
      shortfallCoconutsQty,
      coconutMarketPrice,
      extraCoconutsAmount,
      coconutShortfallAmount,
      totalCashBenefit,
      storeKeeperCharge,
      speakerOperatorCharge,
      speakerHireAmount,
      otherDeductionAmount,
      totalDeductions,
      netPayableAmount,
    }
  }, [form])

  const isSaved = Boolean(detail?.settlement?.settledDate)
  const isDirty = initialFormSnapshot !== JSON.stringify(form)
  const canSubmit = isTreasurer && Boolean(form.settledDate) && !saving && (!isSaved || isDirty)

  const handleSave = async () => {
    if (!selectedFuneralId || !isTreasurer) return
    setSaving(true)
    setError("")
    setSuccess("")
    try {
      const payload = {
        settledDate: form.settledDate,
        isHistoricalRecord: Boolean(form.isHistoricalRecord),
        benefitType: form.benefitType,
        grossBenefitAmount: computed.gross,
        entitledCoconuts: Math.round(toNum(form.entitledCoconuts)),
        givenCoconuts: Math.round(toNum(form.givenCoconuts)),
        riceKg: toNum(form.riceKg),
        paidToName: form.paidToName,
        paidToNic: form.paidToNic,
        paidToRelationship: form.paidToRelationship,
        remarks: form.remarks,
        deductions: {
          membershipDue: computed.membershipDue,
          fineDue: computed.fineDue,
          loanId: form.useLoan ? form.loanId || null : null,
          loanNumber: form.useLoan ? form.loanNumber || "" : "",
          loanPrinciple: computed.loanPrinciple,
          loanInterest: computed.loanInterest,
          loanPenaltyInterest: computed.loanPenaltyInterest,
          extraCoconutsQty: computed.extraCoconutsQty,
          coconutMarketPrice: computed.coconutMarketPrice,
          storeKeeperCharge: computed.storeKeeperCharge,
          speakerOperatorCharge: computed.speakerOperatorCharge,
          speakerHireAmount: computed.speakerHireAmount,
          otherDeductionAmount: computed.otherDeductionAmount,
          otherDeductionNote: form.otherDeductionNote,
        },
      }
      const res = await api.put(
        `${baseUrl}/funeral/benefitSettlement/${selectedFuneralId}`,
        payload
      )
      setSuccess(
        res.data?.message || "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සාර්ථකව සුරකින ලදී."
      )
      await Promise.all([
        loadSettlementDetail(selectedFuneralId),
        fetchAvailableFunerals(),
      ])
    } catch (err) {
      console.error("Error saving benefit settlement:", err)
      setError(
        err.response?.data?.message ||
          "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සුරැකීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!selectedFuneralId || !isTreasurer) return
    setDeleting(true)
    setError("")
    setSuccess("")
    try {
      const res = await api.delete(
        `${baseUrl}/funeral/benefitSettlement/${selectedFuneralId}`
      )
      setDeleteConfirmOpen(false)
      setSuccess(
        res.data?.message ||
          "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සහ අදාළ ගිණුම් සටහන් ඉවත් කරන ලදී."
      )
      await Promise.all([
        loadSettlementDetail(selectedFuneralId),
        fetchAvailableFunerals(),
      ])
    } catch (err) {
      console.error("Error deleting benefit settlement:", err)
      setError(
        err.response?.data?.message ||
          "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම ඉවත් කිරීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setDeleting(false)
    }
  }

  const voucherData = useMemo(() => {
    return {
      invoiceNumber: detail?.settlement?.invoiceNumber || "",
      settledDate: form.settledDate,
      benefitType: form.benefitType,
      grossBenefitAmount: computed.gross,
      entitledCoconuts: computed.entitledCoconuts,
      givenCoconuts: computed.givenCoconuts,
      riceKg: toNum(form.riceKg),
      shortfallCoconutsQty: computed.shortfallCoconutsQty,
      coconutShortfallAmount: computed.coconutShortfallAmount,
      totalCashBenefitAmount: computed.totalCashBenefit,
      deductions: {
        membershipDue: computed.membershipDue,
        fineDue: computed.fineDue,
        loanNumber: form.useLoan ? form.loanNumber : "",
        loanPrinciple: computed.loanPrinciple,
        loanInterest: computed.loanInterest,
        loanPenaltyInterest: computed.loanPenaltyInterest,
        extraCoconutsQty: computed.extraCoconutsQty,
        coconutMarketPrice: computed.coconutMarketPrice,
        extraCoconutsAmount: computed.extraCoconutsAmount,
        storeKeeperCharge: computed.storeKeeperCharge,
        speakerOperatorCharge: computed.speakerOperatorCharge,
        speakerHireAmount: computed.speakerHireAmount,
        otherDeductionAmount: computed.otherDeductionAmount,
        otherDeductionNote: form.otherDeductionNote,
      },
      totalDeductions: computed.totalDeductions,
      netPayableAmount: computed.netPayableAmount,
      paidToName: form.paidToName,
      paidToNic: form.paidToNic,
      paidToRelationship: form.paidToRelationship,
      remarks: form.remarks,
    }
  }, [detail?.settlement?.invoiceNumber, form, computed])

  const loanOption =
    detail?.liveDues?.activeLoan || detail?.liveDues?.linkedLoan || null

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ maxWidth: 1200, mx: "auto", px: { xs: 1.5, sm: 3 }, py: 3 }}>
        {/* Header Banner */}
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
                }}
              >
                <ReceiptIcon sx={{ fontSize: 30, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.2rem", sm: "1.6rem" },
                  }}
                >
                  අවමංගල්‍ය ප්‍රතිලාභ සහ බිල්පත
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.3, fontSize: { xs: "0.8rem", sm: "0.9rem" } }}
                >
                  මුදල්, පොල්, සහල් ප්‍රතිලාභ, අඩු කිරීම් ගණනය කිරීම සහ මුද්‍රණ බිල්පත (වවුචරය)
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

        {error && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError("")}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setSuccess("")}>
            {success}
          </Alert>
        )}

        {/* Funeral Selection */}
        <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <FormControl fullWidth size="small">
              <InputLabel id="benefit-funeral-select-label">
                අවමංගල්‍ය උත්සවය තෝරන්න
              </InputLabel>
              <Select
                labelId="benefit-funeral-select-label"
                value={selectedFuneralId}
                label="අවමංගල්‍ය උත්සවය තෝරන්න"
                onChange={(e) => handleFuneralChange(e.target.value)}
                disabled={loadingFunerals || !canView}
              >
                <MenuItem value="">
                  <em>
                    {loadingFunerals
                      ? "අවමංගල්‍ය ලැයිස්තුව පූරණය වෙමින්..."
                      : "අවමංගල්‍ය උත්සවයක් තෝරන්න"}
                  </em>
                </MenuItem>
                {groupedFunerals.flatMap(([year, funerals]) => [
                  <ListSubheader
                    key={`year-${year}`}
                    sx={{
                      fontWeight: 700,
                      lineHeight: "34px",
                      bgcolor: "#eef2ff",
                      color: "#4338ca",
                    }}
                  >
                    {year}
                  </ListSubheader>,
                  ...funerals.map((fun) => {
                    const deceasedName = getDeceasedName(fun)
                    const dateStr = fun.date ? formatDisplayDate(fun.date) : ""
                    const memberId = fun.member_id?.member_id
                      ? `#${fun.member_id.member_id} - `
                      : ""
                    const memberName = fun.member_id?.name || ""
                    const area = fun.member_id?.area ? `, ${fun.member_id.area}` : ""
                    return (
                      <MenuItem key={fun._id} value={fun._id} sx={{ pl: 3 }}>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            width: "100%",
                            gap: 1.5,
                          }}
                        >
                          <span>{`${dateStr} — ${deceasedName || memberName} (${memberId}${memberName}${area})`}</span>
                          {fun.hasBenefitSettlement && (
                            <Chip
                              label="✓ ගෙවා ඇත"
                              color="success"
                              size="small"
                              sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700 }}
                            />
                          )}
                        </Box>
                      </MenuItem>
                    )
                  }),
                ])}
              </Select>
            </FormControl>
          </CardContent>
        </Card>

        {loadingDetail && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress />
          </Box>
        )}

        {!loadingDetail && selectedFuneralId && detail && (
          <>
            {/* Member & Deceased Info Header Card */}
            <Card
              elevation={0}
              sx={{ mb: 2.5, borderRadius: 3, border: "1px solid #e2e8f0", bgcolor: "#f8fafc" }}
            >
              <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                <Grid2 container spacing={2} alignItems="center">
                  <Grid2 size={{ xs: 12, md: 8 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 0.75 }}>
                      <PersonIcon color="primary" fontSize="small" />
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        සාමාජික #{detail.member.member_id} — {detail.member.name}
                      </Typography>
                      {detail.member.area && (
                        <Chip label={detail.member.area} size="small" variant="outlined" />
                      )}
                      {isSaved && (
                        <Chip
                          icon={<CheckCircleIcon />}
                          label={`බිල්පත: ${detail.settlement.invoiceNumber}`}
                          color="success"
                          size="small"
                          sx={{ fontWeight: 600 }}
                        />
                      )}
                      {isSaved && detail.settlement?.isHistoricalRecord && (
                        <Chip
                          label="පැරණි වාර්තාවක් (ලෙජර් රහිත)"
                          color="warning"
                          variant="outlined"
                          size="small"
                          sx={{ fontWeight: 600 }}
                        />
                      )}
                    </Box>
                    <Typography variant="body2" color="text.secondary">
                      <strong>මියගිය අය:</strong> {detail.funeral.deceasedName}
                      {detail.funeral.deceasedRelationship
                        ? ` (${detail.funeral.deceasedRelationship})`
                        : ""}{" "}
                      | <strong>අවමංගල්‍ය දිනය:</strong>{" "}
                      {formatDisplayDate(detail.funeral.date)}
                    </Typography>
                  </Grid2>
                  {(isSaved || isTreasurer) && (
                    <Grid2 size={{ xs: 12, md: 4 }} sx={{ textAlign: { xs: "left", md: "right" } }}>
                      <Button
                        variant="outlined"
                        startIcon={<PrintIcon />}
                        onClick={() => setTab(1)}
                        sx={{ borderRadius: 2, fontWeight: 600 }}
                      >
                        බිල්පත බලන්න / මුද්‍රණය
                      </Button>
                    </Grid2>
                  )}
                </Grid2>
              </CardContent>
            </Card>

            {/* Clean Read-Only State when settlement not recorded yet */}
            {!isSaved && !isTreasurer ? (
              <Paper
                elevation={0}
                sx={{
                  p: { xs: 3, sm: 5 },
                  textAlign: "center",
                  borderRadius: 3,
                  border: "1px dashed #cbd5e1",
                  bgcolor: "#f8fafc",
                }}
              >
                <ReceiptIcon sx={{ fontSize: 46, color: "#94a3b8", mb: 1 }} />
                <Typography variant="h6" sx={{ fontWeight: 700, color: "#334155", mb: 0.75 }}>
                  මෙම අවමංගල්‍යය සඳහා ප්‍රතිලාභ ගෙවීම තවමත් සටහන් කර නොමැත
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  භාණ්ඩාගාරික විසින් ප්‍රතිලාභ ගෙවීම් විස්තර සුරැකීමෙන් පසු මෙහි ස්ථිර වාර්තාව සහ බිල්පත දර්ශනය වනු ඇත.
                </Typography>
              </Paper>
            ) : (
            <>
            {/* Standing Warning */}
            {detail.standing?.isSuspended && (
              <Alert
                severity="warning"
                icon={<WarningIcon />}
                sx={{ mb: 2.5, borderRadius: 2 }}
                action={
                  isTreasurer && (
                    <Button
                      color="warning"
                      size="small"
                      variant="outlined"
                      onClick={() => handleBenefitTypeChange("suspended_50")}
                    >
                      50% රීතිය යොදන්න
                    </Button>
                  )
                }
              >
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  සාමාජිකත්වය තාවකාලිකව අත්හිටුවා ඇත
                </Typography>
                <Typography variant="caption">
                  {(detail.standing.reasons || []).map((r) => r.text).join(" | ")}
                </Typography>
              </Alert>
            )}

            {/* Tabs */}
            <Paper elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", overflow: "hidden" }}>
              <Tabs
                value={tab}
                onChange={(_, v) => setTab(v)}
                sx={{
                  bgcolor: "#f8fafc",
                  borderBottom: "1px solid #e2e8f0",
                  px: 1,
                }}
              >
                <Tab
                  icon={<FuneralIcon />}
                  iconPosition="start"
                  label="ප්‍රතිලාභ සහ අඩු කිරීම්"
                  sx={{ fontWeight: 700, textTransform: "none" }}
                />
                <Tab
                  icon={<ReceiptIcon />}
                  iconPosition="start"
                  label="බිල්පත / වවුචරය"
                  sx={{ fontWeight: 700, textTransform: "none" }}
                />
              </Tabs>

              <Box sx={{ p: { xs: 2, sm: 3 } }}>
                {tab === 0 ? (
                  <Grid2 container spacing={3}>
                    {/* LEFT COLUMN: Form Inputs */}
                    <Grid2 size={{ xs: 12, lg: 8 }}>
                      {/* 1. Benefit Details */}
                      <Card elevation={0} sx={{ mb: 2.5, borderRadius: 2, border: "1px solid #e2e8f0" }}>
                        <CardContent>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2, color: "#1e3a8a" }}>
                            1. සමිතිය විසින් ලබා දෙන ප්‍රතිලාභ
                          </Typography>
                          <Grid2 container spacing={2}>
                            <Grid2 size={{ xs: 12, sm: 5 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="date"
                                label="ගෙවීම් දිනය"
                                value={form.settledDate}
                                onChange={(e) => updateField("settledDate", e.target.value)}
                                InputLabelProps={{ shrink: true }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 7 }}>
                              <FormControl fullWidth size="small" disabled={!isTreasurer}>
                                <InputLabel>ප්‍රතිලාභ වර්ගය</InputLabel>
                                <Select
                                  value={form.benefitType}
                                  label="ප්‍රතිලාභ වර්ගය"
                                  onChange={(e) => handleBenefitTypeChange(e.target.value)}
                                >
                                  {Object.entries(BENEFIT_TYPE_LABELS).map(([k, lbl]) => (
                                    <MenuItem key={k} value={k}>
                                      {lbl}
                                    </MenuItem>
                                  ))}
                                </Select>
                              </FormControl>
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="මුදල් ප්‍රතිලාභය"
                                value={form.grossBenefitAmount}
                                onChange={(e) =>
                                  updateField("grossBenefitAmount", e.target.value)
                                }
                                InputProps={{
                                  startAdornment: (
                                    <InputAdornment position="start">රු.</InputAdornment>
                                  ),
                                }}
                                inputProps={{ min: 0 }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 6, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="හිමි පොල් ගෙඩි"
                                value={form.entitledCoconuts}
                                onChange={(e) =>
                                  updateField("entitledCoconuts", e.target.value)
                                }
                                inputProps={{ min: 0 }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 6, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="සහල් ප්‍රමාණය"
                                value={form.riceKg}
                                onChange={(e) => updateField("riceKg", e.target.value)}
                                InputProps={{
                                  endAdornment: (
                                    <InputAdornment position="end">kg</InputAdornment>
                                  ),
                                }}
                                inputProps={{ min: 0, step: "any" }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                          </Grid2>

                          {isTreasurer && (
                            <Box
                              sx={{
                                mt: 2,
                                p: 1.5,
                                borderRadius: 2,
                                bgcolor: form.isHistoricalRecord ? "#fffbeb" : "#f8fafc",
                                border: form.isHistoricalRecord
                                  ? "1px solid #fcd34d"
                                  : "1px solid #e2e8f0",
                              }}
                            >
                              <FormControlLabel
                                control={
                                  <Checkbox
                                    checked={Boolean(form.isHistoricalRecord)}
                                    onChange={(e) =>
                                      updateField("isHistoricalRecord", e.target.checked)
                                    }
                                    color="warning"
                                  />
                                }
                                label={
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: "#78350f" }}>
                                    පැරණි වාර්තාවක් (ලෙජරයට නව ලදුපත් / ආදායම් / වියදම් / ණය ගෙවීම් එකතු නොකරන්න)
                                  </Typography>
                                }
                                sx={{ m: 0 }}
                              />
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                display="block"
                                sx={{ pl: 4, mt: 0.25 }}
                              >
                                මෙම ගෙවීම් කලින් ගිණුම් වලට ඇතුළත් කර ඇත්නම් මෙය සලකුණු කරන්න. එවිට අවමංගල්‍ය ප්‍රතිලාභ වාර්තාව සහ බිල්පත පමණක් ද්විත්ව සටහන් නොමැතිව සුරැකේ.
                              </Typography>
                            </Box>
                          )}
                        </CardContent>
                      </Card>

                      {/* Extra Donation Coconuts Info Banner */}
                      <Alert
                        severity="info"
                        sx={{ mb: 2.5, borderRadius: 2 }}
                        action={
                          isTreasurer && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<AutoFixIcon />}
                              onClick={handleApplyExtraCoconutSuggestion}
                              disabled={(detail.extraDonationSummary?.recordedAreasCount || 0) === 0}
                              sx={{ whiteSpace: "nowrap" }}
                            >
                              එකතු කළ අගයන් පුරවන්න
                            </Button>
                          )
                        }
                      >
                        <Typography variant="body2">
                          <strong>ද්‍රව්‍ය ආධාර වලින් එකතු වූ පොල් ගෙඩි:</strong>{" "}
                          {detail.extraDonationSummary?.collectedCoconuts || 0} |{" "}
                          <strong>වෙළඳපොළ මිල:</strong> රු.{" "}
                          {Number(
                            detail.extraDonationSummary?.coconutPrice || 0
                          ).toLocaleString()}
                          {" "}
                          (වාර්තා කළ ප්‍රදේශ:{" "}
                          {detail.extraDonationSummary?.recordedAreasCount || 0})
                        </Typography>
                      </Alert>

                      {/* 2. Deductions */}
                      <Card elevation={0} sx={{ mb: 2.5, borderRadius: 2, border: "1px solid #e2e8f0" }}>
                        <CardContent>
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 1,
                              mb: 2,
                            }}
                          >
                            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#991b1b" }}>
                              2. අඩු කිරීම්
                            </Typography>
                            {isTreasurer && (
                              <Box sx={{ display: "flex", gap: 1 }}>
                                <Button size="small" variant="text" onClick={handleFillLiveDues}>
                                  අවමංගල්‍ය දින හිඟ පුරවන්න
                                </Button>
                                <Button
                                  size="small"
                                  variant="text"
                                  color="inherit"
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      membershipDue: "0",
                                      fineDue: "0",
                                    }))
                                  }
                                >
                                  හිඟ 0 කරන්න
                                </Button>
                              </Box>
                            )}
                          </Box>

                          {/* Membership & Fine Dues */}
                          <Grid2 container spacing={2} sx={{ mb: 2 }}>
                            <Grid2 size={{ xs: 12, sm: 6 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="මාසික සාමාජික හිඟ මුදල්"
                                value={form.membershipDue}
                                onChange={(e) =>
                                  updateField("membershipDue", e.target.value)
                                }
                                helperText={
                                  isTreasurer
                                    ? `අවමංගල්‍ය දිනට (${formatDisplayDate(
                                        detail.liveDues?.asOfDate || detail.funeral?.date
                                      )}) ගණනය කළ හිඟය: රු. ${Number(
                                        detail.liveDues?.rawMembershipDue || 0
                                      ).toLocaleString()}`
                                    : ""
                                }
                                InputProps={{
                                  startAdornment: (
                                    <InputAdornment position="start">රු.</InputAdornment>
                                  ),
                                }}
                                inputProps={{ min: 0 }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 6 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="දඩ හිඟ මුදල්"
                                value={form.fineDue}
                                onChange={(e) => updateField("fineDue", e.target.value)}
                                helperText={
                                  isTreasurer
                                    ? `අවමංගල්‍ය දිනට (${formatDisplayDate(
                                        detail.liveDues?.asOfDate || detail.funeral?.date
                                      )}) ගණනය කළ හිඟය: රු. ${Number(
                                        detail.liveDues?.rawFineDue || 0
                                      ).toLocaleString()}`
                                    : ""
                                }
                                InputProps={{
                                  startAdornment: (
                                    <InputAdornment position="start">රු.</InputAdornment>
                                  ),
                                }}
                                inputProps={{ min: 0 }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                          </Grid2>

                          <Divider sx={{ my: 2 }} />

                          {/* Loan Deduction */}
                          <Box sx={{ mb: 2 }}>
                            <FormControlLabel
                              control={
                                <Checkbox
                                  checked={form.useLoan}
                                  onChange={(e) => handleToggleLoan(e.target.checked)}
                                  disabled={
                                    !isTreasurer || (!loanOption && !form.isHistoricalRecord)
                                  }
                                />
                              }
                              label={
                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                  <LoanIcon fontSize="small" color="primary" />
                                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                    ණය හිඟ මුදල් අඩු කිරීම
                                    {loanOption
                                      ? ` (ණය අංක: ${loanOption.loanNumber} — අවමංගල්‍ය දින ශේෂය: රු. ${Number(
                                          loanOption.loanRemainingAmount || 0
                                        ).toLocaleString()})`
                                      : form.isHistoricalRecord
                                      ? " (පැරණි ණය අගයන් අතින් ඇතුළත් කළ හැක)"
                                      : " (අවමංගල්‍ය දිනට සක්‍රීය ණයක් නොමැත)"}
                                  </Typography>
                                </Box>
                              }
                            />
                            {form.useLoan && (
                              <Grid2 container spacing={2} sx={{ mt: 0.5, pl: { sm: 4 } }}>
                                {form.isHistoricalRecord && !loanOption && (
                                  <Grid2 size={{ xs: 12, sm: 12 }}>
                                    <TextField
                                      fullWidth
                                      size="small"
                                      label="ණය අංකය (විකල්ප)"
                                      value={form.loanNumber}
                                      onChange={(e) =>
                                        updateField("loanNumber", e.target.value)
                                      }
                                      disabled={!isTreasurer}
                                    />
                                  </Grid2>
                                )}
                                <Grid2 size={{ xs: 12, sm: 4 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label="ණය මූලික මුදල"
                                    value={form.loanPrinciple}
                                    onChange={(e) =>
                                      updateField("loanPrinciple", e.target.value)
                                    }
                                    InputProps={{
                                      startAdornment: (
                                        <InputAdornment position="start">රු.</InputAdornment>
                                      ),
                                    }}
                                    inputProps={{ min: 0 }}
                                    disabled={!isTreasurer}
                                  />
                                </Grid2>
                                <Grid2 size={{ xs: 12, sm: 4 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label="ණය පොලිය"
                                    value={form.loanInterest}
                                    onChange={(e) =>
                                      updateField("loanInterest", e.target.value)
                                    }
                                    InputProps={{
                                      startAdornment: (
                                        <InputAdornment position="start">රු.</InputAdornment>
                                      ),
                                    }}
                                    inputProps={{ min: 0 }}
                                    disabled={!isTreasurer}
                                  />
                                </Grid2>
                                <Grid2 size={{ xs: 12, sm: 4 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label="දඩ පොලිය"
                                    value={form.loanPenaltyInterest}
                                    onChange={(e) =>
                                      updateField("loanPenaltyInterest", e.target.value)
                                    }
                                    InputProps={{
                                      startAdornment: (
                                        <InputAdornment position="start">රු.</InputAdornment>
                                      ),
                                    }}
                                    inputProps={{ min: 0 }}
                                    disabled={!isTreasurer}
                                  />
                                </Grid2>
                              </Grid2>
                            )}
                          </Box>

                          <Divider sx={{ my: 2 }} />

                          {/* Coconut Reconciliation (Extra / Shortfall) */}
                          <Typography variant="body2" sx={{ fontWeight: 700, mb: 1.5 }}>
                            පොල් ගෙඩි ගැළපුම (අතිරේක / හිඟ)
                          </Typography>
                          <Grid2 container spacing={2} sx={{ mb: 1.5 }}>
                            <Grid2 size={{ xs: 6, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="ලබා දුන් පොල් ගෙඩි"
                                value={form.givenCoconuts}
                                onChange={(e) =>
                                  updateField("givenCoconuts", e.target.value)
                                }
                                helperText={`හිමි පොල් ගෙඩි: ${computed.entitledCoconuts}`}
                                inputProps={{ min: 0 }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 6, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="ගෙඩියක වෙළඳපොළ මිල"
                                value={form.coconutMarketPrice}
                                onChange={(e) =>
                                  updateField("coconutMarketPrice", e.target.value)
                                }
                                InputProps={{
                                  startAdornment: (
                                    <InputAdornment position="start">රු.</InputAdornment>
                                  ),
                                }}
                                inputProps={{ min: 0, step: "any" }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                label={
                                  computed.shortfallCoconutsQty > 0
                                    ? "හිඟ පොල් ගෙවීම (+)"
                                    : computed.extraCoconutsQty > 0
                                      ? "අතිරේක පොල් අඩු කිරීම (−)"
                                      : "පොල් ගැළපුම"
                                }
                                value={
                                  computed.shortfallCoconutsQty > 0
                                    ? `+ රු. ${computed.coconutShortfallAmount.toLocaleString()}`
                                    : computed.extraCoconutsQty > 0
                                      ? `- රු. ${computed.extraCoconutsAmount.toLocaleString()}`
                                      : "රු. 0"
                                }
                                InputProps={{ readOnly: true }}
                                sx={{
                                  bgcolor:
                                    computed.shortfallCoconutsQty > 0
                                      ? "#f0fdf4"
                                      : computed.extraCoconutsQty > 0
                                        ? "#fef2f2"
                                        : "#f8fafc",
                                }}
                              />
                            </Grid2>
                          </Grid2>
                          {computed.shortfallCoconutsQty > 0 && (
                            <Alert severity="success" sx={{ mb: 2, py: 0.5, borderRadius: 1.5 }}>
                              හිඟ පොල් ගෙඩි <strong>{computed.shortfallCoconutsQty}</strong> × රු.{" "}
                              {computed.coconutMarketPrice.toLocaleString()} ={" "}
                              <strong>+ රු. {computed.coconutShortfallAmount.toLocaleString()}</strong>{" "}
                              (සමිතියෙන් සාමාජිකයාට ගෙවිය යුතුයි — <em>ද්‍රව්‍ය ආධාර හිග</em> වියදම ලෙස සටහන් වේ)
                            </Alert>
                          )}
                          {computed.extraCoconutsQty > 0 && (
                            <Alert severity="warning" sx={{ mb: 2, py: 0.5, borderRadius: 1.5 }}>
                              අතිරේක පොල් ගෙඩි <strong>{computed.extraCoconutsQty}</strong> × රු.{" "}
                              {computed.coconutMarketPrice.toLocaleString()} ={" "}
                              <strong>− රු. {computed.extraCoconutsAmount.toLocaleString()}</strong>{" "}
                              (ප්‍රතිලාභ මුදලින් අඩු කෙරේ)
                            </Alert>
                          )}
                          {computed.shortfallCoconutsQty === 0 &&
                            computed.extraCoconutsQty === 0 && (
                              <Alert severity="info" sx={{ mb: 2, py: 0.5, borderRadius: 1.5 }}>
                                නියමිත පොල් ප්‍රමාණය සම්පූර්ණයි (අතිරේක/හිඟ රු. 0).
                              </Alert>
                            )}

                          <Divider sx={{ my: 2 }} />

                          {/* Store Keeper Charge */}
                          <Box sx={{ mb: 2 }}>
                            <FormControlLabel
                              control={
                                <Checkbox
                                  checked={form.useStoreKeeper}
                                  onChange={(e) =>
                                    handleToggleStoreKeeper(e.target.checked)
                                  }
                                  disabled={!isTreasurer}
                                />
                              }
                              label={
                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                  <StoreIcon fontSize="small" color="action" />
                                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                    ගබඩා භාරකරු ගාස්තුව (භාණ්ඩ නිකුත් කිරීම)
                                  </Typography>
                                </Box>
                              }
                            />
                            {form.useStoreKeeper && (
                              <Box sx={{ pl: { sm: 4 }, maxWidth: 260, mt: 0.5 }}>
                                <TextField
                                  fullWidth
                                  size="small"
                                  type="number"
                                  label="ගබඩා භාරකරු ගාස්තුව"
                                  value={form.storeKeeperCharge}
                                  onChange={(e) =>
                                    updateField("storeKeeperCharge", e.target.value)
                                  }
                                  InputProps={{
                                    startAdornment: (
                                      <InputAdornment position="start">රු.</InputAdornment>
                                    ),
                                  }}
                                  inputProps={{ min: 0 }}
                                  disabled={!isTreasurer}
                                />
                              </Box>
                            )}
                          </Box>

                          {/* Speaker Set Charges */}
                          <Box sx={{ mb: 2 }}>
                            <FormControlLabel
                              control={
                                <Checkbox
                                  checked={form.useSpeaker}
                                  onChange={(e) => handleToggleSpeaker(e.target.checked)}
                                  disabled={!isTreasurer}
                                />
                              }
                              label={
                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                  <SpeakerIcon fontSize="small" color="action" />
                                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                    ශබ්ද විකාශන යන්ත්‍ර ගාස්තු (හසුරුවීම + කුලිය)
                                  </Typography>
                                </Box>
                              }
                            />
                            {form.useSpeaker && (
                              <Grid2 container spacing={2} sx={{ mt: 0.5, pl: { sm: 4 } }}>
                                <Grid2 size={{ xs: 12, sm: 6 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label="හසුරුවීමේ ගාස්තුව (ක්‍රියාකරු)"
                                    value={form.speakerOperatorCharge}
                                    onChange={(e) =>
                                      updateField(
                                        "speakerOperatorCharge",
                                        e.target.value
                                      )
                                    }
                                    InputProps={{
                                      startAdornment: (
                                        <InputAdornment position="start">රු.</InputAdornment>
                                      ),
                                    }}
                                    inputProps={{ min: 0 }}
                                    disabled={!isTreasurer}
                                  />
                                </Grid2>
                                <Grid2 size={{ xs: 12, sm: 6 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label="ශබ්ද විකාශන කුලිය"
                                    value={form.speakerHireAmount}
                                    onChange={(e) =>
                                      updateField("speakerHireAmount", e.target.value)
                                    }
                                    InputProps={{
                                      startAdornment: (
                                        <InputAdornment position="start">රු.</InputAdornment>
                                      ),
                                    }}
                                    inputProps={{ min: 0 }}
                                    disabled={!isTreasurer}
                                  />
                                </Grid2>
                              </Grid2>
                            )}
                          </Box>

                          <Divider sx={{ my: 2 }} />

                          {/* Other Deduction */}
                          <Grid2 container spacing={2}>
                            <Grid2 size={{ xs: 12, sm: 5 }}>
                              <TextField
                                fullWidth
                                size="small"
                                type="number"
                                label="වෙනත් අඩු කිරීම් (රු.)"
                                value={form.otherDeductionAmount}
                                onChange={(e) =>
                                  updateField("otherDeductionAmount", e.target.value)
                                }
                                InputProps={{
                                  startAdornment: (
                                    <InputAdornment position="start">රු.</InputAdornment>
                                  ),
                                }}
                                inputProps={{ min: 0 }}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 7 }}>
                              <TextField
                                fullWidth
                                size="small"
                                label="වෙනත් අඩු කිරීම් විස්තරය"
                                value={form.otherDeductionNote}
                                onChange={(e) =>
                                  updateField("otherDeductionNote", e.target.value)
                                }
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                          </Grid2>
                        </CardContent>
                      </Card>

                      {/* 3. Recipient Details */}
                      <Card elevation={0} sx={{ borderRadius: 2, border: "1px solid #e2e8f0" }}>
                        <CardContent>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
                            3. මුදල් හා ද්‍රව්‍ය භාරගන්නාගේ විස්තර
                          </Typography>
                          <Grid2 container spacing={2}>
                            <Grid2 size={{ xs: 12, sm: 5 }}>
                              <TextField
                                fullWidth
                                size="small"
                                label="භාරගන්නාගේ නම"
                                value={form.paidToName}
                                onChange={(e) => updateField("paidToName", e.target.value)}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 4 }}>
                              <TextField
                                fullWidth
                                size="small"
                                label="ජා.හැ. අංකය"
                                value={form.paidToNic}
                                onChange={(e) => updateField("paidToNic", e.target.value)}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12, sm: 3 }}>
                              <TextField
                                fullWidth
                                size="small"
                                label="ඥාතීත්වය"
                                value={form.paidToRelationship}
                                onChange={(e) =>
                                  updateField("paidToRelationship", e.target.value)
                                }
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                            <Grid2 size={{ xs: 12 }}>
                              <TextField
                                fullWidth
                                size="small"
                                multiline
                                rows={2}
                                label="අතිරේක සටහන්"
                                value={form.remarks}
                                onChange={(e) => updateField("remarks", e.target.value)}
                                disabled={!isTreasurer}
                              />
                            </Grid2>
                          </Grid2>
                        </CardContent>
                      </Card>
                    </Grid2>

                    {/* RIGHT COLUMN: Live Summary */}
                    <Grid2 size={{ xs: 12, lg: 4 }}>
                      <Card
                        elevation={0}
                        sx={{
                          borderRadius: 2.5,
                          border: "2px solid #c7d2fe",
                          bgcolor: "#f8fafc",
                          position: { lg: "sticky" },
                          top: { lg: 84 },
                        }}
                      >
                        <CardContent>
                          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2, color: "#1e3a8a" }}>
                            ගෙවීම් සාරාංශය
                          </Typography>

                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                            <Typography variant="body2">මුදල් ප්‍රතිලාභය:</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                              රු. {computed.gross.toLocaleString()}
                            </Typography>
                          </Box>
                          {computed.shortfallCoconutsQty > 0 && (
                            <>
                              <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                                <Typography variant="body2" sx={{ color: "#15803d", fontWeight: 600 }}>
                                  හිඟ පොල් ගෙවීම (ගෙඩි {computed.shortfallCoconutsQty}):
                                </Typography>
                                <Typography variant="body2" sx={{ color: "#15803d", fontWeight: 700 }}>
                                  + රු. {computed.coconutShortfallAmount.toLocaleString()}
                                </Typography>
                              </Box>
                              <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                  මුළු මුදල් ප්‍රතිලාභය:
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                  රු. {computed.totalCashBenefit.toLocaleString()}
                                </Typography>
                              </Box>
                            </>
                          )}
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                            <Typography variant="body2">පොල් ගෙඩි:</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {computed.givenCoconuts}
                              {computed.shortfallCoconutsQty > 0
                                ? ` (හිඟ ${computed.shortfallCoconutsQty})`
                                : computed.extraCoconutsQty > 0
                                  ? ` (අතිරේක ${computed.extraCoconutsQty})`
                                  : ""}
                            </Typography>
                          </Box>
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1.5 }}>
                            <Typography variant="body2">සහල්:</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {form.riceKg} kg
                            </Typography>
                          </Box>

                          <Divider sx={{ my: 1.5 }} />

                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                            <Typography variant="body2" color="text.secondary">
                              සාමාජික + දඩ හිඟ:
                            </Typography>
                            <Typography variant="body2">
                              රු. {(computed.membershipDue + computed.fineDue).toLocaleString()}
                            </Typography>
                          </Box>
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                            <Typography variant="body2" color="text.secondary">
                              ණය හිඟ:
                            </Typography>
                            <Typography variant="body2">
                              රු. {computed.loanTotal.toLocaleString()}
                            </Typography>
                          </Box>
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                            <Typography variant="body2" color="text.secondary">
                              අතිරේක පොල්:
                            </Typography>
                            <Typography variant="body2">
                              රු. {computed.extraCoconutsAmount.toLocaleString()}
                            </Typography>
                          </Box>
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                            <Typography variant="body2" color="text.secondary">
                              ගබඩා භාරකරු ගාස්තුව:
                            </Typography>
                            <Typography variant="body2">
                              රු. {computed.storeKeeperCharge.toLocaleString()}
                            </Typography>
                          </Box>
                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                            <Typography variant="body2" color="text.secondary">
                              ශබ්ද විකාශන (හසුරුවීම + කුලිය):
                            </Typography>
                            <Typography variant="body2">
                              රු.{" "}
                              {(
                                computed.speakerOperatorCharge +
                                computed.speakerHireAmount
                              ).toLocaleString()}
                            </Typography>
                          </Box>
                          {computed.otherDeductionAmount > 0 && (
                            <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
                              <Typography variant="body2" color="text.secondary">
                                වෙනත් අඩු කිරීම්:
                              </Typography>
                              <Typography variant="body2">
                                රු. {computed.otherDeductionAmount.toLocaleString()}
                              </Typography>
                            </Box>
                          )}

                          <Divider sx={{ my: 1.5 }} />

                          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1.5 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#991b1b" }}>
                              මුළු අඩු කිරීම්:
                            </Typography>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#991b1b" }}>
                              රු. {computed.totalDeductions.toLocaleString()}
                            </Typography>
                          </Box>

                          <Box
                            sx={{
                              p: 1.5,
                              borderRadius: 2,
                              bgcolor:
                                computed.netPayableAmount < 0 ? "#fef2f2" : "#dcfce7",
                              border: `1px solid ${
                                computed.netPayableAmount < 0 ? "#fca5a5" : "#86efac"
                              }`,
                              mb: 2,
                            }}
                          >
                            <Typography
                              variant="caption"
                              sx={{
                                fontWeight: 700,
                                color:
                                  computed.netPayableAmount < 0 ? "#991b1b" : "#166534",
                              }}
                            >
                              {computed.netPayableAmount < 0
                                ? "සමිතියට ගෙවිය යුතු ඉතිරි මුදල"
                                : "ගෙවිය යුතු ශුද්ධ මුදල"}
                            </Typography>
                            <Typography
                              variant="h5"
                              sx={{
                                fontWeight: 800,
                                color:
                                  computed.netPayableAmount < 0 ? "#991b1b" : "#14532d",
                              }}
                            >
                              රු. {Math.abs(computed.netPayableAmount).toLocaleString()}
                            </Typography>
                          </Box>

                          <Typography
                            variant="caption"
                            color="text.secondary"
                            display="block"
                            sx={{ mb: 2, lineHeight: 1.45 }}
                          >
                            {form.isHistoricalRecord
                              ? "පැරණි වාර්තාවක් ලෙස සුරැකේ — නව ලදුපත්, ආදායම්, වියදම් හෝ ණය ගෙවීම් ලෙජරයට එකතු නොවේ."
                              : "සුරැකීමේදී මරණ ප්‍රතිලාභ වියදම, සාමාජික/දඩ රිසිට්පත්, ණය ගෙවීම්, සහ අදාළ ආදායම්/වියදම් ගිණුම් වාර්තා ස්වයංක්‍රීයව යාවත්කාලීන වේ."}
                          </Typography>

                          {isTreasurer && (
                            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.2 }}>
                              <Button
                                fullWidth
                                variant="contained"
                                size="large"
                                startIcon={
                                  saving ? (
                                    <CircularProgress size={18} color="inherit" />
                                  ) : (
                                    <SaveIcon />
                                  )
                                }
                                onClick={handleSave}
                                disabled={!canSubmit}
                                sx={{ borderRadius: 2, fontWeight: 700 }}
                              >
                                {isSaved
                                  ? "වෙනස්කම් යාවත්කාලීන කරන්න"
                                  : form.isHistoricalRecord
                                  ? "පැරණි වාර්තාවක් ලෙස සුරකින්න"
                                  : "සුරකින්න සහ ගිණුම් යාවත්කාලීන කරන්න"}
                              </Button>

                              <Button
                                fullWidth
                                variant="outlined"
                                startIcon={<PrintIcon />}
                                onClick={() => setTab(1)}
                                sx={{ borderRadius: 2, fontWeight: 600 }}
                              >
                                බිල්පත පරීක්ෂා / මුද්‍රණය
                              </Button>

                              {isSaved && (
                                <Button
                                  fullWidth
                                  variant="outlined"
                                  color="error"
                                  startIcon={<DeleteIcon />}
                                  onClick={() => setDeleteConfirmOpen(true)}
                                  disabled={deleting}
                                  sx={{ borderRadius: 2, mt: 0.5 }}
                                >
                                  ගෙවීම සහ ගිණුම් සටහන් ඉවත් කරන්න
                                </Button>
                              )}
                            </Box>
                          )}
                        </CardContent>
                      </Card>
                    </Grid2>
                  </Grid2>
                ) : (
                  <FuneralBenefitInvoice
                    funeral={detail.funeral}
                    member={detail.member}
                    voucherData={voucherData}
                    isSaved={isSaved}
                  />
                )}
              </Box>
            </Paper>
            </>
            )}
          </>
        )}

        <ConfirmDialog
          open={deleteConfirmOpen}
          title="අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම ඉවත් කරන්නද?"
          message={
            detail?.settlement?.isHistoricalRecord
              ? `බිල්පත් අංක ${detail?.settlement?.invoiceNumber || ""} යටතේ සුරකින ලද පැරණි අවමංගල්‍ය ප්‍රතිලාභ වාර්තාව ඉවත් වේ. ලෙජරයේ වෙනත් ගිණුම් සටහන් වලට බලපෑමක් සිදු නොවේ.`
              : `බිල්පත් අංක ${detail?.settlement?.invoiceNumber || ""} යටතේ සුරකින ලද අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සහ ඒ සමග ස්වයංක්‍රීයව සටහන් වූ සියලුම වියදම්, ආදායම්, සාමාජික රිසිට්පත් සහ ණය ගෙවීම් (ඉතිරි ණය ශේෂය නැවත සකස් කර) ඉවත් වේ.`
          }
          confirmLabel="ඔව්, ඉවත් කරන්න"
          cancelLabel="අවලංගු කරන්න"
          confirmColor="error"
          loading={deleting}
          onConfirm={handleDelete}
          onClose={() => setDeleteConfirmOpen(false)}
        />
      </Box>
    </Layout>
  )
}
