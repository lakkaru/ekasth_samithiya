import React from "react"
import { Box, Typography, Button, Divider } from "@mui/material"
import {
  Person as PersonIcon,
  People as PeopleIcon,
  MonetizationOn as MonetizationOnIcon,
  AccountBalance as AccountBalanceIcon,
  Groups as GroupsIcon,
  Assessment as AssessmentIcon,
  Search as SearchIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Receipt as ReceiptIcon,
  BarChart as BarChartIcon,
  Warning as WarningIcon,
  LocationOn as LocationOnIcon,
  Build as BuildIcon,
  Badge as BadgeIcon,
  EventAvailable as EventAvailableIcon,
  FactCheck as FactCheckIcon,
  PersonAdd as PersonAddIcon,
  Edit as EditIcon,
  SwapHoriz as SwapHorizIcon,
  HowToReg as HowToRegIcon,
  Star as StarIcon,
  MailOutline as MailOutlineIcon,
} from "@mui/icons-material"

const MEMBERSHIP_EDIT_MOBILE_ITEMS = [
  { label: "සාමාජිකයෙකු ඇතුලත් කිරීම", path: "/member/add-member", icon: <PersonAddIcon /> },
  { label: "සාමාජික තොරතුරු යාවත්කාලීන කිරීම", path: "/member/update-member", icon: <EditIcon /> },
  { label: "විශේෂ සාමාජික තත්ත්ව කළමනාකරණය", path: "/member/special-status-management", icon: <StarIcon /> },
  { label: "හිඟ මුදල් දැනුම්දීම් ලිපි", path: "/member/due-list?mode=arrears-letters", icon: <MailOutlineIcon /> },
  { label: "යැපෙන්නෙකු වෙත සාමාජිකත්වය මාරු කිරීම", path: "/member/transfer-membership", icon: <SwapHorizIcon /> },
  { label: "නාමික සාමාජිකත්වය නම් කිරීම", path: "/member/nominal-membership", icon: <HowToRegIcon /> },
]

const CHAIRMAN_MOBILE_CATEGORIES = [
  {
    key: "member",
    label: "සාමාජිකයින්",
    icon: <PeopleIcon fontSize="small" />,
    items: [
      { label: "සාමාජික සම්පූර්ණ විස්තර", path: "/member/fullDetails", icon: <PersonIcon /> },
      { label: "සියලුම සාමාජිකයින්", path: "/member/all-members", icon: <PeopleIcon /> },
      { label: "හිඟ / ඉතිරි ලැයිස්තුව", path: "/member/due-list", icon: <WarningIcon /> },
      { label: "සාමාජික අංකයෙන් සෙවීම", path: "/member/search-by-id", icon: <BadgeIcon /> },
      { label: "නමින් සෙවීම", path: "/member/search-by-name", icon: <SearchIcon /> },
      { label: "ප්‍රදේශයෙන් සෙවීම", path: "/member/search-by-area", icon: <LocationOnIcon /> },
    ],
  },
  {
    key: "loan",
    label: "ණය",
    icon: <MonetizationOnIcon fontSize="small" />,
    items: [
      { label: "සක්‍රීය ණය", path: "/loan/active-loans", icon: <TrendingUpIcon /> },
      { label: "ණය සෙවීම", path: "/loan/search", icon: <SearchIcon /> },
      { label: "ණය අරමුදල් වාර්තාව", path: "/loan/payments-report", icon: <AssessmentIcon /> },
    ],
  },
  {
    key: "account",
    label: "ගිණුම්",
    icon: <AccountBalanceIcon fontSize="small" />,
    items: [
      { label: "මාසික ආදායම්/වියදම් වාර්තාව", path: "/account/monthly-report", icon: <BarChartIcon /> },
      { label: "ලදුපත්", path: "/account/receipts", icon: <ReceiptIcon /> },
      { label: "ආදායම් දර්ශනය", path: "/account/view-income", icon: <TrendingUpIcon /> },
      { label: "වියදම් දර්ශනය", path: "/account/view-expenses", icon: <TrendingDownIcon /> },
    ],
  },
  {
    key: "society",
    label: "සමිති කටයුතු",
    icon: <GroupsIcon fontSize="small" />,
    items: [
      { label: "මහා සභා පැමිණීම් වාර්තාව", path: "/reports/meetingAttendance", icon: <GroupsIcon /> },
      { label: "මහා සභා පැමිණීම (දඩ විස්තර)", path: "/meeting/Attendance", icon: <EventAvailableIcon /> },
      { label: "අවමංගල්‍ය උත්සව පැමිණීම", path: "/funeral/funeralAttendance", icon: <FactCheckIcon /> },
      { label: "සුසන භූමි / අවමංගල්‍ය කටයුතු පැමිණීම", path: "/funeral/funeralWorkAttendance", icon: <FactCheckIcon /> },
      { label: "සාමූහික වැඩ පැමිණීම", path: "/commonworks/attendance", icon: <EventAvailableIcon /> },
      { label: "සාමූහික වැඩ ලැයිස්තුව", path: "/commonworks", icon: <BuildIcon /> },
      { label: "ද්‍රව්‍ය ආධාර", path: "/funeral/extraDue", icon: <WarningIcon /> },
      { label: "මරණ ප්‍රතිලාභ", path: "/funeral/benefits", icon: <ReceiptIcon /> },
      { label: "නිලධාරී මණ්ඩලය", path: "/info/officers", icon: <PeopleIcon /> },
    ],
  },
]

