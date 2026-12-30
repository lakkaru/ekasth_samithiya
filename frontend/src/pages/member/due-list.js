import React, { useState, useEffect } from "react"
import {
    Box,
    Button,
    Chip,
    Typography,
    Alert,
    Snackbar,
    Paper,
    CircularProgress,
    Tooltip,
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
    const [standingFilter, setStandingFilter] = useState("all")

    const handleAuthStateChange = ({ isAuthenticated, roles }) => {
        setIsAuthenticated(isAuthenticated)
        setRoles(roles)
        const allowedRoles = ["vice-secretary", "treasurer", "chairman", "super-admin", "secretary", "auditor", "vice-chairman"]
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
        { id: "member_id", label: "සා.අංකය", minWidth: 55 },
        { id: "name", label: "නම", minWidth: 160 },
        { id: "status", label: "තත්ත්වය", minWidth: 68 },
        { id: "membershipDue", label: "සාමාජික හිඟ", minWidth: 105, align: "right" },
        { id: "fineDue", label: "දඩ/පැරණි හිඟ", minWidth: 105, align: "right" },
        { id: "amount", label: "මුළු හිඟ මුදල", minWidth: 110, align: "right" },
        { id: "loanInstallment", label: "ණය වාරිකය", minWidth: 105, align: "right" },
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

    const suspendedCount = members.filter(m => m.membershipStanding?.standing === "suspended").length
    const terminatedCount = members.filter(m => m.membershipStanding?.standing === "terminated").length

    const filteredMembers = members.filter((m) => {
        if (standingFilter === "suspended") return m.membershipStanding?.standing === "suspended"
        if (standingFilter === "terminated") return m.membershipStanding?.standing === "terminated"
        return true
    })

    // Map member data for table display with color coding
    const tableData = filteredMembers.map(member => {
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

        const standingObj = member.membershipStanding
        const hasAlertStanding = standingObj && standingObj.standing !== "active"
        const fullReasonsTooltip = hasAlertStanding
            ? (standingObj.reasons || []).map((r) => `• ${r.text}`).join("\n")
            : ""
        const primaryReason = hasAlertStanding ? standingObj.reasons?.[0]?.text : ""

        return {
            member_id: member.member_id,
            name: (
                <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                        <span>{member.name}</span>
                        {hasAlertStanding && (
                            <Tooltip
                                title={<span style={{ whiteSpace: 'pre-line' }}>{fullReasonsTooltip}</span>}
                                arrow
                            >
                                <Chip
                                    size="small"
                                    color={standingObj.isTerminated ? "error" : "warning"}
                                    label={standingObj.isTerminated ? "අහෝසි" : "අත්හිටුවා ඇත"}
                                    sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
                                />
                            </Tooltip>
                        )}
                    </Box>
                    {primaryReason && (
                        <Typography
                            variant="caption"
                            display="block"
                            sx={{
                                color: standingObj.isTerminated ? "#c62828" : "#e65100",
                                fontSize: "0.72rem",
                                lineHeight: 1.25,
                                mt: 0.25,
                            }}
                        >
                            {primaryReason}
                            {(standingObj.reasons || []).length > 1
                                ? ` (+${standingObj.reasons.length - 1})`
                                : ""}
                        </Typography>
                    )}
                </Box>
            ),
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

    // Calculate summary statistics across all members
    const membershipDueTotal = members
        .filter(m => (m.membershipDue || 0) > 0)
        .reduce((sum, m) => sum + m.membershipDue, 0)
    const fineDueTotal = members
        .filter(m => (m.fineDue || 0) > 0)
        .reduce((sum, m) => sum + m.fineDue, 0)
    const totalDue = members.filter(m => m.dueWithoutLoan > 0).reduce((sum, m) => sum + m.dueWithoutLoan, 0)
    const totalExtra = members.filter(m => m.dueWithoutLoan < 0).reduce((sum, m) => sum + Math.abs(m.dueWithoutLoan), 0)
    const totalLoanInstallment = members.reduce((sum, m) => sum + (m.loanInstallment || 0), 0)
    const grandTotalDue = totalDue + totalLoanInstallment
    const membersWithLoans = members.filter(m => (m.loanInstallment || 0) > 0).length
    const dueCount = members.filter(m => m.dueWithoutLoan > 0).length
    const extraCount = members.filter(m => m.dueWithoutLoan < 0).length
    const zeroCount = members.filter(m => m.dueWithoutLoan === 0).length

    // Footer sums for currently filtered table rows
    const sumPositive = (arr, fn) => arr.reduce((s, m) => { const v = fn(m); return v > 0 ? s + v : s }, 0)
    const sumNegativeAbs = (arr, fn) => arr.reduce((s, m) => { const v = fn(m); return v < 0 ? s + Math.abs(v) : s }, 0)
    const filteredMembershipDueTotal = sumPositive(filteredMembers, m => m.membershipDue || 0)
    const filteredMembershipExtraTotal = sumNegativeAbs(filteredMembers, m => m.membershipDue || 0)
    const filteredTotalMembershipDue = filteredMembers.reduce((s, m) => s + (m.membershipDue || 0), 0)
    const filteredFineDueTotal = sumPositive(filteredMembers, m => m.fineDue || 0)
    const filteredFineExtraTotal = sumNegativeAbs(filteredMembers, m => m.fineDue || 0)
    const filteredTotalFineDue = filteredMembers.reduce((s, m) => s + (m.fineDue || 0), 0)
    const filteredTotalDue = sumPositive(filteredMembers, m => m.dueWithoutLoan || 0)
    const filteredTotalExtra = sumNegativeAbs(filteredMembers, m => m.dueWithoutLoan || 0)
    const filteredNetDueWithoutLoan = filteredTotalDue - filteredTotalExtra
    const filteredTotalLoanInstallment = filteredMembers.reduce((s, m) => s + (m.loanInstallment || 0), 0)

    const renderNetFooterCell = (netValue) => {
        if (netValue === 0) return formatCurrency(0)
        return (
            <Box sx={{ lineHeight: 1.2 }}>
                <Box>{formatCurrency(netValue)}</Box>
                <Box sx={{ fontSize: "0.72rem", opacity: 0.9 }}>
                    {netValue > 0 ? "(හිඟ)" : "(ඉතිරි)"}
                </Box>
            </Box>
        )
    }

    const baseFooterCellSx = {
        padding: "8px 6px",
        fontWeight: 700,
        fontSize: "0.875rem",
        color: "#ffffff",
        whiteSpace: "nowrap",
    }

    const footerRows = [
        {
            member_id: "",
            name: "මුළු හිඟ (Due)",
            status: "",
            membershipDue: filteredMembershipDueTotal > 0 ? formatCurrency(filteredMembershipDueTotal) : "-",
            fineDue: filteredFineDueTotal > 0 ? formatCurrency(filteredFineDueTotal) : "-",
            amount: filteredTotalDue > 0 ? formatCurrency(filteredTotalDue) : "-",
            loanInstallment: filteredTotalLoanInstallment > 0 ? formatCurrency(filteredTotalLoanInstallment) : "-",
            rowSx: {
                backgroundColor: "#c62828",
                borderTop: "3px solid #263238",
                borderBottom: "1px solid rgba(255, 255, 255, 0.25)",
                "& .MuiTableCell-root": baseFooterCellSx,
                "&:hover": { backgroundColor: "#b71c1c !important" },
                "&:hover .MuiTableCell-root": { color: "#ffffff !important" },
            },
        },
        {
            member_id: "",
            name: "මුළු ඉතිරි (Remaining)",
            status: "",
            membershipDue: filteredMembershipExtraTotal > 0 ? formatCurrency(filteredMembershipExtraTotal) : "-",
            fineDue: filteredFineExtraTotal > 0 ? formatCurrency(filteredFineExtraTotal) : "-",
            amount: filteredTotalExtra > 0 ? formatCurrency(filteredTotalExtra) : "-",
            loanInstallment: "-",
            rowSx: {
                backgroundColor: "#2e7d32",
                borderBottom: "1px solid rgba(255, 255, 255, 0.25)",
                "& .MuiTableCell-root": baseFooterCellSx,
                "&:hover": { backgroundColor: "#1b5e20 !important" },
                "&:hover .MuiTableCell-root": { color: "#ffffff !important" },
            },
        },
        {
            isNetTotal: true,
            member_id: "",
            name: "ශුද්ධ එකතුව",
            status: "",
            membershipDue: renderNetFooterCell(filteredTotalMembershipDue),
            fineDue: renderNetFooterCell(filteredTotalFineDue),
            amount: renderNetFooterCell(filteredNetDueWithoutLoan),
            loanInstallment: filteredTotalLoanInstallment > 0 ? formatCurrency(filteredTotalLoanInstallment) : "-",
            rowSx: {
                backgroundColor: "#00695c",
                borderTop: "2px solid rgba(255, 255, 255, 0.4)",
                "& .MuiTableCell-root": baseFooterCellSx,
                "&:hover": { backgroundColor: "#004d40 !important" },
                "&:hover .MuiTableCell-root": { color: "#ffffff !important" },
            },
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
                        maxWidth: "1400px",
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
                            <Box>
                                <Typography variant="body2" color="text.secondary">තාවකාලිකව අත්හිටුවන ලද</Typography>
                                <Typography variant="h6" sx={{ color: '#e65100' }}>⚠️ {suspendedCount} කි</Typography>
                            </Box>
                            <Box>
                                <Typography variant="body2" color="text.secondary">අහෝසි වී ඇති</Typography>
                                <Typography variant="h6" sx={{ color: '#c62828' }}>⛔ {terminatedCount} කි</Typography>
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

                    {/* Filter & Refresh Bar */}
                    <Box sx={{ marginBottom: "20px", display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            <Chip
                                label={`සියල්ල (${members.length})`}
                                color={standingFilter === "all" ? "primary" : "default"}
                                variant={standingFilter === "all" ? "filled" : "outlined"}
                                onClick={() => setStandingFilter("all")}
                            />
                            <Chip
                                label={`තාවකාලිකව අත්හිටුවන ලද (${suspendedCount})`}
                                color={standingFilter === "suspended" ? "warning" : "default"}
                                variant={standingFilter === "suspended" ? "filled" : "outlined"}
                                onClick={() => setStandingFilter("suspended")}
                            />
                            <Chip
                                label={`අහෝසි වී ඇති (${terminatedCount})`}
                                color={standingFilter === "terminated" ? "error" : "default"}
                                variant={standingFilter === "terminated" ? "filled" : "outlined"}
                                onClick={() => setStandingFilter("terminated")}
                            />
                        </Box>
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
