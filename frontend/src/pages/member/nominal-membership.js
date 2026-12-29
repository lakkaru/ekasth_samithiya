import React, { useState, useRef } from "react"
import dayjs from "dayjs"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Snackbar,
  TextField,
  Typography,
} from "@mui/material"
import Layout from "../../components/layout"
import MemberHistorySection from "../../components/member/MemberHistorySection"
import api from "../../utils/api"
import { navigate } from "gatsby"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const formatDisplayDate = value => {
  if (!value) return "-"
  const parsed = dayjs(value)
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "-"
}

export default function NominalMembership() {
  const [, setRoles] = useState([])
  const [memberId, setMemberId] = useState("")
  const [member, setMember] = useState(null)
  const [selectedDependentId, setSelectedDependentId] = useState("")
  const [effectiveDate, setEffectiveDate] = useState(() => dayjs())
  const [remarks, setRemarks] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })
  const memberIdInputRef = useRef(null)

  const showAlert = (message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }

  const handleAuthStateChange = ({ isAuthenticated, roles: authenticatedRoles }) => {
    setRoles(authenticatedRoles)
    if (!isAuthenticated || !authenticatedRoles.includes("vice-secretary")) {
      navigate("/login/user-login")
    }
  }

  const syncFormFromMember = (loadedMember) => {
    if (loadedMember?.nominalMember?.dependentId) {
      setSelectedDependentId(String(loadedMember.nominalMember.dependentId))
    } else {
      setSelectedDependentId("")
    }
    if (loadedMember?.nominalMember?.effectiveDate && dayjs(loadedMember.nominalMember.effectiveDate).isValid()) {
      setEffectiveDate(dayjs(loadedMember.nominalMember.effectiveDate))
    } else {
      setEffectiveDate(dayjs())
    }
    setRemarks(loadedMember?.nominalMember?.remarks || "")
  }

  const findMember = async () => {
    if (!memberId) {
      showAlert("සාමාජික අංකය ඇතුලත් කරන්න", "error")
      return
    }

    if (memberIdInputRef.current) {
      memberIdInputRef.current.blur()
    }

    setLoading(true)
    setMember(null)
    setSelectedDependentId("")
    setEffectiveDate(dayjs())
    setRemarks("")

    try {
      const response = await api.get(`/member/get/${encodeURIComponent(memberId)}`)
      if (response.data.success) {
        const loadedMember = response.data.member
        setMember(loadedMember)
        syncFormFromMember(loadedMember)
      } else {
        showAlert("සාමාජිකයා සොයාගත නොහැක", "error")
      }
    } catch (error) {
      showAlert(
        error.response?.data?.error || "සාමාජික විස්තර ලබාගැනීමේදී දෝෂයක් සිදුවිය",
        "error"
      )
    } finally {
      setLoading(false)
    }
  }

  const openAssignConfirmation = () => {
    if (!member || !member.dateOfDeath) {
      showAlert("මියගිය සාමාජිකයෙකු සඳහා පමණක් නාමික සාමාජිකත්වය නම් කළ හැක", "error")
      return
    }
    if (!selectedDependentId) {
      showAlert("නාමික සාමාජිකයා ලෙස යැපෙන්නෙකු තෝරන්න", "error")
      return
    }
    if (!effectiveDate || !dayjs(effectiveDate).isValid()) {
      showAlert("වලංගු ආරම්භක දිනයක් තෝරන්න", "error")
      return
    }
    setConfirmOpen(true)
  }

  const handleAssignNominal = async () => {
    setConfirmOpen(false)
    setSaving(true)
    try {
      const formattedDate = dayjs(effectiveDate).format("YYYY-MM-DD")
      const response = await api.post(
        `/member/nominal/${encodeURIComponent(member.member_id)}`,
        {
          dependent_id: selectedDependentId,
          effectiveDate: formattedDate,
          remarks: remarks.trim(),
        }
      )
      if (response.data.success) {
        const updatedMember = response.data.member
        setMember(updatedMember)
        syncFormFromMember(updatedMember)
        showAlert("නාමික සාමාජිකත්වය සාර්ථකව සුරකින ලදී")
      } else {
        showAlert(response.data.error || "නාමික සාමාජිකත්වය සුරැකීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      showAlert(
        error.response?.data?.error ||
          error.response?.data?.details ||
          "නාමික සාමාජිකත්වය සුරැකීමේදී දෝෂයක් සිදුවිය",
        "error"
      )
    } finally {
      setSaving(false)
    }
  }

  const handleClearNominal = async () => {
    setClearConfirmOpen(false)
    setSaving(true)
    try {
      const response = await api.post(
        `/member/nominal/${encodeURIComponent(member.member_id)}`,
        { clear: true }
      )
      if (response.data.success) {
        const updatedMember = response.data.member
        setMember(updatedMember)
        syncFormFromMember(updatedMember)
        showAlert("නාමික සාමාජිකත්වය සාර්ථකව ඉවත් කරන ලදී")
      } else {
        showAlert(response.data.error || "නාමික සාමාජිකත්වය ඉවත් කිරීමේදී දෝෂයක් සිදුවිය", "error")
      }
    } catch (error) {
      showAlert(
        error.response?.data?.error ||
          error.response?.data?.details ||
          "නාමික සාමාජිකත්වය ඉවත් කිරීමේදී දෝෂයක් සිදුවිය",
        "error"
      )
    } finally {
      setSaving(false)
    }
  }

  const allDependents = member?.dependents || []
  const livingDependents = allDependents.filter(dep => !dep.dateOfDeath)
  const currentNominal = member?.nominalMember?.name ? member.nominalMember : null
  const selectedDependent = livingDependents.find(
    dep => String(dep._id) === String(selectedDependentId)
  )
  const hasNominalChanges = (() => {
    if (!currentNominal) return true
    const origDepId = String(currentNominal.dependentId || "")
    const origDate =
      currentNominal.effectiveDate && dayjs(currentNominal.effectiveDate).isValid()
        ? dayjs(currentNominal.effectiveDate).format("YYYY-MM-DD")
        : ""
    const origRemarks = String(currentNominal.remarks || "").trim()
    const curDate =
      effectiveDate && dayjs(effectiveDate).isValid()
        ? dayjs(effectiveDate).format("YYYY-MM-DD")
        : ""
    return (
      String(selectedDependentId) !== origDepId ||
      curDate !== origDate ||
      remarks.trim() !== origRemarks
    )
  })()

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ maxWidth: 720, mx: "auto", p: 3 }}>
        <Typography variant="h5" sx={{ mb: 1 }}>
          නාමික සාමාජිකත්වය නම් කිරීම
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          මියගිය සාමාජිකයෙකුගේ සාමාජික හිමිකාරිත්වය සහ යැපෙන්නන්ගේ සබඳතා වෙනස් නොකර, ජීවත්ව සිටින යැපෙන්නෙකු නාමික සාමාජිකයා ලෙස නම් කරන්න.
        </Typography>

        <Box sx={{ display: "flex", gap: 2, alignItems: "flex-start", mb: 3 }}>
          <TextField
            fullWidth
            type="number"
            label="සාමාජික අංකය"
            value={memberId}
            inputRef={memberIdInputRef}
            onChange={event => setMemberId(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter") {
                event.preventDefault()
                event.target.blur()
                findMember()
              }
            }}
            onWheel={event => event.target.blur()}
          />
          <Button
            variant="contained"
            onClick={findMember}
            disabled={loading}
            sx={{ minWidth: 120, height: 56 }}
          >
            {loading ? <CircularProgress size={24} color="inherit" /> : "සොයන්න"}
          </Button>
        </Box>

        {member && (
          <>
            <Paper variant="outlined" sx={{ p: 2.5, mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: "bold" }}>
                  සාමාජික තොරතුරු
                </Typography>
                {member.dateOfDeath && (
                  <Chip
                    color="error"
                    size="small"
                    label={`මියගොස් ඇත — ${formatDisplayDate(member.dateOfDeath)}`}
                    sx={{ fontWeight: 600 }}
                  />
                )}
              </Box>
              <Typography>සාමාජික අංකය: <strong>{member.member_id}</strong></Typography>
              <Typography>නම: <strong>{member.name}</strong></Typography>
              <Typography sx={{ mb: 2 }}>ප්‍රදේශය: {member.area || "-"}</Typography>

              {currentNominal && (
                <Box
                  sx={{
                    mb: 2,
                    p: 1.5,
                    bgcolor: "#e3f2fd",
                    borderRadius: 1,
                    border: "1px solid #90caf9",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
                    <Box>
                      <Typography variant="body2" color="info.dark" sx={{ fontWeight: 700 }}>
                        වත්මන් නාමික සාමාජිකයා: {currentNominal.name}
                        {currentNominal.relationship ? ` (${currentNominal.relationship})` : ""}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        ආරම්භක දිනය: {formatDisplayDate(currentNominal.effectiveDate)}
                      </Typography>
                      {currentNominal.remarks && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          සටහන්: {currentNominal.remarks}
                        </Typography>
                      )}
                    </Box>
                    <Button
                      size="small"
                      color="error"
                      variant="outlined"
                      onClick={() => setClearConfirmOpen(true)}
                      disabled={saving}
                    >
                      නාමික සාමාජිකත්වය ඉවත් කරන්න
                    </Button>
                  </Box>
                </Box>
              )}

              {/* Read-only dependents preview */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  යැපෙන්නන් ({member.name} ට සාපේක්ෂව සබඳතා)
                </Typography>
                {allDependents.length > 0 ? (
                  <List dense disablePadding sx={{ border: "1px solid #e0e0e0", borderRadius: 1 }}>
                    {allDependents.map((dep, idx) => {
                      const isCurrentNominal =
                        currentNominal &&
                        currentNominal.dependentId &&
                        String(currentNominal.dependentId) === String(dep._id)
                      return (
                        <ListItem
                          key={dep._id || idx}
                          divider={idx < allDependents.length - 1}
                          secondaryAction={
                            <Box sx={{ display: "flex", gap: 0.75 }}>
                              {isCurrentNominal && (
                                <Chip size="small" color="info" label="නාමික සාමාජික" />
                              )}
                              {dep.dateOfDeath && (
                                <Chip size="small" color="error" variant="outlined" label="මියගිය" />
                              )}
                            </Box>
                          }
                        >
                          <ListItemText
                            primary={dep.name}
                            secondary={dep.relationship || "-"}
                          />
                        </ListItem>
                      )
                    })}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    යැපෙන්නන් නොමැත
                  </Typography>
                )}
              </Box>

              {!member.dateOfDeath ? (
                <Alert severity="warning">
                  මියගිය සාමාජිකයෙකු සඳහා පමණක් නාමික සාමාජිකත්වය නම් කළ හැක. මෙම සාමාජිකයා ජීවත්ව සිටින බැවින් නාමික සාමාජිකත්වය නම් කළ නොහැක.
                </Alert>
              ) : livingDependents.length === 0 ? (
                <Alert severity="info">
                  නාමික සාමාජිකයා ලෙස නම් කිරීමට ජීවත්ව සිටින යැපෙන්නන් නොමැත.
                </Alert>
              ) : (
                <>
                  <TextField
                    fullWidth
                    select
                    label="නාමික සාමාජිකයා ලෙස තෝරන්න"
                    value={selectedDependentId}
                    onChange={event => setSelectedDependentId(event.target.value)}
                    sx={{ mb: 2 }}
                  >
                    {livingDependents.map(dep => (
                      <MenuItem key={dep._id} value={String(dep._id)}>
                        {dep.name} ({dep.relationship})
                      </MenuItem>
                    ))}
                  </TextField>

                  <LocalizationProvider dateAdapter={AdapterDayjs}>
                    <DatePicker
                      label="නාමික සාමාජිකත්වය ආරම්භ වන දිනය"
                      value={effectiveDate}
                      onChange={newValue => setEffectiveDate(newValue)}
                      format="YYYY-MM-DD"
                      views={["year", "month", "day"]}
                      slotProps={{
                        textField: {
                          fullWidth: true,
                          sx: { mb: 2 },
                        },
                        actionBar: {
                          actions: ["today", "clear"],
                        },
                      }}
                    />
                  </LocalizationProvider>

                  <TextField
                    fullWidth
                    multiline
                    rows={2}
                    label="විශේෂ සටහන් (විකල්ප)"
                    value={remarks}
                    onChange={event => setRemarks(event.target.value)}
                    sx={{ mb: 2 }}
                  />

                  <Alert severity="info" sx={{ mb: 2 }}>
                    සාමාජික අංකය, මියගිය සාමාජිකයාගේ නම සහ සියලුම යැපෙන්නන්ගේ සබඳතා කිසිදු වෙනසකින් තොරව පවතී.
                  </Alert>

                  <Button
                    variant="contained"
                    color="primary"
                    onClick={openAssignConfirmation}
                    disabled={!selectedDependentId || saving || !hasNominalChanges}
                  >
                    {saving
                      ? "සුරකිමින්..."
                      : currentNominal
                        ? "නාමික සාමාජිකයා යාවත්කාලීන කරන්න"
                        : "නාමික සාමාජිකයා නම් කරන්න"}
                  </Button>
                </>
              )}
            </Paper>

            <MemberHistorySection
              mode="membership"
              membershipHistory={member.membershipHistory}
              transferHistory={member.transferHistory}
              dateOfDeath={member.dateOfDeath}
              deactivatedAt={member.deactivated_at}
              membershipTransferredDate={member.membershipTransferredDate}
              memberName={member.name}
              compact
            />
          </>
        )}
      </Box>

      {/* Confirm Assign Dialog */}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>නාමික සාමාජිකත්වය තහවුරු කරන්න</DialogTitle>
        <DialogContent>
          {`${member?.name || ""} (#${member?.member_id || ""}) ගේ සාමාජික හිමිකාරිත්වය සහ සබඳතා වෙනස් නොකර, ${selectedDependent?.name || "තෝරාගත් යැපෙන්නා"}${selectedDependent?.relationship ? ` (${selectedDependent.relationship})` : ""} ${effectiveDate && dayjs(effectiveDate).isValid() ? dayjs(effectiveDate).format("YYYY-MM-DD") : ""} දින සිට නාමික සාමාජිකයා ලෙස නම් කරන්නද?`}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>අවලංගු කරන්න</Button>
          <Button variant="contained" color="primary" onClick={handleAssignNominal}>
            තහවුරු කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      {/* Confirm Clear Dialog */}
      <Dialog open={clearConfirmOpen} onClose={() => setClearConfirmOpen(false)}>
        <DialogTitle>නාමික සාමාජිකත්වය ඉවත් කිරීම තහවුරු කරන්න</DialogTitle>
        <DialogContent>
          {`${member?.name || ""} (#${member?.member_id || ""}) සඳහා නම් කර ඇති නාමික සාමාජිකයා (${currentNominal?.name || ""}) ඉවත් කරන්නද?`}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClearConfirmOpen(false)}>අවලංගු කරන්න</Button>
          <Button variant="contained" color="error" onClick={handleClearNominal}>
            ඉවත් කරන්න
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={alert.open}
        autoHideDuration={5000}
        onClose={() => setAlert({ ...alert, open: false })}
      >
        <Alert severity={alert.severity} onClose={() => setAlert({ ...alert, open: false })}>
          {alert.message}
        </Alert>
      </Snackbar>
    </Layout>
  )
}
