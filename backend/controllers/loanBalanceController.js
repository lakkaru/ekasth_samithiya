const mongoose = require('mongoose')
const Loan = require('../models/Loan')
const LoanPayment = require('../models/LoanPayment')
const LoanInterestPayment = require('../models/LoanInterestPayment')
const LoanPenaltyIntPayment = require('../models/LoanPenaltyIntPayment')
const LoanPeriodBalance = require('../models/LoanPeriodBalance')
const LoanFundTransaction = require('../models/LoanFundTransaction')
const {
  SL_OFFSET_MS,
  toSriLankaDayStart,
  toSriLankaDayEnd,
  buildSriLankaDateRange
} = require('../utils/dateRangeHelper')

const VALID_TX_TYPES = [
  'bank_deposit',
  'bank_withdrawal',
  'bank_interest',
  'bank_charge',
  'other_income',
  'other_expense'
]

const differs = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) > 0.009

const formatSlDateKey = (dateInput) => {
  if (!dateInput) return ''
  const parsed = new Date(dateInput)
  if (Number.isNaN(parsed.getTime())) return ''
  const sl = new Date(parsed.getTime() + SL_OFFSET_MS)
  const y = sl.getUTCFullYear()
  const m = String(sl.getUTCMonth() + 1).padStart(2, '0')
  const d = String(sl.getUTCDate()).padStart(2, '0')
  return `${y}/${m}/${d}`
}

const toSlNoon = (dateInput) => {
  const start = toSriLankaDayStart(dateInput)
  if (!start) return null
  return new Date(start.getTime() + 12 * 60 * 60 * 1000)
}

const computeFlowsFromRecords = ({
  principalPayments = [],
  interestPayments = [],
  penaltyPayments = [],
  issuedLoans = [],
  fundTransactions = []
}) => {
  const totalPrincipal = principalPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const totalInterest = interestPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const totalPenaltyInterest = penaltyPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const totalRepayments = totalPrincipal + totalInterest + totalPenaltyInterest

  const totalLoansIssued = issuedLoans.reduce((sum, l) => sum + Number(l.loanAmount || 0), 0)
  const loansIssuedCount = issuedLoans.length

  const sumTx = (type) =>
    fundTransactions
      .filter((t) => t.type === type)
      .reduce((sum, t) => sum + Number(t.amount || 0), 0)

  const bankDeposits = sumTx('bank_deposit')
  const bankWithdrawals = sumTx('bank_withdrawal')
  const bankInterest = sumTx('bank_interest')
  const bankCharges = sumTx('bank_charge')
  const otherIncome = sumTx('other_income')
  const otherExpense = sumTx('other_expense')

  const totalCashIn = totalRepayments + bankWithdrawals + otherIncome
  const totalCashOut = totalLoansIssued + bankDeposits + otherExpense
  const netCashFlow = totalCashIn - totalCashOut
  const netBankFlow = bankDeposits - bankWithdrawals + bankInterest - bankCharges

  return {
    totalPrincipal,
    totalInterest,
    totalPenaltyInterest,
    totalRepayments,
    totalLoansIssued,
    loansIssuedCount,
    bankDeposits,
    bankWithdrawals,
    bankInterest,
    bankCharges,
    otherIncome,
    otherExpense,
    totalCashIn,
    totalCashOut,
    netCashFlow,
    netBankFlow
  }
}

const computeLoanPeriodMetrics = async (startDate, endDate, { includeDetails = false } = {}) => {
  const range = buildSriLankaDateRange(startDate, endDate)
  const paymentDateFilter = range ? { date: range } : {}
  const loanDateFilter = range ? { loanDate: range } : {}

  const loanQuery = Loan.find(loanDateFilter).sort({ loanDate: -1, createdAt: -1 })
  if (includeDetails) {
    loanQuery.populate('memberId', 'name member_id').select('loanNumber loanAmount loanDate memberId')
  } else {
    loanQuery.select('loanAmount')
  }

  const [principalPayments, interestPayments, penaltyPayments, issuedLoans, fundTransactions] =
    await Promise.all([
      LoanPayment.find(paymentDateFilter).select('amount').lean(),
      LoanInterestPayment.find(paymentDateFilter).select('amount').lean(),
      LoanPenaltyIntPayment.find(paymentDateFilter).select('amount').lean(),
      loanQuery.lean(),
      LoanFundTransaction.find(paymentDateFilter).sort({ date: -1, createdAt: -1 }).lean()
    ])

  const metrics = computeFlowsFromRecords({
    principalPayments,
    interestPayments,
    penaltyPayments,
    issuedLoans,
    fundTransactions
  })

  if (includeDetails) {
    return { ...metrics, issuedLoans, fundTransactions }
  }
  return metrics
}

