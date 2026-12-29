import dayjs from "dayjs"

export const SPOUSE_RELATIONSHIPS = ["බිරිඳ", "සැමියා"]

export const calculateAge = (birthday, referenceDate = new Date()) => {
  if (!birthday) return null
  const birth = dayjs(birthday)
  if (!birth.isValid()) return null
  const ref = dayjs(referenceDate)
  let age = ref.year() - birth.year()
  const monthDiff = ref.month() - birth.month()
  if (monthDiff < 0 || (monthDiff === 0 && ref.date() < birth.date())) {
    age--
  }
  return age
}

export const getRepresentativeEligibility = (dependents = [], referenceDate = new Date()) => {
  const livingSpouseIndices = []
  const ageEligibleIndices = []

  dependents.forEach((dep, idx) => {
    if (!dep || dep.dateOfDeath) return
    if (SPOUSE_RELATIONSHIPS.includes(dep.relationship)) {
      livingSpouseIndices.push(idx)
    }
    const age = calculateAge(dep.birthday, referenceDate)
    if (age !== null && age >= 18 && age <= 70) {
      ageEligibleIndices.push(idx)
    }
  })

  if (livingSpouseIndices.length > 0) {
    return { mode: "spouse", eligibleIndices: livingSpouseIndices }
  }
  if (ageEligibleIndices.length > 0) {
    return { mode: "age-18-70", eligibleIndices: ageEligibleIndices }
  }
  return { mode: "none", eligibleIndices: [] }
}

export const getEffectiveRepresentativeIndex = (dependents = [], referenceDate = new Date()) => {
  if (!Array.isArray(dependents) || dependents.length === 0) return -1
  const eligibility = getRepresentativeEligibility(dependents, referenceDate)
  const explicitIdx = dependents.findIndex(
    (d) => Boolean(d?.isRepresentative) && !d?.dateOfDeath
  )

  if (eligibility.mode === "spouse") {
    if (explicitIdx !== -1 && eligibility.eligibleIndices.includes(explicitIdx)) {
      return explicitIdx
    }
    return eligibility.eligibleIndices[0] ?? -1
  }

  return explicitIdx
}
