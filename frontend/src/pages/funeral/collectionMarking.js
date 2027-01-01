import React, { useState, useEffect, useRef } from "react"
import {
  Container,
  Typography,
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  Alert,
  CircularProgress,
  Avatar,
  Chip,
} from "@mui/material"
import {
  Print as PrintIcon,
  PeopleAlt as PeopleAltIcon,
  Checklist as ChecklistIcon,
  LocationOn as LocationOnIcon,
} from "@mui/icons-material"
import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import api from "../../utils/api"

const baseUrl = process.env.GATSBY_API_BASE_URL

// True A4 portrait sizing constants (mm)
const A4_WIDTH_MM = 210
const A4_HEIGHT_MM = 297
const TOP_MARGIN_MM = 8
const RIGHT_MARGIN_MM = 12
const BOTTOM_MARGIN_MM = 9
const LEFT_MARGIN_MM = 14
const INNER_FRAME_PAD_Y_MM = 3.5
const INNER_FRAME_PAD_X_MM = 4
const HEADER_RESERVE_MM = 33
const LEGEND_RESERVE_MM = 4.5
const FOOTER_RESERVE_MM = 11
const FOOTER_BUFFER_MM = 5
const TABLE_HEAD_MM = 8
const TOTAL_ROW_MM = 8.5

const MONO_FONT = "'Roboto Mono', 'Courier New', monospace"