const findOpeningAnchorBefore = async (startDate) => {
  const cutoffDate = toSriLankaDayStart(startDate) || new Date(startDate)
  const lastBalance = await LoanPeriodBalance.findOne({
    periodEndDate: { $lt: cutoffDate }
  })
    .sort({ periodEndDate: -1 })
    .lean()

  if (!lastBalance) {
    return {
      exists: false,
      isOpeningBalance: false,
      periodEndDate: null,
      endingCashOnHand: 0,
      endingBankDeposit: 0
    }
  }

  return {
    exists: true,
    isOpeningBalance: Boolean(lastBalance.isOpeningBalance),
    periodEndDate: lastBalance.periodEndDate,
    endingCashOnHand: Number(lastBalance.endingCashOnHand || 0),
    endingBankDeposit: Number(lastBalance.endingBankDeposit || 0)
  }
}

const recalculateLoanPeriodsChronologically = async (fromEndDate = null) => {
  const allDocs = await LoanPeriodBalance.find({}).sort({ periodEndDate: 1 })
  let runningCash = 0
  let runningBank = 0
  let updatedCount = 0
  const updatedMap = new Map()
  const cutoffMs = fromEndDate ? new Date(fromEndDate).getTime() : null

  for (const doc of allDocs) {
    if (doc.isOpeningBalance || !doc.periodStartDate) {
      runningCash = Number(doc.endingCashOnHand || 0)
      runningBank = Number(doc.endingBankDeposit || 0)
      continue
    }

    const docEndMs = new Date(doc.periodEndDate).getTime()
    if (cutoffMs !== null && docEndMs < cutoffMs) {
      runningCash = Number(doc.endingCashOnHand || 0)
      runningBank = Number(doc.endingBankDeposit || 0)
      continue
    }

    const metrics = await computeLoanPeriodMetrics(doc.periodStartDate, doc.periodEndDate)
    const openingCashOnHand = runningCash
    const openingBankDeposit = runningBank
    const endingCashOnHand = openingCashOnHand + metrics.netCashFlow
    const endingBankDeposit = openingBankDeposit + metrics.netBankFlow

    const changed =
      differs(doc.openingCashOnHand, openingCashOnHand) ||
      differs(doc.openingBankDeposit, openingBankDeposit) ||
      differs(doc.endingCashOnHand, endingCashOnHand) ||
      differs(doc.endingBankDeposit, endingBankDeposit) ||
      differs(doc.totalRepayments, metrics.totalRepayments) ||
      differs(doc.totalPrincipal, metrics.totalPrincipal) ||
      differs(doc.totalInterest, metrics.totalInterest) ||
      differs(doc.totalPenaltyInterest, metrics.totalPenaltyInterest) ||
      differs(doc.totalLoansIssued, metrics.totalLoansIssued) ||
      differs(doc.bankDeposits, metrics.bankDeposits) ||
      differs(doc.bankWithdrawals, metrics.bankWithdrawals) ||
      differs(doc.bankInterest, metrics.bankInterest) ||
      differs(doc.bankCharges, metrics.bankCharges) ||
      differs(doc.otherIncome, metrics.otherIncome) ||
      differs(doc.otherExpense, metrics.otherExpense) ||
      differs(doc.netCashFlow, metrics.netCashFlow)

    if (changed) {
      doc.openingCashOnHand = openingCashOnHand
      doc.openingBankDeposit = openingBankDeposit
      doc.endingCashOnHand = endingCashOnHand
      doc.endingBankDeposit = endingBankDeposit
      doc.totalRepayments = metrics.totalRepayments
      doc.totalPrincipal = metrics.totalPrincipal
      doc.totalInterest = metrics.totalInterest
      doc.totalPenaltyInterest = metrics.totalPenaltyInterest
      doc.totalLoansIssued = metrics.totalLoansIssued
      doc.bankDeposits = metrics.bankDeposits
      doc.bankWithdrawals = metrics.bankWithdrawals
      doc.bankInterest = metrics.bankInterest
      doc.bankCharges = metrics.bankCharges
      doc.otherIncome = metrics.otherIncome
      doc.otherExpense = metrics.otherExpense
      doc.netCashFlow = metrics.netCashFlow
      await doc.save()
      updatedCount += 1
    }

    updatedMap.set(String(doc._id), doc)
    runningCash = endingCashOnHand
    runningBank = endingBankDeposit
  }

  return { updatedCount, updatedMap }
}

