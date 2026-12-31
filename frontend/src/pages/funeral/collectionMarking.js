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
const RIGHT_MARGIN_MM = 14
const BOTTOM_MARGIN_MM = 10
const LEFT_MARGIN_MM = 18
const HEADER_RESERVE_MM = 31
const FOOTER_RESERVE_MM = 15
const FOOTER_BUFFER_MM = 4
const TABLE_HEAD_MM = 7.5
const TOTAL_ROW_MM = 8.5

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
            HEADER_RESERVE_MM -
            FOOTER_RESERVE_MM -
            FOOTER_BUFFER_MM -
            TABLE_HEAD_MM -
            TOTAL_ROW_MM
        )
        const minRowMm = 4.8
        const maxRowMm = 9.0
        const maxRowsPerPage = Math.max(1, Math.floor(usableForRows / minRowMm))
        const count = Math.max(1, members.length)
        const targetRows = Math.min(count, maxRowsPerPage)
        const rawRowHeight = usableForRows / targetRows
        const finalRowHeight = Math.max(minRowMm, Math.min(maxRowMm, rawRowHeight))
        const fontMm = Math.max(2.5, Math.min(3.1, finalRowHeight * 0.42))

        setRowHeightMm(finalRowHeight)
        setPrintFontSizeMm(fontMm)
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
            const safeTableMaxHeight = Math.max(
              0,
              A4_HEIGHT_MM -
                TOP_MARGIN_MM -
                BOTTOM_MARGIN_MM -
                HEADER_RESERVE_MM -
                FOOTER_RESERVE_MM -
                FOOTER_BUFFER_MM
            )
            const isLastPage = pageIndex === pages.length - 1
            const cellFontSize = `${printFontSizeMm}mm`
            const memberIdFontSize = `${Math.min(4.6, printFontSizeMm + 1.0)}mm`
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
                {/* Header */}
                <Box sx={{ width: '100%', mb: '3mm', flex: '0 0 auto' }}>
                  <Box sx={{ textAlign: 'center', mb: '1mm' }}>
                    <Typography sx={{ fontWeight: 'bold', fontSize: `${Math.min(5.0, printFontSizeMm + 1.2)}mm`, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                      විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය{' '}
                      <Box component="span" sx={{ fontWeight: 500, fontSize: `${printFontSizeMm + 0.5}mm` }}>
                        - අතිරේක ආධාර
                      </Box>
                    </Typography>
                  </Box>

                  <Divider sx={{ borderColor: '#000', mb: '2.5mm' }} />

                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '1.35fr 1fr',
                      columnGap: '8mm',
                      rowGap: '2mm',
                      width: '100%',
                      fontSize: cellFontSize,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        සාමාජික අංකය:
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4mm' }} />
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '1.5mm', justifyContent: 'flex-end', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        ප්‍රදේශය:
                      </Box>
                      <Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {selectedArea}
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        මියගිය පුද්ගලයාගේ නම:
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4mm' }} />
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        දිනය:
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4mm' }} />
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '1.5mm', minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        පොල් ගෙඩියක මිල: රු.
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: '1px solid #000', minHeight: '4mm' }} />
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', minWidth: 0 }}>
                      {pages.length > 1 && (
                        <Box component="span" sx={{ fontSize: `${Math.max(2.6, printFontSizeMm - 0.3)}mm` }}>
                          පිටුව {pageIndex + 1} / {pages.length}
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Box>

                {/* Table */}
                <TableContainer
                  sx={{
                    width: '100%',
                    maxHeight: `${safeTableMaxHeight}mm`,
                    overflow: 'hidden',
                    boxSizing: 'border-box',
                    flex: '1 1 auto',
                  }}
                >
                  <Table
                    size="small"
                    sx={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      tableLayout: 'fixed',
                      border: '1px solid #000',
                    }}
                  >
                    <TableHead>
                      <TableRow sx={{ height: `${TABLE_HEAD_MM}mm`, backgroundColor: '#f5f5f5' }}>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '8%', padding: '0.8mm 1mm', fontSize: cellFontSize }}>
                          අංකය
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '14%', padding: '0.8mm 1mm', fontSize: cellFontSize }}>
                          සා. අංකය
                        </TableCell>
                        <TableCell className="name-col" sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '48%', padding: '0.8mm 1.5mm', fontSize: cellFontSize }}>
                          නම
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '15%', padding: '0.8mm 1mm', fontSize: cellFontSize }}>
                          මුදල
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '15%', padding: '0.8mm 1mm', fontSize: cellFontSize }}>
                          පොල්
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {pageMembers.map((m, i) => (
                        <TableRow key={m._id} sx={{ height: `${rowHeightMm}mm` }}>
                          <TableCell sx={{ border: '1px solid #000', textAlign: 'center', padding: '0.35mm 1mm', fontSize: cellFontSize, lineHeight: 1.15 }}>
                            {pageIndex * rowsPerPage + i + 1}
                          </TableCell>
                          <TableCell sx={{ border: '1px solid #000', textAlign: 'center', padding: '0.35mm 1mm', fontSize: memberIdFontSize, fontWeight: 700, lineHeight: 1.1 }}>
                            {m.member_id}
                          </TableCell>
                          <TableCell className="name-cell" sx={{ border: '1px solid #000', textAlign: 'left', padding: '0.35mm 1.5mm', whiteSpace: 'normal', overflowWrap: 'break-word', fontSize: cellFontSize, lineHeight: 1.15 }}>
                            {m.name}
                          </TableCell>
                          <TableCell sx={{ border: '1px solid #000', textAlign: 'center', padding: '0.35mm 1mm', fontSize: cellFontSize, lineHeight: 1.15 }}>
                            {collectionData[m._id]?.money || ''}
                          </TableCell>
                          <TableCell sx={{ border: '1px solid #000', textAlign: 'center', padding: '0.35mm 1mm', fontSize: cellFontSize, lineHeight: 1.15 }}>
                            {collectionData[m._id]?.coconut || ''}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ height: `${TOTAL_ROW_MM}mm`, backgroundColor: '#f5f5f5' }}>
                        <TableCell
                          colSpan={3}
                          sx={{
                            border: '1px solid #000',
                            textAlign: 'right',
                            fontWeight: 'bold',
                            padding: '0.8mm 3mm',
                            fontSize: cellFontSize,
                          }}
                        >
                          {pages.length > 1 && !isLastPage ? 'පිටු එකතුව' : 'මුළු එකතුව'}
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', fontWeight: 'bold', padding: '0.8mm 1mm', fontSize: cellFontSize }} />
                        <TableCell sx={{ border: '1px solid #000', fontWeight: 'bold', padding: '0.8mm 1mm', fontSize: cellFontSize }} />
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>

                {/* Footer */}
                <Box
                  sx={{
                    mt: 'auto',
                    pt: '4mm',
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
            )
          })}
        </Box>

        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 0;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #fff !important;
            }
            body * {
              visibility: hidden;
            }
            header, footer, .no-print {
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
              border: 1px solid #000;
              color: #000;
            }
            .print-page .name-cell {
              white-space: normal;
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
