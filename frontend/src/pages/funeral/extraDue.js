import React, { useState, useRef, useEffect, useMemo } from "react"
import Layout from "../../components/layout"
import StickyHeadTable from "../../components/StickyHeadTable"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import {
  ExtraDonationAreaPanel,
  ExtraDonationSummaryPanel,
  computeRowAmounts,
} from "../../components/funeral/ExtraDonationCollectionSection"
import ExtraDonationCameraScannerModal from "../../components/funeral/ExtraDonationCameraScannerModal"
import { groupByYear } from "../../utils/groupByYear"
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
  Add as AddIcon,
  CalendarToday as CalendarIcon,
  Clear as ClearIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  LocalFlorist as FuneralIcon,
  LocationOn as LocationIcon,
  Payment as PaymentIcon,
  Person as PersonIcon,
  RestartAlt as RestartAltIcon,
  Search as SearchIcon,
} from "@mui/icons-material"

import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function ExtraDue() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [availableFunerals, setAvailableFunerals] = useState([])
  const [loadingFunerals, setLoadingFunerals] = useState(false)
  const [selectedFuneralId, setSelectedFuneralId] = useState("")
  const [selectedDeceased, setSelectedDeceased] = useState("")

  const [dueMemberId, setDueMemberId] = useState("")
  const [amount, setAmount] = useState("")
  const [updateTrigger, setUpdateTrigger] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadingDues, setLoadingDues] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const [dataArray, setDataArray] = useState([])
  const [searchMemberId, setSearchMemberId] = useState("")
  const [lockedTableHeight, setLockedTableHeight] = useState(0)

  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    fineId: null,
    memberId: null,
    memberName: "",
    amount: "",
  })
  const [deletingFine, setDeletingFine] = useState(false)
  const [editDialog, setEditDialog] = useState({
    open: false,
    fineId: null,
    originalMemberId: "",
    memberName: "",
    memberId: "",
    initialAmount: "",
    amount: "",
  })
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState("")

  // Tabs & Area-wise Extra Donation Collection states
  const [activeTab, setActiveTab] = useState(0) // 0: Area Collection, 1: Summary, 2: Existing Extra Dues
  const [allAreas, setAllAreas] = useState([])
  const [areaSummaries, setAreaSummaries] = useState([])
  const [grandTotals, setGrandTotals] = useState({
    totalCoconuts: 0,
    totalCash: 0,
    totalDue: 0,
    recordedAreasCount: 0,
    totalAreasCount: 0,
    totalRecordedMembers: 0,
  })
  const [incomeId, setIncomeId] = useState(null)
  const [donationAmount, setDonationAmount] = useState("")
  const [defaultDonationAmount, setDefaultDonationAmount] = useState(200)
  const [coconutPrice, setCoconutPrice] = useState("")
  const [selectedArea, setSelectedArea] = useState("")
  const [areaRows, setAreaRows] = useState([])
  const [isAreaRecorded, setIsAreaRecorded] = useState(false)
  const [loadingCollection, setLoadingCollection] = useState(false)
  const [savingArea, setSavingArea] = useState(false)
  const [initialAreaSnapshot, setInitialAreaSnapshot] = useState("")
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false)

  const inputRef = useRef(null)
  const tableWrapperRef = useRef(null)

  const canEditExtraDue =
    roles.includes("vice-secretary") ||
    roles.includes("treasurer") ||
    roles.includes("vice-chairman")

  const groupedFunerals = useMemo(
    () => groupByYear(availableFunerals),
    [availableFunerals]
  )
  const recentFunerals = useMemo(
    () => availableFunerals.slice(0, 6),
    [availableFunerals]
  )

  const selectedFuneral = useMemo(
    () =>
      (availableFunerals || []).find(
        (f) => String(f._id) === String(selectedFuneralId)
      ) || null,
    [availableFunerals, selectedFuneralId]
  )

  const columnsArray = useMemo(() => {
    const base = [
      { id: "memberId", label: "සාමාජික අංකය", minWidth: 110 },
      { id: "name", label: "නම", minWidth: 220 },
      { id: "extraDue", label: "හිඟ මුදල (රු.)", minWidth: 140 },
    ]
    if (canEditExtraDue) {
      base.push({ id: "delete", label: "ක්‍රියාව", minWidth: 220 })
    }
    return base
  }, [canEditExtraDue])

  const handleAuthStateChange = ({ isAuthenticated: authed, roles: nextRoles }) => {
    setIsAuthenticated(authed)
    setRoles(nextRoles)
    if (
      !authed ||
      !(
        nextRoles.includes("vice-secretary") ||
        nextRoles.includes("treasurer") ||
        nextRoles.includes("auditor") ||
        nextRoles.includes("chairman") ||
        nextRoles.includes("super-admin") ||
        nextRoles.includes("secretary") ||
        nextRoles.includes("vice-chairman")
      )
    ) {
      navigate("/login/user-login")
    }
  }

  // Fetch available funerals once authenticated
  useEffect(() => {
    if (!isAuthenticated) return
    let mounted = true
    setLoadingFunerals(true)
    api
      .get(`${baseUrl}/funeral/getAvailableFunerals`)
      .then((res) => {
        if (!mounted) return
        setAvailableFunerals(res?.data?.funerals || [])
      })
      .catch((err) => {
        if (!mounted) return
        console.warn("Could not fetch available funerals:", err)
        setError("අවමංගල්‍ය ලැයිස්තුව ලබා ගැනීමේදී දෝෂයක් ඇති විය")
      })
      .finally(() => {
        if (mounted) setLoadingFunerals(false)
      })
    return () => {
      mounted = false
    }
  }, [isAuthenticated])

  const getDeceasedName = (fun) => {
    if (!fun) return ""
    const deceasedId =
      fun.deceased_id && fun.deceased_id._id
        ? String(fun.deceased_id._id)
        : String(fun.deceased_id || "")
    if (fun.member_id && String(fun.member_id._id) === deceasedId) {
      return fun.member_id.name || ""
    }
    const dep = ((fun.member_id && fun.member_id.dependents) || []).find(
      (d) => String(d._id) === deceasedId
    )
    if (dep) return dep.name || ""
    if (
      fun.deceased_id &&
      typeof fun.deceased_id === "object" &&
      fun.deceased_id.name
    ) {
      return fun.deceased_id.name
    }
    return ""
  }

  const getDeceasedRelationship = (fun) => {
    if (!fun) return ""
    const deceasedId =
      fun.deceased_id && fun.deceased_id._id
        ? String(fun.deceased_id._id)
        : String(fun.deceased_id || "")
    if (fun.member_id && String(fun.member_id._id) === deceasedId) {
      return "සාමාජිකයා"
    }
    const dep = ((fun.member_id && fun.member_id.dependents) || []).find(
      (d) => String(d._id) === deceasedId
    )
    if (dep && dep.relationship) return dep.relationship
    if (
      fun.deceased_id &&
      typeof fun.deceased_id === "object" &&
      fun.deceased_id.relationship
    ) {
      return fun.deceased_id.relationship
    }
    return ""
  }

  const formatDate = (d) => {
    if (!d) return ""
    const date = new Date(d)
    if (Number.isNaN(date.getTime())) return ""
    const dd = String(date.getDate()).padStart(2, "0")
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]
    const mon = monthNames[date.getMonth()] || ""
    const yyyy = date.getFullYear()
    return `${dd}/${mon}/${yyyy}`
  }

  const handleDelete = async (fine_id, member_id) => {
    setDeletingFine(true)
    setError("")
    try {
      await api.post(`${baseUrl}/member/deleteFine`, { member_id, fine_id })
      setSuccess(`සාමාජික #${member_id} ගේ අතිරේක ආධාර හිඟ සටහන ඉවත් කරන ලදී`)
      setUpdateTrigger((prev) => !prev)
    } catch (err) {
      console.error("Error deleting fine:", err)
      setError("අතිරේක ආධාර හිඟ සටහන ඉවත් කිරීමේදී දෝෂයක් ඇති විය")
    } finally {
      setDeletingFine(false)
      setDeleteDialog({
        open: false,
        fineId: null,
        memberId: null,
        memberName: "",
        amount: "",
      })
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteDialog.fineId || !deleteDialog.memberId) return
    await handleDelete(deleteDialog.fineId, deleteDialog.memberId)
  }

  const closeEditDialog = () => {
    if (savingEdit) return
    setEditDialog({
      open: false,
      fineId: null,
      originalMemberId: "",
      memberName: "",
      memberId: "",
      initialAmount: "",
      amount: "",
    })
    setEditError("")
  }

  const handleSaveEdit = async (e) => {
    if (e) e.preventDefault()
    const newId = Number(String(editDialog.memberId).trim())
    const origId = Number(editDialog.originalMemberId)
    const parsedAmount = Number(String(editDialog.amount).trim())
    if (!Number.isInteger(newId) || newId <= 0 || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setEditError("කරුණාකර වලංගු සාමාජික අංකයක් සහ මුදලක් ඇතුළත් කරන්න.")
      return
    }
    setSavingEdit(true)
    setEditError("")
    try {
      await api.put(`${baseUrl}/funeral/updateExtraDueFine`, {
        fine_id: editDialog.fineId,
        original_member_id: origId,
        new_member_id: newId,
        amount: parsedAmount,
        deceased_id: selectedDeceased,
      })
      setSuccess(
        `සාමාජික #${newId} සඳහා අතිරේක ආධාර හිඟ මුදල රු. ${parsedAmount.toLocaleString()} ලෙස යාවත්කාලීන කරන ලදී`
      )
      setEditDialog({
        open: false,
        fineId: null,
        originalMemberId: "",
        memberName: "",
        memberId: "",
        initialAmount: "",
        amount: "",
      })
      setUpdateTrigger((prev) => !prev)
    } catch (err) {
      setEditError(
        err?.response?.data?.message ||
          "අතිරේක ආධාර හිඟ සටහන යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setSavingEdit(false)
    }
  }

  const resetForm = () => {
    setSelectedFuneralId("")
    setSelectedDeceased("")
    setDueMemberId("")
    setAmount("")
    setSearchMemberId("")
    setLockedTableHeight(0)
    setDataArray([])
    setSelectedArea("")
    setAreaRows([])
    setIsAreaRecorded(false)
    setInitialAreaSnapshot("")
    setAreaSummaries([])
    setGrandTotals({
      totalCoconuts: 0,
      totalCash: 0,
      totalDue: 0,
      recordedAreasCount: 0,
      totalAreasCount: 0,
      totalRecordedMembers: 0,
    })
    setIncomeId(null)
    setActiveTab(0)
    setError("")
    setSuccess("")
  }

  const handleNext = async (e) => {
    if (e) e.preventDefault()
    if (!dueMemberId || !amount) {
      setError("සාමාජික අංකය සහ මුදල ඇතුළත් කරන්න")
      return
    }
    if (Number(amount) <= 0) {
      setError("වලංගු මුදල් ප්‍රමාණයක් ඇතුළත් කරන්න")
      return
    }

    setLoading(true)
    setError("")
    setSuccess("")

    try {
      const deceasedIdToSend = selectedFuneral
        ? selectedFuneral.deceased_id && selectedFuneral.deceased_id._id
          ? selectedFuneral.deceased_id._id
          : selectedFuneral.deceased_id || ""
        : selectedDeceased

      const res = await api.post(`${baseUrl}/funeral/updateMemberExtraDueFines`, {
        dueMemberId,
        amount,
        deceased_id: deceasedIdToSend,
      })
      const updatedDue = res?.data?.updatedDue || null
      const savedId = updatedDue?.member_id || dueMemberId

      setSuccess(
        `සාමාජික #${savedId}${updatedDue?.name ? ` (${updatedDue.name})` : ""} සඳහා රු. ${Number(amount).toLocaleString()} සාර්ථකව ඇතුළත් කරන ලදී`
      )
      setDueMemberId("")
      setAmount("")
      setUpdateTrigger((prev) => !prev)
      if (inputRef.current) {
        inputRef.current.focus()
      }
    } catch (err) {
      console.error("Error in handleNext:", err)
      setError(
        err?.response?.data?.message || "අතිරේක ආධාර හිඟ ඇතුළත් කිරීමේදී දෝෂයක් ඇති විය"
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setSearchMemberId("")
    setLockedTableHeight(0)
    setSelectedArea("")
    setAreaRows([])
    setIsAreaRecorded(false)
    setInitialAreaSnapshot("")
    setCameraScannerOpen(false)
  }, [selectedFuneralId])

  const serializeAreaSnapshot = (donAmt, cocPrice, rows) =>
    JSON.stringify({
      donationAmount: Number(donAmt) || 0,
      coconutPrice: Number(cocPrice) || 0,
      rows: (rows || []).map((r) => ({
        member_id: r.member_id,
        status: r.status,
        coconutGiven: Boolean(r.coconutGiven),
        cashPaid: Number(r.cashPaid) || 0,
        dueAmount: Number(r.dueAmount) || 0,
      })),
    })

  // Load collection overview (and optional active area checklist) for the selected funeral
  const fetchCollectionData = async (funeralId, areaName = "") => {
    if (!funeralId) return
    setLoadingCollection(true)
    try {
      const qs = areaName ? `?area=${encodeURIComponent(areaName)}` : ""
      const res = await api.get(`${baseUrl}/funeral/extraDonationCollection/${funeralId}${qs}`)
      if (res.data?.success) {
        const dAmt = res.data.donationAmount ?? 200
        const cPrice = res.data.coconutPrice ?? 0
        setDonationAmount(String(dAmt))
        setDefaultDonationAmount(res.data.defaultDonationAmount ?? 200)
        setCoconutPrice(String(cPrice))
        setIncomeId(res.data.incomeId || null)
        setAllAreas(res.data.allAreas || [])
        setAreaSummaries(res.data.areaSummaries || [])
        setGrandTotals(
          res.data.grandTotals || {
            totalCoconuts: 0,
            totalCash: 0,
            totalDue: 0,
            recordedAreasCount: 0,
            totalAreasCount: 0,
            totalRecordedMembers: 0,
          }
        )
        if (res.data.activeArea) {
          const rows = (res.data.activeArea.members || []).map((m) => ({ ...m }))
          setAreaRows(rows)
          setIsAreaRecorded(Boolean(res.data.activeArea.isRecorded))
          setInitialAreaSnapshot(serializeAreaSnapshot(dAmt, cPrice, rows))
        }
      }
    } catch (err) {
      console.error("Error loading extra donation collection:", err)
      setError(
        err?.response?.data?.message ||
          "අතිරේක ආධාර එකතු කිරීම් තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය"
      )
    } finally {
      setLoadingCollection(false)
    }
  }

  useEffect(() => {
    if (!selectedFuneralId || !isAuthenticated) return
    fetchCollectionData(selectedFuneralId, "")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFuneralId, isAuthenticated])

  const handleSelectArea = (areaName) => {
    setSelectedArea(areaName)
    setCameraScannerOpen(false)
    setError("")
    setSuccess("")
    if (!areaName) {
      setAreaRows([])
      setIsAreaRecorded(false)
      setInitialAreaSnapshot("")
      return
    }
    fetchCollectionData(selectedFuneralId, areaName)
  }

  const handleRatesChange = (field, rawVal) => {
    const nextDonation = field === "donationAmount" ? rawVal : donationAmount
    const nextCoconut = field === "coconutPrice" ? rawVal : coconutPrice
    if (field === "donationAmount") setDonationAmount(rawVal)
    else setCoconutPrice(rawVal)

    setAreaRows((prev) =>
      prev.map((row) =>
        row.status === "custom"
          ? row
          : computeRowAmounts(row, nextDonation, nextCoconut)
      )
    )
  }

  const handleRowChange = (memberId, patch) => {
    setAreaRows((prev) =>
      prev.map((row) => {
        if (row.member_id !== memberId) return row
        const merged = { ...row, ...patch }
        return computeRowAmounts(merged, donationAmount, coconutPrice)
      })
    )
  }

  const handleMarkAllDefault = () => {
    setAreaRows((prev) =>
      prev.map((row) =>
        computeRowAmounts({ ...row, status: "coconut_and_cash" }, donationAmount, coconutPrice)
      )
    )
  }

  const handleApplyScannedCollection = (scannedRows) => {
    const byMemberId = new Map()
    ;(scannedRows || []).forEach((r) => {
      byMemberId.set(Number(r.member_id), r)
    })
    setAreaRows((prev) =>
      prev.map((row) => {
        const scanned = byMemberId.get(Number(row.member_id))
        if (!scanned) return row
        const merged = {
          ...row,
          status: scanned.status,
          coconutGiven: Boolean(scanned.coconutGiven),
          cashPaid: scanned.cashPaid,
          dueAmount: scanned.dueAmount,
        }
        return computeRowAmounts(merged, donationAmount, coconutPrice)
      })
    )
    setCameraScannerOpen(false)
    setError("")
    setSuccess(
      `${selectedArea} ප්‍රදේශයේ ස්කෑන් කළ දත්ත වගුවට යොදන ලදී. කරුණාකර පරීක්ෂා කර "සුරකින්න" ක්ලික් කරන්න.`
    )
  }

  const handleSaveArea = async () => {
    if (!selectedFuneralId || !selectedArea) return
    setSavingArea(true)
    setError("")
    setSuccess("")
    try {
      const payload = {
        area: selectedArea,
        donationAmount: Math.max(0, Number(donationAmount) || 0),
        coconutPrice: Math.max(0, Number(coconutPrice) || 0),
        members: areaRows.map((r) => ({
          member_id: r.member_id,
          name: r.name,
          status: r.status,
          coconutGiven: Boolean(r.coconutGiven),
          cashPaid: Math.max(0, Number(r.cashPaid) || 0),
          dueAmount: Math.max(0, Number(r.dueAmount) || 0),
          remarks: r.remarks || "",
        })),
      }
      const res = await api.put(
        `${baseUrl}/funeral/extraDonationCollection/${selectedFuneralId}/area`,
        payload
      )
      if (res.data?.success) {
        setIncomeId(res.data.incomeId || null)
        setAreaSummaries(res.data.areaSummaries || [])
        if (res.data.grandTotals) setGrandTotals(res.data.grandTotals)
        setIsAreaRecorded(true)
        setInitialAreaSnapshot(serializeAreaSnapshot(donationAmount, coconutPrice, areaRows))
        setSuccess(res.data.message || `${selectedArea} ප්‍රදේශයේ එකතු කිරීම සුරකින ලදී`)
        setUpdateTrigger((prev) => !prev)
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "අතිරේක ආධාර එකතු කිරීම සුරැකීමේදී දෝෂයක් ඇති විය"
      )
    } finally {
      setSavingArea(false)
    }
  }

  const hasAreaChanges =
    Boolean(initialAreaSnapshot) &&
    serializeAreaSnapshot(donationAmount, coconutPrice, areaRows) !== initialAreaSnapshot

  useEffect(() => {
    if (!selectedFuneralId) {
      setSelectedDeceased("")
      setDataArray([])
      return
    }
    if (!selectedFuneral) return

    const deceasedId =
      selectedFuneral.deceased_id && selectedFuneral.deceased_id._id
        ? selectedFuneral.deceased_id._id
        : selectedFuneral.deceased_id || ""
    setSelectedDeceased(deceasedId)

    let active = true
    setLoadingDues(true)
    api
      .get(
        `${baseUrl}/funeral/getFuneralExDueMembersByDeceasedId?deceased_id=${deceasedId}`
      )
      .then((res) => {
        if (!active) return
        const addedDues = res.data.extraDueMembersPaidInfo || []
        setDataArray(
          addedDues.map((addedDue) => ({
            ...addedDue,
            delete: canEditExtraDue ? (
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 1,
                  flexWrap: "wrap",
                }}
              >
                <Button
                  variant="outlined"
                  color="primary"
                  size="small"
                  startIcon={<EditIcon fontSize="small" />}
                  onClick={() => {
                    const currentAmount =
                      addedDue.extraDue ??
                      addedDue.fineAmount ??
                      addedDue.amount ??
                      ""
                    setEditError("")
                    setEditDialog({
                      open: true,
                      fineId: addedDue.id,
                      originalMemberId: String(addedDue.memberId ?? ""),
                      memberName: addedDue.name || "",
                      memberId: String(addedDue.memberId ?? ""),
                      initialAmount: String(currentAmount),
                      amount: String(currentAmount),
                    })
                  }}
                  sx={{
                    textTransform: "none",
                    borderRadius: 2,
                    fontWeight: 600,
                  }}
                >
                  සංස්කරණය
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<DeleteIcon fontSize="small" />}
                  onClick={() =>
                    setDeleteDialog({
                      open: true,
                      fineId: addedDue.id,
                      memberId: addedDue.memberId,
                      memberName: addedDue.name || "",
                      amount:
                        addedDue.extraDue ??
                        addedDue.fineAmount ??
                        addedDue.amount ??
                        "",
                    })
                  }
                  sx={{
                    textTransform: "none",
                    borderRadius: 2,
                    fontWeight: 600,
                  }}
                >
                  ඉවත් කරන්න
                </Button>
              </Box>
            ) : null,
          }))
        )
      })
      .catch((err) => {
        if (!active) return
        console.error("Error loading extraDue members for funeral:", err)
        setError("අතිරේක ආධාර හිඟ තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය")
      })
      .finally(() => {
        if (active) setLoadingDues(false)
      })

    return () => {
      active = false
    }
  }, [selectedFuneralId, selectedFuneral, updateTrigger, canEditExtraDue])

  const filteredDataArray = useMemo(() => {
    const term = searchMemberId.trim()
    if (!term) return dataArray
    const lower = term.toLowerCase()
    return dataArray
      .filter((row) => {
        const idStr = String(row.memberId ?? "").trim()
        const nameStr = String(row.name || "").toLowerCase()
        return (
          idStr.includes(term) ||
          (Number.isNaN(Number(term)) && nameStr.includes(lower))
        )
      })
      .sort((a, b) => {
        const aExact = String(a.memberId ?? "").trim() === term ? 0 : 1
        const bExact = String(b.memberId ?? "").trim() === term ? 0 : 1
        return aExact - bExact
      })
  }, [dataArray, searchMemberId])

  const totalExtraDueAmount = useMemo(
    () =>
      dataArray.reduce((sum, row) => {
        const val = Number(String(row.extraDue ?? 0).replace(/,/g, ""))
        return sum + (Number.isFinite(val) ? val : 0)
      }, 0),
    [dataArray]
  )

  const nextDisabled = String(dueMemberId).trim() === "" || String(amount).trim() === ""
  const parsedEditMemberId = Number(String(editDialog.memberId).trim())
  const parsedEditAmount = Number(String(editDialog.amount).trim())
  const isEditValid =
    Number.isInteger(parsedEditMemberId) &&
    parsedEditMemberId > 0 &&
    Number.isFinite(parsedEditAmount) &&
    parsedEditAmount > 0
  const hasEditChanges =
    parsedEditMemberId !== Number(editDialog.originalMemberId) ||
    parsedEditAmount !== Number(editDialog.initialAmount)

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ pb: 4 }}>
        {/* Gradient Hero Header */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: 3,
            p: { xs: 2.5, sm: 3.25 },
            mb: 3,
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            color: "white",
            boxShadow: "0 6px 24px rgba(102, 126, 234, 0.28)",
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
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}>
              <Avatar
                sx={{
                  bgcolor: "rgba(255,255,255,0.95)",
                  color: "#667eea",
                  width: { xs: 44, sm: 52 },
                  height: { xs: 44, sm: 52 },
                  flexShrink: 0,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
                }}
              >
                <FuneralIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h5"
                  component="h1"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.2rem", sm: "1.6rem" },
                    lineHeight: 1.25,
                    textShadow: "0 1px 2px rgba(0,0,0,0.15)",
                  }}
                >
                  අවමංගල්‍ය අතිරේක ආධාර හිඟ
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.4, fontSize: { xs: "0.8rem", sm: "0.9rem" } }}
                >
                  අවමංගල්‍ය සම්බන්ධ අතිරේක ආධාර හිඟ මුදල් කළමනාකරණය
                </Typography>
              </Box>
            </Box>
            {!canEditExtraDue && (
              <Chip
                label="බැලීමට පමණි (Read-only)"
                size="small"
                sx={{
                  bgcolor: "rgba(255,255,255,0.18)",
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

        {/* Funeral Selection Card */}
        <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Box
              sx={{
                display: "flex",
                flexDirection: { xs: "column", sm: "row" },
                gap: 1.5,
                alignItems: { xs: "stretch", sm: "center" },
              }}
            >
              <FormControl fullWidth size="small">
                <InputLabel id="extra-due-funeral-select-label">
                  අවමංගල්‍ය උත්සවය තෝරන්න
                </InputLabel>
                <Select
                  labelId="extra-due-funeral-select-label"
                  value={selectedFuneralId}
                  label="අවමංගල්‍ය උත්සවය තෝරන්න"
                  onChange={(e) => {
                    setSelectedFuneralId(e.target.value)
                    setError("")
                    setSuccess("")
                  }}
                  disabled={loadingFunerals}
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
                      const dateStr = fun.date ? formatDate(fun.date) : ""
                      const memberId = fun.member_id?.member_id
                        ? `#${fun.member_id.member_id} - `
                        : ""
                      const memberName = fun.member_id?.name || ""
                      const area = fun.member_id?.area ? `, ${fun.member_id.area}` : ""
                      return (
                        <MenuItem key={fun._id} value={fun._id} sx={{ pl: 3 }}>
                          {`${dateStr} — ${deceasedName || memberName} (${memberId}${memberName}${area})`}
                        </MenuItem>
                      )
                    }),
                  ])}
                </Select>
              </FormControl>

              <Button
                variant="outlined"
                startIcon={<RestartAltIcon />}
                onClick={resetForm}
                disabled={!selectedFuneralId}
                sx={{
                  flexShrink: 0,
                  height: 40,
                  borderRadius: 2,
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                යළි සකසන්න
              </Button>
            </Box>
          </CardContent>
        </Card>

        {/* Empty State + Quick Recent Funerals Grid */}
        {!selectedFuneralId && (
          <Paper
            elevation={0}
            sx={{
              borderRadius: 3,
              p: { xs: 2.5, sm: 3 },
              border: "1px solid #e2e8f0",
              bgcolor: "#fff",
            }}
          >
            {loadingFunerals ? (
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 5, gap: 2 }}>
                <CircularProgress size={32} />
                <Typography color="text.secondary">
                  අවමංගල්‍ය උත්සව ලබා ගනිමින් පවතී...
                </Typography>
              </Box>
            ) : (
              <>
                <Box
                  sx={{
                    bgcolor: "#f8fafc",
                    border: "1px dashed #cbd5e1",
                    borderRadius: 2.5,
                    p: { xs: 2.5, sm: 3 },
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                    gap: 1,
                  }}
                >
                  <Avatar
                    sx={{
                      bgcolor: "#eef2ff",
                      color: "#4f46e5",
                      width: 48,
                      height: 48,
                      mb: 0.5,
                    }}
                  >
                    <FuneralIcon />
                  </Avatar>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#1e293b" }}>
                    අතිරේක ආධාර හිඟ බැලීමට හෝ ඇතුළත් කිරීමට
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 500 }}>
                    ඉහත ලැයිස්තුවෙන් හෝ පහත මෑතකාලීන අවමංගල්‍ය උත්සවවලින් එකක් තෝරන්න
                  </Typography>
                </Box>

                {recentFunerals.length > 0 && (
                  <Box sx={{ mt: 3 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#1e293b", mb: 1.5 }}>
                      මෑතකාලීන අවමංගල්‍ය උත්සව
                    </Typography>
                    <Grid2 container spacing={2}>
                      {recentFunerals.map((fun) => {
                        const deceasedName = getDeceasedName(fun)
                        const relationship = getDeceasedRelationship(fun)
                        const memberId = fun.member_id?.member_id
                        const memberName = fun.member_id?.name || ""
                        const area = fun.member_id?.area || ""
                        return (
                          <Grid2 size={{ xs: 12, sm: 6, md: 4 }} key={fun._id}>
                            <Paper
                              variant="outlined"
                              onClick={() => {
                                setSelectedFuneralId(fun._id)
                                setError("")
                                setSuccess("")
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault()
                                  setSelectedFuneralId(fun._id)
                                  setError("")
                                  setSuccess("")
                                }
                              }}
                              sx={{
                                p: 2,
                                borderRadius: 2.5,
                                cursor: "pointer",
                                height: "100%",
                                transition: "all 0.15s ease",
                                borderColor: "#e2e8f0",
                                "&:hover": {
                                  borderColor: "#667eea",
                                  bgcolor: "#f5f7ff",
                                  transform: "translateY(-1px)",
                                  boxShadow: "0 4px 12px rgba(102, 126, 234, 0.12)",
                                },
                              }}
                            >
                              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}>
                                <Chip
                                  size="small"
                                  icon={<CalendarIcon sx={{ fontSize: 13 }} />}
                                  label={formatDate(fun.date)}
                                  sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 600, fontSize: "0.72rem" }}
                                />
                                {relationship && (
                                  <Chip
                                    size="small"
                                    variant="outlined"
                                    label={relationship}
                                    sx={{ fontSize: "0.7rem" }}
                                  />
                                )}
                              </Box>
                              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#0f172a", mb: 0.5 }}>
                                {deceasedName || memberName}
                              </Typography>
                              <Typography variant="caption" display="block" color="text.secondary">
                                {memberId ? `#${memberId} - ` : ""}
                                {memberName}
                              </Typography>
                              {area && (
                                <Box sx={{ display: "flex", alignItems: "center", gap: 0.4, mt: 0.5 }}>
                                  <LocationIcon sx={{ fontSize: 13, color: "#64748b" }} />
                                  <Typography variant="caption" color="text.secondary">
                                    {area}
                                  </Typography>
                                </Box>
                              )}
                            </Paper>
                          </Grid2>
                        )
                      })}
                    </Grid2>
                  </Box>
                )}
              </>
            )}
          </Paper>
        )}

        {/* Selected Funeral Info & KPI Summary */}
        {selectedFuneral && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1.5,
                }}
              >
                <Box>
                  <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 600 }}>
                    මියගිය පුද්ගලයා
                  </Typography>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: "#0f172a" }}>
                      {getDeceasedName(selectedFuneral)}
                    </Typography>
                    {getDeceasedRelationship(selectedFuneral) && (
                      <Chip
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={getDeceasedRelationship(selectedFuneral)}
                        sx={{ fontWeight: 600 }}
                      />
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  <Chip
                    size="small"
                    icon={<PersonIcon sx={{ fontSize: 16 }} />}
                    label={`${selectedFuneral.member_id?.member_id ? `#${selectedFuneral.member_id.member_id} - ` : ""}${selectedFuneral.member_id?.name || ""}`}
                    sx={{ bgcolor: "#eef2ff", color: "#3730a3", fontWeight: 600 }}
                  />
                  <Chip
                    size="small"
                    icon={<CalendarIcon sx={{ fontSize: 14 }} />}
                    label={formatDate(selectedFuneral.date)}
                    sx={{ bgcolor: "#f1f5f9", color: "#334155", fontWeight: 600 }}
                  />
                  {selectedFuneral.member_id?.area && (
                    <Chip
                      size="small"
                      icon={<LocationIcon sx={{ fontSize: 16 }} />}
                      label={selectedFuneral.member_id.area}
                      sx={{ bgcolor: "#f1f5f9", color: "#334155", fontWeight: 600 }}
                    />
                  )}
                </Box>
              </Box>

              <Divider sx={{ my: 2 }} />

              <Grid2 container spacing={1.5}>
                <Grid2 size={{ xs: 6, sm: 3 }}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                    <Typography variant="caption" sx={{ color: "#166534", fontWeight: 600 }}>
                      එකතු කළ පොල්
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#14532d", lineHeight: 1.2 }}>
                      {Number(grandTotals.totalCoconuts || 0).toLocaleString()}
                    </Typography>
                  </Box>
                </Grid2>
                <Grid2 size={{ xs: 6, sm: 3 }}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#eff6ff", border: "1px solid #bfdbfe" }}>
                    <Typography variant="caption" sx={{ color: "#1d4ed8", fontWeight: 600 }}>
                      එකතු කළ මුදල
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                      රු. {Number(grandTotals.totalCash || 0).toLocaleString()}
                    </Typography>
                  </Box>
                </Grid2>
                <Grid2 size={{ xs: 6, sm: 3 }}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>
                      හිඟ සාමාජිකයන් ගණන
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#1e293b", lineHeight: 1.2 }}>
                      {dataArray.length}
                    </Typography>
                  </Box>
                </Grid2>
                <Grid2 size={{ xs: 6, sm: 3 }}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#fff7ed", border: "1px solid #fed7aa" }}>
                    <Typography variant="caption" sx={{ color: "#c2410c", fontWeight: 600 }}>
                      මුළු හිඟ මුදල
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "#7c2d12", lineHeight: 1.2 }}>
                      රු. {totalExtraDueAmount.toLocaleString()}
                    </Typography>
                  </Box>
                </Grid2>
              </Grid2>
            </CardContent>
          </Card>
        )}

        {/* Section Tabs */}
        {selectedFuneral && (
          <Paper
            elevation={0}
            sx={{ mb: 2.5, borderRadius: 3, border: "1px solid #e2e8f0", overflow: "hidden" }}
          >
            <Tabs
              value={activeTab}
              onChange={(_, v) => {
                setActiveTab(v)
                setError("")
                setSuccess("")
              }}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
            >
              <Tab
                value={0}
                label={`ප්‍රදේශ අනුව එකතු කිරීම (${grandTotals.recordedAreasCount || 0}/${grandTotals.totalAreasCount || allAreas.length})`}
                sx={{ fontWeight: 700, textTransform: "none" }}
              />
              <Tab
                value={1}
                label="සාරාංශය"
                sx={{ fontWeight: 700, textTransform: "none" }}
              />
              <Tab
                value={2}
                label={`අතිරේක ආධාර හිඟ (${dataArray.length})`}
                sx={{ fontWeight: 700, textTransform: "none" }}
              />
            </Tabs>
          </Paper>
        )}

        {/* TAB 0: Area-wise Collection Checklist */}
        {selectedFuneral && activeTab === 0 && (
          <ExtraDonationAreaPanel
            canEdit={canEditExtraDue}
            allAreas={allAreas}
            areaSummaries={areaSummaries}
            selectedArea={selectedArea}
            onSelectArea={handleSelectArea}
            donationAmount={donationAmount}
            defaultDonationAmount={defaultDonationAmount}
            coconutPrice={coconutPrice}
            onRatesChange={handleRatesChange}
            areaRows={areaRows}
            isAreaRecorded={isAreaRecorded}
            loadingCollection={loadingCollection}
            savingArea={savingArea}
            hasAreaChanges={hasAreaChanges}
            onRowChange={handleRowChange}
            onMarkAllDefault={handleMarkAllDefault}
            onSaveArea={handleSaveArea}
            onOpenCameraScanner={() => setCameraScannerOpen(true)}
          />
        )}

        {canEditExtraDue && selectedFuneral && selectedArea && (
          <ExtraDonationCameraScannerModal
            open={cameraScannerOpen}
            onClose={() => setCameraScannerOpen(false)}
            areaName={selectedArea}
            funeralLabel={`${formatDate(selectedFuneral.date)} — ${getDeceasedName(selectedFuneral)}`}
            areaRows={areaRows}
            donationAmount={donationAmount}
            coconutPrice={coconutPrice}
            onApplyCollection={handleApplyScannedCollection}
          />
        )}

        {/* TAB 1: Funeral Collection Summary */}
        {selectedFuneral && activeTab === 1 && (
          <ExtraDonationSummaryPanel
            areaSummaries={areaSummaries}
            grandTotals={grandTotals}
            incomeId={incomeId}
            canEdit={canEditExtraDue}
            onJumpToArea={(areaName) => {
              setActiveTab(0)
              handleSelectArea(areaName)
            }}
          />
        )}

        {/* TAB 2: Existing Extra Dues (Preserved) */}
        {/* Add Extra Due Section */}
        {activeTab === 2 && selectedFuneralId && canEditExtraDue && (
          <Card elevation={0} sx={{ mb: 3, borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Typography
                variant="subtitle1"
                sx={{
                  mb: 2,
                  fontWeight: 700,
                  color: "#0f172a",
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                }}
              >
                <AddIcon color="primary" fontSize="small" />
                අතිරේක ආධාර හිඟ මුදල් ඇතුළත් කරන්න
              </Typography>

              <Box component="form" onSubmit={handleNext}>
                <Grid2 container spacing={2} alignItems="center">
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      inputRef={inputRef}
                      label="සාමාජික අංකය"
                      variant="outlined"
                      type="number"
                      value={dueMemberId}
                      onChange={(e) => setDueMemberId(e.target.value)}
                      onWheel={(e) => e.target.blur()}
                      placeholder="උදා: 147"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <PersonIcon fontSize="small" color="action" />
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid2>

                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="මුදල (රු.)"
                      variant="outlined"
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      onWheel={(e) => e.target.blur()}
                      placeholder="උදා: 500"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <PaymentIcon fontSize="small" color="action" />
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid2>

                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <Button
                      fullWidth
                      type="submit"
                      variant="contained"
                      disabled={nextDisabled || loading}
                      startIcon={
                        loading ? (
                          <CircularProgress size={18} color="inherit" />
                        ) : (
                          <AddIcon />
                        )
                      }
                      sx={{
                        height: 40,
                        textTransform: "none",
                        borderRadius: 2,
                        fontWeight: 700,
                      }}
                    >
                      {loading ? "ඇතුළත් කරමින්..." : "ඇතුළත් කරන්න"}
                    </Button>
                  </Grid2>
                </Grid2>
              </Box>
            </CardContent>
          </Card>
        )}

        {/* Loading Dues State */}
        {activeTab === 2 && loadingDues && (
          <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
            <CardContent sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 5, gap: 2 }}>
              <CircularProgress size={32} />
              <Typography color="text.secondary">
                අතිරේක ආධාර හිඟ තොරතුරු ලබා ගනිමින් පවතී...
              </Typography>
            </CardContent>
          </Card>
        )}

        {/* Extra Due Members Table */}
        {activeTab === 2 && !loadingDues && selectedFuneralId && dataArray.length > 0 && (
          <Paper
            elevation={0}
            sx={{
              borderRadius: 3,
              overflow: "hidden",
              border: "1px solid #e2e8f0",
            }}
          >
            <Box
              sx={{
                px: { xs: 2, sm: 2.5 },
                py: 1.5,
                bgcolor: "#f8fafc",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1.5,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <PaymentIcon color="warning" fontSize="small" />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                  අතිරේක ආධාර හිඟ සාමාජිකයන්
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                {searchMemberId.trim()
                  ? `ගැළපෙන: ${filteredDataArray.length} / ${dataArray.length}`
                  : `මුළු සාමාජිකයන්: ${dataArray.length}`}
              </Typography>
            </Box>

            <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Box sx={{ mb: 2 }}>
                <TextField
                  size="small"
                  label="සාමාජික අංකය හෝ නම සොයන්න"
                  placeholder="උදා: 219"
                  value={searchMemberId}
                  onChange={(e) => {
                    const nextVal = e.target.value
                    if (
                      !searchMemberId.trim() &&
                      nextVal.trim() &&
                      tableWrapperRef.current
                    ) {
                      setLockedTableHeight(tableWrapperRef.current.offsetHeight || 0)
                    } else if (!nextVal.trim()) {
                      setLockedTableHeight(0)
                    }
                    setSearchMemberId(nextVal)
                  }}
                  sx={{ minWidth: { xs: "100%", sm: 280 } }}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" color="action" />
                        </InputAdornment>
                      ),
                      endAdornment: searchMemberId ? (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            aria-label="Clear search"
                            onClick={() => {
                              setSearchMemberId("")
                              setLockedTableHeight(0)
                            }}
                          >
                            <ClearIcon fontSize="small" />
                          </IconButton>
                        </InputAdornment>
                      ) : null,
                    },
                  }}
                />
              </Box>

              <Box
                ref={tableWrapperRef}
                sx={{
                  minHeight:
                    searchMemberId.trim() && lockedTableHeight
                      ? `${lockedTableHeight}px`
                      : undefined,
                }}
              >
                {searchMemberId.trim() && filteredDataArray.length === 0 ? (
                  <Alert severity="info">
                    සාමාජික අංකය &ldquo;{searchMemberId.trim()}&rdquo; සඳහා වාර්තා හමු නොවීය
                  </Alert>
                ) : (
                  <StickyHeadTable
                    key={selectedFuneralId || "extra-due"}
                    resetPageKey={searchMemberId.trim()}
                    columnsArray={columnsArray}
                    dataArray={filteredDataArray}
                    headingAlignment={"center"}
                    dataAlignment={"center"}
                    totalRow={false}
                  />
                )}
              </Box>
            </Box>
          </Paper>
        )}

        {/* No Extra Due Records for Selected Funeral */}
        {activeTab === 2 && !loadingDues && selectedDeceased && dataArray.length === 0 && (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 4, sm: 5 },
              textAlign: "center",
              borderRadius: 3,
              border: "1px dashed #cbd5e1",
              bgcolor: "#f8fafc",
            }}
          >
            <FuneralIcon sx={{ fontSize: 48, color: "#94a3b8", mb: 1 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#334155", mb: 0.5 }}>
              අතිරේක ආධාර හිඟ සාමාජිකයන් නොමැත
            </Typography>
            <Typography variant="body2" color="text.secondary">
              මෙම අවමංගල්‍යය සඳහා අතිරේක ආධාර හිඟ සාමාජිකයන් මෙහි පෙන්වනු ඇත
            </Typography>
          </Paper>
        )}
      </Box>

      <Dialog
        open={editDialog.open}
        onClose={closeEditDialog}
        maxWidth="xs"
        fullWidth
      >
        <Box component="form" onSubmit={handleSaveEdit}>
          <DialogTitle>අතිරේක ආධාර හිඟ සටහන සංස්කරණය</DialogTitle>
          <DialogContent dividers>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 0.5 }}>
              {editError && (
                <Alert severity="error" onClose={() => setEditError("")}>
                  {editError}
                </Alert>
              )}
              {editDialog.memberName && (
                <Typography variant="body2" color="text.secondary">
                  වත්මන් සාමාජිකයා: <strong>#{editDialog.originalMemberId} — {editDialog.memberName}</strong>
                </Typography>
              )}
              <TextField
                fullWidth
                size="small"
                type="number"
                label="සාමාජික අංකය"
                value={editDialog.memberId}
                onChange={(e) =>
                  setEditDialog((prev) => ({ ...prev, memberId: e.target.value }))
                }
                onWheel={(e) => e.target.blur()}
                disabled={savingEdit}
                required
              />
              <TextField
                fullWidth
                size="small"
                type="number"
                label="හිඟ මුදල (රු.)"
                value={editDialog.amount}
                onChange={(e) =>
                  setEditDialog((prev) => ({ ...prev, amount: e.target.value }))
                }
                onWheel={(e) => e.target.blur()}
                disabled={savingEdit}
                inputProps={{ min: 1 }}
                required
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={closeEditDialog} disabled={savingEdit}>
              අවලංගු කරන්න
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={savingEdit || !isEditValid || !hasEditChanges}
              startIcon={
                savingEdit ? <CircularProgress size={16} color="inherit" /> : null
              }
            >
              {savingEdit ? "සුරකිමින්..." : "සුරකින්න"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={deleteDialog.open}
        title="අතිරේක ආධාර හිඟ සටහන ඉවත් කිරීම"
        message={`සාමාජික #${deleteDialog.memberId}${deleteDialog.memberName ? ` (${deleteDialog.memberName})` : ""} ගේ${deleteDialog.amount !== "" ? ` රු. ${Number(deleteDialog.amount).toLocaleString()}` : ""} අතිරේක ආධාර හිඟ සටහන ඉවත් කරන්නද?`}
        details="මෙම සටහන ඉවත් කිරීමට අවශ්‍ය බව තහවුරු කරන්න."
        loading={deletingFine}
        onClose={() =>
          setDeleteDialog({
            open: false,
            fineId: null,
            memberId: null,
            memberName: "",
            amount: "",
          })
        }
        onConfirm={handleConfirmDelete}
      />
    </Layout>
  )
}
