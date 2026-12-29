const CommonWork = require("../models/CommonWork");
const Member = require("../models/Member");
require("../models/Dependent");
const { Admin } = require("../models/Admin");
const { getAdminForYear } = require("../utils/adminHelper");
const {
  getFineSettings,
  getExemptionSettings,
  getExemptOfficerData,
  isMemberExempt,
} = require("../utils/settingsHelper");

// Partition active (non-deactivated, non-terminal-deceased) member IDs for common work
// into fineable (non-exempt) and exempt (statuses / configured exempt officers) sets.
async function getCommonWorkMemberSets(referenceDate = new Date()) {
  const refDate = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const [{ commonWorkExemptStatuses }, adminDoc] = await Promise.all([
    getExemptionSettings(),
    getAdminForYear(refDate.getFullYear()),
  ]);
  const officerData = getExemptOfficerData(adminDoc, commonWorkExemptStatuses);

  const members = await Member.find({
    $or: [
      { deactivated_at: { $exists: false } }, // No deactivatedDate field
      { deactivated_at: null },
    ],
  })
    .select("member_id status statusHistory paidFreeYears roles dateOfDeath dependents")
    .populate("dependents", "dateOfDeath")
    .sort("member_id");

  const activeMembers = members.filter((m) => {
    if (m.dateOfDeath != null && new Date(m.dateOfDeath) <= refDate) {
      const hasLivingDependent = (m.dependents || []).some((d) => d && !d.dateOfDeath);
      if (!hasLivingDependent) return false;
    }
    return true;
  });

  const fineableMemberIds = [];
  const exemptMemberIds = [];
  for (const m of activeMembers) {
    if (isMemberExempt(m, commonWorkExemptStatuses, officerData, refDate)) {
      exemptMemberIds.push(m.member_id);
    } else {
      fineableMemberIds.push(m.member_id);
    }
  }

  return { fineableMemberIds, exemptMemberIds };
}

// Get common work by ID
exports.getCommonWorkById = async (req, res) => {
  try {
    const { workId } = req.params;
    
    if (!workId || workId === 'undefined' || workId === 'null') {
      return res.status(400).json({ 
        message: "Invalid common work ID provided." 
      });
    }
    
    const commonWork = await CommonWork.findById(workId);
    
    if (!commonWork) {
      return res.status(404).json({ message: "Common work not found." });
    }
    
    res.status(200).json({
      message: "Common work details fetched successfully.",
      commonWork: commonWork
    });
  } catch (error) {
    console.error("Error fetching common work details:", error);
    res.status(500).json({ 
      message: "Internal server error.",
      error: error.message 
    });
  }
};