const categoryHeadingSx = {
  color: "#e91e63",
  fontSize: "0.875rem",
  fontWeight: "bold",
  mb: 1,
  mt: 2,
  ml: 1,
  display: "flex",
  alignItems: "center",
  gap: 0.5,
}

const subItemButtonSx = {
  textTransform: "none",
  width: "100%",
  paddingLeft: "40px",
  mb: 0.5,
  justifyContent: "flex-start",
  backgroundColor: "rgba(233, 30, 99, 0.06)",
  "&:hover": { backgroundColor: "rgba(233, 30, 99, 0.14)" },
  borderRadius: 1,
  py: 1,
  color: "#444",
}

/**
 * Categorized read-only mobile drawer menus for the Chairman role.
 */
export default function ChairmanMobileMenu({
  isChairman,
  onMenuItemClick,
  sectionTitle = "සභාපති",
  accentColor = "#e91e63",
  canEditMembership = false,
  canEditExtraDonation = false,
}) {
  if (!isChairman) return null

  return (
    <Box sx={{ mb: 3 }}>
      <Typography
        variant="subtitle2"
        sx={{
          textAlign: "center",
          color: accentColor,
          fontWeight: "bold",
          mb: 1,
          py: 1,
          backgroundColor: "rgba(233, 30, 99, 0.1)",
          borderRadius: 1,
        }}
      >
        {sectionTitle}
      </Typography>

      {canEditExtraDonation && (
        <Button
          color="inherit"
          onClick={() => onMenuItemClick("/funeral/extraDue")}
          startIcon={<WarningIcon />}
          sx={{
            textTransform: "none",
            width: "100%",
            mb: 1,
            justifyContent: "flex-start",
            fontWeight: 700,
            backgroundColor: "rgba(233, 30, 99, 0.14)",
            border: "1px solid rgba(233, 30, 99, 0.35)",
            "&:hover": { backgroundColor: "rgba(233, 30, 99, 0.22)" },
            borderRadius: 2,
            py: 1.25,
            color: "#880e4f",
          }}
        >
          ද්‍රව්‍ය ආධාර (අවමංගල්‍ය)
        </Button>
      )}

      {CHAIRMAN_MOBILE_CATEGORIES.map((category) => (
        <Box key={category.key}>
          <Typography variant="body2" sx={{ ...categoryHeadingSx, color: accentColor }}>
            {category.icon}
            {category.label}
          </Typography>
          {canEditMembership && category.key === "member" && (
            <>
              {MEMBERSHIP_EDIT_MOBILE_ITEMS.map((item) => (
                <Button
                  key={item.path}
                  color="inherit"
                  onClick={() => onMenuItemClick(item.path)}
                  startIcon={item.icon}
                  sx={subItemButtonSx}
                >
                  {item.label}
                </Button>
              ))}
              <Divider sx={{ my: 0.75, mx: 2 }} />
            </>
          )}
          {category.items.map((item) => (
            <Button
              key={item.path}
              color="inherit"
              onClick={() => onMenuItemClick(item.path)}
              startIcon={item.icon}
              sx={subItemButtonSx}
            >
              {item.label}
            </Button>
          ))}
        </Box>
      ))}

      <Divider sx={{ my: 2, backgroundColor: "rgba(233, 30, 99, 0.2)" }} />
    </Box>
  )
}
