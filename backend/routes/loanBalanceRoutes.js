const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/authMiddleware')
const {
  getAllLoanBalances,
  saveOpeningBalance,
  getLoanBalanceSummary,
  saveLoanPeriodBalance,
  updateLoanPeriodBalance,
  deleteLoanPeriodBalance,
  createLoanFundTransaction,
  updateLoanFundTransaction,
  deleteLoanFundTransaction
} = require('../controllers/loanBalanceController')

const READ_ROLES = [
  'loan-treasurer',
  'auditor',
  'chairman',
  'super-admin',
  'secretary',
  'vice-chairman'
]

// Read routes
router.get('/all', authMiddleware(READ_ROLES), getAllLoanBalances)
router.get('/summary', authMiddleware(READ_ROLES), getLoanBalanceSummary)

// Write routes (strictly loan-treasurer only)
router.put('/opening', authMiddleware(['loan-treasurer']), saveOpeningBalance)
router.post('/save', authMiddleware(['loan-treasurer']), saveLoanPeriodBalance)

// Fund transaction routes (registered before /:id to avoid path collision)
router.post('/transactions', authMiddleware(['loan-treasurer']), createLoanFundTransaction)
router.put('/transactions/:id', authMiddleware(['loan-treasurer']), updateLoanFundTransaction)
router.delete('/transactions/:id', authMiddleware(['loan-treasurer']), deleteLoanFundTransaction)

// Saved period report update/delete
router.put('/:id', authMiddleware(['loan-treasurer']), updateLoanPeriodBalance)
router.delete('/:id', authMiddleware(['loan-treasurer']), deleteLoanPeriodBalance)

module.exports = router