// Get common work by date
exports.getCommonWorkByDate = async (req, res) => {
  try {
    const { date } = req.query;
    
    if (!date) {
      return res.status(400).json({ message: "Date parameter is required" });
    }
    
    // Parse the date and create date range for the entire day
    const selectedDate = new Date(date);
    const startOfDay = new Date(selectedDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(selectedDate);
    endOfDay.setHours(23, 59, 59, 999);
    
    // Find common work for the specified date
    const commonWork = await CommonWork.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    });
    
    if (!commonWork) {
      return res.status(200).json({ 
        message: "No common work found for this date",
        commonWork: null
      });
    }
    
    res.status(200).json({
      message: "Common work fetched successfully",
      commonWork: commonWork
    });
  } catch (error) {
    console.error("Error fetching common work by date:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Compute reasons blocking safe deletion (or date change) of a common work
async function getCommonWorkDeleteBlockers(work, hasFineOverride = null) {
  const blockers = [];
  if (!work) {
    return { canDelete: false, blockers: ["සාමූහික වැඩය හමු නොවීය"] };
  }
  if (work.attendanceMarked !== false) {
    blockers.push("පැමිණීම දැනටමත් සටහන් කර ඇත");
  }
  if ((work.absents && work.absents.length > 0) || (work.exemptPresents && work.exemptPresents.length > 0)) {
    blockers.push("පැමිණීම් / නොපැමිණීම් වාර්තා ඇත");
  }
  if ((work.totalPresentMembers || 0) > 0 || (work.totalExpectedMembers || 0) > 0) {
    blockers.push("පැමිණීම් සංඛ්‍යාලේඛන සටහන් කර ඇත");
  }
  const hasFines =
    hasFineOverride !== null
      ? hasFineOverride
      : (await Member.countDocuments({ "fines.eventId": work._id })) > 0;
  if (hasFines) {
    blockers.push("සාමාජික දඩ මුදල් සටහන් කර ඇත");
  }
  return {
    canDelete: blockers.length === 0,
    blockers: Array.from(new Set(blockers)),
  };
}

function toLocalDateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Get all common works with pagination
exports.getAllCommonWorks = async (req, res) => {
  try {
    const { page = 1, limit = 20, workType, startDate, endDate } = req.query;
    
    const query = {};
    
    // Filter by work type if provided
    if (workType && workType !== 'all') {
      query.workType = workType;
    }
    
    // Filter by date range if provided
    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        query.date.$gte = new Date(startDate);
      }
      if (endDate) {
        query.date.$lte = new Date(endDate);
      }
    }
    
    const commonWorksRaw = await CommonWork.find(query)
      .sort({ date: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const workIds = commonWorksRaw.map((w) => w._id);
    const finedIds = workIds.length > 0
      ? await Member.distinct("fines.eventId", { "fines.eventId": { $in: workIds } })
      : [];
    const finedIdSet = new Set(finedIds.map(String));

    const commonWorks = commonWorksRaw.map((w) => {
      const obj = w.toObject();
      const canDelete =
        obj.attendanceMarked === false &&
        !(obj.absents && obj.absents.length > 0) &&
        !(obj.exemptPresents && obj.exemptPresents.length > 0) &&
        !(obj.totalPresentMembers > 0) &&
        !(obj.totalExpectedMembers > 0) &&
        !finedIdSet.has(String(obj._id));
      return { ...obj, canDelete };
    });

    const total = await CommonWork.countDocuments(query);
    
    res.status(200).json({
      message: "Common works fetched successfully",
      commonWorks,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error("Error fetching common works:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Create or update common work metadata (e.g., when printing attendance sheet, without creating fines)
exports.createOrUpdateCommonWorkMetadata = async (req, res) => {
  try {
    const { date, title, remarks } = req.body || {};
    const trimmedTitle = typeof title === "string" ? title.trim() : "";

    if (!date || !trimmedTitle) {
      return res.status(400).json({
        message: "Date and title are required",
      });
    }

    const selectedDate = new Date(date);
    if (Number.isNaN(selectedDate.getTime())) {
      return res.status(400).json({
        message: "Invalid date provided",
      });
    }

    const startOfDay = new Date(selectedDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(selectedDate);
    endOfDay.setHours(23, 59, 59, 999);

    const existingWork = await CommonWork.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay,
      },
    });

    if (existingWork) {
      existingWork.title = trimmedTitle;
      if (remarks !== undefined) {
        existingWork.remarks = String(remarks).trim();
      }
      await existingWork.save();
      return res.status(200).json({
        success: true,
        isUpdate: true,
        commonWork: existingWork,
        message: "Common work updated successfully.",
      });
    }

    const newCommonWork = new CommonWork({
      date: selectedDate,
      title: trimmedTitle,
      remarks: typeof remarks === "string" ? remarks.trim() : "",
      absents: [],
      exemptPresents: [],
      totalExpectedMembers: 0,
      totalPresentMembers: 0,
      totalFineAmount: 0,
      attendanceMarked: false,
    });

    const savedWork = await newCommonWork.save();
    return res.status(201).json({
      success: true,
      isUpdate: false,
      commonWork: savedWork,
      message: "Common work saved successfully.",
    });
  } catch (error) {
    console.error("Error saving common work metadata:", error);
    return res.status(500).json({
      message: "Internal server error.",
      error: error.message,
    });
  }
};

// Create or update common work attendance
exports.saveCommonWorkAttendance = async (req, res) => {
  try {
    const { 
      date, 
      title, 
      remarks, 
      absentArray,
      exemptPresentArray,
    } = req.body.workData;

    // Validate required fields
    if (!date || !title) {
      return res.status(400).json({ 
        message: "Date and title are required" 
      });
    }

    // Parse the date and create date range for the entire day
    const selectedDate = new Date(date);
    const startOfDay = new Date(selectedDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(selectedDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Partition active members into fineable and exempt sets as of the work date
    const { fineableMemberIds, exemptMemberIds } = await getCommonWorkMemberSets(selectedDate);
    const fineableSet = new Set(fineableMemberIds);
    const exemptSet = new Set(exemptMemberIds);
    const filteredAbsents = Array.from(
      new Set((absentArray || []).map(Number).filter((id) => fineableSet.has(id)))
    );
    const filteredExemptPresents = Array.from(
      new Set((exemptPresentArray || []).map(Number).filter((id) => exemptSet.has(id)))
    );

    // Calculate attendance statistics
    const totalExpectedMembers = fineableMemberIds.length;
    const totalAbsentMembers = filteredAbsents.length;
    const regularPresentMembers = Math.max(0, totalExpectedMembers - totalAbsentMembers);
    const exemptPresentCount = filteredExemptPresents.length;
    const totalPresentMembers = regularPresentMembers + exemptPresentCount;

    // Get fine settings for common work
    const fineSettings = await getFineSettings();
    const commonWorkFineAmount = fineSettings.commonWorkFine || 500; // Default 500 if not found
    const totalFineAmount = totalAbsentMembers * commonWorkFineAmount;

    // Check if common work already exists for this date
    const existingWork = await CommonWork.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    });

    let workId;
    let isUpdate = false;
    let finesAdded = 0;
    let finesRemoved = 0;
    
    if (existingWork) {
      // Update existing common work
      const previousAbsents = (existingWork.absents || []).map(Number);
      const newAbsents = filteredAbsents;
      
      // Calculate fines to add and remove
      const absentsMembersToAdd = newAbsents.filter(id => !previousAbsents.includes(id));
      const absentsMembersToRemove = previousAbsents.filter(id => !newAbsents.includes(id));
      
      // Add fines for new absents
      for (const memberId of absentsMembersToAdd) {
        await Member.findOneAndUpdate(
          { member_id: memberId },
          {
            $push: {
              fines: {
                eventId: existingWork._id,
                eventType: "common-work",
                amount: commonWorkFineAmount,
                date: existingWork.date,
              }
            }
          }
        );
        finesAdded++;
      }
      
      // Remove fines for members no longer absent
      for (const memberId of absentsMembersToRemove) {
        await Member.findOneAndUpdate(
          { member_id: memberId },
          {
            $pull: {
              fines: {
                eventId: existingWork._id,
                eventType: "common-work"
              }
            }
          }
        );
        finesRemoved++;
      }
      
      existingWork.title = title;
      existingWork.remarks = remarks || "";
      existingWork.absents = newAbsents;
      existingWork.exemptPresents = filteredExemptPresents;
      existingWork.totalExpectedMembers = totalExpectedMembers;
      existingWork.totalPresentMembers = totalPresentMembers;
      existingWork.totalFineAmount = totalFineAmount;
      existingWork.attendanceMarked = true;
      
      await existingWork.save();
      workId = existingWork._id;
      isUpdate = true;
      
    } else {
      // Create new common work
      const newCommonWork = new CommonWork({
        date: selectedDate,
        title,
        remarks: remarks || "",
        absents: filteredAbsents,
        exemptPresents: filteredExemptPresents,
        totalExpectedMembers,
        totalPresentMembers,
        totalFineAmount,
        attendanceMarked: true,
      });
      
      const savedWork = await newCommonWork.save();
      workId = savedWork._id;
      
      // Add fines for all absent members
      for (const memberId of filteredAbsents) {
        await Member.findOneAndUpdate(
          { member_id: memberId },
          {
            $push: {
              fines: {
                eventId: savedWork._id,
                eventType: "common-work",
                amount: commonWorkFineAmount,
                date: savedWork.date,
              }
            }
          }
        );
        finesAdded++;
      }
    }

    res.status(200).json({ 
      message: isUpdate ? "Common work attendance updated successfully." : "Common work attendance saved successfully.",
      isUpdate,
      workId,
      finesAdded,
      finesRemoved,
      stats: {
        totalExpectedMembers,
        totalPresentMembers,
        totalAbsentMembers,
        exemptPresentCount,
        attendanceRate: totalExpectedMembers > 0 ? ((totalPresentMembers / totalExpectedMembers) * 100).toFixed(1) : "0.0",
        fineAmount: commonWorkFineAmount,
        totalFineAmount
      }
    });
  } catch (error) {
    console.error("Error saving common work attendance:", error);
    res.status(500).json({ error: "Internal server error." });
  }
};

// Update non-critical metadata (title, remarks, and date only before attendance is marked)
exports.updateCommonWorkMetadata = async (req, res) => {
  try {
    const { workId } = req.params;
    const { title, remarks, date } = req.body || {};

    const work = await CommonWork.findById(workId);
    if (!work) {
      return res.status(404).json({ success: false, message: "සාමූහික වැඩය හමු නොවීය." });
    }

    if (title !== undefined) {
      const trimmedTitle = typeof title === "string" ? title.trim() : "";
      if (!trimmedTitle) {
        return res.status(400).json({ success: false, message: "වැඩ මාතෘකාව අවශ්‍යයි." });
      }
      work.title = trimmedTitle;
    }

    if (remarks !== undefined) {
      work.remarks = String(remarks).trim();
    }

    if (date !== undefined && date !== null && date !== "") {
      const parsedDate = new Date(date);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ success: false, message: "වලංගු දිනයක් ඇතුළත් කරන්න." });
      }

      const oldKey = toLocalDateKey(work.date);
      const newKey = toLocalDateKey(parsedDate);
      if (newKey && newKey !== oldKey) {
        const { canDelete, blockers } = await getCommonWorkDeleteBlockers(work);
        if (!canDelete) {
          return res.status(400).json({
            success: false,
            message: "පැමිණීම සටහන් කර ඇති වැඩක දිනය වෙනස් කළ නොහැක.",
            blockers,
          });
        }

        const startOfDay = new Date(parsedDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(parsedDate);
        endOfDay.setHours(23, 59, 59, 999);

        const duplicate = await CommonWork.findOne({
          _id: { $ne: work._id },
          date: { $gte: startOfDay, $lte: endOfDay },
        });
        if (duplicate) {
          return res.status(400).json({
            success: false,
            message: "එම දිනය සඳහා දැනටමත් සාමූහික වැඩක් ඇතුළත් කර ඇත.",
          });
        }

        work.date = parsedDate;
      }
    }

    await work.save();
    return res.status(200).json({
      success: true,
      message: "සාමූහික වැඩ තොරතුරු යාවත්කාලීන කරන ලදී.",
      commonWork: work,
    });
  } catch (error) {
    console.error("Error updating common work metadata:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Delete common work (only when no attendance/fines exist)
exports.deleteCommonWork = async (req, res) => {
  try {
    const { workId } = req.params;
    const work = await CommonWork.findById(workId);

    if (!work) {
      return res.status(404).json({ success: false, message: "සාමූහික වැඩය හමු නොවීය." });
    }

    const { canDelete, blockers } = await getCommonWorkDeleteBlockers(work);
    if (!canDelete) {
      return res.status(400).json({
        success: false,
        message: "පැමිණීම හෝ දඩ සටහන් කර ඇති සාමූහික වැඩක් ඉවත් කළ නොහැක.",
        blockers,
      });
    }

    await CommonWork.findByIdAndDelete(workId);

    return res.status(200).json({
      success: true,
      message: "සාමූහික වැඩය සාර්ථකව ඉවත් කරන ලදී.",
      deletedWork: work,
    });
  } catch (error) {
    console.error("Error deleting common work:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Get common work statistics
exports.getCommonWorkStats = async (req, res) => {
  try {
    const { year, workType } = req.query;
    const currentYear = year || new Date().getFullYear();
    
    const matchStage = {
      date: {
        $gte: new Date(`${currentYear}-01-01`),
        $lte: new Date(`${currentYear}-12-31`)
      },
      attendanceMarked: { $ne: false },
      totalExpectedMembers: { $gt: 0 },
    };
    
    if (workType && workType !== 'all') {
      matchStage.workType = workType;
    }
    
    const stats = await CommonWork.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalWorks: { $sum: 1 },
          totalExpectedAttendance: { $sum: "$totalExpectedMembers" },
          totalActualAttendance: { $sum: "$totalPresentMembers" },
          avgAttendanceRate: { $avg: { $divide: ["$totalPresentMembers", "$totalExpectedMembers"] } },
          worksByType: {
            $push: {
              workType: "$workType",
              date: "$date",
              attendanceRate: { $divide: ["$totalPresentMembers", "$totalExpectedMembers"] }
            }
          }
        }
      }
    ]);
    
    const workTypeStats = await CommonWork.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: "$workType",
          count: { $sum: 1 },
          avgAttendance: { $avg: { $divide: ["$totalPresentMembers", "$totalExpectedMembers"] } }
        }
      }
    ]);
    
    res.status(200).json({
      message: "Common work statistics fetched successfully",
      stats: stats[0] || {
        totalWorks: 0,
        totalExpectedAttendance: 0,
        totalActualAttendance: 0,
        avgAttendanceRate: 0,
        worksByType: []
      },
      workTypeStats
    });
  } catch (error) {
    console.error("Error fetching common work statistics:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get actual fine amount for a common work from member documents
exports.getCommonWorkFineAmount = async (req, res) => {
  try {
    const { workId } = req.params;
    
    if (!workId) {
      return res.status(400).json({ message: "Common work ID is required." });
    }
    
    console.log(`[getCommonWorkFineAmount] Getting fine amount for workId: ${workId}`);
    
    // First, get the common work document to find absent members
    const commonWork = await CommonWork.findById(workId);
    
    if (!commonWork) {
      return res.status(404).json({ message: "Common work not found." });
    }
    
    console.log(`[getCommonWorkFineAmount] Common work found. Absents: ${commonWork.absents?.length || 0}`);
    
    let commonWorkFine = null;
    
    // Get fine amount from the first absent member
    if (commonWork.absents && commonWork.absents.length > 0) {
      const firstAbsentMemberId = commonWork.absents[0];
      console.log(`[getCommonWorkFineAmount] Looking for common-work fine in member: ${firstAbsentMemberId}`);
      
      const member = await Member.findOne({ member_id: firstAbsentMemberId }).select('fines');
      
      if (member && member.fines) {
        const fine = member.fines.find(f => 
          f.eventId && f.eventId.toString() === workId.toString() && 
          f.eventType === 'common-work'
        );
        
        if (fine) {
          commonWorkFine = fine.amount;
          console.log(`[getCommonWorkFineAmount] ✓ Found common-work fine: ${commonWorkFine} for member ${firstAbsentMemberId}`);
        } else {
          console.log(`[getCommonWorkFineAmount] ✗ No common-work fine found for member ${firstAbsentMemberId}`);
        }
      }
    }
    
    // If no fine found (no one was absent), use current settings as default
    if (commonWorkFine === null) {
      console.log(`[getCommonWorkFineAmount] Using current system settings for fine amount.`);
      const fineSettings = await getFineSettings();
      commonWorkFine = fineSettings.commonWorkFine;
    }
    
    console.log(`[getCommonWorkFineAmount] Final amount - commonWorkFine: ${commonWorkFine}`);
    
    res.status(200).json({
      success: true,
      fineAmount: commonWorkFine
    });
  } catch (error) {
    console.error("Error fetching common work fine amount:", error);
    res.status(500).json({ message: "Internal server error." });
  }
};
