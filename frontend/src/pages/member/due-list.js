import React, { useState, useEffect } from "react"
import {
    Box,
    Button,
    Typography,
    Alert,
    Snackbar,
    Paper,
    CircularProgress,
} from "@mui/material"
import {
    AttachMoney as MoneyIcon,
} from "@mui/icons-material"
import Layout from "../../components/layout"
import StickyHeadTable from "../../components/StickyHeadTable"
import { navigate } from "gatsby"
import api from "../../utils/api"

//un authorized access preventing
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
    import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function DueList() {
    //un authorized access preventing
    const [roles, setRoles] = useState([])
    const [isAuthenticated, setIsAuthenticated] = useState(false)

    const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })
    const [loading, setLoading] = useState(false)
    const [members, setMembers] = useState([])

    const handleAuthStateChange = ({ isAuthenticated, roles }) => {
        setIsAuthenticated(isAuthenticated)
        setRoles(roles)
        const allowedRoles = ["vice-secretary", "treasurer"]
        if (!isAuthenticated || !roles.some(role => allowedRoles.includes(role))) {
            navigate("/login/user-login")
        }
    }

    const handleCloseAlert = () => {
        setAlert({ ...alert, open: false })
    }

    const showAlert = (message, severity = "success") => {
        setAlert({ open: true, message, severity })
    }

    // Fetch all members due on component mount
    useEffect(() => {
        if (isAuthenticated) {
            fetchMembersDue()
        }
    }, [isAuthenticated])

    const fetchMembersDue = async () => {
        setLoading(true)
        try {
            const response = await api.get(`${baseUrl}/member/getAllMembersDue`)

            if (response.data.success) {
                setMembers(response.data.members || [])
                showAlert(`සාමාජිකයන් ${response.data.count} දෙනෙකුගේ විස්තර ලබා ගන්නා ලදී`, "success")
            }
        } catch (error) {
            console.error("Error fetching members due:", error)
            const errorMessage = error.response?.data?.message || "සාමාජික හිඟ විස්තර ලබා ගැනීමේදී දෝෂයක් සිදුවිය"
            showAlert(errorMessage, "error")
            setMembers([])
        } finally {
            setLoading(false)
        }
    }

    // Table columns definition
    const columnsArray = [
        { id: "member_id", label: "සා.අංකය", minWidth: 70 },
        { id: "name", label: "නම", minWidth: 190 },
        { id: "status", label: "තත්ත්වය", minWidth: 95 },
        { id: "membershipDue", label: "සාමාජික හිඟ", minWidth: 120, align: "right" },
        { id: "fineDue", label: "දඩ/පැරණි හිඟ", minWidth: 120, align: "right" },
        { id: "amount", label: "මුළු හිඟ මුදල", minWidth: 130, align: "right" },
        { id: "loanInstallment", label: "ණය වාරිකය", minWidth: 120, align: "right" },
    ]

    // Format currency
    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('si-LK', {
            style: 'currency',
            currency: 'LKR',
            minimumFractionDigits: 2
        }).format(Math.abs(amount) || 0)
    }

    const renderDueCell = (value) => {
        const num = Number(value || 0)
        if (num === 0) {
            return <Box sx={{ color: '#999' }}>-</Box>
        }
        return (
            <Box sx={{ color: num > 0 ? '#d32f2f' : '#2e7d32', fontWeight: 'bold' }}>
                {formatCurrency(num)}
            </Box>
        )
    }

    // Map member data for table display with color coding
    const tableData = members.map(member => {
        const isDue = member.dueWithoutLoan > 0
        const isExtra = member.dueWithoutLoan < 0

        let statusColor = '#666'
        let statusEmoji = '⚪'
        let statusText = 'හිඟ'

        if (isDue) {
            statusColor = '#d32f2f'
            statusEmoji = '🔴'
            statusText = 'හිඟ'
        } else if (isExtra) {
            statusColor = '#2e7d32'
            statusEmoji = '🟢'
            statusText = 'ඉතිරි'
        }

        return {
            member_id: member.member_id,
            name: member.name,
            status: (
                <Box sx={{ color: statusColor, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <span>{statusEmoji}</span>
                    <span>{statusText}</span>
                </Box>
            ),
            membershipDue: renderDueCell(member.membershipDue),
            fineDue: renderDueCell(member.fineDue),
            loanInstallment: member.loanInstallment > 0 ? (
                <Box sx={{ color: '#1976d2', fontWeight: 'bold' }}>
                    {formatCurrency(member.loanInstallment)}
                </Box>
            ) : (
                <Box sx={{ color: '#999' }}>-</Box>
            ),
            amount: (
                <Box sx={{ color: statusColor, fontWeight: 'bold' }}>
                    {formatCurrency(member.dueWithoutLoan)}
                </Box>
            ),
            onClick: () => navigate(`/member/fullDetails?memberId=${member.member_id}`)
        }
    })

    // Calculate summary statistics
    const totalMembershipDue = members.reduce((sum, m) => sum + (m.membershipDue || 0), 0)
    const membershipDueTotal = members
        .filter(m => (m.membershipDue || 0) > 0)
        .reduce((sum, m) => sum + m.membershipDue, 0)
    const membershipExtraTotal = members
        .filter(m => (m.membershipDue || 0) < 0)
        .reduce((sum, m) => sum + Math.abs(m.membershipDue), 0)
    const totalFineDue = members.reduce((sum, m) => sum + (m.fineDue || 0), 0)
    const fineDueTotal = members
        .filter(m => (m.fineDue || 0) > 0)
        .reduce((sum, m) => sum + m.fineDue, 0)
    const fineExtraTotal = members
        .filter(m => (m.fineDue || 0) < 0)
        .reduce((sum, m) => sum + Math.abs(m.fineDue), 0)
    const totalDue = members.filter(m => m.dueWithoutLoan > 0).reduce((sum, m) => sum + m.dueWithoutLoan, 0)
    const totalExtra = members.filter(m => m.dueWithoutLoan < 0).reduce((sum, m) => sum + Math.abs(m.dueWithoutLoan), 0)
    const netDueWithoutLoan = totalDue - totalExtra
    const totalLoanInstallment = members.reduce((sum, m) => sum + (m.loanInstallment || 0), 0)
    const grandTotalDue = totalDue + totalLoanInstallment
    const membersWithLoans = members.filter(m => (m.loanInstallment || 0) > 0).length
    const dueCount = members.filter(m => m.dueWithoutLoan > 0).length
    const extraCount = members.filter(m => m.dueWithoutLoan < 0).length
    const zeroCount = members.filter(m => m.dueWithoutLoan === 0).length

    const renderNetFooterCell = (netValue) => {
        if (netValue === 0) return formatCurrency(0)
        return `${formatCurrency(netValue)} ${netValue > 0 ? "(හිඟ)" : "(ඉතිරි)"}`
    }

    const footerRows = [
        {
            member_id: "",
            name: <Box sx={{ color: "#c62828", fontWeight: "bold" }}>මුළු හිඟ (Due)</Box>,
            status: (
                <Box sx={{ color: "#c62828", fontWeight: "bold", display: "flex", alignItems: "center", gap: 0.5 }}>
                    <span>🔴</span>
                    <span>{dueCount} කි</span>
                </Box>
            ),
            membershipDue: (
                <Box sx={{ color: membershipDueTotal > 0 ? "#c62828" : "#999", fontWeight: "bold" }}>
                    {membershipDueTotal > 0 ? formatCurrency(membershipDueTotal) : "-"}
                </Box>
            ),
            fineDue: (
                <Box sx={{ color: fineDueTotal > 0 ? "#c62828" : "#999", fontWeight: "bold" }}>
                    {fineDueTotal > 0 ? formatCurrency(fineDueTotal) : "-"}
                </Box>
            ),
            amount: (
                <Box sx={{ color: totalDue > 0 ? "#c62828" : "#999", fontWeight: "bold" }}>
                    {totalDue > 0 ? formatCurrency(totalDue) : "-"}
                </Box>
            ),
            loanInstallment: (
                <Box sx={{ color: totalLoanInstallment > 0 ? "#1565c0" : "#999", fontWeight: "bold" }}>
                    {totalLoanInstallment > 0 ? formatCurrency(totalLoanInstallment) : "-"}
                </Box>
            ),
            rowSx: {
                backgroundColor: "#ffebee",
                borderTop: "2px solid #d32f2f",
                "& .MuiTableCell-root": { fontWeight: "bold", fontSize: "0.9rem" },
                "&:hover": { backgroundColor: "#ffcdd2 !important" },
            },
        },
        {
            member_id: "",
            name: <Box sx={{ color: "#2e7d32", fontWeight: "bold" }}>මුළු ඉතිරි (Remaining)</Box>,
            status: (
                <Box sx={{ color: "#2e7d32", fontWeight: "bold", display: "flex", alignItems: "center", gap: 0.5 }}>
                    <span>🟢</span>
                    <span>{extraCount} කි</span>
                </Box>
            ),
            membershipDue: (
                <Box sx={{ color: membershipExtraTotal > 0 ? "#2e7d32" : "#999", fontWeight: "bold" }}>
                    {membershipExtraTotal > 0 ? formatCurrency(membershipExtraTotal) : "-"}
                </Box>
            ),
            fineDue: (
                <Box sx={{ color: fineExtraTotal > 0 ? "#2e7d32" : "#999", fontWeight: "bold" }}>
                    {fineExtraTotal > 0 ? formatCurrency(fineExtraTotal) : "-"}
                </Box>
            ),
            amount: (
                <Box sx={{ color: totalExtra > 0 ? "#2e7d32" : "#999", fontWeight: "bold" }}>
                    {totalExtra > 0 ? formatCurrency(totalExtra) : "-"}
                </Box>
            ),
            loanInstallment: <Box sx={{ color: "#999", fontWeight: "bold" }}>-</Box>,
            rowSx: {
                backgroundColor: "#e8f5e9",
                borderTop: "1px solid #a5d6a7",
                "& .MuiTableCell-root": { fontWeight: "bold", fontSize: "0.9rem" },
                "&:hover": { backgroundColor: "#c8e6c9 !important" },
            },
        },
        {
            isNetTotal: true,
            member_id: "",
            name: "ශුද්ධ එකතුව",
            status: `${members.length} කි`,
            membershipDue: renderNetFooterCell(totalMembershipDue),
            fineDue: renderNetFooterCell(totalFineDue),
            amount: renderNetFooterCell(netDueWithoutLoan),
            loanInstallment: totalLoanInstallment > 0 ? formatCurrency(totalLoanInstallment) : "-",
        },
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
                        maxWidth: "1200px",
                        margin: "20px auto",
                        padding: "20px",
                    }}
                >
                    <Typography
                        variant="h5"
                        sx={{ marginBottom: "20px", textAlign: "center", display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}
                    >
                        <MoneyIcon />
                        සියලු සාමාජික හිඟ/ඉතිරි ලැයිස්තුව
                    </Typography>

                    {/* Summary Section */}
                    <Paper elevation={2} sx={{ padding: "20px", marginBottom: "20px", bgcolor: '#f5f7fa' }}>
                        <Typography variant="h6" sx={{ marginBottom: "15px" }}>
                            සාරාංශය
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                            <Box>
                                <Typography variant="body2" color="text.secondary">මුළු සාමාජිකයන්</Typography>
                                <Typography variant="h6">{members.length} කි</Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">හිඟ ඇති සාමාජිකයන්</Typography>
                                <Typography variant="h6" sx={{ color: '#d32f2f' }}>🔴 {dueCount} කි</Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">ඉතිරි ඇති සාමාජිකයන්</Typography>
                                <Typography variant="h6" sx={{ color: '#2e7d32' }}>🟢 {extraCount} කි</Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">හිඟ නැති සාමාජිකයන්</Typography>
                                <Typography variant="h6">⚪ {zeroCount} කි</Typography>
                            </Box>
                        </Box>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mt: 2, pt: 2, borderTop: '1px solid #ddd' }}>
                            <Box>
                                <Typography variant="body2" color="text.secondary">මුළු සාමාජික හිඟ</Typography>
                                <Typography variant="h6" sx={{ color: '#d32f2f' }}>
                                    {formatCurrency(membershipDueTotal)}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">මුළු දඩ/පැරණි හිඟ</Typography>
                                <Typography variant="h6" sx={{ color: '#d32f2f' }}>
                                    {formatCurrency(fineDueTotal)}
                                </Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">මුළු හිඟ මුදල</Typography>
                                <Typography variant="h6" sx={{ color: '#d32f2f' }}>{formatCurrency(totalDue)}</Typography>
                            </Box>
                            {totalLoanInstallment > 0 && (
                                <Box>
                                    <Typography variant="body2" color="text.secondary">මුළු ණය වාරික ({membersWithLoans} දෙනා)</Typography>
                                    <Typography variant="h6" sx={{ color: '#1976d2' }}>{formatCurrency(totalLoanInstallment)}</Typography>
                                </Box>
                            )}
                            <Box>
                                <Typography variant="body2" color="text.secondary">මුළු අයවිය යුතු එකතුව</Typography>
                                <Typography variant="h6" sx={{ color: '#b71c1c', fontWeight: 'bold' }}>{formatCurrency(grandTotalDue)}</Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">මුළු ඉතිරි මුදල</Typography>
                                <Typography variant="h6" sx={{ color: '#2e7d32' }}>{formatCurrency(totalExtra)}</Typography>
                            </Box>
                        </Box>
                    </Paper>

                    {/* Refresh Button */}
                    <Box sx={{ marginBottom: "20px", display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                            variant="contained"
                            color="primary"
                            onClick={fetchMembersDue}
                            disabled={loading}
                            sx={{ textTransform: "none" }}
                        >
                            {loading ? "යාවත්කාලීන කරමින්..." : "යාවත්කාලීන කරන්න"}
                        </Button>
                    </Box>

                    {/* Results Section */}
                    <Paper elevation={3} sx={{ padding: "20px" }}>
                        <Typography variant="h6" sx={{ marginBottom: "15px" }}>
                            සාමාජික ලැයිස්තුව
                        </Typography>

                        {loading ? (
                            <Box sx={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                                <CircularProgress />
                            </Box>
                        ) : members.length > 0 ? (
                            <StickyHeadTable
                                columnsArray={columnsArray}
                                dataArray={tableData}
                                headingAlignment="left"
                                dataAlignment="left"
                                totalRow={false}
                                footerRows={footerRows}
                                hidePagination={false}
                            />
                        ) : (
                            <Box
                                sx={{
                                    textAlign: "center",
                                    padding: "40px",
                                    color: "text.secondary",
                                }}
                            >
                                <Typography variant="body1">
                                    සාමාජික විස්තර ලබා ගත නොහැකි විය
                                </Typography>
                            </Box>
                        )}
                    </Paper>
                </Box>
            </section>
        </Layout>
    )
}
