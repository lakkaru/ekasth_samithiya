import React, { useState } from "react"
import Layout from "../../components/layout"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Radio,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  DeleteOutline as DeleteOutlineIcon,
  Edit as EditIcon,
  Lock as LockIcon,
} from "@mui/icons-material"
import StickyHeadTable from "../../components/StickyHeadTable"
import BasicDatePicker from "../../components/common/basicDatePicker"
import dayjs from "dayjs"

import { navigate } from "gatsby"
import api from "../../utils/api"
import loadable from "@loadable/component"
const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

export default function DeathById() {
  //un authorized access preventing
  const [roles, setRoles] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [memberId, setMemberId] = useState("")
  //   const [member, setMember] = useState({})
  const [familyRegister, setFamilyRegister] = useState([])
  const [selectedDeath, setSelectedDeath] = useState(null) 
  const [selectedDate, setSelectedDate] = useState(dayjs()) 
  const [funeral, setFuneral] = useState(false) 
  const [disableAdd, setDisableAdd] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [actionLoading, setActionLoading] = useState(false)
  const [removeDialog, setRemoveDialog] = useState({ open: false, index: null, member: null })
  const [editDateDialog, setEditDateDialog] = useState({ open: false, index: null, member: null, date: dayjs() })

  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    setIsAuthenticated(isAuthenticated)
    setRoles(roles)
    if (!isAuthenticated || !roles.includes("vice-secretary")) {
      navigate("/login/user-login")
    }
  }

  // Table columns definition
  const columnsArray = [
    { id: "name", label: "පවුල් නම ලේඛනය", minWidth: 170 },
    { id: "relationship", label: "නෑකම", minWidth: 100 },
    { id: "select", label: "මරණය", minWidth: 50 }, // Column for radio buttons
  ]

  // Fetch member and family data by member ID
  const getMemberById = () => {
    if (!memberId) return // Prevent fetching if no ID is provided
    setError("")
    api
      .get(`${baseUrl}/member/getFamily/${memberId}`)
      .then(response => {
        setFamilyRegister(response?.data?.FamilyRegister || [])
      })
      .catch(error => {
        setError(error.response?.data?.message || "සාමාජික පවුල් තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය")
      })
  }

  // Map family data and conditionally render the radio button
  const dataArray = familyRegister.map((familyMember, index) => ({
    ...familyMember,
    select: !familyMember.dateOfDeath ? (
      <Radio
        checked={selectedDeath === index}
        // Toggle selection: clicking an already-selected radio will unselect
        onClick={() => {
          setSelectedDeath(prev => (prev === index ? null : index))
          setDisableAdd(false)
        }}
        value={index}
        name="death-selection"
      />
    ) : (
      // Show formatted date with safe date edit and guarded removal
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {dayjs(familyMember.dateOfDeath).format("DD/MMM/YYYY")}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          startIcon={<EditIcon fontSize="small" />}
          onClick={() =>
            setEditDateDialog({
              open: true,
              index,
              member: familyMember,
              date: dayjs(familyMember.dateOfDeath),
            })
          }
          sx={{ textTransform: "none" }}
        >
          දිනය සංස්කරණය
        </Button>
        {familyMember.canRemoveDeath === false ? (
          <Tooltip title={(familyMember.removeBlockReasons || ["අදාළ දත්ත ඇතුළත් කර ඇත"]).join(" • ")}>
            <span>
              <Button
                size="small"
                variant="outlined"
                color="error"
                startIcon={<LockIcon fontSize="small" />}
                disabled
                sx={{ textTransform: "none" }}
              >
                ඉවත් කරන්න
              </Button>
            </span>
          </Tooltip>
        ) : (
          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<DeleteOutlineIcon fontSize="small" />}
            onClick={() => setRemoveDialog({ open: true, index, member: familyMember })}
            sx={{ textTransform: "none" }}
          >
            ඉවත් කරන්න
          </Button>
        )}
      </Box>
    ), // Show date if already dead
  }))

  //   console.log("Mapped Data Array:", dataArray) // Debug mapped data array
  // console.log('selected death: ', selectedDeath)
  //   console.log("selected death: ", familyRegister[selectedDeath])

  const handleAdd = () => {
    if (selectedDeath === 0) {
      //   console.log("member death")
      api.post(`${baseUrl}/member/updateDiedStatus`, {
        _id: familyRegister[0]._id,
        dateOfDeath: selectedDate,
      })
        .then(response => {
          console.log("Death updated.")
          // disable add UI until user selects another person
          setDisableAdd(true)
          // create a funeral event for this death
          const payload = {
            date: selectedDate ? selectedDate.toISOString() : null,
            member_id: familyRegister[0]._id,
            deceased_id: "member",
            cemeteryAssignments: [],
            funeralAssignments: [],
            removedMembers: [],
          }
          api
            .post(`${baseUrl}/funeral/createFuneral`, payload)
            .then(() => {
              setFuneral(true)
            })
            .catch(err => {
              console.error('Error creating funeral:', err)
            })
        })
        .catch(error => {
          console.error("Death update error:", error)
        })
    } else {
      //   console.log("family member death")
      api.post(`${baseUrl}/member/updateDependentDiedStatus`, {
        _id: familyRegister[selectedDeath]._id,
        dateOfDeath: selectedDate,
      })
        .then(response => {
          console.log("Dependent death updated.")
          // disable add UI until user selects another person
          setDisableAdd(true)
          // create funeral for dependent death (member_id is main member)
          const payload = {
            date: selectedDate ? selectedDate.toISOString() : null,
            member_id: familyRegister[0]._id,
            deceased_id: familyRegister[selectedDeath]._id,
            cemeteryAssignments: [],
            funeralAssignments: [],
            removedMembers: [],
          }
          api
            .post(`${baseUrl}/funeral/createFuneral`, payload)
            .then(() => {
              setFuneral(true)
            })
            .catch(err => {
              console.error('Error creating funeral for dependent:', err)
            })
        })
        .catch(error => {
          console.error("Dependent death update error:", error)
        })
    }
    getMemberById()
  }

  // Atomically validate and remove/clear death for member or dependent
  const handleConfirmRemoveDeath = async () => {
    const { index, member: target } = removeDialog
    if (index === null || !target || !familyRegister[0]) return

    setActionLoading(true)
    setError("")
    setSuccess("")
    try {
      const response = await api.post(`${baseUrl}/funeral/safeRemoveDeath`, {
        memberObjectId: familyRegister[0]._id,
        deceasedObjectId: target._id,
        isMember: index === 0,
      })
      setSelectedDeath(null)
      setSelectedDate(dayjs())
      setFuneral(false)
      setDisableAdd(false)
      setRemoveDialog({ open: false, index: null, member: null })
      setSuccess(response.data?.message || "මරණ වාර්තාව සහ අවමංගල්‍යය සාර්ථකව ඉවත් කරන ලදී.")
      getMemberById()
    } catch (err) {
      const blockers = err.response?.data?.blockers
      const msg = err.response?.data?.message || "මරණ වාර්තාව ඉවත් කිරීමේදී දෝෂයක් ඇති විය."
      setError(blockers && blockers.length > 0 ? `${msg} (${blockers.join(" • ")})` : msg)
      setRemoveDialog({ open: false, index: null, member: null })
    } finally {
      setActionLoading(false)
    }
  }

  const handleConfirmEditDate = async () => {
    const { index, member: target, date } = editDateDialog
    if (index === null || !target || !familyRegister[0] || !date || !date.isValid()) return

    setActionLoading(true)
    setError("")
    setSuccess("")
    try {
      const response = await api.patch(`${baseUrl}/funeral/updateDeathDate`, {
        memberObjectId: familyRegister[0]._id,
        deceasedObjectId: target._id,
        isMember: index === 0,
        dateOfDeath: date.toISOString(),
      })
      setEditDateDialog({ open: false, index: null, member: null, date: dayjs() })
      setSuccess(response.data?.message || "මරණ / අවමංගල්‍ය දිනය සාර්ථකව යාවත්කාලීන කරන ලදී.")
      getMemberById()
    } catch (err) {
      setError(err.response?.data?.message || "දිනය යාවත්කාලීන කිරීමේදී දෝෂයක් ඇති විය.")
    } finally {
      setActionLoading(false)
    }
  }

  const handleFuneral = () => {
    console.log("Funeral")
    // navigate to assignment page and request auto-population of assignments
    const memberObj = familyRegister[0]
    const deceasedObj =
      selectedDeath === 0
        ? { name: familyRegister[0]?.name, id: "member", isMember: true }
        : {
            name: familyRegister[selectedDeath]?.name,
            id: familyRegister[selectedDeath]?._id,
            isMember: false,
            relationship: familyRegister[selectedDeath]?.relationship || "",
          }

    navigate("/funeral/assignment", {
      state: {
        autoPopulate: true,
        member: {
          _id: memberObj?._id,
          name: memberObj?.name,
          member_id: memberId || memberObj?.member_id,
          area: memberObj?.area,
        },
        deceased: deceasedObj,
        date: selectedDate ? selectedDate.toISOString() : null,
      },
    })
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <section>
        {error && (
          <Alert severity="error" onClose={() => setError("")} sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" onClose={() => setSuccess("")} sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}
        {/* Search Section */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "flex-start",
            alignItems: "center",
            padding: "20px",
            gap: 1,
          }}
        >
          {/* <Typography>සාමාජික අංකය</Typography> */}
          <TextField
            id="outlined-basic"
            label="සාමාජික අංකය"
            variant="outlined"
            type="number"
            value={memberId}
            onChange={e => {
              setMemberId(e.target.value)
              setFamilyRegister([])
            }}
            onKeyDown={e => {
              if (e.key === "Enter" && memberId) {
                e.preventDefault()
                e.target.blur()
                getMemberById()
              }
            }}
            onWheel={e => e.target.blur()}
            inputProps={{
              min: 0, // Optional: Set minimum value if needed
              style: {
                MozAppearance: "textfield", // For Firefox
              },
            }}
            sx={{
              maxWidth: "150px",
              "& input[type=number]": {
                MozAppearance: "textfield", // Fix for Firefox
              },
              "& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button":
                {
                  WebkitAppearance: "auto", // Ensure arrows are visible in Chrome/Edge
                },
            }}
          />

          <Button variant="contained" onClick={getMemberById}>
            සොයන්න
          </Button>
          {familyRegister[selectedDeath] && !disableAdd && (
            <>
              <Typography
                sx={{ textAlign: "right" }}
              >{`${familyRegister[selectedDeath]?.name} ගේ මරණය`}</Typography>
              <BasicDatePicker
                heading={"දිනය"}
                selectedDate={selectedDate}
                setSelectedDate={setSelectedDate}
              ></BasicDatePicker>
              <Button variant="contained" onClick={handleAdd}>
                එකතු කරන්න
              </Button>
            </>
          )}
        </Box>
        <hr />

        {/* Family Table */}
        <StickyHeadTable
          columnsArray={columnsArray}
          dataArray={dataArray}
          headingAlignment={"left"}
          dataAlignment={"left"}
          totalRow={false}
        />
        {funeral && (
          <Button variant="contained" onClick={handleFuneral} sx={{ mt: 2 }}>
            අවමංගල්‍ය පැවරුම්
          </Button>
        )}

        {/* Guarded Remove Confirmation Dialog */}
        <Dialog
          open={removeDialog.open}
          onClose={() => !actionLoading && setRemoveDialog({ open: false, index: null, member: null })}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle>මරණ වාර්තාව ඉවත් කිරීම</DialogTitle>
          <DialogContent>
            <Typography>
              <strong>{removeDialog.member?.name}</strong> (
              {removeDialog.member?.dateOfDeath
                ? dayjs(removeDialog.member.dateOfDeath).format("YYYY-MM-DD")
                : ""}
              ) ගේ මරණ වාර්තාව සහ අදාළ අවමංගල්‍ය සටහන ඉවත් කිරීමට අවශ්‍යද?
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              පැවරීම්, පැමිණීම්, දඩ හෝ අතිරේක ආධාර හිඟ සටහන් නොමැති බැවින් මෙය ආරක්ෂිතව ඉවත් කළ හැක.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() => setRemoveDialog({ open: false, index: null, member: null })}
              disabled={actionLoading}
            >
              අවලංගු කරන්න
            </Button>
            <Button
              onClick={handleConfirmRemoveDeath}
              color="error"
              variant="contained"
              disabled={actionLoading}
              startIcon={actionLoading ? <CircularProgress size={16} color="inherit" /> : null}
            >
              ඉවත් කරන්න
            </Button>
          </DialogActions>
        </Dialog>

        {/* Edit Death / Funeral Date Dialog */}
        <Dialog
          open={editDateDialog.open}
          onClose={() =>
            !actionLoading &&
            setEditDateDialog({ open: false, index: null, member: null, date: dayjs() })
          }
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle>මරණ / අවමංගල්‍ය දිනය සංස්කරණය</DialogTitle>
          <DialogContent>
            <Typography variant="body2" sx={{ mb: 2 }}>
              <strong>{editDateDialog.member?.name}</strong> සඳහා නව දිනය තෝරන්න:
            </Typography>
            <BasicDatePicker
              heading={"දිනය"}
              selectedDate={editDateDialog.date}
              setSelectedDate={(newDate) =>
                setEditDateDialog((prev) => ({ ...prev, date: newDate }))
              }
            />
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() =>
                setEditDateDialog({ open: false, index: null, member: null, date: dayjs() })
              }
              disabled={actionLoading}
            >
              අවලංගු කරන්න
            </Button>
            <Button
              onClick={handleConfirmEditDate}
              variant="contained"
              disabled={
                actionLoading ||
                !editDateDialog.date?.isValid() ||
                editDateDialog.date.format("YYYY-MM-DD") ===
                  (editDateDialog.member?.dateOfDeath &&
                  dayjs(editDateDialog.member.dateOfDeath).isValid()
                    ? dayjs(editDateDialog.member.dateOfDeath).format("YYYY-MM-DD")
                    : "")
              }
              startIcon={actionLoading ? <CircularProgress size={16} color="inherit" /> : null}
            >
              සුරකින්න
            </Button>
          </DialogActions>
        </Dialog>
      </section>
    </Layout>
  )
}
