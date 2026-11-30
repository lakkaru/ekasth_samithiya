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
  Checkbox,
  FormControlLabel,
  Switch,
  Tabs,
  Tab,
  Divider,
  Grid,
  IconButton,
  Tooltip,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material"
import ContentCopyIcon from "@mui/icons-material/ContentCopy"
import CheckCircleIcon from "@mui/icons-material/CheckCircle"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline"
import CompareArrowsIcon from "@mui/icons-material/CompareArrows"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import {
  parseMemberIdsInput,
  reconcileAttendanceSheets,
  SIGNED_SHEET_PAGE_SIZE,
} from "../../utils/attendanceReconciler"

const AI_EXTRACTION_PROMPT = `Extract meeting attendance from the attached sheet image(s) and return ONLY valid JSON.

1) For the Vice-Secretary grid sheet (numbered IDs in columns of 28):
Return all ticked/circled/marked member IDs under:
{
  "ticked_member_numbers": [1, 2, 5]
}

2) For the Member-Signed sheet (IDs paired with signature boxes):
Return ONLY member IDs that have a handwritten signature/mark in their signature box (ignore printed circles around IDs and ignore "No member" / "Attendance free" text):
{
  "signed_member_ids": [1, 2, 5]
}`

export default function AttendancePhotoVerifier({
  open,
  onClose,
  eligibleMemberIds = [],
  onApplyAttendance,
}) {
  const [step, setStep] = useState(0) // 0 = Paste JSON, 1 = Review & Confirm
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  // Input mode for Signed Sheet: "per-page" | "combined"
  const [signedInputMode, setSignedInputMode] = useState("per-page")
  const [viceSecRaw, setViceSecRaw] = useState("")
  const [signedCombinedRaw, setSignedCombinedRaw] = useState("")
  const [signedPagesRaw, setSignedPagesRaw] = useState({})

  // Review state (Step 1)
  const [decisions, setDecisions] = useState({}) // { [member_id]: boolean (true=present, false=absent) }
  const [reviewedIds, setReviewedIds] = useState({}) // { [member_id]: boolean }
  const [acknowledgeMissingPages, setAcknowledgeMissingPages] = useState(false)

  const maxEligibleId = useMemo(
    () => (eligibleMemberIds.length > 0 ? Math.max(...eligibleMemberIds) : 100),
    [eligibleMemberIds]
  )
  const totalSignedPages = useMemo(
    () => Math.max(1, Math.ceil(maxEligibleId / SIGNED_SHEET_PAGE_SIZE)),
    [maxEligibleId]
  )

  // Reset review state whenever dialog opens
  useEffect(() => {
    if (open) {
      setStep(0)
      setCopiedPrompt(false)
    }
  }, [open])

  // Parse Vice-Secretary input live
  const viceSecParsed = useMemo(
    () => parseMemberIdsInput(viceSecRaw, ["ticked_member_numbers", "present_member_ids", "member_ids"]),
    [viceSecRaw]
  )

  // Parse Signed Sheet inputs live
  const signedCombinedParsed = useMemo(
    () => parseMemberIdsInput(signedCombinedRaw, ["signed_member_ids", "present_member_ids", "member_ids"]),
    [signedCombinedRaw]
  )

  const signedPagesParsed = useMemo(() => {
    const pages = []
    for (let i = 0; i < totalSignedPages; i++) {
      const pageIndex = i + 1
      const startId = i * SIGNED_SHEET_PAGE_SIZE + 1
      const endId = (i + 1) * SIGNED_SHEET_PAGE_SIZE
      const raw = signedPagesRaw[pageIndex] || ""
      const parsed = parseMemberIdsInput(raw, ["signed_member_ids", "present_member_ids", "member_ids"])
      pages.push({ pageIndex, startId, endId, ...parsed })
    }
    return pages
  }, [signedPagesRaw, totalSignedPages])

  const mergedSignedIds = useMemo(() => {
    if (signedInputMode === "combined") {
      return signedCombinedParsed.ids
    }
    const all = new Set()
    signedPagesParsed.forEach((p) => p.ids.forEach((id) => all.add(id)))
    return Array.from(all).sort((a, b) => a - b)
  }, [signedInputMode, signedCombinedParsed, signedPagesParsed])

  const hasParseErrors = useMemo(() => {
    if (viceSecParsed.error) return true
    if (signedInputMode === "combined") {
      return Boolean(signedCombinedParsed.error)
    }
    return signedPagesParsed.some((p) => Boolean(p.error))
  }, [viceSecParsed, signedInputMode, signedCombinedParsed, signedPagesParsed])

  const canCompare =
    !hasParseErrors &&
    eligibleMemberIds.length > 0 &&
    (!viceSecParsed.isEmpty || mergedSignedIds.length > 0)

  // Run reconciliation when moving to Step 1
  const reconciliation = useMemo(() => {
    if (step !== 1) return null
    return reconcileAttendanceSheets({
      eligibleMemberIds,
      signedIds: mergedSignedIds,
      viceSecIds: viceSecParsed.ids,
      signedPagesMeta: signedInputMode === "per-page" ? signedPagesParsed : null,
    })
  }, [step, eligibleMemberIds, mergedSignedIds, viceSecParsed.ids, signedInputMode, signedPagesParsed])

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_EXTRACTION_PROMPT)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2500)
    } catch (_) {
      // Clipboard API may fail in non-HTTPS contexts; ignore silently
    }
  }

  const handleRunComparison = () => {
    const result = reconcileAttendanceSheets({
      eligibleMemberIds,
      signedIds: mergedSignedIds,
      viceSecIds: viceSecParsed.ids,
      signedPagesMeta: signedInputMode === "per-page" ? signedPagesParsed : null,
    })

    // Initialize decisions with Signed-Form Priority defaults
    const initialDecisions = {}
    const initialReviewed = {}
    result.mismatches.forEach((m) => {
      initialDecisions[m.member_id] = m.recommendedPresent
      initialReviewed[m.member_id] = false
    })
    setDecisions(initialDecisions)
    setReviewedIds(initialReviewed)
    setAcknowledgeMissingPages(false)
    setStep(1)
  }

  const handleToggleDecision = (memberId, value) => {
    if (value === null) return
    setDecisions((prev) => ({ ...prev, [memberId]: value }))
    setReviewedIds((prev) => ({ ...prev, [memberId]: true }))
  }

  const handleToggleReviewed = (memberId) => {
    setReviewedIds((prev) => ({ ...prev, [memberId]: !prev[memberId] }))
  }

  const handleMarkAllReviewed = () => {
    if (!reconciliation) return
    const next = {}
    reconciliation.mismatches.forEach((m) => {
      next[m.member_id] = true
    })
    setReviewedIds(next)
  }

  const unreviewedCount = useMemo(() => {
    if (!reconciliation) return 0
    return reconciliation.mismatches.filter((m) => !reviewedIds[m.member_id]).length
  }, [reconciliation, reviewedIds])

  const canConfirmApply =
    reconciliation &&
    unreviewedCount === 0 &&
    (!reconciliation.hasMissingPages || acknowledgeMissingPages)

  const handleConfirmApply = () => {
    if (!reconciliation) return

    const presentSet = new Set(reconciliation.recommendedPresentIds)
    const overriddenIds = []

    reconciliation.mismatches.forEach((m) => {
      const finalVal = decisions[m.member_id]
      if (finalVal) {
        presentSet.add(m.member_id)
      } else {
        presentSet.delete(m.member_id)
      }
      if (finalVal !== m.recommendedPresent) {
        overriddenIds.push(m.member_id)
      }
    })

    onApplyAttendance({
      presentIds: Array.from(presentSet).sort((a, b) => a - b),
      mismatchIds: reconciliation.mismatches.map((m) => m.member_id),
      overriddenIds,
      summary: reconciliation.summary,
    })
    onClose()
  }

  const handleClearAll = () => {
    setViceSecRaw("")
    setSignedCombinedRaw("")
    setSignedPagesRaw({})
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <CompareArrowsIcon color="primary" />
          <Typography variant="h6" component="span">
            {step === 0
              ? "Import & Verify Attendance from Sheet JSON"
              : "Review Mismatches & Confirm Attendance"}
          </Typography>
        </Box>
        <Chip
          label={`Eligible Members: ${eligibleMemberIds.length}`}
          size="small"
          color="primary"
          variant="outlined"
        />
      </DialogTitle>

      <DialogContent dividers>
        {step === 0 && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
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
              Upload your sheet photos to <strong>NotebookLM</strong> (or Gemini), run the extraction
              prompt, and paste the JSON arrays below. <strong>Signed Sheet</strong> is treated as the
              primary source when mismatches occur.
            </Alert>

            {/* Form 2: Vice-Secretary Sheet */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  1. Vice-Secretary Marking Sheet (Form 2)
                </Typography>
                <Chip
                  size="small"
                  label={
                    viceSecParsed.error
                      ? "Parse Error"
                      : `${viceSecParsed.ids.length} IDs parsed`
                  }
                  color={
                    viceSecParsed.error
                      ? "error"
                      : viceSecParsed.ids.length > 0
                      ? "success"
                      : "default"
                  }
                />
              </Box>
              <TextField
                fullWidth
                multiline
                minRows={3}
                maxRows={6}
                placeholder='Paste JSON or snippet, e.g. "ticked_member_numbers": [2, 3, 5, 8, ...]'
                value={viceSecRaw}
                onChange={(e) => setViceSecRaw(e.target.value)}
                error={Boolean(viceSecParsed.error)}
                helperText={viceSecParsed.error || "Accepts full JSON, key-value snippet, or comma-separated IDs."}
                size="small"
              />
            </Paper>

            {/* Form 1: Signed Sheet */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    2. Member-Signed Sheet (Form 1 — Priority Source)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total unique signed IDs parsed: <strong>{mergedSignedIds.length}</strong>
                  </Typography>
                </Box>

                <Tabs
                  value={signedInputMode}
                  onChange={(_, val) => setSignedInputMode(val)}
                  sx={{ minHeight: 34 }}
                >
                  <Tab value="per-page" label={`By Page (${totalSignedPages} pages)`} sx={{ minHeight: 34, py: 0.5 }} />
                  <Tab value="combined" label="Combined JSON" sx={{ minHeight: 34, py: 0.5 }} />
                </Tabs>
              </Box>

              {signedInputMode === "combined" ? (
                <TextField
                  fullWidth
                  multiline
                  minRows={4}
                  maxRows={8}
                  placeholder='Paste combined JSON, e.g. "signed_member_ids": [2, 3, 5, ...]'
                  value={signedCombinedRaw}
                  onChange={(e) => setSignedCombinedRaw(e.target.value)}
                  error={Boolean(signedCombinedParsed.error)}
                  helperText={
                    signedCombinedParsed.error ||
                    "Make sure all printed pages (1–100, 101–200, etc.) are included in this list."
                  }
                  size="small"
                />
              ) : (
                <Grid container spacing={2}>
                  {signedPagesParsed.map((page) => (
                    <Grid item xs={12} md={totalSignedPages > 1 ? 6 : 12} key={page.pageIndex}>
                      <Box sx={{ mb: 0.5, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          Page {page.pageIndex} (IDs {page.startId}–{page.endId})
                        </Typography>
                        <Chip
                          size="small"
                          label={page.error ? "Error" : `${page.ids.length} signed`}
                          color={page.error ? "error" : page.ids.length > 0 ? "success" : "default"}
                        />
                      </Box>
                      <TextField
                        fullWidth
                        multiline
                        minRows={3}
                        maxRows={5}
                        placeholder={`"signed_member_ids": [${page.startId}, ...]`}
                        value={signedPagesRaw[page.pageIndex] || ""}
                        onChange={(e) =>
                          setSignedPagesRaw((prev) => ({
                            ...prev,
                            [page.pageIndex]: e.target.value,
                          }))
                        }
                        error={Boolean(page.error)}
                        helperText={page.error || ""}
                        size="small"
                      />
                    </Grid>
                  ))}
                </Grid>
              )}
            </Paper>
          </Box>
        )}

        {step === 1 && reconciliation && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
            {/* Summary Cards */}
            <Grid container spacing={1.5}>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e8f5e9" }}>
                  <Typography variant="caption" color="text.secondary">
                    Matched Present
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "#2e7d32" }}>
                    {reconciliation.summary.matchedPresent}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#fafafa" }}>
                  <Typography variant="caption" color="text.secondary">
                    Matched Absent
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    {reconciliation.summary.matchedAbsent}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    textAlign: "center",
                    bgcolor: reconciliation.summary.mismatchesCount > 0 ? "#fff3e0" : "#e8f5e9",
                  }}
                >
                  <Typography variant="caption" color="text.secondary">
                    Mismatches Found
                  </Typography>
                  <Typography
                    variant="h5"
                    sx={{
                      fontWeight: 800,
                      color: reconciliation.summary.mismatchesCount > 0 ? "#e65100" : "#2e7d32",
                    }}
                  >
                    {reconciliation.summary.mismatchesCount}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e3f2fd" }}>
                  <Typography variant="caption" color="text.secondary">
                    Signed vs Vice-Sec Total
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: "#1565c0", mt: 0.4 }}>
                    {reconciliation.summary.signedTotal} vs {reconciliation.summary.viceSecTotal}
                  </Typography>
                </Paper>
              </Grid>
            </Grid>

            {/* Warnings */}
            {reconciliation.warnings.map((w, idx) => (
              <Alert
                key={idx}
                severity={w.type === "MISSING_SIGNED_PAGE" ? "error" : "warning"}
                icon={w.type === "MISSING_SIGNED_PAGE" ? <ErrorOutlineIcon /> : <WarningAmberIcon />}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {w.message}
                </Typography>
                {w.type === "MISSING_SIGNED_PAGE" && (
                  <FormControlLabel
                    sx={{ mt: 0.5 }}
                    control={
                      <Checkbox
                        size="small"
                        checked={acknowledgeMissingPages}
                        onChange={(e) => setAcknowledgeMissingPages(e.target.checked)}
                      />
                    }
                    label={
                      <Typography variant="caption">
                        I confirm the missing signed page(s) are intentionally omitted (otherwise click Back to paste them).
                      </Typography>
                    }
                  />
                )}
              </Alert>
            ))}

            {/* Mismatch Review Table */}
            {reconciliation.mismatches.length === 0 ? (
              <Alert severity="success" icon={<CheckCircleIcon />}>
                All {reconciliation.summary.totalEligible} eligible members matched between both forms with 0 mismatches!
              </Alert>
            ) : (
              <Box>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#e65100" }}>
                    Mismatched Attendance ({reconciliation.mismatches.length}) — Signed Form Priority Applied
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={handleMarkAllReviewed}
                    disabled={unreviewedCount === 0}
                  >
                    Mark All Reviewed ({unreviewedCount} left)
                  </Button>
                </Box>

                <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 340 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700 }}>Member ID</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Signed Sheet (Priority)</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Vice-Sec Sheet</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Warning</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="center">
                          Final Decision
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="center">
                          Reviewed
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {reconciliation.mismatches.map((m) => {
                        const finalVal = decisions[m.member_id] ?? m.recommendedPresent
                        const isReviewed = Boolean(reviewedIds[m.member_id])
                        const isHighRisk = m.status === "MISMATCH_VS_ONLY"

                        return (
                          <TableRow
                            key={m.member_id}
                            sx={{
                              bgcolor: isReviewed
                                ? "inherit"
                                : isHighRisk
                                ? "#ffebee"
                                : "#fff8e1",
                            }}
                          >
                            <TableCell sx={{ fontWeight: 800, fontSize: "0.95rem" }}>
                              #{m.member_id}
                            </TableCell>
                            <TableCell>
                              <Chip
                                size="small"
                                label={m.signedPresent ? "Present (Signed)" : "Absent (Blank)"}
                                color={m.signedPresent ? "success" : "error"}
                                variant="filled"
                              />
                            </TableCell>
                            <TableCell>
                              <Chip
                                size="small"
                                label={m.viceSecPresent ? "Present (Marked)" : "Absent (Unmarked)"}
                                color={m.viceSecPresent ? "primary" : "default"}
                                variant="outlined"
                              />
                            </TableCell>
                            <TableCell sx={{ maxWidth: 260 }}>
                              <Typography variant="caption" color={isHighRisk ? "error.main" : "text.secondary"}>
                                {m.note}
                              </Typography>
                            </TableCell>
                            <TableCell align="center">
                              <ToggleButtonGroup
                                size="small"
                                exclusive
                                value={finalVal}
                                onChange={(_, val) => handleToggleDecision(m.member_id, val)}
                              >
                                <ToggleButton value={true} color="success" sx={{ py: 0.3, px: 1 }}>
                                  Present
                                </ToggleButton>
                                <ToggleButton value={false} color="error" sx={{ py: 0.3, px: 1 }}>
                                  Absent
                                </ToggleButton>
                              </ToggleButtonGroup>
                            </TableCell>
                            <TableCell align="center">
                              <Checkbox
                                size="small"
                                checked={isReviewed}
                                onChange={() => handleToggleReviewed(m.member_id)}
                              />
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}

            <Divider />

            {/* 28-Member Column Summary for cross-checking handwritten column totals */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Column Totals Check (Compare with Vice-Secretary Sheet &ldquo;පැමිණීම&rdquo; Totals)
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Column (ID Range)</TableCell>
                      <TableCell align="center">Active</TableCell>
                      <TableCell align="center">Signed Count</TableCell>
                      <TableCell align="center">Vice-Sec Count</TableCell>
                      <TableCell align="center">Mismatches</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reconciliation.columnSummaries.map((col) => (
                      <TableRow key={col.colIndex}>
                        <TableCell sx={{ fontWeight: 600 }}>
                          Col {col.colIndex} ({col.startId}–{col.endId})
                        </TableCell>
                        <TableCell align="center">{col.activeCount}</TableCell>
                        <TableCell align="center">{col.signedCount}</TableCell>
                        <TableCell align="center">{col.viceSecCount}</TableCell>
                        <TableCell align="center">
                          {col.mismatchCount > 0 ? (
                            <Chip size="small" label={col.mismatchCount} color="warning" />
                          ) : (
                            <Chip size="small" label="0" color="success" variant="outlined" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, justifyContent: "space-between" }}>
        {step === 0 ? (
          <>
            <Button onClick={handleClearAll} color="inherit" disabled={!viceSecRaw && !signedCombinedRaw && Object.keys(signedPagesRaw).length === 0}>
              Clear Inputs
            </Button>
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button onClick={onClose}>Cancel</Button>
              <Button
                variant="contained"
                onClick={handleRunComparison}
                disabled={!canCompare}
                startIcon={<CompareArrowsIcon />}
              >
                Compare & Check Mismatches
              </Button>
            </Box>
          </>
        ) : (
          <>
            <Button onClick={() => setStep(0)} startIcon={<ArrowBackIcon />}>
              Back to Edit JSON
            </Button>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              {!canConfirmApply && (
                <Typography variant="caption" color="error">
                  {unreviewedCount > 0
                    ? `Review ${unreviewedCount} mismatch(es) to continue`
                    : "Acknowledge missing page warning to continue"}
                </Typography>
              )}
              <Button
                variant="contained"
                color="success"
                onClick={handleConfirmApply}
                disabled={!canConfirmApply}
                startIcon={<CheckCircleIcon />}
              >
                Confirm & Apply to Chart
              </Button>
            </Box>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
