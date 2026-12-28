import React, { useEffect, useState } from "react"
import Layout from "../../components/layout"
import { Box, Paper, Typography, Button, GlobalStyles, TextField } from "@mui/material"
import api from "../../utils/api"
import { DEFAULT_EXEMPTION_SETTINGS, fetchExemptionSettings } from "../../utils/exemptionSettings"

const baseUrl = process.env.GATSBY_API_BASE_URL

// A simple A4-ready attendance sheet for vice-secretary
export default function AttendanceViceSecretary() {
  const [members, setMembers] = useState([])
  const [meetingExemptStatuses, setMeetingExemptStatuses] = useState(
    DEFAULT_EXEMPTION_SETTINGS.meetingExemptStatuses
  )
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })

  useEffect(() => {
    fetchActiveMembers()
    fetchExemptionSettings().then((settings) => {
      if (settings?.meetingExemptStatuses) {
        setMeetingExemptStatuses(settings.meetingExemptStatuses)
      }
    })
  }, [])

  async function fetchActiveMembers() {
    setLoading(true)
    try {
      const res = await api.get(`${baseUrl}/member/getActiveMembers`)
      // The endpoint returns { success: true, data: members }
      const data = res?.data?.data || res?.data?.members || []
      // Normalize to an array of objects with member_id and status
      const normalized = data.map(m => ({
        member_id: m.member_id || m.memberId || m.member_id,
        name: m.name || "",
        status: m.status || "regular"
      }))
      setMembers(normalized)
    } catch (err) {
      console.error("Error fetching active members", err)
      setMembers([])
    } finally {
      setLoading(false)
    }
  }

  const ROWS_PER_PAGE = 28

  // Precompute grid dimensions & ID lookup once so header metadata and table match exactly
  const numericIds = members
    .map(m => {
      const v = String(m.member_id || "").trim()
      const parsed = parseInt(v.replace(/[^0-9]/g, ''), 10)
      return isNaN(parsed) ? null : parsed
    })
    .filter(Boolean)
  const maxId = numericIds.length ? Math.max(...numericIds) : members.length
  const cols = Math.max(1, Math.ceil(Math.max(maxId, members.length) / ROWS_PER_PAGE))

  const byNumber = {}
  members.forEach(m => {
    const v = String(m.member_id || "").trim()
    const parsed = parseInt(v.replace(/[^0-9]/g, ''), 10)
    if (!isNaN(parsed)) byNumber[parsed] = m
  })

  const cornerMarkBase = {
    position: 'absolute',
    width: '8px',
    height: '8px',
    backgroundColor: '#000',
    pointerEvents: 'none',
  }

  // Print styles: A4 portrait with minimum 25mm left filing margin
  return (
    <Layout>
      <GlobalStyles
        styles={{
          '@page': { size: 'A4 portrait', margin: '3mm 4mm 4mm 25mm' },
          '@media print': {
            'header, nav, footer, .site-header, .site-nav, .MuiAppBar-root, .no-print': { display: 'none !important' },
            'html, body': { margin: 0, padding: 0, height: 'auto !important' },
            'body': { margin: 0 },
            '#___gatsby, #gatsby-focus-wrapper, #gatsby-focus-wrapper > div, main': {
              margin: '0 !important',
              padding: '0 !important',
              maxWidth: 'none !important',
              width: '100% !important',
            },
            '.attendance-container': { maxWidth: '100%', width: '100%', margin: 0, padding: 0 },
            '.sheet-paper': { boxShadow: 'none !important', padding: '0 !important', border: 'none !important' },
            '.sheet-frame': { padding: '6px 8px !important' },
            '#attendance-grid-table': { fontSize: '0.85rem', tableLayout: 'fixed', width: '100%', border: '2px solid #000' },
            '#attendance-grid-table td, #attendance-grid-table th': { padding: '2px 3px !important' },
            '#attendance-grid-table tbody tr': { height: '29px' },
            '#attendance-grid-table tbody td': { minHeight: '26px !important' },
            '#attendance-grid-table tbody tr:last-child': { height: 'auto' },
            '*': { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }
          }
        }}
      />
      <Box className="attendance-container" sx={{ maxWidth: 960, margin: "20px auto", padding: 2 }}>
        {/* On-screen heading (hidden when printing) */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, '@media print': { display: 'none' } }}>
          <Typography variant="h6">මහා සභා පැමිණීම - (තහවුරු කිරීම)</Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <TextField
              label="Choose month"
              type="month"
              size="small"
              value={month}
              onChange={e => setMonth(e.target.value)}
              sx={{ input: { textAlign: 'left' }, mr: 1 }}
            />
            <Button variant="outlined" onClick={() => window.print()} sx={{ mr: 1 }}>Print</Button>
            <Button variant="contained" onClick={fetchActiveMembers}>Refresh</Button>
          </Box>
        </Box>

        <Paper className="sheet-paper" elevation={1} sx={{ padding: 1.5 }}>
          <Box className="sheet-frame" sx={{ position: 'relative', px: '10px', py: '10px' }}>
            {/* 4 corner fiducial / registration marks */}
            <Box sx={{ ...cornerMarkBase, top: 0, left: 0 }} />
            <Box sx={{ ...cornerMarkBase, top: 0, right: 0 }} />
            <Box sx={{ ...cornerMarkBase, bottom: 0, left: 0 }} />
            <Box sx={{ ...cornerMarkBase, bottom: 0, right: 0 }} />

            {/* Sheet title (print-only) + compact metadata badge */}
            <Box sx={{ mb: 1 }}>
              <Box sx={{ display: 'none', '@media print': { display: 'block' }, mb: 0.5 }}>
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 'bold',
                    textAlign: 'center',
                    textDecoration: 'underline',
                    fontSize: '1rem',
                    lineHeight: 1.25,
                  }}
                >
                  විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය
                </Typography>

                <Box sx={{ display: 'flex', gap: 4, mt: 0.5, justifyContent: 'center' }}>
                  <Typography sx={{ fontWeight: 'bold', fontSize: '0.82rem' }}>මහා සභාවට සහභාගිත්වය</Typography>
                  <Typography sx={{ fontSize: '0.82rem' }}>
                    දිනය:- {(() => {
                      if (!month) return " / /.........."
                      const [y, m] = month.split('-')
                      const mon = (m || '').padStart(2, '0')
                      return `${y}/${mon}/..........`
                    })()}
                  </Typography>
                  <Typography sx={{ fontSize: '0.82rem' }}>සාමාජික සංඛ්‍යාව:- ..........</Typography>
                </Box>
              </Box>

              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  border: '1px solid #000',
                  bgcolor: '#f1f5f9',
                  py: '2px',
                  px: 1,
                }}
              >
                <Typography
                  sx={{
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    fontSize: '0.7rem',
                    letterSpacing: '0.4px',
                    color: '#000',
                  }}
                >
                  {`SHEET: VS-CONFIRM | COLS: ${cols} | ROWS: ${ROWS_PER_PAGE} | IDs: 1–${maxId}`}
                </Typography>
              </Box>
            </Box>

            {/* Grid: 28 rows per column with column headers, 5-row dividers, zebra striping, and mark boxes */}
            <Box
              id="attendance-grid-table"
              component="table"
              sx={{
                width: '100%',
                borderCollapse: 'collapse',
                border: '2px solid #000',
                fontSize: '0.82rem',
                tableLayout: 'fixed',
              }}
            >
              <Box component="thead">
                <Box component="tr" sx={{ bgcolor: '#e2e8f0' }}>
                  {Array.from({ length: cols }, (_, c) => {
                    const colStart = c * ROWS_PER_PAGE + 1
                    const colEnd = (c + 1) * ROWS_PER_PAGE
                    return (
                      <Box
                        component="th"
                        key={`th-${c}`}
                        sx={{
                          borderRight: c < cols - 1 ? '1.5px solid #000' : 'none',
                          borderBottom: '2px solid #000',
                          padding: '3px 2px',
                          textAlign: 'center',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          lineHeight: 1.15,
                          color: '#000',
                          width: `${100 / Math.max(1, cols)}%`,
                        }}
                      >
                        <div>{`C${c + 1}`}</div>
                        <div style={{ fontSize: '0.62rem', fontWeight: 600 }}>{`${colStart}–${colEnd}`}</div>
                      </Box>
                    )
                  })}
                </Box>
              </Box>
              <Box component="tbody">
                {(() => {
                  const rowsCount = ROWS_PER_PAGE
                  const tableRows = []
                  for (let r = 0; r < rowsCount; r++) {
                    const isGroupEnd = (r + 1) % 5 === 0 && r !== rowsCount - 1
                    const cells = []
                    for (let c = 0; c < cols; c++) {
                      const slotNumber = c * rowsCount + r + 1
                      const m = byNumber[slotNumber] || null
                      const isFree = m && meetingExemptStatuses.includes(m.status)
                      cells.push(
                        <Box
                          component="td"
                          key={`c-${c}`}
                          sx={{
                            borderLeft: '1px solid #555',
                            borderRight: c < cols - 1 ? '1.5px solid #000' : '1px solid #555',
                            borderBottom: isGroupEnd ? '2px solid #111' : '1px solid #555',
                            padding: '3px 3px',
                            minHeight: 28,
                            textAlign: 'center',
                            width: `${100 / Math.max(1, cols)}%`,
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                            backgroundColor: !m
                              ? '#fafafa'
                              : isFree
                              ? '#e5e7eb'
                              : r % 2 === 1
                              ? '#f8fafc'
                              : '#ffffff',
                            fontWeight: isFree ? 500 : m ? 700 : 400,
                            color: m ? (isFree ? '#555' : '#000') : 'rgba(0,0,0,0.35)',
                            fontSize: m ? '0.85rem' : '0.78rem',
                          }}
                        >
                          {m ? (
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '2px',
                                width: '100%',
                              }}
                            >
                              <span style={{ lineHeight: 1, letterSpacing: '-0.3px' }}>{m.member_id}</span>
                              <Box
                                sx={{
                                  width: '19px',
                                  height: '19px',
                                  border: '1.5px solid #000',
                                  bgcolor: '#fff',
                                  flexShrink: 0,
                                }}
                              />
                            </Box>
                          ) : (
                            <Box component="span" sx={{ color: 'rgba(0,0,0,0.35)' }}>—</Box>
                          )}
                        </Box>
                      )
                    }
                    tableRows.push(
                      <Box component="tr" key={`r-${r}`} sx={{ pageBreakInside: 'avoid' }}>
                        {cells}
                      </Box>
                    )
                  }

                  // Total count row at the bottom of each 28-member column
                  const countCells = []
                  for (let c = 0; c < cols; c++) {
                    countCells.push(
                      <Box
                        component="td"
                        key={`count-c-${c}`}
                        sx={{
                          borderTop: '2px solid #000',
                          borderRight: c < cols - 1 ? '1.5px solid #000' : '1px solid #000',
                          borderLeft: '1px solid #000',
                          borderBottom: '2px solid #000',
                          padding: '5px 2px',
                          textAlign: 'center',
                          backgroundColor: '#e2e8f0',
                          fontWeight: 700,
                          fontSize: '0.68rem',
                          color: '#000',
                        }}
                      >
                        එකතුව: .....
                      </Box>
                    )
                  }
                  tableRows.push(
                    <Box component="tr" key="r-count-summary" sx={{ pageBreakInside: 'avoid' }}>
                      {countCells}
                    </Box>
                  )

                  return tableRows
                })()}
              </Box>
            </Box>

            {/* Footer legend & signature line inside sheet frame */}
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 0.75,
                mt: 0.75,
              }}
            >
              <Typography sx={{ fontSize: '0.68rem', color: '#333' }}>
                * අළු පැහැති අංක: පැමිණීමෙන් නිදහස් සාමාජිකයන් | කොටුව (☐) තුළ පමණක් ✓ සලකුණු කරන්න.
              </Typography>
              <Typography sx={{ display: 'none', '@media print': { display: 'block' }, fontSize: '0.8rem', fontWeight: 'bold' }}>
                සලකුණු කරන ලද්දේ .............................
              </Typography>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Layout>
  )
}
