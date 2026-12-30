import api from "./api"

export const EXEMPTION_STATUS_OPTIONS = [
  { value: "free", label: "නිදහස් (free)", shortLabel: "නිදහස්" },
  { value: "attendance-free", label: "පැමිණීමෙන් නිදහස් (attendance-free)", shortLabel: "පැ.නිදහස්" },
  { value: "paid-free", label: "මුදල් ගෙවීම මගින් නිදහස් වූ (paid-free)", shortLabel: "මු.නිදහස්" },
  { value: "funeral-free", label: "අවමංගල්‍ය වැඩවලින් නිදහස් (funeral-free)", shortLabel: "අව.නිදහස්" },
]

export const OFFICER_ADMIN_FIELD_MAP = {
  chairman: "chairman",
  "vice-chairman": "viceChairman",
  secretary: "secretary",
  "vice-secretary": "viceSecretary",
  treasurer: "treasurer",
  "loan-treasurer": "loanTreasurer",
  auditor: "auditor",
  "speaker-handler": "speakerHandler",
  "cemetery-inspector": "cemeteryInspector",
  "store-keeper": "storeKeeper",
}

export const OFFICER_EXEMPTION_OPTIONS = [
  { value: "chairman", label: "සභාපති (chairman)", shortLabel: "සභාපති" },
  { value: "vice-chairman", label: "උප සභාපති (vice-chairman)", shortLabel: "උප සභාපති" },
  { value: "secretary", label: "ලේකම් (secretary)", shortLabel: "ලේකම්" },
  { value: "vice-secretary", label: "උප ලේකම් (vice-secretary)", shortLabel: "උප ලේකම්" },
  { value: "treasurer", label: "භාණ්ඩාගාරික (treasurer)", shortLabel: "භාණ්ඩාගාරික" },
  { value: "loan-treasurer", label: "ණය භාණ්ඩාගාරික (loan-treasurer)", shortLabel: "ණය භාණ්ඩාගාරික" },
  { value: "auditor", label: "විගණක(auditor)", shortLabel: "විගණකරු" },
  { value: "speaker-handler", label: "ශබ්ද විකාශන භාරකරු (speaker-handler)", shortLabel: "ශබ්ද විකාශන භාරකරු" },
  { value: "cemetery-inspector", label: "සුසන භුමි කටයුතු පරීක්ෂක (cemetery-inspector)", shortLabel: "සුසන භුමි කටයුතු පරීක්ෂක" },
  { value: "store-keeper", label: "ගබඩා භාරකරු (store-keeper)", shortLabel: "ගබඩා භාරකරු" },
  { value: "area-admin", label: "කාරක සභික / ප්‍රදේශ නියෝජිත (area-admin)", shortLabel: "කාරක සභික" },
  { value: "area-helper", label: "ප්‍රදේශ නියෝජිත සහායක (area-helper)", shortLabel: "සහායක" },
]

export const EXEMPTION_STATUS_LABELS = [
  ...EXEMPTION_STATUS_OPTIONS,
  ...OFFICER_EXEMPTION_OPTIONS,
  { value: "area-admin-helpers", label: "කාරක සභික හා සහායකයින් (area-admin-helpers)" },
].reduce((acc, opt) => {
  acc[opt.value] = opt.label
  return acc
}, {})

export const DEFAULT_EXEMPTION_SETTINGS = {
  membershipExemptStatuses: ["free", "paid-free"],
  meetingExemptStatuses: ["free", "attendance-free", "paid-free"],
  commonWorkExemptStatuses: [
    "free",
    "attendance-free",
    "paid-free",
    "chairman",
    "vice-chairman",
    "secretary",
    "vice-secretary",
    "treasurer",
    "loan-treasurer",
    "auditor",
  ],
  funeralAssignmentExemptStatuses: [
    "free",
    "funeral-free",
    "attendance-free",
    "paid-free",
    "chairman",
    "vice-chairman",
    "secretary",
    "vice-secretary",
    "treasurer",
    "loan-treasurer",
    "auditor",
    "speaker-handler",
    "cemetery-inspector",
    "store-keeper",
    "area-admin",
    "area-helper",
  ],
  funeralAttendanceExemptStatuses: [
    "free",
    "attendance-free",
    "paid-free",
    "chairman",
    "vice-chairman",
    "secretary",
    "vice-secretary",
    "treasurer",
    "loan-treasurer",
    "auditor",
  ],
  collectionExemptStatuses: [
    "free",
    "paid-free",
    "attendance-free",
    "chairman",
    "vice-chairman",
    "secretary",
    "vice-secretary",
    "treasurer",
    "loan-treasurer",
    "area-admin",
  ],
  extraDonationExemptStatuses: [
    "free",
    "paid-free",
    "attendance-free",
  ],
}

let cachedExemptions = null
let cachedAt = 0
const CACHE_MS = 2 * 60 * 1000

export function clearExemptionSettingsCache() {
  cachedExemptions = null
  cachedAt = 0
}

export async function fetchExemptionSettings(forceRefresh = false) {
  if (!forceRefresh && cachedExemptions && Date.now() - cachedAt < CACHE_MS) {
    return cachedExemptions
  }

  try {
    const response = await api.get("/system-settings/exemptions")
    if (response.data?.success && response.data?.exemptionSettings) {
      cachedExemptions = {
        ...DEFAULT_EXEMPTION_SETTINGS,
        ...response.data.exemptionSettings,
      }
      cachedAt = Date.now()
      return cachedExemptions
    }
  } catch (error) {
    console.warn("Failed to fetch exemption settings, using defaults:", error?.message)
  }

  return { ...DEFAULT_EXEMPTION_SETTINGS }
}
