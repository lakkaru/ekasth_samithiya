import React from 'react'
import {
  Box,
  Typography,
  Chip,
  Avatar,
  Paper,
} from "@mui/material"
import { getOfficerRoleBadges } from "../../../utils/officerRoleLabels"

export default function WelcomeMessage({
  memberName = "සාමාජික",
  memberId = "00",
  isAuthenticated = false,
  roles = [],
}) {
  const roleBadges = getOfficerRoleBadges(roles)
  return (
    <Paper
        elevation={2}
        sx={{
          width: "100%",
          background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
          borderRadius: 0,
        }}
      >
        <Box
          sx={{
            width: "100%",
            maxWidth: "var(--size-content)",
            mx: "auto",
            px: { xs: 1.5, sm: 2, md: 3 },
            py: 1,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            minHeight: 48,
          }}
        >
        {isAuthenticated && (
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, minWidth: 0 }}>
            <Avatar sx={{ width: 28, height: 28, bgcolor: '#667eea', fontSize: '0.75rem', flexShrink: 0 }}>
              {(memberName || "").charAt(0).toUpperCase()}
            </Avatar>
            <Typography 
              variant="body2" 
              sx={{ 
                fontWeight: 'bold', 
                color: '#333',
                lineHeight: 1.2
              }}
            >
              ආයුබෝවන්, {memberName} <span style={{ color: '#666', fontSize: '0.75rem', fontWeight: 'normal' }}>#{memberId}</span>
            </Typography>
            {roleBadges.map((badge) => (
              <Chip
                key={badge.key}
                label={badge.label}
                size="small"
                sx={{
                  height: 22,
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  color: badge.color,
                  bgcolor: `${badge.color}18`,
                  border: `1px solid ${badge.color}55`,
                }}
              />
            ))}
          </Box>
        )}
        {!isAuthenticated && (
          <Typography variant="body2" color="textSecondary">
            කරුණාකර පිවිසෙන්න
          </Typography>
        )}
        <Chip 
          label={`${new Date().toLocaleDateString('si-LK', { 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
          })}`}
          size="small"
          sx={{
            backgroundColor: 'rgba(102, 126, 234, 0.1)',
            color: '#667eea',
            fontWeight: 'bold'
          }}
        />
        </Box>
      </Paper>
  )
}
