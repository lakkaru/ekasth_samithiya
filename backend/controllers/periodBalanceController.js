const mongoose = require('mongoose')
const PeriodBalance = require('../models/PeriodBalance')
const Income = require('../models/Income')
const Expense = require('../models/Expense')
const MembershipPayment = require('../models/MembershipPayment')
const FinePayment = require('../models/FinePayment')
const {
  SL_OFFSET_MS,
  toSriLankaDayStart,
  toSriLankaDayEnd,
  buildSriLankaDateRange
} = require('../utils/dateRangeHelper')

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

// Compute exact income, expense, bank deposits/withdrawals and net cash flow for a Sri Lanka calendar date range
const computePeriodMetrics = async (startDate, endDate) => {
  const range = buildSriLankaDateRange(startDate, endDate)
  const dateFilter = range ? { date: range } : {}

  const [incomes, membershipPayments, finePayments, expenses] = await Promise.all([
    Income.find(dateFilter).select('amount category').lean(),
    MembershipPayment.find(dateFilter).select('amount').lean(),
    FinePayment.find(dateFilter).select('amount').lean(),
    Expense.find(dateFilter).select('amount category').lean()
  ])

  const otherIncomeTotal = incomes.reduce((sum, i) => sum + Number(i.amount || 0), 0)
  const membershipTotal = membershipPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const fineTotal = finePayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const totalIncome = otherIncomeTotal + membershipTotal + fineTotal

  const totalExpense = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
  const netCashFlow = totalIncome - totalExpense

  const periodBankDeposits = expenses
    .filter((e) => e.category === 'බැංකු තැන්පතු')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0)

  const periodBankWithdrawals = incomes
    .filter((i) => i.category === 'බැංකු මුදල් ආපසු ගැනීම')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0)

  return {
    totalIncome,
    totalExpense,
    netCashFlow,
    periodBankDeposits,
    periodBankWithdrawals
  }
}

const differs = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) > 0.009

// Walk all saved periods chronologically and recalculate carried-forward ending cash/bank from fromEndDate onward
const recalculatePeriodsChronologically = async (fromEndDate = null) => {
  const allDocs = await PeriodBalance.find({}).sort({ periodEndDate: 1 })
  let runningCash = parseFloat(process.env.INITIAL_CASH_ON_HAND || 0)
  let runningBank = parseFloat(process.env.INITIAL_BANK_DEPOSIT || 0)
  let updatedCount = 0
  const updatedMap = new Map()
  const cutoffMs = fromEndDate ? new Date(fromEndDate).getTime() : null

  for (const doc of allDocs) {
    const docEndMs = new Date(doc.periodEndDate).getTime()
    if (cutoffMs !== null && docEndMs < cutoffMs) {
      runningCash = Number(doc.endingCashOnHand || 0)
      runningBank = Number(doc.endingBankDeposit || 0)
      continue
    }

    if (!doc.periodStartDate) {
      runningCash = Number(doc.endingCashOnHand || 0)
      runningBank = Number(doc.endingBankDeposit || 0)
      continue
    }

    const metrics = await computePeriodMetrics(doc.periodStartDate, doc.periodEndDate)
    const endingBankDeposit = runningBank + metrics.periodBankDeposits - metrics.periodBankWithdrawals
    const endingCashOnHand = runningCash + metrics.netCashFlow

    const changed =
      differs(doc.totalIncome, metrics.totalIncome) ||
      differs(doc.totalExpense, metrics.totalExpense) ||
      differs(doc.netCashFlow, metrics.netCashFlow) ||
      differs(doc.endingCashOnHand, endingCashOnHand) ||
      differs(doc.endingBankDeposit, endingBankDeposit)

    if (changed) {
      doc.totalIncome = metrics.totalIncome
      doc.totalExpense = metrics.totalExpense
      doc.netCashFlow = metrics.netCashFlow
      doc.endingCashOnHand = endingCashOnHand
      doc.endingBankDeposit = endingBankDeposit
      await doc.save()
      updatedCount += 1
    }

    updatedMap.set(String(doc._id), doc)
    runningCash = endingCashOnHand
    runningBank = endingBankDeposit
  }

  return { updatedCount, updatedMap }
}

