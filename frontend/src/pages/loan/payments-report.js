import React, { useState, useEffect } from "react"
import {
  Box,
  Paper,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Grid2,
  Card,
  CardContent,
  Alert,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Snackbar
} from "@mui/material"
import {
  Print as PrintIcon,
  Download as DownloadIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Cancel as CancelIcon
} from "@mui/icons-material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"
import { navigate } from "gatsby"

import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import api from "../../utils/api"
import { formatLoanDate, LOAN_DATE_FORMAT } from "../../utils/dateFormat"

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function LoanPaymentsReport() {
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [payments, setPayments] = useState([])
  
  // Date range filters
  const [startDate, setStartDate] = useState(dayjs().startOf('month'))
  const [endDate, setEndDate] = useState(dayjs())

  // Edit/Delete functionality
  const [editingPayment, setEditingPayment] = useState(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [paymentToDelete, setPaymentToDelete] = useState(null)
  const [editFormData, setEditFormData] = useState({
    principalAmount: '',
    interestAmount: '',
    penaltyInterestAmount: '',
    paymentDate: dayjs()
  })
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: '',
    severity: 'success'
  })

  // Summary data
  const [summary, setSummary] = useState({
    totalPayments: 0,
    totalAmount: 0,
    totalPrincipal: 0,
    totalInterest: 0,
    totalPenaltyInterest: 0
  })

  const isLoanTreasurer = roles.includes("loan-treasurer")

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (
      !isAuthenticated ||
      (!roles.includes("loan-treasurer") &&
        !roles.includes("auditor") &&
        !roles.includes("chairman") &&
        !roles.includes("super-admin") &&
        !roles.includes("secretary") &&
        !roles.includes("vice-chairman"))
    ) {
      navigate("/login/user-login")
    }
  }

  const fetchPaymentsData = async () => {
    if (!startDate || !endDate) {
      alert("කරුණාකර දින පරාසය තෝරන්න")
      return
    }

    setLoading(true)
    try {
      const response = await api.get(`${baseUrl}/loan/payments-report`, {
        params: {
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString()
        },
        headers: { Authorization: `Bearer ${localStorage.getItem("authToken")}` }
      })

      if (response.data.success) {
        const paymentsData = response.data.payments || []
        setPayments(paymentsData)
        
        // Calculate summary
        const totalAmount = paymentsData.reduce((sum, payment) => sum + payment.amount, 0)
        const totalPrincipal = paymentsData.reduce((sum, payment) => sum + payment.principalAmount, 0)
        const totalInterest = paymentsData.reduce((sum, payment) => sum + payment.interestAmount, 0)
        const totalPenaltyInterest = paymentsData.reduce((sum, payment) => sum + payment.penaltyInterestAmount, 0)

        setSummary({
          totalPayments: paymentsData.length,
          totalAmount,
          totalPrincipal,
          totalInterest,
          totalPenaltyInterest
        })
      }
    } catch (error) {
      console.error("Error fetching payments data:", error)
      alert("ගෙවීම් දත්ත ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('si-LK', {
      style: 'currency',
      currency: 'LKR'
    }).format(amount)
  }

  const formatDate = (date) => {
    return formatLoanDate(date)
  }

  const handlePrint = () => {
    window.print()
  }

  const handleEditPayment = (payment) => {
    setEditingPayment(payment)
    setEditFormData({
      principalAmount: payment.principalAmount,
      interestAmount: payment.interestAmount,
      penaltyInterestAmount: payment.penaltyInterestAmount,
      paymentDate: dayjs(payment.paymentDate)
    })
  }

  const handleSaveEdit = async () => {
    try {
      const principalAmount = parseFloat(editFormData.principalAmount) || 0;
      const interestAmount = parseFloat(editFormData.interestAmount) || 0;
      const penaltyInterestAmount = parseFloat(editFormData.penaltyInterestAmount) || 0;
      const updatedAmount = principalAmount + interestAmount + penaltyInterestAmount;
      
      const response = await api.put(`${baseUrl}/loan/payment/${editingPayment._id}`, {
        principalAmount,
        interestAmount,
        penaltyInterestAmount,
        paymentDate: editFormData.paymentDate.toISOString(),
        amount: updatedAmount
      }, {
        headers: { Authorization: `Bearer ${localStorage.getItem("authToken")}` }
      })

      if (response.data.success) {
        setSnackbar({
          open: true,
          message: 'ගෙවීම සාර්ථකව යාවත්කාලීන කරන ලදී',
          severity: 'success'
        })
        setEditingPayment(null)
        fetchPaymentsData() // Refresh the data
      }
    } catch (error) {
      console.error("Error updating payment:", error)
      setSnackbar({
        open: true,
        message: 'ගෙවීම යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය',
        severity: 'error'
      })
    }
  }

  const handleCancelEdit = () => {
    setEditingPayment(null)
    setEditFormData({
      principalAmount: '',
      interestAmount: '',
      penaltyInterestAmount: '',
      paymentDate: dayjs()
    })
  }

  const handleDeleteClick = (payment) => {
    setPaymentToDelete(payment)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    try {
      const response = await api.delete(`${baseUrl}/loan/payment/${paymentToDelete._id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("authToken")}` }
      })

      if (response.data.success) {
        setSnackbar({
          open: true,
          message: 'ගෙවීම සාර්ථකව ඉවත් කරන ලදී',
          severity: 'success'
        })
        setDeleteDialogOpen(false)
        setPaymentToDelete(null)
        fetchPaymentsData() // Refresh the data
      }
    } catch (error) {
      console.error("Error deleting payment:", error)
      setSnackbar({
        open: true,
        message: 'ගෙවීම ඉවත් කිරීමේදී දෝෂයක් සිදුවිය',
        severity: 'error'
      })
    }
  }

  const handleDeleteCancel = () => {
    setDeleteDialogOpen(false)
    setPaymentToDelete(null)
  }

  const handleSnackbarClose = () => {
    setSnackbar({ ...snackbar, open: false })
  }

  if (!isAuthenticated) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Box sx={{ padding: "20px", textAlign: "center" }}>
          <Typography>පුරනය වන්න...</Typography>
        </Box>
      </Layout>
    )
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section style={{ padding: "0", margin: "0 auto", width: "100%" }} className="loan-payments-report-section">
        <Box sx={{ maxWidth: 1400, mx: "auto", py: 4 }} className="loan-payments-report-container">
          {/* Modern Header */}
          <Paper elevation={4} className="no-print" sx={{ p: 4, borderRadius: 4, mb: 4, background: 'linear-gradient(135deg, #e0eafc 0%, #cfdef3 100%)' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, mb: 2 }}>
              <DownloadIcon sx={{ fontSize: 40, color: '#1976d2' }} />
              <Typography variant="h4" sx={{ fontWeight: 'bold', color: '#1976d2' }}>
                ණය ගෙවීම් වාර්තාව
              </Typography>
            </Box>
            {/* <Typography variant="subtitle1" sx={{ textAlign: 'center', color: '#333', mb: 2 }}>
              සමිතිය සඳහා ණය ගෙවීම් වාර්තාව - වර්තමාන මාසය
            </Typography> */}
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <Grid2 container spacing={2} sx={{ mb: 2 }}>
                <Grid2 xs={12} sm={4}>
                  <DatePicker
                    label="ආරම්භක දිනය"
                    value={startDate}
                    onChange={setStartDate}
                    format={LOAN_DATE_FORMAT}
                    slotProps={{ textField: { fullWidth: true } }}
                  />
                </Grid2>
                <Grid2 xs={12} sm={4}>
                  <DatePicker
                    label="අවසාන දිනය"
                    value={endDate}
                    onChange={setEndDate}
                    format={LOAN_DATE_FORMAT}
                    slotProps={{ textField: { fullWidth: true } }}
                  />
                </Grid2>
                <Grid2 xs={12} sm={2}>
                  <Button
                    variant="contained"
                    onClick={fetchPaymentsData}
                    disabled={loading}
                    sx={{ height: "56px", width: "100%", fontWeight: 'bold', fontSize: '1.1em', borderRadius: 2 }}
                  >
                    {loading ? "සකසමින්..." : "වාර්තාව සකසන්න"}
                  </Button>
                </Grid2>
                <Grid2 xs={12} sm={2}>
                  <Button
                    variant="outlined"
                    startIcon={<PrintIcon />}
                    onClick={handlePrint}
                    disabled={payments.length === 0}
                    sx={{ height: "56px", width: "100%", fontWeight: 'bold', fontSize: '1.1em', borderRadius: 2 }}
                  >
                    මුද්‍රණය කරන්න
                  </Button>
                </Grid2>
              </Grid2>
            </LocalizationProvider>
            {/* Summary Cards */}
            <Grid2 container spacing={2} sx={{ mb: 2 }}>
              <Grid2 xs={12} sm={4}>
                <Card elevation={2} sx={{ bgcolor: '#e3fcec', borderRadius: 3 }}>
                  <CardContent>
                    <Typography variant="subtitle2" sx={{ color: '#388e3c', fontWeight: 'bold' }}>මුළු ගෙවීම්</Typography>
                    <Typography variant="h5" sx={{ color: '#388e3c', fontWeight: 'bold' }}>{formatCurrency(summary.totalAmount)}</Typography>
                  </CardContent>
                </Card>
              </Grid2>
              <Grid2 xs={12} sm={4}>
                <Card elevation={2} sx={{ bgcolor: '#fffde7', borderRadius: 3 }}>
                  <CardContent>
                    <Typography variant="subtitle2" sx={{ color: '#fbc02d', fontWeight: 'bold' }}>මුළු ණය මුදල</Typography>
                    <Typography variant="h5" sx={{ color: '#fbc02d', fontWeight: 'bold' }}>{formatCurrency(summary.totalPrincipal)}</Typography>
                  </CardContent>
                </Card>
              </Grid2>
              <Grid2 xs={12} sm={4}>
                <Card elevation={2} sx={{ bgcolor: '#ffebee', borderRadius: 3 }}>
                  <CardContent>
                    <Typography variant="subtitle2" sx={{ color: '#d32f2f', fontWeight: 'bold' }}>මුළු පොලිය</Typography>
                    <Typography variant="h5" sx={{ color: '#d32f2f', fontWeight: 'bold' }}>{formatCurrency(summary.totalInterest + summary.totalPenaltyInterest)}</Typography>
                  </CardContent>
                </Card>
              </Grid2>
            </Grid2>
          </Paper>
          {/* Print-only Header & Summary */}
          <Box className="print-only print-report-header">
            <Typography variant="h5" sx={{ fontWeight: 'bold', textAlign: 'center', color: '#000' }}>
              එක්සත් අවමංගල්‍යාධාර සමිතිය
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 'bold', textAlign: 'center', color: '#000', mt: 0.5 }}>
              ණය ගෙවීම් වාර්තාව
            </Typography>
            <Typography variant="body2" sx={{ textAlign: 'center', color: '#333', mt: 0.5 }}>
              කාල සීමාව: {startDate ? startDate.format(LOAN_DATE_FORMAT) : "-"} සිට {endDate ? endDate.format(LOAN_DATE_FORMAT) : "-"} දක්වා
            </Typography>
            <Box className="print-summary-bar">
              <span><strong>මුළු ගෙවීම් ගණන:</strong> {summary.totalPayments}</span>
              <span><strong>මුළු ගෙවීම්:</strong> {formatCurrency(summary.totalAmount)}</span>
              <span><strong>මුළු ණය මුදල:</strong> {formatCurrency(summary.totalPrincipal)}</span>
              <span><strong>මුළු පොලිය:</strong> {formatCurrency(summary.totalInterest)}</span>
              <span><strong>මුළු දඩ පොලිය:</strong> {formatCurrency(summary.totalPenaltyInterest)}</span>
            </Box>
          </Box>

          {/* Payments Table Section */}
          <Paper elevation={2} className="print-table-paper" sx={{ p: 3, borderRadius: 3, mb: 4 }}>
            <Typography variant="h5" className="no-print" sx={{ mb: 2, color: '#1976d2', fontWeight: 'bold' }}>
              ගෙවීම් විස්තර
            </Typography>
            {payments.length > 0 ? (
              <Box className="print-table-wrapper" sx={{ width: '100%', overflowX: 'auto', maxWidth: '100vw' }}>
                <TableContainer className="print-table-wrapper" sx={{ minWidth: 600, borderRadius: 2 }}>
                  <Table size="small" className="print-table" sx={{ tableLayout: 'fixed', minWidth: 600 }}>
                    <TableHead>
                      <TableRow sx={{ backgroundColor: "#e3f2fd" }}>
                        <TableCell sx={{ fontWeight: "bold", minWidth: 85, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>දිනය</TableCell>
                        <TableCell sx={{ fontWeight: "bold", minWidth: 60, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>සා. අංකය</TableCell>
                        <TableCell sx={{ fontWeight: "bold", minWidth: 80, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>සාමාජිකයා</TableCell>
                        <TableCell sx={{ fontWeight: "bold", minWidth: 40, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>ණය අංකය</TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", minWidth: 40, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>මුළු මුදල</TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", minWidth: 60, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>ණය මුදල</TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", minWidth: 60, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>පොලිය</TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", minWidth: 60, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }}>දඩ පොලිය</TableCell>
                        {isLoanTreasurer && (
                          <TableCell align="center" sx={{ fontWeight: "bold", minWidth: 60, fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', px: 0.5 }} className="no-print">ක්‍රියා</TableCell>
                        )}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {payments.map((payment, index) => (
                        <TableRow key={index} hover sx={{ transition: 'background 0.2s', '&:hover': { backgroundColor: '#f0f4c3' } }}>
                          <TableCell sx={{ fontSize: '0.75rem', px: 0.5, whiteSpace: 'nowrap' }}>{formatDate(payment.paymentDate)}</TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', px: 0.5 }}>{payment.memberId?.member_id || 'N/A'}</TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', px: 0.5 }}>{payment.memberId?.name || 'N/A'}</TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', px: 0.5 }}>{payment.loanId?.loanNumber || 'N/A'}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: "bold", fontSize: '0.75rem', px: 0.5 }}>
                            {formatCurrency(payment.amount)}
                          </TableCell>
                          <TableCell align="right" sx={{ fontSize: '0.75rem', px: 0.5 }}>
                            {formatCurrency(payment.principalAmount)}
                          </TableCell>
                          <TableCell align="right" sx={{ fontSize: '0.75rem', px: 0.5 }}>
                            {formatCurrency(payment.interestAmount)}
                          </TableCell>
                          <TableCell align="right" sx={{ fontSize: '0.75rem', px: 0.5 }}>
                            {formatCurrency(payment.penaltyInterestAmount)}
                          </TableCell>
                          {isLoanTreasurer && (
                            <TableCell align="center" className="no-print" sx={{ fontSize: '0.75rem', px: 0.5 }}>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => handleEditPayment(payment)}
                                sx={{ marginRight: 1 }}
                              >
                                <EditIcon />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleDeleteClick(payment)}
                              >
                                <DeleteIcon />
                              </IconButton>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                      <TableRow sx={{ backgroundColor: "#f5f5f5", fontWeight: "bold" }}>
                        <TableCell colSpan={4} sx={{ fontWeight: "bold", fontSize: "0.85rem" }}>
                          මුළු එකතුව
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", fontSize: "0.8rem" }}>
                          {formatCurrency(summary.totalAmount)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", fontSize: "0.8rem" }}>
                          {formatCurrency(summary.totalPrincipal)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", fontSize: "0.8rem" }}>
                          {formatCurrency(summary.totalInterest)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: "bold", fontSize: "0.8rem" }}>
                          {formatCurrency(summary.totalPenaltyInterest)}
                        </TableCell>
                        {isLoanTreasurer && <TableCell className="no-print"></TableCell>}
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ) : (
              <Box sx={{ textAlign: "center", py: 6 }}>
                {/* <Typography variant="h6" color="textSecondary">
                  වාර්තාව නිර්මාණය කිරීමට මුල කරන්න
                </Typography> */}
              </Box>
            )}
          </Paper>
          {/* Report Footer for print */}
          <Box sx={{ mt: 6, textAlign: "center" }} className="print-only">
            <Typography variant="body2" color="textSecondary">
              වාර්තාව සකස් කළ දිනය: {dayjs().format(LOAN_DATE_FORMAT)}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              එක්සත් සමිතිය - ණය භාණ්ඩාගාරික වාර්තාව
            </Typography>
          </Box>
        </Box>
      </section>

      {/* Edit Payment Dialog */}
      <Dialog open={editingPayment !== null} onClose={handleCancelEdit} maxWidth="sm" fullWidth>
        <DialogTitle>ගෙවීම සංස්කරණය කරන්න</DialogTitle>
        <DialogContent>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 2 }}>
              <DatePicker
                label="ගෙවීමේ දිනය"
                value={editFormData.paymentDate}
                onChange={(newValue) => setEditFormData({ ...editFormData, paymentDate: newValue })}
                format={LOAN_DATE_FORMAT}
                slotProps={{
                  textField: {
                    fullWidth: true,
                  },
                }}
              />
              <TextField
                fullWidth
                label="ණය මුදල"
                type="number"
                value={editFormData.principalAmount}
                onChange={(e) => {
                  const value = e.target.value;
                  setEditFormData({ 
                    ...editFormData, 
                    principalAmount: value === '' ? '' : parseFloat(value) || 0 
                  });
                }}
              />
              <TextField
                fullWidth
                label="පොලිය"
                type="number"
                value={editFormData.interestAmount}
                onChange={(e) => {
                  const value = e.target.value;
                  setEditFormData({ 
                    ...editFormData, 
                    interestAmount: value === '' ? '' : parseFloat(value) || 0 
                  });
                }}
              />
              <TextField
                fullWidth
                label="දඩ පොලිය"
                type="number"
                value={editFormData.penaltyInterestAmount}
                onChange={(e) => {
                  const value = e.target.value;
                  setEditFormData({ 
                    ...editFormData, 
                    penaltyInterestAmount: value === '' ? '' : parseFloat(value) || 0 
                  });
                }}
              />
              <Typography variant="h6" sx={{ marginTop: 2 }}>
                මුළු මුදල: {formatCurrency(
                  (parseFloat(editFormData.principalAmount) || 0) + 
                  (parseFloat(editFormData.interestAmount) || 0) + 
                  (parseFloat(editFormData.penaltyInterestAmount) || 0)
                )}
              </Typography>
            </Box>
          </LocalizationProvider>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelEdit} startIcon={<CancelIcon />}>
            අවලංගු කරන්න
          </Button>
          <Button
            onClick={handleSaveEdit}
            variant="contained"
            startIcon={<SaveIcon />}
            disabled={
              !editingPayment ||
              !editFormData.paymentDate?.isValid() ||
              !(
                (parseFloat(editFormData.principalAmount) || 0) !==
                  (parseFloat(editingPayment.principalAmount) || 0) ||
                (parseFloat(editFormData.interestAmount) || 0) !==
                  (parseFloat(editingPayment.interestAmount) || 0) ||
                (parseFloat(editFormData.penaltyInterestAmount) || 0) !==
                  (parseFloat(editingPayment.penaltyInterestAmount) || 0) ||
                editFormData.paymentDate.format("YYYY-MM-DD") !==
                  (editingPayment.paymentDate &&
                  dayjs(editingPayment.paymentDate).isValid()
                    ? dayjs(editingPayment.paymentDate).format("YYYY-MM-DD")
                    : "")
              )
            }
          >
            සුරකින්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={handleDeleteCancel}>
        <DialogTitle>ගෙවීම ඉවත් කරන්න</DialogTitle>
        <DialogContent>
          <Typography>
            ඔබට මෙම ගෙවීම ස්ථිරවම ඉවත් කිරීමට අවශ්‍යද?
          </Typography>
          {paymentToDelete && (
            <Box sx={{ marginTop: 2, padding: 2, backgroundColor: "#f5f5f5", borderRadius: 1 }}>
              <Typography><strong>සාමාජිකයා:</strong> {paymentToDelete.memberId?.name}</Typography>
              <Typography><strong>ණය අංකය:</strong> {paymentToDelete.loanId?.loanNumber}</Typography>
              <Typography><strong>මුදල:</strong> {formatCurrency(paymentToDelete.amount)}</Typography>
              <Typography><strong>දිනය:</strong> {formatDate(paymentToDelete.paymentDate)}</Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>
            අවලංගු කරන්න
          </Button>
          <Button onClick={handleDeleteConfirm} variant="contained" color="error" startIcon={<DeleteIcon />}>
            ඉවත් කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={handleSnackbarClose} severity={snackbar.severity}>
          {snackbar.message}
        </Alert>
      </Snackbar>

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }

          header,
          nav,
          footer,
          .site-header,
          .site-nav,
          .MuiAppBar-root,
          .no-print {
            display: none !important;
          }

          .print-only {
            display: block !important;
          }

          body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .loan-payments-report-section,
          .loan-payments-report-container {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
          }

          .print-report-header {
            border-bottom: 2px solid #000;
            padding-bottom: 8px;
            margin-bottom: 12px;
          }

          .print-summary-bar {
            display: flex !important;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 6px 12px;
            margin-top: 8px;
            padding: 6px 8px;
            border: 1px solid #999;
            background: #f5f5f5 !important;
            font-size: 10px;
          }

          .print-table-paper {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
          }

          .print-table-wrapper {
            overflow: visible !important;
            max-width: 100% !important;
            min-width: 0 !important;
            width: 100% !important;
            border-radius: 0 !important;
          }

          .print-table {
            table-layout: auto !important;
            min-width: 0 !important;
            width: 100% !important;
            border-collapse: collapse !important;
          }

          .print-table thead {
            display: table-header-group;
          }

          .print-table tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }

          .print-table th,
          .print-table td {
            border: 1px solid #999 !important;
            padding: 4px 6px !important;
            font-size: 11px !important;
            color: #000 !important;
            white-space: normal !important;
            overflow: visible !important;
            text-overflow: clip !important;
          }

          .print-table thead th {
            background-color: #e8e8e8 !important;
            font-weight: bold !important;
          }
        }

        @media screen {
          .print-only {
            display: none !important;
          }
        }
      `}</style>
    </Layout>
  )
}
