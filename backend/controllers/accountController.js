const MembershipPayment = require("../models/MembershipPayment");
const FinePayment = require("../models/FinePayment");
const Member = require('../models/Member');

const COLOMBO_TZ = "Asia/Colombo";

/**
 * Format a Date or YYYY-MM-DD input into a YYYY-MM-DD string in Asia/Colombo time.
 */
function formatColomboDateKey(dateInput) {
  if (!dateInput) return null;
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim();
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: COLOMBO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Compute explicit Asia/Colombo start-of-day and end-of-day Date bounds.
 */
function getColomboDayRange(dateInput) {
  const key = formatColomboDateKey(dateInput);
  if (!key) return null;
  return {
    dateKey: key,
    startDate: new Date(`${key}T00:00:00.000+05:30`),
    endDate: new Date(`${key}T23:59:59.999+05:30`),
  };
}

// Get receipts by date
exports.getReceiptsByDate = async (req, res) => {
  try {
    const { date } = req.query;
    const range = getColomboDayRange(date);
    if (!range) {
      return res.status(400).json({ error: "Invalid date" });
    }
    const { startDate, endDate } = range;

    // Fetch both membership and fine payments for the date
    const [membershipPayments, finePayments] = await Promise.all([
      MembershipPayment.find({
        date: { $gte: startDate, $lte: endDate }
      })
      .populate('memberId', 'name member_id')
      .sort({ createdAt: -1 }),

      FinePayment.find({
        date: { $gte: startDate, $lte: endDate }
      })
      .populate('memberId', 'name member_id')
      .sort({ createdAt: -1 })
    ]);

    // Create a map to store aggregated payments by memberId
    const paymentMap = new Map();

    // Process membership payments - sum all payments for each member
    membershipPayments.forEach(mp => {
      if (!mp.memberId) return;
      const key = `${mp.memberId._id}`;
      if (paymentMap.has(key)) {
        // Add to existing total
        const existing = paymentMap.get(key);
        existing.memPayment += mp.amount;
        // Keep the most recent createdAt
        if (mp.createdAt > existing.createdAt) {
          existing.createdAt = mp.createdAt;
        }
      } else {
        // Create new entry
        paymentMap.set(key, {
          _id: mp._id,
          memberId: mp.memberId.member_id,
          name: mp.memberId.name,
          memPayment: mp.amount,
          finePayment: 0,
          member_Id: mp.memberId._id,
          date: mp.date,
          createdAt: mp.createdAt
        });
      }
    });

    // Process fine payments - sum all payments for each member
    finePayments.forEach(fp => {
      if (!fp.memberId) return;
      const key = `${fp.memberId._id}`;
      if (paymentMap.has(key)) {
        // Add to existing total
        const existing = paymentMap.get(key);
        existing.finePayment += fp.amount;
        // Keep the most recent createdAt
        if (fp.createdAt > existing.createdAt) {
          existing.createdAt = fp.createdAt;
        }
      } else {
        // Create new entry for fine payment
        paymentMap.set(key, {
          _id: fp._id,
          memberId: fp.memberId.member_id,
          name: fp.memberId.name,
          memPayment: 0,
          finePayment: fp.amount,
          member_Id: fp.memberId._id,
          date: fp.date,
          createdAt: fp.createdAt
        });
      }
    });

    // Convert map to array and sort by creation time
    const payments = Array.from(paymentMap.values())
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json(payments);
  } catch (error) {
    console.error("Error fetching receipts:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Create new receipt
exports.createReceipts = async (req, res) => {
  const { date, memberId, member_Id, memPayment, finePayment } = req.body;

  try {
    let savedMemPayment, savedFinePayment;

    // Create MembershipPayment record if memPayment exists
    if (memPayment > 0) {
      const newMembershipPayment = new MembershipPayment({
        date,
        memberId: member_Id,
        amount: memPayment,
      });
      savedMemPayment = await newMembershipPayment.save();
    }

    // Create FinePayment record if finePayment exists
    if (finePayment > 0) {
      const newFinePayment = new FinePayment({
        date,
        memberId: member_Id,
        amount: finePayment,
      });
      savedFinePayment = await newFinePayment.save();

      // Update member's due2023
      // const member = await Member.findById(member_Id);
      // if (member) {
      //   member.due2023 -= finePayment;
      //   await member.save();
      // }
    }

    res.status(200).json({
      message: "Payment recorded successfully",
      membershipPayment: savedMemPayment,
      finePayment: savedFinePayment,
    });
  } catch (error) {
    console.error("Error creating payment:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Delete receipt - delete all payments for a member on a specific date
exports.deleteReceipt = async (req, res) => {
  const { id, memberId } = req.params; // Only need date and memberId now

  try {
    const range = getColomboDayRange(id);
    if (!range) {
      return res.status(400).json({ error: "Invalid date" });
    }
    const { startDate, endDate } = range;

    // First, get the fine payments to calculate total for due2023 update
    const finePaymentsToDelete = await FinePayment.find({
      memberId: memberId,
      date: { $gte: startDate, $lte: endDate }
    });
    
    const totalFineDeleted = finePaymentsToDelete.reduce((sum, payment) => sum + payment.amount, 0);

    // Delete ALL payment records for the member on this date
    const [deletedMemPayments, deletedFinePayments] = await Promise.all([
      MembershipPayment.deleteMany({
        memberId: memberId,
        date: { $gte: startDate, $lte: endDate }
      }),
      FinePayment.deleteMany({
        memberId: memberId,
        date: { $gte: startDate, $lte: endDate }
      })
    ]);

    // If fine payments were deleted, update member's due2023
    if (totalFineDeleted > 0) {
      const member = await Member.findById(memberId);
      if (member) {
        member.due2023 += totalFineDeleted;
        await member.save();
      }
    }

    if (deletedMemPayments.deletedCount === 0 && deletedFinePayments.deletedCount === 0) {
      return res.status(404).json({ error: "No payments found to delete" });
    }

    res.json({ 
      message: `Successfully deleted ${deletedMemPayments.deletedCount} membership payments and ${deletedFinePayments.deletedCount} fine payments`,
      deletedMemPayments: deletedMemPayments.deletedCount,
      deletedFinePayments: deletedFinePayments.deletedCount
    });
  } catch (error) {
    console.error("Error deleting receipts:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Get all distinct recorded receipt payment dates (Colombo timezone) with member count & total amount
exports.getReceiptDates = async (req, res) => {
  try {
    const pipeline = [
      { $match: { date: { $ne: null } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$date", timezone: COLOMBO_TZ } },
          members: { $addToSet: "$memberId" },
          total: { $sum: { $ifNull: ["$amount", 0] } },
        },
      },
    ];

    const [mpGroups, fpGroups] = await Promise.all([
      MembershipPayment.aggregate(pipeline),
      FinePayment.aggregate(pipeline),
    ]);

    const dateMap = new Map();
    const mergeGroup = (group) => {
      if (!group || !group._id) return;
      let entry = dateMap.get(group._id);
      if (!entry) {
        entry = { date: group._id, memberSet: new Set(), totalAmount: 0 };
        dateMap.set(group._id, entry);
      }
      if (Array.isArray(group.members)) {
        group.members.forEach((id) => {
          if (id) entry.memberSet.add(String(id));
        });
      }
      entry.totalAmount += Number(group.total || 0);
    };

    mpGroups.forEach(mergeGroup);
    fpGroups.forEach(mergeGroup);

    const dates = Array.from(dateMap.values())
      .map((entry) => ({
        date: entry.date,
        memberCount: entry.memberSet.size,
        totalAmount: entry.totalAmount,
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    res.json({ dates });
  } catch (error) {
    console.error("Error fetching receipt dates:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Get all receipt payments across all dates for a specific member_id
exports.getReceiptsByMember = async (req, res) => {
  try {
    const raw = String(req.query.member_id || "").trim();
    const memberIdNum = Number(raw);
    if (!raw || !Number.isInteger(memberIdNum) || memberIdNum <= 0) {
      return res.status(400).json({ error: "Valid member_id is required" });
    }

    const member = await Member.findOne({ member_id: memberIdNum })
      .select("_id member_id name area status")
      .lean();

    if (!member) {
      return res.json({
        found: false,
        member: null,
        receipts: [],
        totals: { memPayment: 0, finePayment: 0, total: 0 },
      });
    }

    const [membershipPayments, finePayments] = await Promise.all([
      MembershipPayment.find({ memberId: member._id }).lean(),
      FinePayment.find({ memberId: member._id }).lean(),
    ]);

    const receiptMap = new Map();
    const getOrCreateEntry = (payment) => {
      const dateKey = formatColomboDateKey(payment.date);
      if (!dateKey) return null;
      let entry = receiptMap.get(dateKey);
      if (!entry) {
        entry = {
          dateKey,
          date: payment.date,
          memberId: member.member_id,
          member_Id: member._id,
          name: member.name,
          memPayment: 0,
          finePayment: 0,
        };
        receiptMap.set(dateKey, entry);
      }
      return entry;
    };

    membershipPayments.forEach((mp) => {
      const entry = getOrCreateEntry(mp);
      if (entry) entry.memPayment += Number(mp.amount || 0);
    });

    finePayments.forEach((fp) => {
      const entry = getOrCreateEntry(fp);
      if (entry) entry.finePayment += Number(fp.amount || 0);
    });

    let totalMem = 0;
    let totalFine = 0;
    const receipts = Array.from(receiptMap.values())
      .map((entry) => {
        totalMem += entry.memPayment;
        totalFine += entry.finePayment;
        return {
          ...entry,
          totPayment: entry.memPayment + entry.finePayment,
        };
      })
      .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1));

    res.json({
      found: true,
      member,
      receipts,
      totals: {
        memPayment: totalMem,
        finePayment: totalFine,
        total: totalMem + totalFine,
      },
    });
  } catch (error) {
    console.error("Error fetching member receipts:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};