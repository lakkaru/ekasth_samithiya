import React, { useState, useEffect } from "react"
import { navigate } from "gatsby"
import loadable from "@loadable/component"
import dayjs from "dayjs"
import {
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  FormControl,
  FormControlLabel,
  Grid2,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material"
import {
  ArrowBack as ArrowBackIcon,
  Print as PrintIcon,
  ReceiptLong as ReceiptIcon,
} from "@mui/icons-material"
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers"
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"

import Layout from "../../components/layout"
import api from "../../utils/api"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const A4_WIDTH_MM = 210
const A4_HEIGHT_MM = 297
const ROWS_PER_COL = 25
const ROWS_PER_PAGE = ROWS_PER_COL * 2
const MONO_FONT = "'Roboto Mono', 'Courier New', monospace"

export default function CollectionSheetPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [meetingDate, setMeetingDate] = useState(dayjs())
  const [leaveDateBlank, setLeaveDateBlank] = useState(false)
  const [description, setDescription] = useState("")
  const [pageCount, setPageCount] = useState(1)
  const [startNumber, setStartNumber] = useState(1)
  const [monthlyRate, setMonthlyRate] = useState(0)

  const handleAuthStateChange = ({ isAuthenticated: auth, roles }) => {
    setIsAuthenticated(auth)
    const allowed = [
      "treasurer",
      "chairman",
      "super-admin",
      "secretary",
      "auditor",
      "vice-chairman",
    ]
    if (!auth || !(roles || []).some((r) => allowed.includes(r))) {
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    if (!isAuthenticated) return
    let active = true
    api
      .get(`${baseUrl}/member/getAllMembersDue`)
      .then((res) => {
        if (!active) return
        const rate = Number(res?.data?.meta?.currentMonthlyRate || 0)
        if (rate > 0) setMonthlyRate(rate)
      })
      .catch(() => {
        // Silently ignore — monthly rate is optional reference text
      })
    return () => {
      active = false
    }
  }, [isAuthenticated])

  const safeStart = Math.max(1, Math.floor(Number(startNumber) || 1))
  const safePages = Math.max(1, Math.min(4, Math.floor(Number(pageCount) || 1)))
  const formattedDate =
    !leaveDateBlank && meetingDate && dayjs(meetingDate).isValid()
      ? dayjs(meetingDate).format("YYYY/MM/DD")
      : ""

  const pages = Array.from({ length: safePages }, (_, idx) => {
    const pageStart = safeStart + idx * ROWS_PER_PAGE
    const leftRows = Array.from({ length: ROWS_PER_COL }, (_, r) => pageStart + r)
    const rightRows = Array.from(
      { length: ROWS_PER_COL },
      (_, r) => pageStart + ROWS_PER_COL + r
    )
    return {
      pageNumber: idx + 1,
      leftRows,
      rightRows,
      leftRange: `${leftRows[0]}-${leftRows[leftRows.length - 1]}`,
      rightRange: `${rightRows[0]}-${rightRows[rightRows.length - 1]}`,
    }
  })

  const cornerMarkBase = {
    position: "absolute",
    width: "3mm",
    height: "3mm",
    backgroundColor: "#000",
    pointerEvents: "none",
  }

  const writeBoxSx = {
    flex: 1,
    border: "1px solid #000",
    bgcolor: "#fff",
    minHeight: "5.2mm",
    boxSizing: "border-box",
  }

  const renderHalfTable = (rowNumbers, subTotalLabel) => (
    <Table
      size="small"
      sx={{
        width: "100%",
        borderCollapse: "collapse",
        tableLayout: "fixed",
        border: "2px solid #000",
      }}
    >
      <TableHead>
        <TableRow sx={{ height: "8mm", bgcolor: "#e2e8f0" }}>
          <TableCell
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderLeft: "2px solid #000",
              borderRight: "1px solid #000",
              width: "11%",
              p: "0.6mm 0.4mm",
              textAlign: "center",
              fontWeight: 800,
              fontSize: "2.6mm",
              color: "#000",
            }}
          >
            #
          </TableCell>
          <TableCell
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderRight: "1px solid #000",
              width: "21%",
              p: "0.6mm 0.4mm",
              textAlign: "center",
              fontWeight: 800,
              fontSize: "2.5mm",
              color: "#000",
              lineHeight: 1.1,
            }}
          >
            සා. අංකය
          </TableCell>
          <TableCell
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderRight: "1px solid #000",
              width: "34%",
              p: "0.6mm 0.4mm",
              textAlign: "center",
              fontWeight: 800,
              fontSize: "2.4mm",
              color: "#000",
              lineHeight: 1.1,
            }}
          >
            සාමාජික මුදල
          </TableCell>
          <TableCell
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderRight: "2px solid #000",
              width: "34%",
              p: "0.6mm 0.4mm",
              textAlign: "center",
              fontWeight: 800,
              fontSize: "2.4mm",
              color: "#000",
              lineHeight: 1.1,
            }}
          >
            දඩ / හිඟ මුදල
          </TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rowNumbers.map((num, idx) => {
          const isGroupEnd = (idx + 1) % 5 === 0 && idx < rowNumbers.length - 1
          const bottomBorder = isGroupEnd ? "2px solid #000" : "1px solid #000"
          const serialBg = idx % 2 === 1 ? "#f8fafc" : "#ffffff"
          return (
            <TableRow key={num} sx={{ height: "8.1mm" }}>
              <TableCell
                sx={{
                  borderLeft: "2px solid #000",
                  borderRight: "1px solid #000",
                  borderBottom: bottomBorder,
                  bgcolor: serialBg,
                  p: "0.2mm 0.3mm",
                  textAlign: "center",
                  fontFamily: MONO_FONT,
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 700,
                  fontSize: "2.9mm",
                  lineHeight: 1,
                  color: "#000",
                }}
              >
                {num}
              </TableCell>
              <TableCell
                sx={{
                  borderRight: "1px solid #000",
                  borderBottom: bottomBorder,
                  bgcolor: "#ffffff",
                  p: 0,
                }}
              />
              <TableCell
                sx={{
                  borderRight: "1px solid #000",
                  borderBottom: bottomBorder,
                  bgcolor: "#ffffff",
                  p: 0,
                }}
              />
              <TableCell
                sx={{
                  borderRight: "2px solid #000",
                  borderBottom: bottomBorder,
                  bgcolor: "#ffffff",
                  p: 0,
                }}
              />
            </TableRow>
          )
        })}
        <TableRow sx={{ height: "8.5mm" }}>
          <TableCell
            colSpan={2}
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderLeft: "2px solid #000",
              borderRight: "1px solid #000",
              bgcolor: "#e2e8f0",
              textAlign: "right",
              fontWeight: 800,
              fontSize: "2.5mm",
              px: "1.5mm",
              py: 0,
              color: "#000",
            }}
          >
            {subTotalLabel}
          </TableCell>
          <TableCell
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderRight: "1px solid #000",
              bgcolor: "#ffffff",
              p: 0,
            }}
          />
          <TableCell
            sx={{
              borderTop: "2px solid #000",
              borderBottom: "2px solid #000",
              borderRight: "2px solid #000",
              bgcolor: "#ffffff",
              p: 0,
            }}
          />
        </TableRow>
      </TableBody>
    </Table>
  )

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />

      <Container maxWidth="lg" className="no-print" sx={{ mt: 3, mb: 3 }}>
        {/* Gradient Header */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3 },
            mb: 3,
            borderRadius: 3,
            background: "linear-gradient(135deg, #4338ca 0%, #6d28d9 100%)",
            color: "#fff",
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 2,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Avatar
                sx={{
                  bgcolor: "rgba(255,255,255,0.2)",
                  width: 50,
                  height: 50,
                }}
              >
                <ReceiptIcon sx={{ fontSize: 28, color: "#fff" }} />
              </Avatar>
              <Box>
                <Typography variant="h5" fontWeight={700}>
                  මහා සභා මුදල් එකතු කිරීමේ පත්‍රිකාව
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.9, mt: 0.25 }}>
                  තීරු යුගල 2කින් (පිටුවකට ලදුපත් 50) A4 මුද්‍රණය සහ කැමරා / OCR ස්කෑන් සඳහා
                </Typography>
              </Box>
            </Box>

            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
              <Button
                variant="outlined"
                startIcon={<ArrowBackIcon />}
                onClick={() => navigate("/account/receipts")}
                sx={{
                  color: "#fff",
                  borderColor: "rgba(255,255,255,0.5)",
                  textTransform: "none",
                  fontWeight: 600,
                  "&:hover": {
                    borderColor: "#fff",
                    bgcolor: "rgba(255,255,255,0.12)",
                  },
                }}
              >
                ලැබීම් පිටුවට
              </Button>
              <Button
                variant="contained"
                startIcon={<PrintIcon />}
                onClick={() => window.print()}
                sx={{
                  bgcolor: "#fff",
                  color: "#4338ca",
                  textTransform: "none",
                  fontWeight: 700,
                  "&:hover": { bgcolor: "#eef2ff" },
                }}
              >
                මුද්‍රණය කරන්න (A4)
              </Button>
            </Box>
          </Box>
        </Paper>

        {/* Sheet Options Card */}
        <Card elevation={0} sx={{ borderRadius: 3, border: "1px solid #e2e8f0" }}>
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2, color: "#1e3a8a" }}>
              පත්‍රිකා සැකසුම්
            </Typography>
            <Grid2 container spacing={2} alignItems="center">
              <Grid2 size={{ xs: 12, sm: 4, md: 3 }}>
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <DatePicker
                    label="මහා සභා දිනය"
                    format="YYYY/MM/DD"
                    value={meetingDate}
                    disabled={leaveDateBlank}
                    onChange={(newVal) => setMeetingDate(newVal)}
                    slotProps={{
                      textField: { fullWidth: true, size: "small" },
                    }}
                  />
                </LocalizationProvider>
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 8, md: 3 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={leaveDateBlank}
                      onChange={(e) => setLeaveDateBlank(e.target.checked)}
                    />
                  }
                  label="දිනය හිස්ව තබන්න (නැවත භාවිතයට)"
                />
              </Grid2>
              <Grid2 size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="මහා සභා / මාස විස්තරය"
                  placeholder="උදා: 2027 ජනවාරි මහා සභාව"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 3, md: 1.5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>පිටු ගණන</InputLabel>
                  <Select
                    value={pageCount}
                    label="පිටු ගණන"
                    onChange={(e) => setPageCount(Number(e.target.value))}
                  >
                    <MenuItem value={1}>1 (50)</MenuItem>
                    <MenuItem value={2}>2 (100)</MenuItem>
                    <MenuItem value={3}>3 (150)</MenuItem>
                    <MenuItem value={4}>4 (200)</MenuItem>
                  </Select>
                </FormControl>
              </Grid2>
              <Grid2 size={{ xs: 6, sm: 3, md: 1.5 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="ආරම්භක #"
                  value={startNumber}
                  onChange={(e) => setStartNumber(e.target.value)}
                  inputProps={{ min: 1 }}
                />
              </Grid2>
            </Grid2>
          </CardContent>
        </Card>
      </Container>

      {/* Screen Preview + Exact A4 Print Output */}
      <Box
        className="print-sheets-root"
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 3,
          pb: 5,
          px: 1,
        }}
      >
        {pages.map((page, pageIndex) => {
          const isLastPage = pageIndex === pages.length - 1
          return (
            <Paper
              key={page.pageNumber}
              className="treasurer-print-page"
              elevation={3}
              sx={{
                width: `${A4_WIDTH_MM}mm`,
                height: `${A4_HEIGHT_MM}mm`,
                boxSizing: "border-box",
                padding: "7mm 10mm 8mm 10mm",
                bgcolor: "#fff",
                color: "#000",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                pageBreakAfter: isLastPage ? "auto" : "always",
                breakAfter: isLastPage ? "auto" : "page",
              }}
            >
              {/* Inner OCR Registration Frame */}
              <Box
                sx={{
                  position: "relative",
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  minHeight: 0,
                  px: "3.5mm",
                  py: "3.5mm",
                  boxSizing: "border-box",
                }}
              >
                {/* 4 corner fiducial / registration marks */}
                <Box sx={{ ...cornerMarkBase, top: 0, left: 0 }} />
                <Box sx={{ ...cornerMarkBase, top: 0, right: 0 }} />
                <Box sx={{ ...cornerMarkBase, bottom: 0, left: 0 }} />
                <Box sx={{ ...cornerMarkBase, bottom: 0, right: 0 }} />

                {/* Header */}
                <Box sx={{ flex: "0 0 auto", mb: "2mm" }}>
                  <Typography
                    sx={{
                      textAlign: "center",
                      fontWeight: 800,
                      fontSize: "4.2mm",
                      lineHeight: 1.2,
                      whiteSpace: "nowrap",
                      mb: "1mm",
                    }}
                  >
                    විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය{" "}
                    <Box component="span" sx={{ fontWeight: 600, fontSize: "3.5mm" }}>
                      - මහා සභා මුදල් එකතු කිරීමේ පත්‍රිකාව
                    </Box>
                  </Typography>

                  <Divider sx={{ borderColor: "#000", mb: "1.8mm" }} />

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1.35fr 0.8fr 0.45fr",
                      columnGap: "3.5mm",
                      alignItems: "center",
                      fontSize: "2.8mm",
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: "1.2mm", minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        දිනය:
                      </Box>
                      {formattedDate ? (
                        <Box
                          sx={{
                            flex: 1,
                            border: "1px solid #000",
                            px: "1.5mm",
                            py: "0.4mm",
                            fontFamily: MONO_FONT,
                            fontWeight: 700,
                            fontSize: "2.8mm",
                            textAlign: "center",
                            bgcolor: "#fff",
                          }}
                        >
                          {formattedDate}
                        </Box>
                      ) : (
                        <Box sx={writeBoxSx} />
                      )}
                    </Box>

                    <Box sx={{ display: "flex", alignItems: "baseline", gap: "1.2mm", minWidth: 0 }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        විස්තරය:
                      </Box>
                      {description.trim() ? (
                        <Box
                          component="span"
                          sx={{
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {description.trim()}
                        </Box>
                      ) : (
                        <Box sx={{ flex: 1, borderBottom: "1px solid #000", minHeight: "4mm" }} />
                      )}
                    </Box>

                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "1mm" }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        මාසික ගාස්තුව:
                      </Box>
                      <Box component="span" sx={{ fontFamily: MONO_FONT, fontWeight: 700, whiteSpace: "nowrap" }}>
                        {monthlyRate > 0 ? `රු. ${monthlyRate}` : "______"}
                      </Box>
                    </Box>

                    <Box sx={{ textAlign: "right", fontWeight: 700, fontSize: "2.6mm", whiteSpace: "nowrap" }}>
                      පිටුව {page.pageNumber}/{safePages}
                    </Box>
                  </Box>

                  {/* Machine-readable metadata banner for OCR / Vision-AI */}
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "center",
                      alignItems: "center",
                      border: "1px solid #000",
                      bgcolor: "#f1f5f9",
                      py: "0.7mm",
                      px: "2mm",
                      mt: "1.5mm",
                    }}
                  >
                    <Typography
                      sx={{
                        fontFamily: MONO_FONT,
                        fontWeight: 700,
                        fontSize: "2.35mm",
                        letterSpacing: "0.12mm",
                        color: "#000",
                        lineHeight: 1.2,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {`SHEET: TREASURER-COLLECTION | PAGE ${page.pageNumber}/${safePages} | ROWS: 25x2 (50) | LEFT: ${page.leftRange} | RIGHT: ${page.rightRange}`}
                    </Typography>
                  </Box>
                </Box>

                {/* Two Side-by-Side Tables */}
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    columnGap: "4mm",
                    flex: "0 0 auto",
                    width: "100%",
                  }}
                >
                  {renderHalfTable(page.leftRows, "වම් එකතුව")}
                  {renderHalfTable(page.rightRows, "දකුණු එකතුව")}
                </Box>

                {/* Page Cash Reconciliation & Audit Footer */}
                <Box sx={{ mt: "auto", pt: "2.5mm", flex: "0 0 auto" }}>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      columnGap: "3.5mm",
                      mb: "2.5mm",
                      fontSize: "2.65mm",
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: "1.2mm" }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        මුළු සාමාජික මුදල්: රු.
                      </Box>
                      <Box sx={writeBoxSx} />
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: "1.2mm" }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        මුළු දඩ / හිඟ මුදල්: රු.
                      </Box>
                      <Box sx={writeBoxSx} />
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: "1.2mm" }}>
                      <Box component="span" sx={{ fontWeight: 800, whiteSpace: "nowrap" }}>
                        මුළු එකතුව: රු.
                      </Box>
                      <Box sx={{ ...writeBoxSx, borderWidth: "1.5px" }} />
                    </Box>
                  </Box>

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "0.75fr 1fr 1.15fr",
                      columnGap: "5mm",
                      alignItems: "center",
                      fontSize: "2.55mm",
                      mb: "1.2mm",
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: "1.2mm" }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        ලදුපත් ගණන:
                      </Box>
                      <Box sx={{ ...writeBoxSx, minHeight: "4.6mm" }} />
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: "1.2mm" }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        භාණ්ඩාගාරික අත්සන:
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: "1px solid #000", minHeight: "3.5mm" }} />
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: "1.2mm" }}>
                      <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                        සත්‍යාපනය (සභාපති/විගණක):
                      </Box>
                      <Box sx={{ flex: 1, borderBottom: "1px solid #000", minHeight: "3.5mm" }} />
                    </Box>
                  </Box>

                  <Typography
                    sx={{
                      fontSize: "2.2mm",
                      color: "#333",
                      lineHeight: 1.2,
                      textAlign: "center",
                    }}
                  >
                    * ඉලක්කම් පැහැදිලිව කොටු තුළ පමණක් ලියන්න | අවසන් වූ පසු හිස් පේළි ඉරකින් කපා හරින්න.
                  </Typography>
                </Box>
              </Box>
            </Paper>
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
          .print-sheets-root, .print-sheets-root * {
            visibility: visible;
          }
          .print-sheets-root {
            position: absolute;
            left: 0;
            top: 0;
            width: ${A4_WIDTH_MM}mm;
            margin: 0 !important;
            padding: 0 !important;
            gap: 0 !important;
            display: block !important;
          }
          .treasurer-print-page {
            box-shadow: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
          }
          .treasurer-print-page table {
            width: 100%;
            border-collapse: collapse;
          }
          .treasurer-print-page th, .treasurer-print-page td {
            color: #000;
          }
          .treasurer-print-page tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
        }
      `}</style>
    </Layout>
  )
}
