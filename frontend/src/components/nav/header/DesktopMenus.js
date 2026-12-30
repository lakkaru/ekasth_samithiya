import React, { useState } from "react"
import { navigate } from "gatsby"
import { Box, Button, Divider } from "@mui/material"
import { Person as PersonIcon } from "@mui/icons-material"

// Import role-specific menu components
import ViceSecretaryMenu from "./desktopMenus/ViceSecretaryMenu"
import TreasurerMenu from "./desktopMenus/TreasurerMenu"
import UserAccountMenu from "./desktopMenus/UserAccountMenu"
import LoanMenu from "./desktopMenus/LoanMenu"
import ChairmanMenu from "./desktopMenus/ChairmanMenu"
import AuditorMenu from "./desktopMenus/AuditorMenu"
import SuperAdminMenu from "./desktopMenus/SuperAdminMenu"
import InformationMenu from "./desktopMenus/InformationMenu"

export default function DesktopButtons({
  isAuthenticated,
  roles,
  memberName,
  memberId,
  hasLoan,
  handleLogout
}) {
  const isViceSecretary = roles.includes("vice-secretary")
  const isLoanTreasurer = roles.includes("loan-treasurer")
  const isTreasurer = roles.includes("treasurer")
  const isChairman = roles.includes("chairman")
  const isViceChairman = roles.includes("vice-chairman")
  const isSecretary = roles.includes("secretary")
  const isAuditor = roles.includes("auditor")
  const isSuperAdmin = roles.includes("super-admin")
  const hasLoanAccess = isLoanTreasurer || isTreasurer

  return (
    <Box
      sx={{
        display: { xs: "none", lg: "flex" },
        alignItems: "center",
        justifyContent: "flex-end",
        flexWrap: "wrap",
        gap: { lg: 0.75, xl: 1 },
        minWidth: 0,
        "& .MuiButton-root": {
          whiteSpace: "nowrap",
          flexShrink: 0,
          borderRadius: 3,
          px: { lg: 1.25, xl: 1.75 },
          py: 0.6,
          fontSize: { lg: "0.85rem", xl: "0.9rem" },
          minWidth: "auto",
        },
        "& .MuiDivider-vertical": {
          mx: { lg: 0.75, xl: 1.5 },
        },
      }}
    >
      {isAuthenticated && (
        <>
          {/* Read-only Society Info Menus for Super Admin */}
          <ChairmanMenu isChairman={isSuperAdmin && !isChairman && !isSecretary && !isViceChairman} />

          {/* For Super Admin, show Information Menu before Admin Panel */}
          {isSuperAdmin && (
            <InformationMenu isAuthenticated={isAuthenticated} />
          )}

          {/* Super Admin Menu */}
          <SuperAdminMenu isSuperAdmin={isSuperAdmin} handleLogout={handleLogout} />

          {/* Vice Secretary Menu */}
          <ViceSecretaryMenu isViceSecretary={isViceSecretary} />

          {/* Loan Access Menu */}
          <LoanMenu 
            hasLoanAccess={hasLoanAccess} 
            isLoanTreasurer={isLoanTreasurer}
            isTreasurer={isTreasurer}
          />

          {/* Chairman / Vice Chairman / Secretary Menu */}
          <ChairmanMenu
            isChairman={isChairman || isViceChairman || isSecretary}
            canEditMembership={isSecretary}
            canEditExtraDonation={isViceChairman}
          />

          {/* Treasurer Menu */}
          <TreasurerMenu isTreasurer={isTreasurer} />

          {/* Auditor Menu */}
          <AuditorMenu isAuditor={isAuditor} />

          {/* Information Menu - visible to all non-super-admin authenticated members */}
          {!isSuperAdmin && (
            <InformationMenu isAuthenticated={isAuthenticated} />
          )}

          {/* User Account Menu - Hide for super admin */}
          {!isSuperAdmin && (
            <UserAccountMenu 
              memberName={memberName}
              hasLoan={hasLoan}
              handleLogout={handleLogout}
            />
          )}
        </>
      )}
      {!isAuthenticated && (
        <Button
          color="inherit"
          onClick={() => navigate("/login/user-login")}
          startIcon={<PersonIcon />}
          sx={{
            textTransform: "none",
            backgroundColor: "rgba(255,255,255,0.1)",
            "&:hover": {
              backgroundColor: "rgba(255,255,255,0.2)",
            },
            borderRadius: 3,
            px: 3,
          }}
        >
          ප්‍රවේශය
        </Button>
      )}
    </Box>
  )
}
