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
  ListAlt as ListAltIcon,
  LocationOn as LocationOnIcon,
} from "@mui/icons-material"
import Layout from "../../components/layout"
import AuthComponent from "../../components/common/AuthComponent"
import api from "../../utils/api"
import { DEFAULT_EXEMPTION_SETTINGS, fetchExemptionSettings } from "../../utils/exemptionSettings"

const baseUrl = process.env.GATSBY_API_BASE_URL
// True A4 portrait sizing constants (mm)
const A4_WIDTH_MM = 210
const A4_HEIGHT_MM = 297
const TOP_MARGIN_MM = 8
const RIGHT_MARGIN_MM = 14
const BOTTOM_MARGIN_MM = 10
const LEFT_MARGIN_MM = 18
const HEADER_RESERVE_MM = 20
const FOOTER_BUFFER_MM = 4
const TABLE_HEAD_MM = 7.5

export default function CollectionList() {
  const [members, setMembers] = useState([])
  const [selectedArea, setSelectedArea] = useState("")
  const [areas, setAreas] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const fetchReqIdRef = useRef(0)

  useEffect(() => {
    fetchAreas()
  }, [])

  const handleAuthStateChange = (authData) => {
    if (authData && authData.isAuthenticated) {
      setIsAuthenticated(true)
    } else {
      setIsAuthenticated(false)
    }
  }

  const fetchAreas = async () => {
    try {
      const response = await api.get(`${baseUrl}/member/areas`)
      if (response.data.success) {
        setAreas(response.data.areas)
      }
    } catch (error) {
      console.error("Error fetching areas:", error)
      setError("ප්‍රදේශ තොරතුරු ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
    }
  }

  const fetchMembersForCollection = async (areaOverride) => {
    const areaToFetch = typeof areaOverride === "string" ? areaOverride : selectedArea
    if (!areaToFetch) {
      setMembers([])
      setError("කරුණාකර ප්‍රදේශය තෝරන්න")
      return
    }

    const reqId = ++fetchReqIdRef.current
    setMembers([])
    setError("")
    setLoading(true)

    try {
      // Get members for collection using the specialized endpoint (include admins/area officers)
      const response = await api.get(
        `${baseUrl}/member/forCollection?area=${encodeURIComponent(areaToFetch)}&includeAdmins=true&includeFree=true`
      )
      if (reqId !== fetchReqIdRef.current) return

      if (response.data.success) {
        if (response.data.exemptions?.collectionExemptStatuses) {
          setCollectionExemptStatuses(response.data.exemptions.collectionExemptStatuses)
        }
        setMembers(response.data.members)
      } else {
        setError("සාමාජිකයින් ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
      }
    } catch (error) {
      if (reqId !== fetchReqIdRef.current) return
      console.error("Error fetching members:", error)
      setError("සාමාජිකයින් ලබා ගැනීමේදී දෝෂයක් සිදුවිය")
    } finally {
      if (reqId === fetchReqIdRef.current) setLoading(false)
    }
  }

  const [collectionExemptStatuses, setCollectionExemptStatuses] = useState(
    DEFAULT_EXEMPTION_SETTINGS.collectionExemptStatuses
  )

  useEffect(() => {
    fetchExemptionSettings().then((settings) => {
      if (settings?.collectionExemptStatuses) {
        setCollectionExemptStatuses(settings.collectionExemptStatuses)
      }
    })
  }, [])

  // auto-fetch members when an area is selected
  useEffect(() => {
    if (!selectedArea) {
      setMembers([])
      return
    }

    // fetch members for the newly selected area
    fetchMembersForCollection()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedArea])

  const handlePrint = () => {
    window.print()
  }

  const STATUS_LABELS = {
    free: "නිදහස්",
    "paid-free": "මුදල් ගෙවීම මගින් නිදහස් වූ",
    "attendance-free": "පැමිණීමෙන් නිදහස්",
    "funeral-free": "අවමංගල්‍ය වැඩවලින් නිදහස්",
  }

  const getMemberStatusInfo = (member) => {
    const isFreeStatus = collectionExemptStatuses.includes(member.status)
    const exemptAreaAdmin =
      collectionExemptStatuses.includes('area-admin') ||
      collectionExemptStatuses.includes('area-admin-helpers')
    const exemptAreaHelper =
      collectionExemptStatuses.includes('area-helper') ||
      collectionExemptStatuses.includes('area-admin-helpers')
    const isMuted = member.isPrivileged !== undefined
      ? Boolean(member.isPrivileged)
      : Boolean(
          (member.isAreaAdmin && exemptAreaAdmin) ||
          (member.isAreaHelper && exemptAreaHelper) ||
          member.isOfficer ||
          isFreeStatus
        )

    const labels = []
    if (member.isAreaAdmin && exemptAreaAdmin) {
      labels.push('කාරක සභික')
    } else if (member.isAreaHelper && exemptAreaHelper) {
      labels.push('සහායක')
    } else if (member.isOfficer) {
      labels.push('නිලධාරී')
    }

    if (isFreeStatus && STATUS_LABELS[member.status]) {
      labels.push(STATUS_LABELS[member.status])
    }

    return { isMuted, labels }
  }

  const generatePrintContent = () => {
    // Exclude officers, area admins, and released members from the print view
    const printMembers = members.filter(
      member => !getMemberStatusInfo(member).isMuted
    )

    const safeTableMaxHeight = Math.max(
      0,
      A4_HEIGHT_MM - TOP_MARGIN_MM - BOTTOM_MARGIN_MM - HEADER_RESERVE_MM - FOOTER_BUFFER_MM
    )
    const usableForRows = Math.max(0, safeTableMaxHeight - TABLE_HEAD_MM)
    const minRowMm = 4.6
    const maxRowMm = 9.0
    const maxRowsPerPage = Math.max(1, Math.floor(usableForRows / minRowMm))
    const count = Math.max(1, printMembers.length)
    const targetRows = Math.min(count, maxRowsPerPage)
    const finalRowHeight = Math.max(minRowMm, Math.min(maxRowMm, usableForRows / targetRows))
    const fontMm = Math.max(2.5, Math.min(3.1, finalRowHeight * 0.42))
    const cellFontSize = `${fontMm}mm`
    const memberIdFontSize = `${Math.min(4.6, fontMm + 1.0)}mm`

    const pages = []
    for (let i = 0; i < printMembers.length; i += maxRowsPerPage) {
      pages.push(printMembers.slice(i, i + maxRowsPerPage))
    }
    if (pages.length === 0) pages.push([])

    return (
      <Box className="print-root" sx={{ display: 'none', '@media print': { display: 'block' } }}>
        {pages.map((pageMembers, pageIndex) => {
          const isLastPage = pageIndex === pages.length - 1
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
              {/* Compact single-line header */}
              <Box sx={{ width: '100%', mb: '2.5mm', flex: '0 0 auto' }}>
                <Box sx={{ textAlign: 'center', mb: '1mm' }}>
                  <Typography
                    sx={{
                      fontWeight: 'bold',
                      fontSize: `${Math.min(4.4, fontMm + 1.0)}mm`,
                      lineHeight: 1.2,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය{' '}
                    <Box component="span" sx={{ fontWeight: 500, fontSize: `${fontMm + 0.35}mm` }}>
                      - අතිරේක ද්‍රව්‍ය එකතු කරන්නන් ගේ ලැයිස්තුව ({new Date().getFullYear()})
                    </Box>
                  </Typography>
                </Box>

                <Divider sx={{ borderColor: '#000', mb: '2mm' }} />

                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    fontSize: `${Math.max(3.0, fontMm + 0.2)}mm`,
                  }}
                >
                  <Box component="span">
                    <strong>ප්‍රදේශය:</strong> {selectedArea}
                  </Box>
                  {pages.length > 1 && (
                    <Box component="span" sx={{ fontSize: `${Math.max(2.6, fontMm - 0.1)}mm` }}>
                      පිටුව {pageIndex + 1} / {pages.length}
                    </Box>
                  )}
                </Box>
              </Box>

              {/* Table */}
              <TableContainer
                sx={{
                  width: '100%',
                  maxHeight: `${safeTableMaxHeight}mm`,
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                  flex: '1 1 auto',
                }}
              >
                <Table
                  size="small"
                  sx={{
                    width: '100%',
                    border: '1px solid #000',
                    tableLayout: 'fixed',
                    borderCollapse: 'collapse',
                  }}
                >
                  <TableHead>
                    <TableRow sx={{ height: `${TABLE_HEAD_MM}mm`, backgroundColor: '#f5f5f5' }}>
                      <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '7%', padding: '0.6mm 1mm', fontSize: cellFontSize }}>
                        අංකය
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '14%', padding: '0.6mm 1mm', fontSize: cellFontSize }}>
                        සා. අංකය
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '49%', padding: '0.6mm 1.5mm', fontSize: cellFontSize }}>
                        නම
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '18%', padding: '0.6mm 1mm', fontSize: cellFontSize }}>
                        දිනය
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', width: '12%', padding: '0.6mm 1mm', fontSize: cellFontSize }}>
                        සා. අංකය
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pageMembers.map((member, index) => (
                      <TableRow key={member._id} sx={{ height: `${finalRowHeight}mm` }}>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'center', padding: '0.35mm 1mm', fontSize: cellFontSize, lineHeight: 1.15 }}>
                          {pageIndex * maxRowsPerPage + index + 1}
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'center', padding: '0.35mm 1mm', fontSize: memberIdFontSize, fontWeight: 700, lineHeight: 1.1 }}>
                          {member.member_id}
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', textAlign: 'left', padding: '0.35mm 1.5mm', whiteSpace: 'normal', overflowWrap: 'break-word', fontSize: cellFontSize, lineHeight: 1.15 }}>
                          {member.name || ''}
                        </TableCell>
                        <TableCell sx={{ border: '1px solid #000', padding: '0.35mm 1mm' }} />
                        <TableCell sx={{ border: '1px solid #000', padding: '0.35mm 1mm' }} />
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )
        })}
      </Box>
    )
  }

  if (!isAuthenticated) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Container maxWidth="md" sx={{ mt: 4 }}>
          <Alert severity="info">
            මෙම පිටුවට ප්‍රවේශ වීමට කරුණාකර ලොගින් වන්න
          </Alert>
        </Container>
      </Layout>
    )
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Container maxWidth="lg" sx={{ mt: 3, mb: 4 }}>
        {/* Screen Content */}
        <Box className="screen-content" sx={{ '@media print': { display: 'none' } }}>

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
                <ListAltIcon sx={{ fontSize: 30 }} />
              </Avatar>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h5" fontWeight="bold" sx={{ lineHeight: 1.2 }}>
                  අතිරේක ආධාර එකතු කල යුතු සාමාජිකයන්
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.85, mt: 0.5 }}>
                  ප්‍රදේශය අනුව සාමාජිකයන් ලැයිස්තුව
                </Typography>
              </Box>
            </Box>
            {!loading && members.length > 0 && (() => {
              const eligibleCount = members.filter(m => !getMemberStatusInfo(m).isMuted).length
              return (
                <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Chip
                    icon={<PeopleAltIcon />}
                    label={
                      eligibleCount === members.length
                        ? `සාමාජිකයින් ${eligibleCount} දෙනෙක්`
                        : `සාමාජිකයින් ${eligibleCount} / ${members.length} දෙනෙක්`
                    }
                    sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 'bold', '& .MuiChip-icon': { color: 'white' } }}
                  />
                  <Chip
                    icon={<LocationOnIcon />}
                    label={selectedArea}
                    sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', '& .MuiChip-icon': { color: 'white' } }}
                  />
                </Box>
              )
            })()}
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
                onChange={(e) => {
                  const nextArea = e.target.value
                  setMembers([])
                  setError("")
                  setSelectedArea(nextArea)
                }}
                sx={{
                  borderRadius: 2,
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#667eea' },
                }}
              >
                {areas.map((area) => (
                  <MenuItem key={area} value={area}>{area}</MenuItem>
                ))}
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
            <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
              <Box sx={{
                px: 3, py: 2,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2,
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              }}>
                <Typography variant="h6" fontWeight="bold" sx={{ color: 'white' }}>
                  සාමාජිකයන් ලැයිස්තුව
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
                      <TableCell sx={{ fontWeight: 'bold', color: '#667eea' }}>තත්ත්වය</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {members.map((member, index) => {
                      const { isMuted, labels } = getMemberStatusInfo(member)

                      return (
                        <TableRow
                          key={member._id}
                          sx={{
                            opacity: isMuted ? 0.6 : 1,
                            backgroundColor: index % 2 === 0 ? 'rgba(102,126,234,0.03)' : 'white',
                            '&:hover': { backgroundColor: 'rgba(102,126,234,0.08)' },
                          }}
                        >
                          <TableCell>
                            <Typography variant="body2" color="text.secondary">{index + 1}</Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={`#${member.member_id}`}
                              size="small"
                              sx={{ bgcolor: 'rgba(102,126,234,0.12)', color: '#667eea', fontWeight: 'bold', fontSize: '0.75rem' }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={isMuted ? 'normal' : 'medium'}>
                              {member.name || ''}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                              {labels.map((lbl, idx) => (
                                <Chip
                                  key={idx}
                                  label={lbl}
                                  size="small"
                                  variant="outlined"
                                  sx={{ fontSize: '0.7rem', height: 20, borderColor: '#764ba2', color: '#764ba2' }}
                                />
                              ))}
                            </Box>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          )}
        </Box>

        {/* Print Content */}
        {generatePrintContent()}

        {/* Print Styles */}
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
            header, footer, .screen-content {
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
