import dayjs from "dayjs"

export const LOAN_DATE_FORMAT = "YYYY/MMM/DD"

export const formatLoanDate = (date, fallback = "-") => {
  if (!date) return fallback
  const parsed = dayjs(date)
  return parsed.isValid() ? parsed.format(LOAN_DATE_FORMAT) : fallback
}
