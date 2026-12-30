const mongoose = require("mongoose");
const Meeting = require("../models/Meeting");
const Member = require("../models/Member");
require("../models/Dependent");
const { Admin } = require("../models/Admin");
const { getAdminForYear, getAdminByYearContext, resolveAdminDocForYear } = require("../utils/adminHelper");
const {
  getExemptionSettings,
  getFineSettings,
  getExemptOfficerData,
  isMemberExempt,
  isMemberPaidFreeForYear,
} = require("../utils/settingsHelper");
const { getStatusForMonth } = require("../utils/statusHelper");

async function getMeetingMemberSets(referenceDate = new Date()) {
  const refDate = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const [{ meetingExemptStatuses }, adminDoc] = await Promise.all([
    getExemptionSettings(),
    getAdminForYear(refDate.getFullYear()),
  ]);
  const officerData = getExemptOfficerData(adminDoc, meetingExemptStatuses);

  const members = await Member.find({
    $or: [
      { deactivated_at: { $exists: false } }, // No deactivatedDate field
      { deactivated_at: null },
    ],
  })
    .populate("dependents", "dateOfDeath")
    .select("member_id status statusHistory paidFreeYears roles dateOfDeath dependents")
    .sort("member_id");

  const fineableMemberIds = [];
  const exemptMemberIds = [];
  const allActiveMemberIds = [];

  for (const m of members) {
    if (m.dateOfDeath && new Date(m.dateOfDeath) <= refDate) {
      const hasLivingDependent = (m.dependents || []).some((d) => d && !d.dateOfDeath);
      if (!hasLivingDependent) continue;
    }
    allActiveMemberIds.push(m.member_id);
    if (isMemberExempt(m, meetingExemptStatuses, officerData, refDate)) {
      exemptMemberIds.push(m.member_id);
    } else {
      fineableMemberIds.push(m.member_id);
    }
  }

  return { fineableMemberIds, exemptMemberIds, allActiveMemberIds };
}

async function getActiveMemberIds(referenceDate = new Date()) {
  const { fineableMemberIds } = await getMeetingMemberSets(referenceDate);
  return fineableMemberIds;
}

async function resetPresentMembers(presentArray) {
  if (!presentArray || presentArray.length === 0) return;

  await Member.updateMany(
    { member_id: { $in: presentArray }, meetingAbsents: { $gt: 0 } },
    { $set: { meetingAbsents: 0 } }
  );
}

async function updateMemberAbsents(absentArray) {
  if (!absentArray || absentArray.length === 0) return [];

  await Member.updateMany(
    { member_id: { $in: absentArray } },
    { $inc: { meetingAbsents: 1 } }
  );

  return Member.find({
    member_id: { $in: absentArray },
    meetingAbsents: { $gt: 0 },
  })
    .select("_id member_id meetingAbsents fines")
    .lean();
}

async function applyFines(updatedMembers, meetingId, meetingDate) {
  if (!updatedMembers || updatedMembers.length === 0) return;

  const membersToFine = updatedMembers.filter(
    (member) => member && member.meetingAbsents > 0 && member.meetingAbsents % 3 === 0
  );
  if (membersToFine.length === 0) return;

  const { meetingAbsentFine } = await getFineSettings();
  const fineDate = meetingDate || new Date();

  const bulkOps = membersToFine.map((member) => {
    const existingFines = Array.isArray(member.fines) ? member.fines : [];
    return {
      updateOne: {
        filter: { _id: member._id },
        update: {
          $set: {
            fines: [
              ...existingFines,
              {
                _id: new mongoose.Types.ObjectId(),
                eventId: meetingId,
                eventType: "meeting",
                amount: meetingAbsentFine,
                date: fineDate,
              },
            ],
          },
        },
      },
    };
  });

  await Member.bulkWrite(bulkOps, { ordered: false });
}

