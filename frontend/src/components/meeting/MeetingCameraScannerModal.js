import React, { useState, useEffect, useMemo, useRef, useCallback } from "react"
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Paper,
  Grid,
  Chip,
  Alert,
  Slider,
  Collapse,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  IconButton,
} from "@mui/material"
import CameraAltIcon from "@mui/icons-material/CameraAlt"
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary"
import RotateRightIcon from "@mui/icons-material/RotateRight"
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh"
import CheckCircleIcon from "@mui/icons-material/CheckCircle"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import TuneIcon from "@mui/icons-material/Tune"
import AddIcon from "@mui/icons-material/Add"
import RemoveIcon from "@mui/icons-material/Remove"
import {
  SIGNED_SHEET_PAGE_SIZE,
  reconcileAttendanceSheets,
} from "../../utils/attendanceReconciler"
import {
  DEFAULT_CORNERS,
  loadImageFileToCanvas,
  rotateCanvas90,
  detectTableCorners,
  warpPerspective,
  detectHeaderFooterRatios,
  analyzeSignedSheet,
  analyzeViceSecSheet,
  drawOmrOverlay,
  hitTestCell,
} from "../../utils/omrScanner"

const CORNER_KEYS = ["tl", "tr", "br", "bl"]
const CORNER_LABELS = { tl: "TL", tr: "TR", br: "BR", bl: "BL" }