const getAllLoanBalances = async (req, res) => {
  try {
    const [openingBalance, balances] = await Promise.all([
      LoanPeriodBalance.findOne({ isOpeningBalance: true }).lean(),
      LoanPeriodBalance.find({ isOpeningBalance: { $ne: true } })
        .sort({ periodEndDate: -1 })
        .lean()
    ])

    return res.json({
      success: true,
      openingBalance: openingBalance || null,
      balances
    })
  } catch (error) {
    console.error('Error fetching loan balances:', error)
    return res.status(500).json({
      success: false,
      message: 'ණය අරමුදල් වාර්තා ලබා ගැනීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const saveOpeningBalance = async (req, res) => {
  try {
    const { asOfDate, cashOnHand, bankDeposit } = req.body
    if (!asOfDate || cashOnHand === undefined || bankDeposit === undefined) {
      return res.status(400).json({
        success: false,
        message: 'දිනය, අත ඉතිරි මුදල සහ බැංකු ශේෂය අත්‍යවශ්‍ය වේ.'
      })
    }

    const parsedCash = Number(cashOnHand)
    const parsedBank = Number(bankDeposit)
    if (!Number.isFinite(parsedCash) || !Number.isFinite(parsedBank)) {
      return res.status(400).json({
        success: false,
        message: 'වලංගු මුදල් අගයන් ඇතුළත් කරන්න.'
      })
    }

    const normalizedEnd = toSriLankaDayEnd(asOfDate)
    if (!normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: 'වලංගු දිනයක් තෝරන්න.'
      })
    }

    const endKey = formatSlDateKey(normalizedEnd)
    const nonOpeningDocs = await LoanPeriodBalance.find({ isOpeningBalance: { $ne: true } }).lean()
    for (const doc of nonOpeningDocs) {
      const docStart = doc.periodStartDate ? toSriLankaDayStart(doc.periodStartDate) : null
      const docEnd = toSriLankaDayEnd(doc.periodEndDate)
      const docEndKey = formatSlDateKey(docEnd)
      if (docEndKey === endKey || (docStart && docEnd && docStart <= normalizedEnd && docEnd >= normalizedEnd)) {
        return res.status(409).json({
          success: false,
          message: `ආරම්භක ශේෂ දිනය (${endKey}) සුරකින ලද වාර්තාවක් (${formatSlDateKey(docStart)} – ${docEndKey}) සමඟ ගැටේ.`
        })
      }
    }

    const existingOpening = await LoanPeriodBalance.findOne({ isOpeningBalance: true })
    let openingBalance
    if (existingOpening) {
      existingOpening.periodEndDate = normalizedEnd
      existingOpening.periodStartDate = null
      existingOpening.openingCashOnHand = parsedCash
      existingOpening.openingBankDeposit = parsedBank
      existingOpening.endingCashOnHand = parsedCash
      existingOpening.endingBankDeposit = parsedBank
      openingBalance = await existingOpening.save()
    } else {
      openingBalance = await LoanPeriodBalance.create({
        isOpeningBalance: true,
        periodStartDate: null,
        periodEndDate: normalizedEnd,
        openingCashOnHand: parsedCash,
        openingBankDeposit: parsedBank,
        endingCashOnHand: parsedCash,
        endingBankDeposit: parsedBank
      })
    }

    const { updatedCount: cascadedCount } = await recalculateLoanPeriodsChronologically()

    return res.json({
      success: true,
      openingBalance,
      cascadedCount,
      message: 'ණය අරමුදල් ආරම්භක ශේෂය සාර්ථකව සුරකින ලදී.'
    })
  } catch (error) {
    console.error('Error saving loan opening balance:', error)
    return res.status(500).json({
      success: false,
      message: 'ආරම්භක ශේෂය සුරැකීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const getLoanBalanceSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'startDate and endDate are required'
      })
    }

    const normalizedStart = toSriLankaDayStart(startDate)
    const normalizedEnd = toSriLankaDayEnd(endDate)
    if (!normalizedStart || !normalizedEnd || normalizedStart > normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: 'වලංගු දින පරාසයක් තෝරන්න.'
      })
    }

    const startKey = formatSlDateKey(normalizedStart)
    const endKey = formatSlDateKey(normalizedEnd)

    const [anchor, details, savedMatches] = await Promise.all([
      findOpeningAnchorBefore(normalizedStart),
      computeLoanPeriodMetrics(normalizedStart, normalizedEnd, { includeDetails: true }),
      LoanPeriodBalance.find({ isOpeningBalance: { $ne: true } }).lean()
    ])

    const savedReport =
      savedMatches.find(
        (doc) =>
          formatSlDateKey(doc.periodStartDate) === startKey &&
          formatSlDateKey(doc.periodEndDate) === endKey
      ) || null

    const openingCashOnHand = anchor.endingCashOnHand
    const openingBankDeposit = anchor.endingBankDeposit
    const endingCashOnHand = openingCashOnHand + details.netCashFlow
    const endingBankDeposit = openingBankDeposit + details.netBankFlow
    const totalFundAssets = endingCashOnHand + endingBankDeposit

    const outOfSync = savedReport
      ? differs(savedReport.openingCashOnHand, openingCashOnHand) ||
        differs(savedReport.openingBankDeposit, openingBankDeposit) ||
        differs(savedReport.endingCashOnHand, endingCashOnHand) ||
        differs(savedReport.endingBankDeposit, endingBankDeposit) ||
        differs(savedReport.totalRepayments, details.totalRepayments) ||
        differs(savedReport.totalLoansIssued, details.totalLoansIssued) ||
        differs(savedReport.bankDeposits, details.bankDeposits) ||
        differs(savedReport.bankWithdrawals, details.bankWithdrawals) ||
        differs(savedReport.bankInterest, details.bankInterest) ||
        differs(savedReport.bankCharges, details.bankCharges) ||
        differs(savedReport.otherIncome, details.otherIncome) ||
        differs(savedReport.otherExpense, details.otherExpense) ||
        differs(savedReport.netCashFlow, details.netCashFlow)
      : false

    return res.json({
      success: true,
      periodStartDate: normalizedStart,
      periodEndDate: normalizedEnd,
      openingAnchor: anchor,
      openingCashOnHand,
      openingBankDeposit,
      endingCashOnHand,
      endingBankDeposit,
      totalFundAssets,
      metrics: {
        totalPrincipal: details.totalPrincipal,
        totalInterest: details.totalInterest,
        totalPenaltyInterest: details.totalPenaltyInterest,
        totalRepayments: details.totalRepayments,
        totalLoansIssued: details.totalLoansIssued,
        loansIssuedCount: details.loansIssuedCount,
        bankDeposits: details.bankDeposits,
        bankWithdrawals: details.bankWithdrawals,
        bankInterest: details.bankInterest,
        bankCharges: details.bankCharges,
        otherIncome: details.otherIncome,
        otherExpense: details.otherExpense,
        totalCashIn: details.totalCashIn,
        totalCashOut: details.totalCashOut,
        netCashFlow: details.netCashFlow,
        netBankFlow: details.netBankFlow
      },
      issuedLoans: details.issuedLoans,
      fundTransactions: details.fundTransactions,
      savedReport,
      outOfSync
    })
  } catch (error) {
    console.error('Error computing loan balance summary:', error)
    return res.status(500).json({
      success: false,
      message: 'ණය අරමුදල් ශේෂය ගණනය කිරීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const saveLoanPeriodBalance = async (req, res) => {
  try {
    const { periodStartDate, periodEndDate } = req.body
    if (!periodStartDate || !periodEndDate) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක හා අවසාන දින අත්‍යවශ්‍ය වේ.'
      })
    }

    const normalizedStart = toSriLankaDayStart(periodStartDate)
    const normalizedEnd = toSriLankaDayEnd(periodEndDate)
    if (!normalizedStart || !normalizedEnd || normalizedStart > normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක දිනය අවසාන දිනයට වඩා පසු දිනයක් විය නොහැක.'
      })
    }

    const newEndKey = formatSlDateKey(normalizedEnd)
    const allBalances = await LoanPeriodBalance.find({}).lean()
    let sameEndMatch = null
    let overlappingConflict = null

    for (const doc of allBalances) {
      if (doc.isOpeningBalance) {
        const anchorEndKey = formatSlDateKey(doc.periodEndDate)
        if (anchorEndKey === newEndKey || (doc.periodEndDate >= normalizedStart && doc.periodEndDate <= normalizedEnd)) {
          return res.status(409).json({
            success: false,
            message: `මෙම කාල සීමාව ආරම්භක ශේෂ දිනය (${anchorEndKey}) සමඟ ගැටේ. ආරම්භක දිනය ${anchorEndKey} ට පසු දිනයක් තෝරන්න.`
          })
        }
        continue
      }

      const docStart = toSriLankaDayStart(doc.periodStartDate)
      const docEnd = toSriLankaDayEnd(doc.periodEndDate)
      const docStartKey = formatSlDateKey(docStart)
      const docEndKey = formatSlDateKey(docEnd)

      if (docEndKey === newEndKey) {
        sameEndMatch = doc
      } else if (docStart <= normalizedEnd && docEnd >= normalizedStart) {
        if (!overlappingConflict) {
          overlappingConflict = { docStartKey, docEndKey }
        }
      }
    }

    if (overlappingConflict) {
      return res.status(409).json({
        success: false,
        message: `මෙම කාල සීමාව දැනටමත් සුරකින ලද වාර්තාවක් (${overlappingConflict.docStartKey} – ${overlappingConflict.docEndKey}) සමඟ ගැටේ.`
      })
    }

    const anchor = await findOpeningAnchorBefore(normalizedStart)
    const metrics = await computeLoanPeriodMetrics(normalizedStart, normalizedEnd)
    const openingCashOnHand = anchor.endingCashOnHand
    const openingBankDeposit = anchor.endingBankDeposit
    const endingCashOnHand = openingCashOnHand + metrics.netCashFlow
    const endingBankDeposit = openingBankDeposit + metrics.netBankFlow

    const payload = {
      isOpeningBalance: false,
      periodStartDate: normalizedStart,
      periodEndDate: normalizedEnd,
      openingCashOnHand,
      openingBankDeposit,
      endingCashOnHand,
      endingBankDeposit,
      totalRepayments: metrics.totalRepayments,
      totalPrincipal: metrics.totalPrincipal,
      totalInterest: metrics.totalInterest,
      totalPenaltyInterest: metrics.totalPenaltyInterest,
      totalLoansIssued: metrics.totalLoansIssued,
      bankDeposits: metrics.bankDeposits,
      bankWithdrawals: metrics.bankWithdrawals,
      bankInterest: metrics.bankInterest,
      bankCharges: metrics.bankCharges,
      otherIncome: metrics.otherIncome,
      otherExpense: metrics.otherExpense,
      netCashFlow: metrics.netCashFlow
    }

    let balance
    if (sameEndMatch) {
      balance = await LoanPeriodBalance.findByIdAndUpdate(
        sameEndMatch._id,
        { $set: payload },
        { new: true, runValidators: true }
      )
    } else {
      balance = await LoanPeriodBalance.create(payload)
    }

    const { updatedCount: cascadedCount } = await recalculateLoanPeriodsChronologically(
      new Date(normalizedEnd.getTime() + 1)
    )

    return res.json({
      success: true,
      balance,
      cascadedCount,
      message:
        cascadedCount > 0
          ? `ණය වාර්තාව සුරකින ලද අතර පසුකාලීන වාර්තා ${cascadedCount} ක් යාවත්කාලීන කරන ලදී.`
          : 'ණය වාර්තාව සාර්ථකව සුරකින ලදී.'
    })
  } catch (error) {
    console.error('Error saving loan period balance:', error)
    return res.status(500).json({
      success: false,
      message: 'ණය වාර්තාව සුරැකීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const updateLoanPeriodBalance = async (req, res) => {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'වලංගු නොවන වාර්තා හැඳුනුම්පතකි.' })
    }

    const existing = await LoanPeriodBalance.findById(id)
    if (!existing) {
      return res.status(404).json({ success: false, message: 'වාර්තාව සොයා ගත නොහැක.' })
    }
    if (existing.isOpeningBalance) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක ශේෂය යාවත්කාලීන කිරීමට ආරම්භක ශේෂ සැකසුම භාවිතා කරන්න.'
      })
    }

    const oldEndMs = new Date(existing.periodEndDate).getTime()
    const nextStart = req.body.periodStartDate
      ? toSriLankaDayStart(req.body.periodStartDate)
      : toSriLankaDayStart(existing.periodStartDate)
    const nextEnd = req.body.periodEndDate
      ? toSriLankaDayEnd(req.body.periodEndDate)
      : toSriLankaDayEnd(existing.periodEndDate)

    if (!nextStart || !nextEnd || nextStart > nextEnd) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක දිනය අවසාන දිනයට වඩා පසු දිනයක් විය නොහැක.'
      })
    }

    const others = await LoanPeriodBalance.find({ _id: { $ne: existing._id } }).lean()
    for (const doc of others) {
      if (doc.isOpeningBalance) {
        if (doc.periodEndDate >= nextStart && doc.periodEndDate <= nextEnd) {
          return res.status(409).json({
            success: false,
            message: `මෙම කාල සීමාව ආරම්භක ශේෂ දිනය (${formatSlDateKey(doc.periodEndDate)}) සමඟ ගැටේ.`
          })
        }
        continue
      }
      const docStart = toSriLankaDayStart(doc.periodStartDate)
      const docEnd = toSriLankaDayEnd(doc.periodEndDate)
      if (docStart <= nextEnd && docEnd >= nextStart) {
        return res.status(409).json({
          success: false,
          message: `මෙම කාල සීමාව දැනටමත් සුරකින ලද වාර්තාවක් (${formatSlDateKey(docStart)} – ${formatSlDateKey(docEnd)}) සමඟ ගැටේ.`
        })
      }
    }

    existing.periodStartDate = nextStart
    existing.periodEndDate = nextEnd
    await existing.save()

    const { updatedCount: cascadedCount, updatedMap } = await recalculateLoanPeriodsChronologically(
      new Date(Math.min(oldEndMs, nextEnd.getTime()))
    )
    const refreshed = updatedMap.get(String(existing._id)) || (await LoanPeriodBalance.findById(existing._id))

    return res.json({
      success: true,
      balance: refreshed,
      cascadedCount,
      message: 'ණය වාර්තාව සාර්ථකව යාවත්කාලීන කරන ලදී.'
    })
  } catch (error) {
    console.error('Error updating loan period balance:', error)
    return res.status(500).json({
      success: false,
      message: 'ණය වාර්තාව යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const deleteLoanPeriodBalance = async (req, res) => {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'වලංගු නොවන වාර්තා හැඳුනුම්පතකි.' })
    }

    const existing = await LoanPeriodBalance.findById(id)
    if (!existing) {
      return res.status(404).json({ success: false, message: 'වාර්තාව සොයා ගත නොහැක.' })
    }
    if (existing.isOpeningBalance) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක ශේෂ වාර්තාව ඉවත් කළ නොහැක. එය සංස්කරණය කරන්න.'
      })
    }

    const deletedEnd = existing.periodEndDate
    await LoanPeriodBalance.deleteOne({ _id: existing._id })
    const { updatedCount: cascadedCount } = await recalculateLoanPeriodsChronologically(deletedEnd)

    return res.json({
      success: true,
      cascadedCount,
      message: 'ණය වාර්තාව සාර්ථකව ඉවත් කරන ලදී.'
    })
  } catch (error) {
    console.error('Error deleting loan period balance:', error)
    return res.status(500).json({
      success: false,
      message: 'ණය වාර්තාව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const getLoanFundTransactions = async (req, res) => {
  try {
    const { startDate, endDate, type } = req.query
    const filter = {}

    if (startDate || endDate) {
      const range = buildSriLankaDateRange(startDate, endDate)
      if (range) filter.date = range
    }
    if (type && VALID_TX_TYPES.includes(type)) {
      filter.type = type
    }

    const transactions = await LoanFundTransaction.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .lean()

    const totals = {
      bank_deposit: 0,
      bank_withdrawal: 0,
      bank_interest: 0,
      bank_charge: 0,
      other_income: 0,
      other_expense: 0,
      totalCount: transactions.length
    }
    for (const tx of transactions) {
      if (totals[tx.type] !== undefined) {
        totals[tx.type] += Number(tx.amount || 0)
      }
    }

    return res.json({
      success: true,
      transactions,
      totals
    })
  } catch (error) {
    console.error('Error fetching loan fund transactions:', error)
    return res.status(500).json({
      success: false,
      message: 'ණය අරමුදල් ගනුදෙනු ලබා ගැනීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const createLoanFundTransaction = async (req, res) => {
  try {
    const { date, type, amount, category, description } = req.body
    const parsedDate = toSlNoon(date)
    const parsedAmount = Number(amount)

    if (!parsedDate) {
      return res.status(400).json({ success: false, message: 'වලංගු දිනයක් තෝරන්න.' })
    }
    if (!VALID_TX_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'වලංගු ගනුදෙනු වර්ගයක් තෝරන්න.' })
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'ධන මුදල් අගයක් ඇතුළත් කරන්න.' })
    }

    const tx = await LoanFundTransaction.create({
      date: parsedDate,
      type,
      amount: parsedAmount,
      category: String(category || '').trim(),
      description: String(description || '').trim()
    })

    return res.status(201).json({
      success: true,
      transaction: tx,
      message: 'ගනුදෙනුව සාර්ථකව එක් කරන ලදී.'
    })
  } catch (error) {
    console.error('Error creating loan fund transaction:', error)
    return res.status(500).json({
      success: false,
      message: 'ගනුදෙනුව එක් කිරීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const updateLoanFundTransaction = async (req, res) => {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'වලංගු නොවන හැඳුනුම්පතකි.' })
    }

    const { date, type, amount, category, description } = req.body
    const parsedDate = toSlNoon(date)
    const parsedAmount = Number(amount)

    if (!parsedDate) {
      return res.status(400).json({ success: false, message: 'වලංගු දිනයක් තෝරන්න.' })
    }
    if (!VALID_TX_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'වලංගු ගනුදෙනු වර්ගයක් තෝරන්න.' })
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'ධන මුදල් අගයක් ඇතුළත් කරන්න.' })
    }

    const tx = await LoanFundTransaction.findByIdAndUpdate(
      id,
      {
        $set: {
          date: parsedDate,
          type,
          amount: parsedAmount,
          category: String(category || '').trim(),
          description: String(description || '').trim()
        }
      },
      { new: true, runValidators: true }
    )

    if (!tx) {
      return res.status(404).json({ success: false, message: 'ගනුදෙනුව සොයා ගත නොහැක.' })
    }

    return res.json({
      success: true,
      transaction: tx,
      message: 'ගනුදෙනුව සාර්ථකව යාවත්කාලීන කරන ලදී.'
    })
  } catch (error) {
    console.error('Error updating loan fund transaction:', error)
    return res.status(500).json({
      success: false,
      message: 'ගනුදෙනුව යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

const deleteLoanFundTransaction = async (req, res) => {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'වලංගු නොවන හැඳුනුම්පතකි.' })
    }

    const deleted = await LoanFundTransaction.findByIdAndDelete(id)
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'ගනුදෙනුව සොයා ගත නොහැක.' })
    }

    return res.json({
      success: true,
      message: 'ගනුදෙනුව සාර්ථකව ඉවත් කරන ලදී.'
    })
  } catch (error) {
    console.error('Error deleting loan fund transaction:', error)
    return res.status(500).json({
      success: false,
      message: 'ගනුදෙනුව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

module.exports = {
  computeFlowsFromRecords,
  computeLoanPeriodMetrics,
  recalculateLoanPeriodsChronologically,
  getAllLoanBalances,
  saveOpeningBalance,
  getLoanBalanceSummary,
  saveLoanPeriodBalance,
  updateLoanPeriodBalance,
  deleteLoanPeriodBalance,
  getLoanFundTransactions,
  createLoanFundTransaction,
  updateLoanFundTransaction,
  deleteLoanFundTransaction
}
