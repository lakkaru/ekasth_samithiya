/**
 * Sort items descending by date and group them into `[year, items[]]` entries
 * sorted descending by year (with `"Other"` placed last for invalid/missing dates).
 */
export function groupByYear(items, getDate = (item) => item?.date) {
  if (!Array.isArray(items) || items.length === 0) return []

  const getTimestamp = (item) => {
    const raw = getDate(item)
    if (!raw) return 0
    const ts = new Date(raw).getTime()
    return Number.isNaN(ts) ? 0 : ts
  }

  const sorted = [...items].sort((a, b) => getTimestamp(b) - getTimestamp(a))

  const groups = sorted.reduce((acc, item) => {
    const raw = getDate(item)
    const parsed = raw ? new Date(raw) : null
    const year =
      parsed && !Number.isNaN(parsed.getTime())
        ? String(parsed.getFullYear())
        : "Other"
    if (!acc[year]) acc[year] = []
    acc[year].push(item)
    return acc
  }, {})

  return Object.entries(groups).sort(([a], [b]) => {
    if (a === "Other") return 1
    if (b === "Other") return -1
    return Number(b) - Number(a)
  })
}
