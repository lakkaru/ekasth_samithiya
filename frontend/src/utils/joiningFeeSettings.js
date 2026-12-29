import api from "./api"

export const DEFAULT_JOINING_FEE_SETTINGS = {
  NEW_MEMBERSHIP_CATEGORY_1: {
    annualMultiplier: 10,
    benefitWaitingMonths: 3,
  },
  NEW_MEMBERSHIP_CATEGORY_2: {
    baseMonthlyMultiplier: 10,
    gracePeriodMonths: 3,
    lateMonthlyMultiplier: 5,
    maxEligibilityMonths: 12,
    benefitWaitingMonths: 0,
  },
  NEW_MEMBERSHIP_CATEGORY_3: {
    baseAnnualMultiplier: 10,
    gracePeriodMonths: 3,
    lateMonthlyMultiplier: 5,
    benefitWaitingMonths: 3,
  },
}

export const JOINING_FEE_SETTING_ORDER = [
  "NEW_MEMBERSHIP_CATEGORY_1",
  "NEW_MEMBERSHIP_CATEGORY_2",
  "NEW_MEMBERSHIP_CATEGORY_3",
]

export const JOINING_FEE_FIELD_LABELS = {
  NEW_MEMBERSHIP_CATEGORY_1: [
    { key: "annualMultiplier", label: "වාර්ෂික සාමාජික ගාස්තු ගුණකය (ගුණය)" },
    { key: "benefitWaitingMonths", label: "වරප්‍රසාද හිමිවීමට ගතවන කාලය (මාස)" },
  ],
  NEW_MEMBERSHIP_CATEGORY_2: [
    { key: "baseMonthlyMultiplier", label: "මූලික මාසික ගාස්තු ගුණකය (ගුණය)" },
    { key: "gracePeriodMonths", label: "සහන කාලය (මහා සභා වාර / මාස)" },
    { key: "lateMonthlyMultiplier", label: "ප්‍රමාද සෑම මසකටම මාසික ගාස්තු ගුණකය" },
    { key: "maxEligibilityMonths", label: "උපරිම සුදුසුකම් කාලසීමාව (මාස)" },
    { key: "benefitWaitingMonths", label: "වරප්‍රසාද හිමිවීමට ගතවන කාලය (මාස)" },
  ],
  NEW_MEMBERSHIP_CATEGORY_3: [
    { key: "baseAnnualMultiplier", label: "මූලික වාර්ෂික ගාස්තු ගුණකය (ගුණය)" },
    { key: "gracePeriodMonths", label: "සහන කාලය (මාස)" },
    { key: "lateMonthlyMultiplier", label: "ප්‍රමාද සෑම මසකටම මාසික ගාස්තු ගුණකය" },
    { key: "benefitWaitingMonths", label: "වරප්‍රසාද හිමිවීමට ගතවන කාලය (මාස)" },
  ],
}

export const MEMBERSHIP_CATEGORY_INFO = {
  "category-1": {
    value: "category-1",
    settingName: "NEW_MEMBERSHIP_CATEGORY_1",
    title: "නව සාමාජිකත්ව කාණ්ඩය 01 — සාමාන්‍ය නව සාමාජිකත්වය",
    summary:
      "වර්තමාන වාර්ෂික සාමාජික ගාස්තුව මෙන් 10 ගුණයක ඇතුලත් වීමේ ගාස්තුවක් අය කෙරේ. සාමාජිකත්වය ලබා නියමිත පොරොත්තු කාලය (මාස 3) ගතවන තුරු සාමාජික වරප්‍රසාද හිමි නොවේ.",
  },
  "category-2": {
    value: "category-2",
    settingName: "NEW_MEMBERSHIP_CATEGORY_2",
    title: "නව සාමාජිකත්ව කාණ්ඩය 02 — සාමාජික පවුල් නාමලේඛනයෙන් විවාහ වී ඉල්ලුම් කිරීම",
    summary:
      "කලත්‍රයා බලප්‍රදේශයේ පදිංචියට පැමිණි / විවාහ වූ දිනයේ සිට මහා සභාවාර 3 ක් ඇතුළත නම් වර්තමාන සාමාජික ගාස්තුව මෙන් 10 ගුණයක් ද, මාස 3 ඉක්මවූ පසුව එළඹෙන සෑම මසකට, වර්තමාන මාසික සාමාජික ගාස්තුව මෙන් 5 ගුණයක් බැගින් ද ගෙවිය යුතුය. වසරකට (මාස 12) පසු මෙම කාණ්ඩයෙන් ඉල්ලුම් කළ නොහැක. ගෙවූ දින සිට වරප්‍රසාද හිමිවේ.",
  },
  "category-3": {
    value: "category-3",
    settingName: "NEW_MEMBERSHIP_CATEGORY_3",
    title: "නව සාමාජිකත්ව කාණ්ඩය 03 — පිට ප්‍රදේශයකින් පැමිණ පදිංචි වීම",
    summary:
      "බලප්‍රදේශයේ පදිංචි වී මාස 3 ක් ඇතුළත නම් වර්තමාන වාර්ෂික සාමාජික ගාස්තුව මෙන් 10 ගුණයක් ද, බල ප්‍රදේශය තුල පදිංචි වී මාස 03 ක් ඉක්මවූ පසුව එළඹෙන සෑම මසකට, වර්තමාන මාසික සාමාජික ගාස්තුව මෙන් 5 ගුණයක් ද බැගින් ද ඇතුලත් වීමේ ගාස්තුවක් ගෙවිය යුතු වේ.",
  },
}

