import React, { useState, useEffect, useMemo, useRef, useCallback } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2,
  IconButton,
  Paper,
  Slider,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh"
import CameraAltIcon from "@mui/icons-material/CameraAlt"
import CheckCircleIcon from "@mui/icons-material/CheckCircle"
import ContentCopyIcon from "@mui/icons-material/ContentCopy"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary"
import RotateRightIcon from "@mui/icons-material/RotateRight"
import TuneIcon from "@mui/icons-material/Tune"
import api from "../../utils/api"
import {
  DEFAULT_CORNERS,
  DEFAULT_HEADER_FOOTER,
  TREASURER_ROWS_PER_PAGE,
  loadImageFileToCanvas,
  rotateCanvas90,
  detectTableCorners,
  warpPerspective,
  detectHeaderFooterRatios,
  analyzeTreasurerSheet,
  drawTreasurerOmrOverlay,
  hitTestTreasurerRow,
  extractTreasurerRowCrops,
} from "../../utils/omrScanner"

const baseUrl = process.env.GATSBY_API_BASE_URL
const CORNER_KEYS = ["tl", "tr", "br", "bl"]
const CORNER_LABELS = { tl: "TL", tr: "TR", br: "BR", bl: "BL" }

const TREASURER_AI_PROMPT = `Extract handwritten meeting fee collections from the attached A4 sheet image and return ONLY valid JSON.

Each A4 page has:
- 4 solid black corner registration squares (use them to align/orient the page).
- A metadata banner near the top: "SHEET: TREASURER-COLLECTION | PAGE X/Y | ROWS: 25x2 (50) | LEFT: L1-L2 | RIGHT: R1-R2".
- TWO side-by-side 4-column tables framed by thick black borders, with darker horizontal dividers every 5 rows:
  1) # (pre-printed row serial number)
  2) සා. අංකය (handwritten Member ID)
  3) සාමාජික මුදල (handwritten Membership Fee amount in LKR)
  4) දඩ / හිඟ මුදල (handwritten Fine / Due amount in LKR)

Instructions:
- Read the LEFT table top-to-bottom (25 rows), then the RIGHT table top-to-bottom (25 rows).
- Include ONLY rows that have handwritten entries. Skip blank or crossed-out rows.
- If either membership or fine amount is empty/dash on a filled row, use 0 for that column.
- Also read the handwritten "මුළු සාමාජික මුදල්" and "මුළු දඩ / හිඟ මුදල්" footer totals if written (otherwise null).

Return ONLY JSON in this exact format:
{
  "entries": [
    { "row": 1, "member_id": 48, "membership": 300, "fine": 500 },
    { "row": 2, "member_id": 114, "membership": 300, "fine": 0 }
  ],
  "totals": { "membership": null, "fine": null }
}`