// Get the last period balance before a specific date
const getLastBalance = async (req, res) => {
  console.log('Fetching last balance before date:', req.query.beforeDate)
  try {
    const { beforeDate } = req.query
    
    if (!beforeDate) {
      return res.status(400).json({
        success: false,
        message: 'beforeDate parameter is required'
      })
    }

    const cutoffDate = toSriLankaDayStart(beforeDate) || new Date(beforeDate)
    const lastBalance = await PeriodBalance.findOne({
      periodEndDate: { $lt: cutoffDate }
    }).sort({ periodEndDate: -1 }).limit(1)

    if (!lastBalance) {
      // Return initial amounts from environment if no previous balance found
      return res.json({
        success: true,
        balance: {
          endingCashOnHand: parseFloat(process.env.INITIAL_CASH_ON_HAND || 0),
          endingBankDeposit: parseFloat(process.env.INITIAL_BANK_DEPOSIT || 0),
          periodEndDate: new Date('2024-12-31'), // Year before start
          isInitial: true
        }
      })
    }

    res.json({
      success: true,
      balance: {
        ...lastBalance.toObject(),
        isInitial: false
      }
    })
  } catch (error) {
    console.error('Error fetching last balance:', error)
    res.status(500).json({
      success: false,
      message: 'සම්පත් ත්‍යාගය ගැනීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

// Save period balance
const saveBalance = async (req, res) => {
  try {
    const { 
      periodStartDate,
      periodEndDate, 
      endingCashOnHand, 
      endingBankDeposit, 
      totalIncome, 
      totalExpense, 
      netCashFlow 
    } = req.body

    if (!periodStartDate || !periodEndDate || endingCashOnHand === undefined || endingBankDeposit === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Required fields missing'
      })
    }

    const normalizedStart = toSriLankaDayStart(periodStartDate) || new Date(periodStartDate)
    const normalizedEnd = toSriLankaDayEnd(periodEndDate) || new Date(periodEndDate)

    if (normalizedStart > normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක දිනය අවසාන දිනයට වඩා පසු දිනයක් විය නොහැක.'
      })
    }

    const newStartKey = formatSlDateKey(normalizedStart)
    const newEndKey = formatSlDateKey(normalizedEnd)

    // Inspect existing saved periods using Sri Lanka calendar-day bounds
    const allBalances = await PeriodBalance.find({}).sort({ updatedAt: -1 })
    const sameEndMatches = []
    let overlappingConflict = null

    for (const doc of allBalances) {
      const docStart = toSriLankaDayStart(doc.periodStartDate) || new Date(doc.periodStartDate)
      const docEnd = toSriLankaDayEnd(doc.periodEndDate) || new Date(doc.periodEndDate)
      const docStartKey = formatSlDateKey(docStart)
      const docEndKey = formatSlDateKey(docEnd)

      if (docEndKey === newEndKey) {
        sameEndMatches.push(doc)
      } else if (docStart <= normalizedEnd && docEnd >= normalizedStart) {
        if (!overlappingConflict) {
          overlappingConflict = { docStartKey, docEndKey }
        }
      }
    }

    if (overlappingConflict) {
      return res.status(409).json({
        success: false,
        message: `මෙම කාල සීමාව දැනටමත් සුරකින ලද වාර්තාවක් (${overlappingConflict.docStartKey} – ${overlappingConflict.docEndKey}) සමඟ ගැටේ. කරුණාකර පැරණි වාර්තාව ඉවත් කර හෝ නිවැරදි දින පරාසය තෝරන්න.`
      })
    }

    let balance
    if (sameEndMatches.length > 0) {
      const primary = sameEndMatches[0]
      const extraDuplicateIds = sameEndMatches.slice(1).map((d) => d._id)
      if (extraDuplicateIds.length > 0) {
        await PeriodBalance.deleteMany({ _id: { $in: extraDuplicateIds } })
      }
      balance = await PeriodBalance.findByIdAndUpdate(
        primary._id,
        {
          $set: {
            periodStartDate: normalizedStart,
            periodEndDate: normalizedEnd,
            endingCashOnHand: parseFloat(endingCashOnHand),
            endingBankDeposit: parseFloat(endingBankDeposit),
            totalIncome: parseFloat(totalIncome || 0),
            totalExpense: parseFloat(totalExpense || 0),
            netCashFlow: parseFloat(netCashFlow || 0)
          }
        },
        { new: true, runValidators: true }
      )
    } else {
      balance = await PeriodBalance.create({
        periodStartDate: normalizedStart,
        periodEndDate: normalizedEnd,
        endingCashOnHand: parseFloat(endingCashOnHand),
        endingBankDeposit: parseFloat(endingBankDeposit),
        totalIncome: parseFloat(totalIncome || 0),
        totalExpense: parseFloat(totalExpense || 0),
        netCashFlow: parseFloat(netCashFlow || 0)
      })
    }

    // Cascade-recalculate any subsequent saved periods so carried-forward cash/bank stays accurate
    const { updatedCount: cascadedCount } = await recalculatePeriodsChronologically(
      new Date(normalizedEnd.getTime() + 1)
    )

    res.json({
      success: true,
      message:
        cascadedCount > 0
          ? `කාල සීමාවේ ශේෂය සුරකින ලදී (පසු වාර්තා ${cascadedCount} ක් ද යාවත්කාලීන විය)`
          : 'කාල සීමාවේ ශේෂය සාර්ථකව සුරකිණි',
      balance,
      cascadedCount
    })
  } catch (error) {
    console.error('Error saving balance:', error)
    res.status(500).json({
      success: false,
      message: 'ශේෂය සුරැකීමේදී දෝෂයක් සිදුවිය',
      error: error.message
    })
  }
}