let cachedJoiningFeeSettings = null

export const clearJoiningFeeSettingsCache = () => {
  cachedJoiningFeeSettings = null
}

export const fetchJoiningFeeSettings = async (forceRefresh = false) => {
  if (cachedJoiningFeeSettings && !forceRefresh) {
    return cachedJoiningFeeSettings
  }
  try {
    const response = await api.get(`${process.env.GATSBY_API_BASE_URL}/system-settings/joining-fees`)
    if (response.data?.success && response.data.joiningFeeSettings) {
      cachedJoiningFeeSettings = response.data.joiningFeeSettings
      return cachedJoiningFeeSettings
    }
  } catch (error) {
    console.warn("Could not load joining fee settings, using defaults:", error)
  }
  return {
    monthlyMembershipRate: 300,
    annualMembershipRate: 3600,
    categories: {
      "category-1": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1 },
      "category-2": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2 },
      "category-3": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3 },
    },
  }
}

export const formatJoiningFeeSettingSummary = (settingName, value, monthlyRate = 300) => {
  const cfg = {
    ...(DEFAULT_JOINING_FEE_SETTINGS[settingName] || {}),
    ...(value && typeof value === "object" ? value : {}),
  }
  const annualRate = monthlyRate * 12
  if (settingName === "NEW_MEMBERSHIP_CATEGORY_1") {
    const baseFee = annualRate * Number(cfg.annualMultiplier || 0)
    return [
      `වාර්ෂික ගාස්තුව × ${cfg.annualMultiplier} = රු. ${baseFee.toLocaleString()}`,
      `වරප්‍රසාද පොරොත්තු කාලය: ${Number(cfg.benefitWaitingMonths) === 0 ? "නැත (ගෙවූ දින සිට)" : `මාස ${cfg.benefitWaitingMonths}`}`,
    ]
  }
  if (settingName === "NEW_MEMBERSHIP_CATEGORY_2") {
    const baseFee = monthlyRate * Number(cfg.baseMonthlyMultiplier || 0)
    const lateFee = monthlyRate * Number(cfg.lateMonthlyMultiplier || 0)
    return [
      `මූලික ගාස්තුව: මාසික × ${cfg.baseMonthlyMultiplier} (රු. ${baseFee.toLocaleString()})`,
      `මාස/සභාවාර ${cfg.gracePeriodMonths} ඉක්මවූ පසු: +මාසික × ${cfg.lateMonthlyMultiplier} (රු. ${lateFee.toLocaleString()} / මසකට)`,
      `උපරිම සීමාව: මාස ${cfg.maxEligibilityMonths} | වරප්‍රසාද: ${Number(cfg.benefitWaitingMonths) === 0 ? "ගෙවූ දින සිට" : `මාස ${cfg.benefitWaitingMonths} කින්`}`,
    ]
  }
  if (settingName === "NEW_MEMBERSHIP_CATEGORY_3") {
    const baseFee = annualRate * Number(cfg.baseAnnualMultiplier || 0)
    const lateFee = monthlyRate * Number(cfg.lateMonthlyMultiplier || 0)
    return [
      `මූලික ගාස්තුව: වාර්ෂික × ${cfg.baseAnnualMultiplier} (රු. ${baseFee.toLocaleString()})`,
      `මාස ${cfg.gracePeriodMonths} ඉක්මවූ පසු: +මාසික × ${cfg.lateMonthlyMultiplier} (රු. ${lateFee.toLocaleString()} / මසකට)`,
      `වරප්‍රසාද පොරොත්තු කාලය: ${Number(cfg.benefitWaitingMonths) === 0 ? "නැත (ගෙවූ දින සිට)" : `මාස ${cfg.benefitWaitingMonths}`}`,
    ]
  }
  return []
}

export const computeElapsedMonths = (referenceDate, asOfDate = new Date()) => {
  if (!referenceDate) return 0
  const ref = referenceDate?.toDate ? referenceDate.toDate() : new Date(referenceDate)
  const asOf = asOfDate?.toDate ? asOfDate.toDate() : new Date(asOfDate)
  if (Number.isNaN(ref.getTime()) || Number.isNaN(asOf.getTime())) return 0
  const refDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate())
  const asOfDay = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate())
  if (asOfDay < refDay) return 0
  let months =
    (asOfDay.getFullYear() - refDay.getFullYear()) * 12 +
    (asOfDay.getMonth() - refDay.getMonth())
  if (asOfDay.getDate() < refDay.getDate()) {
    months -= 1
  }
  return Math.max(0, months)
}

