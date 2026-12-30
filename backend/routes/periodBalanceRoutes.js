const express = require('express')
const authMiddleware = require('../middleware/authMiddleware')
const {
  getLastBalance,
  saveBalance,
  getAllBalances,
  updateBalance,
  deleteBalance
} = require('../controllers/periodBalanceController')

const router = express.Router()

// Get the last period balance before a specific date
router.get('/last-balance', authMiddleware(['treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getLastBalance)

// Save period balance
router.post('/save-balance', authMiddleware(['treasurer']), saveBalance)

// Get all period balances (for history/debugging)
router.get('/all-balances', authMiddleware(['treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getAllBalances)

// Update/recalculate a saved period balance record (treasurer only)
router.put('/:id', authMiddleware(['treasurer']), updateBalance)

// Delete a saved period balance record (treasurer only)
router.delete('/:id', authMiddleware(['treasurer']), deleteBalance)

module.exports = router
