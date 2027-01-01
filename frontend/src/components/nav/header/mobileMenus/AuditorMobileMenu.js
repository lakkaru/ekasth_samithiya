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
  Build as BuildIcon,
  EventAvailable as EventAvailableIcon,
  FactCheck as FactCheckIcon,
} from "@mui/icons-material"

const AUDITOR_MOBILE_CATEGORIES = [
  {
    key: "member",
    label: "සාමාජිකයින්",
    icon: <PeopleIcon fontSize="small" />,
    items: [
      { label: "සාමාජික මුල්‍ය තොරතුරු", path: "/member/fullDetails", icon: <PersonIcon /> },
      { label: "සාමාජික හිඟ ලැයිස්තුව", path: "/member/due-list", icon: <WarningIcon /> },
      { label: "සියලුම සාමාජිකයින්", path: "/member/all-members", icon: <PeopleIcon /> },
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
      { label: "මාසික වාර්තාව", path: "/account/monthly-report", icon: <BarChartIcon /> },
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
  color: "#00796b",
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
  backgroundColor: "rgba(0, 121, 107, 0.06)",
  "&:hover": { backgroundColor: "rgba(0, 121, 107, 0.14)" },
  borderRadius: 1,
  py: 1,
  color: "#444",
}

const AuditorMobileMenu = ({ isAuditor, onMenuItemClick }) => {
  if (!isAuditor) return null

  return (
    <Box sx={{ mb: 3 }}>
      <Typography
        variant="subtitle2"
        sx={{
          textAlign: "center",
          color: "#00796b",
          fontWeight: "bold",
          mb: 1,
          py: 1,
          backgroundColor: "rgba(0, 121, 107, 0.1)",
          borderRadius: 1,
        }}
      >
        විගණක (බැලීමට පමණි)
      </Typography>

      {AUDITOR_MOBILE_CATEGORIES.map((category) => (
        <Box key={category.key}>
          <Typography variant="body2" sx={categoryHeadingSx}>
            {category.icon}
            {category.label}
          </Typography>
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

      <Divider sx={{ my: 2, backgroundColor: "rgba(0, 121, 107, 0.2)" }} />
    </Box>
  )
}

export default AuditorMobileMenu
