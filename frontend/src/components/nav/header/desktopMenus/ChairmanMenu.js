import React, { useState } from "react"
import { navigate } from "gatsby"
import { Button, Menu, MenuItem, Divider } from "@mui/material"

const CHAIRMAN_MENU_CATEGORIES = [
  {
    key: "member",
    label: "සාමාජිකයින්",
    items: [
      { label: "සාමාජික සම්පූර්ණ විස්තර", path: "/member/fullDetails" },
      { label: "සියලුම සාමාජිකයින්", path: "/member/all-members" },
      { label: "හිඟ / ඉතිරි ලැයිස්තුව", path: "/member/due-list" },
      { label: "සාමාජික අංකයෙන් සෙවීම", path: "/member/search-by-id", dividerBefore: true },
      { label: "නමින් සෙවීම", path: "/member/search-by-name" },
      { label: "ප්‍රදේශයෙන් සෙවීම", path: "/member/search-by-area" },
    ],
  },
  {
    key: "loan",
    label: "ණය",
    items: [
      { label: "සක්‍රීය ණය", path: "/loan/active-loans" },
      { label: "ණය සෙවීම", path: "/loan/search" },
      { label: "ණය අරමුදල් වාර්තාව", path: "/loan/payments-report" },
    ],
  },
  {
    key: "account",
    label: "ගිණුම්",
    items: [
      { label: "මාසික ආදායම්/වියදම් වාර්තාව", path: "/account/monthly-report" },
      { label: "ලදුපත්", path: "/account/receipts", dividerBefore: true },
      { label: "ආදායම් දර්ශනය", path: "/account/view-income" },
      { label: "වියදම් දර්ශනය", path: "/account/view-expenses" },
    ],
  },
  {
    key: "society",
    label: "සමිති කටයුතු",
    items: [
      { label: "මහා සභා පැමිණීම් වාර්තාව", path: "/reports/meetingAttendance" },
      { label: "මහා සභා පැමිණීම (දඩ විස්තර)", path: "/meeting/Attendance" },
      { label: "අවමංගල්‍ය උත්සව පැමිණීම", path: "/funeral/funeralAttendance" },
      { label: "සුසන භූමි / අවමංගල්‍ය කටයුතු පැමිණීම", path: "/funeral/funeralWorkAttendance" },
      { label: "සාමූහික වැඩ පැමිණීම", path: "/commonworks/attendance" },
      { label: "සාමූහික වැඩ ලැයිස්තුව", path: "/commonworks", dividerBefore: true },
      { label: "ද්‍රව්‍ය ආධාර", path: "/funeral/extraDue" },
      { label: "මරණ ප්‍රතිලාභ", path: "/funeral/benefits" },
      { label: "නිලධාරී මණ්ඩලය", path: "/info/officers", dividerBefore: true },
    ],
  },
]

const buttonSx = {
  textTransform: "none",
  backgroundColor: "rgba(255,255,255,0.1)",
  "&:hover": {
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  borderRadius: 3,
  px: 2,
}

const menuPaperSx = {
  mt: 1,
  borderRadius: 2,
  boxShadow: "0 8px 25px rgba(0,0,0,0.15)",
  "& .MuiMenuItem-root": {
    py: 1.5,
    px: 2,
    borderRadius: 1,
    mx: 1,
    my: 0.5,
    "&:hover": {
      backgroundColor: "rgba(102, 126, 234, 0.1)",
    },
  },
}

const MEMBERSHIP_EDIT_ITEMS = [
  { label: "සාමාජිකයෙකු ඇතුලත් කිරීම", path: "/member/add-member" },
  { label: "සාමාජික තොරතුරු යාවත්කාලීන කිරීම", path: "/member/update-member" },
  { label: "විශේෂ සාමාජික තත්ත්ව කළමනාකරණය", path: "/member/special-status-management" },
  { label: "හිඟ මුදල් දැනුම්දීම් ලිපි", path: "/member/due-list?mode=arrears-letters" },
  { label: "යැපෙන්නෙකු වෙත සාමාජිකත්වය මාරු කිරීම", path: "/member/transfer-membership" },
  { label: "නාමික සාමාජිකත්වය නම් කිරීම", path: "/member/nominal-membership" },
]

/**
 * Categorized read-only desktop dropdown menus for the Chairman role (and Secretary with membership editing).
 */
export default function ChairmanMenu({
  isChairman,
  canEditMembership = false,
  canEditExtraDonation = false,
}) {
  const [anchorState, setAnchorState] = useState({ key: null, el: null })

  if (!isChairman) return null

  const handleOpen = (key, event) => {
    setAnchorState({ key, el: event.currentTarget })
  }

  const handleClose = () => {
    setAnchorState({ key: null, el: null })
  }

  const handleNavigate = (path) => {
    navigate(path)
    handleClose()
  }

  return (
    <>
      {canEditExtraDonation && (
        <Button
          color="inherit"
          onClick={() => handleNavigate("/funeral/extraDue")}
          sx={{
            ...buttonSx,
            backgroundColor: "rgba(255,255,255,0.22)",
            border: "1px solid rgba(255,255,255,0.45)",
            fontWeight: 700,
            "&:hover": {
              backgroundColor: "rgba(255,255,255,0.32)",
            },
          }}
        >
          ද්‍රව්‍ය ආධාර
        </Button>
      )}
      {CHAIRMAN_MENU_CATEGORIES.map((category) => (
        <React.Fragment key={category.key}>
          <Button
            color="inherit"
            onClick={(event) => handleOpen(category.key, event)}
            sx={buttonSx}
          >
            {category.label}
          </Button>
          <Menu
            anchorEl={anchorState.key === category.key ? anchorState.el : null}
            open={anchorState.key === category.key && Boolean(anchorState.el)}
            onClose={handleClose}
            PaperProps={{ sx: menuPaperSx }}
          >
            {canEditMembership && category.key === "member" && (
              <>
                {MEMBERSHIP_EDIT_ITEMS.map((item) => (
                  <MenuItem key={item.path} onClick={() => handleNavigate(item.path)}>
                    {item.label}
                  </MenuItem>
                ))}
                <Divider sx={{ my: 1 }} />
              </>
            )}
            {category.items.map((item) => (
              <React.Fragment key={item.path}>
                {item.dividerBefore && <Divider sx={{ my: 1 }} />}
                <MenuItem onClick={() => handleNavigate(item.path)}>
                  {item.label}
                </MenuItem>
              </React.Fragment>
            ))}
          </Menu>
        </React.Fragment>
      ))}

      <Divider
        orientation="vertical"
        flexItem
        sx={{
          bgcolor: "rgba(255,255,255,0.3)",
          mx: 2,
          height: 32,
          alignSelf: "center",
        }}
      />
    </>
  )
}
