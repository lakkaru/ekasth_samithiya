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
  Grid2,
  Chip,
  Alert,
  Slider,
  Collapse,
  TextField,
  IconButton,
  MenuItem,
  Select,
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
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
  groupCollectionMembersIntoPages,
  analyzeCollectionSheet,
  drawCollectionOmrOverlay,
  hitTestCollectionCell,
  extractCollectionRowCrops,
} from "../../utils/omrScanner"
import {
  COLLECTION_STATUS_OPTIONS,
  computeRowAmounts,
} from "./ExtraDonationCollectionSection"

const CORNER_KEYS = ["tl", "tr", "br", "bl"]
const CORNER_LABELS = { tl: "TL", tr: "TR", br: "BR", bl: "BL" }

export function deriveStatusFromMarks(moneyMarked, coconutMarked) {
  if (moneyMarked && coconutMarked) return "coconut_and_cash"
  if (moneyMarked && !coconutMarked) return "cash_only"
  if (!moneyMarked && coconutMarked) return "coconut_only"
  return "unpaid"
}

export default function ExtraDonationCameraScannerModal({
  open,
  onClose,
  areaName = "",
  funeralLabel = "",
  areaRows = [],
  donationAmount = 0,
  coconutPrice = 0,
  onApplyCollection,
}) {
  const [step, setStep] = useState("capture") // "capture" | "align" | "verify" | "summary"
  const [scannedPages, setScannedPages] = useState({})
  // { [pageNumber]: { entries: [{ memberId, name, moneyMarked, coconutMarked, uncertain, status }], crops: { [memberId]: dataUrl } } }

  // Active editor session
  const [activePage, setActivePage] = useState(null)
  const [srcCanvas, setSrcCanvas] = useState(null)
  const [warpedCanvas, setWarpedCanvas] = useState(null)
  const [corners, setCorners] = useState({ ...DEFAULT_CORNERS })
  const [draggingCorner, setDraggingCorner] = useState(null)
  const [sensitivity, setSensitivity] = useState(5)
  const [headerRatio, setHeaderRatio] = useState(
    DEFAULT_HEADER_FOOTER.collection.headerRatio
  )
  const [footerRatio, setFooterRatio] = useState(
    DEFAULT_HEADER_FOOTER.collection.footerRatio
  )
  const [colOffsetX, setColOffsetX] = useState(0)
  const [showFineTune, setShowFineTune] = useState(false)
  const [analyzedRows, setAnalyzedRows] = useState([])
  const [pageMarksMap, setPageMarksMap] = useState(() => new Map())
  const [editorError, setEditorError] = useState("")

  // Summary state
  const [reviewRows, setReviewRows] = useState([])
  const [reviewCrops, setReviewCrops] = useState({})
  const [summaryFilter, setSummaryFilter] = useState("all") // "exceptions" | "all"

  const alignCanvasRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const fileInputRefs = useRef({})
  const manualOverridesRef = useRef(new Map()) // key `${memberId}:money` | `${memberId}:coconut` -> boolean

  const pages = useMemo(
    () => groupCollectionMembersIntoPages(areaRows),
    [areaRows]
  )

  const areaSignature = useMemo(
    () => `${areaName}|${(areaRows || []).map((r) => r.member_id).join(",")}`,
    [areaName, areaRows]
  )

  useEffect(() => {
    setScannedPages({})
    setReviewRows([])
    setReviewCrops({})
  }, [areaSignature])

  useEffect(() => {
    if (open) {
      setStep("capture")
      setActivePage(null)
      setSrcCanvas(null)
      setWarpedCanvas(null)
      setEditorError("")
      setDraggingCorner(null)
      setShowFineTune(false)
      manualOverridesRef.current = new Map()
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
    drawCollectionOmrOverlay(
      overlayCanvasRef.current,
      warpedCanvas,
      analyzedRows,
      pageMarksMap
    )
  }, [step, warpedCanvas, analyzedRows, pageMarksMap])

  const runAnalysis = useCallback(
    (wCanvas, pageObj, hRatio, fRatio, offsetX, sens, preserveOverrides = false) => {
      if (!wCanvas || !pageObj) return
      const rows = analyzeCollectionSheet({
        warpedCanvas: wCanvas,
        pageMembers: pageObj.members,
        headerRatio: hRatio,
        footerRatio: fRatio,
        colOffsetX: offsetX,
        sensitivity: sens,
      })

      const overrides = preserveOverrides ? manualOverridesRef.current : new Map()
      const nextMap = new Map()
      rows.forEach((row) => {
        const mKey = `${row.memberId}:money`
        const cKey = `${row.memberId}:coconut`
        const moneyMarked = overrides.has(mKey)
          ? overrides.get(mKey)
          : row.moneyStatus === "marked"
        const coconutMarked = overrides.has(cKey)
          ? overrides.get(cKey)
          : row.coconutStatus === "marked"
        nextMap.set(row.memberId, { moneyMarked, coconutMarked })
      })

      setAnalyzedRows(rows)
      setPageMarksMap(nextMap)
    },
    []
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
      setColOffsetX(0)
      setShowFineTune(false)
      manualOverridesRef.current = new Map()
      setStep("align")
    } catch (_) {
      setEditorError("ඡායාරූපය කියවීමට නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න.")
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
      "collection",
      { rowCount: activePage.members.length }
    )
    setWarpedCanvas(warped)
    setHeaderRatio(hR)
    setFooterRatio(fR)
    manualOverridesRef.current = new Map()
    runAnalysis(warped, activePage, hR, fR, colOffsetX, sensitivity, false)
    setStep("verify")
  }

  const handleSensitivityChange = (_, val) => {
    setSensitivity(val)
    runAnalysis(warpedCanvas, activePage, headerRatio, footerRatio, colOffsetX, val, true)
  }

  const handleHeaderRatioChange = (_, val) => {
    setHeaderRatio(val)
    runAnalysis(warpedCanvas, activePage, val, footerRatio, colOffsetX, sensitivity, true)
  }

  const handleFooterRatioChange = (_, val) => {
    setFooterRatio(val)
    runAnalysis(warpedCanvas, activePage, headerRatio, val, colOffsetX, sensitivity, true)
  }

  const handleColOffsetXChange = (_, val) => {
    setColOffsetX(val)
    runAnalysis(warpedCanvas, activePage, headerRatio, footerRatio, val, sensitivity, true)
  }

  const handleOverlayClick = (e) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width
    const normY = (e.clientY - rect.top) / rect.height
    const hit = hitTestCollectionCell(analyzedRows, normX, normY)
    if (!hit) return

    const { memberId, field } = hit
    setPageMarksMap((prev) => {
      const next = new Map(prev)
      const current = next.get(memberId) || {
        moneyMarked: false,
        coconutMarked: false,
      }
      if (field === "money") {
        const nextVal = !current.moneyMarked
        manualOverridesRef.current.set(`${memberId}:money`, nextVal)
        next.set(memberId, { ...current, moneyMarked: nextVal })
      } else {
        const nextVal = !current.coconutMarked
        manualOverridesRef.current.set(`${memberId}:coconut`, nextVal)
        next.set(memberId, { ...current, coconutMarked: nextVal })
      }
      return next
    })
  }

  const buildSummaryFromPages = useCallback(
    (pagesDict) => {
      const allEntries = []
      const allCrops = {}
      Object.keys(pagesDict)
        .map(Number)
        .sort((a, b) => a - b)
        .forEach((pNum) => {
          const pData = pagesDict[pNum]
          if (!pData) return
          ;(pData.entries || []).forEach((e) => allEntries.push(e))
          Object.assign(allCrops, pData.crops || {})
        })

      allEntries.sort((a, b) => a.memberId - b.memberId)

      const computedRows = allEntries.map((entry) => {
        const baseRow = {
          member_id: entry.memberId,
          name: entry.name,
          status: entry.status,
          uncertain: Boolean(entry.uncertain),
          coconutGiven: entry.coconutMarked,
          cashPaid: 0,
          dueAmount: 0,
        }
        return computeRowAmounts(baseRow, donationAmount, coconutPrice)
      })

      const exceptionCount = computedRows.filter(
        (r) => r.status !== "coconut_and_cash" || r.uncertain
      ).length

      setReviewRows(computedRows)
      setReviewCrops(allCrops)
      setSummaryFilter(exceptionCount > 0 ? "exceptions" : "all")
    },
    [donationAmount, coconutPrice]
  )

  const handleSavePageResult = () => {
    if (!activePage || !warpedCanvas) return
    const crops = extractCollectionRowCrops(warpedCanvas, analyzedRows)
    const entries = analyzedRows.map((row) => {
      const mark = pageMarksMap.get(row.memberId) || {
        moneyMarked: false,
        coconutMarked: false,
      }
      const status = deriveStatusFromMarks(mark.moneyMarked, mark.coconutMarked)
      const uncertain =
        row.moneyStatus === "uncertain" || row.coconutStatus === "uncertain"
      return {
        memberId: row.memberId,
        name: row.name,
        moneyMarked: mark.moneyMarked,
        coconutMarked: mark.coconutMarked,
        uncertain,
        status,
      }
    })

    const nextScannedPages = {
      ...scannedPages,
      [activePage.pageNumber]: { entries, crops },
    }
    setScannedPages(nextScannedPages)

    if (pages.length === 1) {
      buildSummaryFromPages(nextScannedPages)
      setStep("summary")
    } else {
      setStep("capture")
    }
  }

  const handleOpenSummary = () => {
    buildSummaryFromPages(scannedPages)
    setStep("summary")
  }

  const handleDeletePage = (pageNumber) => {
    setScannedPages((prev) => {
      const next = { ...prev }
      delete next[pageNumber]
      return next
    })
  }

  const handleReviewRowChange = (memberId, patch) => {
    setReviewRows((prev) =>
      prev.map((row) => {
        if (row.member_id !== memberId) return row
        const merged = { ...row, ...patch }
        return computeRowAmounts(merged, donationAmount, coconutPrice)
      })
    )
  }

  const handleApply = () => {
    if (typeof onApplyCollection === "function") {
      onApplyCollection(reviewRows)
    }
    onClose()
  }

  // Live verify step counts
  const verifyStats = useMemo(() => {
    let both = 0
    let cashOnly = 0
    let coconutOnly = 0
    let unpaid = 0
    let uncertain = 0
    analyzedRows.forEach((row) => {
      const mark = pageMarksMap.get(row.memberId) || {
        moneyMarked: false,
        coconutMarked: false,
      }
      const status = deriveStatusFromMarks(mark.moneyMarked, mark.coconutMarked)
      if (status === "coconut_and_cash") both++
      else if (status === "cash_only") cashOnly++
      else if (status === "coconut_only") coconutOnly++
      else unpaid++
      if (row.moneyStatus === "uncertain" || row.coconutStatus === "uncertain") {
        uncertain++
      }
    })
    return { both, cashOnly, coconutOnly, unpaid, uncertain }
  }, [analyzedRows, pageMarksMap])

  // Summary step stats
  const summaryStats = useMemo(() => {
    let coconuts = 0
    let cash = 0
    let due = 0
    let exceptions = 0
    let cashOnlyCount = 0
    reviewRows.forEach((r) => {
      if (r.coconutGiven) coconuts += 1
      cash += Number(r.cashPaid) || 0
      due += Number(r.dueAmount) || 0
      if (r.status !== "coconut_and_cash" || r.uncertain) exceptions += 1
      if (r.status === "cash_only") cashOnlyCount += 1
    })
    return {
      count: reviewRows.length,
      coconuts,
      cash,
      due,
      exceptions,
      cashOnlyCount,
    }
  }, [reviewRows])

  const filteredReviewRows = useMemo(() => {
    if (summaryFilter === "exceptions") {
      return reviewRows.filter(
        (r) => r.status !== "coconut_and_cash" || r.uncertain
      )
    }
    return reviewRows
  }, [reviewRows, summaryFilter])

  const scannedPageCount = Object.keys(scannedPages).length

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      scroll="paper"
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Typography variant="h6" fontWeight={700} component="div">
          අතිරේක ආධාර පත්‍රිකාව කැමරාවෙන් ස්කෑන් කරන්න (Offline)
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {funeralLabel ? `${funeralLabel} • ` : ""}
          {areaName ? `ප්‍රදේශය: ${areaName}` : ""}
        </Typography>
      </DialogTitle>

      <DialogContent dividers>
        {editorError && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setEditorError("")}>
            {editorError}
          </Alert>
        )}

        {/* STEP 1: CAPTURE */}
        {step === "capture" && (
          <Box>
            <Alert severity="info" sx={{ mb: 2 }}>
              මුද්‍රිත අතිරේක ආධාර පත්‍රිකාව පැහැදිලි ආලෝකයේදී ඡායාරූප ගන්න.
            </Alert>

            {pages.length === 0 ? (
              <Alert severity="warning">
                මෙම ප්‍රදේශයේ සාමාජිකයන් හමු නොවීය.
              </Alert>
            ) : (
              <Grid2 container spacing={2}>
                {pages.map((p) => {
                  const scanned = scannedPages[p.pageNumber]
                  const scannedExceptions = scanned
                    ? scanned.entries.filter((e) => e.status !== "coconut_and_cash").length
                    : 0
                  return (
                    <Grid2 size={{ xs: 12, sm: 6 }} key={p.pageNumber}>
                      <Paper
                        variant="outlined"
                        sx={{
                          p: 2,
                          borderRadius: 2.5,
                          borderColor: scanned ? "#16a34a" : "#cbd5e1",
                          bgcolor: scanned ? "#f0fdf4" : "#ffffff",
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            mb: 1,
                            gap: 1,
                          }}
                        >
                          <Box>
                            <Typography variant="subtitle1" fontWeight={700}>
                              පිටුව {p.pageNumber} / {pages.length}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              සාමාජික අංක {p.range} ({p.count} දෙනෙක්)
                            </Typography>
                          </Box>
                          {scanned && (
                            <Chip
                              size="small"
                              color="success"
                              icon={<CheckCircleIcon />}
                              label="ස්කෑන් කළා"
                              sx={{ fontWeight: 700 }}
                            />
                          )}
                        </Box>

                        {scanned && (
                          <Typography variant="caption" display="block" sx={{ mb: 1.5, color: "#166534", fontWeight: 600 }}>
                            සටහන්: {scanned.entries.length} • වෙනස් අවස්ථා: {scannedExceptions}
                          </Typography>
                        )}

                        <input
                          ref={(el) => (fileInputRefs.current[`cam-${p.pageNumber}`] = el)}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ""
                            handleFileSelected(p, f)
                          }}
                        />
                        <input
                          ref={(el) => (fileInputRefs.current[`gal-${p.pageNumber}`] = el)}
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ""
                            handleFileSelected(p, f)
                          }}
                        />

                        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                          <Button
                            size="small"
                            variant="contained"
                            startIcon={<CameraAltIcon />}
                            onClick={() =>
                              fileInputRefs.current[`cam-${p.pageNumber}`]?.click()
                            }
                            sx={{ textTransform: "none", fontWeight: 600 }}
                          >
                            කැමරාවෙන් ගන්න
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<PhotoLibraryIcon />}
                            onClick={() =>
                              fileInputRefs.current[`gal-${p.pageNumber}`]?.click()
                            }
                            sx={{ textTransform: "none", fontWeight: 600 }}
                          >
                            ගැලරියෙන් තෝරන්න
                          </Button>
                          {scanned && (
                            <IconButton
                              size="small"
                              color="error"
                              aria-label="පිටුව ඉවත් කරන්න"
                              onClick={() => handleDeletePage(p.pageNumber)}
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Box>
                      </Paper>
                    </Grid2>
                  )
                })}
              </Grid2>
            )}
          </Box>
        )}

        {/* STEP 2: ALIGN */}
        {step === "align" && (
          <Box>
            <Alert severity="info" sx={{ mb: 1.5 }}>
              කොළ පැහැති කොන් 4 (TL, TR, BR, BL) වගුවේ පිටත කළු දාරයේ කොන් 4 මතට ඇදගෙන තබන්න.
            </Alert>
            <Box
              sx={{
                display: "flex",
                gap: 1,
                flexWrap: "wrap",
                mb: 1.5,
                alignItems: "center",
              }}
            >
              <Button
                size="small"
                variant="outlined"
                startIcon={<RotateRightIcon />}
                onClick={handleRotate}
                sx={{ textTransform: "none" }}
              >
                90° කරකවන්න
              </Button>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AutoFixHighIcon />}
                onClick={handleAutoDetect}
                sx={{ textTransform: "none" }}
              >
                ස්වයංක්‍රීයව හඳුනාගන්න
              </Button>
              <Button
                size="small"
                variant="contained"
                color="success"
                onClick={handleRunDewarpAndScan}
                sx={{ textTransform: "none", fontWeight: 700, ml: "auto" }}
              >
                විශ්ලේෂණය කරන්න (Dewarp &amp; Scan)
              </Button>
            </Box>
            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                bgcolor: "#111827",
                borderRadius: 2,
                p: 1,
                overflow: "hidden",
                touchAction: "none",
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
                  maxWidth: "100%",
                  maxHeight: "62vh",
                  cursor: draggingCorner ? "grabbing" : "grab",
                  display: "block",
                }}
              />
            </Box>
          </Box>
        )}

        {/* STEP 3: VERIFY */}
        {step === "verify" && (
          <Box>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 1,
                mb: 1.5,
                alignItems: "center",
              }}
            >
              <Chip
                size="small"
                color="success"
                label={`පොල් + මුදල: ${verifyStats.both}`}
                sx={{ fontWeight: 700 }}
              />
              <Chip
                size="small"
                color="info"
                label={`සම්පූර්ණ මුදල: ${verifyStats.cashOnly}`}
                sx={{ fontWeight: 700 }}
              />
              <Chip
                size="small"
                color="warning"
                label={`පොල් පමණයි: ${verifyStats.coconutOnly}`}
                sx={{ fontWeight: 700 }}
              />
              <Chip
                size="small"
                color="error"
                label={`ගෙවා නැත: ${verifyStats.unpaid}`}
                sx={{ fontWeight: 700 }}
              />
              {verifyStats.uncertain > 0 && (
                <Chip
                  size="small"
                  variant="outlined"
                  color="warning"
                  label={`අවිනිශ්චිත: ${verifyStats.uncertain}`}
                  sx={{ fontWeight: 700 }}
                />
              )}
              <Button
                size="small"
                startIcon={<TuneIcon />}
                onClick={() => setShowFineTune((v) => !v)}
                sx={{ textTransform: "none", ml: "auto" }}
              >
                {showFineTune ? "සැකසුම් සඟවන්න" : "සියුම් සැකසුම්"}
              </Button>
            </Box>

            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              වැරදි සලකුණක් නිවැරදි කිරීමට රූපයේ <strong>මුදල</strong> හෝ <strong>පොල්</strong> කොටුව මත ක්ලික් / ටැප් කරන්න.
            </Typography>

            <Paper variant="outlined" sx={{ p: 1.5, mb: 1.5, bgcolor: "#f8fafc" }}>
              <Grid2 container spacing={2} alignItems="center">
                <Grid2 size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" fontWeight={700}>
                    සංවේදීතාව (Sensitivity): {sensitivity}
                  </Typography>
                  <Slider
                    size="small"
                    min={1}
                    max={10}
                    step={1}
                    value={sensitivity}
                    onChange={handleSensitivityChange}
                  />
                </Grid2>
              </Grid2>

              <Collapse in={showFineTune}>
                <Grid2 container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <Typography variant="caption" fontWeight={600}>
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
                  </Grid2>
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <Typography variant="caption" fontWeight={600}>
                      Footer Bottom: {(footerRatio * 100).toFixed(1)}%
                    </Typography>
                    <Slider
                      size="small"
                      min={0.82}
                      max={0.992}
                      step={0.002}
                      value={footerRatio}
                      onChange={handleFooterRatioChange}
                    />
                  </Grid2>
                  <Grid2 size={{ xs: 12, sm: 4 }}>
                    <Typography variant="caption" fontWeight={600}>
                      Column X-Offset: {(colOffsetX * 100).toFixed(1)}%
                    </Typography>
                    <Slider
                      size="small"
                      min={-0.06}
                      max={0.06}
                      step={0.002}
                      value={colOffsetX}
                      onChange={handleColOffsetXChange}
                    />
                  </Grid2>
                </Grid2>
              </Collapse>
            </Paper>

            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                bgcolor: "#111827",
                borderRadius: 2,
                p: 1,
                overflow: "auto",
              }}
            >
              <canvas
                ref={overlayCanvasRef}
                onClick={handleOverlayClick}
                style={{
                  maxWidth: "100%",
                  height: "auto",
                  cursor: "pointer",
                  display: "block",
                }}
              />
            </Box>
          </Box>
        )}

        {/* STEP 4: SUMMARY */}
        {step === "summary" && (
          <Box>
            <Grid2 container spacing={1.5} sx={{ mb: 2 }}>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#f8fafc", textAlign: "center" }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    සාමාජිකයන්
                  </Typography>
                  <Typography variant="h6" fontWeight={800}>
                    {summaryStats.count}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#f0fdf4", borderColor: "#bbf7d0", textAlign: "center" }}>
                  <Typography variant="caption" color="#166534" fontWeight={600}>
                    පොල් ගෙඩි
                  </Typography>
                  <Typography variant="h6" fontWeight={800} color="#14532d">
                    {summaryStats.coconuts}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#eff6ff", borderColor: "#bfdbfe", textAlign: "center" }}>
                  <Typography variant="caption" color="#1d4ed8" fontWeight={600}>
                    එකතු කළ මුදල (රු.)
                  </Typography>
                  <Typography variant="h6" fontWeight={800} color="#1e3a8a">
                    {summaryStats.cash.toLocaleString()}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#fef2f2", borderColor: "#fecaca", textAlign: "center" }}>
                  <Typography variant="caption" color="#b91c1c" fontWeight={600}>
                    හිඟ මුදල (රු.)
                  </Typography>
                  <Typography variant="h6" fontWeight={800} color="#991b1b">
                    {summaryStats.due.toLocaleString()}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#fffbeb", borderColor: "#fde68a", textAlign: "center" }}>
                  <Typography variant="caption" color="#b45309" fontWeight={600}>
                    වෙනස් අවස්ථා
                  </Typography>
                  <Typography variant="h6" fontWeight={800} color="#92400e">
                    {summaryStats.exceptions}
                  </Typography>
                </Paper>
              </Grid2>
            </Grid2>

            {summaryStats.cashOnlyCount > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                <strong>සම්පූර්ණ මුදල (cash_only)</strong> ලෙස හඳුනාගත්{" "}
                <strong>{summaryStats.cashOnlyCount}</strong> දෙනෙකුගේ අතින් ලියූ මුදල, සම්පූර්ණ මුදලද
                නැතහොත් ආධාර මුදල පමණක්ද (<strong>මුදල පමණයි - පොල් හිඟ</strong>) / අභිරුචි මුදලක්ද
                යන්න ස්කෑන් ඡායාරූපය බලා තහවුරු කරන්න.
              </Alert>
            )}

            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
              <Chip
                label={`වෙනස් / අවිනිශ්චිත පමණයි (${summaryStats.exceptions})`}
                color={summaryFilter === "exceptions" ? "warning" : "default"}
                variant={summaryFilter === "exceptions" ? "filled" : "outlined"}
                onClick={() => setSummaryFilter("exceptions")}
                sx={{ fontWeight: 700 }}
              />
              <Chip
                label={`සියලු සාමාජිකයන් (${summaryStats.count})`}
                color={summaryFilter === "all" ? "primary" : "default"}
                variant={summaryFilter === "all" ? "filled" : "outlined"}
                onClick={() => setSummaryFilter("all")}
                sx={{ fontWeight: 700 }}
              />
            </Box>

            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: "52vh" }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", width: 64 }}>අංකය</TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 150 }}>නම</TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 170 }}>
                      ස්කෑන් ඡායාරූපය (මුදල | පොල්)
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 220 }}>තත්ත්වය</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: "#f1f5f9", width: 64 }}>පොල්</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 105 }}>ගෙවූ මුදල</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 105 }}>හිඟ මුදල</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredReviewRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 3, color: "text.secondary" }}>
                        වෙනස් අවස්ථා නොමැත — &ldquo;සියලු සාමාජිකයන්&rdquo; තෝරා සම්පූර්ණ ලැයිස්තුව බලන්න.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredReviewRows.map((row) => {
                      const isCustom = row.status === "custom"
                      const isException = row.status !== "coconut_and_cash"
                      const cropUrl = reviewCrops[row.member_id]
                      return (
                        <TableRow
                          key={row.member_id}
                          sx={{
                            bgcolor:
                              row.status === "unpaid"
                                ? "#fef2f2"
                                : isException || row.uncertain
                                  ? "#fffbeb"
                                  : "#ffffff",
                          }}
                        >
                          <TableCell sx={{ fontWeight: 700, color: "#3730a3" }}>
                            {row.member_id}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {row.name}
                            </Typography>
                            {row.uncertain && (
                              <Chip
                                size="small"
                                color="warning"
                                variant="outlined"
                                label="අවිනිශ්චිත"
                                sx={{ height: 18, fontSize: "0.62rem", mt: 0.25 }}
                              />
                            )}
                          </TableCell>
                          <TableCell sx={{ py: 0.5 }}>
                            {cropUrl ? (
                              <Box
                                component="img"
                                src={cropUrl}
                                alt={`#${row.member_id}`}
                                sx={{
                                  width: 180,
                                  maxWidth: "100%",
                                  height: "auto",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: 1,
                                  display: "block",
                                  bgcolor: "#fff",
                                }}
                              />
                            ) : (
                              <Typography variant="caption" color="text.secondary">
                                —
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Select
                              fullWidth
                              size="small"
                              value={row.status}
                              onChange={(e) =>
                                handleReviewRowChange(row.member_id, {
                                  status: e.target.value,
                                })
                              }
                              sx={{ bgcolor: "#fff", fontSize: "0.82rem" }}
                            >
                              {COLLECTION_STATUS_OPTIONS.map((opt) => (
                                <MenuItem key={opt.value} value={opt.value} sx={{ fontSize: "0.82rem" }}>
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
                                onChange={(e) =>
                                  handleReviewRowChange(row.member_id, {
                                    coconutGiven: e.target.checked,
                                  })
                                }
                              />
                            ) : row.coconutGiven ? (
                              <Chip size="small" color="success" label="✓" sx={{ minWidth: 28, height: 22, fontWeight: 800 }} />
                            ) : (
                              <Chip size="small" variant="outlined" label="—" sx={{ minWidth: 28, height: 22 }} />
                            )}
                          </TableCell>
                          <TableCell align="right">
                            {isCustom ? (
                              <TextField
                                size="small"
                                type="number"
                                value={row.cashPaid}
                                onChange={(e) =>
                                  handleReviewRowChange(row.member_id, {
                                    cashPaid: e.target.value,
                                  })
                                }
                                onWheel={(e) => e.target.blur()}
                                inputProps={{ min: 0, style: { textAlign: "right" } }}
                                sx={{ width: 92, bgcolor: "#fff" }}
                              />
                            ) : (
                              <Typography variant="body2" fontWeight={700} color="#15803d">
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
                                onChange={(e) =>
                                  handleReviewRowChange(row.member_id, {
                                    dueAmount: e.target.value,
                                  })
                                }
                                onWheel={(e) => e.target.blur()}
                                inputProps={{ min: 0, style: { textAlign: "right" } }}
                                sx={{ width: 92, bgcolor: "#fff" }}
                              />
                            ) : (
                              <Typography
                                variant="body2"
                                fontWeight={700}
                                color={Number(row.dueAmount) > 0 ? "#b91c1c" : "#64748b"}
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
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Box sx={{ display: "flex", gap: 1 }}>
          {step === "align" && (
            <Button
              startIcon={<ArrowBackIcon />}
              onClick={() => setStep("capture")}
              sx={{ textTransform: "none" }}
            >
              ආපසු (පිටු)
            </Button>
          )}
          {step === "verify" && (
            <Button
              startIcon={<ArrowBackIcon />}
              onClick={() => setStep("align")}
              sx={{ textTransform: "none" }}
            >
              ආපසු (කොන් සකසන්න)
            </Button>
          )}
          {step === "summary" && (
            <Button
              startIcon={<ArrowBackIcon />}
              onClick={() => setStep("capture")}
              sx={{ textTransform: "none" }}
            >
              ආපසු (පිටු)
            </Button>
          )}
        </Box>

        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Button onClick={onClose} color="inherit" sx={{ textTransform: "none" }}>
            අවලංගු කරන්න
          </Button>

          {step === "capture" && scannedPageCount > 0 && (
            <Button
              variant="contained"
              color="primary"
              onClick={handleOpenSummary}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              සමාලෝචනය සහ යොදන්න ({scannedPageCount}/{pages.length})
            </Button>
          )}

          {step === "verify" && (
            <Button
              variant="contained"
              color="success"
              onClick={handleSavePageResult}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              මෙම පිටුව සුරකින්න
            </Button>
          )}

          {step === "summary" && (
            <Button
              variant="contained"
              color="primary"
              onClick={handleApply}
              disabled={reviewRows.length === 0}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              ප්‍රදේශ වගුවට යොදන්න
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  )
}
