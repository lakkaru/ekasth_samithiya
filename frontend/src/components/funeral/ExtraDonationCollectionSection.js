import React, { useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  Grid2,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material"
import {
  AccountBalanceWallet as WalletIcon,
  CameraAlt as CameraAltIcon,
  CheckCircle as CheckCircleIcon,
  Clear as ClearIcon,
  DoneAll as DoneAllIcon,
  Edit as EditIcon,
  LocationOn as LocationIcon,
  Save as SaveIcon,
  Search as SearchIcon,
} from "@mui/icons-material"

export const COLLECTION_STATUS_OPTIONS = [
  { value: "coconut_and_cash", label: "පොල් + මුදල", color: "success" },
  { value: "cash_only", label: "සම්පූර්ණ මුදල (පොල් වෙනුවට)", color: "info" },
  { value: "coconut_only", label: "පොල් පමණයි (මුදල හිඟ)", color: "warning" },
  { value: "cash_no_coconut", label: "මුදල පමණයි (පොල් හිඟ)", color: "warning" },
  { value: "unpaid", label: "ගෙවා නැත (සම්පූර්ණ හිඟ)", color: "error" },
  { value: "custom", label: "වෙනත් / අභිරුචි", color: "default" },
]

export const computeRowAmounts = (row, donationAmount, coconutPrice) => {
  const safeDonation = Math.max(0, Number(donationAmount) || 0)
  const safeCoconut = Math.max(0, Number(coconutPrice) || 0)
  const status = row?.status || "coconut_and_cash"

  switch (status) {
    case "coconut_and_cash":
      return { ...row, status, coconutGiven: true, cashPaid: safeDonation, dueAmount: 0 }
    case "cash_only":
      return {
        ...row,
        status,
        coconutGiven: false,
        cashPaid: safeDonation + safeCoconut,
        dueAmount: 0,
      }
    case "coconut_only":
      return { ...row, status, coconutGiven: true, cashPaid: 0, dueAmount: safeDonation }
    case "cash_no_coconut":
      return { ...row, status, coconutGiven: false, cashPaid: safeDonation, dueAmount: safeCoconut }
    case "unpaid":
      return {
        ...row,
        status,
        coconutGiven: false,
        cashPaid: 0,
        dueAmount: safeDonation + safeCoconut,
      }
    case "custom":
      return {
        ...row,
        status,
        coconutGiven: Boolean(row.coconutGiven),
        cashPaid: row.cashPaid === "" ? "" : Math.max(0, Number(row.cashPaid) || 0),
        dueAmount: row.dueAmount === "" ? "" : Math.max(0, Number(row.dueAmount) || 0),
      }
    default:
      return {
        ...row,
        status: "coconut_and_cash",
        coconutGiven: true,
        cashPaid: safeDonation,
        dueAmount: 0,
      }
  }
}

export function ExtraDonationAreaPanel({
  canEdit,
  allAreas = [],
  areaSummaries = [],
  selectedArea,
  onSelectArea,
  donationAmount,
  defaultDonationAmount,
  coconutPrice,
  onRatesChange,
  areaRows = [],
  isAreaRecorded,
  loadingCollection,
  savingArea,
  hasAreaChanges,
  onRowChange,
  onMarkAllDefault,
  onSaveArea,
  onOpenCameraScanner,
}) {
  const [searchTerm, setSearchTerm] = useState("")

  const summaryByArea = useMemo(() => {
    const map = new Map()
      ; (areaSummaries || []).forEach((s) => map.set(s.area, s))
    return map
  }, [areaSummaries])

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return areaRows
    return areaRows.filter(
      (r) =>
        String(r.member_id).includes(q) ||
        String(r.name || "").toLowerCase().includes(q)
    )
  }, [areaRows, searchTerm])

  const areaPreview = useMemo(() => {
    let coconuts = 0
    let cash = 0
    let due = 0
    let exceptions = 0
    areaRows.forEach((r) => {
      if (r.coconutGiven) coconuts += 1
      cash += Number(r.cashPaid) || 0
      due += Number(r.dueAmount) || 0
      if (r.status !== "coconut_and_cash") exceptions += 1
    })
    return { count: areaRows.length, coconuts, cash, due, exceptions }
  }, [areaRows])

  const recordedAreasCount = (areaSummaries || []).filter((s) => s.isRecorded).length
  const fullCashAmount = Math.max(0, Number(donationAmount) || 0) + Math.max(0, Number(coconutPrice) || 0)

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      {/* Rates Configuration Card */}
      <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
        <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1,
              mb: 2,
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
              මෙම අවමංගල්‍යය සඳහා ගාස්තු සැකසුම්
            </Typography>
            <Chip
              size="small"
              color="info"
              variant="outlined"
              label={`පොල් රහිත සම්පූර්ණ මුදල: රු. ${fullCashAmount.toLocaleString()}`}
              sx={{ fontWeight: 700 }}
            />
          </Box>
          <Grid2 container spacing={2} alignItems="center">
            <Grid2 size={{ xs: 12, sm: 6, md: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="අතිරේක ආධාර මුදල (රු.)"
                value={donationAmount}
                onChange={(e) => onRatesChange("donationAmount", e.target.value)}
                onWheel={(e) => e.target.blur()}
                disabled={!canEdit || savingArea}
                inputProps={{ min: 0 }}
                helperText={`පද්ධති පෙරනිමි අගය: රු. ${Number(defaultDonationAmount || 0).toLocaleString()}`}
              />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="පොල් ගෙඩියක මිල (රු.)"
                value={coconutPrice}
                onChange={(e) => onRatesChange("coconutPrice", e.target.value)}
                onWheel={(e) => e.target.blur()}
                disabled={!canEdit || savingArea}
                inputProps={{ min: 0 }}
                helperText="වෙළඳපොළ මිල අනුව ඇතුළත් කරන්න"
              />
            </Grid2>
            <Grid2 size={{ xs: 12, md: 4 }}>
              <Alert severity="info" sx={{ py: 0.5, borderRadius: 2 }}>
                සාමාන්‍යයෙන් සෑම සාමාජිකයෙකුම <strong>පොල් + මුදල</strong> ලෙස ගෙවිය යුතු වේ. වෙනස් අවස්ථා පමණක් තෝරන්න.
              </Alert>
            </Grid2>
          </Grid2>
        </CardContent>
      </Card>

      {/* Area Selector Card */}
      <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
        <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1,
              mb: 1.5,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
              <LocationIcon fontSize="small" color="primary" />
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                බල ප්‍රදේශය තෝරන්න
              </Typography>
            </Box>
            <Chip
              size="small"
              color={recordedAreasCount === allAreas.length && allAreas.length > 0 ? "success" : "default"}
              variant="outlined"
              label={`සටහන් කළ ප්‍රදේශ: ${recordedAreasCount} / ${allAreas.length}`}
              sx={{ fontWeight: 700 }}
            />
          </Box>

          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 2 }}>
            {allAreas.map((areaName) => {
              const s = summaryByArea.get(areaName)
              const isSelected = selectedArea === areaName
              const isRecorded = Boolean(s?.isRecorded)
              return (
                <Chip
                  key={areaName}
                  label={areaName}
                  icon={isRecorded ? <CheckCircleIcon sx={{ fontSize: 16 }} /> : undefined}
                  color={isSelected ? "primary" : isRecorded ? "success" : "default"}
                  variant={isSelected ? "filled" : isRecorded ? "outlined" : "outlined"}
                  onClick={() => onSelectArea(areaName)}
                  sx={{ fontWeight: isSelected || isRecorded ? 700 : 500 }}
                />
              )
            })}
          </Box>

          <FormControl fullWidth size="small" sx={{ maxWidth: 340 }}>
            <InputLabel id="collection-area-select-label">බල ප්‍රදේශය</InputLabel>
            <Select
              labelId="collection-area-select-label"
              value={selectedArea}
              label="බල ප්‍රදේශය"
              onChange={(e) => onSelectArea(e.target.value)}
            >
              <MenuItem value="">
                <em>බල ප්‍රදේශයක් තෝරන්න</em>
              </MenuItem>
              {allAreas.map((areaName) => {
                const s = summaryByArea.get(areaName)
                return (
                  <MenuItem key={areaName} value={areaName}>
                    {areaName}
                    {s?.isRecorded ? ` ✓ (පොල් ${s.coconuts}, රු. ${s.cashPaid.toLocaleString()})` : ""}
                  </MenuItem>
                )
              })}
            </Select>
          </FormControl>
        </CardContent>
      </Card>

      {/* Area Member Checklist */}
      {!selectedArea ? (
        <Paper
          elevation={0}
          sx={{
            p: { xs: 4, sm: 5 },
            textAlign: "center",
            borderRadius: 3,
            border: "1px dashed #cbd5e1",
            bgcolor: "#f8fafc",
          }}
        >
          <LocationIcon sx={{ fontSize: 44, color: "#94a3b8", mb: 1 }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#334155" }}>
            ප්‍රදේශයේ එකතු කිරීම් සටහන් කිරීමට ඉහත බල ප්‍රදේශයක් තෝරන්න
          </Typography>
        </Paper>
      ) : loadingCollection ? (
        <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 6, gap: 2 }}>
            <CircularProgress size={32} />
            <Typography color="text.secondary">
              {selectedArea} ප්‍රදේශයේ සාමාජික ලැයිස්තුව පූරණය වෙමින් පවතී...
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Paper elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", overflow: "hidden" }}>
          <Box
            sx={{
              px: { xs: 2, sm: 2.5 },
              py: 1.5,
              bgcolor: "#f8fafc",
              borderBottom: "1px solid #e2e8f0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.5,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                {selectedArea}
              </Typography>
              <Chip
                size="small"
                color={isAreaRecorded ? "success" : "warning"}
                variant="outlined"
                label={isAreaRecorded ? "සටහන් කර ඇත" : "තවම සුරැක නැත"}
                sx={{ fontWeight: 600 }}
              />
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              {canEdit && typeof onOpenCameraScanner === "function" && (
                <Button
                  size="small"
                  variant="contained"
                  color="primary"
                  startIcon={<CameraAltIcon fontSize="small" />}
                  onClick={onOpenCameraScanner}
                  disabled={savingArea || areaRows.length === 0}
                  sx={{ textTransform: "none", fontWeight: 700, borderRadius: 2 }}
                >
                  කැමරාවෙන් ස්කෑන් කරන්න
                </Button>
              )}
              {canEdit && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<DoneAllIcon fontSize="small" />}
                  onClick={onMarkAllDefault}
                  disabled={savingArea || areaRows.length === 0}
                  sx={{ textTransform: "none", fontWeight: 600, borderRadius: 2 }}
                >
                  සියල්ල පොල් + මුදල
                </Button>
              )}
              <TextField
                size="small"
                placeholder="අංකය හෝ නම සොයන්න..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                sx={{ minWidth: { xs: "100%", sm: 220 } }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                    endAdornment: searchTerm ? (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setSearchTerm("")}>
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />
            </Box>
          </Box>

          {/* Live Area Preview Strip */}
          <Box
            sx={{
              px: { xs: 2, sm: 2.5 },
              py: 1.25,
              bgcolor: "#eef2ff",
              borderBottom: "1px solid #c7d2fe",
              display: "flex",
              flexWrap: "wrap",
              gap: 2.5,
              alignItems: "center",
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 700, color: "#3730a3" }}>
              සාමාජිකයන්: {areaPreview.count}
            </Typography>
            <Typography variant="caption" sx={{ fontWeight: 700, color: "#15803d" }}>
              පොල් ගෙඩි: {areaPreview.coconuts}
            </Typography>
            <Typography variant="caption" sx={{ fontWeight: 700, color: "#1d4ed8" }}>
              එකතු කළ මුදල: රු. {areaPreview.cash.toLocaleString()}
            </Typography>
            <Typography variant="caption" sx={{ fontWeight: 700, color: areaPreview.due > 0 ? "#b91c1c" : "#475569" }}>
              හිඟ මුදල: රු. {areaPreview.due.toLocaleString()}
            </Typography>
            {areaPreview.exceptions > 0 && (
              <Chip
                size="small"
                color="warning"
                label={`වෙනස් අවස්ථා: ${areaPreview.exceptions}`}
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
              />
            )}
          </Box>

          <TableContainer sx={{ maxHeight: "60vh" }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, bgcolor: "#f8fafc", width: 72 }}>අංකය</TableCell>
                  <TableCell sx={{ fontWeight: 700, bgcolor: "#f8fafc", minWidth: 180 }}>නම</TableCell>
                  <TableCell sx={{ fontWeight: 700, bgcolor: "#f8fafc", minWidth: 230 }}>තත්ත්වය</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700, bgcolor: "#f8fafc", width: 80 }}>පොල්</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f8fafc", minWidth: 120 }}>ගෙවූ මුදල (රු.)</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f8fafc", minWidth: 120 }}>හිඟ මුදල (රු.)</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      ගැළපෙන සාමාජිකයන් හමු නොවීය
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row) => {
                    const isCustom = row.status === "custom"
                    const isException = row.status !== "coconut_and_cash"
                    return (
                      <TableRow
                        key={row.member_id}
                        sx={{
                          bgcolor:
                            row.status === "unpaid"
                              ? "#fef2f2"
                              : isException
                                ? "#fffbeb"
                                : "#ffffff",
                          "&:hover": { bgcolor: "#f5f7ff" },
                        }}
                      >
                        <TableCell sx={{ fontWeight: 700, color: "#3730a3" }}>
                          {row.member_id}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {row.name}
                            </Typography>
                            {row.hasExistingFine && !isAreaRecorded && (
                              <Chip
                                size="small"
                                color="error"
                                variant="outlined"
                                label="පවතින හිඟ"
                                sx={{ height: 20, fontSize: "0.64rem", fontWeight: 700 }}
                              />
                            )}
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Select
                            fullWidth
                            size="small"
                            value={row.status}
                            disabled={!canEdit || savingArea}
                            onChange={(e) =>
                              onRowChange(row.member_id, { status: e.target.value })
                            }
                            sx={{ bgcolor: "#fff", fontSize: "0.84rem" }}
                          >
                            {COLLECTION_STATUS_OPTIONS.map((opt) => (
                              <MenuItem key={opt.value} value={opt.value} sx={{ fontSize: "0.84rem" }}>
                                {opt.label}
                              </MenuItem>
                            ))}
                          </Select>
                        </TableCell>
                        <TableCell align="center">
                          {isCustom ? (
                            <Checkbox
                              size="small"
                              checked={Boolean(row.coconutGiven)}
                              disabled={!canEdit || savingArea}
                              onChange={(e) =>
                                onRowChange(row.member_id, { coconutGiven: e.target.checked })
                              }
                            />
                          ) : row.coconutGiven ? (
                            <Chip
                              size="small"
                              color="success"
                              label="✓"
                              sx={{ minWidth: 32, height: 24, fontWeight: 800 }}
                            />
                          ) : (
                            <Chip
                              size="small"
                              variant="outlined"
                              label="—"
                              sx={{ minWidth: 32, height: 24 }}
                            />
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {isCustom ? (
                            <TextField
                              size="small"
                              type="number"
                              value={row.cashPaid}
                              disabled={!canEdit || savingArea}
                              onChange={(e) =>
                                onRowChange(row.member_id, { cashPaid: e.target.value })
                              }
                              onWheel={(e) => e.target.blur()}
                              inputProps={{ min: 0, style: { textAlign: "right" } }}
                              sx={{ width: 105, bgcolor: "#fff" }}
                            />
                          ) : (
                            <Typography variant="body2" sx={{ fontWeight: 700, color: "#15803d" }}>
                              {Number(row.cashPaid || 0).toLocaleString()}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {isCustom ? (
                            <TextField
                              size="small"
                              type="number"
                              value={row.dueAmount}
                              disabled={!canEdit || savingArea}
                              onChange={(e) =>
                                onRowChange(row.member_id, { dueAmount: e.target.value })
                              }
                              onWheel={(e) => e.target.blur()}
                              inputProps={{ min: 0, style: { textAlign: "right" } }}
                              sx={{ width: 105, bgcolor: "#fff" }}
                            />
                          ) : (
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 700,
                                color: Number(row.dueAmount) > 0 ? "#b91c1c" : "#64748b",
                              }}
                            >
                              {Number(row.dueAmount || 0).toLocaleString()}
                            </Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {canEdit && (
            <>
              <Divider />
              <Box
                sx={{
                  px: { xs: 2, sm: 2.5 },
                  py: 1.75,
                  bgcolor: "#f8fafc",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1.5,
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  සුරැකීමෙන් පසු හිඟ මුදල් සාමාජිකයන්ගේ දඩ ලැයිස්තුවට සහ මුළු මුදල ආදායම් ලේඛනයට ස්වයංක්‍රීයව යාවත්කාලීන වේ.
                </Typography>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={savingArea ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                  onClick={onSaveArea}
                  disabled={savingArea || areaRows.length === 0 || (isAreaRecorded && !hasAreaChanges)}
                  sx={{ textTransform: "none", fontWeight: 700, borderRadius: 2, px: 3 }}
                >
                  {savingArea ? "සුරකිමින්..." : `${selectedArea} එකතු කිරීම සුරකින්න`}
                </Button>
              </Box>
            </>
          )}
        </Paper>
      )}
    </Box>
  )
}

export function ExtraDonationSummaryPanel({
  areaSummaries = [],
  grandTotals = {},
  incomeId = null,
  canEdit,
  onJumpToArea,
}) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {/* Income Ledger Status Banner */}
      <Alert
        severity={incomeId ? "success" : "info"}
        icon={<WalletIcon />}
        sx={{ borderRadius: 2.5 }}
      >
        {incomeId ? (
          <>
            <strong>ආදායම් ලේඛනයට සම්බන්ධ කර ඇත:</strong>{" "}
            &ldquo;අවමංගල්‍යයක් සඳහා අතිරේක ආධාර&rdquo; — රු.{" "}
            <strong>{Number(grandTotals.totalCash || 0).toLocaleString()}</strong>{" "}
            (මාසික ආදායම්/වියදම් වාර්තාවේ දැක්වේ)
          </>
        ) : (
          "ප්‍රදේශ එකතු කිරීම් සුරැකූ පසු, එකතු කළ මුළු මුදල ස්වයංක්‍රීයව ආදායම් ලේඛනයට (අවමංගල්‍යයක් සඳහා අතිරේක ආධාර) ඇතුළත් වේ."
        )}
      </Alert>

      <Paper elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>බල ප්‍රදේශය</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>තත්ත්වය</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>සාමාජිකයන්</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>පොල් ගෙඩි</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>එකතු කළ මුදල (රු.)</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>හිඟ මුදල (රු.)</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, bgcolor: "#f1f5f9" }}>ක්‍රියාව</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {areaSummaries.map((item) => (
                <TableRow
                  key={item.area}
                  sx={{
                    bgcolor: item.isRecorded ? "#f0fdf4" : "#ffffff",
                    "&:hover": { bgcolor: "#eef2ff" },
                  }}
                >
                  <TableCell sx={{ fontWeight: 600 }}>{item.area}</TableCell>
                  <TableCell align="center">
                    <Chip
                      size="small"
                      color={item.isRecorded ? "success" : "default"}
                      variant={item.isRecorded ? "filled" : "outlined"}
                      label={item.isRecorded ? "සටහන් කළා" : "බලාපොරොත්තු වේ"}
                      sx={{ fontWeight: 600, fontSize: "0.72rem" }}
                    />
                  </TableCell>
                  <TableCell align="right">{item.isRecorded ? item.memberCount : "—"}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, color: "#15803d" }}>
                    {item.isRecorded ? item.coconuts : "—"}
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, color: "#1d4ed8" }}>
                    {item.isRecorded ? item.cashPaid.toLocaleString() : "—"}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      fontWeight: 700,
                      color: item.dueAmount > 0 ? "#b91c1c" : "#64748b",
                    }}
                  >
                    {item.isRecorded ? item.dueAmount.toLocaleString() : "—"}
                  </TableCell>
                  <TableCell align="center">
                    <Button
                      size="small"
                      variant={item.isRecorded ? "outlined" : "contained"}
                      startIcon={item.isRecorded ? <EditIcon fontSize="small" /> : undefined}
                      onClick={() => onJumpToArea(item.area)}
                      sx={{ textTransform: "none", fontWeight: 600, borderRadius: 2 }}
                    >
                      {item.isRecorded ? (canEdit ? "සංස්කරණය" : "බලන්න") : canEdit ? "ඇතුළත් කරන්න" : "බලන්න"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              <TableRow sx={{ bgcolor: "#eef2ff" }}>
                <TableCell sx={{ fontWeight: 800, color: "#1e1b4b" }}>මුළු එකතුව</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, color: "#3730a3" }}>
                  {grandTotals.recordedAreasCount || 0} / {grandTotals.totalAreasCount || areaSummaries.length}
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 800 }}>
                  {grandTotals.totalRecordedMembers || 0}
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 800, color: "#15803d" }}>
                  {Number(grandTotals.totalCoconuts || 0).toLocaleString()}
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 800, color: "#1d4ed8" }}>
                  {Number(grandTotals.totalCash || 0).toLocaleString()}
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 800, color: "#b91c1c" }}>
                  {Number(grandTotals.totalDue || 0).toLocaleString()}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Box>
  )
}
