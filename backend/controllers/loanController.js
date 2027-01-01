const Member = require("../models/Member");
const Loan = require("../models/Loan"); // Adjust the path to the Loan model if necessary
const LoanPrinciplePayment = require("../models/LoanPayment"); // Adjust the path to the Loan model if necessary
const LoanInterestPayment = require("../models/LoanInterestPayment"); // Adjust the path to the Loan model if necessary
const PenaltyIntPayment = require("../models/LoanPenaltyIntPayment"); // Adjust the path to the Loan model if necessary
const {
  getMembershipRuleSettings,
  computeLoanUnpaidInterestMonths,
  computeLoanDurationMonths,
  addCalendarMonths,
  evaluateLoanSuspension,
  findGuarantorOverdueSuspensions,
  findLoanOverdueBan,
} = require("../utils/settingsHelper");
const { buildMemberAllInfo } = require("./memberController");
const { getDisplayMemberName } = require("../utils/memberNameHelper");
const { buildSriLankaDateRange } = require("../utils/dateRangeHelper");

//create a loan
exports.createLoan = async (req, res) => {
  const loanData = req.body;
  try {
    // Ensure the loan number is unique
    const existingLoan = await Loan.findOne({
      loanNumber: loanData.loanNumber,
    });
    if (existingLoan) {
      return res.status(400).json({ 
        success: false,
        message: "මෙම ණය අංකය දැනටමත් භාවිතයේ ඇත" 
      });
    }

    if (!loanData.memberId || !loanData.guarantor1Id || !loanData.guarantor2Id) {
      return res.status(400).json({
        success: false,
        message: "අයදුම්කරු සහ ඇපකරුවන් දෙදෙනාම තෝරා ගත යුතුය",
      });
    }

    const borrowerIdStr = String(loanData.memberId);
    const g1IdStr = String(loanData.guarantor1Id);
    const g2IdStr = String(loanData.guarantor2Id);

    if (borrowerIdStr === g1IdStr || borrowerIdStr === g2IdStr) {
      return res.status(400).json({
        success: false,
        message: "අයදුම්කරු තමන්ටම ඇපකරුවෙකු විය නොහැක",
      });
    }

    if (g1IdStr === g2IdStr) {
      return res.status(400).json({
        success: false,
        message: "පළමු හා දෙවන ඇපකරුවන් එකම සාමාජිකයා විය නොහැක",
      });
    }

    const parsedLoanDate = loanData.loanDate ? new Date(loanData.loanDate) : new Date();
    const asOfDate = Number.isNaN(parsedLoanDate.getTime()) ? new Date() : parsedLoanDate;

    const [borrowerInfo, g1Info, g2Info] = await Promise.all([
      buildMemberAllInfo(loanData.memberId, { byObjectId: true, asOfDate }),
      buildMemberAllInfo(loanData.guarantor1Id, { byObjectId: true, asOfDate }),
      buildMemberAllInfo(loanData.guarantor2Id, { byObjectId: true, asOfDate }),
    ]);

    if (!borrowerInfo) {
      return res.status(404).json({
        success: false,
        message: "අයදුම්කරු සොයා ගත නොහැක",
      });
    }

    if (!borrowerInfo.loanEligibility.canApplyForLoan) {
      return res.status(400).json({
        success: false,
        message: borrowerInfo.loanEligibility.borrowerBlockers.map((b) => b.text).join(" | "),
        blockers: borrowerInfo.loanEligibility.borrowerBlockers,
      });
    }

    if (!g1Info) {
      return res.status(404).json({
        success: false,
        message: "පළමු ඇපකරු සොයා ගත නොහැක",
      });
    }

    if (!g1Info.loanEligibility.canBeGuarantor) {
      return res.status(400).json({
        success: false,
        message: `පළමු ඇපකරු: ${g1Info.loanEligibility.guarantorBlockers.map((b) => b.text).join(" | ")}`,
        blockers: g1Info.loanEligibility.guarantorBlockers,
      });
    }

    if (!g2Info) {
      return res.status(404).json({
        success: false,
        message: "දෙවන ඇපකරු සොයා ගත නොහැක",
      });
    }

    if (!g2Info.loanEligibility.canBeGuarantor) {
      return res.status(400).json({
        success: false,
        message: `දෙවන ඇපකරු: ${g2Info.loanEligibility.guarantorBlockers.map((b) => b.text).join(" | ")}`,
        blockers: g2Info.loanEligibility.guarantorBlockers,
      });
    }

    const newLoan = new Loan({ ...loanData });
    const savedLoan = await newLoan.save();
    res.status(201).json({
      success: true,
      message: "ණය සාර්ථකව සෑදීය",
      loan: savedLoan
    });
  } catch (error) {
    res
      .status(500)
      .json({ 
        success: false,
        message: "ණය නිර්මාණය කිරීමේදී දෝෂයක් සිදුවිය", 
        error: error.message 
      });
  }
};

