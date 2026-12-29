import React, { useState } from "react"
import { Box, Button, TextField, MenuItem, Grid, Typography, Chip } from "@mui/material"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"
import dayjs from "dayjs"
import ConfirmDialog from "../common/ConfirmDialog"

const relationshipOptions = [
  "පියා", "මව", "බිරිඳ", "සැමියා", "දුව", "පුතා", "සහෝදරයා", "සහෝදරිය", "කලත්‍රයාගේ පියා", "කලත්‍රයාගේ මව", "වෙනත්"
]

export default function DependentForm({ dependent, onChange, onRemove, showRemove, showDateOfDeath = false }) {
  const isDeceased = Boolean(dependent.dateOfDeath)
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <Box
      sx={{
        border: isDeceased ? "1px solid #ef9a9a" : "1px solid #eee",
        borderRadius: 2,
        p: 2,
        mb: 2,
        background: isDeceased ? "#fff5f5" : "#fafafa",
      }}
    >
      {(isDeceased || dependent.isRepresentative) && (
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
          {isDeceased && (
            <Chip
              label={`මියගොස් ඇත — ${dayjs(dependent.dateOfDeath).format("YYYY-MM-DD")}`}
              color="error"
              size="small"
              sx={{ fontWeight: 600 }}
            />
          )}
          {dependent.isRepresentative && !isDeceased && (
            <Chip
              label="නියෝජිතයා (Representative)"
              color="primary"
              size="small"
              sx={{ fontWeight: 600 }}
            />
          )}
        </Box>
      )}
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <TextField
            fullWidth
            label="නම"
            name="name"
            value={dependent.name}
            onChange={onChange}
            required
            placeholder="නම ඇතුලත් කරන්න"
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            fullWidth
            select
            label="සබඳතාවය"
            name="relationship"
            value={dependent.relationship}
            onChange={onChange}
            required
          >
            {relationshipOptions.map(opt => (
              <MenuItem key={opt} value={opt}>{opt}</MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid item xs={12} sm={6}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DatePicker
              label="උපන් දිනය"
              value={dependent.birthday}
              onChange={date => onChange({ target: { name: "birthday", value: date } })}
              format="YYYY-MM-DD"
              slotProps={{ textField: { fullWidth: true } }}
            />
          </LocalizationProvider>
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            fullWidth
            label="ජාතික හැඳුනුම්පත් අංකය"
            name="nic"
            value={dependent.nic}
            onChange={onChange}
            placeholder="123456789V හෝ 123456789012"
          />
        </Grid>
        {showDateOfDeath && (
          <Grid item xs={12} sm={6}>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DatePicker
                label="මරණ දිනය"
                value={dependent.dateOfDeath}
                onChange={date => onChange({ target: { name: "dateOfDeath", value: date } })}
                format="YYYY-MM-DD"
                slotProps={{
                  textField: { fullWidth: true },
                  field: { clearable: true },
                }}
              />
            </LocalizationProvider>
          </Grid>
        )}
        {showRemove && !isDeceased && (
          <Grid item xs={12}>
            <Button color="error" variant="outlined" onClick={() => setConfirmOpen(true)} sx={{ mt: 1 }}>
              ඉවත් කරන්න
            </Button>
          </Grid>
        )}
      </Grid>
      <ConfirmDialog
        open={confirmOpen}
        title="යැපෙන්නා ඉවත් කිරීම"
        message={
          dependent.name
            ? `"${dependent.name}"${dependent.relationship ? ` (${dependent.relationship})` : ""} යැපෙන්නා ලැයිස්තුවෙන් ඉවත් කරන්නද?`
            : "මෙම යැපෙන්නා ලැයිස්තුවෙන් ඉවත් කරන්නද?"
        }
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false)
          if (onRemove) onRemove()
        }}
      />
    </Box>
  )
}
