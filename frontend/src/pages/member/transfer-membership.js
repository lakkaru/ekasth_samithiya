import React, { useState } from "react"
import dayjs from "dayjs"
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Snackbar,
  TextField,
  Typography,
} from "@mui/material"
import Layout from "../../components/layout"
import api from "../../utils/api"
import { navigate } from "gatsby"
import loadable from "@loadable/component"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const relationshipOptions = [
  "පියා", "මව", "බිරිඳ", "සැමියා", "දුව", "පුතා", "සහෝදරයා", "සහෝදරිය",
  "කලත්‍රයාගේ පියා", "කලත්‍රයාගේ මව", "වෙනත්",
]

const normalizeOptionalNic = nic => {
  if (nic === null || nic === undefined) return ""
  const normalized = String(nic).trim()
  return !normalized || normalized.toLowerCase() === "null" ? "" : normalized
}

const formatDisplayDate = value => {
  if (!value) return "-"
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? "-" : parsed.toISOString().split("T")[0]
}

export default function TransferMembership() {
  const [roles, setRoles] = useState([])
  const [memberId, setMemberId] = useState("")
  const [member, setMember] = useState(null)
  const [selectedDependentId, setSelectedDependentId] = useState("")
  const [relationshipUpdates, setRelationshipUpdates] = useState({})
  const [transferDate, setTransferDate] = useState(() => dayjs())
  const [loading, setLoading] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const [confirmationOpen, setConfirmationOpen] = useState(false)
  const [alert, setAlert] = useState({ open: false, message: "", severity: "success" })

  const showAlert = (message, severity = "success") => {
    setAlert({ open: true, message, severity })
  }

  const handleAuthStateChange = ({ isAuthenticated, roles: authenticatedRoles }) => {
    setRoles(authenticatedRoles)
    if (!isAuthenticated || !authenticatedRoles.includes("vice-secretary")) {
      navigate("/login/user-login")
    }
  }

  const findMember = async () => {
    if (!memberId) {
      showAlert("සාමාජික අංකය ඇතුලත් කරන්න", "error")
      return
    }

    setLoading(true)
    setMember(null)
    setSelectedDependentId("")
    setRelationshipUpdates({})
    setTransferDate(dayjs())
    try {
      const response = await api.get(`/member/get/${encodeURIComponent(memberId)}`)
      if (response.data.success) {
        const loadedMember = response.data.member
        setMember(loadedMember)
        setRelationshipUpdates({
          ...Object.fromEntries(
            (loadedMember.dependents || []).map(dependent => [dependent._id, dependent.relationship])
          ),
          formerMember: "වෙනත්",
        })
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

  const openTransferConfirmation = () => {
    if (!member || !selectedDependentId) {
      showAlert("මාරු කිරීමට යැපෙන්නෙකු තෝරන්න", "error")
      return
    }
    if (!transferDate || !dayjs(transferDate).isValid()) {
      showAlert("සාමාජිකත්වය මාරු කරන දිනය තෝරන්න", "error")
      return
    }
    setConfirmationOpen(true)
  }

  const transferMembership = async () => {
    setConfirmationOpen(false)

    setTransferring(true)
    try {
      const relationshipPayload = [
        ...Object.entries(relationshipUpdates)
          .filter(([id]) => id !== "formerMember")
          .map(([dependent_id, relationship]) => ({ dependent_id, relationship })),
        ...(member.dateOfDeath
          ? []
          : [{ isFormerMember: true, relationship: relationshipUpdates.formerMember }]),
      ]
      const formattedTransferDate = dayjs(transferDate).format("YYYY-MM-DD")
      const transferPayload = {
        dependent_id: selectedDependentId,
        relationshipUpdates: relationshipPayload,
        transferDate: formattedTransferDate,
      }
      let response
      try {
        response = await api.post(
          `/member/transfer/${encodeURIComponent(member.member_id)}`,
          transferPayload
        )
      } catch (error) {
        if (error.response?.status !== 404) throw error

        const selectedDependent = member.dependents.find(
          dependent => dependent._id === selectedDependentId
        )
        if (!selectedDependent?.birthday || (!member.dateOfDeath && !member.birthday)) {
          throw new Error("සාමාජිකයාගේ සහ තෝරාගත් යැපෙන්නාගේ උපන් දිනය අවශ්‍යයි")
        }
        const updatesById = Object.fromEntries(
          relationshipPayload
            .filter(update => update.dependent_id && update.relationship)
            .map(update => [update.dependent_id, update.relationship])
        )
        const dependents = (member.dependents || [])
          .filter(dependent => dependent._id !== selectedDependentId)
          .map(dependent => ({
            _id: dependent._id,
            name: dependent.name,
            relationship: updatesById[dependent._id] || dependent.relationship,
            birthday: dependent.birthday,
            nic: normalizeOptionalNic(dependent.nic),
            dateOfDeath: dependent.dateOfDeath || null,
          }))

        if (!member.dateOfDeath) {
          dependents.push({
            name: member.name,
            relationship: relationshipUpdates.formerMember,
            birthday: member.birthday,
            nic: normalizeOptionalNic(member.nic),
            dateOfDeath: null,
          })
        }

        const memberUpdatePayload = {
          name: selectedDependent.name,
          area: member.area,
          phone: member.phone || "",
          mobile: member.mobile || "",
          whatsApp: member.whatsApp || "",
          address: member.address || "",
          email: member.email || "",
          birthday: selectedDependent.birthday,
          siblingsCount: 0,
          status: member.status || "regular",
          dependents,
        }
        const selectedNic = normalizeOptionalNic(selectedDependent.nic)
        if (selectedNic) memberUpdatePayload.nic = selectedNic

        response = await api.put(
          `/member/update/${encodeURIComponent(member.member_id)}`,
          memberUpdatePayload
        )
        response.data.member = {
          ...member,
          ...response.data.member,
          name: selectedDependent.name,
          birthday: selectedDependent.birthday,
          nic: selectedNic,
          membershipTransferredDate: formattedTransferDate,
          dependents,
        }
      }
      setMember(response.data.member)
      setSelectedDependentId("")
      setTransferDate(dayjs())
      setRelationshipUpdates({
        ...Object.fromEntries(
          (response.data.member.dependents || []).map(dependent => [dependent._id, dependent.relationship])
        ),
        formerMember: "වෙනත්",
      })
      showAlert("සාමාජිකත්වය සාර්ථකව මාරු කරන ලදී")
    } catch (error) {
      showAlert(
        error.response?.data?.error || error.response?.data?.details || error.message || "සාමාජිකත්වය මාරු කිරීමේදී දෝෂයක් සිදුවිය",
        "error"
      )
    } finally {
      setTransferring(false)
    }
  }

  const availableDependents = member?.dependents?.filter(
    dependent => !dependent.dateOfDeath
  ) || []
  const remainingDependents = (member?.dependents || []).filter(
    dependent => dependent._id !== selectedDependentId
  )

  const updateRelationship = (id, relationship) => {
    setRelationshipUpdates(previous => ({ ...previous, [id]: relationship }))
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ maxWidth: 720, mx: "auto", p: 3 }}>
        <Typography variant="h5" sx={{ mb: 1 }}>
          යැපෙන්නෙකු වෙත සාමාජිකත්වය මාරු කිරීම
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          වත්මන් සාමාජිකයාගේ සාමාජික අංකය එලෙසම තබා, ඔහුගේ හෝ ඇයගේ යැපෙන්නෙකුට සාමාජිකත්වය මාරු කරන්න.
        </Typography>

        <Box sx={{ display: "flex", gap: 2, alignItems: "flex-start", mb: 3 }}>
          <TextField
            fullWidth
            type="number"
            label="සාමාජික අංකය"
            value={memberId}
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
          <Box sx={{ border: "1px solid #ddd", borderRadius: 1, p: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: "bold" }}>
              වත්මන් සාමාජිකයා
            </Typography>
            <Typography>සාමාජික අංකය: {member.member_id}</Typography>
            <Typography sx={{ mb: 1 }}>නම: {member.name}</Typography>
            {(member.membershipTransferredDate || (member.transferHistory && member.transferHistory.length > 0)) && (
              <Box sx={{ mb: 2, p: 1.5, bgcolor: "#f5f7fa", borderRadius: 1, border: "1px solid #e0e0e0" }}>
                {member.membershipTransferredDate && (
                  <Typography variant="body2" color="text.secondary">
                    <strong>අවසන් වරට සාමාජිකත්වය මාරු කළ දිනය:</strong>{" "}
                    {formatDisplayDate(member.membershipTransferredDate)}
                  </Typography>
                )}
                {Array.isArray(member.transferHistory) && member.transferHistory.length > 0 && (
                  <Box sx={{ mt: 0.5 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: "bold", display: "block" }}>
                      මාරු කිරීම් ඉතිහාසය:
                    </Typography>
                    {member.transferHistory.map((entry, idx) => (
                      <Typography key={entry._id || idx} variant="caption" color="text.secondary" display="block">
                        • {formatDisplayDate(entry.transferredDate)}:{" "}
                        {[entry.fromName, entry.toName].filter(Boolean).join(" → ")}
                      </Typography>
                    ))}
                  </Box>
                )}
              </Box>
            )}

            {availableDependents.length > 0 ? (
              <>
                <TextField
                  fullWidth
                  select
                  label="නව සාමාජිකයා ලෙස තෝරන්න"
                  value={selectedDependentId}
                  onChange={event => setSelectedDependentId(event.target.value)}
                  sx={{ mb: 2 }}
                >
                  {availableDependents.map(dependent => (
                    <MenuItem key={dependent._id} value={dependent._id}>
                      {dependent.name} ({dependent.relationship})
                    </MenuItem>
                  ))}
                </TextField>
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <DatePicker
                    label="සාමාජිකත්වය මාරු කරන දිනය"
                    value={transferDate}
                    onChange={(newValue) => setTransferDate(newValue)}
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
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  නව සාමාජිකයාට සාපේක්ෂව සබඳතා යාවත්කාලීන කරන්න
                </Typography>
                {remainingDependents.map(dependent => (
                  <TextField
                    key={dependent._id}
                    fullWidth
                    select
                    label={dependent.name}
                    value={relationshipUpdates[dependent._id] || ""}
                    onChange={event => updateRelationship(dependent._id, event.target.value)}
                    sx={{ mb: 2 }}
                  >
                    {relationshipOptions.map(option => (
                      <MenuItem key={option} value={option}>{option}</MenuItem>
                    ))}
                  </TextField>
                ))}
                {!member.dateOfDeath && (
                  <TextField
                    fullWidth
                    select
                    label={`${member.name} ගේ නව සබඳතාවය`}
                    value={relationshipUpdates.formerMember || ""}
                    onChange={event => updateRelationship("formerMember", event.target.value)}
                    sx={{ mb: 2 }}
                  >
                    {relationshipOptions.map(option => (
                      <MenuItem key={option} value={option}>{option}</MenuItem>
                    ))}
                  </TextField>
                )}
                <Alert severity="warning" sx={{ mb: 2 }}>
                  මෙම ක්‍රියාවෙන් තෝරාගත් යැපෙන්නාට මෙම සාමාජික අංකය ලැබේ. ජීවත්ව සිටින වත්මන් සාමාජිකයා ඉහත සබඳතාවය සමඟ යැපෙන්නෙකු ලෙස සුරැකේ.
                </Alert>
                <Button
                  variant="contained"
                  color="warning"
                  onClick={openTransferConfirmation}
                  disabled={!selectedDependentId || transferring}
                >
                  {transferring ? "මාරු කරමින්..." : "සාමාජිකත්වය මාරු කරන්න"}
                </Button>
              </>
            ) : (
              <Alert severity="info">මාරු කිරීමට ජීවත්ව සිටින යැපෙන්නන් නොමැත.</Alert>
            )}
          </Box>
        )}
      </Box>
      <Dialog open={confirmationOpen} onClose={() => setConfirmationOpen(false)}>
        <DialogTitle>සාමාජිකත්වය මාරු කිරීම තහවුරු කරන්න</DialogTitle>
        <DialogContent>
          {(() => {
            const selectedDependent = member?.dependents?.find(
              dependent => dependent._id === selectedDependentId
            )
            const displayDate =
              transferDate && dayjs(transferDate).isValid()
                ? dayjs(transferDate).format("YYYY-MM-DD")
                : ""
            return `${selectedDependent?.name || "තෝරාගත් යැපෙන්නා"} වෙත ${displayDate} දින සිට සාමාජිකත්වය මාරු කරන්නද? සාමාජික අංකය ${member?.member_id || ""} ලෙස පවතිනු ඇත.`
          })()}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmationOpen(false)}>අවලංගු කරන්න</Button>
          <Button color="warning" variant="contained" onClick={transferMembership}>
            තහවුරු කරන්න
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
