import React, { useState, useMemo, useEffect } from "react"
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  TextField,
  Alert,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
  Grid,
  Tooltip,
  Checkbox,
  FormControlLabel,
} from "@mui/material"
import ContentCopyIcon from "@mui/icons-material/ContentCopy"
import CheckCircleIcon from "@mui/icons-material/CheckCircle"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import PlaylistAddCheckIcon from "@mui/icons-material/PlaylistAddCheck"
import AddIcon from "@mui/icons-material/Add"
import RemoveIcon from "@mui/icons-material/Remove"
import {
  FUNERAL_SHEET_PAGE_SIZE,
  parseFuneralSheetInput,
  validateFuneralAttendanceImport,
} from "../../utils/funeralAttendanceImportHelper"

const FUNERAL_AI_PROMPT = `Extract funeral attendance from the attached A4 attendance sheet image and return ONLY valid JSON.

Each A4 page has:
- 4 solid black corner registration squares (use them to align/orient the page).
- A metadata banner near the top: "SHEET: FUNERAL-ATT | PAGE X/Y | IDs A–B | LEFT: L1–L2 | RIGHT: R1–R2".
- TWO side-by-side 4-column tables framed by thick black borders, with darker horizontal group dividers every 5 rows:
  1) අංකය (Member ID)
  2) නම (Name)
  3) ප්‍රදේශය (Area)
  4) ✓ (Dedicated square tick box □)

Instructions:
- Read the LEFT table top-to-bottom (matching LEFT range in the banner), then the RIGHT table top-to-bottom (matching RIGHT range).
- Include ONLY member IDs whose square box (□) has a handwritten tick (✓), slash, or mark inside it (including grayed-out exempt rows if their □ box is ticked).
- Ignore empty boxes, blank/deactivated rows marked "—", and tiny pre-printed exempt abbreviations ("නිද.", "පැ.නි", "මු.නි", "අව.නි", "නිල.") when the □ box is empty.
- If there is a handwritten "පැමිණීම (Count)" at the bottom of the left/right columns, include them under "column_counts" (otherwise use null).

Return ONLY JSON in this exact format:
{
  "attended_member_ids": [2, 5, 11, 18],
  "column_counts": {
    "left": null,
    "right": null
  }
}`

