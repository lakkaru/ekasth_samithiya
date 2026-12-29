import React, { useState, useMemo } from 'react';
import { Box, Typography, Paper, Container, Button, TextField } from '@mui/material';
import { Print as PrintIcon, CalendarToday as CalendarIcon } from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import Layout from '../../components/layout';
import AuthComponent from '../../components/common/AuthComponent';
import api from '../../utils/api';
import { DEFAULT_EXEMPTION_SETTINGS, fetchExemptionSettings } from '../../utils/exemptionSettings';

const CommonWorkAttendanceSheet = () => {
  const [members, setMembers] = useState([]);
  const [commonWorkExemptStatuses, setCommonWorkExemptStatuses] = useState(
    DEFAULT_EXEMPTION_SETTINGS.commonWorkExemptStatuses
  );
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [workDescription, setWorkDescription] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [roles, setRoles] = useState([]);

  // Handle authentication state changes
  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    console.log("Auth state change:", { isAuthenticated, roles });
    setIsAuthenticated(isAuthenticated);
    setRoles(roles);
    
    // Fetch members when authenticated
    if (isAuthenticated) {
      fetchMembers();
      fetchExemptionSettings().then((settings) => {
        if (settings?.commonWorkExemptStatuses) {
          setCommonWorkExemptStatuses(settings.commonWorkExemptStatuses);
        }
      });
    }
  };

  // Fetch all members (including deceased but grayed out)
  const fetchMembers = async () => {
    setLoading(true);
    try {
      const response = await api.get(`${process.env.GATSBY_API_BASE_URL}/member/getMembersForCommonWorkDocument`);
      
      if (response.data.success) {
        setMembers(response.data.members || []);
        console.log('Set members:', response.data.members?.length || 0);
      }
    } catch (error) {
      console.error('Error fetching members:', error);
    }
    setLoading(false);
  };

  const handlePrint = () => {
    window.print();
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('si-LK', {
      year: 'numeric',
      month: 'long', 
      day: 'numeric'
    });
  };

  // Group members into three specific pages (1-100, 101-200, 201-300)
  const groupMembersIntoPages = (memberList) => {
    const pages = [];
    const ranges = [
      { start: 1, end: 100, title: '1-100' },
      { start: 101, end: 200, title: '101-200' },
      { start: 201, end: 300, title: '201-300' }
    ];
    
    ranges.forEach(range => {
      const pageMembers = memberList.filter(member => {
        const memberId = parseInt(member.member_id);
        return memberId >= range.start && memberId <= range.end;
      });
      
      if (pageMembers.length > 0) {
        pages.push({
          members: pageMembers,
          title: range.title,
          range: `${range.start}-${range.end}`
        });
      }
    });
    
    return pages;
  };

  const activeMembers = useMemo(
    () => members.filter(m => !m.isDeactivated && !m.isDeceased),
    [members]
  );

  const pages = activeMembers.length > 0 ? groupMembersIntoPages(activeMembers) : [];

  // Check if user has permission to access this page
  if (isAuthenticated && !roles.includes("vice-secretary")) {
    return (
      <Layout>
        <AuthComponent onAuthStateChange={handleAuthStateChange} />
        <Box sx={{ padding: "20px", textAlign: "center" }}>
          <Paper sx={{ padding: "40px", borderRadius: "10px", maxWidth: "600px", margin: "0 auto" }}>
            <Typography variant="h5" gutterBottom sx={{ color: "#f44336", marginBottom: "20px" }}>
              ප්‍රවේශ අවසරයක් නැත
            </Typography>
            <Typography variant="body1" sx={{ marginBottom: "20px" }}>
              මෙම පිටුවට ප්‍රවේශ වීමට ඔබට අවසර නැත. මෙම පිටුව උප ලේකම්වරුන්ට පමණක් ප්‍රවේශ විය හැක.
            </Typography>
          </Paper>
        </Box>
      </Layout>
    );
  }

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Container maxWidth="lg" className="no-print" sx={{ py: 4 }}>
        {/* Header - Hide on print */}
        <Box sx={{ mb: 4 }}>
              <Typography variant="h4" gutterBottom align="center">
                පොදු වැඩ පැමිණීම ලේඛණය
              </Typography>
                
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mb: 3, flexWrap: 'wrap' }}>
                <LocalizationProvider dateAdapter={AdapterDateFns}>
                  <DatePicker
                    label="දිනය"
                    value={selectedDate}
                    onChange={(newValue) => setSelectedDate(newValue)}
                    renderInput={(params) => <TextField {...params} />}
                    sx={{ minWidth: 200 }}
                  />
                </LocalizationProvider>
                
                <TextField
                  label="කාරණය"
                  value={workDescription}
                  onChange={(e) => setWorkDescription(e.target.value)}
                  placeholder="වැඩ කාරණය විස්තර කරන්න..."
                  sx={{ minWidth: 300 }}
                />
                
                <Button
                  variant="outlined"
                  startIcon={<PrintIcon />}
                  onClick={handlePrint}
                  disabled={!workDescription.trim()}
                >
                  මුද්‍රණය කරන්න
                </Button>
              </Box>

              {selectedDate && workDescription.trim() && (
                <Paper sx={{ p: 2, mb: 3, bgcolor: '#f5f5f5' }}>
                  <Typography variant="h6">මුද්‍රණ තොරතුරු:</Typography>
                  <Typography><strong>දිනය:</strong> {formatDate(selectedDate)}</Typography>
                  <Typography><strong>කාරණය:</strong> {workDescription}</Typography>
                  <Typography><strong>පිටු ගණන:</strong> {pages.length}</Typography>
                  <Typography><strong>සාමාජික ගණන:</strong> {activeMembers.length}</Typography>
                </Paper>
              )}

              {activeMembers.length === 0 && !loading && (
                <Paper sx={{ p: 4, textAlign: 'center' }}>
                  <Typography variant="h6" color="text.secondary">
                    සාමාජික දත්ත සොයා ගත නොහැක
                  </Typography>
                </Paper>
              )}

              {(!workDescription.trim() || !selectedDate) && (
                <Paper sx={{ p: 4, textAlign: 'center' }}>
                  <Typography variant="h6" color="text.secondary">
                    මුද්‍රණය සඳහා දිනය සහ කාරණය ඇතුලත් කරන්න
                  </Typography>
                </Paper>
              )}
            </Box>
      </Container>

      {/* Printable Document */}
      {selectedDate && workDescription.trim() && pages.length > 0 && (
        <Box className="print-content" sx={{ 
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
          '@media print': {
            display: 'block'
          }
        }}>
          {pages.map((page, pageIndex) => {
            const mid = Math.floor(page.members.length / 2);
            const leftMembers = page.members.slice(0, mid);
            const rightMembers = page.members.slice(mid);
            const leftRange = leftMembers.length
              ? `${leftMembers[0].member_id}–${leftMembers[leftMembers.length - 1].member_id}`
              : '-';
            const rightRange = rightMembers.length
              ? `${rightMembers[0].member_id}–${rightMembers[rightMembers.length - 1].member_id}`
              : '-';
            const cornerMarkBase = {
              position: 'absolute',
              width: '8px',
              height: '8px',
              backgroundColor: '#000',
              pointerEvents: 'none',
            };

            return (
            <Paper 
              key={pageIndex}
              className="print-page"
              sx={{ 
                width: '210mm', // A4 width
                minHeight: '297mm', // A4 height  
                maxHeight: '297mm', // Prevent overflow
                p: '4mm 6mm', // Minimal top/bottom and side margins (1:1 with print)
                boxSizing: 'border-box',
                mb: 3,
                pageBreakAfter: pageIndex < pages.length - 1 ? 'always' : 'auto',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden', // Prevent content overflow
                '@media print': {
                  width: '100%',
                  height: '289mm',
                  maxHeight: '289mm',
                  minHeight: '289mm',
                  boxShadow: 'none',
                  m: 0,
                  p: 0,
                  pageBreakAfter: pageIndex < pages.length - 1 ? 'always' : 'auto'
                }
              }}
            >
              <Box
                sx={{
                  position: 'relative',
                  px: '10px',
                  py: '8px',
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  minHeight: 0,
                }}
              >
                {/* 4 corner fiducial / registration marks for photo alignment */}
                <Box sx={{ ...cornerMarkBase, top: 0, left: 0 }} />
                <Box sx={{ ...cornerMarkBase, top: 0, right: 0 }} />
                <Box sx={{ ...cornerMarkBase, bottom: 0, left: 0 }} />
                <Box sx={{ ...cornerMarkBase, bottom: 0, right: 0 }} />

              {/* Page Header */}
              <Box sx={{ mb: 0.5, pb: 0.3 }}>
                <Typography variant="h5" sx={{ fontWeight: 'bold', textAlign: 'center', fontSize: '17px', lineHeight: 1.2, mb: 0.3 }}>
                  පොදු වැඩ පැමිණීම ලේඛණය
                </Typography>
                
                {/* Single Row Info Layout */}
                <Box sx={{ 
                  display: 'grid', 
                  gridTemplateColumns: '1fr 1fr 1fr', 
                  gap: 2, 
                  fontSize: '11px',
                  mb: 0.4,
                }}>
                  <Box>
                    <Typography variant="body2" sx={{ fontSize: '11px' }}>
                      <strong>කාරණය:-</strong> {workDescription}
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="body2" sx={{ fontSize: '11px' }}>
                      <strong>සාමාජික පරාසය:</strong> {page.range}
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="body2" sx={{ fontSize: '11px' }}>
                      <strong>දිනය:</strong> {formatDate(selectedDate)}
                    </Typography>
                  </Box>
                </Box>

                {/* Machine-readable metadata banner for NotebookLM/OCR */}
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
                      fontSize: '0.68rem',
                      letterSpacing: '0.4px',
                      color: '#000',
                    }}
                  >
                    {`SHEET: COMMON-WORK-ATT | PAGE ${pageIndex + 1}/${pages.length} | IDs ${page.range} | LEFT: ${leftRange} | RIGHT: ${rightRange}`}
                  </Typography>
                </Box>
              </Box>

              {/* Two Column Layout */}
              <Box sx={{ 
                display: 'grid', 
                gridTemplateColumns: '1fr 1fr', 
                gap: 1,
                flex: 1,
                alignItems: 'start',
                minHeight: 0
              }}>
                {[leftMembers, rightMembers].map((columnMembers, columnIndex) => {
                  return (
                    <Box key={columnIndex} sx={{ border: '2px solid #000' }}>
                      {/* Column Headers */}
                      <Box sx={{ 
                        display: 'grid', 
                        gridTemplateColumns: '34px 1fr 54px 50px',
                        gap: 0,
                        bgcolor: '#e2e8f0',
                        borderBottom: '2px solid #000',
                      }}>
                        <Box sx={{ 
                          fontWeight: 'bold', 
                          textAlign: 'center', 
                          borderRight: '1px solid #000',
                          p: '2.5px 2px',
                          fontSize: '10.5px',
                          color: '#000',
                          whiteSpace: 'nowrap'
                        }}>
                          අංකය
                        </Box>
                        <Box sx={{ 
                          fontWeight: 'bold', 
                          textAlign: 'center', 
                          borderRight: '1px solid #000',
                          p: '2.5px 2px',
                          fontSize: '10.5px',
                          color: '#000',
                          whiteSpace: 'nowrap'
                        }}>
                          නම
                        </Box>
                        <Box sx={{ 
                          fontWeight: 'bold', 
                          textAlign: 'left', 
                          borderRight: '1px solid #000',
                          p: '2.5px 2px',
                          fontSize: '10.5px',
                          color: '#000',
                          whiteSpace: 'nowrap'
                        }}>
                          ප්‍රදේශය
                        </Box>
                        <Box sx={{ 
                          fontWeight: 'bold', 
                          textAlign: 'center', 
                          p: '2.5px 2px',
                          fontSize: '10.5px',
                          color: '#000',
                          whiteSpace: 'nowrap'
                        }}>
                          ✓
                        </Box>
                      </Box>

                      {/* Column Data */}
                      <Box sx={{ 
                        display: 'grid', 
                        gridTemplateColumns: '34px 1fr 54px 50px',
                        gap: 0
                      }}>
                        {columnMembers.map((member, memberIndex) => {
                          // Determine if member should be grayed out (status or officer/area exemption from system settings)
                          const isGrayedOut = member.isCommonWorkExempt !== undefined
                            ? member.isCommonWorkExempt
                            : (commonWorkExemptStatuses.includes(member.status) || member.isOfficer);
                          
                          // Determine if row should be blank (deactivated/deceased members)
                          const isBlankRow = member.isDeactivated || member.isDeceased;
                          const isLastRow = memberIndex === columnMembers.length - 1;
                          const isGroupEnd = (memberIndex + 1) % 5 === 0 && !isLastRow;
                          const rowBg = isBlankRow
                            ? '#fafafa'
                            : isGrayedOut
                            ? '#e5e7eb'
                            : memberIndex % 2 === 1
                            ? '#f8fafc'
                            : '#ffffff';
                          const bottomBorder = isLastRow
                            ? 'none'
                            : isGroupEnd
                            ? '2px solid #000'
                            : '1px solid #000';
                          const exemptShortLabel = isGrayedOut
                            ? (commonWorkExemptStatuses.includes(member.status) && member.status === 'free' ? 'නිද.' :
                               commonWorkExemptStatuses.includes(member.status) && member.status === 'attendance-free' ? 'පැ.නි' :
                               commonWorkExemptStatuses.includes(member.status) && member.status === 'paid-free' ? 'මු.නි' :
                               commonWorkExemptStatuses.includes(member.status) && member.status === 'funeral-free' ? 'අව.නි' :
                               (member.isCommonWorkOfficer || member.isOfficer) ? 'නිල.' : '')
                            : '';

                          const commonCellStyle = {
                            bgcolor: rowBg,
                            borderBottom: bottomBorder,
                            py: 0,
                            lineHeight: 1.15,
                            height: '24px',
                            minHeight: '24px',
                            boxSizing: 'border-box',
                            display: 'flex',
                            alignItems: 'center',
                          };

                          return (
                            <React.Fragment key={member.member_id}>
                              <Box sx={{ 
                                ...commonCellStyle,
                                justifyContent: 'center',
                                textAlign: 'center',
                                borderRight: '1px solid #000',
                                px: '2px',
                                fontSize: '11.5px',
                                fontWeight: isGrayedOut ? 600 : 700,
                                color: isBlankRow ? 'rgba(0,0,0,0.35)' : isGrayedOut ? '#444' : '#000',
                              }}>
                                {member.member_id}
                              </Box>
                              <Box sx={{ 
                                ...commonCellStyle,
                                borderRight: '1px solid #000',
                                px: '4px',
                                fontSize: '13px',
                                fontWeight: 500,
                                fontStyle: isGrayedOut ? 'italic' : 'normal',
                                color: isGrayedOut ? '#444' : '#000',
                                overflow: 'hidden',
                                minWidth: 0,
                                whiteSpace: 'nowrap'
                              }}>
                                {isBlankRow ? '' : member.nominalMemberName ? (
                                  <>
                                    <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                                      {member.nominalMemberName}
                                    </Box>
                                    <Box component="span" sx={{ fontSize: '9.5px', fontWeight: 700, color: '#333', ml: '3px', flexShrink: 0 }}>
                                      (නාමික)
                                    </Box>
                                  </>
                                ) : (
                                  <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {member.name}
                                  </Box>
                                )}
                              </Box>
                              <Box sx={{ 
                                ...commonCellStyle,
                                textAlign: 'left',
                                borderRight: '1px solid #000',
                                px: '3px',
                                fontSize: '9.5px',
                                fontStyle: isGrayedOut ? 'italic' : 'normal',
                                color: isGrayedOut ? '#444' : '#000',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}>
                                {isBlankRow ? '' : member.area}
                              </Box>
                              <Box sx={{ 
                                ...commonCellStyle,
                                justifyContent: isBlankRow ? 'center' : 'flex-start',
                                pl: isBlankRow ? '2px' : '5px',
                                pr: '2px',
                                gap: '3px',
                              }}>
                                {isBlankRow ? (
                                  <Box component="span" sx={{ color: 'rgba(0,0,0,0.3)', fontSize: '11px' }}>—</Box>
                                ) : (
                                  <>
                                    <Box sx={{ width: '17px', height: '17px', border: '1.5px solid #000', bgcolor: '#fff', flexShrink: 0, boxSizing: 'border-box' }} />
                                    {isGrayedOut && (
                                      <Typography variant="caption" sx={{ color: '#555', fontSize: '7.5px', fontWeight: 700, lineHeight: 1, whiteSpace: 'nowrap' }}>
                                        {exemptShortLabel}
                                      </Typography>
                                    )}
                                  </>
                                )}
                              </Box>
                            </React.Fragment>
                          );
                        })}
                        {/* Attendance count summary box at bottom of each column */}
                        <React.Fragment key="col-count-summary">
                          <Box sx={{
                            gridColumn: '1 / span 3',
                            textAlign: 'right',
                            borderTop: '2px solid #000',
                            borderRight: '1px solid #000',
                            py: '2.5px',
                            px: 1,
                            fontSize: '11px',
                            fontWeight: 'bold',
                            bgcolor: '#e2e8f0',
                            color: '#000',
                          }}>
                            පැමිණීම (Count):
                          </Box>
                          <Box sx={{
                            textAlign: 'center',
                            borderTop: '2px solid #000',
                            py: '2.5px',
                            px: '2px',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            bgcolor: '#e2e8f0',
                            color: '#000',
                          }}>
                            ..........
                          </Box>
                        </React.Fragment>
                      </Box>
                    </Box>
                  );
                })}
              </Box>

              {/* Compact bottom legend for human markers and AI */}
              <Typography sx={{ fontSize: '8.5px', color: '#444', mt: 0.4, lineHeight: 1.2 }}>
                * අළු පැහැති පේළි: පැමිණීමෙන් නිදහස් සාමාජිකයන් (නිද./පැ.නි/මු.නි/නිල.) | කොටුව (□) තුළ පමණක් ✓ සලකුණු කරන්න.
              </Typography>
              </Box>
            </Paper>
            );
          })}
        </Box>
      )}

      {/* Print Styles */}
      <style jsx global>{`
        @media print {
          body {
            margin: 0 !important;
            padding: 0 !important;
          }
          
          * {
            print-color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
          }
          
          /* Hide navigation bar and other non-print elements */
          .no-print,
          header,
          nav,
          footer,
          .MuiAppBar-root,
          .gatsby-skip-here {
            display: none !important;
          }
          
          /* Hide all Layout components during print */
          .layout-header,
          [data-testid="header"],
          [role="banner"] {
            display: none !important;
          }
          
          .print-content {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            display: block !important;
          }

          #___gatsby,
          #gatsby-focus-wrapper,
          #gatsby-focus-wrapper > div,
          #gatsby-focus-wrapper > div > div,
          main {
            margin: 0 !important;
            padding: 0 !important;
            max-width: none !important;
            width: 100% !important;
          }
          
          /* Ensure each page fits properly */
          @page {
            size: A4 portrait;
            margin: 4mm 6mm;
          }
          
          /* Page break settings */
          .print-page {
            page-break-after: always;
            page-break-inside: avoid;
            height: 289mm !important;
            max-height: 289mm !important;
            min-height: 289mm !important;
            display: flex !important;
            flex-direction: column !important;
            overflow: hidden !important;
            box-sizing: border-box !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
          
          .print-page:last-child {
            page-break-after: auto;
          }
          
          /* Ensure content distribution */
          .print-page > div:last-child {
            flex: 1 !important;
            min-height: 0 !important;
            overflow: hidden !important;
          }
        }
        
        @media screen {
          .print-content {
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
          }
        }
      `}</style>
    </Layout>
  );
};

export default CommonWorkAttendanceSheet;
