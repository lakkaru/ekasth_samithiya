import api from "./api"

export const EXEMPTION_STATUS_OPTIONS = [
  { value: "free", label: "නිදහස් (free)", shortLabel: "නිදහස්" },
  { value: "attendance-free", label: "පැමිණීමෙන් නිදහස් (attendance-free)", shortLabel: "පැ.නිදහස්" },
  { value: "paid-free", label: "මුදල් ගෙවීම මගින් නිදහස් වූ (paid-free)", shortLabel: "මු.නිදහස්" },
  { value: "funeral-free", label: "අවමංගල්‍ය වැඩවලින් නිදහස් (funeral-free)", shortLabel: "අව.නිදහස්" },
]

export const EXEMPTION_STATUS_LABELS = EXEMPTION_STATUS_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt.label
  return acc
}, {})

export const DEFAULT_EXEMPTION_SETTINGS = {
  meetingExemptStatuses: ["free", "attendance-free", "paid-free"],
  commonWorkExemptStatuses: ["free", "attendance-free", "paid-free"],
  funeralAssignmentExemptStatuses: ["free", "funeral-free", "attendance-free", "paid-free"],
  funeralAttendanceExemptStatuses: ["free", "attendance-free", "paid-free"],
  collectionExemptStatuses: ["free", "paid-free", "attendance-free"],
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
