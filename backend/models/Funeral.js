const mongoose = require("mongoose");

const FuneralSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
      // default: Date.now, // Default to the current date
    },
    member_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Member", // Reference the member collection
      default: null,
    },
    deceased_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dependent", // Reference the dependent collection
      default: null,
    },
    cemeteryAssignments: {
      type: Array,
      default: []
    },
    funeralAssignments: {
      type: Array,
      default: []
    },
    removedMembers: {
      type: Array,
      default: []
    },
    removedCemeteryMembers: {
      type: Array,
      default: []
    },
    removedFuneralMembers: {
      type: Array,
      default: []
    },
    assignmentAbsents: {
      type: Array,
      default: []
    },
    funeralWorkAbsents: {
      type: Array,
      default: []
    },
    cemeteryWorkAbsents: {
      type: Array,
      default: []
    },
    eventAbsents: {
      type: Array,
      default: []
    },
    exemptEventPresents: {
      type: [Number], // Exempt member IDs who attended the funeral event (never fined if absent)
      default: [],
    },
    extraDueMembers: {
      type: Array,
      default: []
    },
    extraDonationCollection: {
      donationAmount: { type: Number, default: null },
      coconutPrice: { type: Number, default: 0 },
      incomeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Income",
        default: null,
      },
      areas: [
        {
          area: { type: String, required: true },
          collectedDate: { type: Date, default: null },
          updatedAt: { type: Date, default: Date.now },
          members: [
            {
              member_id: { type: Number, required: true },
              name: { type: String, default: "" },
              status: {
                type: String,
                enum: [
                  "coconut_and_cash",
                  "cash_only",
                  "coconut_only",
                  "cash_no_coconut",
                  "unpaid",
                  "custom",
                ],
                default: "coconut_and_cash",
              },
              coconutGiven: { type: Boolean, default: true },
              cashPaid: { type: Number, default: 0, min: 0 },
              dueAmount: { type: Number, default: 0, min: 0 },
              remarks: { type: String, default: "" },
            },
          ],
        },
      ],
    },
    skipAttendanceFines: {
      type: Boolean,
      default: false
    },
    fineExemptAbsents: {
      type: [Number],
      default: []
    },
    benefitSettlement: {
      settledDate: { type: Date, default: null },
      isHistoricalRecord: { type: Boolean, default: false },
      benefitType: {
        type: String,
        enum: [
          "regular",
          "suspended_50",
          "no_ceremony",
          "spouse_parent",
          "guest",
          "custom",
        ],
        default: "regular",
      },
      grossBenefitAmount: { type: Number, default: 0, min: 0 },
      entitledCoconuts: { type: Number, default: 200, min: 0 },
      givenCoconuts: { type: Number, default: 200, min: 0 },
      riceKg: { type: Number, default: 125, min: 0 },
      shortfallCoconutsQty: { type: Number, default: 0, min: 0 },
      coconutShortfallAmount: { type: Number, default: 0, min: 0 },
      totalCashBenefitAmount: { type: Number, default: 0, min: 0 },
      deductions: {
        membershipDue: { type: Number, default: 0, min: 0 },
        fineDue: { type: Number, default: 0, min: 0 },
        loanId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Loan",
          default: null,
        },
        loanNumber: { type: String, default: "" },
        loanPrinciple: { type: Number, default: 0, min: 0 },
        loanInterest: { type: Number, default: 0, min: 0 },
        loanPenaltyInterest: { type: Number, default: 0, min: 0 },
        extraCoconutsQty: { type: Number, default: 0, min: 0 },
        coconutMarketPrice: { type: Number, default: 0, min: 0 },
        extraCoconutsAmount: { type: Number, default: 0, min: 0 },
        storeKeeperCharge: { type: Number, default: 0, min: 0 },
        speakerOperatorCharge: { type: Number, default: 0, min: 0 },
        speakerHireAmount: { type: Number, default: 0, min: 0 },
        otherDeductionAmount: { type: Number, default: 0, min: 0 },
        otherDeductionNote: { type: String, default: "" },
      },
      totalDeductions: { type: Number, default: 0, min: 0 },
      netPayableAmount: { type: Number, default: 0 },
      paidToName: { type: String, default: "" },
      paidToNic: { type: String, default: "" },
      paidToRelationship: { type: String, default: "" },
      remarks: { type: String, default: "" },
      invoiceNumber: { type: String, default: "" },
      ledgerRefs: {
        benefitExpenseId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Expense",
          default: null,
        },
        membershipPaymentId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "MembershipPayment",
          default: null,
        },
        finePaymentId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "FinePayment",
          default: null,
        },
        loanPrinciplePaymentId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "LoanPayment",
          default: null,
        },
        loanInterestPaymentId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "LoanInterestPayment",
          default: null,
        },
        loanPenaltyPaymentId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "LoanPenaltyIntPayment",
          default: null,
        },
        loanSettledByThis: { type: Boolean, default: false },
        extraCoconutsIncomeId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Income",
          default: null,
        },
        speakerHireIncomeId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Income",
          default: null,
        },
        serviceChargesRecoveryIncomeId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Income",
          default: null,
        },
        storeKeeperExpenseId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Expense",
          default: null,
        },
        speakerOperatorExpenseId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Expense",
          default: null,
        },
        otherDeductionIncomeId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Income",
          default: null,
        },
        coconutShortfallExpenseId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Expense",
          default: null,
        },
      },
      updatedBy: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
    },
    
  },
  {
    timestamps: true, // Automatically manage `createdAt` and `updatedAt` fields
  }
);

module.exports = mongoose.model("Funeral", FuneralSchema);
