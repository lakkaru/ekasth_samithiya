const mongoose = require('mongoose')
const PeriodBalance = require('../models/PeriodBalance')
const { SL_OFFSET_MS, toSriLankaDayStart, toSriLankaDayEnd } = require('../utils/dateRangeHelper')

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

    res.json({
      success: true,
      message: 'කාල සීමාවේ ශේෂය සාර්ථකව සුරකිණි',
      balance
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

    res.json({
      success: true,
      message: 'සුරකින ලද වාර්තාව සාර්ථකව ඉවත් කරන ලදී'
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
  deleteBalance
}