export default function CollectionMarking() {
  const [members, setMembers] = useState([])
  const [selectedArea, setSelectedArea] = useState("")
  const [areas, setAreas] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const [collectionData, setCollectionData] = useState({})
  const fetchReqIdRef = useRef(0)

  const [rowHeightMm, setRowHeightMm] = useState(9)
  const [printFontSizeMm, setPrintFontSizeMm] = useState(3.5)
  const [nameFontSizeMm, setNameFontSizeMm] = useState(3.5)
  const [memberIdFontSizeMm, setMemberIdFontSizeMm] = useState(4.2)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  useEffect(() => { fetchAreas() }, [])

  const handleAuthStateChange = authData => setIsAuthenticated(Boolean(authData?.isAuthenticated))

  const fetchAreas = async () => {
    try {
      const res = await api.get(`${baseUrl}/member/areas`)
      if (res.data.success) setAreas(res.data.areas)
    } catch (err) {
      console.error(err)
      setError("ප්‍රදේශ තොරතුරු ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
    }
  }

  const fetchMembersForMarking = async (areaOverride) => {
    const areaToFetch = typeof areaOverride === "string" ? areaOverride : selectedArea
    if (!areaToFetch) {
      setMembers([])
      setCollectionData({})
      setError("කරුණාකර ප්‍රදේශය තෝරන්න")
      return
    }
    const reqId = ++fetchReqIdRef.current
    setMembers([])
    setCollectionData({})
    setError("")
    setLoading(true)
    try {
      const res = await api.get(`${baseUrl}/member/forCollectionMarking?area=${encodeURIComponent(areaToFetch)}`)
      if (reqId !== fetchReqIdRef.current) return
      if (res.data.success) {
        setMembers(res.data.members)
        const initial = {}
        res.data.members.forEach(m => (initial[m._id] = { collected: false, money: "", coconut: "" }))
        setCollectionData(initial)
      } else setError("සාමාජිකයින් ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
    } catch (err) {
      if (reqId !== fetchReqIdRef.current) return
      console.error(err); setError("සාමාජිකයින් ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
    } finally {
      if (reqId === fetchReqIdRef.current) setLoading(false)
    }
  }

  const handlePrint = () => window.print()

  // automatically fetch members when the selected area changes
  useEffect(() => {
    if (selectedArea) fetchMembersForMarking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedArea])

  // sizing for print: compute rowsPerPage, rowHeightMm, and readable font size for true A4
  useEffect(() => {
    const calc = () => {
      try {
        const usableForRows = Math.max(
          0,
          A4_HEIGHT_MM -
            TOP_MARGIN_MM -
            BOTTOM_MARGIN_MM -
            INNER_FRAME_PAD_Y_MM * 2 -
            HEADER_RESERVE_MM -
            LEGEND_RESERVE_MM -
            FOOTER_RESERVE_MM -
            FOOTER_BUFFER_MM -
            TABLE_HEAD_MM -
            TOTAL_ROW_MM
        )
        const minRowMm = 5.2
        const maxRowMm = 9.0
        const maxRowsPerPage = Math.max(1, Math.floor(usableForRows / minRowMm))
        const count = Math.max(1, members.length)
        const targetRows = Math.min(count, maxRowsPerPage)
        const rawRowHeight = usableForRows / targetRows
        const finalRowHeight = Math.max(minRowMm, Math.min(maxRowMm, rawRowHeight))
        const fitsSinglePage = count <= maxRowsPerPage
        const baseFontMm = Math.max(2.5, Math.min(3.1, finalRowHeight * 0.40))

        const nameColUsableWidthMm =
          (A4_WIDTH_MM - LEFT_MARGIN_MM - RIGHT_MARGIN_MM - INNER_FRAME_PAD_X_MM * 2) * 0.46 - 3
        const maxNameLen = members.reduce(
          (max, m) => Math.max(max, String(m?.name || '').trim().length),
          1
        )
        const horizontalNameCapMm = nameColUsableWidthMm / (maxNameLen * 0.62)

        let computedNameFontMm
        if (fitsSinglePage) {
          computedNameFontMm = Math.max(
            baseFontMm,
            Math.min(4.0, finalRowHeight * 0.56, horizontalNameCapMm)
          )
        } else {
          computedNameFontMm = Math.max(2.5, Math.min(3.0, finalRowHeight * 0.42))
        }
        const computedMemberIdFontMm = Math.max(4.2, Math.min(6.2, finalRowHeight * 0.78))

        setRowHeightMm(finalRowHeight)
        setPrintFontSizeMm(baseFontMm)
        setNameFontSizeMm(computedNameFontMm)
        setMemberIdFontSizeMm(computedMemberIdFontMm)
        setRowsPerPage(maxRowsPerPage)
      } catch (err) {
        console.error('calc error', err)
      }
    }
    calc()
    window.addEventListener('resize', calc)
    return () => window.removeEventListener('resize', calc)
  }, [members])

  // paginate members
  const pages = []
  for (let i = 0; i < members.length; i += rowsPerPage) pages.push(members.slice(i, i + rowsPerPage))
  if (pages.length === 0) pages.push([])

  if (!isAuthenticated) return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Container maxWidth="md" sx={{ mt: 4 }}>
        <Alert severity="info">මෙම පිටුවට ප්‍රවේශ වීමට කරුණාකර ලොගින් වන්න</Alert>
      </Container>
    </Layout>
  )

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />

      <Container maxWidth="lg" sx={{ mt: 3, mb: 4 }}>
        <Box className="no-print" sx={{ '@media print': { display: 'none' } }}>

          {/* Gradient Header */}
          <Paper
            elevation={3}
            sx={{
              p: { xs: 2, sm: 3 },
              mb: 3,
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              borderRadius: 3,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: 'rgba(255,255,255,0.2)', width: 52, height: 52 }}>
                <ChecklistIcon sx={{ fontSize: 30 }} />
              </Avatar>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h5" fontWeight="bold" sx={{ lineHeight: 1.2 }}>
                  අතිරේක ආධාර ගෙවිය යුතු සාමාජිකයන්
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.85, mt: 0.5 }}>
                  ප්‍රදේශය අනුව අතිරේක ආධාර සලකුණු
                </Typography>
              </Box>
            </Box>
            {!loading && members.length > 0 && (
              <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Chip
                  icon={<PeopleAltIcon />}
                  label={`සාමාජිකයින් ${members.length} දෙනෙක්`}
                  sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 'bold', '& .MuiChip-icon': { color: 'white' } }}
                />
                <Chip
                  icon={<LocationOnIcon />}
                  label={selectedArea}
                  sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', '& .MuiChip-icon': { color: 'white' } }}
                />
              </Box>
            )}
          </Paper>

          {/* Area Selector */}
          <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 2 }}>
            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 2, color: '#667eea' }}>
              ප්‍රදේශය තෝරන්න
            </Typography>
            <FormControl fullWidth>
              <InputLabel>ප්‍රදේශය</InputLabel>
              <Select
                value={selectedArea}
                label="ප්‍රදේශය"
                onChange={e => {
                  const nextArea = e.target.value
                  setMembers([])
                  setCollectionData({})
                  setError("")
                  setSelectedArea(nextArea)
                }}
                sx={{ borderRadius: 2, '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#667eea' } }}
              >
                {areas.map(a => <MenuItem key={a} value={a}>{a}</MenuItem>)}
              </Select>
            </FormControl>
          </Paper>

          {error && <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }}>{error}</Alert>}

          {/* Loading State */}
          {loading && (
            <Paper elevation={2} sx={{ p: 5, mb: 3, borderRadius: 2, textAlign: 'center' }}>
              <CircularProgress sx={{ color: '#667eea', mb: 2 }} />
              <Typography variant="body1" color="text.secondary">
                {selectedArea} ප්‍රදේශයේ සාමාජිකයින් ලබා ගනිමින් පවතී...
              </Typography>
            </Paper>
          )}

          {/* Members Table */}
          {!loading && members.length > 0 && (
            <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden', mb: 3 }}>
              <Box sx={{
                px: 3, py: 2,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2,
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              }}>
                <Typography variant="h6" fontWeight="bold" sx={{ color: 'white' }}>
                  සාමාජිකයන්
                </Typography>
                <Button
                  variant="contained"
                  startIcon={<PrintIcon />}
                  onClick={handlePrint}
                  sx={{
                    bgcolor: 'rgba(255,255,255,0.2)',
                    color: 'white',
                    borderRadius: 2,
                    textTransform: 'none',
                    fontWeight: 'bold',
                    border: '1px solid rgba(255,255,255,0.4)',
                    '&:hover': { bgcolor: 'rgba(255,255,255,0.3)' },
                  }}
                >
                  මුද්‍රණය කරන්න
                </Button>
              </Box>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: 'rgba(102, 126, 234, 0.08)' }}>
                      <TableCell sx={{ fontWeight: 'bold', width: 60, color: '#667eea' }}>#</TableCell>
                      <TableCell sx={{ fontWeight: 'bold', width: 110, color: '#667eea' }}>සා. අංකය</TableCell>
                      <TableCell sx={{ fontWeight: 'bold', color: '#667eea' }}>නම</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {members.map((m, i) => (
                      <TableRow
                        key={m._id}
                        sx={{
                          backgroundColor: i % 2 === 0 ? 'rgba(102,126,234,0.03)' : 'white',
                          '&:hover': { backgroundColor: 'rgba(102,126,234,0.08)' },
                        }}
                      >
                        <TableCell>
                          <Typography variant="body2" color="text.secondary">{i + 1}</Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={`#${m.member_id}`}
                            size="small"
                            sx={{ bgcolor: 'rgba(102,126,234,0.12)', color: '#667eea', fontWeight: 'bold', fontSize: '0.75rem' }}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{m.name}</Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          )}
        </Box>

        {/* Print pages */}
        <Box className="print-root" sx={{ display: 'none', '@media print': { display: 'block' } }}>
          {pages.map((pageMembers, pageIndex) => {
            const isLastPage = pageIndex === pages.length - 1
            const cellFontSize = `${printFontSizeMm}mm`
            const nameFontSize = `${nameFontSizeMm.toFixed(2)}mm`
            const memberIdFontSize = `${memberIdFontSizeMm.toFixed(2)}mm`
            const checkboxMm = Math.max(3.4, Math.min(4.4, rowHeightMm - 1.6))
            const firstId = pageMembers[0]?.member_id ?? '-'
            const lastId = pageMembers[pageMembers.length - 1]?.member_id ?? '-'
            const cornerMarkBase = {
              position: 'absolute',
              width: '3mm',
              height: '3mm',
              backgroundColor: '#000',
              pointerEvents: 'none',
            }
            const writeBoxSx = {
              flex: 1,
              border: '1px solid #000',
              bgcolor: '#fff',
              minHeight: '5.5mm',
              boxSizing: 'border-box',
            }

            return (
              <Box
                key={pageIndex}
                className="print-page"
                sx={{
                  width: `${A4_WIDTH_MM}mm`,
                  height: `${A4_HEIGHT_MM}mm`,
                  boxSizing: 'border-box',
                  padding: `${TOP_MARGIN_MM}mm ${RIGHT_MARGIN_MM}mm ${BOTTOM_MARGIN_MM}mm ${LEFT_MARGIN_MM}mm`,
                  pageBreakAfter: isLastPage ? 'auto' : 'always',
                  breakAfter: isLastPage ? 'auto' : 'page',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  bgcolor: '#fff',
                  color: '#000',
                }}
              >
                {/* Inner OCR Registration Frame */}
                <Box
                  sx={{
                    position: 'relative',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: 0,
                    px: `${INNER_FRAME_PAD_X_MM}mm`,
                    py: `${INNER_FRAME_PAD_Y_MM}mm`,
                    boxSizing: 'border-box',
                  }}
                >
                  {/* 4 corner fiducial / registration marks for photo alignment */}
                  <Box sx={{ ...cornerMarkBase, top: 0, left: 0 }} />
                  <Box sx={{ ...cornerMarkBase, top: 0, right: 0 }} />
                  <Box sx={{ ...cornerMarkBase, bottom: 0, left: 0 }} />
                  <Box sx={{ ...cornerMarkBase, bottom: 0, right: 0 }} />

                  {/* Header */}
                  <Box sx={{ width: '100%', mb: '2mm', flex: '0 0 auto' }}>
                    <Box sx={{ textAlign: 'center', mb: '1mm' }}>
                      <Typography sx={{ fontWeight: 'bold', fontSize: `${Math.min(5.0, printFontSizeMm + 1.2)}mm`, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                        විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය{' '}
                        <Box component="span" sx={{ fontWeight: 500, fontSize: `${printFontSizeMm + 0.5}mm` }}>
                          - අතිරේක ආධාර
                        </Box>
                      </Typography>
                    </Box>

                    <Divider sx={{ borderColor: '#000', mb: '2mm' }} />

                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: '1.35fr 1fr',
                        columnGap: '6mm',
                        rowGap: '1.5mm',
                        width: '100%',
                        fontSize: cellFontSize,
                        alignItems: 'center',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '1.5mm', minWidth: 0 }}>
                        <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          සාමාජික අංකය:
                        </Box>
                        <Box sx={writeBoxSx} />
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '1.5mm', justifyContent: 'flex-end', minWidth: 0 }}>
                        <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          ප්‍රදේශය:
                        </Box>
                        <Box component="span" sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {selectedArea}
                        </Box>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                        <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          මියගිය පුද්ගලයාගේ නම:
                        </Box>
                        <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4.5mm' }} />
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '1.5mm', minWidth: 0 }}>
                        <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          දිනය:
                        </Box>
                        <Box sx={writeBoxSx} />
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '1.5mm', minWidth: 0 }}>
                        <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          පොල් ගෙඩියක මිල: රු.
                        </Box>
                        <Box sx={writeBoxSx} />
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', minWidth: 0 }}>
                        {pages.length > 1 && (
                          <Box component="span" sx={{ fontSize: `${Math.max(2.6, printFontSizeMm - 0.3)}mm`, fontWeight: 600 }}>
                            පිටුව {pageIndex + 1} / {pages.length}
                          </Box>
                        )}
                      </Box>
                    </Box>

                    {/* Machine-readable metadata banner for OCR / Vision-AI */}
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        border: '1px solid #000',
                        bgcolor: '#f1f5f9',
                        py: '0.8mm',
                        px: '2mm',
                        mt: '1.5mm',
                      }}
                    >
                      <Typography
                        sx={{
                          fontFamily: MONO_FONT,
                          fontWeight: 700,
                          fontSize: '2.4mm',
                          letterSpacing: '0.15mm',
                          color: '#000',
                          lineHeight: 1.2,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {`SHEET: FUNERAL-COLLECTION | AREA: ${selectedArea} | PAGE ${pageIndex + 1}/${pages.length} | ROWS: ${pageMembers.length} | IDs: ${firstId}-${lastId}`}
                      </Typography>
                    </Box>
                  </Box>

                  {/* Table */}
                  <TableContainer
                    sx={{
                      width: '100%',
                      overflow: 'visible',
                      boxSizing: 'border-box',
                      flex: '0 0 auto',
                    }}
                  >
                    <Table
                      size="small"
                      sx={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        tableLayout: 'fixed',
                        border: '2px solid #000',
                      }}
                    >
                      <TableHead>
                        <TableRow sx={{ height: `${TABLE_HEAD_MM}mm`, backgroundColor: '#e2e8f0' }}>
                          <TableCell sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderLeft: '2px solid #000', borderRight: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '7%', padding: '0.8mm 0.5mm', fontSize: cellFontSize, color: '#000' }}>
                            අංකය
                          </TableCell>
                          <TableCell sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderRight: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '13%', padding: '0.8mm 0.5mm', fontSize: cellFontSize, color: '#000' }}>
                            සා. අංකය
                          </TableCell>
                          <TableCell className="name-col" sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderRight: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '46%', padding: '0.8mm 1.5mm', fontSize: cellFontSize, color: '#000' }}>
                            නම
                          </TableCell>
                          <TableCell sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderRight: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '20%', padding: '0.8mm 1mm', fontSize: cellFontSize, color: '#000' }}>
                            මුදල (රු.)
                          </TableCell>
                          <TableCell sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderRight: '2px solid #000', textAlign: 'center', fontWeight: 'bold', width: '14%', padding: '0.8mm 0.5mm', fontSize: cellFontSize, color: '#000' }}>
                            පොල්
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {pageMembers.map((m, i) => {
                          const isGroupEnd = (i + 1) % 5 === 0 && i < pageMembers.length - 1
                          const rowBottomBorder = isGroupEnd ? '2px solid #000' : '1px solid #000'
                          const infoBg = i % 2 === 1 ? '#f8fafc' : '#ffffff'
                          return (
                            <TableRow key={m._id} sx={{ height: `${rowHeightMm}mm` }}>
                              <TableCell sx={{ borderLeft: '2px solid #000', borderRight: '1px solid #000', borderBottom: rowBottomBorder, bgcolor: infoBg, textAlign: 'center', padding: '0.35mm 0.5mm', fontSize: cellFontSize, lineHeight: 1.15, color: '#000' }}>
                                {pageIndex * rowsPerPage + i + 1}
                              </TableCell>
                              <TableCell sx={{ borderRight: '1px solid #000', borderBottom: rowBottomBorder, bgcolor: infoBg, textAlign: 'center', padding: '0.15mm 0.5mm', fontFamily: MONO_FONT, fontVariantNumeric: 'tabular-nums', fontSize: memberIdFontSize, fontWeight: 800, letterSpacing: '0.25mm', lineHeight: 1.0, color: '#000' }}>
                                {m.member_id}
                              </TableCell>
                              <TableCell className="name-cell" sx={{ borderRight: '1px solid #000', borderBottom: rowBottomBorder, bgcolor: infoBg, textAlign: 'left', padding: '0.2mm 1.5mm', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: nameFontSize, lineHeight: 1.1, color: '#000' }}>
                                {m.name}
                              </TableCell>
                              <TableCell sx={{ borderRight: '1px solid #000', borderBottom: rowBottomBorder, bgcolor: '#ffffff', textAlign: 'center', padding: '0.35mm 1mm', fontSize: cellFontSize, lineHeight: 1.15, color: '#000' }}>
                                {collectionData[m._id]?.money || ''}
                              </TableCell>
                              <TableCell sx={{ borderRight: '2px solid #000', borderBottom: rowBottomBorder, bgcolor: '#ffffff', textAlign: 'center', padding: '0.25mm 0.5mm', verticalAlign: 'middle', color: '#000' }}>
                                <Box
                                  sx={{
                                    width: `${checkboxMm}mm`,
                                    height: `${checkboxMm}mm`,
                                    border: '1.5px solid #000',
                                    bgcolor: '#fff',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxSizing: 'border-box',
                                    verticalAlign: 'middle',
                                    fontSize: `${Math.max(2.6, checkboxMm * 0.72)}mm`,
                                    lineHeight: 1,
                                    fontWeight: 700,
                                  }}
                                >
                                  {collectionData[m._id]?.coconut || ''}
                                </Box>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                        <TableRow sx={{ height: `${TOTAL_ROW_MM}mm` }}>
                          <TableCell
                            colSpan={3}
                            sx={{
                              borderTop: '2px solid #000',
                              borderBottom: '2px solid #000',
                              borderLeft: '2px solid #000',
                              borderRight: '1px solid #000',
                              bgcolor: '#e2e8f0',
                              textAlign: 'right',
                              fontWeight: 'bold',
                              padding: '0.8mm 3mm',
                              fontSize: cellFontSize,
                              color: '#000',
                            }}
                          >
                            {pages.length > 1 && !isLastPage ? 'පිටු එකතුව (Page Total)' : 'මුළු එකතුව (Total)'}
                          </TableCell>
                          <TableCell sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderRight: '1px solid #000', bgcolor: '#ffffff', fontWeight: 'bold', padding: '0.8mm 1mm', fontSize: cellFontSize, color: '#000' }} />
                          <TableCell sx={{ borderTop: '2px solid #000', borderBottom: '2px solid #000', borderRight: '2px solid #000', bgcolor: '#ffffff', fontWeight: 'bold', padding: '0.8mm 0.5mm', fontSize: cellFontSize, color: '#000' }} />
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>

                  {/* Compact Legend */}
                  <Typography
                    sx={{
                      fontSize: '2.3mm',
                      color: '#333',
                      mt: '1.2mm',
                      lineHeight: 1.2,
                      flex: '0 0 auto',
                    }}
                  >
                    * මුදල තීරුවේ ඉලක්කම් පැහැදිලිව ලියන්න (උදා: 200) | පොල් ලබා දුන් විට □ කොටුව තුළ ✓ සලකුණු කරන්න.
                  </Typography>

                  {/* Footer */}
                  <Box
                    sx={{
                      mt: 'auto',
                      pt: '2mm',
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '10mm',
                      width: '100%',
                      minHeight: `${FOOTER_RESERVE_MM}mm`,
                      flex: '0 0 auto',
                      fontSize: cellFontSize,
                    }}
                  >
                    <Box sx={{ flex: 1.4, display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        එකතු කළ සාමාජිකයාගේ නම:
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4mm' }} />
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        අත්සන:
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4mm' }} />
                    </Box>
                  </Box>
                </Box>
              </Box>
            )
          })}
        </Box>

        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 0;
            }
            * {
              print-color-adjust: exact !important;
              -webkit-print-color-adjust: exact !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #fff !important;
            }
            body * {
              visibility: hidden;
            }
            header, nav, footer, .MuiAppBar-root, .no-print {
              display: none !important;
            }
            .print-root, .print-root * {
              visibility: visible;
            }
            .print-root {
              position: absolute;
              left: 0;
              top: 0;
              width: ${A4_WIDTH_MM}mm;
              margin: 0;
              padding: 0;
            }
            .print-page {
              box-sizing: border-box;
              margin: 0;
            }
            .print-page table {
              width: 100%;
              border-collapse: collapse;
            }
            .print-page th, .print-page td {
              color: #000;
            }
            .print-page .name-cell {
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .print-page tr {
              page-break-inside: avoid;
              break-inside: avoid;
            }
          }
        `}</style>
      </Container>
    </Layout>
  )
}
