const mongoose = require('mongoose')

const loanFundTransactionSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
      index: true
    },
    type: {
      type: String,
      required: true,
      enum: [
        'bank_deposit',
        'bank_withdrawal',
        'bank_interest',
        'bank_charge',
        'other_income',
        'other_expense'
      ]
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    category: {
      type: String,
      trim: true,
      default: ''
    },
    description: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
)

module.exports = mongoose.model('LoanFundTransaction', loanFundTransactionSchema)