// Batched recalculation of meeting attendance counts and fines for specific members only
async function recalculateAttendanceForMembers(memberIds, currentMeetingId, activeMemberIds = null) {
  if (!memberIds || memberIds.length === 0) return;

  const numericMemberIds = Array.from(new Set(memberIds.map(Number)));
  const currentMeetingIdStr = String(currentMeetingId);
  const activeSet = activeMemberIds ? new Set(activeMemberIds) : null;

  const [
    { meetingExemptStatuses },
    { meetingAbsentFine },
    adminCtx,
    targetMemberDocs,
    allMeetings,
  ] = await Promise.all([
    getExemptionSettings(),
    getFineSettings(),
    getAdminByYearContext(),
    Member.find({ member_id: { $in: numericMemberIds } })
      .select("_id member_id status statusHistory paidFreeYears roles deactivated_at fines")
      .lean(),
    Meeting.find().select("_id date absents").sort({ date: 1 }).lean(),
  ]);

  const officerDataByYear = new Map();
  const getOfficerDataForYear = (yr) => {
    if (!officerDataByYear.has(yr)) {
      officerDataByYear.set(
        yr,
        getExemptOfficerData(adminCtx.forYear(yr), meetingExemptStatuses)
      );
    }
    return officerDataByYear.get(yr);
  };

  // Precompute numeric absent sets and year officer data once per meeting
  const preparedMeetings = allMeetings.map((meeting) => {
    const meetingYear = meeting.date
      ? new Date(meeting.date).getFullYear()
      : new Date().getFullYear();
    return {
      _id: meeting._id,
      idStr: String(meeting._id),
      date: meeting.date,
      absentsSet: new Set((meeting.absents || []).map(Number)),
      officerData: getOfficerDataForYear(meetingYear),
    };
  });

  const bulkOps = [];

  for (const mDoc of targetMemberDocs) {
    const existingFines = Array.isArray(mDoc.fines) ? mDoc.fines : [];
    const nonMeetingFines = existingFines.filter((f) => f && f.eventType !== "meeting");

    // Preserve original _id for any unchanged meeting fine (keyed by eventId; supports multiple fines per event)
    const existingMeetingFinesByEvent = new Map();
    for (const f of existingFines) {
      if (f && f.eventType === "meeting" && f.eventId) {
        const key = String(f.eventId);
        if (!existingMeetingFinesByEvent.has(key)) {
          existingMeetingFinesByEvent.set(key, []);
        }
        existingMeetingFinesByEvent.get(key).push(f);
      }
    }

    let consecutiveAbsents = 0;
    const newMeetingFines = [];

    for (const meeting of preparedMeetings) {
      if (activeSet && meeting.idStr === currentMeetingIdStr && !activeSet.has(mDoc.member_id)) {
        continue;
      }
      if (mDoc.deactivated_at) {
        continue;
      }
      if (isMemberExempt(mDoc, meetingExemptStatuses, meeting.officerData, meeting.date)) {
        continue;
      }

      if (meeting.absentsSet.has(mDoc.member_id)) {
        consecutiveAbsents += 1;
        if (consecutiveAbsents % 3 === 0) {
          const existingList = existingMeetingFinesByEvent.get(meeting.idStr);
          const reused = existingList && existingList.length > 0 ? existingList.shift() : null;
          newMeetingFines.push({
            _id: reused?._id || new mongoose.Types.ObjectId(),
            eventId: meeting._id,
            eventType: "meeting",
            amount: meetingAbsentFine,
            date: meeting.date,
          });
        }
      } else {
        consecutiveAbsents = 0;
      }
    }

    bulkOps.push({
      updateOne: {
        filter: { _id: mDoc._id },
        update: {
          $set: {
            meetingAbsents: consecutiveAbsents,
            fines: [...nonMeetingFines, ...newMeetingFines],
          },
        },
      },
    });
  }

  if (bulkOps.length > 0) {
    await Member.bulkWrite(bulkOps, { ordered: false });
  }
}

// Get members with fines for a specific meeting
exports.getMeetingFines = async (req, res) => {
  console.log('getMeetingFines called:', req.params)
  try {
    const { meeting_id } = req.params;
    
    if (!meeting_id) {
      return res.status(400).json({ message: "Meeting ID is required" });
    }

    // Find all members who have meeting fines for this meeting
    const membersWithMeetingFines = await Member.find({
      fines: {
        $elemMatch: {
          eventId: meeting_id,
          eventType: 'meeting'
        }
      }
    }).select('member_id name fines');

    console.log(`Found ${membersWithMeetingFines.length} members with meeting fines for meeting ${meeting_id}`)

    // Extract meeting fine details - show all fines for each member
    const finedMembers = membersWithMeetingFines
      .map(member => {
        const meetingFines = member.fines.filter(fine => 
          fine.eventId && fine.eventId.toString() === meeting_id && fine.eventType === 'meeting'
        );

        const processedFines = meetingFines.map((fine, index) => {
          return {
            amount: fine.amount || 0,
            date: fine.date || fine.createdAt || new Date(),
            _id: fine._id,
            eventId: fine.eventId,
            eventType: fine.eventType
          };
        });

        const totalFineAmount = meetingFines.reduce((sum, fine) => sum + (fine.amount || 0), 0);


        return {
          member_id: member.member_id,
          name: member.name,
          fines: processedFines,
          totalFineAmount: totalFineAmount,
          fineCount: meetingFines.length
        };
      });



    const finalFinedMembers = finedMembers.filter(member => member.totalFineAmount > 0);
    console.log(`After filtering: ${finalFinedMembers.length} members with fines remain`);


    
    res.status(200).json({
      message: "Meeting attendance fines retrieved successfully",
      finedMembers: finalFinedMembers,
      totalFinedMembers: finalFinedMembers.length,
      totalFineAmount: finalFinedMembers.reduce((sum, member) => sum + member.totalFineAmount, 0)
    });
  } catch (error) {
    console.error('Error in getMeetingFines:', error);
    res.status(500).json({ message: "Error retrieving meeting fines", error: error.message });
  }
};

