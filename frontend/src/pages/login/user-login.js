import React, { useState, useRef } from "react"
import Layout from "../../components/layout"
import { Box, Button, TextField, Alert, Typography } from "@mui/material"
import DownloadIcon from '@mui/icons-material/Download';
import { navigate } from "gatsby"
import api from '../../utils/api'

export default function UserLogin() {
  const [member_id, setMember_id] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("ඔබගේ තොරතුරු ඇතුල් කරන්න.") // Default message
  const [alertSeverity, setAlertSeverity] = useState("info")
  const [isLoading, setIsLoading] = useState(false) // Loading state for button
  const [isAutofilled, setIsAutofilled] = useState(false)
  const memberIdRef = useRef(null)
  const passwordRef = useRef(null)

  // Function to handle login
  const getAuthentication = async (e) => {
    if (e) {
      e.preventDefault()
    }

    const effectiveMemberId = String(
      member_id || memberIdRef.current?.value || ""
    ).trim()
    const effectivePassword = password || passwordRef.current?.value || ""
    
    if (effectiveMemberId === "" || !effectivePassword) {
      setError("කරුණාකර සාමාජික අංකය සහ මුරපදය ඇතුළත් කරන්න.")
      setAlertSeverity("error")
      return
    }
    
    const credentials = {
      member_id: effectiveMemberId,
      password: effectivePassword,
    }
    setIsLoading(true) // Show loading indicator
    setError("") // Clear any existing errors

    try {
      const response = await api.post(`/auth/login`, credentials)
      
      // Store the token
      localStorage.setItem("authToken", response.data.token)
      
      // Check if user is super admin and redirect accordingly
      const userRoles = response.data.roles || []
      const userType = response.data.userType
      
      console.log("Login successful:", { userType, userRoles, fullResponse: response.data }) // Debug log
      
      setIsLoading(false) // Hide loading indicator on success
      
      // Dispatch events to clear previous user data and trigger re-authentication
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent('userLoggedOut')) // Clear any cached data first
        // Trigger new authentication after a small delay
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('userLoggedIn'))
        }, 50)
      }
      
      // Immediate redirect without delay
      setTimeout(() => {
        if (userType === 'admin' && userRoles.includes('super-admin')) {
          console.log("Redirecting to admin dashboard") // Debug log
          if (typeof window !== "undefined") {
            window.location.href = "/admin/dashboard"
          }
        } else {
          console.log("Redirecting to member home") // Debug log
          if (typeof window !== "undefined") {
            window.location.href = "/member/home"
          }
        }
      }, 200) // Small delay to allow event processing
      
    } catch (error) {
      setIsLoading(false) // Hide loading indicator on error
      setAlertSeverity("error")
      console.error("Login error:", error)
      
      if (error.response) {
        console.error("Error response:", error.response.data)
        const serverMsg = error.response.data?.message
        setError(
          !serverMsg || serverMsg === "User not found"
            ? "සාමාජික අංකය හෝ මුරපදය වැරදියි."
            : serverMsg
        )
      } else {
        setError("සේවාදායකය සමඟ සම්බන්ධ වීමට නොහැකි විය. කරුණාකර නැවත උත්සාහ කරන්න.")
      }
    }
  }

  // Disable login button until both fields are filled (or browser autofill is detected)
  const isFormValid =
    (String(member_id).trim() !== "" && Boolean(password)) || isAutofilled

  const handleAutoFill = (e) => {
    if (e.animationName === "mui-auto-fill") {
      setIsAutofilled(true)
      const domMemberId = memberIdRef.current?.value
      const domPassword = passwordRef.current?.value
      if (domMemberId && !member_id) setMember_id(domMemberId)
      if (domPassword && !password) setPassword(domPassword)
    }
  }

  // Clear password on focus after error and reset alert when user edits inputs
  const handleFocus = e => {
    if (alertSeverity === "error" && e.target.name === "password") {
      setPassword("")
    }
  }

  const handleFieldChange = (setter) => (e) => {
    setter(e.target.value)
    setIsAutofilled(false)
    if (alertSeverity === "error") {
      setAlertSeverity("info")
      setError("ඔබගේ තොරතුරු ඇතුල් කරන්න.")
    }
  }

  return (
    <Layout>
      <Box sx={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', background: 'linear-gradient(135deg, #e0eafc 0%, #cfdef3 100%)' }}>
        <Box sx={{ width: { xs: '95%', sm: 400 }, mx: 'auto', mt: { xs: 6, sm: 12 } }}>
          <Box sx={{ boxShadow: 6, borderRadius: 4, bgcolor: 'white', p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Box sx={{ mb: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Box sx={{ bgcolor: '#1976d2', borderRadius: '50%', width: 64, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 1 }}>
                <DownloadIcon sx={{ color: 'white', fontSize: 36 }} />
              </Box>
              <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#1976d2', mb: 1 }}>
                පරිශීලක පිවිසුම
              </Typography>
              {/* <Typography variant="body2" sx={{ color: '#666', mb: 1 }}>
                ඔබගේ සාමාජික අංකය සහ මුරපදය ඇතුල් කරන්න
              </Typography> */}
            </Box>
            {error && (
              <Box sx={{ width: '100%', mb: 2 }}>
                <Alert severity={alertSeverity} sx={{ fontSize: '0.95em', borderRadius: 2 }}>
                  {error}
                </Alert>
              </Box>
            )}
            <Box component="form" onSubmit={getAuthentication} sx={{ width: '100%' }}>
              <TextField
                id="outlined-member-id"
                label="සාමාජික අංකය"
                variant="outlined"
                type="number"
                name="member_id"
                autoComplete="username"
                inputRef={memberIdRef}
                value={member_id}
                onChange={handleFieldChange(setMember_id)}
                onFocus={handleFocus}
                onWheel={(e) => e.target.blur()}
                fullWidth
                sx={{ mb: 2, borderRadius: 2 }}
                InputLabelProps={{ shrink: true }}
                inputProps={{ onAnimationStart: handleAutoFill }}
                InputProps={{ sx: { fontSize: '1.1em', borderRadius: 2, overflow: 'hidden' } }}
              />
              <TextField
                id="outlined-password"
                label="මුරපදය"
                variant="outlined"
                type="password"
                name="password"
                autoComplete="current-password"
                inputRef={passwordRef}
                value={password}
                onChange={handleFieldChange(setPassword)}
                onFocus={handleFocus}
                fullWidth
                sx={{ mb: 3, borderRadius: 2 }}
                InputLabelProps={{ shrink: true }}
                inputProps={{ onAnimationStart: handleAutoFill }}
                InputProps={{ sx: { fontSize: '1.1em', borderRadius: 2, overflow: 'hidden' } }}
              />
              <Button
                type="submit"
                color="primary"
                variant="contained"
                disabled={!isFormValid || isLoading}
                fullWidth
                sx={{ py: 1.5, fontWeight: 'bold', fontSize: '1.1em', borderRadius: 2, boxShadow: 2, background: 'linear-gradient(135deg, #1976d2 0%, #388eea 100%)' }}
              >
                {isLoading ? "පිවිසෙමින්..." : "පිවිසෙන්න"}
              </Button>
            </Box>
          </Box>
        </Box>
      </Box>
    </Layout>
  )
}
