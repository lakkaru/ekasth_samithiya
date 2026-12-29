import React, { useEffect, useState } from "react"
import {
  Box,
  Button,
  Grid2,
  IconButton,
  Paper,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteIcon from "@mui/icons-material/Delete"
import ConfirmDialog from "../common/ConfirmDialog"

/**
 * Editable list of paid-free coverage years for a member.
 */
export default function PaidFreeYearsSection({
  paidFreeYears = [],
  paidFreeAnnualFee = 15000,
  onChange,
}) {
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()))
  const [newAmount, setNewAmount] = useState(String(paidFreeAnnualFee))
  const [yearToRemove, setYearToRemove] = useState(null)

  useEffect(() => {
    setNewAmount(String(paidFreeAnnualFee))
  }, [paidFreeAnnualFee])

  const sortedYears = [...(paidFreeYears || [])].sort(
    (a, b) => Number(a.year) - Number(b.year)
  )

  const handleAddYear = () => {
    const parsedYear = parseInt(newYear, 10)
    if (!Number.isInteger(parsedYear) || parsedYear < 2020 || parsedYear > 2100) {
      return
    }
    const parsedAmount = Number(newAmount)
    const amount =
      Number.isFinite(parsedAmount) && parsedAmount >= 0
        ? parsedAmount
        : paidFreeAnnualFee

    const filtered = sortedYears.filter((e) => Number(e.year) !== parsedYear)
    onChange(
      [...filtered, { year: parsedYear, amount }].sort(
        (a, b) => Number(a.year) - Number(b.year)
      )
    )
  }

  const handleAmountChange = (year, rawVal) => {
    const parsed = rawVal === "" ? 0 : Number(rawVal)
    const amount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
    onChange(
      sortedYears.map((e) =>
        Number(e.year) === Number(year) ? { ...e, amount } : e
      )
    )
  }

  const handleRemoveYear = (year) => {
    onChange(sortedYears.filter((e) => Number(e.year) !== Number(year)))
  }

  return (
    <Paper
      variant="outlined"
      sx={{ p: 2.5, borderRadius: 2, background: "#f0f9ff", borderColor: "#90caf9" }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1,
          mb: 1,
        }}
      >
        <Typography variant="h6" sx={{ color: "#0277bd" }}>
          මුදල් ගෙවීම මගින් නිදහස් වූ වසර (Paid-Free Years)
        </Typography>
        <Typography variant="body2" fontWeight="bold" color="primary">
          වාර්ෂික නිදහස් ගාස්තුව: රු. {Number(paidFreeAnnualFee || 15000).toLocaleString()}
        </Typography>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        ලැයිස්තුගත කර ඇති වසර සඳහා මාසික සාමාජික ගාස්තු වෙනුවට වාර්ෂික නිදහස් ගාස්තුව අය කෙරේ. අනෙකුත් වසර සඳහා සාමාන්‍ය මාසික ගාස්තුව අදාළ වේ.
      </Typography>

      {sortedYears.length > 0 && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 2 }}>
          {sortedYears.map((entry) => (
            <Box
              key={entry.year}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                bgcolor: "#fff",
                p: 1.25,
                borderRadius: 1,
                border: "1px solid #cce7ff",
              }}
            >
              <Typography variant="subtitle2" sx={{ minWidth: 72, fontWeight: 700 }}>
                {entry.year} වසර
              </Typography>
              <TextField
                size="small"
                type="number"
                label="ගාස්තුව (රු.)"
                inputProps={{ min: 0 }}
                value={entry.amount}
                onChange={(e) => handleAmountChange(entry.year, e.target.value)}
                sx={{ width: 170 }}
              />
              <Box sx={{ flexGrow: 1 }} />
              <IconButton
                size="small"
                color="error"
                aria-label={`${entry.year} ඉවත් කරන්න`}
                onClick={() => setYearToRemove(entry.year)}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
        </Box>
      )}

      <Grid2 container spacing={1.5} alignItems="center">
        <Grid2 size={{ xs: 12, sm: 4 }}>
          <TextField
            fullWidth
            size="small"
            type="number"
            label="වසර"
            inputProps={{ min: 2020, max: 2100 }}
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
          />
        </Grid2>
        <Grid2 size={{ xs: 12, sm: 4 }}>
          <TextField
            fullWidth
            size="small"
            type="number"
            label="ගාස්තුව (රු.)"
            inputProps={{ min: 0 }}
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
          />
        </Grid2>
        <Grid2 size={{ xs: 12, sm: 4 }}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={handleAddYear}
            sx={{ textTransform: "none", bgcolor: "#fff" }}
          >
            වසර එක් කරන්න
          </Button>
        </Grid2>
      </Grid2>
      <ConfirmDialog
        open={yearToRemove !== null}
        title="නිදහස් වසර ඉවත් කිරීම"
        message={`${yearToRemove} වසර මුදල් ගෙවා නිදහස් වූ වසර ලැයිස්තුවෙන් ඉවත් කරන්නද?`}
        onClose={() => setYearToRemove(null)}
        onConfirm={() => {
          handleRemoveYear(yearToRemove)
          setYearToRemove(null)
        }}
      />
    </Paper>
  )
}
