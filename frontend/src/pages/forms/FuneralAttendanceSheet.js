import React, { useEffect, useState, useMemo } from 'react';
import { Box, Typography, Paper, Container, Button, Dialog, DialogTitle, DialogContent, List, ListItem, ListItemText, ListItemButton, ListSubheader } from '@mui/material';
import { Print as PrintIcon, Search as SearchIcon } from '@mui/icons-material';
import Layout from '../../components/layout';
import AuthComponent from '../../components/common/AuthComponent';
import { DEFAULT_EXEMPTION_SETTINGS, fetchExemptionSettings } from '../../utils/exemptionSettings';
import { groupByYear } from '../../utils/groupByYear';

const FuneralAttendanceSheet = () => {
  const [funerals, setFunerals] = useState([]);
  const groupedFunerals = useMemo(() => groupByYear(funerals), [funerals]);
  const [selectedFuneral, setSelectedFuneral] = useState(null);
  const [members, setMembers] = useState([]);
  const [funeralAttendanceExemptStatuses, setFuneralAttendanceExemptStatuses] = useState(
    DEFAULT_EXEMPTION_SETTINGS.funeralAttendanceExemptStatuses
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [roles, setRoles] = useState([]);

  // Handle authentication state changes
  const handleAuthStateChange = ({ isAuthenticated, roles }) => {
    console.log("Auth state change:", { isAuthenticated, roles });
    setIsAuthenticated(isAuthenticated);
    setRoles(roles);
    
    // Fetch funerals when authenticated
    if (isAuthenticated) {
      fetchFunerals();
      fetchExemptionSettings().then((settings) => {
        if (settings?.funeralAttendanceExemptStatuses) {
          setFuneralAttendanceExemptStatuses(settings.funeralAttendanceExemptStatuses);
        }
      });
    }
  };

  // Fetch recent funerals
  const fetchFunerals = async () => {
    try {
      const response = await fetch(`${process.env.GATSBY_API_BASE_URL}/funeral/getAvailableFunerals`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        }
      });
      const data = await response.json();
      console.log('Funerals data:', data); // Debug log
      if (data.funerals) {
        // Get last 10 funerals
        const recentFunerals = data.funerals.slice(0, 10); // Already sorted by date desc
        setFunerals(recentFunerals);
        console.log('Set funerals:', recentFunerals); // Debug log
      }
    } catch (error) {
      console.error('Error fetching funerals:', error);
    }
  };

  // Fetch members for funeral attendance
  const fetchMembers = async (funeralId, deceasedArea = '') => {
    setLoading(true);
    try {
      const areaQuery = deceasedArea ? `?area=${encodeURIComponent(deceasedArea)}` : '';
      const response = await fetch(`${process.env.GATSBY_API_BASE_URL}/member/getMembersForCommonWorkDocument${areaQuery}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        }
      });
      const data = await response.json();
      console.log('Members data:', data); // Debug log
      if (data.success) {
        setMembers(data.members || []);
        console.log('Set members:', data.members?.length || 0); // Debug log
      }
    } catch (error) {
      console.error('Error fetching members:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    // Fetch funerals when component mounts if already authenticated
    if (isAuthenticated) {
      fetchFunerals();
    }
  }, [isAuthenticated]);

  const handleFuneralSelect = async (funeral) => {
    setSelectedFuneral(funeral);
    setDialogOpen(false);
    await fetchMembers(funeral._id, funeral.member_id?.area || '');
  };

  const handlePrint = () => {
    window.print();
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('si-LK', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Function to get deceased name from funeral object (similar to funeralWorkAttendance.js)
  const getDeceasedName = (funeral) => {
    if (!funeral || !funeral.member_id) return "නොදන්නා";
    
    console.log("Getting deceased name for:", funeral.deceased_id, funeral.member_id._id);
    
    // If deceased_id matches member_id, it's the member themselves
    if (funeral.deceased_id && funeral.deceased_id.toString() === funeral.member_id._id.toString()) {
      return funeral.member_id.name || "නොදන්නා";
    }
    
    // Otherwise, find the dependent
    const dependent = funeral.member_id.dependents?.find(
      dep => dep._id && dep._id.toString() === funeral.deceased_id?.toString()
    );
    
    return dependent?.name || "නොදන්නා";
  };

  // Function to get deceased ID (member_id for member, dependent name for dependent)
  const getDeceasedId = (funeral) => {
    if (!funeral || !funeral.member_id) return "නොදන්නා";
    
    // If deceased_id matches member_id, return member_id
    if (funeral.deceased_id && funeral.deceased_id.toString() === funeral.member_id._id.toString()) {
      return funeral.member_id.member_id || "නොදන්නා";
    }
    
    // Otherwise, return member_id with dependent indicator
    return `${funeral.member_id.member_id} (පවුලේ සාමාජික)` || "නොදන්නා";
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

  const pages = selectedFuneral && activeMembers.length > 0 ? groupMembersIntoPages(activeMembers) : [];

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Container maxWidth="lg" className="no-print" sx={{ py: 4 }}>
        {/* Header - Hide on print */}
        <Box sx={{ mb: 4 }}>
              <Typography variant="h4" gutterBottom align="center">
                අවමංගල්‍ය පැමිණීම ලේඛණය
              </Typography>
                
                <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mb: 3 }}>
                  <Button
                    variant="contained"
                    startIcon={<SearchIcon />}
                    onClick={() => setDialogOpen(true)}
                  >
                    අවමංගල්‍යය තෝරන්න
                  </Button>
                  
                  {selectedFuneral && (
                    <Button
                      variant="outlined"
                      startIcon={<PrintIcon />}
                      onClick={handlePrint}
                    >
                      මුද්‍රණය කරන්න
                    </Button>
                  )}
                </Box>

                {selectedFuneral && (
                  <Paper sx={{ p: 2, mb: 3, bgcolor: '#f5f5f5' }}>
                    <Typography variant="h6">තෝරාගත් අවමංගල්‍යය:</Typography>
                    <Typography><strong>මියගිය සාමාජික අංකය:</strong> {getDeceasedId(selectedFuneral)}</Typography>
                    <Typography><strong>නම:</strong> {getDeceasedName(selectedFuneral)}</Typography>
                    <Typography><strong>දිනය:</strong> {formatDate(selectedFuneral.date)}</Typography>
                    <Typography><strong>පිටු ගණන:</strong> {pages.length}</Typography>
                    <Typography><strong>සාමාජික ගණන:</strong> {activeMembers.length}</Typography>
                  </Paper>
                )}

                {selectedFuneral && activeMembers.length === 0 && !loading && (
                  <Paper sx={{ p: 4, textAlign: 'center' }}>
                    <Typography variant="h6" color="text.secondary">
                      මෙම අවමංගල්‍යය සඳහා සාමාජික දත්ත සොයා ගත නොහැක
                    </Typography>
                  </Paper>
                )}

                {!selectedFuneral && (
                  <Paper sx={{ p: 4, textAlign: 'center' }}>
                    <Typography variant="h6" color="text.secondary">
                      මුද්‍රණය සඳහා අවමංගල්‍යයක් තෝරන්න
                    </Typography>
                  </Paper>
                )}
              </Box>
      </Container>

          {/* Funeral Selection Dialog */}
          <Dialog 
            open={dialogOpen} 
            onClose={() => setDialogOpen(false)}
            maxWidth="sm"
            fullWidth
          >
            <DialogTitle>අවමංගල්‍යය තෝරන්න</DialogTitle>
            <DialogContent>
              {funerals.length === 0 ? (
                <Typography>කිසිදු අවමංගල්‍යයක් සොයා ගත නොහැක</Typography>
              ) : (
                <List>
                  {groupedFunerals.flatMap(([year, yearFunerals]) => [
                    <ListSubheader
                      key={`year-${year}`}
                      sx={{
                        fontWeight: 'bold',
                        lineHeight: '34px',
                        bgcolor: '#f5f5f5',
                        color: 'primary.main',
                      }}
                    >
                      {year}
                    </ListSubheader>,
                    ...yearFunerals.map((funeral) => (
                      <ListItem key={funeral._id} disablePadding>
                        <ListItemButton sx={{ pl: 3 }} onClick={() => handleFuneralSelect(funeral)}>
                          <ListItemText
                            primary={`${getDeceasedName(funeral)} (${getDeceasedId(funeral)})`}
                            secondary={`${formatDate(funeral.date)} - ${funeral.member_id?.area} ${funeral.member_id?.name}`}
                          />
                        </ListItemButton>
                      </ListItem>
                    )),
                  ])}
                </List>
              )}
            </DialogContent>
          </Dialog>

          {/* Printable Document */}
          {selectedFuneral && pages.length > 0 && (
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

                  {/* Page Header - Compact Single Row Layout */}
                  <Box sx={{ mb: 0.5, pb: 0.3 }}>
                    <Typography variant="h5" sx={{ fontWeight: 'bold', textAlign: 'center', fontSize: '17px', lineHeight: 1.2, mb: 0.3 }}>
                      අවමංගල්‍ය පැමිණීම ලේඛණය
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
                          <strong>අංකය:</strong> {getDeceasedId(selectedFuneral)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: 'center' }}>
                        <Typography variant="body2" sx={{ fontSize: '11px' }}>
                          <strong>නම:</strong> {getDeceasedName(selectedFuneral)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="body2" sx={{ fontSize: '11px' }}>
                          <strong>දිනය:</strong> {formatDate(selectedFuneral.date)}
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
                        {`SHEET: FUNERAL-ATT | PAGE ${pageIndex + 1}/${pages.length} | IDs ${page.range} | LEFT: ${leftRange} | RIGHT: ${rightRange}`}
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
                    minHeight: 0 // Allow content to shrink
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
                              const isGrayedOut = member.isFuneralAttendanceExempt !== undefined
                                ? member.isFuneralAttendanceExempt
                                : (funeralAttendanceExemptStatuses.includes(member.status) || member.isOfficer);
                              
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
                                ? (funeralAttendanceExemptStatuses.includes(member.status) && member.status === 'free' ? 'නිද.' :
                                   funeralAttendanceExemptStatuses.includes(member.status) && member.status === 'attendance-free' ? 'පැ.නි' :
                                   funeralAttendanceExemptStatuses.includes(member.status) && member.status === 'paid-free' ? 'මු.නි' :
                                   funeralAttendanceExemptStatuses.includes(member.status) && member.status === 'funeral-free' ? 'අව.නි' :
                                   (member.isFuneralAttendanceOfficer || member.isOfficer) ? 'නිල.' : '')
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
              height: 289mm;
              max-height: 289mm;
              display: flex;
              flex-direction: column;
              overflow: hidden;
              box-sizing: border-box;
            }
            
            .print-page:last-child {
              page-break-after: auto;
            }
            
            /* Ensure content distribution */
            .print-page > div:last-child {
              flex: 1;
              min-height: 0;
              overflow: hidden;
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

export default FuneralAttendanceSheet;
