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
import {
  DEFAULT_CORNERS,
  DEFAULT_HEADER_FOOTER,
  loadImageFileToCanvas,
  rotateCanvas90,
  detectTableCorners,
  warpPerspective,
  detectHeaderFooterRatios,
  groupActiveIdsIntoPages,
  analyzeTwoColumnSheet,
  drawOmrOverlay,
  hitTestCell,
} from "../../utils/omrScanner"

const CORNER_KEYS = ["tl", "tr", "br", "bl"]
const CORNER_LABELS = { tl: "TL", tr: "TR", br: "BR", bl: "BL" }

export default function TwoColumnCameraScannerModal({
  open,
  onClose,
  title = "Scan Attendance Sheet with Camera (Offline)",
  sheetLabel = "",
  activeMemberIds = [],
  exemptMemberIds = [],
  onApplyAttendance,
}) {
  const [step, setStep] = useState("capture") // "capture" | "align" | "verify" | "summary"
  const [scannedPages, setScannedPages] = useState({}) // { [pageNumber]: { presentIds: number[], totalCells: number } }

  // Active editor session
  const [activePage, setActivePage] = useState(null)
  const [srcCanvas, setSrcCanvas] = useState(null)
  const [warpedCanvas, setWarpedCanvas] = useState(null)
  const [corners, setCorners] = useState({ ...DEFAULT_CORNERS })
  const [draggingCorner, setDraggingCorner] = useState(null)
  const [sensitivity, setSensitivity] = useState(5)
  const [headerRatio, setHeaderRatio] = useState(DEFAULT_HEADER_FOOTER["two-col"].headerRatio)
  const [footerRatio, setFooterRatio] = useState(DEFAULT_HEADER_FOOTER["two-col"].footerRatio)
  const [boxOffsetX, setBoxOffsetX] = useState(0)
  const [showFineTune, setShowFineTune] = useState(false)
  const [cells, setCells] = useState([])
  const [pagePresentSet, setPagePresentSet] = useState(() => new Set())
  const [editorError, setEditorError] = useState("")

  // Summary state
  const [summaryPresentIds, setSummaryPresentIds] = useState([])
  const [quickAdjustId, setQuickAdjustId] = useState("")

  const alignCanvasRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const fileInputRefs = useRef({})
  const manualOverridesRef = useRef(new Map())

  const activeMemberSet = useMemo(
    () => new Set((activeMemberIds || []).map(Number)),
    [activeMemberIds]
  )
  const exemptMemberSet = useMemo(
    () => new Set((exemptMemberIds || []).map(Number)),
    [exemptMemberIds]
  )
  const pages = useMemo(
    () => groupActiveIdsIntoPages(activeMemberIds, 100),
    [activeMemberIds]
  )

  // Reset transient editor state when modal opens
  useEffect(() => {
    if (open) {
      setStep("capture")
      setActivePage(null)
      setSrcCanvas(null)
      setWarpedCanvas(null)
      setEditorError("")
      setDraggingCorner(null)
      setShowFineTune(false)
      setQuickAdjustId("")
      manualOverridesRef.current = new Map()
    }
  }, [open])

  // Clear previously scanned pages when the active member list changes
  const activeSignature = useMemo(
    () => (activeMemberIds || []).map(Number).join(","),
    [activeMemberIds]
  )
  useEffect(() => {
    setScannedPages({})
  }, [activeSignature])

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

    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
    ctx.closePath()
    ctx.strokeStyle = "#00e676"
    ctx.lineWidth = Math.max(2.5, c.width / 260)
    ctx.stroke()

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
    drawOmrOverlay(overlayCanvasRef.current, warpedCanvas, cells, pagePresentSet)
  }, [step, warpedCanvas, cells, pagePresentSet])

  const runAnalysis = useCallback(
    (wCanvas, pageObj, hRatio, fRatio, bOffsetX, sens, preserveOverrides = false) => {
      if (!wCanvas || !pageObj) return
      const nextCells = analyzeTwoColumnSheet({
        warpedCanvas: wCanvas,
        pageMemberIds: pageObj.memberIds,
        exemptMemberSet,
        headerRatio: hRatio,
        footerRatio: fRatio,
        boxOffsetX: bOffsetX,
        sensitivity: sens,
      })

      const overrides = preserveOverrides ? manualOverridesRef.current : new Map()
      const nextPresent = new Set()
      nextCells.forEach((cell) => {
        if (overrides.has(cell.memberId)) {
          if (overrides.get(cell.memberId)) nextPresent.add(cell.memberId)
        } else if (cell.status === "present") {
          nextPresent.add(cell.memberId)
        }
      })

      setCells(nextCells)
      setPagePresentSet(nextPresent)
    },
    [exemptMemberSet]
  )

  const handleFileSelected = async (pageObj, file) => {
    if (!file) return
    setEditorError("")
    try {
      const canvas = await loadImageFileToCanvas(file, 1600)
      const detected = detectTableCorners(canvas)
      setActivePage(pageObj)
      setSrcCanvas(canvas)
      setCorners(detected)
      setWarpedCanvas(null)
      setBoxOffsetX(0)
      setShowFineTune(false)
      manualOverridesRef.current = new Map()
      setStep("align")
    } catch (_) {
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
    let bestDist = 0.11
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
    if (!srcCanvas || !activePage) return
    const warped = warpPerspective(srcCanvas, corners, 1000, 1350)
    const { headerRatio: hR, footerRatio: fR } = detectHeaderFooterRatios(
      warped,
      "two-col"
    )
    setWarpedCanvas(warped)
    setHeaderRatio(hR)
    setFooterRatio(fR)
    manualOverridesRef.current = new Map()
    runAnalysis(warped, activePage, hR, fR, boxOffsetX, sensitivity, false)
    setStep("verify")
  }

  const handleSensitivityChange = (_, val) => {
    setSensitivity(val)
    runAnalysis(warpedCanvas, activePage, headerRatio, footerRatio, boxOffsetX, val, true)
  }

  const handleHeaderRatioChange = (_, val) => {
    setHeaderRatio(val)
    runAnalysis(warpedCanvas, activePage, val, footerRatio, boxOffsetX, sensitivity, true)
  }

  const handleFooterRatioChange = (_, val) => {
    setFooterRatio(val)
    runAnalysis(warpedCanvas, activePage, headerRatio, val, boxOffsetX, sensitivity, true)
  }

  const handleBoxOffsetXChange = (_, val) => {
    setBoxOffsetX(val)
    runAnalysis(warpedCanvas, activePage, headerRatio, footerRatio, val, sensitivity, true)
  }

  const toggleMemberIdInOverlay = (memberId) => {
    setPagePresentSet((prev) => {
      const next = new Set(prev)
      const willBePresent = !next.has(memberId)
      if (willBePresent) next.add(memberId)
      else next.delete(memberId)
      manualOverridesRef.current.set(memberId, willBePresent)
      return next
    })
  }

  const handleOverlayClick = (e) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width
    const normY = (e.clientY - rect.top) / rect.height
    const hit = hitTestCell(cells, normX, normY)
    if (!hit) return
    toggleMemberIdInOverlay(hit.memberId)
  }

  const handleSavePageResult = () => {
    if (!activePage) return
    const ids = Array.from(pagePresentSet).sort((a, b) => a - b)
    setScannedPages((prev) => ({
      ...prev,
      [activePage.pageNumber]: {
        presentIds: ids,
        totalCells: cells.length,
      },
    }))
    setStep("capture")
  }

  const scannedPageCount = Object.keys(scannedPages).length
  const missingPages = useMemo(
    () => pages.filter((p) => !scannedPages[p.pageNumber]),
    [pages, scannedPages]
  )

  const handleOpenSummary = () => {
    const combined = new Set()
    Object.values(scannedPages).forEach((entry) => {
      (entry.presentIds || []).forEach((id) => {
        const num = Number(id)
        if (activeMemberSet.has(num)) combined.add(num)
      })
    })
    setSummaryPresentIds(Array.from(combined).sort((a, b) => a - b))
    setQuickAdjustId("")
    setStep("summary")
  }

  const handleQuickAdjust = (markPresent) => {
    const id = parseInt(quickAdjustId, 10)
    if (!Number.isInteger(id) || !activeMemberSet.has(id)) return
    setSummaryPresentIds((prev) => {
      const next = new Set(prev)
      if (markPresent) next.add(id)
      else next.delete(id)
      return Array.from(next).sort((a, b) => a - b)
    })
    setQuickAdjustId("")
  }

  const handleConfirmApply = () => {
    const sortedPresentIds = Array.from(
      new Set(summaryPresentIds.filter((id) => activeMemberSet.has(id)))
    ).sort((a, b) => a - b)
    onApplyAttendance({
      presentIds: sortedPresentIds,
      summary: {
        presentCount: sortedPresentIds.length,
        absentCount: Math.max(0, activeMemberSet.size - sortedPresentIds.length),
      },
    })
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

  const pageTitleText = activePage
    ? `Page ${activePage.pageNumber} (IDs ${activePage.range})`
    : ""

  const renderFileInputs = (pageObj, keyPrefix) => (
    <>
      <input
        ref={(el) => { fileInputRefs.current[`${keyPrefix}-cam`] = el }}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={(e) => handleFileSelected(pageObj, e.target.files?.[0])}
      />
      <input
        ref={(el) => { fileInputRefs.current[`${keyPrefix}-gal`] = el }}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => handleFileSelected(pageObj, e.target.files?.[0])}
      />
    </>
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      fullScreen={step === "align" || step === "verify"}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
          py: 1.5,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <CameraAltIcon color="primary" />
          <Box>
            <Typography variant="h6" component="span" sx={{ fontSize: { xs: "1rem", sm: "1.15rem" }, display: "block" }}>
              {step === "capture" && title}
              {step === "align" && `Align 4 Corners — ${pageTitleText}`}
              {step === "verify" && `Tap to Verify — ${pageTitleText}`}
              {step === "summary" && "Confirm Scanned Attendance"}
            </Typography>
            {sheetLabel && step === "capture" && (
              <Typography variant="caption" color="text.secondary">
                {sheetLabel}
              </Typography>
            )}
          </Box>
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
              Take a clear, flat photo of each printed page in good lighting. Both regular and
              exempt member tick boxes (□) are detected offline directly on your device.
            </Alert>

            {pages.length === 0 ? (
              <Paper variant="outlined" sx={{ p: 3, textAlign: "center" }}>
                <Typography color="text.secondary">
                  No active members found to scan.
                </Typography>
              </Paper>
            ) : (
              <Grid container spacing={1.5}>
                {pages.map((pageObj) => {
                  const scanned = scannedPages[pageObj.pageNumber]
                  const keyPrefix = `page-${pageObj.pageNumber}`
                  const leftLabel = pageObj.leftIds.length
                    ? `${pageObj.leftIds[0]}–${pageObj.leftIds[pageObj.leftIds.length - 1]}`
                    : "-"
                  const rightLabel = pageObj.rightIds.length
                    ? `${pageObj.rightIds[0]}–${pageObj.rightIds[pageObj.rightIds.length - 1]}`
                    : "-"
                  return (
                    <Grid item xs={12} md={4} key={pageObj.pageNumber}>
                      <Paper
                        variant="outlined"
                        sx={{
                          p: 1.5,
                          bgcolor: scanned ? "#f1f8e9" : "#fafafa",
                          borderColor: scanned ? "success.main" : "#e0e0e0",
                        }}
                      >
                        {renderFileInputs(pageObj, keyPrefix)}
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5, gap: 1 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Page {pageObj.pageNumber} (IDs {pageObj.range})
                          </Typography>
                          <Chip
                            size="small"
                            label={scanned ? `Scanned: ${scanned.presentIds.length} present` : "Not scanned"}
                            color={scanned ? "success" : "default"}
                          />
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.25 }}>
                          Left: {leftLabel} ({pageObj.leftIds.length}) · Right: {rightLabel} ({pageObj.rightIds.length})
                        </Typography>
                        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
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
                              aria-label="Clear page"
                              onClick={() =>
                                setScannedPages((prev) => {
                                  const next = { ...prev }
                                  delete next[pageObj.pageNumber]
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
            )}
          </Box>
        )}

        {/* STEP: ALIGN CORNERS */}
        {step === "align" && (
          <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
            <Alert severity="info" sx={{ width: "100%", maxWidth: 900 }}>
              Drag the 4 corners onto the outer black corners of the two side-by-side attendance
              tables (top-left of left table, top-right of right table, bottom-right of right
              table, and bottom-left aligned with the bottom of the right table).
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
                <Chip color="success" size="small" label={`Present: ${pagePresentSet.size}`} sx={{ fontWeight: 700 }} />
                <Chip color="warning" size="small" label={`Borderline: ${uncertainCells.length}`} />
                <Chip variant="outlined" size="small" label={`Absent: ${Math.max(0, cells.length - pagePresentSet.size)}`} />
              </Box>
              <Button
                size="small"
                variant="outlined"
                startIcon={<TuneIcon />}
                onClick={() => setShowFineTune((v) => !v)}
              >
                {showFineTune ? "Hide Fine-Tune" : "Fine-Tune Grid"}
              </Button>
            </Box>

            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, minWidth: 92 }}>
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
                  <Typography variant="caption" sx={{ minWidth: 124 }}>
                    Header Top: {(headerRatio * 100).toFixed(1)}%
                  </Typography>
                  <Slider
                    size="small"
                    min={0.008}
                    max={0.10}
                    step={0.001}
                    value={headerRatio}
                    onChange={handleHeaderRatioChange}
                  />
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 0.5 }}>
                  <Typography variant="caption" sx={{ minWidth: 124 }}>
                    Footer Top: {(footerRatio * 100).toFixed(1)}%
                  </Typography>
                  <Slider
                    size="small"
                    min={0.88}
                    max={1.0}
                    step={0.001}
                    value={footerRatio}
                    onChange={handleFooterRatioChange}
                  />
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 0.5 }}>
                  <Typography variant="caption" sx={{ minWidth: 124 }}>
                    Tick Box X: {boxOffsetX >= 0 ? "+" : ""}{(boxOffsetX * 100).toFixed(1)}%
                  </Typography>
                  <Slider
                    size="small"
                    min={-0.04}
                    max={0.04}
                    step={0.002}
                    value={boxOffsetX}
                    onChange={handleBoxOffsetXChange}
                  />
                </Box>
              </Collapse>
            </Paper>

            {uncertainCells.length > 0 && (
              <Paper variant="outlined" sx={{ p: 1, bgcolor: "#fff8e1", borderColor: "warning.main" }}>
                <Typography variant="caption" sx={{ fontWeight: 700, display: "block", mb: 0.5 }}>
                  Borderline rows (tap to toggle Present/Absent):
                </Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                  {uncertainCells.map((c) => {
                    const isPres = pagePresentSet.has(c.memberId)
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
              Tap anywhere on a member&apos;s row to toggle <strong>Present (green)</strong> ↔{" "}
              <strong>Absent (red dashed)</strong>.
            </Typography>

            <Box sx={{ width: "100%", overflowX: "auto", bgcolor: "#222", borderRadius: 1 }}>
              <canvas
                ref={overlayCanvasRef}
                onClick={handleOverlayClick}
                style={{
                  width: "100%",
                  maxWidth: 1000,
                  height: "auto",
                  display: "block",
                  margin: "0 auto",
                  cursor: "pointer",
                }}
              />
            </Box>
          </Box>
        )}

        {/* STEP: SUMMARY */}
        {step === "summary" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Grid container spacing={1.5}>
              <Grid item xs={4}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center" }}>
                  <Typography variant="caption" color="text.secondary">
                    Active Members
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800 }}>
                    {activeMemberSet.size}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={4}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#e8f5e9" }}>
                  <Typography variant="caption" color="text.secondary">
                    Present
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "success.dark" }}>
                    {summaryPresentIds.length}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={4}>
                <Paper variant="outlined" sx={{ p: 1.5, textAlign: "center", bgcolor: "#ffebee" }}>
                  <Typography variant="caption" color="text.secondary">
                    Absent
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color: "error.dark" }}>
                    {Math.max(0, activeMemberSet.size - summaryPresentIds.length)}
                  </Typography>
                </Paper>
              </Grid>
            </Grid>

            {missingPages.length > 0 && (
              <Alert severity="warning">
                Pages not scanned yet:{" "}
                <strong>
                  {missingPages.map((p) => `Page ${p.pageNumber} (${p.range})`).join(", ")}
                </strong>
                . Members on unscanned pages will be marked absent unless you go back and scan
                them or mark them manually on the chart.
              </Alert>
            )}

            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Quick Manual Adjust
              </Typography>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
                <TextField
                  size="small"
                  label="Member ID"
                  type="number"
                  value={quickAdjustId}
                  onChange={(e) => setQuickAdjustId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleQuickAdjust(true)
                    }
                  }}
                  sx={{ width: 150 }}
                />
                <Button
                  size="small"
                  variant="contained"
                  color="success"
                  disabled={!quickAdjustId || !activeMemberSet.has(parseInt(quickAdjustId, 10))}
                  onClick={() => handleQuickAdjust(true)}
                >
                  Mark Present
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  disabled={!quickAdjustId || !activeMemberSet.has(parseInt(quickAdjustId, 10))}
                  onClick={() => handleQuickAdjust(false)}
                >
                  Mark Absent
                </Button>
                {quickAdjustId && !activeMemberSet.has(parseInt(quickAdjustId, 10)) && (
                  <Typography variant="caption" color="error">
                    Member ID #{quickAdjustId} is not an active member.
                  </Typography>
                )}
              </Box>
            </Paper>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.5, justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        {step === "capture" && (
          <>
            <Button onClick={onClose} color="inherit">
              Cancel
            </Button>
            <Button
              variant="contained"
              color="primary"
              startIcon={<CheckCircleIcon />}
              disabled={scannedPageCount === 0}
              onClick={handleOpenSummary}
            >
              Review Summary ({scannedPageCount}/{pages.length} scanned)
            </Button>
          </>
        )}

        {step === "align" && (
          <>
            <Button
              startIcon={<ArrowBackIcon />}
              onClick={() => setStep("capture")}
              color="inherit"
            >
              Back
            </Button>
            <Button
              variant="contained"
              color="primary"
              onClick={handleRunDewarpAndScan}
            >
              Scan Attendance Grid
            </Button>
          </>
        )}

        {step === "verify" && (
          <>
            <Button
              startIcon={<ArrowBackIcon />}
              onClick={() => setStep("align")}
              color="inherit"
            >
              Re-align Corners
            </Button>
            <Button
              variant="contained"
              color="success"
              startIcon={<CheckCircleIcon />}
              onClick={handleSavePageResult}
            >
              Save Page ({pagePresentSet.size} Present)
            </Button>
          </>
        )}

        {step === "summary" && (
          <>
            <Button
              startIcon={<ArrowBackIcon />}
              onClick={() => setStep("capture")}
              color="inherit"
            >
              Back to Pages
            </Button>
            <Button
              variant="contained"
              color="success"
              startIcon={<CheckCircleIcon />}
              onClick={handleConfirmApply}
            >
              Confirm &amp; Apply to Attendance Chart
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