/*** Get all active loans and unpaid months*/
exports.getActiveLoans = async (req, res) => {
  try {
    const [activeLoans, rules] = await Promise.all([
      Loan.find({
        loanRemainingAmount: { $gt: 0 },
      })
        .populate("memberId", "name member_id dateOfDeath nominalMember")
        .populate("guarantor1Id", "name member_id dateOfDeath nominalMember")
        .populate("guarantor2Id", "name member_id dateOfDeath nominalMember")
        .sort({ loanNumber: 1 }),
      getMembershipRuleSettings(),
    ]);

    const now = new Date();
    const activeLoansWithInterest = await Promise.all(
      activeLoans.map(async (loan) => {
        const lastInterestPayment = await LoanInterestPayment.findOne({
          loanId: loan._id,
        })
          .sort({ date: -1 })
          .select("date")
          .lean();

        const unpaidDuration = computeLoanUnpaidInterestMonths(
          loan.loanDate,
          lastInterestPayment?.date,
          now
        );
        const plainLoan = loan.toObject();
        if (plainLoan.memberId) {
          plainLoan.memberId.name = getDisplayMemberName(plainLoan.memberId, { withSuffix: true });
        }
        if (plainLoan.guarantor1Id) {
          plainLoan.guarantor1Id.name = getDisplayMemberName(plainLoan.guarantor1Id, { withSuffix: true });
        }
        if (plainLoan.guarantor2Id) {
          plainLoan.guarantor2Id.name = getDisplayMemberName(plainLoan.guarantor2Id, { withSuffix: true });
        }
        const loanSuspension = evaluateLoanSuspension({
          loan: plainLoan,
          unpaidInterestMonths: unpaidDuration,
          lastInterestPaymentDate: lastInterestPayment?.date || null,
          asOfDate: now,
          rules,
        });

        return {
          ...plainLoan,
          unpaidDuration,
          loanSuspension,
        };
      })
    );

    res.status(200).json({
      success: true,
      activeLoans: activeLoansWithInterest,
      loanRules: {
        borrowerThresholdMonths: rules.loanSuspendBorrowerMonths,
        guarantorThresholdMonths: rules.loanSuspendGuarantorMonths,
        maxDurationMonths: rules.loanMaxDurationMonths,
        overdueBanMonths: rules.loanOverdueBanMonths,
        monthlyInterestRate: rules.loanMonthlyInterestRate,
        penaltyInterestRate: rules.loanPenaltyInterestRate,
      },
    });
  } catch (error) {
    // console.error("Error fetching active loans:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching active loans",
      error: error.message,
    });
  }
};

//getting all loan info of a member
exports.getMemberLoanInfo = async (req, res) => {
  const { member_id } = req.params;
  let member, loan;
  try {
    member = await Member.findOne({ member_id }).select("_id name area mobile");
    if (member) {
      try {
        loan = await Loan.findOne({ memberId: member._id }).select(
          "_id loanRemainingAmount loanNumber"
        );
      } catch (error) {
        console.error("Error fetching loan:", error);
        res.status(500).json({
          success: false,
          message: "Error fetching loan",
          error: error.message,
        });
      }
    }
    // Send the active loans as the response
    res.status(200).json({
      success: true,
      member,
      loan,
    });
  } catch (error) {
    console.error("Error fetching member:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching member",
      error: error.message,
    });
  }
};

