import React, { useEffect, useState, useCallback, useRef } from "react"
import Layout from "../../components/layout"
import loadable from "@loadable/component"
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Grid2,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material"
import {
  Clear as ClearIcon,
  LocationOn as LocationOnIcon,
  People as PeopleIcon,
  RestartAlt as RestartAltIcon,
  Search as SearchIcon,
} from "@mui/icons-material"
import api from "../../utils/api"
import { navigate } from "gatsby"

const AuthComponent = loadable(() =>
  import("../../components/common/AuthComponent")
)

const baseUrl = process.env.GATSBY_API_BASE_URL

const FALLBACK_AREAS = [
  "අලුත්වතු ගංගොඩ",
  "වලව් ගංගොඩ 1",
  "වලව් ගංගොඩ 2",
  "ගොඩවිටිගෙදර",
  "කහඹිලියාව",
  "කොලොන්ගස්යාය",
  "මහවතු ගංගොඩ 1",
  "මහවතු ගංගොඩ 2",
  "මැද ගංගොඩ",
  "වැව ඉහළ",
]

export default function MemberDirectoryPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [areas, setAreas] = useState(FALLBACK_AREAS)
  const [query, setQuery] = useState("")
  const [selectedArea, setSelectedArea] = useState("all")
  const [members, setMembers] = useState([])
  const [hasSearched, setHasSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const requestSeqRef = useRef(0)

  const handleAuthStateChange = ({ isAuthenticated: auth }) => {
    setIsAuthenticated(auth)
    if (!auth) {
      navigate("/login/user-login")
    }
  }

  useEffect(() => {
    if (!isAuthenticated) return
    let mounted = true
    api
      .get(`${baseUrl}/member/areas`)
      .then((res) => {
        if (!mounted) return
        if (res.data?.success && Array.isArray(res.data.areas) && res.data.areas.length > 0) {
          setAreas(res.data.areas)
        }
      })
      .catch(() => {
        // Keep fallback areas
      })
    return () => {
      mounted = false
    }
  }, [isAuthenticated])

  const executeSearch = useCallback(async (searchText, areaValue) => {
    const trimmed = (searchText || "").trim()
    const hasArea = Boolean(areaValue && areaValue !== "all")

    if (!trimmed && !hasArea) {
      setMembers([])
      setHasSearched(false)
      setError("")
      setLoading(false)
      return
    }

    const reqId = ++requestSeqRef.current
    setLoading(true)
    setError("")

    try {
      const params = new URLSearchParams()
      if (trimmed) params.set("q", trimmed)
      if (hasArea) params.set("area", areaValue)

      const res = await api.get(`${baseUrl}/member/directory?${params.toString()}`)
      if (reqId !== requestSeqRef.current) return

      if (res.data?.success) {
        setMembers(res.data.members || [])
        setHasSearched(true)
      } else {
        setMembers([])
        setHasSearched(true)
        setError("දත්ත ලබා ගැනීමේදී දෝෂයක් ඇති විය.")
      }
    } catch (err) {
      if (reqId !== requestSeqRef.current) return
      console.error("Error searching member directory:", err)
      setError(
        err.response?.data?.error ||
          "සාමාජික තොරතුරු සෙවීමේදී දෝෂයක් ඇති විය. නැවත උත්සාහ කරන්න."
      )
      setMembers([])
      setHasSearched(true)
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  const handleSearchClick = () => {
    executeSearch(query, selectedArea)
  }

  const handleAreaChange = (e) => {
    const nextArea = e.target.value
    setSelectedArea(nextArea)
    if (nextArea !== "all" || query.trim()) {
      executeSearch(query, nextArea)
    } else {
      requestSeqRef.current += 1
      setMembers([])
      setHasSearched(false)
      setError("")
      setLoading(false)
    }
  }

  const handleReset = () => {
    requestSeqRef.current += 1
    setQuery("")
    setSelectedArea("all")
    setMembers([])
    setHasSearched(false)
    setError("")
    setLoading(false)
  }

  const canSearch = Boolean(query.trim() || selectedArea !== "all")

  return (
    <Layout>
      <AuthComponent onAuthStateChange={handleAuthStateChange} />
      <Box sx={{ maxWidth: 1050, mx: "auto", px: { xs: 1, sm: 2 }, py: 3 }}>
        {/* Hero Header */}
        <Paper
          elevation={3}
          sx={{
            p: { xs: 2, sm: 3 },
            mb: 3,
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            color: "white",
            borderRadius: 3,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Avatar
              sx={{
                bgcolor: "rgba(255,255,255,0.2)",
                width: 52,
                height: 52,
              }}
            >
              <PeopleIcon sx={{ fontSize: 30 }} />
            </Avatar>
            <Box>
              <Typography
                variant="h5"
                fontWeight="bold"
                sx={{ lineHeight: 1.2 }}
              >
                සාමාජික / යැපෙන්නන් සෙවීම
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9, mt: 0.5 }}>
                සාමාජික නම, යැපෙන්නාගේ නම හෝ ප්‍රදේශය අනුව පොදු තොරතුරු සෙවීම
              </Typography>
            </Box>
          </Box>
          {hasSearched && !loading && (
            <Box sx={{ mt: 2, display: "flex", gap: 1, flexWrap: "wrap" }}>
              <Chip
                icon={<PeopleIcon />}
                label={`සාමාජිකයින් ${members.length} දෙනෙක් හමුවිය`}
                sx={{
                  bgcolor: "rgba(255,255,255,0.2)",
                  color: "white",
                  fontWeight: "bold",
                  "& .MuiChip-icon": { color: "white" },
                }}
              />
            </Box>
          )}
        </Paper>

        {/* Search Controls */}
        <Paper
          elevation={2}
          sx={{ p: { xs: 2, sm: 2.5 }, mb: 3, borderRadius: 3 }}
        >
          <Grid2 container spacing={2} alignItems="center">
            <Grid2 size={{ xs: 12, md: 5 }}>
              <TextField
                fullWidth
                size="small"
                label="සාමාජික / යැපෙන්නාගේ නම හෝ අංකය"
                placeholder="නමක් හෝ සාමාජික අංකයක් ඇතුළත් කරන්න..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canSearch && !loading) {
                    e.preventDefault()
                    e.target.blur()
                    handleSearchClick()
                  }
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: query ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="clear search"
                        onClick={() => {
                          setQuery("")
                          if (selectedArea !== "all") {
                            executeSearch("", selectedArea)
                          } else {
                            requestSeqRef.current += 1
                            setMembers([])
                            setHasSearched(false)
                            setError("")
                          }
                        }}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />
            </Grid2>

            <Grid2 size={{ xs: 12, sm: 7, md: 4 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="ප්‍රදේශය"
                value={selectedArea}
                onChange={handleAreaChange}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LocationOnIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                }}
              >
                <MenuItem value="all">සියලුම ප්‍රදේශ</MenuItem>
                {areas.map((area) => (
                  <MenuItem key={area} value={area}>
                    {area}
                  </MenuItem>
                ))}
              </TextField>
            </Grid2>

            <Grid2 size={{ xs: 12, sm: 5, md: 3 }}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <Button
                  fullWidth
                  variant="contained"
                  startIcon={<SearchIcon />}
                  onClick={handleSearchClick}
                  disabled={!canSearch || loading}
                  sx={{
                    textTransform: "none",
                    fontWeight: 600,
                    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                  }}
                >
                  සොයන්න
                </Button>
                {(canSearch || hasSearched) && (
                  <Button
                    variant="outlined"
                    onClick={handleReset}
                    disabled={loading}
                    title="පැහැදිලි කරන්න"
                    sx={{ minWidth: 42, px: 1 }}
                  >
                    <RestartAltIcon fontSize="small" />
                  </Button>
                )}
              </Box>
            </Grid2>
          </Grid2>
        </Paper>

        {/* Loading */}
        {loading && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress />
          </Box>
        )}

        {/* Error */}
        {!loading && error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {/* Initial Prompt */}
        {!loading && !error && !hasSearched && (
          <Paper
            variant="outlined"
            sx={{
              p: 4,
              textAlign: "center",
              borderRadius: 3,
              borderStyle: "dashed",
              borderColor: "#cbd5e1",
              bgcolor: "#f8fafc",
            }}
          >
            <SearchIcon sx={{ fontSize: 42, color: "#94a3b8", mb: 1 }} />
            <Typography variant="subtitle1" fontWeight={600} color="text.secondary">
              සෙවීම ආරම්භ කරන්න
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              සාමාජික නම, යැපෙන්නාගේ නම හෝ සාමාජික අංකය ඇතුළත් කර &ldquo;සොයන්න&rdquo; ක්ලික් කරන්න,
              නැතහොත් ප්‍රදේශයක් තෝරන්න.
            </Typography>
          </Paper>
        )}

        {/* No Matches */}
        {!loading && !error && hasSearched && members.length === 0 && (
          <Alert severity="info">
            ඔබගේ සෙවීමට ගැලපෙන සාමාජිකයන් හෝ යැපෙන්නන් හමු නොවීය.
          </Alert>
        )}

        {/* Results Table */}
        {!loading && !error && members.length > 0 && (
          <TableContainer
            component={Paper}
            elevation={2}
            sx={{ borderRadius: 2 }}
          >
            <Table size="small">
              <TableHead>
                <TableRow
                  sx={{
                    background:
                      "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                  }}
                >
                  <TableCell sx={{ color: "white", fontWeight: "bold", width: 95 }}>
                    සා. අංකය
                  </TableCell>
                  <TableCell sx={{ color: "white", fontWeight: "bold", minWidth: 180 }}>
                    සාමාජික නම
                  </TableCell>
                  <TableCell sx={{ color: "white", fontWeight: "bold", minWidth: 140 }}>
                    ප්‍රදේශය
                  </TableCell>
                  <TableCell sx={{ color: "white", fontWeight: "bold", minWidth: 220 }}>
                    යැපෙන්නන්
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {members.map((member) => {
                  const matchedDepSet = new Set(
                    member.matchInfo?.matchingDependentNames || []
                  )
                  const highlightMember =
                    Boolean(member.matchInfo?.memberNameMatches) ||
                    Boolean(member.matchInfo?.memberIdMatches)

                  return (
                    <TableRow key={member.member_id} hover>
                      <TableCell>
                        <Chip
                          size="small"
                          label={`#${member.member_id}`}
                          color={member.matchInfo?.memberIdMatches ? "primary" : "default"}
                          variant={member.matchInfo?.memberIdMatches ? "filled" : "outlined"}
                          sx={{ fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: highlightMember ? 700 : 500,
                              color: highlightMember ? "primary.main" : "text.primary",
                            }}
                          >
                            {member.name}
                          </Typography>
                          {member.isNominal && (
                            <Chip
                              size="small"
                              label="නාමික"
                              color="info"
                              variant="outlined"
                              sx={{ height: 20, fontSize: "0.7rem" }}
                            />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        {member.area ? (
                          <Chip
                            size="small"
                            label={member.area}
                            variant="outlined"
                            sx={{ bgcolor: "#f8fafc" }}
                          />
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        {Array.isArray(member.dependents) && member.dependents.length > 0 ? (
                          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, py: 0.5 }}>
                            {member.dependents.map((dep, idx) => {
                              const isMatched = matchedDepSet.has(dep.name)
                              const label = dep.relationship
                                ? `${dep.name} (${dep.relationship})`
                                : dep.name
                              return (
                                <Chip
                                  key={`${member.member_id}-dep-${idx}`}
                                  size="small"
                                  label={label}
                                  color={isMatched ? "primary" : "default"}
                                  variant={isMatched ? "filled" : "outlined"}
                                  sx={{ fontSize: "0.75rem" }}
                                />
                              )
                            })}
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            -
                          </Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>
    </Layout>
  )
}
