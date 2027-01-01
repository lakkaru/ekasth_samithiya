const mongoose = require('mongoose')

const loanPeriodBalanceSchema = new mongoose.Schema(
  {
    isOpeningBalance: {
      type: Boolean,
      default: false
    },
    periodStartDate: {
      type: Date,
      default: null
    },
    periodEndDate: {
      type: Date,
      required: true,
      unique: true
    },
    openingCashOnHand: {
      type: Number,
      default: 0
    },
    openingBankDeposit: {
      type: Number,
      default: 0
    },
    endingCashOnHand: {
      type: Number,
      required: true,
      default: 0
    },
    endingBankDeposit: {
      type: Number,
      required: true,
      default: 0
    },
    totalRepayments: {
      type: Number,
      default: 0
    },
    totalPrincipal: {
      type: Number,
      default: 0
    },
    totalInterest: {
      type: Number,
      default: 0
    },
    totalPenaltyInterest: {
      type: Number,
      default: 0
    },
    totalLoansIssued: {
      type: Number,
      default: 0
    },
    bankDeposits: {
      type: Number,
      default: 0
    },
    bankWithdrawals: {
      type: Number,
      default: 0
    },
    bankInterest: {
      type: Number,
      default: 0
    },
    bankCharges: {
      type: Number,
      default: 0
    },
    otherIncome: {
      type: Number,
      default: 0
    },
    otherExpense: {
      type: Number,
      default: 0
    },
    netCashFlow: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
)

loanPeriodBalanceSchema.index({ periodEndDate: -1 })

module.exports = mongoose.model('LoanPeriodBalance', loanPeriodBalanceSchema)