//get all payments of a member last loan for loan search
exports.getLoanOfMember = async (req, res) => {
  const { memberId } = req.params;

  try {
    // -------------------------------------------------------------
    //calculating interest for loan according to payment date
    // const calculateInterest = (
    //   loanDate,
    //   remainingAmount,
    //   lastInterestPaymentDate,
    //   paymentDate
    // ) => {
    //   if (!loanDate || !remainingAmount || !paymentDate)
    //     return { int: 0, penInt: 0 };
    //   const loanDateObj = new Date(loanDate);
    //   const lastIntPayDateObj = new Date(lastInterestPaymentDate || loanDate);
    //   const currentDate = new Date(paymentDate);
    //   const monthlyInterestRate = 0.03;
    //   const loanPeriodMonths = 10;

    //   let totalMonths =
    //     (currentDate.getFullYear() - loanDateObj.getFullYear()) * 12 +
    //     (currentDate.getMonth() - loanDateObj.getMonth());
    //   //adding one month if loan date is exceed
    //   if (currentDate.getDate() - loanDateObj.getDate() > 0) {
    //     totalMonths = totalMonths + 1;
    //   }
    //   //getting installment
    //   let loanInstallment = 0;
    //   if (totalMonths <= 10) {
    //     loanInstallment = totalMonths * 1000 - (10000 - remainingAmount);
    //   } else {
    //     loanInstallment = 10000 - remainingAmount;
    //   }

    //   let lastPaymentMonths =
    //     (lastIntPayDateObj.getFullYear() - loanDateObj.getFullYear()) * 12 +
    //     (lastIntPayDateObj.getMonth() - loanDateObj.getMonth());
    //   // //adding one month if loan date is exceed
    //   // if ((lastIntPayDateObj.getDate() - loanDateObj.getDate())>0) {
    //   //   lastPaymentMonths=lastPaymentMonths+1
    //   // }

    //   const interestUnpaidMonths = Math.max(totalMonths - lastPaymentMonths, 0);
    //   let penaltyMonths = 0;
    //   //checking loan is over due
    //   if (totalMonths > 10) {
    //     //penalty months
    //     const dueMonths = totalMonths - loanPeriodMonths;
    //     //checking if int payment has done before due
    //     if (interestUnpaidMonths > dueMonths) {
    //       penaltyMonths = dueMonths;
    //     } else {
    //       penaltyMonths = interestUnpaidMonths;
    //     }
    //   }
    //   const interest =
    //     remainingAmount * interestUnpaidMonths * monthlyInterestRate;
    //   const penaltyInterest =
    //     remainingAmount * penaltyMonths * monthlyInterestRate;
    //   return {
    //     int: Math.round(interest),
    //     penInt: Math.round(penaltyInterest),
    //     installment: Math.round(loanInstallment + interest + penaltyInterest),
    //   };
    // };
    // -------------------------------------------------------------

    const rules = await getMembershipRuleSettings();
    const [loan, guarantorSuspensions] = await Promise.all([
      Loan.find({ memberId, loanRemainingAmount: { $gt: 0 } })
        .populate({
          path: "memberId",
          select: "member_id name mobile",
        })
        .populate({
          path: "guarantor1Id",
          select: "member_id name mobile",
        })
        .populate({
          path: "guarantor2Id",
          select: "member_id name mobile",
        }),
      findGuarantorOverdueSuspensions({
        memberObjectId: memberId,
        LoanModel: Loan,
        LoanInterestPaymentModel: LoanInterestPayment,
        rules,
      }),
    ]);
    let principlePayments = [];
    let interestPayments = [];
    let penaltyIntPayments = [];
    let lastIntPaymentDate = "";
    if (loan && loan.length > 0) {
      principlePayments = await LoanPrinciplePayment.find({
        loanId: loan[0]?._id,
      }).select("date amount");
      interestPayments = await LoanInterestPayment.find({
        loanId: loan[0]?._id,
      }).select("date amount");
      penaltyIntPayments = await PenaltyIntPayment.find({
        loanId: loan[0]?._id,
      }).select("date amount");
      lastIntPaymentDate = await LoanInterestPayment.findOne({
        loanId: loan[0]?._id,
      })
        .sort({ date: -1 })
        .select("date");
    }

    // Helper function to group payments by date
    const groupByDate = (payments) => {
      return payments.reduce((acc, payment) => {
        if (payment.date) {
          const date = new Date(payment.date).toISOString().split("T")[0]; // Format date as YYYY-MM-DD
          if (!acc[date]) {
            acc[date] = [];
          }
          acc[date].push(payment);
        }
        return acc;
      }, {});
    };

    // Group payments by date
    const groupedPrinciplePayments = groupByDate(principlePayments);
    const groupedInterestPayments = groupByDate(interestPayments);
    const groupedPenaltyIntPayments = groupByDate(penaltyIntPayments);

    // Combine grouped payments into an array of objects
    const allDates = new Set([
      ...Object.keys(groupedPrinciplePayments),
      ...Object.keys(groupedInterestPayments),
      ...Object.keys(groupedPenaltyIntPayments),
    ]);
    const groupedPayments = Array.from(allDates).map((date) => ({
      date,
      principleAmount:
        groupedPrinciplePayments[date]?.reduce(
          (sum, payment) => sum + payment.amount,
          0
        ) || 0,
      interestAmount:
        groupedInterestPayments[date]?.reduce(
          (sum, payment) => sum + payment.amount,
          0
        ) || 0,
      penaltyInterestAmount:
        groupedPenaltyIntPayments[date]?.reduce(
          (sum, payment) => sum + payment.amount,
          0
        ) || 0,
    }));

    const activeLoan = loan[0] || null;
    const unpaidInterestMonths = activeLoan
      ? computeLoanUnpaidInterestMonths(activeLoan.loanDate, lastIntPaymentDate?.date)
      : 0;
    const loanSuspension = activeLoan
      ? evaluateLoanSuspension({
          loan: activeLoan.toObject ? activeLoan.toObject() : activeLoan,
          unpaidInterestMonths,
          lastInterestPaymentDate: lastIntPaymentDate?.date || null,
          rules,
        })
      : null;

    // Send the grouped payments in the response
    res.status(200).json({
      success: true,
      loan: activeLoan,
      groupedPayments,
      lastIntPaymentDate,
      loanSuspension,
      guarantorSuspensions,
      loanRules: {
        borrowerThresholdMonths: rules.loanSuspendBorrowerMonths,
        guarantorThresholdMonths: rules.loanSuspendGuarantorMonths,
        maxDurationMonths: rules.loanMaxDurationMonths,
        monthlyInterestRate: rules.loanMonthlyInterestRate,
        penaltyInterestRate: rules.loanPenaltyInterestRate,
      },
    });
  } catch (error) {
    console.error("Error fetching loan payments:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching loan payments",
      error: error.message,
    });
  }
};

