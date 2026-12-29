import React, { useEffect, useState, useRef, useCallback, useMemo } from "react"
import Layout from "../../components/layout"
import StickyHeadTable from "../../components/StickyHeadTable"
import ConfirmDialog from "../../components/common/ConfirmDialog"
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  LinearProgress,
  ListSubheader,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material"
import {
  Search as SearchIcon,
  Clear as ClearIcon,
} from "@mui/icons-material"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { DemoContainer } from "@mui/x-date-pickers/internals/demo"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"
import { navigate } from "gatsby"

import api from "../../utils/api"
import { groupByYear } from "../../utils/groupByYear"
//un authorized access preventing
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL


export default function Receipts() {
  const columnsArray = [
    { id: "memberId", label: "සාමාජික අංකය" },
    { id: "name", label: "නම", minWidth: 250 },
    { id: "memPayment", label: "සාමාජික මුදල්" },
    { id: "finePayment", label: "හිග මුදල්" },
    { id: "totPayment", label: "එකතුව" },
    { id: "delete", label: "" },
  ]
  //un authorized access preventing
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [memberId, setMemberId] = useState("")
  const [memberData, setMemberData] = useState()
  const [membershipPayment, setMembershipPayment] = useState("")
  const [finePayment, setFinePayment] = useState("")
  const [paymentDate, setPaymentDate] = useState(dayjs())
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

  const inputRef = useRef(null)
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

  //un authorized access preventing
  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || (!roles.includes("treasurer") && !roles.includes("auditor") && !roles.includes("chairman"))) {
      navigate("/login/user-login")
    }
  }
  // console.log('logout:', logout)
  // console.log("isAuthenticated:", isAuthenticated)
  // console.log("roles:", roles)
  const fetchPaymentsForDate = useCallback(async (dateObj, { useCache = true } = {}) => {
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
      // Clear stale rows from the previously selected date immediately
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
        setFetchError("ගෙවීම් දත්ත ලබා ගැනීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න.")
      }
    } finally {
      if (activeDateKeyRef.current === dateKey) {
        setLoadingPayments(false)
      }
    }
  }, [])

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

  const searchReceiptsAcrossAllDates = useCallback(async (overrideId) => {
    const rawId = typeof overrideId === "string" || typeof overrideId === "number"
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
        `${baseUrl}/account/receipts/by-member?member_id=${encodeURIComponent(rawId)}`
      )
      setMemberSearchResult(response.data)
      setLastSearchedMemberId(rawId)
    } catch (error) {
      console.error("Error searching member receipts:", error)
      setMemberSearchError("සාමාජික ගෙවීම් සෙවීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න.")
      setMemberSearchResult(null)
    } finally {
      setLoadingMemberSearch(false)
    }
  }, [searchMemberId])

  const getMemberDueId = e => {
    if (e.target.value) {
      api
        .get(`${baseUrl}/member/due?member_id=${e.target.value}`)
        .then(response => {
          // console.log(response?.data)
          setMemberData(response?.data)
        })
        .catch(error => {
          console.error("Axios error: ", error)
        })
    }
  }

  const resetFields = () => {
    setMemberId("")
  }

  const handleNext = async () => {
    setSavingData(true)
    try {
      const paymentData = {
        date: paymentDate,
        memberId: memberId,
        member_Id: memberData.member._id,
        name: memberData.member.name || "N/A",
        memPayment: membershipPayment,
        finePayment: finePayment,
      }

      const response = await api.post(`${baseUrl}/account/receipts`, paymentData)
      
      // Refresh payments list and recorded dates history (bypass cache so newly added payment appears immediately)
      paymentsCacheRef.current.clear()
      await Promise.all([
        fetchPaymentsForDate(paymentDate, { useCache: false }),
        fetchReceiptDates(),
      ])

      // Reset form
      if (inputRef.current) {
        inputRef.current.focus()
      }

      setMemberId("")
      setMemberData()
      setMembershipPayment("")
      setFinePayment("")
      setDateSwitchWarning("")
    } catch (error) {
      console.error("Error saving payment:", error)
    }
    setSavingData(false)
  }

  const handleDelete = async (date, targetMemberId) => {
    const deleteKey = `${date}|${targetMemberId}`
    setDeletingId(deleteKey)
    try {
      await api.delete(`${baseUrl}/account/receipts/${encodeURIComponent(date)}/${targetMemberId}`)
      
      // Clear cache and refresh current date payments & recorded dates history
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

  const searchTerm = searchMemberId.trim()
  const filteredPayments = useMemo(() => {
    if (!searchTerm) return payments
    const lower = searchTerm.toLowerCase()
    return payments
      .filter(p => {
        const idStr = String(p.memberId ?? p.member_Id ?? "").trim()
        const nameStr = String(p.name || "").toLowerCase()
        return idStr.includes(searchTerm) || (Number.isNaN(Number(searchTerm)) && nameStr.includes(lower))
      })
      .sort((a, b) => {
        const aExact = String(a.memberId ?? a.member_Id ?? "").trim() === searchTerm ? 0 : 1
        const bExact = String(b.memberId ?? b.member_Id ?? "").trim() === searchTerm ? 0 : 1
        return aExact - bExact
      })
  }, [payments, searchTerm])

  // Calculate totals from displayed payments
  let totalMemPayment = 0
  let totalFinePayment = 0

  filteredPayments.forEach(payment => {
    totalMemPayment += parseFloat(payment.memPayment || 0)
    totalFinePayment += parseFloat(payment.finePayment || 0)
  })

  const totalsRow = {
    memberId: "",
    name: "එකතුව",
    memPayment: totalMemPayment.toFixed(2),
    finePayment: totalFinePayment.toFixed(2),
    totPayment: (totalMemPayment + totalFinePayment).toFixed(2),
    delete: "",
  }

  let dataArray = [
    ...filteredPayments.map(payment => ({
      ...payment,
      memPayment: parseFloat(payment.memPayment || 0).toFixed(2),
      finePayment: parseFloat(payment.finePayment || 0).toFixed(2),
      totPayment: (
        parseFloat(payment.finePayment || 0) +
        parseFloat(payment.memPayment || 0)
      ).toFixed(2),
      delete: isTreasurer ? (
        <Button
          variant="contained"
          color="error"
          disabled={loadingPayments || savingData || deletingId === `${payment.date}|${payment.member_Id}`}
          onClick={() =>
            setDeleteDialog({
              open: true,
              date: payment.date,
              memberId: payment.member_Id,
              memberLabel: `#${payment.memberId ?? payment.member_Id}${payment.name ? ` - ${payment.name}` : ""}`,
              totalAmount: (
                parseFloat(payment.finePayment || 0) +
                parseFloat(payment.memPayment || 0)
              ).toFixed(2),
            })
          }
        >
          {deletingId === `${payment.date}|${payment.member_Id}` ? "Deleting..." : "Delete"}
        </Button>
      ) : null,
    })),
    ...(filteredPayments.length > 0 || !searchTerm ? [totalsRow] : []),
  ]

  const allMemberColumnsArray = [
    { id: "dateLabel", label: "ගෙවූ දිනය" },
    { id: "memPayment", label: "සාමාජික මුදල්" },
    { id: "finePayment", label: "හිග මුදල්" },
    { id: "totPayment", label: "එකතුව" },
    { id: "actions", label: "" },
  ]

  const allMemberReceipts = memberSearchResult?.receipts || []
  const allMemberTotals = memberSearchResult?.totals || {
    memPayment: 0,
    finePayment: 0,
    total: 0,
  }
  const allMemberDataArray = [
    ...allMemberReceipts.map(r => {
      const delKey = `${r.dateKey}|${r.member_Id}`
      return {
        dateLabel: (r.dateKey || "").replace(/-/g, "/"),
        memPayment: parseFloat(r.memPayment || 0).toFixed(2),
        finePayment: parseFloat(r.finePayment || 0).toFixed(2),
        totPayment: parseFloat(r.totPayment || 0).toFixed(2),
        actions: (
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                setSearchMode("date")
                setSearchMemberId("")
                setPaymentDate(dayjs(r.dateKey))
              }}
            >
              දිනය බලන්න
            </Button>
            {isTreasurer && (
              <Button
                size="small"
                variant="contained"
                color="error"
                disabled={loadingMemberSearch || savingData || deletingId === delKey}
                onClick={() =>
                  setDeleteDialog({
                    open: true,
                    date: r.dateKey,
                    memberId: r.member_Id,
                    memberLabel: `#${r.member_Id}${memberSearchResult?.member?.name ? ` - ${memberSearchResult.member.name}` : ""}`,
                    totalAmount: parseFloat(r.totPayment || 0).toFixed(2),
                  })
                }
              >
                {deletingId === delKey ? "Deleting..." : "Delete"}
              </Button>
            )}
          </Box>
        ),
      }
    }),
    ...(allMemberReceipts.length > 0
      ? [
          {
            dateLabel: "එකතුව",
            memPayment: parseFloat(allMemberTotals.memPayment || 0).toFixed(2),
            finePayment: parseFloat(allMemberTotals.finePayment || 0).toFixed(2),
            totPayment: parseFloat(allMemberTotals.total || 0).toFixed(2),
            actions: "",
          },
        ]
      : []),
  ]

  //calculate membership due if previous due is negative
  const membershipDue=memberData?.totalDue<=0?memberData?.membershipDue+memberData?.totalDue:memberData?.membershipDue;

  //calculate due if total due is negative
  const totalDue=memberData?.totalDue>0?memberData?.totalDue:'0'
  // Calculate dynamic states directly in the render logic
  // const memPayDisabled = !(
  //   memberData?.totalDue === 0 ||
  //   (finePayment && parseFloat(finePayment) >= memberData?.totalDue)
  // )
  console.log('totalDue: ', memberData?.totalDue)
  const nextDisabled =
    !memberData ||
    !selectedDateKey ||
    (!finePayment && !membershipPayment) ||
    parseFloat(finePayment || 0) < 0 ||
    parseFloat(membershipPayment || 0) < 0 ||
    savingData ||
    loadingPayments

  const handleDateChange = (newDate) => {
    if (memberId || membershipPayment || finePayment) {
      const nextLabel = newDate && newDate.isValid() ? newDate.format("YYYY/MM/DD") : ""
      setDateSwitchWarning(
        nextLabel
          ? `ඇතුළත් කළ දත්ත තවමත් සුරැකී නැත. දැන් තෝරා ඇති දිනය (${nextLabel}) නිවැරදි දැයි පරීක්ෂා කර Next ඔබන්න.`
          : "ඇතුළත් කළ දත්ත තවමත් සුරැකී නැත."
      )
    } else {
      setDateSwitchWarning("")
    }
    setLockedTableHeight(0)
    setPaymentDate(newDate)
  }
    

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section>
        {/* Hide payment form for read-only roles (auditor, chairman) */}
        {isTreasurer && (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 3,
            }}
          >
            <TextField
              id="outlined-basic"
              inputRef={inputRef}
              label="සා. අංකය"
              variant="outlined"
              type="number"
              value={memberId}
              onChange={e => setMemberId(e.target.value)}
              onBlur={getMemberDueId}
              onFocus={resetFields}
              sx={{ maxWidth: "120px" }}
            />
            
            <TextField
              id="outlined-basic"
              label="සා. මුදල්"
              placeholder={String(membershipDue || "")}
              variant="outlined"
              type="number"
              value={membershipPayment}
              onChange={e => setMembershipPayment(e.target.value)}
              sx={{ maxWidth: "120px" }}
              // disabled={memPayDisabled}
            />
            <TextField
              id="outlined-basic"
              label="හිග මුදල්"
              placeholder={String(totalDue || "")}
              variant="outlined"
              type="number"
              value={finePayment}
              onChange={e => setFinePayment(e.target.value)}
              sx={{ maxWidth: "120px" }}
            />
            <Button
              variant="contained"
              onClick={handleNext}
              disabled={nextDisabled}
            >
              Next
            </Button>
          </Box>
        )}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 2,
            padding: "10px 0px",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
            <ToggleButtonGroup
              size="small"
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
              <ToggleButton value="date">මෙම දිනයේ</ToggleButton>
              <ToggleButton value="all">සියලු දිනවල</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              size="small"
              label={searchMode === "all" ? "සාමාජික අංකය (සියලු දින)" : "සාමාජික අංකය සොයන්න"}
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
                  setLockedTableHeight(tableWrapperRef.current.offsetHeight || 0)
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
              sx={{ minWidth: { xs: "100%", sm: 220 } }}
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
                onClick={() => searchReceiptsAcrossAllDates()}
                disabled={loadingMemberSearch || !searchMemberId.trim()}
              >
                සොයන්න
              </Button>
            )}
            {searchMode === "date" && payments.length > 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                {searchTerm
                  ? `ගැලපෙන: ${filteredPayments.length} / ${payments.length}`
                  : `මුළු: ${payments.length}`}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
            {receiptDates.length > 0 && (
              <FormControl size="small" sx={{ minWidth: 250 }} disabled={loadingDates}>
                <InputLabel id="paid-dates-history-label">පසුගිය ගෙවීම් දිනය</InputLabel>
                <Select
                  labelId="paid-dates-history-label"
                  label="පසුගිය ගෙවීම් දිනය"
                  value={selectedDateKey && receiptDateKeysSet.has(selectedDateKey) ? selectedDateKey : ""}
                  onChange={e => {
                    if (e.target.value) {
                      setSearchMode("date")
                      handleDateChange(dayjs(e.target.value))
                    }
                  }}
                >
                  {groupedReceiptDates.flatMap(([year, items]) => [
                    <ListSubheader key={`year-${year}`} sx={{ fontWeight: "bold", lineHeight: "32px" }}>
                      {year}
                    </ListSubheader>,
                    ...items.map(item => (
                      <MenuItem key={item.date} value={item.date} sx={{ pl: 3 }}>
                        {item.date.replace(/-/g, "/")} ({item.memberCount} | රු. {Number(item.totalAmount || 0).toLocaleString()})
                      </MenuItem>
                    )),
                  ])}
                </Select>
              </FormControl>
            )}
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DemoContainer components={["DatePicker"]}>
                <DatePicker
                  label={"ගෙවන දිනය"}
                  value={paymentDate}
                  onChange={newDate => {
                    if (searchMode === "all") setSearchMode("date")
                    handleDateChange(newDate)
                  }}
                  format="YYYY/MM/DD"
                  maxDate={dayjs()}
                />
              </DemoContainer>
            </LocalizationProvider>
          </Box>
        </Box>
        {dateSwitchWarning && (
          <Alert severity="warning" onClose={() => setDateSwitchWarning("")} sx={{ mb: 1.5 }}>
            {dateSwitchWarning}
          </Alert>
        )}
        {fetchError && (
          <Alert
            severity="error"
            sx={{ mb: 1.5 }}
            action={
              <Button color="inherit" size="small" onClick={() => fetchPaymentsForDate(paymentDate, { useCache: false })}>
                නැවත උත්සාහ කරන්න
              </Button>
            }
          >
            {fetchError}
          </Alert>
        )}
        <hr />
        {searchMode === "all" ? (
          <>
            {loadingMemberSearch && (
              <Box sx={{ mb: 1.5 }}>
                <LinearProgress />
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                  සාමාජික ගෙවීම් ඉතිහාසය සොයමින් පවතී...
                </Typography>
              </Box>
            )}
            {memberSearchError && (
              <Alert severity="error" onClose={() => setMemberSearchError("")} sx={{ mb: 1.5 }}>
                {memberSearchError}
              </Alert>
            )}
            {!memberSearchResult && !loadingMemberSearch && !memberSearchError && (
              <Alert severity="info">
                සියලු දිනවල ගෙවීම් බැලීමට සාමාජික අංකය ඇතුළත් කර &quot;සොයන්න&quot; ඔබන්න.
              </Alert>
            )}
            {memberSearchResult && !memberSearchResult.found && !loadingMemberSearch && (
              <Alert severity="info">
                සාමාජික අංකය &quot;{lastSearchedMemberId}&quot; හමු නොවීය
              </Alert>
            )}
            {memberSearchResult && memberSearchResult.found && !loadingMemberSearch && (
              <>
                <Box
                  sx={{
                    mb: 2,
                    p: 1.5,
                    borderRadius: 1.5,
                    bgcolor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.5,
                  }}
                >
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    #{memberSearchResult.member.member_id} — {memberSearchResult.member.name}
                  </Typography>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`ගෙවීම් දින: ${allMemberReceipts.length}`}
                    />
                    <Chip
                      size="small"
                      color="primary"
                      label={`මුළු එකතුව: රු. ${Number(allMemberTotals.total || 0).toFixed(2)}`}
                    />
                  </Box>
                </Box>
                {allMemberReceipts.length === 0 ? (
                  <Alert severity="info">මෙම සාමාජිකයා සඳහා ගෙවීම් වාර්තා හමු නොවීය</Alert>
                ) : (
                  <StickyHeadTable
                    key={`all-member-${lastSearchedMemberId}-${allMemberReceipts.length}`}
                    columnsArray={allMemberColumnsArray}
                    dataArray={allMemberDataArray}
                    headingAlignment={"left"}
                    dataAlignment={"left"}
                  />
                )}
              </>
            )}
          </>
        ) : (
          <>
            {loadingPayments && (
              <Box sx={{ mb: 1.5 }}>
                <LinearProgress />
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                  {selectedDateKey
                    ? `${selectedDateKey} දිනයේ ගෙවීම් පූරණය වෙමින් පවතී...`
                    : "ගෙවීම් පූරණය වෙමින් පවතී..."}
                </Typography>
              </Box>
            )}
            <Box
              ref={tableWrapperRef}
              sx={{
                minHeight:
                  searchTerm && lockedTableHeight ? `${lockedTableHeight}px` : undefined,
              }}
            >
              {searchTerm && filteredPayments.length === 0 && !loadingPayments ? (
                <Alert
                  severity="info"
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
                  සාමාජික අංකය &quot;{searchTerm}&quot; සඳහා ගෙවීම් වාර්තා හමු නොවීය
                </Alert>
              ) : (
                <StickyHeadTable
                  key={selectedDateKey || "invalid-date"}
                  resetPageKey={searchTerm}
                  columnsArray={columnsArray}
                  dataArray={dataArray}
                  headingAlignment={"left"}
                  dataAlignment={"left"}
                />
              )}
            </Box>
          </>
        )}
      </section>
      <ConfirmDialog
        open={deleteDialog.open}
        title="ගෙවීම් රිසිට්පත ඉවත් කිරීම"
        message={`${deleteDialog.memberLabel} සඳහා ${String(deleteDialog.date || "").replace(/-/g, "/")} දින ගෙවූ රු. ${deleteDialog.totalAmount} රිසිට්පත ඉවත් කරන්නද?`}
        details="මෙම ගෙවීම් සටහන ඉවත් කළ පසු නැවත ප්‍රතිවර්තනය කළ නොහැක."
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
    </Layout>
  )
}