//getting all meeting attendance 
exports.getAttendance = async (req, res) => {
  try {
    const [{ meetingExemptStatuses }, allAdmins, meetings, allMembers] = await Promise.all([
      getExemptionSettings(),
      Admin.find().lean(),
      Meeting.find().select("date absents exemptPresents").sort({ date: 1 }).lean(),
      Member.find({
        $or: [
          { deactivated_at: { $exists: false } },
          { deactivated_at: null },
        ],
      })
        .populate("dependents", "dateOfDeath")
        .select("member_id name area status statusHistory paidFreeYears roles dateOfDeath dependents")
        .sort("member_id")
        .lean(),
    ]);

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    // Include all active members (regular + exempt); exclude deceased members with no living dependents
    const activeMembers = allMembers.filter((m) => {
      if (m.dateOfDeath && new Date(m.dateOfDeath) <= now) {
        const hasLivingDependent = (m.dependents || []).some((d) => d && !d.dateOfDeath);
        if (!hasLivingDependent) return false;
      }
      return true;
    });

    const memberIds = activeMembers.map((m) => m.member_id);

    const officerDataByYear = new Map();
    const getOfficerDataForYear = (year) => {
      if (!officerDataByYear.has(year)) {
        const adminDoc = resolveAdminDocForYear(allAdmins, year);
        officerDataByYear.set(year, getExemptOfficerData(adminDoc, meetingExemptStatuses));
      }
      return officerDataByYear.get(year);
    };

    const currentOfficerData = getOfficerDataForYear(currentYear);

    const members = activeMembers.map((m) => {
      const effectiveStatus = getStatusForMonth(m, currentYear, currentMonth) || m.status || "regular";
      let exemptType = null;
      if (meetingExemptStatuses.includes("paid-free") && isMemberPaidFreeForYear(m, currentYear)) {
        exemptType = "paid-free";
      } else if (effectiveStatus === "free" && meetingExemptStatuses.includes("free")) {
        exemptType = "free";
      } else if (effectiveStatus === "attendance-free" && meetingExemptStatuses.includes("attendance-free")) {
        exemptType = "attendance-free";
      } else if (isMemberExempt(m, meetingExemptStatuses, currentOfficerData, now)) {
        exemptType = meetingExemptStatuses.includes(effectiveStatus) ? effectiveStatus : "officer";
      }

      return {
        member_id: m.member_id,
        name: m.name || "",
        area: m.area || "",
        status: effectiveStatus,
        exemptType,
        isExempt: Boolean(exemptType),
      };
    });

    const attendanceRecords = meetings.map((meeting) => {
      const meetingDate = new Date(meeting.date);
      const officerData = getOfficerDataForYear(meetingDate.getFullYear());
      const absentsSet = new Set((meeting.absents || []).map(String));
      const exemptPresentsSet = new Set((meeting.exemptPresents || []).map(Number));

      const attendance = activeMembers.map((m) => {
        const exempt = isMemberExempt(m, meetingExemptStatuses, officerData, meeting.date);
        const present = exempt
          ? exemptPresentsSet.has(Number(m.member_id))
          : !absentsSet.has(String(m.member_id));
        return {
          memberId: m.member_id,
          present,
          exempt,
        };
      });

      return {
        date: meeting.date,
        attendance,
      };
    });

    res.status(200).json({
      message: "Attendance data fetched successfully",
      attendanceRecords,
      memberIds,
      members,
    });
  } catch (error) {
    console.error("Error fetching attendance:", error);
    res.status(500).json({ message: "Server error" });
  }
};