const fmtRs = (val) =>
  `රු. ${Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

export default function TreasurerCollectionScannerModal({
  open,
  onClose,
  paymentDate,
  existingPayments = [],
  onBulkSaved,
}) {
  const [mode, setMode] = useState("camera") // "camera" | "ai-json"
  const [step, setStep] = useState("entry") // "entry" | "align" | "verify" | "review"

  // Member lookup directory
  const [memberMap, setMemberMap] = useState(() => new Map())
  const [loadingMembers, setLoadingMembers] = useState(false)

  // Camera multi-page capture state
  const [pageDefs, setPageDefs] = useState([{ pageNumber: 1, startRowNumber: 1 }])
  const [scannedPages, setScannedPages] = useState({})
  // { [pageNumber]: { rows: number[], crops: { [rowNumber]: dataUrl } } }

  // Active editor session
  const [activePage, setActivePage] = useState(null)
  const [srcCanvas, setSrcCanvas] = useState(null)
  const [warpedCanvas, setWarpedCanvas] = useState(null)
  const [corners, setCorners] = useState({ ...DEFAULT_CORNERS })
  const [draggingCorner, setDraggingCorner] = useState(null)
  const [sensitivity, setSensitivity] = useState(5)
  const [headerRatio, setHeaderRatio] = useState(
    DEFAULT_HEADER_FOOTER.treasurer.headerRatio
  )
  const [footerRatio, setFooterRatio] = useState(
    DEFAULT_HEADER_FOOTER.treasurer.footerRatio
  )
  const [showFineTune, setShowFineTune] = useState(false)
  const [analyzedRows, setAnalyzedRows] = useState([])
  const [filledSet, setFilledSet] = useState(() => new Set())

  // AI JSON import state
  const [jsonInput, setJsonInput] = useState("")
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [aiTotals, setAiTotals] = useState(null)

  // Shared review / save state
  const [reviewRows, setReviewRows] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const alignCanvasRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const fileInputRefs = useRef({})
  const manualOverridesRef = useRef(new Map())
  const nextTempKeyRef = useRef(1)

  const existingMemberIds = useMemo(() => {
    const s = new Set()
    ;(existingPayments || []).forEach((p) => {
      if (p?.memberId !== undefined && p?.memberId !== null) {
        s.add(Number(p.memberId))
      }
    })
    return s
  }, [existingPayments])

  // Load member directory when modal opens
  useEffect(() => {
    if (!open) return
    setMode("camera")
    setStep("entry")
    setError("")
    setAiTotals(null)
    setActivePage(null)
    setSrcCanvas(null)
    setWarpedCanvas(null)
    setDraggingCorner(null)
    setShowFineTune(false)
    manualOverridesRef.current = new Map()

    let active = true
    setLoadingMembers(true)
    api
      .get(`${baseUrl}/member/getAllMembersDue`)
      .then((res) => {
        if (!active) return
        const map = new Map()
        ;(res?.data?.members || []).forEach((m) => {
          map.set(Number(m.member_id), {
            name: m.name || "",
            membershipDue: Number(m.membershipDue || 0),
            fineDue: Number(m.fineDue || 0),
            dueWithoutLoan: Number(m.dueWithoutLoan || 0),
          })
        })
        setMemberMap(map)
      })
      .catch(() => {
        if (active) setError("සාමාජික නාමාවලිය ලබා ගැනීමේදී දෝෂයක් ඇති විය.")
      })
      .finally(() => {
        if (active) setLoadingMembers(false)
      })
    return () => {
      active = false
    }
  }, [open])

  // Draw align canvas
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

  // Draw verify overlay canvas
  useEffect(() => {
    if (step !== "verify" || !warpedCanvas || !overlayCanvasRef.current) return
    drawTreasurerOmrOverlay(
      overlayCanvasRef.current,
      warpedCanvas,
      analyzedRows,
      filledSet
    )
  }, [step, warpedCanvas, analyzedRows, filledSet])

  const runAnalysis = useCallback(
    (wCanvas, pageObj, hRatio, fRatio, sens, preserveOverrides = false) => {
      if (!wCanvas || !pageObj) return
      const rows = analyzeTreasurerSheet({
        warpedCanvas: wCanvas,
        startRowNumber: pageObj.startRowNumber,
        headerRatio: hRatio,
        footerRatio: fRatio,
        sensitivity: sens,
      })

      const overrides = preserveOverrides ? manualOverridesRef.current : new Map()
      const nextFilled = new Set()
      rows.forEach((r) => {
        if (overrides.has(r.rowNumber)) {
          if (overrides.get(r.rowNumber)) nextFilled.add(r.rowNumber)
        } else if (r.status === "filled") {
          nextFilled.add(r.rowNumber)
        }
      })

      setAnalyzedRows(rows)
      setFilledSet(nextFilled)
    },
    []
  )

  const handleAddPage = () => {
    setPageDefs((prev) => {
      const nextNum = prev.length + 1
      return [
        ...prev,
        {
          pageNumber: nextNum,
          startRowNumber: (nextNum - 1) * TREASURER_ROWS_PER_PAGE + 1,
        },
      ]
    })
  }

  const handleDeleteScannedPage = (pageNumber) => {
    setScannedPages((prev) => {
      const next = { ...prev }
      delete next[pageNumber]
      return next
    })
  }

  const handleFileSelected = async (pageObj, file) => {
    if (!file) return
    setError("")
    try {
      const canvas = await loadImageFileToCanvas(file, 1600)
      const detected = detectTableCorners(canvas)
      setActivePage(pageObj)
      setSrcCanvas(canvas)
      setCorners(detected)
      setWarpedCanvas(null)
      setShowFineTune(false)
      manualOverridesRef.current = new Map()
      setStep("align")
    } catch (_) {
      setError("ඡායාරූපය කියවීමට නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න.")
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

  const handleAlignPointerUp = () => setDraggingCorner(null)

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
    const warped = warpPerspective(srcCanvas, corners, 1000, 1300)
    const { headerRatio: hR, footerRatio: fR } = detectHeaderFooterRatios(
      warped,
      "treasurer"
    )
    setWarpedCanvas(warped)
    setHeaderRatio(hR)
    setFooterRatio(fR)
    manualOverridesRef.current = new Map()
    runAnalysis(warped, activePage, hR, fR, sensitivity, false)
    setStep("verify")
  }

  const handleOverlayClick = (e) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width
    const normY = (e.clientY - rect.top) / rect.height
    const hit = hitTestTreasurerRow(analyzedRows, normX, normY)
    if (!hit) return
    setFilledSet((prev) => {
      const next = new Set(prev)
      const nextVal = !next.has(hit.rowNumber)
      if (nextVal) next.add(hit.rowNumber)
      else next.delete(hit.rowNumber)
      manualOverridesRef.current.set(hit.rowNumber, nextVal)
      return next
    })
  }

  const buildReviewFromCameraPages = (pagesDict) => {
    const list = []
    Object.keys(pagesDict)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((pNum) => {
        const pData = pagesDict[pNum]
        if (!pData) return
        ;(pData.rows || []).forEach((rowNum) => {
          list.push({
            key: `cam-${rowNum}-${nextTempKeyRef.current++}`,
            rowNumber: rowNum,
            cropUrl: pData.crops?.[rowNum] || "",
            memberId: "",
            memPayment: "",
            finePayment: "",
          })
        })
      })
    setAiTotals(null)
    setReviewRows(list)
  }

  const handleSavePageResult = () => {
    if (!activePage || !warpedCanvas) return
    const rowNumbers = Array.from(filledSet).sort((a, b) => a - b)
    const crops = extractTreasurerRowCrops(warpedCanvas, analyzedRows, filledSet)
    const nextPages = {
      ...scannedPages,
      [activePage.pageNumber]: { rows: rowNumbers, crops },
    }
    setScannedPages(nextPages)

    if (pageDefs.length === 1) {
      buildReviewFromCameraPages(nextPages)
      setStep("review")
    } else {
      setStep("entry")
    }
  }

  const handleOpenCameraReview = () => {
    buildReviewFromCameraPages(scannedPages)
    setStep("review")
  }

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(TREASURER_AI_PROMPT)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2500)
    } catch (_) {
      setError("Prompt පිටපත් කිරීමට නොහැකි විය.")
    }
  }

  const handleParseAiJson = () => {
    setError("")
    const cleaned = jsonInput
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim()
    if (!cleaned) {
      setError("කරුණාකර AI වෙතින් ලැබුණු JSON දත්ත මෙහි අලවන්න (Paste).")
      return
    }
    try {
      const parsed = JSON.parse(cleaned)
      const entries = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.entries)
          ? parsed.entries
          : []
      if (entries.length === 0) {
        setError("JSON දත්ත තුළ ලැබීම් සටහන් (entries) හමු නොවීය.")
        return
      }
      const nextRows = entries.map((item, idx) => ({
        key: `ai-${idx}-${nextTempKeyRef.current++}`,
        rowNumber: item.row ?? idx + 1,
        cropUrl: "",
        memberId:
          item.member_id !== null && item.member_id !== undefined
            ? String(item.member_id)
            : "",
        memPayment:
          item.membership !== null && item.membership !== undefined
            ? String(item.membership)
            : "",
        finePayment:
          item.fine !== null && item.fine !== undefined ? String(item.fine) : "",
      }))
      setAiTotals(parsed?.totals || null)
      setReviewRows(nextRows)
      setStep("review")
    } catch (_) {
      setError("JSON ආකෘතිය වැරදියි. කරුණාකර සම්පූර්ණ JSON ප්‍රතිදානය නැවත පරීක්ෂා කරන්න.")
    }
  }

  const handleUpdateReviewRow = (key, field, value) => {
    setReviewRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    )
  }

  const handleDeleteReviewRow = (key) => {
    setReviewRows((prev) => prev.filter((row) => row.key !== key))
  }

  const handleAddReviewRow = () => {
    setReviewRows((prev) => [
      ...prev,
      {
        key: `manual-${nextTempKeyRef.current++}`,
        rowNumber: prev.length + 1,
        cropUrl: "",
        memberId: "",
        memPayment: "",
        finePayment: "",
      },
    ])
  }

  const reviewStats = useMemo(() => {
    let validCount = 0
    let errorCount = 0
    let totalMem = 0
    let totalFine = 0
    reviewRows.forEach((r) => {
      const mId = Number(String(r.memberId).trim())
      const mem = Number(r.memPayment === "" ? 0 : r.memPayment)
      const fine = Number(r.finePayment === "" ? 0 : r.finePayment)
      const memberExists = Number.isInteger(mId) && mId > 0 && memberMap.has(mId)
      const amountsOk =
        Number.isFinite(mem) &&
        Number.isFinite(fine) &&
        mem >= 0 &&
        fine >= 0 &&
        mem + fine > 0
      if (memberExists && amountsOk) {
        validCount++
        totalMem += mem
        totalFine += fine
      } else {
        errorCount++
      }
    })
    return {
      validCount,
      errorCount,
      totalMem,
      totalFine,
      grandTotal: totalMem + totalFine,
    }
  }, [reviewRows, memberMap])

  const handleSaveAll = async () => {
    if (!paymentDate || !paymentDate.isValid()) {
      setError("කරුණාකර වලංගු ලැබීම් දිනයක් තෝරන්න.")
      return
    }
    if (reviewRows.length === 0 || reviewStats.errorCount > 0) {
      setError("සියලුම පේළි වල නිවැරදි සාමාජික අංක සහ මුදල් ඇතුළත් කර ඇති බව තහවුරු කරන්න.")
      return
    }

    setSaving(true)
    setError("")
    try {
      const payload = {
        date: paymentDate.format("YYYY-MM-DD"),
        entries: reviewRows.map((r) => ({
          memberId: Number(String(r.memberId).trim()),
          memPayment: Number(r.memPayment === "" ? 0 : r.memPayment),
          finePayment: Number(r.finePayment === "" ? 0 : r.finePayment),
        })),
      }
      const res = await api.post(`${baseUrl}/account/receipts/bulk`, payload)
      if (typeof onBulkSaved === "function") {
        onBulkSaved(res.data)
      }
      onClose()
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          "ලැබීම් සුරැකීමේදී දෝෂයක් ඇති විය. කරුණාකර නැවත උත්සාහ කරන්න."
      )
    } finally {
      setSaving(false)
    }
  }

  const scannedPageCount = Object.keys(scannedPages).length
  const totalDetectedRows = Object.values(scannedPages).reduce(
    (sum, p) => sum + (p?.rows?.length || 0),
    0
  )

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="lg" fullWidth scroll="paper">
      <DialogTitle sx={{ pb: 1 }}>
        <Typography variant="h6" fontWeight={700} component="div">
          මුදල් එකතු කිරීමේ පත්‍රිකාව ස්කෑන් / ආයාත කරන්න
        </Typography>
        <Typography variant="caption" color="text.secondary">
          ලැබීම් දිනය:{" "}
          <strong>
            {paymentDate && paymentDate.isValid()
              ? paymentDate.format("YYYY/MM/DD")
              : "-"}
          </strong>
          {loadingMembers ? " • සාමාජික නාමාවලිය පූරණය වෙමින්..." : ""}
        </Typography>
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>
            {error}
          </Alert>
        )}

        {/* Mode Selector Tabs */}
        {step === "entry" && (
          <Tabs
            value={mode}
            onChange={(_, val) => {
              setMode(val)
              setError("")
            }}
            sx={{ mb: 2, borderBottom: "1px solid #e2e8f0" }}
          >
            <Tab
              value="camera"
              label="කැමරාවෙන් ස්කෑන් කරන්න (Offline)"
              sx={{ textTransform: "none", fontWeight: 700 }}
            />
            <Tab
              value="ai-json"
              label="AI / OCR JSON ආයාතය"
              sx={{ textTransform: "none", fontWeight: 700 }}
            />
          </Tabs>
        )}

        {/* MODE 1: CAMERA CAPTURE */}
        {step === "entry" && mode === "camera" && (
          <Box>
            <Alert severity="info" sx={{ mb: 2 }}>
              මුද්‍රිත A4 තීරු 2 පත්‍රිකාව පැහැදිලි ආලෝකයේදී ඡායාරූප ගන්න. පිරවූ පේළි ස්වයංක්‍රීයව වෙන් කර,
              එක් එක් පේළියේ ඡායාරූපය අසලින්ම ඉක්මනින් අංක සහ මුදල් ඇතුළත් කළ හැක.
            </Alert>

            <Grid2 container spacing={2}>
              {pageDefs.map((p) => {
                const scanned = scannedPages[p.pageNumber]
                const rangeLabel = `${p.startRowNumber}-${p.startRowNumber + TREASURER_ROWS_PER_PAGE - 1}`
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
                      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                        <Box>
                          <Typography variant="subtitle1" fontWeight={700}>
                            පිටුව {p.pageNumber}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            පේළි {rangeLabel} (25 × 2)
                          </Typography>
                        </Box>
                        {scanned && (
                          <Chip
                            size="small"
                            color="success"
                            icon={<CheckCircleIcon />}
                            label={`පේළි ${scanned.rows.length}`}
                            sx={{ fontWeight: 700 }}
                          />
                        )}
                      </Box>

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
                          onClick={() => fileInputRefs.current[`cam-${p.pageNumber}`]?.click()}
                          sx={{ textTransform: "none", fontWeight: 600 }}
                        >
                          කැමරාවෙන් ගන්න
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<PhotoLibraryIcon />}
                          onClick={() => fileInputRefs.current[`gal-${p.pageNumber}`]?.click()}
                          sx={{ textTransform: "none", fontWeight: 600 }}
                        >
                          ගැලරියෙන් තෝරන්න
                        </Button>
                        {scanned && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteScannedPage(p.pageNumber)}
                            aria-label="පිටුව ඉවත් කරන්න"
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

            <Box sx={{ mt: 2 }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={handleAddPage}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                තවත් පිටුවක් එක් කරන්න (+50)
              </Button>
            </Box>
          </Box>
        )}

        {/* MODE 2: AI / OCR JSON IMPORT */}
        {step === "entry" && mode === "ai-json" && (
          <Box>
            <Alert severity="info" sx={{ mb: 2 }}>
              පත්‍රිකාවේ ඡායාරූපය Gemini / ChatGPT / NotebookLM වෙත යවා, පහත Prompt එක භාවිතයෙන්
              ලබාගත් JSON ප්‍රතිදානය මෙහි අලවන්න.
            </Alert>
            <Box sx={{ mb: 2 }}>
              <Button
                variant="outlined"
                startIcon={copiedPrompt ? <CheckCircleIcon color="success" /> : <ContentCopyIcon />}
                onClick={handleCopyPrompt}
                sx={{ textTransform: "none", fontWeight: 700 }}
              >
                {copiedPrompt ? "Prompt පිටපත් විය!" : "AI / OCR Prompt පිටපත් කරන්න"}
              </Button>
            </Box>
            <TextField
              fullWidth
              multiline
              minRows={8}
              maxRows={14}
              label="JSON ප්‍රතිදානය මෙහි අලවන්න"
              placeholder={'{\n  "entries": [\n    { "row": 1, "member_id": 48, "membership": 300, "fine": 500 }\n  ],\n  "totals": { "membership": 300, "fine": 500 }\n}'}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              slotProps={{
                htmlInput: {
                  style: { fontFamily: "monospace", fontSize: "0.85rem" },
                },
              }}
            />
          </Box>
        )}

        {/* STEP 2: ALIGN */}
        {step === "align" && (
          <Box>
            <Alert severity="info" sx={{ mb: 1.5 }}>
              කොළ පැහැති කොන් 4 (TL, TR, BR, BL) තීරු 2කේ වගුවේ පිටත කළු දාරයේ කොන් 4 මතට ඇදගෙන තබන්න.
            </Alert>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.5, alignItems: "center" }}>
              <Button size="small" variant="outlined" startIcon={<RotateRightIcon />} onClick={handleRotate} sx={{ textTransform: "none" }}>
                90° කරකවන්න
              </Button>
              <Button size="small" variant="outlined" startIcon={<AutoFixHighIcon />} onClick={handleAutoDetect} sx={{ textTransform: "none" }}>
                ස්වයංක්‍රීයව හඳුනාගන්න
              </Button>
              <Button size="small" variant="contained" color="success" onClick={handleRunDewarpAndScan} sx={{ textTransform: "none", fontWeight: 700, ml: "auto" }}>
                විශ්ලේෂණය කරන්න (Dewarp &amp; Scan)
              </Button>
            </Box>
            <Box sx={{ display: "flex", justifyContent: "center", bgcolor: "#111827", borderRadius: 2, p: 1, overflow: "hidden", touchAction: "none" }}>
              <canvas
                ref={alignCanvasRef}
                onMouseDown={handleAlignPointerDown}
                onMouseMove={handleAlignPointerMove}
                onMouseUp={handleAlignPointerUp}
                onMouseLeave={handleAlignPointerUp}
                onTouchStart={handleAlignPointerDown}
                onTouchMove={handleAlignPointerMove}
                onTouchEnd={handleAlignPointerUp}
                style={{ maxWidth: "100%", maxHeight: "62vh", cursor: draggingCorner ? "grabbing" : "grab", display: "block" }}
              />
            </Box>
          </Box>
        )}

        {/* STEP 3: VERIFY FILLED ROWS */}
        {step === "verify" && (
          <Box>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 1.5, alignItems: "center" }}>
              <Chip size="small" color="success" label={`හඳුනාගත් පිරවූ පේළි: ${filledSet.size} / 50`} sx={{ fontWeight: 700 }} />
              <Button size="small" startIcon={<TuneIcon />} onClick={() => setShowFineTune((v) => !v)} sx={{ textTransform: "none", ml: "auto" }}>
                {showFineTune ? "සැකසුම් සඟවන්න" : "සියුම් සැකසුම්"}
              </Button>
            </Box>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              පිරවූ පේළියක් එක් කිරීමට හෝ ඉවත් කිරීමට රූපයේ එම පේළිය මත ක්ලික් / ටැප් කරන්න.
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
                    onChange={(_, val) => {
                      setSensitivity(val)
                      runAnalysis(warpedCanvas, activePage, headerRatio, footerRatio, val, true)
                    }}
                  />
                </Grid2>
              </Grid2>
              <Collapse in={showFineTune}>
                <Grid2 container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid2 size={{ xs: 12, sm: 6 }}>
                    <Typography variant="caption" fontWeight={600}>
                      Header Top: {(headerRatio * 100).toFixed(1)}%
                    </Typography>
                    <Slider
                      size="small"
                      min={0.01}
                      max={0.14}
                      step={0.002}
                      value={headerRatio}
                      onChange={(_, val) => {
                        setHeaderRatio(val)
                        runAnalysis(warpedCanvas, activePage, val, footerRatio, sensitivity, true)
                      }}
                    />
                  </Grid2>
                  <Grid2 size={{ xs: 12, sm: 6 }}>
                    <Typography variant="caption" fontWeight={600}>
                      Footer Bottom: {(footerRatio * 100).toFixed(1)}%
                    </Typography>
                    <Slider
                      size="small"
                      min={0.82}
                      max={0.992}
                      step={0.002}
                      value={footerRatio}
                      onChange={(_, val) => {
                        setFooterRatio(val)
                        runAnalysis(warpedCanvas, activePage, headerRatio, val, sensitivity, true)
                      }}
                    />
                  </Grid2>
                </Grid2>
              </Collapse>
            </Paper>
            <Box sx={{ display: "flex", justifyContent: "center", bgcolor: "#111827", borderRadius: 2, p: 1, overflow: "auto" }}>
              <canvas
                ref={overlayCanvasRef}
                onClick={handleOverlayClick}
                style={{ maxWidth: "100%", height: "auto", cursor: "pointer", display: "block" }}
              />
            </Box>
          </Box>
        )}

        {/* STEP 4: SHARED REVIEW & BULK SAVE */}
        {step === "review" && (
          <Box>
            <Grid2 container spacing={1.5} sx={{ mb: 2 }}>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#f8fafc", textAlign: "center" }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    වලංගු ලදුපත්
                  </Typography>
                  <Typography variant="h6" fontWeight={800}>
                    {reviewStats.validCount}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#f0fdf4", borderColor: "#bbf7d0", textAlign: "center" }}>
                  <Typography variant="caption" color="#166534" fontWeight={600}>
                    සාමාජික මුදල්
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={800} color="#14532d">
                    {fmtRs(reviewStats.totalMem)}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#eff6ff", borderColor: "#bfdbfe", textAlign: "center" }}>
                  <Typography variant="caption" color="#1d4ed8" fontWeight={600}>
                    දඩ / හිඟ මුදල්
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={800} color="#1e3a8a">
                    {fmtRs(reviewStats.totalFine)}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 2.4 }}>
                <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#eef2ff", borderColor: "#c7d2fe", textAlign: "center" }}>
                  <Typography variant="caption" color="#3730a3" fontWeight={600}>
                    මුළු එකතුව
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={800} color="#312e81">
                    {fmtRs(reviewStats.grandTotal)}
                  </Typography>
                </Paper>
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 2.4 }}>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.25,
                    bgcolor: reviewStats.errorCount > 0 ? "#fef2f2" : "#f8fafc",
                    borderColor: reviewStats.errorCount > 0 ? "#fecaca" : "#e2e8f0",
                    textAlign: "center",
                  }}
                >
                  <Typography
                    variant="caption"
                    color={reviewStats.errorCount > 0 ? "#b91c1c" : "text.secondary"}
                    fontWeight={600}
                  >
                    දෝෂ / නොහඳුනන
                  </Typography>
                  <Typography
                    variant="h6"
                    fontWeight={800}
                    color={reviewStats.errorCount > 0 ? "#991b1b" : "text.secondary"}
                  >
                    {reviewStats.errorCount}
                  </Typography>
                </Paper>
              </Grid2>
            </Grid2>

            {aiTotals &&
              (aiTotals.membership !== null || aiTotals.fine !== null) && (
                <Alert severity="info" sx={{ mb: 1.5 }}>
                  පත්‍රිකාවේ ලියා ඇති මුළු එකතු (AI):{" "}
                  {aiTotals.membership !== null && (
                    <strong>සාමාජික මුදල්: {fmtRs(aiTotals.membership)} </strong>
                  )}
                  {aiTotals.fine !== null && (
                    <strong>• දඩ / හිඟ: {fmtRs(aiTotals.fine)}</strong>
                  )}
                </Alert>
              )}

            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: "52vh" }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", width: 48 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 220 }}>
                      ස්කෑන් ඡායාරූපය
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", minWidth: 210 }}>
                      සාමාජික අංකය / නම
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", width: 130 }}>
                      සාමාජික මුදල
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", width: 130 }}>
                      දඩ / හිඟ මුදල
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f1f5f9", width: 52 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {reviewRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 3, color: "text.secondary" }}>
                        ලැබීම් පේළි නොමැත. &ldquo;+ පේළියක් එක් කරන්න&rdquo; ක්ලික් කරන්න.
                      </TableCell>
                    </TableRow>
                  ) : (
                    reviewRows.map((row) => {
                      const mIdNum = Number(String(row.memberId).trim())
                      const info =
                        Number.isInteger(mIdNum) && mIdNum > 0
                          ? memberMap.get(mIdNum)
                          : null
                      const hasIdText = String(row.memberId).trim() !== ""
                      const idInvalid = hasIdText && !info
                      const alreadyPaidToday = info && existingMemberIds.has(mIdNum)
                      return (
                        <TableRow
                          key={row.key}
                          sx={{ bgcolor: idInvalid ? "#fef2f2" : "#ffffff" }}
                        >
                          <TableCell sx={{ fontWeight: 700, color: "#475569" }}>
                            {row.rowNumber}
                          </TableCell>
                          <TableCell sx={{ py: 0.5 }}>
                            {row.cropUrl ? (
                              <Box
                                component="img"
                                src={row.cropUrl}
                                alt={`Row ${row.rowNumber}`}
                                sx={{
                                  width: 240,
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
                                AI JSON
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              type="number"
                              placeholder="උදා: 48"
                              value={row.memberId}
                              error={idInvalid}
                              onChange={(e) =>
                                handleUpdateReviewRow(row.key, "memberId", e.target.value)
                              }
                              onWheel={(e) => e.target.blur()}
                              sx={{ width: 110, bgcolor: "#fff" }}
                            />
                            {info && (
                              <Box sx={{ mt: 0.4 }}>
                                <Typography variant="caption" display="block" fontWeight={700} color="#0f172a">
                                  {info.name}
                                </Typography>
                                <Typography variant="caption" display="block" color="text.secondary">
                                  සා.හිඟ: {info.membershipDue} • දඩ: {info.fineDue}
                                </Typography>
                                {alreadyPaidToday && (
                                  <Chip
                                    size="small"
                                    color="warning"
                                    label="අද දැනටමත් සටහන් ඇත"
                                    sx={{ height: 18, fontSize: "0.62rem", mt: 0.25, fontWeight: 700 }}
                                  />
                                )}
                              </Box>
                            )}
                            {idInvalid && (
                              <Typography variant="caption" display="block" color="error" fontWeight={700} sx={{ mt: 0.25 }}>
                                සාමාජිකයා හමු නොවීය
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              type="number"
                              placeholder="0"
                              value={row.memPayment}
                              onChange={(e) =>
                                handleUpdateReviewRow(row.key, "memPayment", e.target.value)
                              }
                              onWheel={(e) => e.target.blur()}
                              inputProps={{ min: 0, style: { textAlign: "right" } }}
                              sx={{ width: 110, bgcolor: "#fff" }}
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              type="number"
                              placeholder="0"
                              value={row.finePayment}
                              onChange={(e) =>
                                handleUpdateReviewRow(row.key, "finePayment", e.target.value)
                              }
                              onWheel={(e) => e.target.blur()}
                              inputProps={{ min: 0, style: { textAlign: "right" } }}
                              sx={{ width: 110, bgcolor: "#fff" }}
                            />
                          </TableCell>
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteReviewRow(row.key)}
                              aria-label="පේළිය ඉවත් කරන්න"
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            <Box sx={{ mt: 1.5 }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={handleAddReviewRow}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                + පේළියක් එක් කරන්න
              </Button>
            </Box>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Box sx={{ display: "flex", gap: 1 }}>
          {step === "align" && (
            <Button startIcon={<ArrowBackIcon />} onClick={() => setStep("entry")} sx={{ textTransform: "none" }}>
              ආපසු
            </Button>
          )}
          {step === "verify" && (
            <Button startIcon={<ArrowBackIcon />} onClick={() => setStep("align")} sx={{ textTransform: "none" }}>
              ආපසු (කොන් සකසන්න)
            </Button>
          )}
          {step === "review" && (
            <Button startIcon={<ArrowBackIcon />} onClick={() => setStep("entry")} disabled={saving} sx={{ textTransform: "none" }}>
              ආපසු
            </Button>
          )}
        </Box>

        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Button onClick={onClose} color="inherit" disabled={saving} sx={{ textTransform: "none" }}>
            අවලංගු කරන්න
          </Button>

          {step === "entry" && mode === "camera" && scannedPageCount > 0 && (
            <Button
              variant="contained"
              onClick={handleOpenCameraReview}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              සමාලෝචනය සහ ඇතුළත් කිරීම ({totalDetectedRows})
            </Button>
          )}

          {step === "entry" && mode === "ai-json" && (
            <Button
              variant="contained"
              onClick={handleParseAiJson}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              දත්ත පරීක්ෂා කරන්න
            </Button>
          )}

          {step === "verify" && (
            <Button
              variant="contained"
              color="success"
              onClick={handleSavePageResult}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              පිටුව සුරකින්න ({filledSet.size})
            </Button>
          )}

          {step === "review" && (
            <Button
              variant="contained"
              color="primary"
              onClick={handleSaveAll}
              disabled={saving || reviewRows.length === 0 || reviewStats.errorCount > 0}
              startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
              sx={{ textTransform: "none", fontWeight: 700 }}
            >
              {saving ? "සුරකිමින්..." : `සියලු ලැබීම් සුරකින්න (${reviewStats.validCount})`}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  )
}
