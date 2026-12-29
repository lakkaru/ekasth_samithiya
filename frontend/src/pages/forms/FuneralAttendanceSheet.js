import React, { useEffect, useState, useMemo } from 'react';
import {
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListSubheader,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import {
  CalendarToday as CalendarIcon,
  CheckCircle as CheckCircleIcon,
  Close as CloseIcon,
  Description as DescriptionIcon,
  Groups as GroupsIcon,
  LocationOn as LocationIcon,
  Person as PersonIcon,
  Print as PrintIcon,
  Search as SearchIcon,
  SwapHoriz as SwapHorizIcon,
} from '@mui/icons-material';
import Layout from '../../components/layout';
import AuthComponent from '../../components/common/AuthComponent';
import { DEFAULT_EXEMPTION_SETTINGS, fetchExemptionSettings } from '../../utils/exemptionSettings';
import { groupByYear } from '../../utils/groupByYear';

const FuneralAttendanceSheet = () => {
  const [funerals, setFunerals] = useState([]);
  const [selectedFuneral, setSelectedFuneral] = useState(null);
  const [members, setMembers] = useState([]);
  const [funeralAttendanceExemptStatuses, setFuneralAttendanceExemptStatuses] = useState(
    DEFAULT_EXEMPTION_SETTINGS.funeralAttendanceExemptStatuses
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [funeralSearch, setFuneralSearch] = useState('');
  const [loadingFunerals, setLoadingFunerals] = useState(false);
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

  // Fetch funerals
  const fetchFunerals = async () => {
    setLoadingFunerals(true);
    try {
      const response = await fetch(`${process.env.GATSBY_API_BASE_URL}/funeral/getAvailableFunerals`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        }
      });
      const data = await response.json();
      if (data.funerals) {
        setFunerals(data.funerals); // Already sorted by date desc
      }
    } catch (error) {
      console.error('Error fetching funerals:', error);
    } finally {
      setLoadingFunerals(false);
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
    setFuneralSearch('');
    await fetchMembers(funeral._id, funeral.member_id?.area || '');
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setFuneralSearch('');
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

  const filteredFunerals = useMemo(() => {
    const query = funeralSearch.trim().toLowerCase();
    if (!query) return funerals;
    return funerals.filter((funeral) => {
      const deceasedName = getDeceasedName(funeral).toLowerCase();
      const memberName = (funeral.member_id?.name || '').toLowerCase();
      const memberIdStr = String(funeral.member_id?.member_id || '').toLowerCase();
      const area = (funeral.member_id?.area || '').toLowerCase();
      const dateText = formatDate(funeral.date).toLowerCase();
      return (
        deceasedName.includes(query) ||
        memberName.includes(query) ||
        memberIdStr.includes(query) ||
        area.includes(query) ||
        dateText.includes(query)
      );
    });
  }, [funerals, funeralSearch]);

  const groupedFunerals = useMemo(() => groupByYear(filteredFunerals), [filteredFunerals]);
  const recentFunerals = useMemo(() => funerals.slice(0, 6), [funerals]);

  const pages = selectedFuneral && activeMembers.length > 0 ? groupMembersIntoPages(activeMembers) : [];

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Container maxWidth="lg" className="no-print" sx={{ py: { xs: 2, sm: 3 } }}>
        {/* Hero Header Banner */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: 3,
            p: { xs: 2.5, sm: 3.5 },
            mb: 3,
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            color: 'white',
            boxShadow: '0 6px 24px rgba(102, 126, 234, 0.28)',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
              <Avatar
                sx={{
                  bgcolor: 'rgba(255,255,255,0.95)',
                  color: '#667eea',
                  width: { xs: 44, sm: 52 },
                  height: { xs: 44, sm: 52 },
                  flexShrink: 0,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                }}
              >
                <DescriptionIcon sx={{ fontSize: { xs: 24, sm: 28 } }} />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: '1.25rem', sm: '1.6rem' },
                    lineHeight: 1.25,
                    textShadow: '0 1px 2px rgba(0,0,0,0.15)',
                  }}
                >
                  අවමංගල්‍ය පැමිණීම ලේඛණය
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.9, mt: 0.5, fontSize: { xs: '0.82rem', sm: '0.9rem' } }}
                >
                  A4 මුද්‍රණය සහ කැමරා / AI ස්කෑන් සඳහා සැකසූ පැමිණීමේ ලේඛණය
                </Typography>
              </Box>
            </Box>

            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
              <Button
                variant="outlined"
                startIcon={selectedFuneral ? <SwapHorizIcon /> : <SearchIcon />}
                onClick={() => setDialogOpen(true)}
                sx={{
                  color: '#fff',
                  borderColor: 'rgba(255,255,255,0.65)',
                  bgcolor: 'rgba(255,255,255,0.14)',
                  fontWeight: 600,
                  px: 2.25,
                  py: 1,
                  borderRadius: 2,
                  textTransform: 'none',
                  '&:hover': {
                    borderColor: '#fff',
                    bgcolor: 'rgba(255,255,255,0.24)',
                  },
                }}
              >
                {selectedFuneral ? 'වෙනස් කරන්න' : 'අවමංගල්‍යය තෝරන්න'}
              </Button>

              {selectedFuneral && pages.length > 0 && !loading && (
                <Button
                  variant="contained"
                  startIcon={<PrintIcon />}
                  onClick={handlePrint}
                  sx={{
                    bgcolor: '#fff',
                    color: '#4c51bf',
                    fontWeight: 700,
                    px: 2.5,
                    py: 1,
                    borderRadius: 2,
                    textTransform: 'none',
                    boxShadow: '0 2px 10px rgba(0,0,0,0.12)',
                    '&:hover': { bgcolor: '#f1f5f9' },
                  }}
                >
                  මුද්‍රණය කරන්න
                </Button>
              )}
            </Box>
          </Box>
        </Paper>

        {/* Quick Recent Funerals Picker (when none selected) */}
        {!selectedFuneral && (
          <Paper
            elevation={0}
            sx={{
              borderRadius: 3,
              p: { xs: 2.5, sm: 3 },
              border: '1px solid #e2e8f0',
              bgcolor: '#fff',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1.5,
                mb: 2.5,
              }}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b' }}>
                  මෑතකාලීන අවමංගල්‍ය උත්සව
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  මුද්‍රණය කිරීමට පහතින් අවමංගල්‍යයක් තෝරන්න
                </Typography>
              </Box>
              {funerals.length > 6 && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<SearchIcon />}
                  onClick={() => setDialogOpen(true)}
                  sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600 }}
                >
                  සියල්ල බලන්න ({funerals.length})
                </Button>
              )}
            </Box>

            {loadingFunerals ? (
              <Box sx={{ py: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
                <CircularProgress size={32} />
                <Typography variant="body2" color="text.secondary">
                  අවමංගල්‍ය තොරතුරු පූරණය වෙමින්...
                </Typography>
              </Box>
            ) : funerals.length === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>
                <DescriptionIcon sx={{ fontSize: 44, opacity: 0.35, mb: 1 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  කිසිදු අවමංගල්‍යයක් සොයා ගත නොහැක
                </Typography>
              </Box>
            ) : (
              <Grid container spacing={2}>
                {recentFunerals.map((funeral) => (
                  <Grid item xs={12} sm={6} md={4} key={funeral._id}>
                    <Paper
                      variant="outlined"
                      onClick={() => handleFuneralSelect(funeral)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleFuneralSelect(funeral);
                        }
                      }}
                      sx={{
                        p: 2,
                        height: '100%',
                        borderRadius: 2.5,
                        borderColor: '#e2e8f0',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 1.25,
                        '&:hover': {
                          borderColor: '#667eea',
                          bgcolor: '#f8faff',
                          transform: 'translateY(-2px)',
                          boxShadow: '0 6px 18px rgba(102, 126, 234, 0.14)',
                        },
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                        <Typography
                          variant="subtitle1"
                          sx={{ fontWeight: 700, color: '#0f172a', lineHeight: 1.35 }}
                        >
                          {getDeceasedName(funeral)}
                        </Typography>
                        <Chip
                          size="small"
                          label={`#${getDeceasedId(funeral)}`}
                          sx={{
                            bgcolor: '#eef2ff',
                            color: '#4338ca',
                            fontWeight: 700,
                            fontSize: '0.72rem',
                            flexShrink: 0,
                          }}
                        />
                      </Box>

                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary', fontSize: '0.84rem' }}>
                          <CalendarIcon sx={{ fontSize: 15, color: '#667eea' }} />
                          <span>{formatDate(funeral.date)}</span>
                        </Box>
                        {funeral.member_id?.area && (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary', fontSize: '0.84rem' }}>
                            <LocationIcon sx={{ fontSize: 15, color: '#667eea' }} />
                            <span>{funeral.member_id.area}</span>
                          </Box>
                        )}
                      </Box>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            )}
          </Paper>
        )}

        {/* Selected Funeral Summary & Loading State */}
        {selectedFuneral && (
          <>
            <Paper
              elevation={0}
              sx={{
                borderRadius: 3,
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                border: '1px solid #e2e8f0',
                bgcolor: '#fff',
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 1.5,
                }}
              >
                <Box>
                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, letterSpacing: 0.3 }}>
                    තෝරාගත් අවමංගල්‍යය
                  </Typography>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: '#0f172a', mt: 0.25 }}>
                    {getDeceasedName(selectedFuneral)}
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Chip
                    size="small"
                    icon={<PersonIcon sx={{ fontSize: 16 }} />}
                    label={`අංකය: ${getDeceasedId(selectedFuneral)}`}
                    sx={{ bgcolor: '#eef2ff', color: '#3730a3', fontWeight: 600 }}
                  />
                  <Chip
                    size="small"
                    icon={<CalendarIcon sx={{ fontSize: 14 }} />}
                    label={formatDate(selectedFuneral.date)}
                    sx={{ bgcolor: '#f1f5f9', color: '#334155', fontWeight: 600 }}
                  />
                  {selectedFuneral.member_id?.area && (
                    <Chip
                      size="small"
                      icon={<LocationIcon sx={{ fontSize: 16 }} />}
                      label={selectedFuneral.member_id.area}
                      sx={{ bgcolor: '#f1f5f9', color: '#334155', fontWeight: 600 }}
                    />
                  )}
                </Box>
              </Box>

              <Divider sx={{ my: 2 }} />

              {loading ? (
                <Box sx={{ py: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5 }}>
                  <CircularProgress size={26} />
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                    සාමාජික ලැයිස්තුව පූරණය වෙමින් පවතී...
                  </Typography>
                </Box>
              ) : activeMembers.length === 0 ? (
                <Box sx={{ py: 3, textAlign: 'center' }}>
                  <Typography variant="subtitle1" color="text.secondary" sx={{ fontWeight: 600 }}>
                    මෙම අවමංගල්‍යය සඳහා සාමාජික දත්ත සොයා ගත නොහැක
                  </Typography>
                </Box>
              ) : (
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={4}>
                    <Box
                      sx={{
                        p: 1.75,
                        borderRadius: 2,
                        bgcolor: '#eef2ff',
                        border: '1px solid #e0e7ff',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                      }}
                    >
                      <Avatar sx={{ bgcolor: '#4f46e5', width: 38, height: 38 }}>
                        <GroupsIcon fontSize="small" />
                      </Avatar>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#4338ca', fontWeight: 600 }}>
                          සක්‍රීය සාමාජිකයන්
                        </Typography>
                        <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e1b4b', lineHeight: 1.15 }}>
                          {activeMembers.length}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Box
                      sx={{
                        p: 1.75,
                        borderRadius: 2,
                        bgcolor: '#ecfdf5',
                        border: '1px solid #d1fae5',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                      }}
                    >
                      <Avatar sx={{ bgcolor: '#059669', width: 38, height: 38 }}>
                        <DescriptionIcon fontSize="small" />
                      </Avatar>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#047857', fontWeight: 600 }}>
                          A4 පිටු ගණන
                        </Typography>
                        <Typography variant="h6" sx={{ fontWeight: 800, color: '#064e3b', lineHeight: 1.15 }}>
                          {pages.length}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Box
                      sx={{
                        p: 1.75,
                        borderRadius: 2,
                        bgcolor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                      }}
                    >
                      <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                        සාමාජික අංක පරාස
                      </Typography>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e293b', mt: 0.25 }}>
                        {pages.map((p) => p.range).join('  |  ')}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>
              )}
            </Paper>

            {pages.length > 0 && !loading && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1.25,
                  mb: 1,
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600, color: '#475569' }}>
                  මුද්‍රණ පෙරදසුන (A4)
                </Typography>
                <Chip size="small" label="A4 Portrait · 100% Scale" variant="outlined" />
              </Box>
            )}
          </>
        )}
      </Container>

          {/* Funeral Selection Dialog */}
          <Dialog
            open={dialogOpen}
            onClose={handleCloseDialog}
            maxWidth="sm"
            fullWidth
            PaperProps={{ sx: { borderRadius: 3 } }}
          >
            <DialogTitle
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pb: 1.5,
                fontWeight: 700,
              }}
            >
              අවමංගල්‍යය තෝරන්න
              <IconButton size="small" onClick={handleCloseDialog} aria-label="Close dialog">
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ pt: 2 }}>
              <TextField
                fullWidth
                size="small"
                placeholder="නම, සාමාජික අංකය හෝ ප්‍රදේශය අනුව සොයන්න..."
                value={funeralSearch}
                onChange={(e) => setFuneralSearch(e.target.value)}
                sx={{ mb: 2 }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: funeralSearch ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Clear search"
                        onClick={() => setFuneralSearch('')}
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />

              {loadingFunerals ? (
                <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
                  <CircularProgress size={28} />
                </Box>
              ) : filteredFunerals.length === 0 ? (
                <Box sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                  <Typography>
                    {funeralSearch.trim()
                      ? 'සෙවුමට ගැලපෙන අවමංගල්‍යයක් සොයා ගත නොහැක'
                      : 'කිසිදු අවමංගල්‍යයක් සොයා ගත නොහැක'}
                  </Typography>
                </Box>
              ) : (
                <List disablePadding sx={{ maxHeight: 420, overflowY: 'auto' }}>
                  {groupedFunerals.flatMap(([year, yearFunerals]) => [
                    <ListSubheader
                      key={`year-${year}`}
                      sx={{
                        fontWeight: 700,
                        lineHeight: '36px',
                        bgcolor: '#eef2ff',
                        color: '#4338ca',
                        borderRadius: 1,
                        mb: 0.5,
                      }}
                    >
                      {year}
                    </ListSubheader>,
                    ...yearFunerals.map((funeral) => {
                      const isSelected = selectedFuneral?._id === funeral._id;
                      return (
                        <ListItem key={funeral._id} disablePadding sx={{ mb: 0.5 }}>
                          <ListItemButton
                            selected={isSelected}
                            onClick={() => handleFuneralSelect(funeral)}
                            sx={{
                              pl: 2.5,
                              borderRadius: 1.5,
                              '&.Mui-selected': {
                                bgcolor: '#eef2ff',
                                '&:hover': { bgcolor: '#e0e7ff' },
                              },
                            }}
                          >
                            <ListItemText
                              primary={
                                <Box component="span" sx={{ fontWeight: isSelected ? 700 : 600 }}>
                                  {`${getDeceasedName(funeral)} (${getDeceasedId(funeral)})`}
                                </Box>
                              }
                              secondary={`${formatDate(funeral.date)}${funeral.member_id?.area ? ` • ${funeral.member_id.area}` : ''}${funeral.member_id?.name ? ` • ${funeral.member_id.name}` : ''}`}
                            />
                            {isSelected && <CheckCircleIcon color="primary" fontSize="small" />}
                          </ListItemButton>
                        </ListItem>
                      );
                    }),
                  ])}
                </List>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 2.5, py: 1.5 }}>
              <Button onClick={handleCloseDialog} color="inherit" sx={{ textTransform: 'none' }}>
                වසන්න
              </Button>
            </DialogActions>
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