export const calculateJoiningFee = ({
  category = "category-1",
  referenceDate = null,
  extraMonthsOverride = undefined,
  joiningFeeSettings = null,
  asOfDate = new Date(),
}) => {
  const settings = joiningFeeSettings || {
    monthlyMembershipRate: 300,
    annualMembershipRate: 3600,
    categories: {
      "category-1": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_1 },
      "category-2": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_2 },
      "category-3": { ...DEFAULT_JOINING_FEE_SETTINGS.NEW_MEMBERSHIP_CATEGORY_3 },
    },
  }

  const monthlyRate = Number(settings.monthlyMembershipRate) || 300
  const annualRate = Number(settings.annualMembershipRate) || monthlyRate * 12
  const cfg = settings.categories?.[category] || settings.categories?.["category-1"]
  const asOf = asOfDate?.toDate ? asOfDate.toDate() : new Date(asOfDate)
  const asOfDay = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate())

  const waitingMonths = Number(cfg?.benefitWaitingMonths || 0)
  const benefitEligibleDate = new Date(
    asOfDay.getFullYear(),
    asOfDay.getMonth() + waitingMonths,
    asOfDay.getDate()
  )

  if (category === "category-1") {
    const baseFee = annualRate * Number(cfg.annualMultiplier || 0)
    return {
      category,
      eligible: true,
      ineligibleReason: null,
      elapsedMonths: 0,
      extraMonths: 0,
      monthlyRate,
      annualRate,
      baseFee,
      lateMonthlyFee: 0,
      lateFee: 0,
      totalFee: baseFee,
      benefitWaitingMonths: waitingMonths,
      benefitEligibleDate,
      cfg,
    }
  }

  const elapsedMonths = computeElapsedMonths(referenceDate, asOfDay)
  const grace = Number(cfg.gracePeriodMonths || 0)
  const derivedExtraMonths = Math.max(0, elapsedMonths - grace)
  const parsedOverride =
    extraMonthsOverride !== undefined &&
      extraMonthsOverride !== null &&
      extraMonthsOverride !== ""
      ? Number(extraMonthsOverride)
      : NaN
  const extraMonths =
    Number.isFinite(parsedOverride) && parsedOverride >= 0
      ? Math.floor(parsedOverride)
      : derivedExtraMonths

  let eligible = true
  let ineligibleReason = null

  if (category === "category-2") {
    const maxMonths = Number(cfg.maxEligibilityMonths || 12)
    if (referenceDate) {
      const ref = referenceDate?.toDate ? referenceDate.toDate() : new Date(referenceDate)
      if (!Number.isNaN(ref.getTime())) {
        const limitDate = new Date(ref.getFullYear(), ref.getMonth() + maxMonths, ref.getDate())
        if (asOfDay > limitDate) {
          eligible = false
          ineligibleReason = `විවාහ වූ දිනයේ සිට මාස ${maxMonths} කට (වසරකට) වැඩි කාලයක් ගතවී ඇති බැවින් කාණ්ඩය 02 යටතේ අයදුම් කළ නොහැක. කරුණාකර කාණ්ඩය 01 භාවිතා කරන්න.`
        }
      }
    }

    const baseFee = monthlyRate * Number(cfg.baseMonthlyMultiplier || 0)
    const lateMonthlyFee = monthlyRate * Number(cfg.lateMonthlyMultiplier || 0)
    const lateFee = extraMonths * lateMonthlyFee
    return {
      category,
      eligible,
      ineligibleReason,
      elapsedMonths,
      extraMonths,
      derivedExtraMonths,
      monthlyRate,
      annualRate,
      baseFee,
      lateMonthlyFee,
      lateFee,
      totalFee: baseFee + lateFee,
      benefitWaitingMonths: waitingMonths,
      benefitEligibleDate,
      cfg,
    }
  }

  // category-3
  const baseFee = annualRate * Number(cfg.baseAnnualMultiplier || 0)
  const lateMonthlyFee = monthlyRate * Number(cfg.lateMonthlyMultiplier || 0)
  const lateFee = extraMonths * lateMonthlyFee
  return {
    category,
    eligible,
    ineligibleReason,
    elapsedMonths,
    extraMonths,
    derivedExtraMonths,
    monthlyRate,
    annualRate,
    baseFee,
    lateMonthlyFee,
    lateFee,
    totalFee: baseFee + lateFee,
    benefitWaitingMonths: waitingMonths,
    benefitEligibleDate,
    cfg,
  }
}