// creating all payments for a loan
exports.createLoanPayments = async (req, res) => {
  const { loanId, amounts, date } = req.body;
  try {
    //creating new payments on loanPayments, loanInterestPayment, and loanPenaltyIntPayment
    const newPrinciplePayment = new LoanPrinciplePayment({
      loanId,
      amount: amounts.principle,
      date,
    });
    const newInterestPayment = new LoanInterestPayment({
      loanId,
      amount: amounts.interest,
      date,
    });
    const newPenaltyIntPayment = new PenaltyIntPayment({
      loanId,
      amount: amounts.penaltyInterest,
      date,
    });
    const savedPrinciplePayment = await newPrinciplePayment.save();
    const savedInterestPayment = await newInterestPayment.save();
    const savedPenaltyIntPayment = await newPenaltyIntPayment.save();

    //update loan remaining amount
    const updatedLoan = await Loan.findOneAndUpdate(
      { _id: loanId, loanRemainingAmount: { $gte: amounts.principle } }, // Ensure sufficient remaining amount
      { $inc: { loanRemainingAmount: -amounts.principle } }, // Reduce the remaining amount atomically
      { new: true, runValidators: true } // Return the updated document and apply validation
    );

    if (updatedLoan && updatedLoan.loanRemainingAmount <= 0 && !updatedLoan.settlementDate) {
      const parsedPayDate = date ? new Date(date) : new Date();
      updatedLoan.settlementDate = Number.isNaN(parsedPayDate.getTime()) ? new Date() : parsedPayDate;
      await updatedLoan.save();

      const rules = await getMembershipRuleSettings();
      const durationMonths = computeLoanDurationMonths(updatedLoan.loanDate, updatedLoan.settlementDate);
      if (durationMonths > rules.loanMaxDurationMonths) {
        const banUntil = addCalendarMonths(updatedLoan.settlementDate, rules.loanOverdueBanMonths);
        await Member.findByIdAndUpdate(updatedLoan.memberId, {
          isBlacklisted: true,
          blacklistedUntil: banUntil,
        });
      }
    }

    res.status(201).json({
      message: "Payment recorded successfully.",
      data: {
        savedPrinciplePayment,
        savedInterestPayment,
        savedPenaltyIntPayment,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Error updating loan payments", error });
  }
};

// Get loan payments report within date range
exports.getLoanPaymentsReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "Start date and end date are required"
      });
    }

    const dateRange = buildSriLankaDateRange(startDate, endDate);
    if (!dateRange || !dateRange.$gte || !dateRange.$lte) {
      return res.status(400).json({
        success: false,
        message: "Invalid date range"
      });
    }
    const start = dateRange.$gte;
    const end = dateRange.$lte;

    // Fetch all payment types within the date range
    const [principalPayments, interestPayments, penaltyPayments] = await Promise.all([
      LoanPrinciplePayment.find({
        date: { $gte: start, $lte: end }
      }).populate({
        path: 'loanId',
        populate: {
          path: 'memberId',
          select: 'name member_id'
        }
      }).sort({ date: -1 }),
      
      LoanInterestPayment.find({
        date: { $gte: start, $lte: end }
      }).populate({
        path: 'loanId',
        populate: {
          path: 'memberId',
          select: 'name member_id'
        }
      }).sort({ date: -1 }),
      
      PenaltyIntPayment.find({
        date: { $gte: start, $lte: end }
      }).populate({
        path: 'loanId',
        populate: {
          path: 'memberId',
          select: 'name member_id'
        }
      }).sort({ date: -1 })
    ]);

    // Combine and organize payments by date and loan
    const paymentMap = new Map();

    // Add principal payments
    principalPayments.forEach(payment => {
      const key = `${payment.date.toDateString()}-${payment.loanId._id}`;
      if (!paymentMap.has(key)) {
        paymentMap.set(key, {
          _id: payment._id, // Add payment ID for edit/delete operations
          paymentDate: payment.date,
          loanId: payment.loanId,
          memberId: payment.loanId.memberId,
          principalAmount: 0,
          interestAmount: 0,
          penaltyInterestAmount: 0,
          amount: 0
        });
      }
      const paymentRecord = paymentMap.get(key);
      paymentRecord.principalAmount += payment.amount;
      paymentRecord.amount += payment.amount;
    });

    // Add interest payments
    interestPayments.forEach(payment => {
      const key = `${payment.date.toDateString()}-${payment.loanId._id}`;
      if (!paymentMap.has(key)) {
        paymentMap.set(key, {
          _id: payment._id, // Use interest payment ID if principal doesn't exist
          paymentDate: payment.date,
          loanId: payment.loanId,
          memberId: payment.loanId.memberId,
          principalAmount: 0,
          interestAmount: 0,
          penaltyInterestAmount: 0,
          amount: 0
        });
      }
      const paymentRecord = paymentMap.get(key);
      paymentRecord.interestAmount += payment.amount;
      paymentRecord.amount += payment.amount;
    });

    // Add penalty interest payments
    penaltyPayments.forEach(payment => {
      const key = `${payment.date.toDateString()}-${payment.loanId._id}`;
      if (!paymentMap.has(key)) {
        paymentMap.set(key, {
          _id: payment._id, // Use penalty payment ID if others don't exist
          paymentDate: payment.date,
          loanId: payment.loanId,
          memberId: payment.loanId.memberId,
          principalAmount: 0,
          interestAmount: 0,
          penaltyInterestAmount: 0,
          amount: 0
        });
      }
      const paymentRecord = paymentMap.get(key);
      paymentRecord.penaltyInterestAmount += payment.amount;
      paymentRecord.amount += payment.amount;
    });

    // Convert map to array and sort by date (newest first)
    const payments = Array.from(paymentMap.values()).sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));

    res.status(200).json({
      success: true,
      payments,
      summary: {
        totalPayments: payments.length,
        totalAmount: payments.reduce((sum, p) => sum + p.amount, 0),
        totalPrincipal: payments.reduce((sum, p) => sum + p.principalAmount, 0),
        totalInterest: payments.reduce((sum, p) => sum + p.interestAmount, 0),
        totalPenaltyInterest: payments.reduce((sum, p) => sum + p.penaltyInterestAmount, 0)
      }
    });

  } catch (error) {
    console.error("Error fetching loan payments report:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching loan payments report",
      error: error.message
    });
  }
};