// Get all period balances (for history/debugging)
const getAllBalances = async (req, res) => {
  try {
    const balances = await PeriodBalance.find({})
      .sort({ periodEndDate: -1 })
      .limit(50) // Last 50 periods

    res.json({
      success: true,
      balances
    })
  } catch (error) {
    console.error('Error fetching balances:', error)
    res.status(500).json({
      success: false,
      message: 'ශේෂ ලබා ගැනීමේදී දෝෂයක් සිදුවිය'
    })
  }
}

// Update an existing saved period balance (recalculate from live transactions and optionally update date range)
const updateBalance = async (req, res) => {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'වලංගු නොවන වාර්තා අංකයකි'
      })
    }

    const existing = await PeriodBalance.findById(id)
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'සුරකින ලද වාර්තාව හමු නොවීය'
      })
    }

    const rawStart = req.body?.periodStartDate || existing.periodStartDate
    const rawEnd = req.body?.periodEndDate || existing.periodEndDate
    const normalizedStart = toSriLankaDayStart(rawStart) || new Date(rawStart)
    const normalizedEnd = toSriLankaDayEnd(rawEnd) || new Date(rawEnd)

    if (normalizedStart > normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: 'ආරම්භක දිනය අවසාන දිනයට වඩා පසු දිනයක් විය නොහැක.'
      })
    }

    // Check overlap against all OTHER saved periods
    const otherBalances = await PeriodBalance.find({ _id: { $ne: existing._id } }).lean()
    for (const doc of otherBalances) {
      const docStart = toSriLankaDayStart(doc.periodStartDate) || new Date(doc.periodStartDate)
      const docEnd = toSriLankaDayEnd(doc.periodEndDate) || new Date(doc.periodEndDate)
      if (docStart <= normalizedEnd && docEnd >= normalizedStart) {
        return res.status(409).json({
          success: false,
          message: `මෙම කාල සීමාව දැනටමත් සුරකින ලද වාර්තාවක් (${formatSlDateKey(docStart)} – ${formatSlDateKey(docEnd)}) සමඟ ගැටේ. කරුණාකර වෙනත් දින පරාසයක් තෝරන්න.`
        })
      }
    }

    const oldEndMs = new Date(existing.periodEndDate).getTime()
    existing.periodStartDate = normalizedStart
    existing.periodEndDate = normalizedEnd
    await existing.save()

    const earliestAffectedEnd = new Date(Math.min(oldEndMs, normalizedEnd.getTime()))
    const { updatedCount } = await recalculatePeriodsChronologically(earliestAffectedEnd)
    const refreshed = await PeriodBalance.findById(existing._id)
    const cascadedCount = Math.max(0, updatedCount - 1)

    res.json({
      success: true,
      message:
        cascadedCount > 0
          ? `වාර්තාව යාවත්කාලීන කරන ලදී (පසු වාර්තා ${cascadedCount} ක් ද ස්වයංක්‍රීයව යාවත්කාලීන විය)`
          : 'සුරකින ලද වාර්තාව සාර්ථකව යාවත්කාලීන කරන ලදී',
      balance: refreshed,
      cascadedCount
    })
  } catch (error) {
    console.error('Error updating balance:', error)
    res.status(500).json({
      success: false,
      message: 'වාර්තාව යාවත්කාලීන කිරීමේදී දෝෂයක් සිදුවිය',
      error: error.message
    })
  }
}

// Delete a saved period balance record
const deleteBalance = async (req, res) => {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'වලංගු නොවන වාර්තා අංකයකි'
      })
    }

    const deleted = await PeriodBalance.findByIdAndDelete(id)
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'සුරකින ලද වාර්තාව හමු නොවීය'
      })
    }

    const { updatedCount: cascadedCount } = await recalculatePeriodsChronologically(
      deleted.periodEndDate
    )

    res.json({
      success: true,
      message:
        cascadedCount > 0
          ? `සුරකින ලද වාර්තාව ඉවත් කරන ලදී (පසු වාර්තා ${cascadedCount} ක් යාවත්කාලීන විය)`
          : 'සුරකින ලද වාර්තාව සාර්ථකව ඉවත් කරන ලදී',
      cascadedCount
    })
  } catch (error) {
    console.error('Error deleting balance:', error)
    res.status(500).json({
      success: false,
      message: 'වාර්තාව ඉවත් කිරීමේදී දෝෂයක් සිදුවිය',
      error: error.message
    })
  }
}

module.exports = {
  getLastBalance,
  saveBalance,
  getAllBalances,
  updateBalance,
  deleteBalance
}