export default function MeetingCameraScannerModal({
  open,
  onClose,
  eligibleMemberIds = [],
  exemptMemberIds = [],
  onApplyAttendance,
}) {
  const [step, setStep] = useState("capture") // "capture" | "align" | "verify" | "summary"
  const [scannedSigned, setScannedSigned] = useState({}) // { [pageIndex]: { presentIds: number[] } }
  const [scannedViceSec, setScannedViceSec] = useState(null) // { presentIds: number[] } | null

  // Active editor session
  const [activeTarget, setActiveTarget] = useState(null) // { type: "signed" | "vice-sec", pageIndex: number }
  const [srcCanvas, setSrcCanvas] = useState(null)
  const [warpedCanvas, setWarpedCanvas] = useState(null)
  const [corners, setCorners] = useState({ ...DEFAULT_CORNERS })
  const [draggingCorner, setDraggingCorner] = useState(null)
  const [sensitivity, setSensitivity] = useState(5)
  const [headerRatio, setHeaderRatio] = useState(0.032)
  const [footerRatio, setFooterRatio] = useState(0.955)
  const [showFineTune, setShowFineTune] = useState(false)
  const [cells, setCells] = useState([])
  const [presentSet, setPresentSet] = useState(() => new Set())
  const [editorError, setEditorError] = useState("")

  // Summary / reconciliation state
  const [mismatchResolutions, setMismatchResolutions] = useState({})
  const [quickAdjustId, setQuickAdjustId] = useState("")
  const [manualSingleIds, setManualSingleIds] = useState([])

  const alignCanvasRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const fileInputRefs = useRef({})

  const activeMemberSet = useMemo(
    () => new Set(eligibleMemberIds.map(Number)),
    [eligibleMemberIds]
  )
  const exemptMemberSet = useMemo(
    () => new Set(exemptMemberIds.map(Number)),
    [exemptMemberIds]
  )
  const maxMemberId = useMemo(
    () => (eligibleMemberIds.length > 0 ? Math.max(...eligibleMemberIds.map(Number)) : 100),
    [eligibleMemberIds]
  )
  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(maxMemberId / SIGNED_SHEET_PAGE_SIZE)),
    [maxMemberId]
  )

  // Reset modal state on open
  useEffect(() => {
    if (open) {
      setStep("capture")
      setActiveTarget(null)
      setSrcCanvas(null)
      setWarpedCanvas(null)
      setEditorError("")
      setDraggingCorner(null)
      setShowFineTune(false)
      setQuickAdjustId("")
    }
  }, [open])

  // Draw corner alignment canvas
  useEffect(() => {
    if (step !== "align" || !srcCanvas || !alignCanvasRef.current) return
    const c = alignCanvasRef.current
    const maxW = 900
    const scale = Math.min(1, maxW / srcCanvas.width)
    c.width = Math.round(srcCanvas.width * scale)
    c.height = Math.round(srcCanvas.height * scale)
    const ctx = c.getContext("2d")
    ctx.drawImage(srcCanvas, 0, 0, c.width, c.height)

    // Semi-transparent mask around outside of quadrilateral
    const pts = CORNER_KEYS.map((k) => ({
      x: corners[k].x * c.width,
      y: corners[k].y * c.height,
    }))

    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, c.width, c.height)
    ctx.moveTo(pts[0].x, pts[0].y)
    ctx.lineTo(pts[3].x, pts[3].y)
    ctx.lineTo(pts[2].x, pts[2].y)
    ctx.lineTo(pts[1].x, pts[1].y)
    ctx.closePath()
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)"
    ctx.fill("evenodd")
    ctx.restore()

    // Quad outline
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
    ctx.closePath()
    ctx.strokeStyle = "#00e676"
    ctx.lineWidth = Math.max(2.5, c.width / 260)
    ctx.stroke()

    // Draggable corner handles
    const radius = Math.max(14, c.width / 42)
    CORNER_KEYS.forEach((k, idx) => {
      const p = pts[idx]
      ctx.beginPath()
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
      ctx.fillStyle = draggingCorner === k ? "#ff9800" : "rgba(0, 200, 83, 0.88)"
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = "#fff"
      ctx.stroke()

      ctx.fillStyle = "#fff"
      ctx.font = `bold ${Math.round(radius * 0.72)}px sans-serif`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(CORNER_LABELS[k], p.x, p.y)
    })
  }, [step, srcCanvas, corners, draggingCorner])

  // Draw OMR overlay canvas
  useEffect(() => {
    if (step !== "verify" || !warpedCanvas || !overlayCanvasRef.current) return
    drawOmrOverlay(overlayCanvasRef.current, warpedCanvas, cells, presentSet)
  }, [step, warpedCanvas, cells, presentSet])

  const runAnalysis = useCallback(
    (wCanvas, target, hRatio, fRatio, sens) => {
      if (!wCanvas || !target) return { nextCells: [], nextPresent: new Set() }
      const nextCells =
        target.type === "signed"
          ? analyzeSignedSheet({
              warpedCanvas: wCanvas,
              pageIndex: target.pageIndex,
              activeMemberSet,
              exemptMemberSet,
              headerRatio: hRatio,
              sensitivity: sens,
            })
          : analyzeViceSecSheet({
              warpedCanvas: wCanvas,
              maxMemberId,
              activeMemberSet,
              exemptMemberSet,
              headerRatio: hRatio,
              footerRatio: fRatio,
              sensitivity: sens,
            })
      const nextPresent = new Set(
        nextCells.filter((c) => c.status === "present").map((c) => c.memberId)
      )
      setCells(nextCells)
      setPresentSet(nextPresent)
      return { nextCells, nextPresent }
    },
    [activeMemberSet, exemptMemberSet, maxMemberId]
  )

  const handleFileSelected = async (target, file) => {
    if (!file) return
    setEditorError("")
    try {
      const canvas = await loadImageFileToCanvas(file, 1600)
      const detected = detectTableCorners(canvas)
      setActiveTarget(target)
      setSrcCanvas(canvas)
      setCorners(detected)
      setWarpedCanvas(null)
      setShowFineTune(false)
      setStep("align")
    } catch (err) {
      setEditorError("Failed to read photo. Please try capturing again.")
    }
  }

  const getPointerNormCoords = (event, canvas) => {
    const rect = canvas.getBoundingClientRect()
    const clientX = event.touches ? event.touches[0].clientX : event.clientX
    const clientY = event.touches ? event.touches[0].clientY : event.clientY
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    }
  }

  const handleAlignPointerDown = (e) => {
    const canvas = alignCanvasRef.current
    if (!canvas) return
    const pt = getPointerNormCoords(e, canvas)
    let closestKey = null
    let bestDist = 0.11 // generous touch hit radius
    for (const k of CORNER_KEYS) {
      const d = Math.hypot(corners[k].x - pt.x, corners[k].y - pt.y)
      if (d < bestDist) {
        bestDist = d
        closestKey = k
      }
    }
    if (closestKey) {
      e.preventDefault()
      setDraggingCorner(closestKey)
    }
  }

  const handleAlignPointerMove = (e) => {
    if (!draggingCorner || !alignCanvasRef.current) return
    e.preventDefault()
    const pt = getPointerNormCoords(e, alignCanvasRef.current)
    setCorners((prev) => ({ ...prev, [draggingCorner]: pt }))
  }

  const handleAlignPointerUp = () => {
    setDraggingCorner(null)
  }

  const handleRotate = () => {
    if (!srcCanvas) return
    const rotated = rotateCanvas90(srcCanvas)
    setSrcCanvas(rotated)
    setCorners(detectTableCorners(rotated))
  }

  const handleAutoDetect = () => {
    if (!srcCanvas) return
    setCorners(detectTableCorners(srcCanvas))
  }

  const handleRunDewarpAndScan = () => {
    if (!srcCanvas || !activeTarget) return
    const isViceSec = activeTarget.type === "vice-sec"
    const outW = isViceSec ? 1100 : 900
    const outH = isViceSec ? 850 : 1200
    const warped = warpPerspective(srcCanvas, corners, outW, outH)
    const { headerRatio: hR, footerRatio: fR } = detectHeaderFooterRatios(
      warped,
      activeTarget.type
    )
    setWarpedCanvas(warped)
    setHeaderRatio(hR)
    setFooterRatio(fR)
    runAnalysis(warped, activeTarget, hR, fR, sensitivity)
    setStep("verify")
  }

  const handleSensitivityChange = (_, val) => {
    setSensitivity(val)
    runAnalysis(warpedCanvas, activeTarget, headerRatio, footerRatio, val)
  }

  const handleHeaderRatioChange = (_, val) => {
    setHeaderRatio(val)
    runAnalysis(warpedCanvas, activeTarget, val, footerRatio, sensitivity)
  }

  const handleFooterRatioChange = (_, val) => {
    setFooterRatio(val)
    runAnalysis(warpedCanvas, activeTarget, headerRatio, val, sensitivity)
  }

  const handleOverlayClick = (e) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width
    const normY = (e.clientY - rect.top) / rect.height
    const hit = hitTestCell(cells, normX, normY)
    if (!hit) return
    setPresentSet((prev) => {
      const next = new Set(prev)
      if (next.has(hit.memberId)) next.delete(hit.memberId)
      else next.add(hit.memberId)
      return next
    })
  }

  const toggleMemberIdInOverlay = (memberId) => {
    setPresentSet((prev) => {
      const next = new Set(prev)
      if (next.has(memberId)) next.delete(memberId)
      else next.add(memberId)
      return next
    })
  }

  const handleSavePageResult = () => {
    if (!activeTarget) return
    const ids = Array.from(presentSet).sort((a, b) => a - b)
    if (activeTarget.type === "signed") {
      setScannedSigned((prev) => ({
        ...prev,
        [activeTarget.pageIndex]: { presentIds: ids },
      }))
    } else {
      setScannedViceSec({ presentIds: ids })
    }
    setStep("capture")
  }

  // Summary / Reconciliation data
  const signedPageKeys = Object.keys(scannedSigned)
  const hasSigned = signedPageKeys.length > 0
  const hasViceSec = Boolean(scannedViceSec)

  const combinedSignedIds = useMemo(() => {
    const set = new Set()
    Object.values(scannedSigned).forEach((p) =>
      (p.presentIds || []).forEach((id) => set.add(id))
    )
    return Array.from(set).sort((a, b) => a - b)
  }, [scannedSigned])

  const signedPagesMeta = useMemo(() => {
    const list = []
    for (let i = 1; i <= totalPages; i++) {
      const entry = scannedSigned[i]
      list.push({
        pageIndex: i,
        startId: (i - 1) * SIGNED_SHEET_PAGE_SIZE + 1,
        endId: i * SIGNED_SHEET_PAGE_SIZE,
        isEmpty: !entry,
        ids: entry ? entry.presentIds : [],
      })
    }
    return list
  }, [scannedSigned, totalPages])

  const reconciliation = useMemo(() => {
    if (!hasSigned || !hasViceSec) return null
    return reconcileAttendanceSheets({
      eligibleMemberIds,
      signedIds: combinedSignedIds,
      viceSecIds: scannedViceSec.presentIds || [],
      signedPagesMeta,
    })
  }, [hasSigned, hasViceSec, eligibleMemberIds, combinedSignedIds, scannedViceSec, signedPagesMeta])

  const handleOpenSummary = () => {
    if (reconciliation) {
      const initialRes = {}
      reconciliation.mismatches.forEach((m) => {
        initialRes[m.member_id] = m.recommendedPresent
      })
      setMismatchResolutions(initialRes)
    } else {
      setManualSingleIds(hasSigned ? combinedSignedIds : scannedViceSec?.presentIds || [])
    }
    setQuickAdjustId("")
    setStep("summary")
  }

  const handleConfirmApply = () => {
    if (reconciliation) {
      const presentSetFinal = new Set()
      eligibleMemberIds.forEach((id) => {
        if (mismatchResolutions[id] !== undefined) {
          if (mismatchResolutions[id]) presentSetFinal.add(id)
        } else if (reconciliation.recommendedPresentIds.includes(id)) {
          presentSetFinal.add(id)
        }
      })
      onApplyAttendance({
        presentIds: Array.from(presentSetFinal).sort((a, b) => a - b),
        mismatchIds: reconciliation.mismatches.map((m) => m.member_id),
      })
    } else {
      const validIds = manualSingleIds.filter((id) => activeMemberSet.has(id))
      onApplyAttendance({
        presentIds: Array.from(new Set(validIds)).sort((a, b) => a - b),
        mismatchIds: [],
      })
    }
    onClose()
  }

  const triggerFileInput = (key) => {
    const el = fileInputRefs.current[key]
    if (el) {
      el.value = ""
      el.click()
    }
  }

  const uncertainCells = useMemo(
    () => cells.filter((c) => c.status === "uncertain"),
    [cells]
  )

  const targetTitle = activeTarget
    ? activeTarget.type === "signed"
      ? `Signed Sheet — Page ${activeTarget.pageIndex}`
      : "Vice-Secretary Confirm Sheet"
    : ""

  const renderFileInputs = (target, keyPrefix) => (
    <>
      <input
        ref={(el) => { fileInputRefs.current[`${keyPrefix}-cam`] = el }}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={(e) => handleFileSelected(target, e.target.files?.[0])}
      />
      <input
        ref={(el) => { fileInputRefs.current[`${keyPrefix}-gal`] = el }}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => handleFileSelected(target, e.target.files?.[0])}
      />
    </>
  )

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth fullScreen={step === "align" || step === "verify"}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, py: 1.5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <CameraAltIcon color="primary" />
          <Typography variant="h6" component="span" sx={{ fontSize: { xs: "1rem", sm: "1.2rem" } }}>
            {step === "capture" && "Scan Meeting Sheet with Camera (Offline)"}
            {step === "align" && `Align 4 Corners — ${targetTitle}`}
            {step === "verify" && `Tap to Verify — ${targetTitle}`}
            {step === "summary" && (reconciliation ? "Dual-Sheet Reconciliation" : "Confirm Scanned Attendance")}
          </Typography>
        </Box>
        <Chip size="small" label="100% Offline • No API" color="success" variant="outlined" />
      </DialogTitle>

      <DialogContent dividers sx={{ p: { xs: 1.5, sm: 2 } }}>
        {editorError && (
          <Alert severity="error" onClose={() => setEditorError("")} sx={{ mb: 2 }}>
            {editorError}
          </Alert>
        )}

        {/* STEP: CAPTURE */}
        {step === "capture" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Alert severity="info">
              Take a clear, flat photo in good lighting. Scan <strong>Member Signed Sheet(s)</strong>, the{" "}
              <strong>Vice-Secretary Sheet</strong>, or <strong>both</strong> to auto-cross-check every row.
            </Alert>

            {/* Form 1: Member Signed Sheet */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
                Form 1: Member Signed Sheet (MeetingSheet — 100 IDs / page)
              </Typography>
              <Grid container spacing={1.5}>
                {Array.from({ length: totalPages }, (_, idx) => {
                  const pageIndex = idx + 1
                  const startId = idx * SIGNED_SHEET_PAGE_SIZE + 1
                  const endId = pageIndex * SIGNED_SHEET_PAGE_SIZE
                  const scanned = scannedSigned[pageIndex]
                  const keyPrefix = `signed-${pageIndex}`
                  const target = { type: "signed", pageIndex }
                  return (
                    <Grid item xs={12} md={4} key={pageIndex}>
                      <Paper
                        variant="outlined"
                        sx={{
                          p: 1.5,
                          bgcolor: scanned ? "#f1f8e9" : "#fafafa",
                          borderColor: scanned ? "success.main" : "#e0e0e0",
                        }}
                      >
                        {renderFileInputs(target, keyPrefix)}
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Page {pageIndex} ({startId}–{endId})
                          </Typography>
                          <Chip
                            size="small"
                            label={scanned ? `${scanned.presentIds.length} present` : "Not scanned"}
                            color={scanned ? "success" : "default"}
                          />
                        </Box>
                        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                          <Button
                            size="small"
                            variant="contained"
                            startIcon={<CameraAltIcon />}
                            onClick={() => triggerFileInput(`${keyPrefix}-cam`)}
                          >
                            Camera
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<PhotoLibraryIcon />}
                            onClick={() => triggerFileInput(`${keyPrefix}-gal`)}
                          >
                            Gallery
                          </Button>
                          {scanned && (
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() =>
                                setScannedSigned((prev) => {
                                  const next = { ...prev }
                                  delete next[pageIndex]
                                  return next
                                })
                              }
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Box>
                      </Paper>
                    </Grid>
                  )
                })}
              </Grid>
            </Paper>

            {/* Form 2: Vice-Secretary Confirm Sheet */}
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                bgcolor: scannedViceSec ? "#f1f8e9" : "#fff",
                borderColor: scannedViceSec ? "success.main" : "#e0e0e0",
              }}
            >
              {renderFileInputs({ type: "vice-sec", pageIndex: 1 }, "vice-sec")}
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1 }}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    Form 2: Vice-Secretary Confirm Sheet (Optional Cross-Check)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Single landscape/portrait sheet with square tick boxes (□) for IDs 1–{maxMemberId}.
                  </Typography>
                </Box>
                <Chip
                  size="small"
                  label={scannedViceSec ? `${scannedViceSec.presentIds.length} present` : "Not scanned"}
                  color={scannedViceSec ? "success" : "default"}
                />
              </Box>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button
                  size="small"
                  variant="contained"
                  color="secondary"
                  startIcon={<CameraAltIcon />}
                  onClick={() => triggerFileInput("vice-sec-cam")}
                >
                  Camera
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="secondary"
                  startIcon={<PhotoLibraryIcon />}
                  onClick={() => triggerFileInput("vice-sec-gal")}
                >
                  Gallery
                </Button>
                {scannedViceSec && (
                  <Button
                    size="small"
                    color="error"
                    startIcon={<DeleteOutlineIcon />}
                    onClick={() => setScannedViceSec(null)}
                  >
                    Clear
                  </Button>
                )}
              </Box>
            </Paper>
          </Box>
        )}

        {/* STEP: ALIGN CORNERS */}
        {step === "align" && (
          <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
            <Alert severity="info" sx={{ width: "100%", maxWidth: 900 }}>
              Drag the <strong>4 green circles (TL, TR, BR, BL)</strong> directly onto the{" "}
              <strong>4 outer black corners of the table border</strong> (not the page edge).
            </Alert>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
              <Button size="small" variant="outlined" startIcon={<RotateRightIcon />} onClick={handleRotate}>
                Rotate 90°
              </Button>
              <Button size="small" variant="outlined" startIcon={<AutoFixHighIcon />} onClick={handleAutoDetect}>
                Auto-Detect
              </Button>
            </Box>
            <Box
              sx={{
                width: "100%",
                maxWidth: 900,
                display: "flex",
                justifyContent: "center",
                bgcolor: "#111",
                borderRadius: 1,
                overflow: "hidden",
              }}
            >
              <canvas
                ref={alignCanvasRef}
                onMouseDown={handleAlignPointerDown}
                onMouseMove={handleAlignPointerMove}
                onMouseUp={handleAlignPointerUp}
                onMouseLeave={handleAlignPointerUp}
                onTouchStart={handleAlignPointerDown}
                onTouchMove={handleAlignPointerMove}
                onTouchEnd={handleAlignPointerUp}
                style={{
                  width: "100%",
                  height: "auto",
                  display: "block",
                  touchAction: "none",
                  cursor: draggingCorner ? "grabbing" : "grab",
                }}
              />
            </Box>
          </Box>
        )}

        {/* STEP: TAP-TO-VERIFY OVERLAY */}
        {step === "verify" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", justifyContent: "space-between" }}>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                <Chip color="success" size="small" label={`Present: ${presentSet.size}`} sx={{ fontWeight: 700 }} />
                <Chip color="warning" size="small" label={`Borderline: ${uncertainCells.length}`} />
                <Chip variant="outlined" size="small" label={`Absent: ${Math.max(0, cells.length - presentSet.size)}`} />
              </Box>
              <Button
                size="small"
                variant="outlined"
                startIcon={<TuneIcon />}
                onClick={() => setShowFineTune((v) => !v)}
              >
                {showFineTune ? "Hide Tune" : "Fine-Tune"}
              </Button>
            </Box>

            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, minWidth: 90 }}>
                  Sensitivity: {sensitivity}
                </Typography>
                <Slider
                  size="small"
                  min={1}
                  max={10}
                  step={1}
                  value={sensitivity}
                  onChange={handleSensitivityChange}
                />
              </Box>
              <Collapse in={showFineTune}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 1 }}>
                  <Typography variant="caption" sx={{ minWidth: 110 }}>
                    Header Top: {(headerRatio * 100).toFixed(1)}%
                  </Typography>
                  <Slider
                    size="small"
                    min={0.01}
                    max={0.14}
                    step={0.002}
                    value={headerRatio}
                    onChange={handleHeaderRatioChange}
                  />
                </Box>
                {activeTarget?.type === "vice-sec" && (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 0.5 }}>
                    <Typography variant="caption" sx={{ minWidth: 110 }}>
                      Footer Top: {(footerRatio * 100).toFixed(1)}%
                    </Typography>
                    <Slider
                      size="small"
                      min={0.85}
                      max={1.0}
                      step={0.002}
                      value={footerRatio}
                      onChange={handleFooterRatioChange}
                    />
                  </Box>
                )}
              </Collapse>
            </Paper>

            {uncertainCells.length > 0 && (
              <Paper variant="outlined" sx={{ p: 1, bgcolor: "#fff8e1", borderColor: "warning.main" }}>
                <Typography variant="caption" sx={{ fontWeight: 700, display: "block", mb: 0.5 }}>
                  Borderline rows (tap to toggle Present/Absent):
                </Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                  {uncertainCells.map((c) => {
                    const isPres = presentSet.has(c.memberId)
                    return (
                      <Chip
                        key={c.memberId}
                        size="small"
                        label={`#${c.memberId} (${(c.inkRatio * 100).toFixed(1)}%)`}
                        color={isPres ? "success" : "warning"}
                        variant={isPres ? "filled" : "outlined"}
                        onClick={() => toggleMemberIdInOverlay(c.memberId)}
                      />
                    )
                  })}
                </Box>
              </Paper>
            )}

            <Typography variant="caption" color="text.secondary" align="center">
              Tap directly on any cell in the photo to toggle <strong>Present (green)</strong> ↔{" "}
              <strong>Absent (red dashed)</strong>.
            </Typography>

            <Box sx={{ width: "100%", overflowX: "auto", bgcolor: "#222", borderRadius: 1 }}>
              <canvas
                ref={overlayCanvasRef}
                onClick={handleOverlayClick}
                style={{ width: "100%", maxWidth: 1100, height: "auto", display: "block", margin: "0 auto", cursor: "pointer" }}
              />
            </Box>
          </Box>
        )}

        {/* STEP: SUMMARY / RECONCILIATION */}
        {step === "summary" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {reconciliation ? (
              <>
                <Grid container spacing={1.5}>
                  <Grid item xs={6} sm={3}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center" }}>
                      <Typography variant="caption" color="text.secondary">Total Active</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800 }}>{reconciliation.summary.totalEligible}</Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e8f5e9" }}>
                      <Typography variant="caption" color="text.secondary">Matched Present</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800, color: "#2e7d32" }}>{reconciliation.summary.matchedPresent}</Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#fafafa" }}>
                      <Typography variant="caption" color="text.secondary">Matched Absent</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800 }}>{reconciliation.summary.matchedAbsent}</Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: reconciliation.mismatches.length ? "#fff3e0" : "#e8f5e9" }}>
                      <Typography variant="caption" color="text.secondary">Mismatches</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800, color: reconciliation.mismatches.length ? "#e65100" : "#2e7d32" }}>
                        {reconciliation.mismatches.length}
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>

                {reconciliation.warnings.map((w, idx) => (
                  <Alert key={idx} severity={w.type === "MISSING_SIGNED_PAGE" ? "error" : "warning"}>
                    {w.message}
                  </Alert>
                ))}

                {reconciliation.mismatches.length > 0 && (
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700 }}>ID</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700 }}>Signed</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700 }}>Vice-Sec</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700 }}>Final Decision</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {reconciliation.mismatches.map((m) => (
                          <TableRow key={m.member_id}>
                            <TableCell sx={{ fontWeight: 700 }}>#{m.member_id}</TableCell>
                            <TableCell align="center">
                              <Chip size="small" label={m.signedPresent ? "Present" : "Absent"} color={m.signedPresent ? "success" : "default"} />
                            </TableCell>
                            <TableCell align="center">
                              <Chip size="small" label={m.viceSecPresent ? "Present" : "Absent"} color={m.viceSecPresent ? "success" : "default"} />
                            </TableCell>
                            <TableCell align="center">
                              <ToggleButtonGroup
                                size="small"
                                exclusive
                                value={mismatchResolutions[m.member_id] ? "present" : "absent"}
                                onChange={(_, val) => {
                                  if (val === null) return
                                  setMismatchResolutions((prev) => ({
                                    ...prev,
                                    [m.member_id]: val === "present",
                                  }))
                                }}
                              >
                                <ToggleButton value="present" color="success">Present</ToggleButton>
                                <ToggleButton value="absent" color="error">Absent</ToggleButton>
                              </ToggleButtonGroup>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </>
            ) : (
              <>
                <Grid container spacing={1.5}>
                  <Grid item xs={4}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center" }}>
                      <Typography variant="caption" color="text.secondary">Total Active</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800 }}>{eligibleMemberIds.length}</Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={4}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e8f5e9" }}>
                      <Typography variant="caption" color="text.secondary">Present</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800, color: "#2e7d32" }}>{manualSingleIds.length}</Typography>
                    </Paper>
                  </Grid>
                  <Grid item xs={4}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#fff3e0" }}>
                      <Typography variant="caption" color="text.secondary">Absent</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 800, color: "#e65100" }}>
                        {Math.max(0, eligibleMemberIds.length - manualSingleIds.length)}
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>

                <Alert severity="warning">
                  Only <strong>{hasSigned ? "Member Signed Sheet" : "Vice-Secretary Sheet"}</strong> was scanned.
                  Review carefully before saving attendance.
                </Alert>

                <Paper variant="outlined" sx={{ p: 1.5, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <TextField
                    size="small"
                    type="number"
                    label="Adjust Member ID"
                    value={quickAdjustId}
                    onChange={(e) => setQuickAdjustId(e.target.value)}
                    sx={{ width: 150 }}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    color="success"
                    startIcon={<AddIcon />}
                    disabled={!quickAdjustId}
                    onClick={() => {
                      const id = parseInt(quickAdjustId, 10)
                      if (activeMemberSet.has(id)) {
                        setManualSingleIds((prev) => Array.from(new Set([...prev, id])).sort((a, b) => a - b))
                      }
                      setQuickAdjustId("")
                    }}
                  >
                    Mark Present
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<RemoveIcon />}
                    disabled={!quickAdjustId}
                    onClick={() => {
                      const id = parseInt(quickAdjustId, 10)
                      setManualSingleIds((prev) => prev.filter((x) => x !== id))
                      setQuickAdjustId("")
                    }}
                  >
                    Mark Absent
                  </Button>
                </Paper>
              </>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.5, justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        {step === "capture" && (
          <>
            <Button onClick={onClose}>Close</Button>
            <Button
              variant="contained"
              disabled={!hasSigned && !hasViceSec}
              onClick={handleOpenSummary}
            >
              {hasSigned && hasViceSec ? "Compare Both Sheets" : "Review Scanned Attendance"}
            </Button>
          </>
        )}

        {step === "align" && (
          <>
            <Button startIcon={<ArrowBackIcon />} onClick={() => setStep("capture")}>
              Back
            </Button>
            <Button variant="contained" onClick={handleRunDewarpAndScan}>
              Scan Attendance Grid
            </Button>
          </>
        )}

        {step === "verify" && (
          <>
            <Button startIcon={<ArrowBackIcon />} onClick={() => setStep("align")}>
              Re-Align Corners
            </Button>
            <Button variant="contained" color="success" startIcon={<CheckCircleIcon />} onClick={handleSavePageResult}>
              Save Page ({presentSet.size} Present)
            </Button>
          </>
        )}

        {step === "summary" && (
          <>
            <Button startIcon={<ArrowBackIcon />} onClick={() => setStep("capture")}>
              Back to Sheets
            </Button>
            <Button
              variant="contained"
              color="success"
              startIcon={<CheckCircleIcon />}
              onClick={handleConfirmApply}
            >
              Confirm & Apply to Attendance Chart
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