// Update loan payment
exports.updateLoanPayment = async (req, res) => {
  try {
    const { paymentId } = req.params;
    const { principalAmount, interestAmount, penaltyInterestAmount, paymentDate, amount } = req.body;

    // Find the principal payment first
    const principalPayment = await LoanPrinciplePayment.findById(paymentId);
    
    if (!principalPayment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found"
      });
    }

    const originalDate = principalPayment.date;
    const loanId = principalPayment.loanId;
    const newDate = new Date(paymentDate);

    // Update principal payment
    principalPayment.amount = principalAmount;
    principalPayment.date = newDate;
    await principalPayment.save();

    // Find and update interest payment using original date
    const interestPayment = await LoanInterestPayment.findOne({
      loanId: loanId,
      date: {
        $gte: new Date(originalDate.getFullYear(), originalDate.getMonth(), originalDate.getDate()),
        $lt: new Date(originalDate.getFullYear(), originalDate.getMonth(), originalDate.getDate() + 1)
      }
    });

    if (interestPayment) {
      interestPayment.amount = interestAmount;
      interestPayment.date = newDate;
      await interestPayment.save();
    }

    // Find and update penalty payment using original date
    const penaltyPayment = await PenaltyIntPayment.findOne({
      loanId: loanId,
      date: {
        $gte: new Date(originalDate.getFullYear(), originalDate.getMonth(), originalDate.getDate()),
        $lt: new Date(originalDate.getFullYear(), originalDate.getMonth(), originalDate.getDate() + 1)
      }
    });

    if (penaltyPayment) {
      penaltyPayment.amount = penaltyInterestAmount;
      penaltyPayment.date = newDate;
      await penaltyPayment.save();
    }

    res.status(200).json({
      success: true,
      message: "Payment updated successfully"
    });

  } catch (error) {
    console.error("Error updating payment:", error);
    res.status(500).json({
      success: false,
      message: "Error updating payment",
      error: error.message
    });
  }
};

