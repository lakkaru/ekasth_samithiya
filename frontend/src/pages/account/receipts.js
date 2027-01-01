import React, { useEffect, useState, useRef, useCallback, useMemo } from "react"
import { navigate } from "gatsby"
import loadable from "@loadable/component"
import dayjs from "dayjs"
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
  InputAdornment,
  InputLabel,
  LinearProgress,
  ListSubheader,
  MenuItem,
  Paper,
  Select,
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
  CameraAlt as CameraAltIcon,
  Clear as ClearIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  People as PeopleIcon,
  Print as PrintIcon,
  ReceiptLong as ReceiptIcon,
  Search as SearchIcon,
  Summarize as SummarizeIcon,
  Visibility as VisibilityIcon,
  WarningAmber as WarningIcon,
} from "@mui/icons-material"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"

import Layout from "../../components/layout"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import TreasurerCollectionScannerModal from "../../components/account/TreasurerCollectionScannerModal"
import api from "../../utils/api"
import { groupByYear } from "../../utils/groupByYear"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const fmtRs = (value) => {
  const num = Number(value || 0)
  return `රු. ${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

const fmtAmount = (value) => {
  const num = Number(value || 0)
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default function Receipts() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [memberId, setMemberId] = useState("")
  const [memberData, setMemberData] = useState()
  const [loadingMemberDue, setLoadingMemberDue] = useState(false)
  const [memberDueError, setMemberDueError] = useState("")
  const [membershipPayment, setMembershipPayment] = useState("")
  const [finePayment, setFinePayment] = useState("")
  const [paymentDate, setPaymentDate] = useState(dayjs())
  const [saveError, setSaveError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")
  const [editDialog, setEditDialog] = useState({
    open: false,
    originalDate: "",
    date: "",
    memberId: null,
    member_Id: null,
    memberName: "",
    initialMem: "",
    initialFine: "",
    memPayment: "",
    finePayment: "",
  })
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState("")
  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    date: "",
    memberId: null,
    memberLabel: "",
    totalAmount: "",
  })
  const [savingData, setSavingData] = useState(false)
  const [payments, setPayments] = useState([])
  const [loadingPayments, setLoadingPayments] = useState(false)
  const [fetchError, setFetchError] = useState("")
  const [deletingId, setDeletingId] = useState(null)
  const [dateSwitchWarning, setDateSwitchWarning] = useState("")
  const [searchMemberId, setSearchMemberId] = useState("")
  const [receiptDates, setReceiptDates] = useState([])
  const [loadingDates, setLoadingDates] = useState(false)
  const [searchMode, setSearchMode] = useState("date") // "date" | "all"
  const [memberSearchResult, setMemberSearchResult] = useState(null)
  const [loadingMemberSearch, setLoadingMemberSearch] = useState(false)
  const [memberSearchError, setMemberSearchError] = useState("")
  const [lastSearchedMemberId, setLastSearchedMemberId] = useState("")
  const [lockedTableHeight, setLockedTableHeight] = useState(0)
  const [scannerOpen, setScannerOpen] = useState(false)

  const inputRef = useRef(null)
  const memInputRef = useRef(null)
  const fineInputRef = useRef(null)
  const tableWrapperRef = useRef(null)
  const paymentsCacheRef = useRef(new Map())
  const activeDateKeyRef = useRef(dayjs().format("YYYY-MM-DD"))
  const activeAbortRef = useRef(null)
  const initialDateSelectedRef = useRef(false)

  const selectedDateKey =
    paymentDate && paymentDate.isValid() ? paymentDate.format("YYYY-MM-DD") : ""

  const isTreasurer = roles.includes("treasurer")

  const groupedReceiptDates = useMemo(
    () => groupByYear(receiptDates, item => item?.date),
    [receiptDates]
  )

  const receiptDateKeysSet = useMemo(
    () => new Set(receiptDates.map(d => d.date)),
    [receiptDates]
  )

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (
      !isAuthenticated ||
      (!roles.includes("treasurer") &&
        !roles.includes("auditor") &&
        !roles.includes("chairman") &&
        !roles.includes("super-admin") &&
        !roles.includes("secretary") &&
        !roles.includes("vice-chairman"))
    ) {
      navigate("/login/user-login")
    }
  }

  const fetchPaymentsForDate = useCallback(
    async (dateObj, { useCache = true } = {}) => {
      if (!dateObj || !dateObj.isValid()) return

      const dateKey = dateObj.format("YYYY-MM-DD")

      if (activeAbortRef.current) {
        activeAbortRef.current.abort()
      }
      const controller = new AbortController()
      activeAbortRef.current = controller
      activeDateKeyRef.current = dateKey

      setFetchError("")

      if (useCache && paymentsCacheRef.current.has(dateKey)) {
        setPayments(paymentsCacheRef.current.get(dateKey))
      } else {
        setPayments([])
      }
      setLoadingPayments(true)

      try {
        const response = await api.get(
          `${baseUrl}/account/receipts?date=${dateKey}`,
          { signal: controller.signal }
        )
        if (activeDateKeyRef.current !== dateKey) return

        const rows = Array.isArray(response.data) ? response.data : []
        paymentsCacheRef.current.set(dateKey, rows)
        setPayments(rows)
      } catch (error) {
        if (error?.name === "CanceledError" || error?.code === "ERR_CANCELED") {
          return
        }
        if (activeDateKeyRef.current === dateKey) {
          console.error("Error fetching payments:", error)
          setFetchError(
            "ලැබීම් දත්ත ලබා ගැනීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න."
          )
        }
      } finally {
        if (activeDateKeyRef.current === dateKey) {
          setLoadingPayments(false)
        }
      }
    },
    []
  )

  const fetchReceiptDates = useCallback(async () => {
    setLoadingDates(true)
    try {
      const response = await api.get(`${baseUrl}/account/receipt-dates`)
      const dates = Array.isArray(response.data?.dates) ? response.data.dates : []
      setReceiptDates(dates)
      return dates
    } catch (error) {
      console.error("Error fetching receipt dates:", error)
      return []
    } finally {
      setLoadingDates(false)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return
    let active = true
    fetchReceiptDates().then(dates => {
      if (!active) return
      if (!isTreasurer && !initialDateSelectedRef.current && dates.length > 0) {
        initialDateSelectedRef.current = true
        setPaymentDate(dayjs(dates[0].date))
      }
    })
    return () => {
      active = false
    }
  }, [isAuthenticated, isTreasurer, fetchReceiptDates])

  useEffect(() => {
    if (!paymentDate || !paymentDate.isValid()) return

    fetchPaymentsForDate(paymentDate, { useCache: true })

    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort()
      }
    }
  }, [paymentDate, fetchPaymentsForDate])

  const searchTerm = searchMemberId.trim()

  const searchReceiptsAcrossAllDates = useCallback(
    async overrideId => {
      const rawId =
        typeof overrideId === "string" || typeof overrideId === "number"
          ? String(overrideId).trim()
          : searchMemberId.trim()
      const parsed = Number(rawId)
      if (!rawId || !Number.isInteger(parsed) || parsed <= 0) {
        setMemberSearchError("කරුණාකර වලංගු සාමාජික අංකයක් ඇතුළත් කරන්න")
        setMemberSearchResult(null)
        return
      }
      setLoadingMemberSearch(true)
      setMemberSearchError("")
      try {
        const response = await api.get(
          `${baseUrl}/account/receipts/by-member?member_id=${encodeURIComponent(
            rawId
          )}`
        )
        setMemberSearchResult(response.data)
        setLastSearchedMemberId(rawId)
      } catch (error) {
        console.error("Error searching member receipts:", error)
        setMemberSearchError(
          "සාමාජික ලැබීම් සෙවීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න."
        )
        setMemberSearchResult(null)
      } finally {
        setLoadingMemberSearch(false)
      }
    },
    [searchMemberId]
  )

  const fetchMemberDue = useCallback(async rawId => {
    const cleaned = String(rawId || "").trim()
    if (!cleaned) {
      setMemberData(undefined)
      setMemberDueError("")
      return null
    }
    setLoadingMemberDue(true)
    setMemberDueError("")
    try {
      const response = await api.get(
        `${baseUrl}/member/due?member_id=${encodeURIComponent(cleaned)}`
      )
      if (response?.data?.member) {
        setMemberData(response.data)
        return response.data
      }
      setMemberData(undefined)
      setMemberDueError(`සාමාජික අංකය "${cleaned}" හමු නොවීය.`)
      return null
    } catch (error) {
      console.error("Axios error: ", error)
      setMemberData(undefined)
      setMemberDueError(`සාමාජික අංකය "${cleaned}" සඳහා තොරතුරු ලබා ගත නොහැක.`)
      return null
    } finally {
      setLoadingMemberDue(false)
    }
  }, [])

  const clearEntryForm = () => {
    setMemberId("")
    setMemberData(undefined)
    setMemberDueError("")
    setMembershipPayment("")
    setFinePayment("")
    setSaveError("")
    setDateSwitchWarning("")
  }

  const handleNext = async () => {
    if (nextDisabled) return
    setSavingData(true)
    setSaveError("")
    try {
      const paymentData = {
        date: paymentDate,
        memberId: memberId,
        member_Id: memberData.member._id,
        name: memberData.member.name || "N/A",
        memPayment: membershipPayment,
        finePayment: finePayment,
      }

      await api.post(`${baseUrl}/account/receipts`, paymentData)

      paymentsCacheRef.current.clear()
      await Promise.all([
        fetchPaymentsForDate(paymentDate, { useCache: false }),
        fetchReceiptDates(),
      ])

      clearEntryForm()
      if (inputRef.current) {
        inputRef.current.focus()
      }
    } catch (error) {
      console.error("Error saving payment:", error)
      setSaveError(
        error.response?.data?.error ||
          error.response?.data?.message ||
          "ලැබීම සුරැකීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න."
      )
    } finally {
      setSavingData(false)
    }
  }

  const handleDelete = async (date, targetMemberId) => {
    const deleteKey = `${date}|${targetMemberId}`
    setDeletingId(deleteKey)
    try {
      await api.delete(
        `${baseUrl}/account/receipts/${encodeURIComponent(date)}/${targetMemberId}`
      )

      paymentsCacheRef.current.clear()
      await Promise.all([
        fetchPaymentsForDate(paymentDate, { useCache: false }),
        fetchReceiptDates(),
      ])
      if (searchMode === "all" && lastSearchedMemberId) {
        await searchReceiptsAcrossAllDates(lastSearchedMemberId)
      }
    } catch (error) {
      console.error("Error deleting payment:", error)
      setFetchError("ලැබීම් රිසිට්පත ඉවත් කිරීමේදී දෝෂයක් ඇති විය.")
    } finally {
      setDeletingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteDialog.date || !deleteDialog.memberId) return
    await handleDelete(deleteDialog.date, deleteDialog.memberId)
    setDeleteDialog({
      open: false,
      date: "",
      memberId: null,
      memberLabel: "",
      totalAmount: "",
    })
  }

  const openEditDialog = ({
    dateVal,
    memberIdNum,
    memberObjectId,
    memberName,
    memAmount,
    fineAmount,
  }) => {
    const dateKey =
      typeof dateVal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())
        ? dateVal.trim()
        : dayjs(dateVal).format("YYYY-MM-DD")
    const memStr = String(Number(memAmount || 0))
    const fineStr = String(Number(fineAmount || 0))
    setEditError("")
    setEditDialog({
      open: true,
      originalDate: dateKey,
      date: dateKey,
      memberId: memberIdNum,
      member_Id: memberObjectId,
      memberName: memberName || "",
      initialMem: memStr,
      initialFine: fineStr,
      memPayment: memStr,
      finePayment: fineStr,
    })
  }

  const closeEditDialog = () => {
    if (savingEdit) return
    setEditError("")
    setEditDialog(prev => ({ ...prev, open: false }))
  }

  const editMemNum = Number(editDialog.memPayment === "" ? 0 : editDialog.memPayment)
  const editFineNum = Number(editDialog.finePayment === "" ? 0 : editDialog.finePayment)
  const editTotalNum =
    (Number.isFinite(editMemNum) ? editMemNum : 0) +
    (Number.isFinite(editFineNum) ? editFineNum : 0)
  const isEditDirty =
    editDialog.date !== editDialog.originalDate ||
    String(editMemNum) !== String(Number(editDialog.initialMem || 0)) ||
    String(editFineNum) !== String(Number(editDialog.initialFine || 0))
  const canSaveEdit =
    editDialog.open &&
    Boolean(editDialog.date) &&
    isEditDirty &&
    Number.isFinite(editMemNum) &&
    Number.isFinite(editFineNum) &&
    editMemNum >= 0 &&
    editFineNum >= 0 &&
    editTotalNum > 0 &&
    !savingEdit

  const handleSaveEdit = async () => {
    if (!canSaveEdit) return
    setSavingEdit(true)
    setEditError("")
    setSuccessMessage("")
    try {
      const res = await api.put(`${baseUrl}/account/receipts`, {
        originalDate: editDialog.originalDate,
        newDate: editDialog.date,
        member_Id: editDialog.member_Id,
        memPayment: editMemNum,
        finePayment: editFineNum,
      })

      paymentsCacheRef.current.clear()
      await Promise.all([
        fetchPaymentsForDate(paymentDate, { useCache: false }),
        fetchReceiptDates(),
      ])
      if (searchMode === "all" && lastSearchedMemberId) {
        await searchReceiptsAcrossAllDates(lastSearchedMemberId)
      }

      setEditDialog(prev => ({ ...prev, open: false }))
      setSuccessMessage(
        res.data?.message || "ලැබීම් රිසිට්පත සාර්ථකව යාවත්කාලීන කරන ලදී."
      )
    } catch (error) {
      console.error("Error updating receipt:", error)
      setEditError(
        error.response?.data?.error ||
          error.response?.data?.message ||
          "ලැබීම් රිසිට්පත යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය."
      )
    } finally {
      setSavingEdit(false)
    }
  }

  const filteredPayments = useMemo(() => {
    if (!searchTerm) return payments
    const lower = searchTerm.toLowerCase()
    return payments
      .filter(p => {
        const idStr = String(p.memberId ?? p.member_Id ?? "").trim()
        const nameStr = String(p.name || "").toLowerCase()
        const origNameStr = String(p.originalName || "").toLowerCase()
        return (
          idStr.includes(searchTerm) ||
          (Number.isNaN(Number(searchTerm)) &&
            (nameStr.includes(lower) || origNameStr.includes(lower)))
        )
      })
      .sort((a, b) => {
        const aExact =
          String(a.memberId ?? a.member_Id ?? "").trim() === searchTerm ? 0 : 1
        const bExact =
          String(b.memberId ?? b.member_Id ?? "").trim() === searchTerm ? 0 : 1
        return aExact - bExact
      })
  }, [payments, searchTerm])

  const dateTotals = useMemo(() => {
    let mem = 0
    let fine = 0
    filteredPayments.forEach(p => {
      mem += parseFloat(p.memPayment || 0)
      fine += parseFloat(p.finePayment || 0)
    })
    return { mem, fine, total: mem + fine }
  }, [filteredPayments])

  const allMemberReceipts = memberSearchResult?.receipts || []
  const allMemberTotals = memberSearchResult?.totals || {
    memPayment: 0,
    finePayment: 0,
    total: 0,
  }

  const kpiStats =
    searchMode === "all" && memberSearchResult?.found
      ? {
          countLabel: "ලැබීම් දින",
          count: allMemberReceipts.length,
          mem: Number(allMemberTotals.memPayment || 0),
          fine: Number(allMemberTotals.finePayment || 0),
          total: Number(allMemberTotals.total || 0),
        }
      : {
          countLabel: searchTerm ? "ගැලපෙන රිසිට්පත්" : "රිසිට්පත් ගණන",
          count: filteredPayments.length,
          mem: dateTotals.mem,
          fine: dateTotals.fine,
          total: dateTotals.total,
        }

  const membershipDue =
    memberData?.totalDue <= 0
      ? Number(memberData?.membershipDue || 0) + Number(memberData?.totalDue || 0)
      : Number(memberData?.membershipDue || 0)
  const totalDue =
    memberData?.totalDue > 0 ? Number(memberData?.totalDue || 0) : 0

  const nextDisabled =
    !memberData ||
    !selectedDateKey ||
    (!finePayment && !membershipPayment) ||
    parseFloat(finePayment || 0) < 0 ||
    parseFloat(membershipPayment || 0) < 0 ||
    savingData ||
    loadingPayments

  const handleDateChange = newDate => {
    if (memberId || membershipPayment || finePayment) {
      const nextLabel =
        newDate && newDate.isValid() ? newDate.format("YYYY/MM/DD") : ""
      setDateSwitchWarning(
        nextLabel
          ? `ඇතුළත් කළ දත්ත තවමත් සුරැකී නැත. දැන් තෝරා ඇති දිනය (${nextLabel}) නිවැරදි දැයි පරීක්ෂා කර සුරකින්න.`
          : "ඇතුළත් කළ දත්ත තවමත් සුරැකී නැත."
      )
    } else {
      setDateSwitchWarning("")
    }
    setLockedTableHeight(0)
    setPaymentDate(newDate)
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
                  flexShrink: 0,
                }}
              >
                <ReceiptIcon sx={{ fontSize: 30, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: "1.2rem", sm: "1.55rem" },
                  }}
                >
                  සාමාජික මුදල් / හිඟ ලැබීම්
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    opacity: 0.9,
                    mt: 0.3,
                    fontSize: { xs: "0.8rem", sm: "0.9rem" },
                  }}
                >
                  සාමාජික ගාස්තු හා දඩ මුදල් ලැබීම් රිසිට්පත් ඇතුළත් කිරීම සහ පරීක්ෂාව
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
              {isTreasurer && (
                <>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<PrintIcon fontSize="small" />}
                    onClick={() => navigate("/account/collection-sheet")}
                    sx={{
                      color: "#fff",
                      borderColor: "rgba(255,255,255,0.55)",
                      textTransform: "none",
                      fontWeight: 600,
                      borderRadius: 2,
                      "&:hover": {
                        borderColor: "#fff",
                        bgcolor: "rgba(255,255,255,0.14)",
                      },
                    }}
                  >
                    එකතු කිරීමේ පත්‍රිකාව
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<CameraAltIcon fontSize="small" />}
                    disabled={!selectedDateKey}
                    onClick={() => setScannerOpen(true)}
                    sx={{
                      bgcolor: "#fff",
                      color: "#4338ca",
                      textTransform: "none",
                      fontWeight: 700,
                      borderRadius: 2,
                      "&:hover": { bgcolor: "#eef2ff" },
                    }}
                  >
                    පත්‍රිකාව ස්කෑන් කරන්න
                  </Button>
                </>
              )}
              {selectedDateKey && searchMode === "date" && (
                <Chip
                  icon={<CalendarIcon sx={{ color: "#fff !important" }} />}
                  label={selectedDateKey.replace(/-/g, "/")}
                  size="small"
                  sx={{
                    bgcolor: "rgba(255,255,255,0.18)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.4)",
                    fontWeight: 600,
                  }}
                />
              )}
              {!isTreasurer && (
                <Chip
                  label="බැලීමට පමණි (Read-only)"
                  size="small"
                  sx={{
                    bgcolor: "rgba(255,255,255,0.18)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.4)",
                    fontWeight: 600,
                  }}
                />
              )}
            </Box>
          </Box>
        </Paper>

        {/* Date Selection Card (First step before KPIs & payment entry) */}
        <Card
          elevation={0}
          sx={{
            mb: 2.5,
            borderRadius: 3,
            border: "1px solid #c7d2fe",
            bgcolor: "#f8fafc",
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 2.25 }, "&:last-child": { pb: { xs: 2, sm: 2.25 } } }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 2,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <CalendarIcon color="primary" fontSize="small" />
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 700, color: "#1e3a8a" }}
                >
                  ලැබීම් දිනය තෝරන්න
                </Typography>
              </Box>

              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  flexWrap: "wrap",
                  width: { xs: "100%", sm: "auto" },
                }}
              >
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <DatePicker
                    label="ලැබීම් දිනය"
                    value={paymentDate}
                    onChange={newDate => {
                      if (searchMode === "all") setSearchMode("date")
                      handleDateChange(newDate)
                    }}
                    format="YYYY/MM/DD"
                    maxDate={dayjs()}
                    slotProps={{
                      textField: {
                        size: "small",
                        sx: { width: { xs: "100%", sm: 185 }, bgcolor: "#fff" },
                      },
                    }}
                  />
                </LocalizationProvider>

                {receiptDates.length > 0 && (
                  <FormControl
                    size="small"
                    sx={{ minWidth: { xs: "100%", sm: 260 }, bgcolor: "#fff" }}
                    disabled={loadingDates}
                  >
                    <InputLabel id="paid-dates-history-label">
                      පසුගිය ලැබීම් දිනය
                    </InputLabel>
                    <Select
                      labelId="paid-dates-history-label"
                      label="පසුගිය ලැබීම් දිනය"
                      value={
                        selectedDateKey && receiptDateKeysSet.has(selectedDateKey)
                          ? selectedDateKey
                          : ""
                      }
                      onChange={e => {
                        if (e.target.value) {
                          setSearchMode("date")
                          handleDateChange(dayjs(e.target.value))
                        }
                      }}
                    >
                      {groupedReceiptDates.flatMap(([year, items]) => [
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
                        ...items.map(item => (
                          <MenuItem key={item.date} value={item.date} sx={{ pl: 3 }}>
                            {item.date.replace(/-/g, "/")} ({item.memberCount} | රු.{" "}
                            {Number(item.totalAmount || 0).toLocaleString()})
                          </MenuItem>
                        )),
                      ])}
                    </Select>
                  </FormControl>
                )}
              </Box>
            </Box>
          </CardContent>
        </Card>

        {dateSwitchWarning && (
          <Alert
            severity="warning"
            onClose={() => setDateSwitchWarning("")}
            sx={{ mb: 2.5, borderRadius: 2 }}
          >
            {dateSwitchWarning}
          </Alert>
        )}

        {/* KPI Summary Cards */}
        <Grid2 container spacing={2} sx={{ mb: 3 }}>
          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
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
              <CardContent sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Avatar
                    sx={{ bgcolor: "#2196f3", width: 42, height: 42, flexShrink: 0 }}
                  >
                    <PeopleIcon fontSize="small" />
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ ...valueTypographySx, color: "#2196f3" }}>
                      {kpiStats.count}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ fontSize: "0.82rem", lineHeight: 1.25 }}
                    >
                      {kpiStats.countLabel}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid2>

          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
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
              <CardContent sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Avatar
                    sx={{ bgcolor: "#16a34a", width: 42, height: 42, flexShrink: 0 }}
                  >
                    <WalletIcon fontSize="small" />
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ ...valueTypographySx, color: "#16a34a" }}>
                      {fmtRs(kpiStats.mem)}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ fontSize: "0.82rem", lineHeight: 1.25 }}
                    >
                      සාමාජික මුදල්
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid2>

          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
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
              <CardContent sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Avatar
                    sx={{ bgcolor: "#ea580c", width: 42, height: 42, flexShrink: 0 }}
                  >
                    <WarningIcon fontSize="small" />
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ ...valueTypographySx, color: "#ea580c" }}>
                      {fmtRs(kpiStats.fine)}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ fontSize: "0.82rem", lineHeight: 1.25 }}
                    >
                      හිඟ / දඩ මුදල්
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid2>

          <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
            <Card
              elevation={0}
              sx={{
                borderRadius: 3,
                border: "1px solid #c7d2fe",
                bgcolor: "#eef2ff",
                height: "100%",
                display: "flex",
                alignItems: "center",
              }}
            >
              <CardContent sx={{ p: 2, width: "100%", "&:last-child": { pb: 2 } }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Avatar
                    sx={{ bgcolor: "#4338ca", width: 42, height: 42, flexShrink: 0 }}
                  >
                    <SummarizeIcon fontSize="small" />
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ ...valueTypographySx, color: "#312e81" }}>
                      {fmtRs(kpiStats.total)}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontSize: "0.82rem", lineHeight: 1.25, color: "#4338ca" }}
                    >
                      මුළු එකතුව
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid2>
        </Grid2>

        {/* Treasurer Entry Card */}
        {isTreasurer && (
          <Card
            elevation={0}
            sx={{
              mb: 3,
              borderRadius: 3,
              border: "1px solid #c7d2fe",
              bgcolor: "#ffffff",
            }}
          >
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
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
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 700, color: "#1e3a8a" }}
                >
                  නව ලැබීමක් ඇතුළත් කරන්න
                </Typography>
                {selectedDateKey && (
                  <Chip
                    size="small"
                    variant="outlined"
                    color="primary"
                    icon={<CalendarIcon />}
                    label={`දිනය: ${selectedDateKey.replace(/-/g, "/")}`}
                    sx={{ fontWeight: 600 }}
                  />
                )}
              </Box>

              <Grid2 container spacing={2} alignItems="center">
                <Grid2 size={{ xs: 12, sm: 6, md: 2.5 }}>
                  <TextField
                    fullWidth
                    size="small"
                    inputRef={inputRef}
                    label="සාමාජික අංකය"
                    placeholder="උදා: 212"
                    type="number"
                    value={memberId}
                    onChange={e => {
                      setMemberId(e.target.value)
                      if (memberDueError) setMemberDueError("")
                    }}
                    onBlur={e => fetchMemberDue(e.target.value)}
                    onFocus={e => e.target.select()}
                    onKeyDown={async e => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        const res = await fetchMemberDue(memberId)
                        if (res?.member && memInputRef.current) {
                          memInputRef.current.focus()
                        }
                      }
                    }}
                  />
                </Grid2>

                <Grid2 size={{ xs: 6, sm: 6, md: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    inputRef={memInputRef}
                    label="සාමාජික මුදල්"
                    placeholder={
                      memberData ? String(Math.max(0, membershipDue) || "") : ""
                    }
                    type="number"
                    value={membershipPayment}
                    onChange={e => setMembershipPayment(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        if (fineInputRef.current) fineInputRef.current.focus()
                      }
                    }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">රු.</InputAdornment>
                      ),
                    }}
                    inputProps={{ min: 0 }}
                  />
                </Grid2>

                <Grid2 size={{ xs: 6, sm: 6, md: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    inputRef={fineInputRef}
                    label="හිඟ මුදල්"
                    placeholder={memberData ? String(totalDue || "") : ""}
                    type="number"
                    value={finePayment}
                    onChange={e => setFinePayment(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter" && !nextDisabled) {
                        e.preventDefault()
                        handleNext()
                      }
                    }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">රු.</InputAdornment>
                      ),
                    }}
                    inputProps={{ min: 0 }}
                  />
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 3.5 }}>
                  <Box sx={{ display: "flex", gap: 1 }}>
                    <Button
                      fullWidth
                      variant="contained"
                      startIcon={
                        savingData ? (
                          <CircularProgress size={16} color="inherit" />
                        ) : (
                          <AddIcon />
                        )
                      }
                      onClick={handleNext}
                      disabled={nextDisabled}
                      sx={{
                        borderRadius: 2,
                        fontWeight: 700,
                        py: 0.9,
                        whiteSpace: "nowrap",
                      }}
                    >
                      සුරකින්න
                    </Button>
                    {(memberId || membershipPayment || finePayment) && (
                      <Tooltip title="හිස් කරන්න">
                        <IconButton
                          color="default"
                          onClick={clearEntryForm}
                          sx={{
                            border: "1px solid #cbd5e1",
                            borderRadius: 2,
                          }}
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                </Grid2>
              </Grid2>

              {/* Live Member Preview */}
              {loadingMemberDue && (
                <Box
                  sx={{
                    mt: 1.5,
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    color: "text.secondary",
                  }}
                >
                  <CircularProgress size={14} />
                  <Typography variant="caption">
                    සාමාජික තොරතුරු ලබා ගනිමින්...
                  </Typography>
                </Box>
              )}

              {memberDueError && !loadingMemberDue && (
                <Alert
                  severity="warning"
                  sx={{ mt: 1.5, py: 0.4, borderRadius: 2 }}
                  onClose={() => setMemberDueError("")}
                >
                  {memberDueError}
                </Alert>
              )}

              {memberData?.member && !loadingMemberDue && (
                <Box
                  sx={{
                    mt: 1.5,
                    px: 1.75,
                    py: 1,
                    borderRadius: 2,
                    bgcolor: "#f0f9ff",
                    border: "1px solid #bae6fd",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.5,
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, color: "#0c4a6e" }}
                    >
                      #{memberData.member.member_id} — {memberData.member.name}
                      {memberData.member.area ? ` (${memberData.member.area})` : ""}
                    </Typography>
                    {memberData.member.isNominalMember && (
                      <Chip
                        label="නාමික"
                        size="small"
                        color="secondary"
                        variant="outlined"
                        sx={{ height: 20, fontSize: "0.7rem", fontWeight: 600, bgcolor: "#fff" }}
                      />
                    )}
                  </Box>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    <Chip
                      size="small"
                      color="success"
                      variant="outlined"
                      clickable={membershipDue > 0}
                      onClick={() => {
                        if (membershipDue > 0) {
                          setMembershipPayment(String(membershipDue))
                        }
                      }}
                      label={`සාමාජික හිඟය: ${fmtRs(Math.max(0, membershipDue))}`}
                      sx={{ fontWeight: 600, bgcolor: "#fff" }}
                    />
                    <Chip
                      size="small"
                      color={totalDue > 0 ? "warning" : "default"}
                      variant="outlined"
                      clickable={totalDue > 0}
                      onClick={() => {
                        if (totalDue > 0) {
                          setFinePayment(String(totalDue))
                        }
                      }}
                      label={`හිඟ / දඩ: ${fmtRs(totalDue)}`}
                      sx={{ fontWeight: 600, bgcolor: "#fff" }}
                    />
                  </Box>
                </Box>
              )}

              {saveError && (
                <Alert
                  severity="error"
                  sx={{ mt: 1.5, borderRadius: 2 }}
                  onClose={() => setSaveError("")}
                >
                  {saveError}
                </Alert>
              )}
            </CardContent>
          </Card>
        )}

        {/* Search & Filter Toolbar */}
        <Card
          elevation={0}
          sx={{
            mb: 2.5,
            borderRadius: 3,
            border: "1px solid #e2e8f0",
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                flexWrap: "wrap",
              }}
            >
              <ToggleButtonGroup
                size="small"
                color="primary"
                exclusive
                value={searchMode}
                onChange={(e, nextMode) => {
                  if (!nextMode) return
                  setSearchMode(nextMode)
                  setMemberSearchError("")
                  setLockedTableHeight(0)
                  if (nextMode === "all") {
                    const trimmed = searchMemberId.trim()
                    const num = Number(trimmed)
                    if (trimmed && Number.isInteger(num) && num > 0) {
                      searchReceiptsAcrossAllDates(trimmed)
                    }
                  }
                }}
              >
                <ToggleButton
                  value="date"
                  sx={{ textTransform: "none", fontWeight: 600, px: 1.75 }}
                >
                  මෙම දිනයේ
                </ToggleButton>
                <ToggleButton
                  value="all"
                  sx={{ textTransform: "none", fontWeight: 600, px: 1.75 }}
                >
                  සියලු දිනවල
                </ToggleButton>
              </ToggleButtonGroup>

              <TextField
                size="small"
                label={
                  searchMode === "all"
                    ? "සාමාජික අංකය (සියලු දින)"
                    : "සාමාජික අංකය සොයන්න"
                }
                placeholder="උදා: 212"
                value={searchMemberId}
                onChange={e => {
                  const nextVal = e.target.value
                  if (
                    searchMode === "date" &&
                    !searchMemberId.trim() &&
                    nextVal.trim() &&
                    tableWrapperRef.current
                  ) {
                    setLockedTableHeight(
                      tableWrapperRef.current.offsetHeight || 0
                    )
                  } else if (!nextVal.trim()) {
                    setLockedTableHeight(0)
                  }
                  setSearchMemberId(nextVal)
                }}
                onKeyDown={e => {
                  if (e.key === "Enter" && searchMode === "all") {
                    searchReceiptsAcrossAllDates()
                  }
                }}
                sx={{ minWidth: { xs: "100%", sm: 240 } }}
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
                            setMemberSearchResult(null)
                            setMemberSearchError("")
                            setLastSearchedMemberId("")
                          }}
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />

              {searchMode === "all" && (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<SearchIcon />}
                  onClick={() => searchReceiptsAcrossAllDates()}
                  disabled={loadingMemberSearch || !searchMemberId.trim()}
                  sx={{ borderRadius: 2, fontWeight: 600, height: 40, px: 2 }}
                >
                  සොයන්න
                </Button>
              )}

              {searchMode === "date" && payments.length > 0 && (
                <Chip
                  size="small"
                  variant="outlined"
                  color={searchTerm ? "primary" : "default"}
                  label={
                    searchTerm
                      ? `ගැලපෙන: ${filteredPayments.length} / ${payments.length}`
                      : `මුළු: ${payments.length}`
                  }
                  sx={{ fontWeight: 600 }}
                />
              )}
            </Box>
          </CardContent>
        </Card>

        {successMessage && (
          <Alert
            severity="success"
            sx={{ mb: 2, borderRadius: 2 }}
            onClose={() => setSuccessMessage("")}
          >
            {successMessage}
          </Alert>
        )}

        {fetchError && (
          <Alert
            severity="error"
            sx={{ mb: 2, borderRadius: 2 }}
            onClose={() => setFetchError("")}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() =>
                  fetchPaymentsForDate(paymentDate, { useCache: false })
                }
              >
                නැවත උත්සාහ කරන්න
              </Button>
            }
          >
            {fetchError}
          </Alert>
        )}

        {/* Receipts Table Section */}
        {searchMode === "all" ? (
          <Box>
            {loadingMemberSearch && (
              <Box sx={{ mb: 2 }}>
                <LinearProgress sx={{ borderRadius: 1 }} />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mt: 0.5 }}
                >
                  සාමාජික ලැබීම් ඉතිහාසය සොයමින් පවතී...
                </Typography>
              </Box>
            )}
            {memberSearchError && (
              <Alert
                severity="error"
                onClose={() => setMemberSearchError("")}
                sx={{ mb: 2, borderRadius: 2 }}
              >
                {memberSearchError}
              </Alert>
            )}
            {!memberSearchResult &&
              !loadingMemberSearch &&
              !memberSearchError && (
                <Paper
                  elevation={0}
                  sx={{
                    p: 4,
                    textAlign: "center",
                    borderRadius: 3,
                    border: "1px dashed #cbd5e1",
                    bgcolor: "#f8fafc",
                  }}
                >
                  <SearchIcon
                    sx={{ fontSize: 40, color: "#94a3b8", mb: 1 }}
                  />
                  <Typography variant="body1" color="text.secondary">
                    සියලු දිනවල ලැබීම් බැලීමට සාමාජික අංකය ඇතුළත් කර &quot;සොයන්න&quot; ඔබන්න.
                  </Typography>
                </Paper>
              )}
            {memberSearchResult &&
              !memberSearchResult.found &&
              !loadingMemberSearch && (
                <Alert severity="info" sx={{ borderRadius: 2 }}>
                  සාමාජික අංකය &quot;{lastSearchedMemberId}&quot; හමු නොවීය.
                </Alert>
              )}
            {memberSearchResult &&
              memberSearchResult.found &&
              !loadingMemberSearch && (
                <Paper
                  elevation={0}
                  sx={{
                    borderRadius: 3,
                    border: "1px solid #e2e8f0",
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{
                      px: 2.5,
                      py: 1.75,
                      bgcolor: "#f8fafc",
                      borderBottom: "1px solid #e2e8f0",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.5,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        #{memberSearchResult.member.member_id} —{" "}
                        {memberSearchResult.member.name}
                      </Typography>
                      {memberSearchResult.member.isNominalMember && (
                        <Chip
                          label="නාමික"
                          size="small"
                          color="secondary"
                          variant="outlined"
                          sx={{ height: 20, fontSize: "0.7rem", fontWeight: 600 }}
                        />
                      )}
                    </Box>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={`ලැබීම් දින: ${allMemberReceipts.length}`}
                        sx={{ fontWeight: 600 }}
                      />
                      <Chip
                        size="small"
                        color="primary"
                        label={`මුළු එකතුව: ${fmtRs(allMemberTotals.total)}`}
                        sx={{ fontWeight: 600 }}
                      />
                    </Box>
                  </Box>

                  {allMemberReceipts.length === 0 ? (
                    <Box sx={{ p: 4, textAlign: "center" }}>
                      <Typography variant="body1" color="text.secondary">
                        මෙම සාමාජිකයා සඳහා ලැබීම් වාර්තා හමු නොවීය.
                      </Typography>
                    </Box>
                  ) : (
                    <TableContainer sx={{ maxHeight: "65vh" }}>
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 700, py: 1.5, bgcolor: "#f1f5f9" }}>
                              ලැබුණු දිනය
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{ fontWeight: 700, py: 1.5, bgcolor: "#f1f5f9" }}
                            >
                              සාමාජික මුදල්
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{ fontWeight: 700, py: 1.5, bgcolor: "#f1f5f9" }}
                            >
                              හිඟ මුදල්
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{ fontWeight: 700, py: 1.5, bgcolor: "#f1f5f9" }}
                            >
                              එකතුව
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{ fontWeight: 700, py: 1.5, bgcolor: "#f1f5f9" }}
                            >
                              ක්‍රියා
                            </TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {allMemberReceipts.map(r => {
                              const delKey = `${r.dateKey}|${r.member_Id}`
                              return (
                                <TableRow
                                  key={delKey}
                                  hover
                                  sx={{ "&:last-child td": { borderBottom: 0 } }}
                                >
                                  <TableCell sx={{ fontWeight: 600 }}>
                                    {(r.dateKey || "").replace(/-/g, "/")}
                                  </TableCell>
                                  <TableCell align="right">
                                    {fmtAmount(r.memPayment)}
                                  </TableCell>
                                  <TableCell align="right">
                                    {fmtAmount(r.finePayment)}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    sx={{ fontWeight: 700, color: "#1e3a8a" }}
                                  >
                                    {fmtAmount(r.totPayment)}
                                  </TableCell>
                                  <TableCell align="right">
                                    <Box
                                      sx={{
                                        display: "flex",
                                        gap: 1,
                                        justifyContent: "flex-end",
                                        flexWrap: "wrap",
                                      }}
                                    >
                                      <Button
                                        size="small"
                                        variant="outlined"
                                        startIcon={<VisibilityIcon />}
                                        onClick={() => {
                                          setSearchMode("date")
                                          setSearchMemberId("")
                                          setPaymentDate(dayjs(r.dateKey))
                                        }}
                                        sx={{
                                          borderRadius: 1.5,
                                          textTransform: "none",
                                        }}
                                      >
                                        දිනය බලන්න
                                      </Button>
                                      {isTreasurer && (
                                        <>
                                          <Button
                                            size="small"
                                            variant="outlined"
                                            color="primary"
                                            startIcon={<EditIcon />}
                                            disabled={
                                              loadingMemberSearch ||
                                              savingData ||
                                              deletingId === delKey
                                            }
                                            onClick={() =>
                                              openEditDialog({
                                                dateVal: r.dateKey,
                                                memberIdNum:
                                                  memberSearchResult?.member
                                                    ?.member_id ?? r.memberId,
                                                memberObjectId: r.member_Id,
                                                memberName:
                                                  memberSearchResult?.member
                                                    ?.name || r.name,
                                                memAmount: r.memPayment,
                                                fineAmount: r.finePayment,
                                              })
                                            }
                                            sx={{
                                              borderRadius: 1.5,
                                              textTransform: "none",
                                              whiteSpace: "nowrap",
                                            }}
                                          >
                                            සංස්කරණය
                                          </Button>
                                          <Button
                                            size="small"
                                            variant="outlined"
                                            color="error"
                                            startIcon={<DeleteIcon />}
                                            disabled={
                                              loadingMemberSearch ||
                                              savingData ||
                                              deletingId === delKey
                                            }
                                            onClick={() =>
                                              setDeleteDialog({
                                                open: true,
                                                date: r.dateKey,
                                                memberId: r.member_Id,
                                                memberLabel: `#${r.member_Id}${
                                                  memberSearchResult?.member?.name
                                                    ? ` - ${memberSearchResult.member.name}`
                                                    : ""
                                                }`,
                                                totalAmount: fmtAmount(r.totPayment),
                                              })
                                            }
                                            sx={{
                                              borderRadius: 1.5,
                                              textTransform: "none",
                                            }}
                                          >
                                            {deletingId === delKey
                                              ? "ඉවත් වෙමින්..."
                                              : "ඉවත් කරන්න"}
                                          </Button>
                                        </>
                                      )}
                                    </Box>
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                            <TableRow
                              sx={{
                                bgcolor: "#eef2ff",
                                "& td": {
                                  position: "sticky",
                                  bottom: 0,
                                  bgcolor: "#eef2ff",
                                  borderTop: "2px solid #c7d2fe",
                                  zIndex: 2,
                                },
                              }}
                            >
                              <TableCell
                                sx={{ fontWeight: 700, color: "#1e3a8a", py: 1.5 }}
                              >
                                එකතුව
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{ fontWeight: 700, color: "#1e3a8a" }}
                              >
                                {fmtAmount(allMemberTotals.memPayment)}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{ fontWeight: 700, color: "#1e3a8a" }}
                              >
                                {fmtAmount(allMemberTotals.finePayment)}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{ fontWeight: 800, color: "#1e3a8a" }}
                              >
                                {fmtAmount(allMemberTotals.total)}
                              </TableCell>
                              <TableCell />
                            </TableRow>
                          </TableBody>
                        </Table>
                      </TableContainer>
                  )}
                </Paper>
              )}
          </Box>
        ) : (
          <Box
            ref={tableWrapperRef}
            sx={{
              minHeight:
                searchTerm && lockedTableHeight
                  ? `${lockedTableHeight}px`
                  : undefined,
            }}
          >
            {loadingPayments && (
              <Box sx={{ mb: 1.5 }}>
                <LinearProgress sx={{ borderRadius: 1 }} />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mt: 0.5 }}
                >
                  {selectedDateKey
                    ? `${selectedDateKey.replace(/-/g, "/")} දිනයේ ලැබීම් පූරණය වෙමින් පවතී...`
                    : "ලැබීම් පූරණය වෙමින් පවතී..."}
                </Typography>
              </Box>
            )}

            {searchTerm && filteredPayments.length === 0 && !loadingPayments ? (
              <Alert
                severity="info"
                sx={{ borderRadius: 2 }}
                action={
                  /^\d+$/.test(searchTerm) ? (
                    <Button
                      color="inherit"
                      size="small"
                      onClick={() => {
                        setSearchMode("all")
                        setLockedTableHeight(0)
                        searchReceiptsAcrossAllDates(searchTerm)
                      }}
                    >
                      සියලු දිනවල සොයන්න
                    </Button>
                  ) : null
                }
              >
                සාමාජික අංකය &quot;{searchTerm}&quot; සඳහා මෙම දිනයේ ලැබීම් වාර්තා හමු නොවීය.
              </Alert>
            ) : filteredPayments.length === 0 && !loadingPayments ? (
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
                <ReceiptIcon sx={{ fontSize: 44, color: "#94a3b8", mb: 1 }} />
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 600, color: "#475569" }}
                >
                  {selectedDateKey
                    ? `${selectedDateKey.replace(/-/g, "/")} දින සඳහා ලැබීම් රිසිට්පත් නොමැත`
                    : "ලැබීම් රිසිට්පත් නොමැත"}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5 }}
                >
                  {isTreasurer
                    ? "ඉහත පෝරමයෙන් නව ලැබීමක් ඇතුළත් කරන්න හෝ වෙනත් දිනයක් තෝරන්න."
                    : "වෙනත් දිනයක් තෝරා ලැබීම් රිසිට්පත් පරීක්ෂා කරන්න."}
                </Typography>
              </Paper>
            ) : (
              filteredPayments.length > 0 && (
                <Paper
                  elevation={0}
                  sx={{
                    borderRadius: 3,
                    border: "1px solid #e2e8f0",
                    overflow: "hidden",
                  }}
                >
                  <TableContainer sx={{ maxHeight: "65vh" }}>
                    <Table size="small" stickyHeader sx={{ minWidth: 680 }}>
                      <TableHead>
                        <TableRow>
                          <TableCell
                            sx={{ fontWeight: 700, py: 1.5, width: 120, bgcolor: "#f1f5f9" }}
                          >
                            සාමාජික අංකය
                          </TableCell>
                          <TableCell sx={{ fontWeight: 700, py: 1.5, bgcolor: "#f1f5f9" }}>
                            නම
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, py: 1.5, width: 150, bgcolor: "#f1f5f9" }}
                          >
                            සාමාජික මුදල්
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, py: 1.5, width: 150, bgcolor: "#f1f5f9" }}
                          >
                            හිඟ මුදල්
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, py: 1.5, width: 150, bgcolor: "#f1f5f9" }}
                          >
                            එකතුව
                          </TableCell>
                          {isTreasurer && (
                            <TableCell
                              align="right"
                              sx={{ fontWeight: 700, py: 1.5, width: 250, bgcolor: "#f1f5f9" }}
                            >
                              ක්‍රියා
                            </TableCell>
                          )}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filteredPayments.map(payment => {
                          const memVal = parseFloat(payment.memPayment || 0)
                          const fineVal = parseFloat(payment.finePayment || 0)
                          const rowTot = memVal + fineVal
                          const delKey = `${payment.date}|${payment.member_Id}`
                          return (
                            <TableRow
                              key={`${payment.member_Id}-${payment.date}`}
                              hover
                            >
                              <TableCell>
                                <Chip
                                  label={`#${payment.memberId ?? payment.member_Id}`}
                                  size="small"
                                  color="primary"
                                  variant="outlined"
                                  sx={{ fontWeight: 700, height: 24 }}
                                />
                              </TableCell>
                              <TableCell sx={{ fontWeight: 500 }}>
                                <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                                  <span>{payment.name}</span>
                                  {payment.isNominalMember && (
                                    <Chip
                                      label="නාමික"
                                      size="small"
                                      color="secondary"
                                      variant="outlined"
                                      sx={{ height: 20, fontSize: "0.7rem", fontWeight: 600 }}
                                    />
                                  )}
                                </Box>
                              </TableCell>
                              <TableCell align="right">
                                {fmtAmount(memVal)}
                              </TableCell>
                              <TableCell align="right">
                                {fmtAmount(fineVal)}
                              </TableCell>
                              <TableCell
                                align="right"
                                sx={{ fontWeight: 700, color: "#1e3a8a" }}
                              >
                                {fmtAmount(rowTot)}
                              </TableCell>
                              {isTreasurer && (
                                <TableCell align="right">
                                  <Box
                                    sx={{
                                      display: "flex",
                                      gap: 1,
                                      justifyContent: "flex-end",
                                      flexWrap: "nowrap",
                                    }}
                                  >
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      color="primary"
                                      startIcon={<EditIcon />}
                                      disabled={
                                        loadingPayments ||
                                        savingData ||
                                        deletingId === delKey
                                      }
                                      onClick={() =>
                                        openEditDialog({
                                          dateVal: payment.date,
                                          memberIdNum: payment.memberId,
                                          memberObjectId: payment.member_Id,
                                          memberName: payment.name,
                                          memAmount: memVal,
                                          fineAmount: fineVal,
                                        })
                                      }
                                      sx={{
                                        borderRadius: 1.5,
                                        textTransform: "none",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      සංස්කරණය
                                    </Button>
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      color="error"
                                      startIcon={<DeleteIcon />}
                                      disabled={
                                        loadingPayments ||
                                        savingData ||
                                        deletingId === delKey
                                      }
                                      onClick={() =>
                                        setDeleteDialog({
                                          open: true,
                                          date: payment.date,
                                          memberId: payment.member_Id,
                                          memberLabel: `#${
                                            payment.memberId ?? payment.member_Id
                                          }${payment.name ? ` - ${payment.name}` : ""}`,
                                          totalAmount: fmtAmount(rowTot),
                                        })
                                      }
                                      sx={{
                                        borderRadius: 1.5,
                                        textTransform: "none",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {deletingId === delKey
                                        ? "ඉවත් වෙමින්..."
                                        : "ඉවත් කරන්න"}
                                    </Button>
                                  </Box>
                                </TableCell>
                              )}
                            </TableRow>
                          )
                        })}
                        <TableRow
                          sx={{
                            bgcolor: "#eef2ff",
                            "& td": {
                              position: "sticky",
                              bottom: 0,
                              bgcolor: "#eef2ff",
                              borderTop: "2px solid #c7d2fe",
                              zIndex: 2,
                            },
                          }}
                        >
                          <TableCell />
                          <TableCell
                            sx={{ fontWeight: 700, color: "#1e3a8a", py: 1.5 }}
                          >
                            එකතුව
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, color: "#1e3a8a" }}
                          >
                            {fmtAmount(dateTotals.mem)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 700, color: "#1e3a8a" }}
                          >
                            {fmtAmount(dateTotals.fine)}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 800, color: "#1e3a8a" }}
                          >
                            {fmtAmount(dateTotals.total)}
                          </TableCell>
                          {isTreasurer && <TableCell />}
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
              )
            )}
          </Box>
        )}
      </Box>

      <Dialog
        open={editDialog.open}
        onClose={closeEditDialog}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          ලැබීම් රිසිට්පත සංස්කරණය
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 0.5 }}>
            <Box
              sx={{
                p: 1.25,
                borderRadius: 1.5,
                bgcolor: "#f0f9ff",
                border: "1px solid #bae6fd",
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 700, color: "#0c4a6e" }}>
                #{editDialog.memberId ?? editDialog.member_Id} —{" "}
                {editDialog.memberName}
              </Typography>
            </Box>

            <TextField
              fullWidth
              size="small"
              type="date"
              label="ලැබුණු දිනය"
              value={editDialog.date}
              onChange={e =>
                setEditDialog(prev => ({ ...prev, date: e.target.value }))
              }
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: dayjs().format("YYYY-MM-DD") }}
              disabled={savingEdit}
            />

            <TextField
              fullWidth
              size="small"
              type="number"
              label="සාමාජික මුදල්"
              value={editDialog.memPayment}
              onChange={e =>
                setEditDialog(prev => ({ ...prev, memPayment: e.target.value }))
              }
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">රු.</InputAdornment>
                ),
              }}
              inputProps={{ min: 0 }}
              disabled={savingEdit}
            />

            <TextField
              fullWidth
              size="small"
              type="number"
              label="හිඟ මුදල්"
              value={editDialog.finePayment}
              onChange={e =>
                setEditDialog(prev => ({ ...prev, finePayment: e.target.value }))
              }
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">රු.</InputAdornment>
                ),
              }}
              inputProps={{ min: 0 }}
              disabled={savingEdit}
            />

            <Box
              sx={{
                p: 1.25,
                borderRadius: 1.5,
                bgcolor: "#eef2ff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 700, color: "#312e81" }}>
                නව එකතුව:
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: "#312e81" }}>
                {fmtRs(editTotalNum)}
              </Typography>
            </Box>

            {editError && (
              <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                {editError}
              </Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={closeEditDialog} disabled={savingEdit}>
            අවලංගු කරන්න
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveEdit}
            disabled={!canSaveEdit}
            startIcon={
              savingEdit ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <EditIcon />
              )
            }
          >
            යාවත්කාලීන කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteDialog.open}
        title="ලැබීම් රිසිට්පත ඉවත් කිරීම"
        message={`${deleteDialog.memberLabel} සඳහා ${String(
          deleteDialog.date || ""
        ).replace(/-/g, "/")} දින ලැබුණු රු. ${
          deleteDialog.totalAmount
        } රිසිට්පත ඉවත් කරන්නද?`}
        details="මෙම ලැබීම් සටහන ඉවත් කළ පසු නැවත ප්‍රතිවර්තනය කළ නොහැක."
        loading={Boolean(deletingId)}
        onClose={() =>
          setDeleteDialog({
            open: false,
            date: "",
            memberId: null,
            memberLabel: "",
            totalAmount: "",
          })
        }
        onConfirm={handleConfirmDelete}
      />

      {isTreasurer && (
        <TreasurerCollectionScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          paymentDate={paymentDate}
          existingPayments={payments}
          onBulkSaved={async (data) => {
            paymentsCacheRef.current.clear()
            await Promise.all([
              fetchPaymentsForDate(paymentDate, { useCache: false }),
              fetchReceiptDates(),
            ])
            setSuccessMessage(
              data?.message || "පත්‍රිකාවෙන් ලබාගත් ලැබීම් සාර්ථකව සුරකින ලදී."
            )
          }}
        />
      )}
    </Layout>
  )
}
