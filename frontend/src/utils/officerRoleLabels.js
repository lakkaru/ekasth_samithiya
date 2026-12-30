export const OFFICER_ROLE_META = {
  "super-admin": { label: "ප්‍රධාන පරිපාලක", color: "#4338ca" },
  chairman: { label: "සභාපති", color: "#1976d2" },
  "vice-chairman": { label: "උප සභාපති", color: "#7b1fa2" },
  secretary: { label: "ලේකම්", color: "#2e7d32" },
  "vice-secretary": { label: "උප ලේකම්", color: "#5d4037" },
  treasurer: { label: "භාණ්ඩාගාරික", color: "#e65100" },
  "loan-treasurer": { label: "ණය භාණ්ඩාගාරික", color: "#c2185b" },
  auditor: { label: "විගණක", color: "#00796b" },
  "speaker-handler": { label: "ශබ්ද විකාශන භාරකරු", color: "#455a64" },
  "cemetery-inspector": { label: "සුසන භුමි කටයුතු පරීක්ෂක", color: "#6a1b9a" },
  "store-keeper": { label: "ගබඩා භාරකරු", color: "#0277bd" },
  "adjudication-panel": { label: "විනිශ්චය මණ්ඩලය", color: "#6d28d9" },
  "area-admin": { label: "කාරක සභික", color: "#d84315" },
  "area-helper": { label: "ප්‍රදේශ සහායක", color: "#795548" },
}

const ROLE_ORDER = Object.keys(OFFICER_ROLE_META)

export function getOfficerRoleBadges(roles = []) {
  if (!Array.isArray(roles) || roles.length === 0) return []
  const roleSet = new Set(roles)
  return ROLE_ORDER.filter((key) => roleSet.has(key)).map((key) => ({
    key,
    ...OFFICER_ROLE_META[key],
  }))
}
