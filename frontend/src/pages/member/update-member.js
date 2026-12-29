import React, { useEffect, useState, useMemo } from "react"
import {
  Autocomplete,
  Box,
  Button,
  TextField,
  Typography,
  Alert,
  Snackbar,
  MenuItem,
  Grid2,
  CircularProgress,
  Paper,
  Divider,
  Chip,
  IconButton,
} from "@mui/material"
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Check as CheckIcon,
  Close as CloseIcon,
} from "@mui/icons-material"
import DependentForm from "../../components/member/DependentForm"
import PaidFreeYearsSection from "../../components/member/PaidFreeYearsSection"
import { MEMBERSHIP_EVENT_META } from "../../components/member/MemberHistorySection"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import Layout from "../../components/layout"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { DemoContainer } from "@mui/x-date-pickers/internals/demo"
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

// Safe date parsing function
const safeDateParse = (dateValue) => {
  if (!dateValue || dateValue === "" || dateValue === null || dateValue === undefined) {
    return null
  }
  
  try {
    // Handle different date formats
    let parsed
    if (typeof dateValue === 'string') {
      parsed = dayjs(dateValue)
    } else if (dayjs.isDayjs(dateValue)) {
      return dateValue
    } else {
      parsed = dayjs(dateValue)
    }
    
    // Check if the parsed date is valid
    if (parsed && typeof parsed.isValid === 'function' && parsed.isValid()) {
      return parsed
    }
    return null
  } catch (error) {
    console.warn("Date parsing error:", error, "for value:", dateValue)
    return null
  }
}

// Safe date formatting for change-detection snapshots
const formatSnapshotDate = (dateValue) => {
  const parsed = safeDateParse(dateValue)
  return parsed && parsed.isValid() ? parsed.format("YYYY-MM-DD") : ""
}

const normalizeDependentsRepresentative = (depList = []) => {
  const list = Array.isArray(depList) ? depList : []
  const eligibility = getRepresentativeEligibility(list)
  const selectedIdx = list.findIndex((d) => Boolean(d.isRepresentative))

  if (eligibility.mode === "spouse") {
    const targetIdx = eligibility.eligibleIndices[0]
    const currentIsValidSpouse =
      selectedIdx !== -1 && eligibility.eligibleIndices.includes(selectedIdx)
    if (!currentIsValidSpouse) {
      return list.map((d, i) => ({ ...d, isRepresentative: i === targetIdx }))
    }
  } else if (
    selectedIdx !== -1 &&
    !eligibility.eligibleIndices.includes(selectedIdx)
  ) {
    return list.map((d) =>
      d.isRepresentative ? { ...d, isRepresentative: false } : d
    )
  }
  return list
}

const getLivingSiblingsCountFromList = (depList = []) =>
  (depList || []).filter(
    (dep) =>
      (dep.relationship === "සහෝදරයා" || dep.relationship === "සහෝදරිය") &&
      !dep.dateOfDeath
  ).length

const serializeUpdateMemberSnapshot = ({
  memberData,
  dependents,
  statusHistory,
  dependentHistory,
  membershipHistory,
  statusEffectiveMonth,
  originalStatus,
  siblingsEffectiveMonth,
  originalSiblingsCount,
}) => {
  const normalizedPaidFreeYears = (
    Array.isArray(memberData.paidFreeYears) ? memberData.paidFreeYears : []
  )
    .map((e) => ({
      year: Number(e.year),
      amount: Number(e.amount || 0),
    }))
    .sort((a, b) => a.year - b.year)

  const livingSiblingsCount = getLivingSiblingsCountFromList(dependents)

  return JSON.stringify({
    name: memberData.name || "",
    area: memberData.area || "",
    phone: memberData.phone || "",
    mobile: memberData.mobile || "",
    whatsApp: memberData.whatsApp || "",
    address: memberData.address || "",
    email: memberData.email || "",
    nic: memberData.nic || "",
    birthday: formatSnapshotDate(memberData.birthday),
    gender: memberData.gender || "",
    status: memberData.status || "regular",
    paidFreeYears: normalizedPaidFreeYears,
    membershipCategory: memberData.membershipCategory || "",
    joiningReferenceDate: formatSnapshotDate(memberData.joiningReferenceDate),
    joiningExtraMonths: String(memberData.joiningExtraMonths ?? "0"),
    due2023: Number(memberData.due2023 || 0),
    dependents: (dependents || []).map((d) => ({
      _id: d._id ? String(d._id) : "",
      name: d.name || "",
      relationship: d.relationship || "",
      birthday: formatSnapshotDate(d.birthday),
      nic: d.nic || "",
      dateOfDeath: formatSnapshotDate(d.dateOfDeath),
      isRepresentative: Boolean(d.isRepresentative),
    })),
    statusHistory: statusHistory || [],
    dependentHistory: dependentHistory || [],
    membershipHistory: membershipHistory || [],
    statusEffectiveMonth:
      memberData.status !== originalStatus && memberData.status !== "paid-free"
        ? statusEffectiveMonth || ""
        : "",
    siblingsEffectiveMonth:
      livingSiblingsCount !== originalSiblingsCount
        ? siblingsEffectiveMonth || ""
        : "",
  })
}

