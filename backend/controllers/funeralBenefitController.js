const Funeral = require("../models/Funeral");
const Member = require("../models/Member");
const Dependent = require("../models/Dependent");
const Loan = require("../models/Loan");
const LoanPayment = require("../models/LoanPayment");
const LoanInterestPayment = require("../models/LoanInterestPayment");
const LoanPenaltyIntPayment = require("../models/LoanPenaltyIntPayment");
const MembershipPayment = require("../models/MembershipPayment");
const FinePayment = require("../models/FinePayment");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const {
  getFuneralBenefitSettings,
  getLoanSettings,
  calculateLoanInterest,
} = require("../utils/settingsHelper");

const ALLOWED_BENEFIT_TYPES = [
  "regular",
  "suspended_50",
  "no_ceremony",
  "spouse_parent",
  "guest",
  "custom",
];

// Sanitize a numeric value into a finite non-negative number
const toNonNeg = (value, fallback = 0) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
};

// Parse YYYY-MM-DD safely at midday Sri Lanka time so UTC conversion never shifts the day
const parseSettlementDate = (input) => {
  if (!input) return new Date();
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const parsed = new Date(`${input.trim()}T12:00:00.000+05:30`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Resolve deceased person details from a populated Funeral document
const resolveDeceasedDetails = async (funeral) => {
  const member = funeral?.member_id;
  if (!member || !funeral?.deceased_id) {
    return {
      deceasedName: "හඳුනා නොගත්",
      deceasedRelationship: "",
      isMainMemberDeceased: false,
    };
  }

  if (String(funeral.deceased_id) === String(member._id)) {
    return {
      deceasedName: member.name || "සාමාජිකයා",
      deceasedRelationship: "සාමාජිකයා",
      isMainMemberDeceased: true,
    };
  }

  const dependents = Array.isArray(member.dependents) ? member.dependents : [];
  let dep = dependents.find((d) => String(d?._id) === String(funeral.deceased_id));
  if (!dep) {
    dep = await Dependent.findById(funeral.deceased_id)
      .select("name relationship")
      .lean();
  }

  if (dep) {
    return {
      deceasedName: dep.name || "යැපෙන්නා",
      deceasedRelationship: dep.relationship || "",
      isMainMemberDeceased: false,
    };
  }

  return {
    deceasedName: member.name || "හඳුනා නොගත්",
    deceasedRelationship: "",
    isMainMemberDeceased: false,
  };
};

// Sum collected coconuts and default market price from the funeral's extra donation collection
const getCollectedCoconutInfo = (funeral) => {
  const collection = funeral?.extraDonationCollection || {};
  const areas = Array.isArray(collection.areas) ? collection.areas : [];
  let collectedCoconuts = 0;

  areas.forEach((areaDoc) => {
    const members = Array.isArray(areaDoc?.members) ? areaDoc.members : [];
    members.forEach((m) => {
      if (m && m.coconutGiven) collectedCoconuts += 1;
    });
  });

  return {
    collectedCoconuts,
    coconutPrice: Number(collection.coconutPrice || 0),
    recordedAreasCount: areas.length,
  };
};

// Create/update a ledger document when amount > 0, or delete existing doc when amount <= 0
const upsertOrDeleteDoc = async (Model, existingId, amount, payload) => {
  if (amount > 0) {
    if (existingId) {
      const updated = await Model.findByIdAndUpdate(existingId, payload, {
        new: true,
        runValidators: true,
      });
      if (updated) return updated._id;
    }
    const created = await Model.create(payload);
    return created._id;
  }

  if (existingId) {
    await Model.findByIdAndDelete(existingId);
  }
  return null;
};

// Format a date as YYYY-MM-DD in Asia/Colombo (UTC+5:30)
const formatDateKey = (dateInput) => {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const sl = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  const y = sl.getUTCFullYear();
  const m = String(sl.getUTCMonth() + 1).padStart(2, "0");
  const day = String(sl.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

// Return end-of-day (23:59:59.999+05:30) for the given calendar date
const toEndOfDayAsOf = (dateInput) => {
  const key = formatDateKey(dateInput);
  if (!key) return new Date();
  const parsed = new Date(`${key}T23:59:59.999+05:30`);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

// Reconstruct member's active loan balance and interest strictly as of a historical date
const getHistoricalLoanAsOf = async (
  memberObjectId,
  asOfEndOfDay,
  excludeRefs = {}
) => {
  const candidateLoans = await Loan.find({
    memberId: memberObjectId,
    loanDate: { $lte: asOfEndOfDay },
  })
    .sort({ loanDate: -1 })
    .lean();

  if (!candidateLoans.length) return null;

  const loanSettings = await getLoanSettings();

  for (const loan of candidateLoans) {
    const principleQuery = {
      loanId: loan._id,
      date: { $lte: asOfEndOfDay },
    };
    if (excludeRefs?.loanPrinciplePaymentId) {
      principleQuery._id = { $ne: excludeRefs.loanPrinciplePaymentId };
    }
    const priorPrincipalPayments = await LoanPayment.find(principleQuery)
      .select("amount")
      .lean();
    const totalPaidPrincipal = priorPrincipalPayments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );
    const remainingAsOf = Math.max(
      0,
      Math.round(Number(loan.loanAmount || 0) - totalPaidPrincipal)
    );

    if (remainingAsOf > 0) {
      const interestQuery = {
        loanId: loan._id,
        date: { $lte: asOfEndOfDay },
      };
      if (excludeRefs?.loanInterestPaymentId) {
        interestQuery._id = { $ne: excludeRefs.loanInterestPaymentId };
      }
      const lastIntPayment = await LoanInterestPayment.findOne(interestQuery)
        .sort({ date: -1 })
        .select("date")
        .lean();

      const calcInt = calculateLoanInterest({
        loanDate: loan.loanDate,
        loanAmount: loan.loanAmount,
        remainingAmount: remainingAsOf,
        lastIntPaymentDate: lastIntPayment?.date,
        paymentDate: asOfEndOfDay,
        loanSettings,
      });

      return {
        _id: loan._id,
        loanNumber: loan.loanNumber,
        loanAmount: Number(loan.loanAmount || 0),
        loanRemainingAmount: remainingAsOf,
        currentLiveRemaining: Number(loan.loanRemainingAmount || 0),
        loanDate: loan.loanDate,
        unpaidInterest: Math.max(0, Math.round(calcInt?.int || 0)),
        penaltyInterest: Math.max(0, Math.round(calcInt?.penInt || 0)),
        unpaidMonths: Number(calcInt?.interestUnpaidMonths || 0),
      };
    }
  }

  return null;
};

// Safely delete a ledger document by ID if present
const safeDeleteById = async (Model, id) => {
  if (!id) return;
  try {
    await Model.findByIdAndDelete(id);
  } catch (err) {
    console.error(`Error deleting ${Model.modelName} (${id}):`, err.message);
  }
};

// GET /funeral/benefitSettlement/:funeralId
exports.getFuneralBenefitSettlement = async (req, res) => {
  try {
    const { funeralId } = req.params;
    if (!funeralId || funeralId === "undefined" || funeralId === "null") {
      return res.status(400).json({
        success: false,
        message: "වලංගු අවමංගල්‍ය අංකයක් ලබා දෙන්න.",
      });
    }

    const funeral = await Funeral.findById(funeralId)
      .populate({
        path: "member_id",
        select: "name member_id area mobile nic dateOfDeath nominalMember dependents",
        populate: {
          path: "dependents",
          select: "name relationship nic dateOfDeath _id",
        },
      })
      .lean();

    if (!funeral) {
      return res.status(404).json({
        success: false,
        message: "අවමංගල්‍ය වාර්තාව හමු නොවීය.",
      });
    }

    const member = funeral.member_id;
    if (!member) {
      return res.status(404).json({
        success: false,
        message: "මෙම අවමංගල්‍යයට අදාළ සාමාජිකයා හමු නොවීය.",
      });
    }

    // Lazy-require to avoid circular dependency with memberController
    const { buildMemberAllInfo } = require("./memberController");

    const savedSettlement = funeral.benefitSettlement?.settledDate
      ? funeral.benefitSettlement
      : null;
    const savedRefs = savedSettlement?.ledgerRefs || {};
    const excludePaymentIds = [
      savedRefs.membershipPaymentId,
      savedRefs.finePaymentId,
    ].filter(Boolean);

    const funeralAsOf = toEndOfDayAsOf(funeral.date);
    const asOfDateKey = formatDateKey(funeral.date);

    const [defaultSettings, memberInfo, deceasedInfo, historicalLoan] =
      await Promise.all([
        getFuneralBenefitSettings(),
        buildMemberAllInfo(member._id, {
          byObjectId: true,
          asOfDate: funeralAsOf,
          strictAsOf: true,
          excludePaymentIds,
        }),
        resolveDeceasedDetails(funeral),
        getHistoricalLoanAsOf(member._id, funeralAsOf, savedRefs),
      ]);

    const extraDonationSummary = getCollectedCoconutInfo(funeral);

    let linkedLoan = null;
    if (savedSettlement?.deductions?.loanId) {
      linkedLoan = await Loan.findById(savedSettlement.deductions.loanId)
        .select("_id loanNumber loanAmount loanRemainingAmount loanDate settlementDate")
        .lean();
    }

    const liveDues = {
      asOfDate: asOfDateKey,
      membershipDue: Math.max(0, Math.round(memberInfo?.currentMembershipDue || 0)),
      rawMembershipDue: Math.round(memberInfo?.currentMembershipDue || 0),
      fineDue: Math.max(0, Math.round(memberInfo?.currentFineDue || 0)),
      rawFineDue: Math.round(memberInfo?.currentFineDue || 0),
      activeLoan: historicalLoan,
      linkedLoan,
    };

    const suggestedRecipient = deceasedInfo.isMainMemberDeceased
      ? {
          name: member.nominalMember?.name || "",
          nic: member.nominalMember?.nic || "",
          relationship: member.nominalMember?.relationship || "",
        }
      : {
          name: member.name || "",
          nic: member.nic || "",
          relationship: "සාමාජිකයා",
        };

    return res.status(200).json({
      success: true,
      funeral: {
        _id: funeral._id,
        date: funeral.date,
        deceasedName: deceasedInfo.deceasedName,
        deceasedRelationship: deceasedInfo.deceasedRelationship,
        isMainMemberDeceased: deceasedInfo.isMainMemberDeceased,
      },
      member: {
        _id: member._id,
        member_id: member.member_id,
        name: member.name,
        area: member.area,
        mobile: member.mobile,
        nic: member.nic || "",
        nominalMember: member.nominalMember || null,
      },
      standing: memberInfo?.membershipStanding || null,
      liveDues,
      extraDonationSummary,
      defaultSettings,
      suggestedRecipient,
      settlement: savedSettlement,
    });
  } catch (error) {
    console.error("Error fetching funeral benefit settlement:", error);
    return res.status(500).json({
      success: false,
      message: "අවමංගල්‍ය ප්‍රතිලාභ තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය.",
      error: error.message,
    });
  }
};

// PUT /funeral/benefitSettlement/:funeralId
exports.saveFuneralBenefitSettlement = async (req, res) => {
  try {
    const { funeralId } = req.params;
    const body = req.body || {};

    const funeral = await Funeral.findById(funeralId).populate({
      path: "member_id",
      select: "name member_id area mobile nic dateOfDeath nominalMember dependents",
      populate: {
        path: "dependents",
        select: "name relationship nic dateOfDeath _id",
      },
    });

    if (!funeral) {
      return res.status(404).json({
        success: false,
        message: "අවමංගල්‍ය වාර්තාව හමු නොවීය.",
      });
    }

    const member = funeral.member_id;
    if (!member) {
      return res.status(404).json({
        success: false,
        message: "මෙම අවමංගල්‍යයට අදාළ සාමාජිකයා හමු නොවීය.",
      });
    }

    const settledDate = parseSettlementDate(body.settledDate);
    if (!settledDate) {
      return res.status(400).json({
        success: false,
        message: "වලංගු ගෙවීම් දිනයක් ඇතුළත් කරන්න.",
      });
    }

    const benefitType = ALLOWED_BENEFIT_TYPES.includes(body.benefitType)
      ? body.benefitType
      : "regular";
    const grossBenefitAmount = Math.round(toNonNeg(body.grossBenefitAmount));
    const entitledCoconuts = Math.round(toNonNeg(body.entitledCoconuts));
    const riceKg = toNonNeg(body.riceKg);

    const rawDeductions = body.deductions || {};
    const membershipDue = Math.round(toNonNeg(rawDeductions.membershipDue));
    const fineDue = Math.round(toNonNeg(rawDeductions.fineDue));
    const loanPrinciple = Math.round(toNonNeg(rawDeductions.loanPrinciple));
    const loanInterest = Math.round(toNonNeg(rawDeductions.loanInterest));
    const loanPenaltyInterest = Math.round(toNonNeg(rawDeductions.loanPenaltyInterest));
    const coconutMarketPrice = toNonNeg(rawDeductions.coconutMarketPrice);
    // Derive extra/shortfall from givenCoconuts - entitledCoconuts (fallback to extraCoconutsQty for older clients)
    const givenCoconuts =
      body.givenCoconuts !== undefined && body.givenCoconuts !== null && body.givenCoconuts !== ""
        ? Math.round(toNonNeg(body.givenCoconuts))
        : entitledCoconuts + Math.round(toNonNeg(rawDeductions.extraCoconutsQty));
    const coconutDiff = givenCoconuts - entitledCoconuts;
    const extraCoconutsQty = coconutDiff > 0 ? coconutDiff : 0;
    const shortfallCoconutsQty = coconutDiff < 0 ? Math.abs(coconutDiff) : 0;
    const extraCoconutsAmount = Math.round(extraCoconutsQty * coconutMarketPrice);
    const coconutShortfallAmount = Math.round(shortfallCoconutsQty * coconutMarketPrice);
    const storeKeeperCharge = Math.round(toNonNeg(rawDeductions.storeKeeperCharge));
    const speakerOperatorCharge = Math.round(toNonNeg(rawDeductions.speakerOperatorCharge));
    const speakerHireAmount = Math.round(toNonNeg(rawDeductions.speakerHireAmount));
    const otherDeductionAmount = Math.round(toNonNeg(rawDeductions.otherDeductionAmount));
    const otherDeductionNote = String(rawDeductions.otherDeductionNote || "").trim();

    const paidToName = String(body.paidToName || "").trim();
    const paidToNic = String(body.paidToNic || "").trim();
    const paidToRelationship = String(body.paidToRelationship || "").trim();
    const remarks = String(body.remarks || "").trim();

    const totalCashBenefitAmount = grossBenefitAmount + coconutShortfallAmount;
    const totalDeductions =
      membershipDue +
      fineDue +
      loanPrinciple +
      loanInterest +
      loanPenaltyInterest +
      extraCoconutsAmount +
      storeKeeperCharge +
      speakerOperatorCharge +
      speakerHireAmount +
      otherDeductionAmount;
    const netPayableAmount = totalCashBenefitAmount - totalDeductions;

    const isHistoricalRecord = Boolean(body.isHistoricalRecord);
    const prevSettlement = funeral.benefitSettlement?.settledDate
      ? funeral.benefitSettlement.toObject()
      : null;
    const prevWasHistorical = Boolean(prevSettlement?.isHistoricalRecord);
    const prevRefs = prevSettlement?.ledgerRefs || {};
    const prevLoanId = prevSettlement?.deductions?.loanId || null;
    const prevLoanPrinciple = Math.round(
      toNonNeg(prevSettlement?.deductions?.loanPrinciple)
    );

    const hasLoanDeduction =
      loanPrinciple > 0 || loanInterest > 0 || loanPenaltyInterest > 0;

    const deceasedInfo = await resolveDeceasedDetails(funeral);
    const deceasedName = deceasedInfo.deceasedName || member.name;
    const invoiceNumber =
      prevSettlement?.invoiceNumber ||
      `FB-${settledDate.getFullYear()}-${String(member.member_id).padStart(3, "0")}-${funeral._id
        .toString()
        .slice(-4)
        .toUpperCase()}`;

    // Historical-only settlement: save record & invoice without touching ledger or loan balances
    if (isHistoricalRecord) {
      // If switching from a previously live settlement to historical-only, reverse its old ledger effects
      if (prevSettlement && !prevWasHistorical) {
        if (prevLoanId && prevLoanPrinciple > 0) {
          const prevLoan = await Loan.findById(prevLoanId);
          if (prevLoan) {
            prevLoan.loanRemainingAmount =
              Number(prevLoan.loanRemainingAmount || 0) + prevLoanPrinciple;
            if (prevRefs.loanSettledByThis && prevLoan.loanRemainingAmount > 0) {
              prevLoan.settlementDate = undefined;
            }
            await prevLoan.save();
          }
        }
        await Promise.all([
          safeDeleteById(Expense, prevRefs.benefitExpenseId),
          safeDeleteById(MembershipPayment, prevRefs.membershipPaymentId),
          safeDeleteById(FinePayment, prevRefs.finePaymentId),
          safeDeleteById(LoanPayment, prevRefs.loanPrinciplePaymentId),
          safeDeleteById(LoanInterestPayment, prevRefs.loanInterestPaymentId),
          safeDeleteById(LoanPenaltyIntPayment, prevRefs.loanPenaltyPaymentId),
          safeDeleteById(Income, prevRefs.extraCoconutsIncomeId),
          safeDeleteById(Income, prevRefs.speakerHireIncomeId),
          safeDeleteById(Income, prevRefs.serviceChargesRecoveryIncomeId),
          safeDeleteById(Expense, prevRefs.storeKeeperExpenseId),
          safeDeleteById(Expense, prevRefs.speakerOperatorExpenseId),
          safeDeleteById(Income, prevRefs.otherDeductionIncomeId),
          safeDeleteById(Expense, prevRefs.coconutShortfallExpenseId),
        ]);
      }

      let histLoanId = rawDeductions.loanId || null;
      let histLoanNumber = String(rawDeductions.loanNumber || "").trim();
      if (hasLoanDeduction && histLoanId && !histLoanNumber) {
        const histLoanDoc = await Loan.findById(histLoanId)
          .select("loanNumber")
          .lean();
        histLoanNumber = histLoanDoc?.loanNumber || "";
      }

      funeral.benefitSettlement = {
        settledDate,
        isHistoricalRecord: true,
        benefitType,
        grossBenefitAmount,
        entitledCoconuts,
        givenCoconuts,
        riceKg,
        shortfallCoconutsQty,
        coconutShortfallAmount,
        totalCashBenefitAmount,
        deductions: {
          membershipDue,
          fineDue,
          loanId: hasLoanDeduction ? histLoanId : null,
          loanNumber: hasLoanDeduction ? histLoanNumber : "",
          loanPrinciple,
          loanInterest,
          loanPenaltyInterest,
          extraCoconutsQty,
          coconutMarketPrice,
          extraCoconutsAmount,
          storeKeeperCharge,
          speakerOperatorCharge,
          speakerHireAmount,
          otherDeductionAmount,
          otherDeductionNote,
        },
        totalDeductions,
        netPayableAmount,
        paidToName,
        paidToNic,
        paidToRelationship,
        remarks,
        invoiceNumber,
        ledgerRefs: {
          benefitExpenseId: null,
          membershipPaymentId: null,
          finePaymentId: null,
          loanPrinciplePaymentId: null,
          loanInterestPaymentId: null,
          loanPenaltyPaymentId: null,
          loanSettledByThis: false,
          extraCoconutsIncomeId: null,
          speakerHireIncomeId: null,
          serviceChargesRecoveryIncomeId: null,
          storeKeeperExpenseId: null,
          speakerOperatorExpenseId: null,
          otherDeductionIncomeId: null,
          coconutShortfallExpenseId: null,
        },
        updatedBy: req.user?.member_id ?? null,
        updatedAt: new Date(),
      };

      funeral.markModified("benefitSettlement");
      await funeral.save();

      return res.status(200).json({
        success: true,
        message:
          "පැරණි අවමංගල්‍ය ප්‍රතිලාභ වාර්තාව ලෙජරයට නව සටහන් එකතු නොකර සුරකින ලදී.",
        settlement: funeral.benefitSettlement,
      });
    }

    let targetLoan = null;
    if (hasLoanDeduction) {
      const requestedLoanId = rawDeductions.loanId || (!prevWasHistorical ? prevLoanId : null);
      if (requestedLoanId) {
        targetLoan = await Loan.findById(requestedLoanId);
      }
      if (!targetLoan) {
        targetLoan = await Loan.findOne({
          memberId: member._id,
          loanRemainingAmount: { $gt: 0 },
        });
      }
      if (!targetLoan) {
        return res.status(400).json({
          success: false,
          message: "සාමාජිකයා සඳහා සක්‍රීය ණයක් හමු නොවීය.",
        });
      }

      const sameLoanAsPrevLive =
        !prevWasHistorical &&
        prevLoanId &&
        String(prevLoanId) === String(targetLoan._id);
      const effectiveRemaining =
        Number(targetLoan.loanRemainingAmount || 0) +
        (sameLoanAsPrevLive ? prevLoanPrinciple : 0);

      if (loanPrinciple > effectiveRemaining) {
        return res.status(400).json({
          success: false,
          message: `ණය මූලික මුදල ඉතිරි ශේෂය (රු. ${effectiveRemaining.toLocaleString()}) ඉක්මවිය නොහැක.`,
        });
      }
    }

    // 1. Reverse previous live loan principal balance before applying updated principal
    const sameLoanAsPrev =
      !prevWasHistorical &&
      prevLoanId &&
      targetLoan &&
      String(prevLoanId) === String(targetLoan._id);
    if (!prevWasHistorical && prevLoanId && prevLoanPrinciple > 0) {
      const prevLoan = sameLoanAsPrev ? targetLoan : await Loan.findById(prevLoanId);
      if (prevLoan) {
        prevLoan.loanRemainingAmount = Number(prevLoan.loanRemainingAmount || 0) + prevLoanPrinciple;
        if (prevRefs.loanSettledByThis && prevLoan.loanRemainingAmount > 0) {
          prevLoan.settlementDate = undefined;
        }
        if (!sameLoanAsPrev) {
          await prevLoan.save();
        }
      }
    }

    // 2. Apply new loan principal balance (if any)
    let loanSettledByThis = false;
    if (targetLoan && hasLoanDeduction) {
      targetLoan.loanRemainingAmount = Math.max(
        0,
        Number(targetLoan.loanRemainingAmount || 0) - loanPrinciple
      );
      if (targetLoan.loanRemainingAmount === 0 && !targetLoan.settlementDate) {
        targetLoan.settlementDate = settledDate;
        loanSettledByThis = true;
      }
      await targetLoan.save();
    }

    // 3. Synchronize accounting & member/loan payment ledger entries
    const benefitCategory =
      benefitType === "spouse_parent"
        ? "කලත්‍රයාගේ දෙමව්පිය මරණ ප්‍රතිලාභ ගෙවීම්"
        : "මරණ ප්‍රතිලාභ ගෙවීම්";

    const serviceChargesTotal = storeKeeperCharge + speakerOperatorCharge;

    const [
      benefitExpenseId,
      membershipPaymentId,
      finePaymentId,
      loanPrinciplePaymentId,
      loanInterestPaymentId,
      loanPenaltyPaymentId,
      extraCoconutsIncomeId,
      speakerHireIncomeId,
      serviceChargesRecoveryIncomeId,
      storeKeeperExpenseId,
      speakerOperatorExpenseId,
      otherDeductionIncomeId,
      coconutShortfallExpenseId,
    ] = await Promise.all([
      upsertOrDeleteDoc(Expense, prevRefs.benefitExpenseId, grossBenefitAmount, {
        date: settledDate,
        category: benefitCategory,
        amount: grossBenefitAmount,
        beneficiaryMemberId: member.member_id,
        description: `මරණ ප්‍රතිලාභ ගෙවීම - ${deceasedName} (${invoiceNumber})`,
      }),
      upsertOrDeleteDoc(MembershipPayment, prevRefs.membershipPaymentId, membershipDue, {
        date: settledDate,
        memberId: member._id,
        amount: membershipDue,
      }),
      upsertOrDeleteDoc(FinePayment, prevRefs.finePaymentId, fineDue, {
        date: settledDate,
        memberId: member._id,
        amount: fineDue,
        reason: "අවමංගල්‍ය ප්‍රතිලාභයෙන් අඩු කිරීම",
      }),
      targetLoan && hasLoanDeduction
        ? upsertOrDeleteDoc(LoanPayment, prevRefs.loanPrinciplePaymentId, loanPrinciple, {
            date: settledDate,
            loanId: targetLoan._id,
            amount: loanPrinciple,
          })
        : (safeDeleteById(LoanPayment, prevRefs.loanPrinciplePaymentId).then(() => null)),
      targetLoan && hasLoanDeduction
        ? upsertOrDeleteDoc(LoanInterestPayment, prevRefs.loanInterestPaymentId, loanInterest, {
            date: settledDate,
            loanId: targetLoan._id,
            amount: loanInterest,
          })
        : (safeDeleteById(LoanInterestPayment, prevRefs.loanInterestPaymentId).then(() => null)),
      targetLoan && hasLoanDeduction
        ? upsertOrDeleteDoc(
            LoanPenaltyIntPayment,
            prevRefs.loanPenaltyPaymentId,
            loanPenaltyInterest,
            {
              date: settledDate,
              loanId: targetLoan._id,
              amount: loanPenaltyInterest,
            }
          )
        : (safeDeleteById(LoanPenaltyIntPayment, prevRefs.loanPenaltyPaymentId).then(() => null)),
      upsertOrDeleteDoc(Income, prevRefs.extraCoconutsIncomeId, extraCoconutsAmount, {
        date: settledDate,
        category: "වෙනත් ආදායම්",
        amount: extraCoconutsAmount,
        description: `අතිරේක පොල් ගෙඩි ${extraCoconutsQty} × රු. ${coconutMarketPrice} - අවමංගල්‍ය ප්‍රතිලාභ (සාමාජික #${member.member_id})`,
      }),
      upsertOrDeleteDoc(Income, prevRefs.speakerHireIncomeId, speakerHireAmount, {
        date: settledDate,
        category: "ශබ්ද විකාශන කුලිය",
        amount: speakerHireAmount,
        description: `ශබ්ද විකාශන කුලිය - අවමංගල්‍ය ප්‍රතිලාභ (සාමාජික #${member.member_id} - ${member.name})`,
      }),
      upsertOrDeleteDoc(
        Income,
        prevRefs.serviceChargesRecoveryIncomeId,
        serviceChargesTotal,
        {
          date: settledDate,
          category: "වෙනත් ආදායම්",
          amount: serviceChargesTotal,
          description: `අවමංගල්‍ය ප්‍රතිලාභයෙන් අයකළ ගබඩා/ශබ්ද විකාශන සේවා ගාස්තු (සාමාජික #${member.member_id})`,
        }
      ),
      upsertOrDeleteDoc(Expense, prevRefs.storeKeeperExpenseId, storeKeeperCharge, {
        date: settledDate,
        category: "කම්කරු ගාස්තු",
        amount: storeKeeperCharge,
        description: `අවමංගල්‍ය භාණ්ඩ නිකුත් කිරීම - ගබඩා භාරකරු ගාස්තුව (සාමාජික #${member.member_id})`,
        paidTo: "ගබඩා භාරකරු",
      }),
      upsertOrDeleteDoc(
        Expense,
        prevRefs.speakerOperatorExpenseId,
        speakerOperatorCharge,
        {
          date: settledDate,
          category: "ශබ්ද විකාශන හසුරුවීම",
          amount: speakerOperatorCharge,
          description: `ශබ්ද විකාශන හසුරුවීමේ ගාස්තුව - අවමංගල්‍ය (සාමාජික #${member.member_id})`,
        }
      ),
      upsertOrDeleteDoc(Income, prevRefs.otherDeductionIncomeId, otherDeductionAmount, {
        date: settledDate,
        category: "වෙනත් ආදායම්",
        amount: otherDeductionAmount,
        description: `${otherDeductionNote || "වෙනත් අඩු කිරීම්"} - අවමංගල්‍ය ප්‍රතිලාභ (සාමාජික #${member.member_id})`,
      }),
      upsertOrDeleteDoc(
        Expense,
        prevRefs.coconutShortfallExpenseId,
        coconutShortfallAmount,
        {
          date: settledDate,
          category: "ද්‍රව්‍ය ආධාර හිග",
          amount: coconutShortfallAmount,
          beneficiaryMemberId: member.member_id,
          description: `පොල් ගෙඩි හිඟ ගෙවීම (ගෙඩි ${shortfallCoconutsQty} × රු. ${coconutMarketPrice}) - අවමංගල්‍ය ප්‍රතිලාභ (${invoiceNumber})`,
        }
      ),
    ]);

    funeral.benefitSettlement = {
      settledDate,
      isHistoricalRecord: false,
      benefitType,
      grossBenefitAmount,
      entitledCoconuts,
      givenCoconuts,
      riceKg,
      shortfallCoconutsQty,
      coconutShortfallAmount,
      totalCashBenefitAmount,
      deductions: {
        membershipDue,
        fineDue,
        loanId: targetLoan && hasLoanDeduction ? targetLoan._id : null,
        loanNumber: targetLoan && hasLoanDeduction ? targetLoan.loanNumber || "" : "",
        loanPrinciple,
        loanInterest,
        loanPenaltyInterest,
        extraCoconutsQty,
        coconutMarketPrice,
        extraCoconutsAmount,
        storeKeeperCharge,
        speakerOperatorCharge,
        speakerHireAmount,
        otherDeductionAmount,
        otherDeductionNote,
      },
      totalDeductions,
      netPayableAmount,
      paidToName,
      paidToNic,
      paidToRelationship,
      remarks,
      invoiceNumber,
      ledgerRefs: {
        benefitExpenseId,
        membershipPaymentId,
        finePaymentId,
        loanPrinciplePaymentId,
        loanInterestPaymentId,
        loanPenaltyPaymentId,
        loanSettledByThis,
        extraCoconutsIncomeId,
        speakerHireIncomeId,
        serviceChargesRecoveryIncomeId,
        storeKeeperExpenseId,
        speakerOperatorExpenseId,
        otherDeductionIncomeId,
        coconutShortfallExpenseId,
      },
      updatedBy: req.user?.member_id ?? null,
      updatedAt: new Date(),
    };

    funeral.markModified("benefitSettlement");
    await funeral.save();

    return res.status(200).json({
      success: true,
      message: "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සහ ගිණුම් වාර්තා සාර්ථකව සුරකින ලදී.",
      settlement: funeral.benefitSettlement,
    });
  } catch (error) {
    console.error("Error saving funeral benefit settlement:", error);
    return res.status(500).json({
      success: false,
      message: "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සුරැකීමේදී දෝෂයක් ඇති විය.",
      error: error.message,
    });
  }
};

// DELETE /funeral/benefitSettlement/:funeralId
exports.deleteFuneralBenefitSettlement = async (req, res) => {
  try {
    const { funeralId } = req.params;
    const funeral = await Funeral.findById(funeralId);
    if (!funeral) {
      return res.status(404).json({
        success: false,
        message: "අවමංගල්‍ය වාර්තාව හමු නොවීය.",
      });
    }

    const prevSettlement = funeral.benefitSettlement?.settledDate
      ? funeral.benefitSettlement.toObject()
      : null;

    if (prevSettlement) {
      const refs = prevSettlement.ledgerRefs || {};
      const prevLoanId = prevSettlement.deductions?.loanId;
      const prevLoanPrinciple = Math.round(
        toNonNeg(prevSettlement.deductions?.loanPrinciple)
      );

      if (!prevSettlement.isHistoricalRecord && prevLoanId && prevLoanPrinciple > 0) {
        const loan = await Loan.findById(prevLoanId);
        if (loan) {
          loan.loanRemainingAmount =
            Number(loan.loanRemainingAmount || 0) + prevLoanPrinciple;
          if (refs.loanSettledByThis && loan.loanRemainingAmount > 0) {
            loan.settlementDate = undefined;
          }
          await loan.save();
        }
      }

      await Promise.all([
        safeDeleteById(Expense, refs.benefitExpenseId),
        safeDeleteById(MembershipPayment, refs.membershipPaymentId),
        safeDeleteById(FinePayment, refs.finePaymentId),
        safeDeleteById(LoanPayment, refs.loanPrinciplePaymentId),
        safeDeleteById(LoanInterestPayment, refs.loanInterestPaymentId),
        safeDeleteById(LoanPenaltyIntPayment, refs.loanPenaltyPaymentId),
        safeDeleteById(Income, refs.extraCoconutsIncomeId),
        safeDeleteById(Income, refs.speakerHireIncomeId),
        safeDeleteById(Income, refs.serviceChargesRecoveryIncomeId),
        safeDeleteById(Expense, refs.storeKeeperExpenseId),
        safeDeleteById(Expense, refs.speakerOperatorExpenseId),
        safeDeleteById(Income, refs.otherDeductionIncomeId),
        safeDeleteById(Expense, refs.coconutShortfallExpenseId),
      ]);

      funeral.benefitSettlement = undefined;
      funeral.markModified("benefitSettlement");
      await funeral.save();
    }

    return res.status(200).json({
      success: true,
      message: "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සහ අදාළ ගිණුම් සටහන් ඉවත් කරන ලදී.",
    });
  } catch (error) {
    console.error("Error deleting funeral benefit settlement:", error);
    return res.status(500).json({
      success: false,
      message: "අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම ඉවත් කිරීමේදී දෝෂයක් ඇති විය.",
      error: error.message,
    });
  }
};
