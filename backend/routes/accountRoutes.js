const express = require("express");
const router = express.Router();
const { createReceipts, createBulkReceipts, updateReceipt, getReceiptsByDate, getReceiptDates, getReceiptsByMember, deleteReceipt } = require("../controllers/accountController");
const { addExpense, getExpenses, getExpenseSummary, getExpenseById, updateExpense, deleteExpense, getAllExpenses } = require("../controllers/expenseController");
const { addIncome, getIncomes, getIncomeById, updateIncome, deleteIncome, getIncomeStats } = require("../controllers/incomeController");
const authMiddleware = require("../middleware/authMiddleware");

// Get receipts by date
router.get("/receipts", authMiddleware(['treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getReceiptsByDate);

// Get distinct recorded payment dates
router.get("/receipt-dates", authMiddleware(['treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getReceiptDates);

// Search receipts across all dates by member ID
router.get("/receipts/by-member", authMiddleware(['treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getReceiptsByMember);

// Create new receipt
router.post("/receipts", authMiddleware(['treasurer']), createReceipts);

// Create bulk receipts (from scanned collection sheet)
router.post("/receipts/bulk", authMiddleware(['treasurer']), createBulkReceipts);

// Update existing receipt
router.put("/receipts", authMiddleware(['treasurer']), updateReceipt);

// Delete receipt - now only needs date and memberId
router.delete("/receipts/:id/:memberId", authMiddleware(['treasurer']), deleteReceipt);

// Expense routes
// Add a new expense
router.post("/expense", authMiddleware(["treasurer"]), addExpense);

// Get expenses with pagination and filtering
router.get("/expenses", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getExpenses);

// Get all expenses without pagination (for reports and views)
router.get("/expenses/all", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getAllExpenses);

// Get expense summary by category
router.get("/expense-summary", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getExpenseSummary);

// Get a single expense by ID
router.get("/expense/:id", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getExpenseById);

// Update an expense
router.put("/expense/:id", authMiddleware(["treasurer"]), updateExpense);

// Delete an expense
router.delete("/expense/:id", authMiddleware(["treasurer"]), deleteExpense);

// Income routes
// Add a new income
router.post("/income", authMiddleware(["treasurer"]), addIncome);

// Get incomes with pagination and filtering
router.get("/incomes", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getIncomes);

// Get income statistics
router.get("/income-stats", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getIncomeStats);

// Get a single income by ID
router.get("/income/:id", authMiddleware(["treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getIncomeById);

// Update an income
router.put("/income/:id", authMiddleware(["treasurer"]), updateIncome);

// Delete an income
router.delete("/income/:id", authMiddleware(["treasurer"]), deleteIncome);

//get all info about loans of member for new loan
// router.get(
//   "/memberInfo/:member_id",
//   authMiddleware(["loan-treasurer"]),
//   getMemberLoanInfo
// );
//create new loan
// router.post("/receipts", authMiddleware(['treasurer']), createReceipts);

//get all active loans
// router.get("/active-loans", authMiddleware(["loan-treasurer"]), getActiveLoans);
//get loan of a member
// router.get(
//   "/member/:memberId",
//   authMiddleware(["loan-treasurer"]),
//   getLoanOfMember
// );
//put all payments made for a loan
// router.post(
//   "/Payments",
//   authMiddleware(["loan-treasurer"]),
//   createLoanPayments
// );

module.exports = router;
