import { Box, Typography, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper } from "@mui/material"
import React, { useState, useEffect } from "react"

import Layout from "../../components/layout"

import PrintIcon from "@mui/icons-material/Print"

import api from "../../utils/api"
import { DEFAULT_EXEMPTION_SETTINGS, fetchExemptionSettings } from "../../utils/exemptionSettings"
const baseUrl = process.env.GATSBY_API_BASE_URL

// Custom table component for meeting sign sheet
const MeetingSignTable = ({ columnsArray, dataArray }) => {
  // Debug: Check if any rows have hasAbsent flags
  React.useEffect(() => {
    const rowsWithAbsents = dataArray.filter(row => 
      row.hasAbsent1 || row.hasAbsent2 || row.hasAbsent3
    )
    if (rowsWithAbsents.length > 0) {
      console.log("Table rendering with absents:", rowsWithAbsents.map((row, idx) => ({
        rowIndex: idx,
        id1: row.id1, hasAbsent1: row.hasAbsent1,
        id2: row.id2, hasAbsent2: row.hasAbsent2,
        id3: row.id3, hasAbsent3: row.hasAbsent3,
      })))
    }
  }, [dataArray])

  return (
    <Paper sx={{ width: "100%", overflow: "hidden", boxShadow: "none" }}>
      <TableContainer>
        <Table size="small" sx={{ borderCollapse: "collapse", border: "2px solid #000" }}>
          <TableHead>
            <TableRow sx={{ bgcolor: "#e2e8f0" }}>
              {columnsArray.map((column, colIndex) => (
                <TableCell
                  key={column.id}
                  align="center"
                  sx={{
                    padding: "2px 4px",
                    border: "1px solid #444",
                    borderBottom: "2px solid #000",
                    borderRight: colIndex === 1 || colIndex === 3 ? "2px solid #000" : "1px solid #444",
                    fontWeight: "bold",
                    minWidth: column.minWidth,
                    textAlign: "center",
                    fontSize: "0.75rem",
                    lineHeight: 1.2,
                  }}
                >
                  {column.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {dataArray.map((row, index) => {
              const isGroupEnd = (index + 1) % 5 === 0 && index !== dataArray.length - 1
              return (
              <TableRow
                key={index}
                sx={{
                  bgcolor: index % 2 === 1 ? "#f8fafc" : "#ffffff",
                }}
              >
                {columnsArray.map((column, colIndex) => {
                  const value = row[column.id]
                  const isIdColumn = [0, 2, 4].includes(colIndex)
                  const colNum = Math.floor(colIndex / 2) + 1
                  const hasAbsentFlag = row[`hasAbsent${colNum}`]
                  const isNoMember = row[`noMember${colNum}`]
                  const isAttendanceFree = row[`attendanceFree${colNum}`]
                  const isSignColumn = [1, 3, 5].includes(colIndex)

                  return (
                    <TableCell
                      key={column.id}
                      align={column.align || "center"}
                      sx={{
                        padding: "0px",
                        borderLeft: "0.5px solid #666",
                        borderTop: "0.5px solid #666",
                        borderRight: colIndex === 1 || colIndex === 3 ? "2px solid #000" : "0.5px solid #666",
                        borderBottom: isGroupEnd ? "1.8px solid #000" : "0.5px solid #666",
                        color: column.color || "inherit",
                        height: "25px",
                      }}
                    >
                      {isIdColumn ? (
                        value ? (
                          <Box
                            sx={{
                              width: 24,
                              height: 24,
                              borderRadius: "50%",
                              border: hasAbsentFlag ? "1px solid black" : "none",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              margin: "0 auto",
                              fontSize: "1.05rem",
                              fontWeight: "bold",
                              lineHeight: 1,
                            }}
                          >
                            {value}
                          </Box>
                        ) : null
                      ) : isSignColumn && isNoMember ? (
                        <Box sx={{ pl: "4px", color: "#999", fontStyle: "italic", fontSize: "0.68rem", lineHeight: "25px" }}>
                          No member
                        </Box>
                      ) : isSignColumn && isAttendanceFree ? (
                        <Box sx={{ pl: "4px", color: "#e65100", fontStyle: "italic", fontSize: "0.68rem", lineHeight: "25px" }}>
                          Attendance free
                        </Box>
                      ) : (
                        value
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  )
}

export default function MeetingSheet() {
  const [members, setMembers] = useState([])
  const [meetingExemptStatuses, setMeetingExemptStatuses] = useState(
    DEFAULT_EXEMPTION_SETTINGS.meetingExemptStatuses
  )
  
  useEffect(() => {
    Promise.all([
      api.get(`${baseUrl}/forms/meeting-sign-due`),
      fetchExemptionSettings(),
    ]).then(([res, exemptions]) => {
      setMembers(res.data)
      if (exemptions?.meetingExemptStatuses) {
        setMeetingExemptStatuses(exemptions.meetingExemptStatuses)
      }
    })
  }, [])

  const ROWS_PER_PAGE = 34
  const COLS = 3
  const MEMBERS_PER_PAGE = 100 // 34+34+32 = 100 per page; last 2 rows of col3 stay blank

  // Build a full sequential list from ID 1 to max member_id.
  // Gaps (IDs with no member) are marked noMember: true.
  const memberMap = new Map(members.map(m => [m.member_id, m]))
  const maxId = members.length > 0 ? Math.max(...members.map(m => m.member_id)) : 0
  const fullList = Array.from({ length: maxId }, (_, i) => {
    const id = i + 1
    const m = memberMap.get(id)
    return m
      ? { member_id: id, hasConsecutiveAbsents: m.hasConsecutiveAbsents || false, noMember: false, attendanceFree: meetingExemptStatuses.includes(m.status) }
      : { member_id: id, hasConsecutiveAbsents: false, noMember: true, attendanceFree: false }
  })

  // Split into pages of MEMBERS_PER_PAGE each
  const pages = []
  for (let i = 0; i < fullList.length; i += MEMBERS_PER_PAGE) {
    pages.push(fullList.slice(i, i + MEMBERS_PER_PAGE))
  }

  // Build 34-row data array from a slice of up to 102 entries
  const buildPageData = (slice) => {
    return Array.from({ length: ROWS_PER_PAGE }, (_, row) => ({
      id1:      slice[row]?.member_id || "",
      hasAbsent1: slice[row]?.hasConsecutiveAbsents || false,
      noMember1:  slice[row]?.noMember || false,
      attendanceFree1: slice[row]?.attendanceFree || false,
      sign1: "",
      id2:      slice[row + ROWS_PER_PAGE]?.member_id || "",
      hasAbsent2: slice[row + ROWS_PER_PAGE]?.hasConsecutiveAbsents || false,
      noMember2:  slice[row + ROWS_PER_PAGE]?.noMember || false,
      attendanceFree2: slice[row + ROWS_PER_PAGE]?.attendanceFree || false,
      sign2: "",
      id3:      slice[row + ROWS_PER_PAGE * 2]?.member_id || "",
      hasAbsent3: slice[row + ROWS_PER_PAGE * 2]?.hasConsecutiveAbsents || false,
      noMember3:  slice[row + ROWS_PER_PAGE * 2]?.noMember || false,
      attendanceFree3: slice[row + ROWS_PER_PAGE * 2]?.attendanceFree || false,
      sign3: "",
    }))
  }

  const columnsArray = [
    { id: "id1", label: "සා. අංකය", minWidth: 50, align: "center" },
    { id: "sign1", label: "අත්සන", minWidth: 150, align: "left", color: "#999999" },
    { id: "id2", label: "සා. අංකය", minWidth: 50, align: "center" },
    { id: "sign2", label: "අත්සන", minWidth: 150, align: "left", color: "#999999" },
    { id: "id3", label: "සා. අංකය", minWidth: 50, align: "center" },
    { id: "sign3", label: "අත්සන", minWidth: 150, align: "left", color: "#999999" },
  ]

  const handlePrint = () => window.print()

  const PageHeading = ({ pageIndex, totalPages, startId, endId }) => (
    <Box sx={{ mb: "4px" }}>
      <Typography variant="h6" sx={{ fontWeight: "bold", textAlign: "center", textDecoration: "underline", lineHeight: 1.25 }}>
        විල්බාගෙදර එක්සත් අවමංගල්‍යාධාර සමිතිය
      </Typography>
      <Box sx={{ display: "flex", gap: 3, mb: "4px", flexWrap: "nowrap", alignItems: "center", justifyContent: "center" }}>
        <Typography sx={{ fontWeight: "bold", whiteSpace: "nowrap", fontSize: "0.82rem" }}>මහා සභාවට සහභාගිත්වය</Typography>
        <Typography sx={{ whiteSpace: "nowrap", fontSize: "0.82rem" }}>
          දිනය:- {new Date().getFullYear()}/
          {(new Date().getMonth() + 1).toString().padStart(2, "0")}
          /..........
        </Typography>
        <Typography sx={{ whiteSpace: "nowrap", fontSize: "0.82rem" }}>සාමාජික සංඛ්‍යාව:- ..........</Typography>
      </Box>
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          border: "1px solid #000",
          bgcolor: "#f1f5f9",
          py: "2px",
          px: 1,
        }}
      >
        <Typography
          sx={{
            fontFamily: "monospace",
            fontWeight: 700,
            fontSize: "0.68rem",
            letterSpacing: "0.4px",
            color: "#000",
          }}
        >
          {`SHEET: SIGN-IN | PAGE ${pageIndex + 1}/${totalPages} | IDs ${startId}–${endId} | COLS: ${COLS}`}
        </Typography>
      </Box>
    </Box>
  )

  const cornerMarkBase = {
    position: "absolute",
    width: "8px",
    height: "8px",
    backgroundColor: "#000",
    pointerEvents: "none",
  }

  return (
    <Layout>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm 8mm 8mm 25mm;
          }
          header, footer { display: none !important; }
          .no-print { display: none !important; }
          * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>

      <Box className="no-print" sx={{ display: "flex", justifyContent: "flex-end", mb: 2 }}>
        <Button onClick={handlePrint} variant="contained" startIcon={<PrintIcon />}>
          Print
        </Button>
      </Box>

      <Box id="print-area">
        {pages.map((pageMembers, i) => {
          const startId = pageMembers[0]?.member_id ?? ""
          const endId = pageMembers[pageMembers.length - 1]?.member_id ?? ""
          return (
            <Box
              key={i}
              className="meeting-sheet-page"
              sx={{
                position: "relative",
                px: "12px",
                py: "12px",
                mb: 3,
                "@media print": {
                  mb: 0,
                  ...(i > 0 ? { pageBreakBefore: "always", breakBefore: "page" } : {}),
                },
              }}
            >
              {/* 4 corner fiducial / registration marks */}
              <Box sx={{ ...cornerMarkBase, top: 0, left: 0 }} />
              <Box sx={{ ...cornerMarkBase, top: 0, right: 0 }} />
              <Box sx={{ ...cornerMarkBase, bottom: 0, left: 0 }} />
              <Box sx={{ ...cornerMarkBase, bottom: 0, right: 0 }} />

              <PageHeading
                pageIndex={i}
                totalPages={pages.length}
                startId={startId}
                endId={endId}
              />
              <Box sx={{ mb: 0 }}>
                <MeetingSignTable columnsArray={columnsArray} dataArray={buildPageData(pageMembers)} />
              </Box>
              <Typography sx={{ fontSize: "0.66rem", color: "#333", mt: "4px", textAlign: "center" }}>
                * වෘත්ත කළ අංක: පෙර රැස්වීම් 2ක් නොපැමිණි සාමාජිකයන් — අත්සන (signature) ඇති පේළි පමණක් පැමිණීම ලෙස සලකන්න.
              </Typography>
            </Box>
          )
        })}
      </Box>
    </Layout>
  )
}