export default function FuneralAttendanceJsonImporter({
  open,
  onClose,
  funeralLabel = "",
  memberIds = [],
  membersWithStatus = [],
  columnRanges = [],
  onApplyAttendance,
}) {
  const [step, setStep] = useState(0) // 0 = Paste JSON, 1 = Verify & Confirm
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [inputMode, setInputMode] = useState("per-page") // "per-page" | "combined"
  const [combinedRaw, setCombinedRaw] = useState("")
  const [pagesRaw, setPagesRaw] = useState({})

  // Step 1 review state
  const [workingIds, setWorkingIds] = useState([])
  const [expectedColumnCounts, setExpectedColumnCounts] = useState({})
  const [quickAdjustId, setQuickAdjustId] = useState("")
  const [acknowledgeWarnings, setAcknowledgeWarnings] = useState(false)

  const maxMemberId = useMemo(
    () => (memberIds.length > 0 ? Math.max(...memberIds) : 100),
    [memberIds]
  )
  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(maxMemberId / FUNERAL_SHEET_PAGE_SIZE)),
    [maxMemberId]
  )

  useEffect(() => {
    if (open) {
      setStep(0)
      setCopiedPrompt(false)
      setAcknowledgeWarnings(false)
    }
  }, [open])

  const combinedParsed = useMemo(() => parseFuneralSheetInput(combinedRaw), [combinedRaw])

  const pagesParsed = useMemo(() => {
    const pages = []
    for (let i = 0; i < totalPages; i++) {
      const pageIndex = i + 1
      const startId = i * FUNERAL_SHEET_PAGE_SIZE + 1
      const endId = (i + 1) * FUNERAL_SHEET_PAGE_SIZE
      const raw = pagesRaw[pageIndex] || ""
      const parsed = parseFuneralSheetInput(raw)
      pages.push({ pageIndex, startId, endId, ...parsed })
    }
    return pages
  }, [pagesRaw, totalPages])

  const mergedIds = useMemo(() => {
    if (inputMode === "combined") {
      return combinedParsed.ids
    }
    const all = new Set()
    pagesParsed.forEach((p) => p.ids.forEach((id) => all.add(id)))
    return Array.from(all).sort((a, b) => a - b)
  }, [inputMode, combinedParsed, pagesParsed])

  const hasParseErrors = useMemo(() => {
    if (inputMode === "combined") return Boolean(combinedParsed.error)
    return pagesParsed.some((p) => Boolean(p.error))
  }, [inputMode, combinedParsed, pagesParsed])

  const canProceed =
    !hasParseErrors &&
    memberIds.length > 0 &&
    (inputMode === "combined" ? !combinedParsed.isEmpty : pagesParsed.some((p) => !p.isEmpty))

  const validation = useMemo(() => {
    if (step !== 1) return null
    return validateFuneralAttendanceImport({
      allMemberIds: memberIds,
      membersWithStatus,
      importedIds: workingIds,
      pagesMeta: inputMode === "per-page" ? pagesParsed : null,
      columnRanges,
      expectedColumnCounts,
    })
  }, [
    step,
    memberIds,
    membersWithStatus,
    workingIds,
    inputMode,
    pagesParsed,
    columnRanges,
    expectedColumnCounts,
  ])

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(FUNERAL_AI_PROMPT)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2500)
    } catch (_) {
      // Ignore clipboard failures in non-HTTPS contexts
    }
  }

  const handleVerifyPreview = () => {
    setWorkingIds(mergedIds)

    const initialExpected = {}
    if (inputMode === "per-page") {
      pagesParsed.forEach((page) => {
        const leftIdx = (page.pageIndex - 1) * 2
        const rightIdx = (page.pageIndex - 1) * 2 + 1
        if (page.columnCounts?.left !== null && page.columnCounts?.left !== undefined) {
          initialExpected[leftIdx] = String(page.columnCounts.left)
        }
        if (page.columnCounts?.right !== null && page.columnCounts?.right !== undefined) {
          initialExpected[rightIdx] = String(page.columnCounts.right)
        }
      })
    } else if (combinedParsed.columnCounts) {
      if (combinedParsed.columnCounts.left !== null && combinedParsed.columnCounts.left !== undefined) {
        initialExpected[0] = String(combinedParsed.columnCounts.left)
      }
      if (combinedParsed.columnCounts.right !== null && combinedParsed.columnCounts.right !== undefined) {
        initialExpected[1] = String(combinedParsed.columnCounts.right)
      }
    }

    setExpectedColumnCounts(initialExpected)
    setQuickAdjustId("")
    setAcknowledgeWarnings(false)
    setStep(1)
  }

  const handleAddPresentId = () => {
    const id = parseInt(quickAdjustId, 10)
    if (!Number.isInteger(id) || id <= 0) return
    setWorkingIds((prev) => Array.from(new Set([...prev, id])).sort((a, b) => a - b))
    setQuickAdjustId("")
  }

  const handleRemovePresentId = () => {
    const id = parseInt(quickAdjustId, 10)
    if (!Number.isInteger(id) || id <= 0) return
    setWorkingIds((prev) => prev.filter((item) => item !== id))
    setQuickAdjustId("")
  }

  const requiresAcknowledgement =
    validation && (validation.hasMissingPages || validation.hasColumnMismatches)

  const canApply =
    validation && (!requiresAcknowledgement || acknowledgeWarnings)

  const handleConfirmApply = () => {
    if (!validation) return
    onApplyAttendance({
      presentIds: validation.validPresentIds,
      summary: validation.summary,
    })
    onClose()
  }

  const handleClear = () => {
    setCombinedRaw("")
    setPagesRaw({})
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <PlaylistAddCheckIcon color="primary" />
          <Typography variant="h6" component="span">
            {step === 0
              ? "Import Funeral Attendance from JSON (NotebookLM)"
              : "Verify Column Counts & Confirm Funeral Attendance"}
          </Typography>
        </Box>
        {funeralLabel && (
          <Chip label={funeralLabel} size="small" color="primary" variant="outlined" />
        )}
      </DialogTitle>

      <DialogContent dividers>
        {step === 0 && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Alert
              severity="info"
              action={
                <Tooltip title="Copy prompt to paste into NotebookLM or Gemini">
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={copiedPrompt ? <CheckCircleIcon /> : <ContentCopyIcon />}
                    onClick={handleCopyPrompt}
                  >
                    {copiedPrompt ? "Copied!" : "Copy AI Prompt"}
                  </Button>
                </Tooltip>
              }
            >
              Upload your Funeral Attendance sheet photo(s) to <strong>NotebookLM</strong> (or Gemini),
              run the extraction prompt, and paste the JSON below.
            </Alert>

            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Total unique IDs parsed: <strong>{mergedIds.length}</strong>
              </Typography>
              <Tabs value={inputMode} onChange={(_, v) => setInputMode(v)} sx={{ minHeight: 36 }}>
                <Tab value="per-page" label={`By Page (${totalPages} pages)`} sx={{ minHeight: 36, py: 0.5 }} />
                <Tab value="combined" label="Combined JSON" sx={{ minHeight: 36, py: 0.5 }} />
              </Tabs>
            </Box>

            {inputMode === "combined" ? (
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Combined Funeral Attendance JSON
                  </Typography>
                  <Chip
                    size="small"
                    label={combinedParsed.error ? "Parse Error" : `${combinedParsed.ids.length} IDs`}
                    color={combinedParsed.error ? "error" : combinedParsed.ids.length > 0 ? "success" : "default"}
                  />
                </Box>
                <TextField
                  fullWidth
                  multiline
                  minRows={5}
                  maxRows={10}
                  placeholder='{ "attended_member_ids": [2, 5, 11, ...] }'
                  value={combinedRaw}
                  onChange={(e) => setCombinedRaw(e.target.value)}
                  error={Boolean(combinedParsed.error)}
                  helperText={combinedParsed.error || "Accepts full JSON, key-value snippet, or comma-separated IDs."}
                  size="small"
                />
              </Paper>
            ) : (
              <Grid container spacing={2}>
                {pagesParsed.map((page) => (
                  <Grid item xs={12} md={totalPages > 1 ? 6 : 12} key={page.pageIndex}>
                    <Paper variant="outlined" sx={{ p: 1.5 }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Page {page.pageIndex} (IDs {page.startId}–{page.endId})
                        </Typography>
                        <Chip
                          size="small"
                          label={page.error ? "Error" : `${page.ids.length} attended`}
                          color={page.error ? "error" : page.ids.length > 0 ? "success" : "default"}
                        />
                      </Box>
                      <TextField
                        fullWidth
                        multiline
                        minRows={4}
                        maxRows={7}
                        placeholder={`Paste Page ${page.pageIndex} JSON here...`}
                        value={pagesRaw[page.pageIndex] || ""}
                        onChange={(e) =>
                          setPagesRaw((prev) => ({
                            ...prev,
                            [page.pageIndex]: e.target.value,
                          }))
                        }
                        error={Boolean(page.error)}
                        helperText={page.error || ""}
                        size="small"
                      />
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            )}
          </Box>
        )}

        {step === 1 && validation && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {/* Summary Cards */}
            <Grid container spacing={1.5}>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center" }}>
                  <Typography variant="caption" color="text.secondary">
                    Editable Active
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    {validation.summary.totalEditable}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e8f5e9" }}>
                  <Typography variant="caption" color="text.secondary">
                    Present (Marked)
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#2e7d32" }}>
                    {validation.summary.presentCount}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#fff3e0" }}>
                  <Typography variant="caption" color="text.secondary">
                    Absent
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#e65100" }}>
                    {validation.summary.absentCount}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e3f2fd" }}>
                  <Typography variant="caption" color="text.secondary">
                    Exempt Present
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#1565c0" }}>
                    {validation.summary.exemptPresentCount ?? 0} / {validation.summary.exemptCount}
                    {validation.summary.ignoredCount > 0 ? ` (${validation.summary.ignoredCount} ignored)` : ""}
                  </Typography>
                </Paper>
              </Grid>
            </Grid>

            {/* Warnings */}
            {validation.warnings.map((w, idx) => (
              <Alert
                key={idx}
                severity={w.type === "MISSING_PAGE" ? "error" : "warning"}
                icon={w.type === "MISSING_PAGE" ? <ErrorOutlineIcon /> : <WarningAmberIcon />}
              >
                {w.message}
              </Alert>
            ))}

            {/* Quick Manual ID Adjustment */}
            <Paper variant="outlined" sx={{ p: 1.5, display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Quick Adjust ID (if a column count differs):
              </Typography>
              <TextField
                size="small"
                type="number"
                label="Member ID"
                value={quickAdjustId}
                onChange={(e) => setQuickAdjustId(e.target.value)}
                sx={{ width: 120 }}
              />
              <Button
                size="small"
                variant="outlined"
                color="success"
                startIcon={<AddIcon />}
                onClick={handleAddPresentId}
                disabled={!quickAdjustId}
              >
                Add Present ID
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="error"
                startIcon={<RemoveIcon />}
                onClick={handleRemovePresentId}
                disabled={!quickAdjustId}
              >
                Remove Present ID
              </Button>
            </Paper>

            {/* Printing Column Count Check Table */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Printing Column Count Check (Compare with Sheet &ldquo;පැමිණීම (Count)&rdquo;)
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Column (ID Range)</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Active</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Extracted Present</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Absent</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Sheet Count (Optional)</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {validation.columnSummaries.map((col, idx) => (
                      <TableRow key={col.colIndex}>
                        <TableCell sx={{ fontWeight: 600 }}>
                          Page {col.pageIndex} Col {col.pageColIndex} ({col.startId}–{col.endId})
                        </TableCell>
                        <TableCell align="center">{col.activeCount}</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700, color: "#2e7d32" }}>
                          {col.presentCount}
                        </TableCell>
                        <TableCell align="center" sx={{ color: "#e65100" }}>
                          {col.absentCount}
                        </TableCell>
                        <TableCell align="center">
                          <TextField
                            type="number"
                            size="small"
                            placeholder="Count"
                            value={expectedColumnCounts[idx] ?? ""}
                            onChange={(e) =>
                              setExpectedColumnCounts((prev) => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                            sx={{ width: 90 }}
                          />
                        </TableCell>
                        <TableCell align="center">
                          {col.countDiff === null ? (
                            <Typography variant="caption" color="text.secondary">—</Typography>
                          ) : col.countDiff === 0 ? (
                            <Chip size="small" label="Match" color="success" />
                          ) : (
                            <Chip
                              size="small"
                              label={`Diff: ${col.countDiff > 0 ? "+" : ""}${col.countDiff}`}
                              color="error"
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>

            {requiresAcknowledgement && (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={acknowledgeWarnings}
                    onChange={(e) => setAcknowledgeWarnings(e.target.checked)}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 600, color: "#d32f2f" }}>
                    I have reviewed the missing page / column count warnings and want to apply this attendance.
                  </Typography>
                }
              />
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, justifyContent: "space-between" }}>
        {step === 0 ? (
          <>
            <Button onClick={handleClear} color="inherit" disabled={!combinedRaw && Object.keys(pagesRaw).length === 0}>
              Clear Inputs
            </Button>
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button onClick={onClose}>Cancel</Button>
              <Button variant="contained" onClick={handleVerifyPreview} disabled={!canProceed}>
                Verify & Preview ({mergedIds.length} IDs)
              </Button>
            </Box>
          </>
        ) : (
          <>
            <Button onClick={() => setStep(0)} startIcon={<ArrowBackIcon />}>
              Back to Edit JSON
            </Button>
            <Button
              variant="contained"
              color="success"
              onClick={handleConfirmApply}
              disabled={!canApply}
              startIcon={<CheckCircleIcon />}
            >
              Confirm & Apply to Chart
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