// Delete loan payment
exports.deleteLoanPayment = async (req, res) => {
  try {
    const { paymentId } = req.params;

    // Find the principal payment to get loan info
    const principalPayment = await LoanPrinciplePayment.findById(paymentId);
    
    if (!principalPayment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found"
      });
    }

    const paymentDate = principalPayment.date;
    const loanId = principalPayment.loanId;
    const principalAmountToRestore = principalPayment.amount;

    // Delete all payment records for this date and loan
    await Promise.all([
      LoanPrinciplePayment.deleteOne({ _id: paymentId }),
      LoanInterestPayment.deleteOne({
        loanId: loanId,
        date: paymentDate
      }),
      PenaltyIntPayment.deleteOne({
        loanId: loanId,
        date: paymentDate
      })
    ]);

    // Restore the loan remaining amount (and clear settlementDate if loan becomes active again)
    const restoreUpdate = { $inc: { loanRemainingAmount: principalAmountToRestore } };
    if (principalAmountToRestore > 0) {
      restoreUpdate.$unset = { settlementDate: "" };
    }
    const updatedLoan = await Loan.findByIdAndUpdate(loanId, restoreUpdate, { new: true });

    if (principalAmountToRestore > 0 && updatedLoan?.memberId) {
      const rules = await getMembershipRuleSettings();
      const remainingBan = await findLoanOverdueBan({
        memberObjectId: updatedLoan.memberId,
        LoanModel: Loan,
        LoanPrinciplePaymentModel: LoanPrinciplePayment,
        LoanInterestPaymentModel: LoanInterestPayment,
        rules,
      });
      await Member.findByIdAndUpdate(
        updatedLoan.memberId,
        remainingBan
          ? { isBlacklisted: true, blacklistedUntil: remainingBan.banUntil }
          : { isBlacklisted: false, blacklistedUntil: null }
      );
    }

    res.status(200).json({
      success: true,
      message: "Payment deleted successfully"
    });

  } catch (error) {
    console.error("Error deleting payment:", error);
    res.status(500).json({
      success: false,
      message: "Error deleting payment",
      error: error.message
    });
  }
};

