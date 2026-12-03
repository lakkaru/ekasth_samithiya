import React, { useEffect, useState, useRef, useCallback } from "react"
import Layout from "../../components/layout"
import StickyHeadTable from "../../components/StickyHeadTable"
import { Alert, Box, Button, LinearProgress, TextField, Typography } from "@mui/material"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { DemoContainer } from "@mui/x-date-pickers/internals/demo"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"
import { navigate } from "gatsby"

import api from "../../utils/api"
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
  const [savingData, setSavingData] = useState(false)
  const [payments, setPayments] = useState([])
  const [loadingPayments, setLoadingPayments] = useState(false)
  const [fetchError, setFetchError] = useState("")
  const [deletingId, setDeletingId] = useState(null)
  const [dateSwitchWarning, setDateSwitchWarning] = useState("")

  const inputRef = useRef(null)
  const paymentsCacheRef = useRef(new Map())
  const activeDateKeyRef = useRef(dayjs().format("YYYY-MM-DD"))
  const activeAbortRef = useRef(null)

  const selectedDateKey =
    paymentDate && paymentDate.isValid() ? paymentDate.format("YYYY-MM-DD") : ""

  const isTreasurer = roles.includes("treasurer")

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

  useEffect(() => {
    if (!paymentDate || !paymentDate.isValid()) return

    fetchPaymentsForDate(paymentDate, { useCache: true })

    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort()
      }
    }
  }, [paymentDate, fetchPaymentsForDate])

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
      
      // Refresh payments list (bypass cache so newly added payment appears immediately)
      await fetchPaymentsForDate(paymentDate, { useCache: false })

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
    setDeletingId(targetMemberId)
    try {
      await api.delete(`${baseUrl}/account/receipts/${date}/${targetMemberId}`)
      
      // Refresh payments list
      await fetchPaymentsForDate(paymentDate, { useCache: false })
    } catch (error) {
      console.error("Error deleting payment:", error)
    } finally {
      setDeletingId(null)
    }
  }

  // Calculate totals from fetched payments
  let totalMemPayment = 0
  let totalFinePayment = 0

  payments.forEach(payment => {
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
    ...payments.map(payment => ({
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
          disabled={loadingPayments || savingData || deletingId === payment.member_Id}
          onClick={() => handleDelete(
            payment.date,
            payment.member_Id
          )}
        >
          {deletingId === payment.member_Id ? "Deleting..." : "Delete"}
        </Button>
      ) : null,
    })),
    totalsRow,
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
            justifyContent: "flex-end",
            gap: 4,
            padding: "10px 0px",
          }}
        >
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DemoContainer components={["DatePicker"]}>
              <DatePicker
                label={"ගෙවන දිනය"}
                value={paymentDate}
                onChange={handleDateChange}
                format="YYYY/MM/DD"
                maxDate={dayjs()}
              />
            </DemoContainer>
          </LocalizationProvider>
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
        <StickyHeadTable
          key={selectedDateKey || "invalid-date"}
          columnsArray={columnsArray}
          dataArray={dataArray}
          headingAlignment={"left"}
          dataAlignment={"left"}
        />
      </section>
    </Layout>
  )
}