export default function UpdateMember() {
  //un authorized access preventing
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })
  const [loading, setLoading] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const [memberFound, setMemberFound] = useState(false)
  const [initialSnapshot, setInitialSnapshot] = useState("")
  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    title: "",
    message: "",
    onConfirm: null,
  })

  // Search state
  const [searchMemberId, setSearchMemberId] = useState("")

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
    gender: "",
    siblingsCount: 0,
    status: "regular",
    paidFreeYears: [],
    membershipCategory: "",
    joiningReferenceDate: null,
    joiningExtraMonths: "0",
    savedJoiningFee: 0,
    due2023: 0,
    joined_date: null,
    dateOfDeath: null,
    deactivated_at: null,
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
  const [originalSiblingsCount, setOriginalSiblingsCount] = useState(0)
  const [siblingsHistory, setSiblingsHistory] = useState([])
  const [dependentHistory, setDependentHistory] = useState([])
  const [dependentHistoryModified, setDependentHistoryModified] = useState(false)
  const [showAddDepHistForm, setShowAddDepHistForm] = useState(false)
  const [editingDepHistIdx, setEditingDepHistIdx] = useState(null)
  const [depHistForm, setDepHistForm] = useState({
    action: "removed",
    dependentName: "",
    relationship: "",
    changedAt: dayjs().format("YYYY-MM-DD"),
    effectiveMonth: "",
    details: "",
  })

  const depActionOptions = [
    { value: "removed", label: "ඉවත් කළා", color: "error" },
    { value: "added", label: "එක් කළා", color: "success" },
    { value: "updated", label: "යාවත්කාලීන කළා", color: "info" },
    { value: "deceased", label: "මියගොස් ඇත", color: "error" },
    { value: "transferred", label: "සාමාජිකත්වය මාරු කළා", color: "secondary" },
  ]
  const depRelationshipOptions = [
    "පියා", "මව", "බිරිඳ", "සැමියා", "දුව", "පුතා",
    "සහෝදරයා", "සහෝදරිය", "කලත්‍රයාගේ පියා", "කලත්‍රයාගේ මව", "වෙනත්",
  ]
  const openEmptyDepHistForm = () => {
    setDepHistForm({
      action: "removed",
      dependentName: "",
      relationship: "",
      changedAt: dayjs().format("YYYY-MM-DD"),
      effectiveMonth: "",
      details: "",
    })
    setEditingDepHistIdx(null)
    setShowAddDepHistForm(true)
  }
  const handleSaveDepHistForm = () => {
    const trimmedName = String(depHistForm.dependentName || "").trim()
    if (!trimmedName) {
      showAlert("කරුණාකර යැපෙන්නාගේ නම ඇතුළත් කරන්න", "error")
      return
    }
    const nextEntry = {
      action: depHistForm.action || "removed",
      dependentName: trimmedName,
      changedAt: depHistForm.changedAt
        ? new Date(depHistForm.changedAt).toISOString()
        : new Date().toISOString(),
      ...(depHistForm.relationship ? { relationship: depHistForm.relationship } : {}),
      ...(depHistForm.details && String(depHistForm.details).trim()
        ? { details: String(depHistForm.details).trim() }
        : {}),
    }
    const ymMatch = String(depHistForm.effectiveMonth || "").match(/^(\d{4})-(\d{2})$/)
    if (ymMatch) {
      nextEntry.effectiveYear = parseInt(ymMatch[1], 10)
      nextEntry.effectiveMonth = parseInt(ymMatch[2], 10)
    }

    if (editingDepHistIdx !== null) {
      setDependentHistory((prev) =>
        prev.map((item, idx) => (idx === editingDepHistIdx ? nextEntry : item))
      )
    } else {
      setDependentHistory((prev) => [...prev, nextEntry])
    }
    setDependentHistoryModified(true)
    setShowAddDepHistForm(false)
    setEditingDepHistIdx(null)
  }
  const [siblingsEffectiveMonth, setSiblingsEffectiveMonth] = useState(() =>
    dayjs().add(1, "month").format("YYYY-MM")
  )

  // Monthly effective status history state
  const [originalStatus, setOriginalStatus] = useState("regular")
  const [statusHistory, setStatusHistory] = useState([])
  const [statusEffectiveMonth, setStatusEffectiveMonth] = useState("")
  const [statusHistoryModified, setStatusHistoryModified] = useState(false)
  const [editingStatusIdx, setEditingStatusIdx] = useState(null)
  const [editStatusMonth, setEditStatusMonth] = useState("")
  const [editStatusValue, setEditStatusValue] = useState("regular")

  // Membership changes history state (deaths, transfers, deactivations)
  const [membershipHistory, setMembershipHistory] = useState([])
  const [transferHistory, setTransferHistory] = useState([])
  const [membershipHistoryModified, setMembershipHistoryModified] = useState(false)
  const [showAddMemHistForm, setShowAddMemHistForm] = useState(false)
  const [editingMemHistIdx, setEditingMemHistIdx] = useState(null)
  const [memHistForm, setMemHistForm] = useState({
    eventType: "transfer-living",
    date: dayjs().format("YYYY-MM-DD"),
    memberName: "",
    toName: "",
    toRelationship: "",
    details: "",
  })

  const memEventOptions = [
    { value: "member-deceased", label: "සාමාජිකයා මියගොස් ඇත" },
    { value: "transfer-after-death", label: "මරණයෙන් පසු මාරු කළා" },
    { value: "transfer-living", label: "යැපෙන්නෙකුට මාරු කළා" },
    { value: "deactivated", label: "සාමාජිකත්වය අක්‍රීය කළා" },
    { value: "reactivated", label: "යළි සක්‍රීය කළා" },
    { value: "other", label: "වෙනත් වෙනස් කිරීම" },
  ]
  const existingPersonOptions = useMemo(() => {
    const byName = new Map()
    const upsertOption = (rawName, roleLabel = "", relationship = "") => {
      const cleanName = String(rawName || "").trim()
      if (!cleanName) return
      const displayLabel = roleLabel ? `${cleanName} (${roleLabel})` : cleanName
      if (!byName.has(cleanName)) {
        byName.set(cleanName, { name: cleanName, label: displayLabel, relationship })
      } else {
        const existing = byName.get(cleanName)
        if (!existing.relationship && relationship) {
          byName.set(cleanName, {
            name: cleanName,
            label: existing.label === cleanName ? displayLabel : existing.label,
            relationship,
          })
        }
      }
    }

    if (memberData.name) {
      upsertOption(memberData.name, "වත්මන් සාමාජික", "")
    }
    (dependents || []).forEach((dep) => {
      if (dep && dep.name) {
        upsertOption(dep.name, dep.relationship || "යැපෙන්නා", dep.relationship || "")
      }
    })
    ;(transferHistory || []).forEach((tr) => {
      if (tr?.fromName) upsertOption(tr.fromName, "හිටපු සාමාජික", "")
      if (tr?.toName) upsertOption(tr.toName, tr.toRelationship || "", tr.toRelationship || "")
    })
    ;(membershipHistory || []).forEach((evt) => {
      if (evt?.memberName) upsertOption(evt.memberName)
      if (evt?.toName) upsertOption(evt.toName, evt.toRelationship || "", evt.toRelationship || "")
    })
    return Array.from(byName.values())
  }, [memberData.name, dependents, transferHistory, membershipHistory])

  const openEmptyMemHistForm = () => {
    const defaultEvent = memberData.dateOfDeath ? "member-deceased" : "transfer-living"
    const defaultDate =
      defaultEvent === "member-deceased" && memberData.dateOfDeath
        ? dayjs(memberData.dateOfDeath).format("YYYY-MM-DD")
        : dayjs().format("YYYY-MM-DD")
    setMemHistForm({
      eventType: defaultEvent,
      date: defaultDate,
      memberName: memberData.name || "",
      toName: "",
      toRelationship: "",
      details: "",
    })
    setEditingMemHistIdx(null)
    setShowAddMemHistForm(true)
  }
  const handleSaveMemHistForm = () => {
    const nextEntry = {
      eventType: memHistForm.eventType || "other",
      date: memHistForm.date ? new Date(memHistForm.date).toISOString() : new Date().toISOString(),
      ...(memHistForm.memberName && String(memHistForm.memberName).trim()
        ? { memberName: String(memHistForm.memberName).trim() }
        : {}),
      ...(memHistForm.toName && String(memHistForm.toName).trim()
        ? { toName: String(memHistForm.toName).trim() }
        : {}),
      ...(memHistForm.toRelationship ? { toRelationship: memHistForm.toRelationship } : {}),
      ...(memHistForm.details && String(memHistForm.details).trim()
        ? { details: String(memHistForm.details).trim() }
        : {}),
    }
    if (editingMemHistIdx !== null) {
      setMembershipHistory((prev) =>
        prev.map((item, idx) => (idx === editingMemHistIdx ? nextEntry : item))
      )
    } else {
      setMembershipHistory((prev) => [...prev, nextEntry])
    }
    setMembershipHistoryModified(true)
    setShowAddMemHistForm(false)
    setEditingMemHistIdx(null)
  }

  const getDefaultStatusEffectiveMonth = (nextStatus) => {
    if (nextStatus === "suspended" || nextStatus === "canceled") {
      return dayjs().format("YYYY-MM")
    }
    return dayjs().add(1, "month").format("YYYY-MM")
  }

  const sortAndDedupeStatusHistory = (entries = []) => {
    const byKey = new Map()
    entries.forEach((entry) => {
      if (!entry) return
      const yr = Number(entry.effectiveYear)
      const mo = Number(entry.effectiveMonth)
      const st = String(entry.status || "").trim()
      if (!Number.isInteger(yr) || !Number.isInteger(mo) || mo < 1 || mo > 12 || !st) return
      byKey.set(yr * 100 + mo, {
        ...entry,
        effectiveYear: yr,
        effectiveMonth: mo,
        status: st,
      })
    })
    return Array.from(byKey.values()).sort(
      (a, b) => a.effectiveYear * 100 + a.effectiveMonth - (b.effectiveYear * 100 + b.effectiveMonth)
    )
  }

  // Calculate living siblings count from dependents (exclude deceased siblings)
  const getSiblingsCount = () => {
    return dependents.filter(dep =>
      (dep.relationship === "සහෝදරයා" || dep.relationship === "සහෝදරිය") && !dep.dateOfDeath
    ).length
  }

  const populateMemberState = (member) => {
    const nextMemberData = {
      member_id: member.member_id,
      name: member.name || "",
      area: member.area || "",
      phone: member.phone || "",
      mobile: member.mobile || "",
      whatsApp: member.whatsApp || "",
      address: member.address || "",
      email: member.email || "",
      nic: member.nic || "",
      birthday: safeDateParse(member.birthday),
      gender: member.gender || "",
      siblingsCount: member.siblingsCount || 0,
      status: member.status || "regular",
      paidFreeYears: Array.isArray(member.paidFreeYears)
        ? member.paidFreeYears.map((e) => ({
            year: Number(e.year),
            amount: Number(e.amount || 0),
            recordedDate: e.recordedDate,
          }))
        : [],
      membershipCategory: member.membershipCategory || "",
      joiningReferenceDate: safeDateParse(member.joiningReferenceDate),
      joiningExtraMonths:
        member.joiningExtraMonths !== undefined && member.joiningExtraMonths !== null
          ? String(member.joiningExtraMonths)
          : "0",
      savedJoiningFee: Number(member.joiningFee || 0),
      due2023: Number(member.due2023 || 0),
      joined_date: member.joined_date || null,
      dateOfDeath: safeDateParse(member.dateOfDeath),
      deactivated_at: safeDateParse(member.deactivated_at),
    }
    const nextOriginalSiblingsCount = member.siblingsCount || 0
    const nextSiblingsEffectiveMonth = dayjs().add(1, "month").format("YYYY-MM")
    const nextDependentHistory = Array.isArray(member.dependentHistory) ? member.dependentHistory : []
    const nextStatusHistory = Array.isArray(member.statusHistory) ? member.statusHistory : []
    const nextMembershipHistory = Array.isArray(member.membershipHistory) ? member.membershipHistory : []
    const nextDependents =
      member.dependents && member.dependents.length > 0
        ? normalizeDependentsRepresentative(
            member.dependents.map(dep => ({
              _id: dep._id,
              name: dep.name || "",
              relationship: dep.relationship || "",
              birthday: safeDateParse(dep.birthday),
              nic: dep.nic || "",
              dateOfDeath: safeDateParse(dep.dateOfDeath),
              isRepresentative: Boolean(dep.isRepresentative),
            }))
          )
        : [{ name: "", relationship: "", birthday: null, nic: "", dateOfDeath: null, isRepresentative: false }]

    setMemberData(nextMemberData)
    setOriginalSiblingsCount(nextOriginalSiblingsCount)
    setSiblingsHistory(Array.isArray(member.siblingsHistory) ? member.siblingsHistory : [])
    setDependentHistory(nextDependentHistory)
    setDependentHistoryModified(false)
    setShowAddDepHistForm(false)
    setEditingDepHistIdx(null)
    setSiblingsEffectiveMonth(nextSiblingsEffectiveMonth)
    setOriginalStatus(nextMemberData.status)
    setStatusHistory(nextStatusHistory)
    setStatusEffectiveMonth("")
    setStatusHistoryModified(false)
    setEditingStatusIdx(null)
    setMembershipHistory(nextMembershipHistory)
    setTransferHistory(Array.isArray(member.transferHistory) ? member.transferHistory : [])
    setMembershipHistoryModified(false)
    setShowAddMemHistForm(false)
    setEditingMemHistIdx(null)
    setDependents(nextDependents)
    setInitialSnapshot(
      serializeUpdateMemberSnapshot({
        memberData: nextMemberData,
        dependents: nextDependents,
        statusHistory: nextStatusHistory,
        dependentHistory: nextDependentHistory,
        membershipHistory: nextMembershipHistory,
        statusEffectiveMonth: "",
        originalStatus: nextMemberData.status,
        siblingsEffectiveMonth: nextSiblingsEffectiveMonth,
        originalSiblingsCount: nextOriginalSiblingsCount,
      })
    )
  }

  // Handle URL parameters for direct member loading
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search)
      const memberId = urlParams.get('id')
      if (memberId) {
        setSearchMemberId(memberId)
        // Auto-load member data if ID is provided in URL
        loadMemberData(memberId)
      }
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated && roles.includes("vice-secretary")) {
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

  const loadMemberData = async (memberId) => {
    if (!memberId) return
    
    setSearchLoading(true)
    try {
      const response = await api.get(`${baseUrl}/member/get/${memberId}`)
      
      if (response.data.success && response.data.member) {
        populateMemberState(response.data.member)
        setMemberFound(true)
        showAlert("සාමාජික විස්තර සාර්ථකව ලබා ගන්නා ලදී", "success")
      } else {
        showAlert("සාමාජිකයා සොයා ගත නොහැක", "error")
      }
    } catch (error) {
      console.error("Error loading member:", error)
      showAlert("සාමාජික විස්තර ලබා ගැනීමේදී දෝෂයක් සිදුවිය", "error")
    } finally {
      setSearchLoading(false)
    }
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

  const feeAsOfDate = memberData.joined_date ? new Date(memberData.joined_date) : new Date()
  const feeCalc = memberData.membershipCategory
    ? calculateJoiningFee({
        category: memberData.membershipCategory,
        referenceDate: memberData.joiningReferenceDate,
        extraMonthsOverride: memberData.joiningExtraMonths,
        joiningFeeSettings,
        asOfDate: feeAsOfDate,
      })
    : null

  const handleInputChange = (e) => {
    const { name, value } = e.target
    if (name === "membershipCategory") {
      if (!value) {
        setMemberData(prev => ({
          ...prev,
          membershipCategory: "",
          joiningReferenceDate: null,
          joiningExtraMonths: "0",
        }))
        return
      }
      const cfg = joiningFeeSettings.categories?.[value] || {}
      const grace = Number(cfg.gracePeriodMonths || 0)
      const elapsed = computeElapsedMonths(memberData.joiningReferenceDate, feeAsOfDate)
      setMemberData(prev => ({
        ...prev,
        membershipCategory: value,
        joiningExtraMonths: value === "category-1" ? "0" : String(Math.max(0, elapsed - grace)),
      }))
      return
    }
    if (name === "status") {
      if (value !== originalStatus && value !== "paid-free") {
        setStatusEffectiveMonth(getDefaultStatusEffectiveMonth(value))
      } else {
        setStatusEffectiveMonth("")
      }
      if (value === "paid-free") {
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
    }
    setMemberData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleJoiningRefDateChange = (date) => {
    const cfg = joiningFeeSettings.categories?.[memberData.membershipCategory] || {}
    const grace = Number(cfg.gracePeriodMonths || 0)
    const elapsed = computeElapsedMonths(date, feeAsOfDate)
    setMemberData(prev => ({
      ...prev,
      joiningReferenceDate: date,
      joiningExtraMonths: String(Math.max(0, elapsed - grace)),
    }))
  }

  const handleDateChange = (date) => {
    setMemberData(prev => ({
      ...prev,
      birthday: date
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
      membershipCategory: "",
      joiningReferenceDate: null,
      joiningExtraMonths: "0",
      savedJoiningFee: 0,
      due2023: 0,
      joined_date: null,
      dateOfDeath: null,
      deactivated_at: null,
    })
    setDependents([{ name: "", relationship: "", birthday: null, nic: "", dateOfDeath: null, isRepresentative: false }])
    setOriginalSiblingsCount(0)
    setSiblingsHistory([])
    setDependentHistory([])
    setDependentHistoryModified(false)
    setShowAddDepHistForm(false)
    setEditingDepHistIdx(null)
    setSiblingsEffectiveMonth(dayjs().add(1, "month").format("YYYY-MM"))
    setOriginalStatus("regular")
    setStatusHistory([])
    setStatusEffectiveMonth("")
    setStatusHistoryModified(false)
    setEditingStatusIdx(null)
    setMembershipHistory([])
    setTransferHistory([])
    setMembershipHistoryModified(false)
    setShowAddMemHistForm(false)
    setEditingMemHistIdx(null)
    setMemberFound(false)
    setSearchMemberId("")
    setInitialSnapshot("")
  }

  // Search for member
  const handleSearchMember = async () => {
    if (!searchMemberId) {
      showAlert("සාමාජික අංකය ඇතුලත් කරන්න", "error")
      return
    }

    setSearchLoading(true)
    try {
      const response = await api.get(`${baseUrl}/member/get/${searchMemberId}`)
      
      if (response.data.success && response.data.member) {
        populateMemberState(response.data.member)
        setMemberFound(true)
        showAlert("සාමාජිකයා සාර්ථකව සොයා ගන්නා ලදී", "success")
      } else {
        showAlert("එම අංකයේ සාමාජිකයෙකු සොයා ගත නොහැකිය", "error")
        setMemberFound(false)
      }
    } catch (error) {
      console.error("Error searching member:", error)
      showAlert("සාමාජිකයා සෙවීමේදී දෝෂයක් සිදුවිය", "error")
      setMemberFound(false)
    } finally {
      setSearchLoading(false)
    }
  }

  const validateForm = () => {
    if (!memberData.member_id || !memberData.name) {
      showAlert("සාමාජික අංකය සහ නම අවශ්‍යයි", "error")
      return false
    }
    if (memberData.membershipCategory) {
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
      if (feeCalc && !feeCalc.eligible) {
        showAlert(feeCalc.ineligibleReason || "තෝරාගත් කාණ්ඩය යටතේ අයදුම් කළ නොහැක", "error")
        return false
      }
    }
    if (memberData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberData.email)) {
      showAlert("වලංගු Email ලිපිනයක් ඇතුලත් කරන්න", "error")
      return false
    }
    if (memberData.mobile && !/^[0-9]{10}$/.test(memberData.mobile)) {
      showAlert("වලංගු ජංගම දුරකථන අංකයක් ඇතුලත් කරන්න (10 digits)", "error")
      return false
    }
    if (memberData.nic && !/^([0-9]{9}[vVxX]|[0-9]{12})$/.test(memberData.nic)) {
      showAlert("වලංගු ජාතික හැඳුනුම්පත් අංකයක් ඇතුලත් කරන්න", "error")
      return false
    }
    // Validate dependents - only if they have data
    for (let i = 0; i < dependents.length; i++) {
      const d = dependents[i]
      if ((d.name || d.relationship || d.birthday) && (!d.name || !d.relationship || !d.birthday)) {
        showAlert(`යැපෙන්නා ${i + 1} සඳහා නම, සබඳතාවය සහ උපන් දිනය අවශ්‍යයි`, "error")
        return false
      }
    }
    return true
  }

  const handleSubmit = async () => {
    if (!validateForm()) return

    setLoading(true)

    try {
      // Filter out empty dependents
      const validDependents = dependents.filter(d => d.name && d.relationship && d.birthday)
      const { dateOfDeath, deactivated_at, ...editableMemberData } = memberData

      const submitData = {
        ...editableMemberData,
        birthday: editableMemberData.birthday ? editableMemberData.birthday.format("YYYY-MM-DD") : null,
        joiningReferenceDate: editableMemberData.joiningReferenceDate
          ? editableMemberData.joiningReferenceDate.format("YYYY-MM-DD")
          : null,
        joiningExtraMonths: Number(editableMemberData.joiningExtraMonths) || 0,
        siblingsCount: getSiblingsCount(), // Auto-calculated from living siblings
        ...(getSiblingsCount() !== originalSiblingsCount ? { siblingsEffectiveMonth } : {}),
        ...(memberData.status !== "paid-free" && statusEffectiveMonth ? { statusEffectiveMonth } : {}),
        ...(statusHistoryModified ? { statusHistory } : {}),
        ...(dependentHistoryModified ? { dependentHistory } : {}),
        ...(membershipHistoryModified ? { membershipHistory } : {}),
        dependents: validDependents.map(d => ({
          ...d,
          birthday: d.birthday ? d.birthday.format("YYYY-MM-DD") : null,
          dateOfDeath: d.dateOfDeath ? d.dateOfDeath.format("YYYY-MM-DD") : null,
          isRepresentative: Boolean(d.isRepresentative),
        }))
      }

      const response = await api.put(`${baseUrl}/member/update/${memberData.member_id}`, submitData)
      
      if (response.data.success) {
        const updatedFee = response.data.member?.joiningFee ?? (feeCalc ? feeCalc.totalFee : 0)
        const updatedSibCount = response.data.member?.siblingsCount ?? getSiblingsCount()
        const savedStatus = response.data.member?.status || memberData.status
        const nextStatusHistory = Array.isArray(response.data.member?.statusHistory)
          ? response.data.member.statusHistory
          : statusHistory
        const nextDependentHistory = Array.isArray(response.data.member?.dependentHistory)
          ? response.data.member.dependentHistory
          : dependentHistory
        const nextMembershipHistory = Array.isArray(response.data.member?.membershipHistory)
          ? response.data.member.membershipHistory
          : membershipHistory
        const nextPaidFreeYears = Array.isArray(response.data.member?.paidFreeYears)
          ? response.data.member.paidFreeYears.map((e) => ({
              year: Number(e.year),
              amount: Number(e.amount || 0),
              recordedDate: e.recordedDate,
            }))
          : memberData.paidFreeYears
        const nextDependents = Array.isArray(response.data.member?.dependents)
          ? response.data.member.dependents.length > 0
            ? normalizeDependentsRepresentative(
                response.data.member.dependents.map((dep) => ({
                  _id: dep._id,
                  name: dep.name || "",
                  relationship: dep.relationship || "",
                  birthday: safeDateParse(dep.birthday),
                  nic: dep.nic || "",
                  dateOfDeath: safeDateParse(dep.dateOfDeath),
                  isRepresentative: Boolean(dep.isRepresentative),
                }))
              )
            : [{ name: "", relationship: "", birthday: null, nic: "", dateOfDeath: null, isRepresentative: false }]
          : dependents
        const nextMemberData = {
          ...memberData,
          status: savedStatus,
          siblingsCount: updatedSibCount,
          savedJoiningFee: Number(updatedFee || 0),
          paidFreeYears: nextPaidFreeYears,
        }

        setOriginalSiblingsCount(updatedSibCount)
        if (Array.isArray(response.data.member?.siblingsHistory)) {
          setSiblingsHistory(response.data.member.siblingsHistory)
        }
        setDependentHistory(nextDependentHistory)
        setOriginalStatus(savedStatus)
        setStatusHistory(nextStatusHistory)
        setMembershipHistory(nextMembershipHistory)
        setDependents(nextDependents)
        setStatusEffectiveMonth("")
        setStatusHistoryModified(false)
        setEditingStatusIdx(null)
        setDependentHistoryModified(false)
        setShowAddDepHistForm(false)
        setEditingDepHistIdx(null)
        setMembershipHistoryModified(false)
        setShowAddMemHistForm(false)
        setEditingMemHistIdx(null)
        setMemberData(nextMemberData)
        setInitialSnapshot(
          serializeUpdateMemberSnapshot({
            memberData: nextMemberData,
            dependents: nextDependents,
            statusHistory: nextStatusHistory,
            dependentHistory: nextDependentHistory,
            membershipHistory: nextMembershipHistory,
            statusEffectiveMonth: "",
            originalStatus: savedStatus,
            siblingsEffectiveMonth,
            originalSiblingsCount: updatedSibCount,
          })
        )
        showAlert(
          memberData.membershipCategory
            ? `සාමාජික ${memberData.name} සාර්ථකව යාවත්කාලීන කරන ලදී! (ඇතුලත් වීමේ ගාස්තුව: රු. ${Number(updatedFee || 0).toLocaleString()})`
            : `සාමාජික ${memberData.name} සාර්ථකව යාවත්කාලීන කරන ලදී!`,
          "success"
        )
      }
    } catch (error) {
      console.error("Error updating member:", error)
      const errorMessage = error.response?.data?.error || "සාමාජික යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය"
      showAlert(errorMessage, "error")
    } finally {
      setLoading(false)
    }
  }

  const currentSnapshot = useMemo(
    () =>
      serializeUpdateMemberSnapshot({
        memberData,
        dependents,
        statusHistory,
        dependentHistory,
        membershipHistory,
        statusEffectiveMonth,
        originalStatus,
        siblingsEffectiveMonth,
        originalSiblingsCount,
      }),
    [
      memberData,
      dependents,
      statusHistory,
      dependentHistory,
      membershipHistory,
      statusEffectiveMonth,
      originalStatus,
      siblingsEffectiveMonth,
      originalSiblingsCount,
    ]
  )
  const hasChanges = Boolean(initialSnapshot) && currentSnapshot !== initialSnapshot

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
    { value: "suspended", label: "තාවකාලිකව අත්හිටුවන ලද" },
    { value: "canceled", label: "අවලංගු කරන ලද" },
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
            padding: "20px",
            border: "1px solid #ddd",
            borderRadius: "8px",
            background: "#fff",
          }}
        >
          <Typography
            variant="h5"
            sx={{ marginBottom: "20px", textAlign: "center" }}
          >
            සාමාජික තොරතුරු යාවත්කාලීන කිරීම
          </Typography>

          {/* Search Section */}
          <Box sx={{ mb: 3, p: 2, border: "1px solid #eee", borderRadius: 2, background: "#f9f9f9" }}>
            <Typography variant="h6" sx={{ mb: 2 }}>
              සාමාජිකයා සොයන්න
            </Typography>
            <Grid2 container spacing={2} alignItems="center">
              <Grid2 size={{ xs: 12, sm: 8 }}>
                <TextField
                  fullWidth
                  label="සාමාජික අංකය"
                  type="number"
                  value={searchMemberId}
                  onChange={(e) => setSearchMemberId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && searchMemberId && !searchLoading) {
                      e.preventDefault()
                      e.target.blur()
                      handleSearchMember()
                    }
                  }}
                  onWheel={(e) => e.target.blur()}
                  placeholder="සාමාජික අංකය ඇතුලත් කරන්න"
                />
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 4 }}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={handleSearchMember}
                  disabled={searchLoading}
                  sx={{ textTransform: "none", height: "56px" }}
                >
                  {searchLoading ? <CircularProgress size={24} color="inherit" /> : "සොයන්න"}
                </Button>
              </Grid2>
            </Grid2>
          </Box>

          {memberFound && (
            <Grid2 container spacing={3}>
              {memberData.dateOfDeath ? (
                <Grid2 size={12}>
                  <Alert severity="error">
                    මෙම සාමාජිකයා මියගොස් ඇත — මරණ දිනය: {memberData.dateOfDeath.format("YYYY-MM-DD")}
                  </Alert>
                </Grid2>
              ) : memberData.deactivated_at ? (
                <Grid2 size={12}>
                  <Alert severity="warning">
                    මෙම සාමාජිකත්වය අක්‍රීය කර ඇත — දිනය: {memberData.deactivated_at.format("YYYY-MM-DD")}
                  </Alert>
                </Grid2>
              ) : null}
              {/* Member fields */}
              <Grid2 size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  label="සාමාජික අංකය"
                  name="member_id"
                  type="number"
                  value={memberData.member_id}
                  onChange={handleInputChange}
                  required
                  disabled // Cannot update member ID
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
              {memberData.status !== originalStatus &&
                memberData.status !== "paid-free" &&
                Boolean(statusEffectiveMonth) && (
                  <Grid2 size={12}>
                    <Alert severity="info">
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: { xs: "column", sm: "row" },
                          gap: 2,
                          alignItems: { sm: "center" },
                        }}
                      >
                        <Typography variant="body2" sx={{ flex: 1 }}>
                          සාමාජික තත්වය{" "}
                          <strong>
                            {statusOptions.find((o) => o.value === originalStatus)?.label || originalStatus}
                          </strong>{" "}
                          සිට{" "}
                          <strong>
                            {statusOptions.find((o) => o.value === memberData.status)?.label || memberData.status}
                          </strong>{" "}
                          දක්වා වෙනස් වී ඇත.
                          {memberData.status === "suspended" || memberData.status === "canceled"
                            ? " මෙය වහාම (මෙම මාසයේ සිට) බලපැවැත්වේ. අවශ්‍ය නම් මාසය වෙනස් කළ හැක."
                            : " නව තත්වය පහත මාසයේ සිට බලපැවැත්වේ (පෙර මාසවල ගාස්තු සහ නිදහස් කිරීම් වෙනස් නොවේ)."}
                        </Typography>
                        <TextField
                          type="month"
                          size="small"
                          label="බලපැවැත්වෙන මාසය"
                          value={statusEffectiveMonth}
                          onChange={(e) => setStatusEffectiveMonth(e.target.value)}
                          slotProps={{ inputLabel: { shrink: true } }}
                          sx={{ minWidth: 190, bgcolor: "#fff" }}
                        />
                      </Box>
                    </Alert>
                  </Grid2>
                )}
              {statusHistory.length > 0 && (
                <Grid2 size={12}>
                  <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: "#f8fafc", border: "1px solid #e0e0e0" }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" sx={{ mb: 1 }}>
                      සාමාජික තත්ව ඉතිහාසය:
                    </Typography>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                      {statusHistory.map((h, idx) => {
                        const ymStr = `${h.effectiveYear}-${String(h.effectiveMonth).padStart(2, "0")}`
                        const labelText = statusOptions.find((o) => o.value === h.status)?.label || h.status
                        const isEditingRow = editingStatusIdx === idx
                        return isEditingRow ? (
                          <Box
                            key={`${ymStr}-${idx}`}
                            sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, bgcolor: "#fff", p: 1, borderRadius: 1, border: "1px solid #bbdefb" }}
                          >
                            <TextField
                              type="month"
                              size="small"
                              label="මාසය"
                              value={editStatusMonth}
                              onChange={(e) => setEditStatusMonth(e.target.value)}
                              slotProps={{ inputLabel: { shrink: true } }}
                              sx={{ minWidth: 155 }}
                            />
                            <TextField
                              select
                              size="small"
                              label="තත්වය"
                              value={editStatusValue}
                              onChange={(e) => setEditStatusValue(e.target.value)}
                              sx={{ minWidth: 200 }}
                            >
                              {statusOptions
                                .filter((o) => o.value !== "paid-free")
                                .map((o) => (
                                  <MenuItem key={o.value} value={o.value}>
                                    {o.label}
                                  </MenuItem>
                                ))}
                            </TextField>
                            <IconButton
                              size="small"
                              color="primary"
                              aria-label="Save status entry"
                              onClick={() => {
                                const m = String(editStatusMonth || "").match(/^(\d{4})-(\d{2})$/)
                                if (!m) return
                                const nextYr = parseInt(m[1], 10)
                                const nextMo = parseInt(m[2], 10)
                                const updated = statusHistory.map((item, i) =>
                                  i === idx
                                    ? { ...item, effectiveYear: nextYr, effectiveMonth: nextMo, status: editStatusValue }
                                    : item
                                )
                                const normalized = sortAndDedupeStatusHistory(updated)
                                setStatusHistory(normalized)
                                setStatusHistoryModified(true)
                                setEditingStatusIdx(null)
                                if (memberData.status !== "paid-free" && normalized.length > 0) {
                                  const latest = normalized[normalized.length - 1].status
                                  setMemberData((prev) => ({ ...prev, status: latest }))
                                  setStatusEffectiveMonth("")
                                }
                              }}
                            >
                              <CheckIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              aria-label="Cancel status edit"
                              onClick={() => setEditingStatusIdx(null)}
                            >
                              <CloseIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        ) : (
                          <Box
                            key={`${ymStr}-${idx}`}
                            sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}
                          >
                            <Chip
                              size="small"
                              variant="outlined"
                              color={idx === statusHistory.length - 1 ? "primary" : "default"}
                              label={`${ymStr} සිට: ${labelText}`}
                            />
                            <IconButton
                              size="small"
                              aria-label="Edit status entry"
                              onClick={() => {
                                setEditingStatusIdx(idx)
                                setEditStatusMonth(ymStr)
                                setEditStatusValue(h.status || "regular")
                              }}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              color="error"
                              disabled={statusHistory.length <= 1}
                              aria-label="Delete status entry"
                              onClick={() => {
                                if (statusHistory.length <= 1) return
                                setConfirmDelete({
                                  open: true,
                                  title: "තත්ත්ව ඉතිහාස සටහන ඉවත් කිරීම",
                                  message: `${ymStr} (${labelText}) තත්ත්ව ඉතිහාස සටහන ඉවත් කරන්නද?`,
                                  onConfirm: () => {
                                    const remaining = statusHistory.filter((_, i) => i !== idx)
                                    const normalized = sortAndDedupeStatusHistory(remaining)
                                    setStatusHistory(normalized)
                                    setStatusHistoryModified(true)
                                    setEditingStatusIdx(null)
                                    if (memberData.status !== "paid-free" && normalized.length > 0) {
                                      const latest = normalized[normalized.length - 1].status
                                      setMemberData((prev) => ({ ...prev, status: latest }))
                                      setStatusEffectiveMonth("")
                                    }
                                  },
                                })
                              }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        )
                      })}
                    </Box>
                  </Box>
                </Grid2>
              )}

              <Grid2 size={12}>
                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: "#fff8f6", border: "1px solid #f0d9d4" }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      සාමාජිකත්ව වෙනස්වීම් ඉතිහාසය (මරණ / යැපෙන්නන්ට මාරු කිරීම්):
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={openEmptyMemHistForm}
                      sx={{ textTransform: "none" }}
                    >
                      සටහනක් එක් කරන්න
                    </Button>
                  </Box>

                  {(showAddMemHistForm || editingMemHistIdx !== null) && (
                    <Box sx={{ mb: 1.5, p: 1.5, borderRadius: 1, bgcolor: "#fff", border: "1px solid #bbdefb" }}>
                      <Grid2 container spacing={1.5} alignItems="center">
                        <Grid2 size={{ xs: 12, sm: 4 }}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="සිදුවීම"
                            value={memHistForm.eventType}
                            onChange={(e) => {
                              const nextEvt = e.target.value
                              setMemHistForm((p) => ({
                                ...p,
                                eventType: nextEvt,
                                ...(nextEvt === "member-deceased" &&
                                memberData.dateOfDeath &&
                                editingMemHistIdx === null
                                  ? { date: dayjs(memberData.dateOfDeath).format("YYYY-MM-DD") }
                                  : {}),
                              }))
                            }}
                          >
                            {memEventOptions.map((o) => (
                              <MenuItem key={o.value} value={o.value}>
                                {o.label}
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid2>
                        <Grid2 size={{ xs: 12, sm: 4 }}>
                          <TextField
                            type="date"
                            fullWidth
                            size="small"
                            label="දිනය"
                            value={memHistForm.date}
                            onChange={(e) => setMemHistForm((p) => ({ ...p, date: e.target.value }))}
                            slotProps={{ inputLabel: { shrink: true } }}
                          />
                        </Grid2>
                        <Grid2 size={{ xs: 12, sm: 4 }}>
                          <Autocomplete
                            freeSolo
                            options={existingPersonOptions}
                            getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt?.name || "")}
                            renderOption={(props, opt) => (
                              <li {...props} key={opt.name}>
                                {opt.label}
                              </li>
                            )}
                            inputValue={memHistForm.memberName}
                            onInputChange={(_, newInputValue) =>
                              setMemHistForm((p) => ({ ...p, memberName: newInputValue }))
                            }
                            onChange={(_, newVal) => {
                              const chosenName =
                                typeof newVal === "string" ? newVal : newVal?.name || ""
                              setMemHistForm((p) => ({ ...p, memberName: chosenName }))
                            }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                fullWidth
                                size="small"
                                label="හිටපු / අදාළ සාමාජික නම"
                              />
                            )}
                          />
                        </Grid2>
                        <Grid2 size={{ xs: 12, sm: 4 }}>
                          <Autocomplete
                            freeSolo
                            options={existingPersonOptions}
                            getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt?.name || "")}
                            renderOption={(props, opt) => (
                              <li {...props} key={opt.name}>
                                {opt.label}
                              </li>
                            )}
                            inputValue={memHistForm.toName}
                            onInputChange={(_, newInputValue) =>
                              setMemHistForm((p) => ({ ...p, toName: newInputValue }))
                            }
                            onChange={(_, newVal) => {
                              const chosenName =
                                typeof newVal === "string" ? newVal : newVal?.name || ""
                              const chosenRel =
                                newVal && typeof newVal === "object" ? newVal.relationship || "" : ""
                              setMemHistForm((p) => ({
                                ...p,
                                toName: chosenName,
                                ...(chosenRel ? { toRelationship: chosenRel } : {}),
                              }))
                            }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                fullWidth
                                size="small"
                                label="මාරු කළ යැපෙන්නාගේ නම (අදාළ නම්)"
                              />
                            )}
                          />
                        </Grid2>
                        <Grid2 size={{ xs: 12, sm: 4 }}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="නෑකම (අදාළ නම්)"
                            value={memHistForm.toRelationship}
                            onChange={(e) => setMemHistForm((p) => ({ ...p, toRelationship: e.target.value }))}
                          >
                            <MenuItem value="">
                              <em>තෝරන්න</em>
                            </MenuItem>
                            {depRelationshipOptions.map((rel) => (
                              <MenuItem key={rel} value={rel}>
                                {rel}
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid2>
                        <Grid2 size={{ xs: 12, sm: 4 }}>
                          <TextField
                            fullWidth
                            size="small"
                            label="විස්තර (විකල්ප)"
                            value={memHistForm.details}
                            onChange={(e) => setMemHistForm((p) => ({ ...p, details: e.target.value }))}
                          />
                        </Grid2>
                        <Grid2 size={12}>
                          <Box sx={{ display: "flex", gap: 1 }}>
                            <Button
                              size="small"
                              variant="contained"
                              startIcon={<CheckIcon />}
                              onClick={handleSaveMemHistForm}
                              sx={{ textTransform: "none" }}
                            >
                              සුරකින්න
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<CloseIcon />}
                              onClick={() => {
                                setShowAddMemHistForm(false)
                                setEditingMemHistIdx(null)
                              }}
                              sx={{ textTransform: "none" }}
                            >
                              අවලංගු කරන්න
                            </Button>
                          </Box>
                        </Grid2>
                      </Grid2>
                    </Box>
                  )}

                  {membershipHistory.length === 0 && transferHistory.length === 0 && !memberData.dateOfDeath ? (
                    <Typography variant="caption" color="text.secondary">
                      සාමාජිකත්ව වෙනස්වීම් ඉතිහාස සටහන් නොමැත (අවශ්‍ය නම් ඉහත බොත්තමෙන් පැරණි මාරු කිරීම් හෝ මරණ සටහන් එක් කළ හැක).
                    </Typography>
                  ) : (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                      {membershipHistory.map((evt, idx) => {
                        const meta = MEMBERSHIP_EVENT_META[evt.eventType] || {
                          label: evt.eventType,
                          color: "default",
                        }
                        const dateText = evt.date ? dayjs(evt.date).format("YYYY-MM-DD") : "-"
                        const namesText =
                          evt.memberName && evt.toName
                            ? `${evt.memberName} → ${evt.toName}${evt.toRelationship ? ` (${evt.toRelationship})` : ""}`
                            : evt.toName
                            ? `→ ${evt.toName}${evt.toRelationship ? ` (${evt.toRelationship})` : ""}`
                            : evt.memberName || ""
                        return (
                          <Box
                            key={evt._id || idx}
                            sx={{
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "center",
                              gap: 1,
                              p: 0.75,
                              borderRadius: 1,
                              bgcolor: "#fff",
                              border: "1px solid #f0e4e1",
                            }}
                          >
                            <Typography variant="caption" color="text.secondary" fontWeight={600}>
                              {dateText}
                            </Typography>
                            <Chip size="small" label={meta.label} color={meta.color} variant="outlined" />
                            {namesText && (
                              <Typography variant="body2" fontWeight={600}>
                                {namesText}
                              </Typography>
                            )}
                            {evt.details && (
                              <Typography variant="caption" color="text.secondary">
                                • {evt.details}
                              </Typography>
                            )}
                            <Box sx={{ ml: "auto", display: "flex", gap: 0.25 }}>
                              <IconButton
                                size="small"
                                aria-label="Edit membership history"
                                onClick={() => {
                                  setEditingMemHistIdx(idx)
                                  setShowAddMemHistForm(false)
                                  setMemHistForm({
                                    eventType: evt.eventType || "other",
                                    date: evt.date ? dayjs(evt.date).format("YYYY-MM-DD") : dayjs().format("YYYY-MM-DD"),
                                    memberName: evt.memberName || "",
                                    toName: evt.toName || "",
                                    toRelationship: evt.toRelationship || "",
                                    details: evt.details || "",
                                  })
                                }}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="error"
                                aria-label="Delete membership history"
                                onClick={() => {
                                  setConfirmDelete({
                                    open: true,
                                    title: "සාමාජිකත්ව ඉතිහාස සටහන ඉවත් කිරීම",
                                    message: `${dateText} — ${meta.label}${namesText ? ` (${namesText})` : ""} සටහන ඉවත් කරන්නද?`,
                                    onConfirm: () => {
                                      setMembershipHistory((prev) => prev.filter((_, i) => i !== idx))
                                      setMembershipHistoryModified(true)
                                      if (editingMemHistIdx === idx) setEditingMemHistIdx(null)
                                    },
                                  })
                                }}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          </Box>
                        )
                      })}
                      {membershipHistory.length === 0 && memberData.dateOfDeath && (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, p: 0.75, bgcolor: "#fff", borderRadius: 1, border: "1px solid #f0e4e1" }}>
                          <Typography variant="caption" color="text.secondary" fontWeight={600}>
                            {dayjs(memberData.dateOfDeath).format("YYYY-MM-DD")}
                          </Typography>
                          <Chip size="small" label="සාමාජිකයා මියගොස් ඇත" color="error" variant="outlined" />
                          <Typography variant="body2" fontWeight={600}>{memberData.name}</Typography>
                        </Box>
                      )}
                    </Box>
                  )}
                </Box>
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
                  label="ජාතික හැඳුනුම්පත් අංකය"
                  name="nic"
                  value={memberData.nic}
                  onChange={handleInputChange}
                  placeholder="123456789V හෝ 123456789012"
                />
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 6 }}>
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <DemoContainer components={["DatePicker"]}>
                    <DatePicker
                      label="උපන් දිනය"
                      value={memberData.birthday}
                      onChange={handleDateChange}
                      format="YYYY-MM-DD"
                      slotProps={{
                        textField: {
                          fullWidth: true,
                        },
                      }}
                    />
                  </DemoContainer>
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
                        <MenuItem value="">
                          <em>තෝරා නැත (කාණ්ඩයක් සඳහන් නොකරන්න)</em>
                        </MenuItem>
                        {Object.values(MEMBERSHIP_CATEGORY_INFO).map((cat) => (
                          <MenuItem key={cat.value} value={cat.value}>
                            {cat.title}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid2>

                    {memberData.membershipCategory && (
                      <>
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
                                  format="YYYY-MM-DD"
                                  slotProps={{
                                    textField: {
                                      fullWidth: true,
                                      helperText:
                                        memberData.membershipCategory === "category-2"
                                          ? "විවාහ වූ දිනය තහවුරු කිරීම අවශ්‍ය වූ විට එය ලබාදීම ඉල්ලුම්කරුගේ වගකීමකි."
                                          : "පදිංචි වූ දිනය අනුව සහන කාලය සහ ප්‍රමාද මාස ගණනය වේ.",
                                    },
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
                                helperText={`ගණනය: මාස ${feeCalc?.elapsedMonths || 0} (අමතර ${feeCalc?.derivedExtraMonths ?? 0})`}
                              />
                            </Grid2>
                          </>
                        )}

                        {feeCalc && !feeCalc.eligible ? (
                          <Grid2 size={12}>
                            <Alert severity="error">{feeCalc.ineligibleReason}</Alert>
                          </Grid2>
                        ) : feeCalc ? (
                          <Grid2 size={12}>
                            <Box sx={{ p: 2, borderRadius: 1.5, bgcolor: "#fff", border: "1px solid #90caf9" }}>
                              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                වර්තමාන මාසික සාමාජික ගාස්තුව: රු. {feeCalc.monthlyRate.toLocaleString()} | වාර්ෂික ගාස්තුව: රු. {feeCalc.annualRate.toLocaleString()}
                                {memberData.joined_date ? ` | සම්බන්ධ වූ දිනය: ${dayjs(memberData.joined_date).format("YYYY-MM-DD")}` : ""}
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
                              {memberData.savedJoiningFee > 0 && memberData.savedJoiningFee !== feeCalc.totalFee && (
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
                                  පෙර සුරැකි ගාස්තුව: රු. {memberData.savedJoiningFee.toLocaleString()} (යාවත්කාලීන කිරීමෙන් පසු නව ගාස්තුව සුරැකේ)
                                </Typography>
                              )}
                              <Typography variant="body2" sx={{ color: feeCalc.benefitWaitingMonths === 0 ? "#2e7d32" : "#ed6c02", fontWeight: 600 }}>
                                {feeCalc.benefitWaitingMonths === 0
                                  ? "සාමාජික වරප්‍රසාද: ඇතුලත් වීමේ ගාස්තුව ගෙවූ දින සිට හිමිවේ."
                                  : `සාමාජික වරප්‍රසාද හිමිවන දිනය: ${dayjs(feeCalc.benefitEligibleDate).format("YYYY-MM-DD")} (මාස ${feeCalc.benefitWaitingMonths} කට පසු)`}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
                                සුරැකීමෙන් පසු මෙම ඇතුලත් වීමේ ගාස්තුව සාමාජිකයාගේ දඩ/හිඟ ගිණුමට ස්වයංක්‍රීයව ඇතුලත් වේ (වැඩිදුර ගෙවීම් එයට හිලව් වේ).
                              </Typography>
                            </Box>
                            {memberData.due2023 > 0 && (
                              <Alert severity="warning" sx={{ mt: 1.5 }}>
                                මෙම සාමාජිකයාට පෙර හිඟ (2024 ආරම්භක හිඟය) රු. {memberData.due2023.toLocaleString()} ක් සටහන්ව ඇත. එය ඇතුලත් වීමේ ගාස්තුව සඳහා පෙර ඇතුලත් කළ මුදලක් නම්, ගාස්තුව දෙවරක් ගණනය වීම වැළැක්වීමට 2024 ආරම්භක හිඟය පරීක්ෂා කරන්න.
                              </Alert>
                            )}
                          </Grid2>
                        ) : null}
                      </>
                    )}
                  </Grid2>
                </Paper>
              </Grid2>

              {/* Dependents section */}
              {(() => {
                const deceasedDependentsCount = dependents.filter(dep => Boolean(dep.dateOfDeath)).length
                return (
                  <Grid2 size={12}>
                    <Box sx={{ mt: 3, mb: 2, p: 2, border: "1px solid #eee", borderRadius: 2, background: "#f9f9f9" }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 2 }}>
                        <Typography variant="h6">
                          යැපෙන්නන් {getSiblingsCount() > 0 && `(සහෝදර සහෝදරියන්: ${getSiblingsCount()})`}
                        </Typography>
                        {deceasedDependentsCount > 0 && (
                          <Chip
                            size="small"
                            color="error"
                            label={`මියගිය: ${deceasedDependentsCount}`}
                            sx={{ fontWeight: 600 }}
                          />
                        )}
                      </Box>
                      {dependents.map((dep, idx) => (
                        <DependentForm
                          key={idx}
                          dependent={dep}
                          showDateOfDeath={true}
                          onChange={e => {
                            const { name, value } = e.target
                            if (
                              name === "dateOfDeath" &&
                              value &&
                              dayjs(value).isValid() &&
                              (dependents[idx]?.relationship === "සහෝදරයා" ||
                                dependents[idx]?.relationship === "සහෝදරිය")
                            ) {
                              setSiblingsEffectiveMonth(dayjs(value).add(1, "month").format("YYYY-MM"))
                            }
                            setDependents(prev => prev.map((d, i) => {
                              if (i === idx) {
                                // Handle date fields specially
                                if (name === "birthday" || name === "dateOfDeath") {
                                  return { ...d, [name]: value } // value is already a dayjs object or null
                                }
                                return { ...d, [name]: value }
                              }
                              return d
                            }))
                          }}
                          onRemove={() => setDependents(prev => prev.filter((d, i) => i !== idx || Boolean(d.dateOfDeath)))}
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
                            label="සාමාජිකත්ව නියෝජිතයා"
                            value={selectedRepIndex !== -1 ? String(selectedRepIndex) : ""}
                            onChange={e => {
                              const rawVal = e.target.value
                              if (rawVal === "") {
                                setDependents(prev =>
                                  prev.map(d => (d.isRepresentative ? { ...d, isRepresentative: false } : d))
                                )
                                return
                              }
                              const chosenIdx = Number(rawVal)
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
                            {repEligibility.mode === "age-18-70" && (
                              <MenuItem value="">
                                <em>-- නම් කර නැත --</em>
                              </MenuItem>
                            )}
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
                      {getSiblingsCount() !== originalSiblingsCount && (
                        <Alert severity="info" sx={{ mt: 2 }}>
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: { xs: "column", sm: "row" },
                              gap: 2,
                              alignItems: { sm: "center" },
                            }}
                          >
                            <Typography variant="body2" sx={{ flex: 1 }}>
                              සහෝදර/සහෝදරියන් ගණන {originalSiblingsCount} සිට {getSiblingsCount()} දක්වා වෙනස් වී ඇත.
                              නව +30% මාසික ගාස්තුව පහත මාසයේ සිට අදාළ වේ (පෙර මාසවල ගාස්තු වෙනස් නොවේ).
                            </Typography>
                            <TextField
                              type="month"
                              size="small"
                              label="බලපැවැත්වෙන මාසය"
                              value={siblingsEffectiveMonth}
                              onChange={e => setSiblingsEffectiveMonth(e.target.value)}
                              slotProps={{ inputLabel: { shrink: true } }}
                              sx={{ minWidth: 190, bgcolor: "#fff" }}
                            />
                          </Box>
                        </Alert>
                      )}
                      {siblingsHistory.length > 0 && (
                        <Box sx={{ mt: 2, p: 1.5, borderRadius: 1, bgcolor: "#fff", border: "1px solid #e0e0e0" }}>
                          <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" sx={{ mb: 0.5 }}>
                            සහෝදර/සහෝදරියන් ගාස්තු ඉතිහාසය:
                          </Typography>
                          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                            {siblingsHistory.map((h, i) => (
                              <Chip
                                key={`${h.effectiveYear}-${h.effectiveMonth}-${i}`}
                                size="small"
                                variant="outlined"
                                label={`${h.effectiveYear}-${String(h.effectiveMonth).padStart(2, "0")} සිට: ${h.count}`}
                              />
                            ))}
                          </Box>
                        </Box>
                      )}
                      <Box sx={{ mt: 2, p: 1.5, borderRadius: 1, bgcolor: "#fff", border: "1px solid #e0e0e0" }}>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1 }}>
                          <Typography variant="caption" color="text.secondary" fontWeight={700}>
                            යැපෙන්නන් වෙනස්වීම් ඉතිහාසය:
                          </Typography>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<AddIcon />}
                            onClick={openEmptyDepHistForm}
                            sx={{ textTransform: "none" }}
                          >
                            ඉතිහාස සටහනක් එක් කරන්න
                          </Button>
                        </Box>

                        {(showAddDepHistForm || editingDepHistIdx !== null) && (
                          <Box sx={{ mb: 1.5, p: 1.5, borderRadius: 1, bgcolor: "#f8fafc", border: "1px solid #bbdefb" }}>
                            <Grid2 container spacing={1.5} alignItems="center">
                              <Grid2 size={{ xs: 12, sm: 4 }}>
                                <TextField
                                  select
                                  fullWidth
                                  size="small"
                                  label="ක්‍රියාව"
                                  value={depHistForm.action}
                                  onChange={(e) => setDepHistForm((p) => ({ ...p, action: e.target.value }))}
                                >
                                  {depActionOptions.map((o) => (
                                    <MenuItem key={o.value} value={o.value}>
                                      {o.label}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              </Grid2>
                              <Grid2 size={{ xs: 12, sm: 4 }}>
                                <TextField
                                  fullWidth
                                  size="small"
                                  required
                                  label="යැපෙන්නාගේ නම"
                                  value={depHistForm.dependentName}
                                  onChange={(e) => setDepHistForm((p) => ({ ...p, dependentName: e.target.value }))}
                                />
                              </Grid2>
                              <Grid2 size={{ xs: 12, sm: 4 }}>
                                <TextField
                                  select
                                  fullWidth
                                  size="small"
                                  label="නෑකම"
                                  value={depHistForm.relationship}
                                  onChange={(e) => setDepHistForm((p) => ({ ...p, relationship: e.target.value }))}
                                >
                                  <MenuItem value="">
                                    <em>තෝරන්න</em>
                                  </MenuItem>
                                  {depRelationshipOptions.map((rel) => (
                                    <MenuItem key={rel} value={rel}>
                                      {rel}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              </Grid2>
                              <Grid2 size={{ xs: 12, sm: 4 }}>
                                <TextField
                                  type="date"
                                  fullWidth
                                  size="small"
                                  label="දිනය"
                                  value={depHistForm.changedAt}
                                  onChange={(e) => setDepHistForm((p) => ({ ...p, changedAt: e.target.value }))}
                                  slotProps={{ inputLabel: { shrink: true } }}
                                />
                              </Grid2>
                              <Grid2 size={{ xs: 12, sm: 4 }}>
                                <TextField
                                  type="month"
                                  fullWidth
                                  size="small"
                                  label="ගාස්තු වෙනස මාසය (විකල්ප)"
                                  value={depHistForm.effectiveMonth}
                                  onChange={(e) => setDepHistForm((p) => ({ ...p, effectiveMonth: e.target.value }))}
                                  slotProps={{ inputLabel: { shrink: true } }}
                                />
                              </Grid2>
                              <Grid2 size={{ xs: 12, sm: 4 }}>
                                <TextField
                                  fullWidth
                                  size="small"
                                  label="විස්තර (විකල්ප)"
                                  value={depHistForm.details}
                                  onChange={(e) => setDepHistForm((p) => ({ ...p, details: e.target.value }))}
                                />
                              </Grid2>
                              <Grid2 size={12}>
                                <Box sx={{ display: "flex", gap: 1 }}>
                                  <Button
                                    size="small"
                                    variant="contained"
                                    startIcon={<CheckIcon />}
                                    onClick={handleSaveDepHistForm}
                                    sx={{ textTransform: "none" }}
                                  >
                                    සුරකින්න
                                  </Button>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<CloseIcon />}
                                    onClick={() => {
                                      setShowAddDepHistForm(false)
                                      setEditingDepHistIdx(null)
                                    }}
                                    sx={{ textTransform: "none" }}
                                  >
                                    අවලංගු කරන්න
                                  </Button>
                                </Box>
                              </Grid2>
                            </Grid2>
                          </Box>
                        )}

                        {dependentHistory.length === 0 ? (
                          <Typography variant="caption" color="text.secondary">
                            වෙනස්වීම් ඉතිහාස සටහන් නොමැත (ඉහත බොත්තමෙන් පැරණි වෙනස්වීම් එක් කළ හැක).
                          </Typography>
                        ) : (
                          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                            {dependentHistory.map((entry, idx) => {
                              const meta = depActionOptions.find((o) => o.value === entry.action) || {
                                label: entry.action,
                                color: "default",
                              }
                              const dateText = entry.changedAt
                                ? dayjs(entry.changedAt).format("YYYY-MM-DD")
                                : "-"
                              const ymText =
                                entry.effectiveYear && entry.effectiveMonth
                                  ? `${entry.effectiveYear}-${String(entry.effectiveMonth).padStart(2, "0")}`
                                  : ""
                              return (
                                <Box
                                  key={entry._id || idx}
                                  sx={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    alignItems: "center",
                                    gap: 1,
                                    p: 0.75,
                                    borderRadius: 1,
                                    bgcolor: "#fafafa",
                                    border: "1px solid #eeeeee",
                                  }}
                                >
                                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                    {dateText}
                                  </Typography>
                                  <Chip
                                    size="small"
                                    label={meta.label}
                                    color={meta.color}
                                    variant="outlined"
                                  />
                                  <Typography variant="body2" fontWeight={600}>
                                    {entry.dependentName}
                                  </Typography>
                                  {entry.relationship && (
                                    <Typography variant="body2" color="text.secondary">
                                      ({entry.previousRelationship ? `${entry.previousRelationship} → ` : ""}{entry.relationship})
                                    </Typography>
                                  )}
                                  {entry.details && (
                                    <Typography variant="caption" color="text.secondary">
                                      • {entry.details}
                                    </Typography>
                                  )}
                                  {ymText && (
                                    <Chip size="small" variant="outlined" color="primary" label={`ගාස්තු වෙනස: ${ymText} සිට`} />
                                  )}
                                  <Box sx={{ ml: "auto", display: "flex", gap: 0.25 }}>
                                    <IconButton
                                      size="small"
                                      aria-label="Edit dependent history"
                                      onClick={() => {
                                        setEditingDepHistIdx(idx)
                                        setShowAddDepHistForm(false)
                                        setDepHistForm({
                                          action: entry.action || "removed",
                                          dependentName: entry.dependentName || "",
                                          relationship: entry.relationship || "",
                                          changedAt: entry.changedAt
                                            ? dayjs(entry.changedAt).format("YYYY-MM-DD")
                                            : dayjs().format("YYYY-MM-DD"),
                                          effectiveMonth: ymText,
                                          details: entry.details || "",
                                        })
                                      }}
                                    >
                                      <EditIcon fontSize="small" />
                                    </IconButton>
                                    <IconButton
                                      size="small"
                                      color="error"
                                      aria-label="Delete dependent history"
                                      onClick={() => {
                                        setConfirmDelete({
                                          open: true,
                                          title: "යැපෙන්නන්ගේ ඉතිහාස සටහන ඉවත් කිරීම",
                                          message: `${entry.dependentName || ""} (${meta.label}) — ${dateText} සටහන ඉවත් කරන්නද?`,
                                          onConfirm: () => {
                                            setDependentHistory((prev) => prev.filter((_, i) => i !== idx))
                                            setDependentHistoryModified(true)
                                            if (editingDepHistIdx === idx) setEditingDepHistIdx(null)
                                          },
                                        })
                                      }}
                                    >
                                      <DeleteIcon fontSize="small" />
                                    </IconButton>
                                  </Box>
                                </Box>
                              )
                            })}
                          </Box>
                        )}
                      </Box>
                    </Box>
                  </Grid2>
                )
              })()}

              {/* Submit Buttons */}
              <Grid2 size={12} sx={{ textAlign: "center", paddingTop: "20px" }}>
                <Box sx={{ display: "flex", gap: "10px", justifyContent: "center" }}>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={handleSubmit}
                    disabled={loading || !hasChanges}
                    sx={{ textTransform: "none", minWidth: "120px" }}
                  >
                    {loading ? "යාවත්කාලීන කරමින්..." : "යාවත්කාලීන කරන්න"}
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    onClick={resetForm}
                    disabled={loading}
                    sx={{ textTransform: "none", minWidth: "120px" }}
                  >
                    මුල සිටම ආරම්භ කරන්න
                  </Button>
                </Box>
              </Grid2>
            </Grid2>
          )}
        </Box>
      </section>
      <ConfirmDialog
        open={confirmDelete.open}
        title={confirmDelete.title}
        message={confirmDelete.message}
        onClose={() =>
          setConfirmDelete({ open: false, title: "", message: "", onConfirm: null })
        }
        onConfirm={() => {
          const fn = confirmDelete.onConfirm
          setConfirmDelete({ open: false, title: "", message: "", onConfirm: null })
          if (fn) fn()
        }}
      />
    </Layout>
  )
}
