import React, { useState, useEffect } from "react"
import {
  Box,
  Button,
  Typography,
  Card,
  CardContent,
  Grid,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Pagination,
  Tooltip,
} from "@mui/material"
import { 
  Edit as EditIcon, 
  Delete as DeleteIcon, 
  Add as AddIcon,
  Visibility as ViewIcon,
  FactCheck as FactCheckIcon,
  Lock as LockIcon,
} from "@mui/icons-material"

import Layout from "../../components/layout"
import { navigate } from "gatsby"
import api from "../../utils/api"
import dayjs from "dayjs"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function CommonWorksIndex() {
  // Authentication
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  // Data
  const [commonWorks, setCommonWorks] = useState([])
  const [stats, setStats] = useState(null)

  // UI states
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  
  // Pagination and filtering
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [filterWorkType, setFilterWorkType] = useState("all")
  const [filterYear, setFilterYear] = useState(new Date().getFullYear())

  // Delete confirmation dialog
  const [deleteDialog, setDeleteDialog] = useState({ open: false, workId: null, workTitle: "" })
  // Edit metadata dialog
  const [editDialog, setEditDialog] = useState({
    open: false,
    workId: null,
    title: "",
    remarks: "",
    date: "",
    canEditDate: false,
    initialTitle: "",
    initialRemarks: "",
    initialDate: "",
  })
  const [savingEdit, setSavingEdit] = useState(false)

  const workTypeOptions = [
    { value: "all", label: "සියලුම වර්ග" },
    { value: "maintenance", label: "නඩත්තු කටයුතු" },
    { value: "construction", label: "ඉදිකිරීම් කටයුතු" },
    { value: "cleaning", label: "පිරිසිදු කිරීම" },
    { value: "landscaping", label: "භූමි අලංකරණය" },
    { value: "repair", label: "අලුත්වැඩියා කටයුතු" },
    { value: "other", label: "වෙනත්" }
  ]

  const isViceSecretary = roles.includes("vice-secretary")

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !(roles.includes("vice-secretary") || roles.includes("treasurer") || roles.includes("auditor") || roles.includes("chairman") || roles.includes("super-admin"))) {
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      loadCommonWorks()
      loadStats()
    }
  }, [isAuthenticated, page, filterWorkType, filterYear])

  const loadCommonWorks = async () => {
    setLoading(true)
    setError("")
    
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "10",
        workType: filterWorkType,
        startDate: `${filterYear}-01-01`,
        endDate: `${filterYear}-12-31`
      })
      
      const response = await api.get(`${baseUrl}/commonwork?${params}`)
      setCommonWorks(response.data.commonWorks)
      setTotalPages(response.data.totalPages)
    } catch (error) {
      setError("සාමූහික වැඩ ලැයිස්තුව ලබා ගැනීමේදී දෝෂයක් ඇති විය")
    } finally {
      setLoading(false)
    }
  }

  const loadStats = async () => {
    try {
      const params = new URLSearchParams({
        year: filterYear.toString(),
        workType: filterWorkType
      })
      
      const response = await api.get(`${baseUrl}/commonwork/stats?${params}`)
      setStats(response.data.stats)
    } catch (error) {
      // Error loading stats
    }
  }

  const handleDelete = async () => {
    if (!deleteDialog.workId) return
    
    setLoading(true)
    setError("")
    try {
      await api.delete(`${baseUrl}/commonwork/${deleteDialog.workId}`)
      setSuccess("සාමූහික වැඩය සාර්ථකව ඉවත් කරන ලදී")
      setDeleteDialog({ open: false, workId: null, workTitle: "" })
      loadCommonWorks()
      loadStats()
    } catch (error) {
      const msg = error.response?.data?.message || "සාමූහික වැඩ ඉවත් කිරීමේදී දෝෂයක් ඇති විය"
      setError(msg)
      setDeleteDialog({ open: false, workId: null, workTitle: "" })
    } finally {
      setLoading(false)
    }
  }

  const openEditDialog = (work) => {
    const formattedDate = dayjs(work.date).format("YYYY-MM-DD")
    setEditDialog({
      open: true,
      workId: work._id,
      title: work.title || "",
      remarks: work.remarks || "",
      date: formattedDate,
      canEditDate: Boolean(work.canDelete),
      initialTitle: work.title || "",
      initialRemarks: work.remarks || "",
      initialDate: formattedDate,
    })
  }

  const handleSaveEdit = async () => {
    if (!editDialog.workId) return
    const trimmedTitle = editDialog.title.trim()
    if (!trimmedTitle) {
      setError("වැඩ මාතෘකාව අවශ්‍යයි")
      return
    }
    setSavingEdit(true)
    setError("")
    try {
      const payload = {
        title: trimmedTitle,
        remarks: editDialog.remarks,
      }
      if (editDialog.canEditDate && editDialog.date) {
        const [y, m, d] = editDialog.date.split("-").map(Number)
        payload.date = new Date(y, m - 1, d, 12, 0, 0).toISOString()
      }
      await api.patch(`${baseUrl}/commonwork/${editDialog.workId}`, payload)
      setSuccess("සාමූහික වැඩ තොරතුරු යාවත්කාලීන කරන ලදී")
      setEditDialog({
        open: false,
        workId: null,
        title: "",
        remarks: "",
        date: "",
        canEditDate: false,
      })
      loadCommonWorks()
      loadStats()
    } catch (error) {
      setError(error.response?.data?.message || "සාමූහික වැඩ තොරතුරු යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය")
    } finally {
      setSavingEdit(false)
    }
  }

  const getWorkTypeLabel = (workType) => {
    const option = workTypeOptions.find(opt => opt.value === workType)
    return option ? option.label : workType
  }

  const getAttendanceColor = (rate) => {
    if (rate >= 80) return "success"
    if (rate >= 60) return "warning"
    return "error"
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 4 }}>
          <Typography variant="h4" component="h1">
            සාමූහික වැඩ කටයුතු
          </Typography>
          {isViceSecretary && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => navigate("/commonworks/attendance")}
            >
              නව වැඩ එකතු කරන්න
            </Button>
          )}
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        {/* Statistics Card */}
        {stats && (
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {filterYear} වර්ෂයේ සාමූහික වැඩ සංඛ්‍යාලේඛන
              </Typography>
              <Grid container spacing={3}>
                <Grid item xs={12} sm={3}>
                  <Typography variant="body2" color="text.secondary">මුළු වැඩ ගණන</Typography>
                  <Typography variant="h5">{stats.totalWorks}</Typography>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="body2" color="text.secondary">සාමාන්‍ය පැමිණීම්</Typography>
                  <Typography variant="h5" color="primary.main">
                    {stats.avgAttendanceRate ? (stats.avgAttendanceRate * 100).toFixed(1) : 0}%
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="body2" color="text.secondary">මුළු අපේක්ෂිත පැමිණීම්</Typography>
                  <Typography variant="h5">{stats.totalExpectedAttendance}</Typography>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Typography variant="body2" color="text.secondary">මුළු සත්‍ය පැමිණීම්</Typography>
                  <Typography variant="h5" color="success.main">{stats.totalActualAttendance}</Typography>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={4}>
                <FormControl fullWidth>
                  <InputLabel>වර්ගය</InputLabel>
                  <Select
                    value={filterWorkType}
                    onChange={(e) => setFilterWorkType(e.target.value)}
                    label="වර්ගය"
                  >
                    {workTypeOptions.map(option => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  type="number"
                  label="වර්ෂය"
                  value={filterYear}
                  onChange={(e) => setFilterYear(parseInt(e.target.value) || new Date().getFullYear())}
                  inputProps={{ min: 2020, max: 2030 }}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <Button
                  variant="outlined"
                  onClick={() => {
                    setPage(1)
                    loadCommonWorks()
                    loadStats()
                  }}
                  fullWidth
                >
                  Filter අදාළ කරන්න
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Common Works Table */}
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>දිනය</TableCell>
                <TableCell>මාතෘකාව</TableCell>
                <TableCell>වර්ගය</TableCell>
                <TableCell>ස්ථානය</TableCell>
                <TableCell>පැමිණීම්</TableCell>
                <TableCell>ක්‍රියාවන්</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {commonWorks.map((work) => {
                const attendanceRate = work.totalExpectedMembers > 0 
                  ? (work.totalPresentMembers / work.totalExpectedMembers) * 100 
                  : 0
                
                return (
                  <TableRow key={work._id}>
                    <TableCell>
                      {dayjs(work.date).format('YYYY-MM-DD')}
                    </TableCell>
                    <TableCell>
                      <Typography variant="subtitle2">{work.title}</Typography>
                      {work.description && (
                        <Typography variant="caption" color="text.secondary">
                          {work.description.substring(0, 50)}...
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={getWorkTypeLabel(work.workType)} 
                        size="small" 
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>{work.location || "-"}</TableCell>
                    <TableCell>
                      {work.attendanceMarked === false ? (
                        <Chip
                          label="පැමිණීම සටහන් කර නැත"
                          color="warning"
                          variant="outlined"
                          size="small"
                        />
                      ) : (
                        <Box>
                          <Chip 
                            label={`${attendanceRate.toFixed(1)}%`}
                            color={getAttendanceColor(attendanceRate)}
                            size="small"
                          />
                          <Typography variant="caption" display="block">
                            {work.totalPresentMembers}/{work.totalExpectedMembers}
                          </Typography>
                        </Box>
                      )}
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: "flex", gap: 0.5, alignItems: "center" }}>
                        {isViceSecretary ? (
                          <>
                            <Tooltip title="විස්තර සංස්කරණය">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => openEditDialog(work)}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="පැමිණීම සටහන් කරන්න">
                              <IconButton
                                size="small"
                                color="secondary"
                                onClick={() => navigate(`/commonworks/attendance?date=${dayjs(work.date).format('YYYY-MM-DD')}`)}
                              >
                                <FactCheckIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip
                              title={
                                work.canDelete
                                  ? "ඉවත් කරන්න"
                                  : "පැමිණීම හෝ දඩ සටහන් කර ඇති බැවින් ඉවත් කළ නොහැක"
                              }
                            >
                              <span>
                                <IconButton
                                  size="small"
                                  color="error"
                                  disabled={!work.canDelete}
                                  onClick={() => setDeleteDialog({
                                    open: true,
                                    workId: work._id,
                                    workTitle: work.title
                                  })}
                                >
                                  {work.canDelete ? <DeleteIcon fontSize="small" /> : <LockIcon fontSize="small" />}
                                </IconButton>
                              </span>
                            </Tooltip>
                          </>
                        ) : (
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => navigate(`/commonworks/attendance?date=${dayjs(work.date).format('YYYY-MM-DD')}`)}
                            title="පැමිණීම බලන්න"
                          >
                            <ViewIcon />
                          </IconButton>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Pagination */}
        {totalPages > 1 && (
          <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
            <Pagination
              count={totalPages}
              page={page}
              onChange={(e, newPage) => setPage(newPage)}
              color="primary"
            />
          </Box>
        )}

        {/* Edit Metadata Dialog */}
        <Dialog
          open={editDialog.open}
          onClose={() =>
            setEditDialog({
              open: false,
              workId: null,
              title: "",
              remarks: "",
              date: "",
              canEditDate: false,
            })
          }
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>සාමූහික වැඩ විස්තර සංස්කරණය</DialogTitle>
          <DialogContent dividers>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 0.5 }}>
              <TextField
                fullWidth
                type="date"
                label="දිනය"
                value={editDialog.date}
                onChange={(e) => setEditDialog((prev) => ({ ...prev, date: e.target.value }))}
                disabled={!editDialog.canEditDate || savingEdit}
                InputLabelProps={{ shrink: true }}
                helperText={
                  editDialog.canEditDate
                    ? "පැමිණීම සටහන් කර නැති බැවින් දිනය වෙනස් කළ හැක."
                    : "පැමිණීම හෝ දඩ සටහන් කර ඇති බැවින් දිනය අගුළු දමා ඇත."
                }
              />
              <TextField
                fullWidth
                label="වැඩ මාතෘකාව *"
                value={editDialog.title}
                onChange={(e) => setEditDialog((prev) => ({ ...prev, title: e.target.value }))}
                disabled={savingEdit}
              />
              <TextField
                fullWidth
                multiline
                rows={3}
                label="විශේෂ සටහන්"
                value={editDialog.remarks}
                onChange={(e) => setEditDialog((prev) => ({ ...prev, remarks: e.target.value }))}
                disabled={savingEdit}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() =>
                setEditDialog({
                  open: false,
                  workId: null,
                  title: "",
                  remarks: "",
                  date: "",
                  canEditDate: false,
                })
              }
              disabled={savingEdit}
            >
              අවලංගු කරන්න
            </Button>
            <Button
              onClick={handleSaveEdit}
              variant="contained"
              disabled={
                savingEdit ||
                !editDialog.title.trim() ||
                !(
                  editDialog.title.trim() !== (editDialog.initialTitle || "").trim() ||
                  editDialog.remarks !== (editDialog.initialRemarks || "") ||
                  (editDialog.canEditDate && editDialog.date !== editDialog.initialDate)
                )
              }
            >
              {savingEdit ? "සුරකිමින්..." : "සුරකින්න"}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <Dialog
          open={deleteDialog.open}
          onClose={() => setDeleteDialog({ open: false, workId: null, workTitle: "" })}
        >
          <DialogTitle>සාමූහික වැඩ ඉවත් කිරීම</DialogTitle>
          <DialogContent>
            <Typography>
              "{deleteDialog.workTitle}" සාමූහික වැඩ කටයුත්ත ඉවත් කිරීමට අවශ්‍යද?
            </Typography>
            <Typography variant="body2" color="error" sx={{ mt: 1 }}>
              මෙය ස්ථිරවම ඉවත් කරනු ලබන අතර එය ප්‍රතිවර්තනය කළ නොහැක.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button 
              onClick={() => setDeleteDialog({ open: false, workId: null, workTitle: "" })}
              disabled={loading}
            >
              අවලංගු කරන්න
            </Button>
            <Button 
              onClick={handleDelete} 
              color="error" 
              variant="contained"
              disabled={loading}
            >
              ඉවත් කරන්න
            </Button>
          </DialogActions>
        </Dialog>
      </section>
    </Layout>
  )
}