// Update a loan - DISABLED (No editing allowed)
exports.updateLoan = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: "ණය සංස්කරණය කිරීම අනුමත නොවේ"
  });
};

// Delete a loan
exports.deleteLoan = async (req, res) => {
  try {
    const { id } = req.params;

    // Find the loan by ID
    const loan = await Loan.findById(id);
    if (!loan) {
      return res.status(404).json({
        success: false,
        message: "ණය සොයා ගත නොහැක"
      });
    }

    // Check if loan was created today (same day restriction)
    const today = new Date();
    const loanDate = new Date(loan.loanDate);
    const isToday = today.toDateString() === loanDate.toDateString();

    if (!isToday) {
      return res.status(400).json({
        success: false,
        message: "අද දිනයේ එකතු කරන ලද ණය පමණක් ඉවත් කළ හැක"
      });
    }

    // Check if loan has any payments
    const hasPayments = await LoanPrinciplePayment.exists({ loanId: id }) ||
                        await LoanInterestPayment.exists({ loanId: id }) ||
                        await PenaltyIntPayment.exists({ loanId: id });

    if (hasPayments) {
      return res.status(400).json({
        success: false,
        message: "ගෙවීම් සහිත ණය ඉවත් කළ නොහැක. කරුණාකර මුලින් සියලුම ගෙවීම් ඉවත් කරන්න."
      });
    }

    // Delete the loan
    await Loan.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: "ණය සාර්ථකව ඉවත් කරන ලදී"
    });
  } catch (error) {
    console.error("Error deleting loan:", error);
    res.status(500).json({
      success: false,
      message: "ණය ඉවත් කිරීමේදී දෝෂයක් සිදුවිය",
      error: error.message
    });
  }
};

// Get a single loan by ID
exports.getLoanById = async (req, res) => {
  try {
    const { id } = req.params;

    const loan = await Loan.findById(id).populate("memberId", "name member_id");
    if (!loan) {
      return res.status(404).json({
        success: false,
        message: "ණය සොයා ගත නොහැක"
      });
    }

    res.status(200).json({
      success: true,
      loan
    });
  } catch (error) {
    console.error("Error fetching loan:", error);
    res.status(500).json({
      success: false,
      message: "ණය ලබා ගැනීමේදී දෝෂයක් සිදුවිය",
      error: error.message
    });
  }
};

// Get next available loan number
exports.getNextLoanNumber = async (req, res) => {
  try {
    const currentYear = new Date().getFullYear().toString();

    // Count loans created this year (loanNumber starts with current year)
    const yearLoanCount = await Loan.countDocuments({
      loanNumber: { $regex: `^${currentYear}` }
    });

    const nextCount = yearLoanCount + 1;
    const nextLoanNumber = `${currentYear}${String(nextCount).padStart(2, '0')}`;

    res.status(200).json({
      success: true,
      nextLoanNumber,
      message: "ඊලග ණය අංකය සාර්ථකව ලබා ගන්නා ලදි"
    });

  } catch (error) {
    console.error("Error getting next loan number:", error);
    res.status(500).json({
      success: false,
      message: "ණය අංකය ලබා ගැනීමේදී දෝෂයක් සිදුවිය",
      error: error.message
    });
  }
};