// Get meeting attendance by specific date
exports.getMeetingByDate = async (req, res) => {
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
    
    // Find meeting for the specified date
    const meeting = await Meeting.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    }).select("date absents exemptPresents _id");
    
    if (!meeting) {
      return res.status(200).json({ 
        message: "No meeting found for this date",
        meeting: null,
        absents: [],
        exemptPresents: []
      });
    }
    
    res.status(200).json({
      message: "Meeting attendance fetched successfully",
      meeting: {
        _id: meeting._id,
        date: meeting.date,
        absents: meeting.absents || [],
        exemptPresents: meeting.exemptPresents || []
      }
    });
  } catch (error) {
    console.error("Error fetching meeting by date:", error);
    res.status(500).json({ message: "Server error" });
  }
};

exports.saveAttendance = async (req, res) => {
  try {
    const {
      date,
      absentArray: rawAbsentArray,
      exemptPresentArray: rawExemptPresentArray,
    } = req.body.absentData;
    const selectedDate = new Date(date);
    const { fineableMemberIds, exemptMemberIds } = await getMeetingMemberSets(selectedDate);
    const fineableSet = new Set(fineableMemberIds);
    const exemptSet = new Set(exemptMemberIds);
    // Guarantee exempt members can never enter absents, meetingAbsents, or fines
    const absentArray = Array.from(
      new Set((rawAbsentArray || []).map(Number).filter((id) => fineableSet.has(id)))
    );
    const exemptPresentArray = Array.from(
      new Set((rawExemptPresentArray || []).map(Number).filter((id) => exemptSet.has(id)))
    ).sort((a, b) => a - b);

    // Create date range for the entire day
    const startOfDay = new Date(selectedDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(selectedDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Check if meeting already exists for this date
    const existingMeeting = await Meeting.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    });

    let meetingDoc;
    
    if (existingMeeting) {
      // Get the old absent & exemptPresent arrays to determine what changed
      const oldAbsentArray = (existingMeeting.absents || []).map(Number);
      const oldExemptPresents = Array.from(
        new Set((existingMeeting.exemptPresents || []).map(Number))
      ).sort((a, b) => a - b);
      
      // Find non-exempt members whose attendance status changed
      const newlyAbsent = absentArray.filter(id => !oldAbsentArray.includes(id));
      const newlyPresent = oldAbsentArray.filter(id => !absentArray.includes(id));
      const affectedMembers = [...new Set([...newlyAbsent, ...newlyPresent])];
      const exemptChanged =
        oldExemptPresents.length !== exemptPresentArray.length ||
        oldExemptPresents.some((id, idx) => id !== exemptPresentArray[idx]);
      
      console.log(`Processing ${affectedMembers.length} affected members (exemptChanged=${exemptChanged})`);
      
      if (affectedMembers.length === 0 && !exemptChanged) {
        // No changes in attendance, return early
        return res.status(200).json({ 
          message: "No attendance changes detected.",
          isUpdate: true,
          meeting: {
            _id: existingMeeting._id,
            date: existingMeeting.date,
            absents: existingMeeting.absents || [],
            exemptPresents: existingMeeting.exemptPresents || [],
          },
        });
      }

      // Update existing meeting
      existingMeeting.absents = absentArray;
      existingMeeting.exemptPresents = exemptPresentArray;
      await existingMeeting.save();
      meetingDoc = existingMeeting;
      
      // Only recalculate fines/counts when fineable (non-exempt) attendance changed
      if (affectedMembers.length > 0) {
        await recalculateAttendanceForMembers(affectedMembers, meetingDoc._id, fineableMemberIds);
      }
      
    } else {
      // Create new meeting
      const newMeeting = new Meeting({
        date: selectedDate,
        absents: absentArray,
        exemptPresents: exemptPresentArray,
      });
      
      await newMeeting.save();
      meetingDoc = newMeeting;

      // Create presentArray strictly from fineable (non-exempt) members
      const presentArray = fineableMemberIds.filter(
        (memberId) => !absentArray.includes(memberId)
      );

      // Reset meetingAbsents for present members
      await resetPresentMembers(presentArray);

      // Update meetingAbsents for absent members
      const updatedMembers = await updateMemberAbsents(absentArray);

      // Apply fines based on meetingAbsents and meetingId
      await applyFines(updatedMembers, meetingDoc._id, meetingDoc.date);
    }

    res.status(200).json({ 
      message: existingMeeting ? "Meeting attendance updated successfully." : "Attendance and meeting document created successfully.",
      isUpdate: !!existingMeeting,
      meeting: {
        _id: meetingDoc._id,
        date: meetingDoc.date,
        absents: meetingDoc.absents || [],
        exemptPresents: meetingDoc.exemptPresents || [],
      },
    });
  } catch (error) {
    console.error("Error saving attendance:", error);
    res.status(500).json({ error: "Internal server error." });
  }
};