const jwt = require("jsonwebtoken"); // For decoding and verifying JWT tokens
const bcrypt = require("bcrypt");
const Funeral = require("../models/Funeral");
const Member = require("../models/Member");
const Dependent = require("../models/Dependent");
const Income = require("../models/Income");
const { getFineSettings, getExemptionSettings, getExemptOfficerData, isMemberExempt, getExtraDonationAmount } = require('../utils/settingsHelper');
const { getAdminForYear } = require('../utils/adminHelper');
const { getDisplayMemberName } = require('../utils/memberNameHelper');
const { Admin } = require("../models/Admin");

//getLast cemetery Assignment member and removed members for next duty assignments
exports.getLastAssignmentInfo = async (req, res) => {
  try {
    // Find the last funeral that has cemetery assignments (skip funerals without assignments)
    const funerals = await Funeral.find().sort({ _id: -1 }).limit(50);
    
    // Find the first funeral with valid cemetery assignments
    let lastAssignment = null;
    for (const funeral of funerals) {
      if (funeral.cemeteryAssignments && 
          funeral.cemeteryAssignments.length >= 20 && 
          funeral.cemeteryAssignments[19] && 
          funeral.cemeteryAssignments[19].member_id) {
        lastAssignment = funeral;
        break;
      }
    }
    
    if (!lastAssignment) {
      // No funeral with assignments found, return defaults
      return res.status(200).json({ lastMember_id: 0, removedCemeteryMembers_ids: [], removedFuneralMembers_ids: [] });
    }
    
    const lastMember_id = lastAssignment.cemeteryAssignments[19].member_id;
    
    // Support both new split fields and old single field for backward compatibility
    const removedCemeteryMembers = lastAssignment.removedCemeteryMembers || [];
    const removedFuneralMembers = lastAssignment.removedFuneralMembers || [];
    
    // If new fields are empty but old field has data, treat old removedMembers as cemetery removals
    const oldRemovedMembers = lastAssignment.removedMembers || [];
    const finalCemeteryRemoved = removedCemeteryMembers.length > 0 ? removedCemeteryMembers : oldRemovedMembers;
    const finalFuneralRemoved = removedFuneralMembers;
    
    const removedCemeteryMembers_ids = finalCemeteryRemoved.map((member) => member.member_id);
    const removedFuneralMembers_ids = finalFuneralRemoved.map((member) => member.member_id);
    
    res.status(200).json({ lastMember_id, removedCemeteryMembers_ids, removedFuneralMembers_ids });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error getting last assignment", error: error.message });
  }
};

// Update funeral assignments
exports.updateFuneralAssignments = async (req, res) => {
  try {
    const { funeral_id } = req.params;
    let {
      date,
      cemeteryAssignments,
      funeralAssignments,
      removedCemeteryMembers,
      removedFuneralMembers,
    } = req.body;

    // Validate funeral_id
    if (!funeral_id) {
      return res.status(400).json({ message: "Funeral ID is required" });
    }

    // Find the funeral
    const funeral = await Funeral.findById(funeral_id);
    if (!funeral) {
      return res.status(404).json({ message: "Funeral not found" });
    }

    // Update the assignments
    const updateData = {
      cemeteryAssignments: cemeteryAssignments || [],
      funeralAssignments: funeralAssignments || [],
      removedCemeteryMembers: removedCemeteryMembers || [],
      removedFuneralMembers: removedFuneralMembers || [],
    };

    // Update date if provided
    if (date) {
      updateData.date = date;
    }

    const updatedFuneral = await Funeral.findByIdAndUpdate(
      funeral_id,
      updateData,
      { new: true }
    );

    res.status(200).json({
      message: "Funeral assignments updated successfully",
      funeral: updatedFuneral
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error updating funeral assignments", error: error.message });
  }
};

//create a funeral event
exports.createFuneral = async (req, res) => {
  try {
    let {
      date,
      member_id,
      deceased_id,
      cemeteryAssignments,
      funeralAssignments,
      removedCemeteryMembers,
      removedFuneralMembers,
    } = req.body;

    // Assign member_id to deceased_id if deceased_id is "member"

    if (deceased_id === "member") {
      deceased_id = member_id;
    }

    const newFuneral = new Funeral({
      date,
      member_id,
      deceased_id,
      cemeteryAssignments,
      funeralAssignments,
      removedCemeteryMembers,
      removedFuneralMembers,
    });

    const savedFuneral = await newFuneral.save();

    res.status(201).json(savedFuneral);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error creating funeral", error: error.message });
  }
};

//get funeral id by deceased id
exports.getFuneralByDeceasedId = async (req, res) => {
  try {
    const { deceased_id } = req.query;

    const funeral = await Funeral.findOne({
      deceased_id: deceased_id,
    }).select("_id"); // Find the funeral by deceased_id
    
    if (!funeral) {
      return res.status(404).json({
        message: "Funeral not found for the given deceased ID",
      });
    }
    
    return res.status(200).json(funeral._id.toString());
  } catch (error) {
    console.error("Error getting funeral by deceased_id:", error.message);
    res.status(500).json({
      message: "Error getting funeral by deceased_id",
      error: error.message,
    });
  }
};

// Update event absents with smart fine management
exports.updateFuneralAbsents = async (req, res) => {
  try {
    // Get fine amounts from database settings
    const fineSettings = await getFineSettings();
    const funeralAttendanceFine = fineSettings.funeralAttendanceFine;
    
    const { funeral_id, absentArray, exemptPresentArray } = req.body.absentData;
    
    console.log(`[updateFuneralAbsents] Called for funeral ${funeral_id}`);
    console.log(`[updateFuneralAbsents] Received absentArray length: ${absentArray?.length}, types:`, absentArray?.slice(0, 5).map(id => typeof id));
    
    // Check if both funeral_id and absentArray are provided
    if (!funeral_id || !Array.isArray(absentArray)) {
      return res.status(400).json({ message: "Invalid request data." });
    }

    // Get current funeral to check previous absents and get deceased member's area
    const currentFuneral = await Funeral.findById(funeral_id).populate('member_id');
    if (!currentFuneral) {
      return res.status(404).json({ message: "Funeral not found." });
    }
    
    // Get the deceased member's area for area admin exclusion
    const deceasedMemberArea = currentFuneral.member_id?.area;

    // Resolve exempt members as of the funeral date and area (never stored in eventAbsents or fined)
    const funeralRefDate = currentFuneral.date ? new Date(currentFuneral.date) : new Date();
    const funeralYear = funeralRefDate.getFullYear();
    const [{ funeralAttendanceExemptStatuses }, adminStructure, allNonDeactivated] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(funeralYear),
      Member.find({
        $or: [
          { deactivated_at: { $exists: false } },
          { deactivated_at: null },
        ],
      })
        .select("member_id status statusHistory paidFreeYears roles dateOfDeath dependents")
        .populate("dependents", "dateOfDeath"),
    ]);
    const officerData = getExemptOfficerData(
      adminStructure,
      funeralAttendanceExemptStatuses,
      deceasedMemberArea || null
    );
    const exemptSet = new Set();
    for (const m of allNonDeactivated) {
      if (m.dateOfDeath != null && new Date(m.dateOfDeath) <= funeralRefDate) {
        const hasLivingDependent = (m.dependents || []).some((d) => d && !d.dateOfDeath);
        if (!hasLivingDependent) continue;
      }
      if (isMemberExempt(m, funeralAttendanceExemptStatuses, officerData, funeralRefDate)) {
        exemptSet.add(m.member_id);
      }
    }

    const skipAttendanceFines =
      req.body.absentData.skipAttendanceFines !== undefined
        ? Boolean(req.body.absentData.skipAttendanceFines)
        : Boolean(currentFuneral.skipAttendanceFines);
    const normalizedExemptIds =
      req.body.absentData.fineExemptAbsents !== undefined
        ? Array.from(
            new Set(
              (Array.isArray(req.body.absentData.fineExemptAbsents)
                ? req.body.absentData.fineExemptAbsents
                : []
              )
                .map(Number)
                .filter((n) => Number.isInteger(n) && n > 0)
            )
          )
        : (currentFuneral.fineExemptAbsents || []).map(Number);

    const previouslySkipped = Boolean(currentFuneral.skipAttendanceFines);
    const previouslyExempt = (currentFuneral.fineExemptAbsents || []).map(Number);

    const previousAbsents = (currentFuneral.eventAbsents || []).map(Number);
    const newAbsents = Array.from(
      new Set(
        (absentArray || [])
          .map(Number)
          .filter((n) => Number.isInteger(n) && n > 0 && !exemptSet.has(n))
      )
    );
    const newExemptPresents =
      exemptPresentArray !== undefined
        ? Array.from(
            new Set(
              (Array.isArray(exemptPresentArray) ? exemptPresentArray : [])
                .map(Number)
                .filter((n) => Number.isInteger(n) && n > 0 && exemptSet.has(n))
            )
          )
        : (currentFuneral.exemptEventPresents || []).map(Number);
    
    // Find members who were previously absent but now present (remove fines)
    const nowPresent = previousAbsents.filter(memberId => !newAbsents.includes(memberId));
    
    // Find members who are newly absent (add fines)
    const newlyAbsent = newAbsents.filter(memberId => !previousAbsents.includes(memberId));
    
    console.log(`[updateFuneralAbsents] Now present: ${nowPresent.length}, Newly absent: ${newlyAbsent.length}, skipAttendanceFines: ${skipAttendanceFines}`);

    let actualFinesAdded = 0;
    let actualFinesRemoved = 0;
    let excludedFromFinesCount = 0;
    let excludedDueToWorkFines = 0;

    if (skipAttendanceFines) {
      // Whole-funeral fine skip: remove ONLY "funeral" attendance fines for this funeral
      const membersWithExistingEventFine = await Member.find({
        fines: {
          $elemMatch: {
            eventId: funeral_id,
            eventType: "funeral"
          }
        }
      }).select("_id");

      if (membersWithExistingEventFine.length > 0) {
        actualFinesRemoved = membersWithExistingEventFine.length;
        const objectIds = membersWithExistingEventFine.map(m => m._id);
        await Member.updateMany(
          { _id: { $in: objectIds } },
          {
            $pull: {
              fines: {
                eventId: funeral_id,
                eventType: "funeral"
              }
            }
          }
        );
      }
      excludedFromFinesCount = newAbsents.length;
    } else {
      // Remove "funeral" fines for members who are now present OR newly fine-exempt
      const idsToRemoveFines = Array.from(new Set([...nowPresent, ...normalizedExemptIds]));
      if (idsToRemoveFines.length > 0) {
        const membersToPull = await Member.find({
          member_id: { $in: idsToRemoveFines },
          fines: {
            $elemMatch: {
              eventId: funeral_id,
              eventType: "funeral"
            }
          }
        }).select("_id");

        if (membersToPull.length > 0) {
          actualFinesRemoved = membersToPull.length;
          const objectIds = membersToPull.map(m => m._id);
          await Member.updateMany(
            { _id: { $in: objectIds } },
            {
              $pull: {
                fines: {
                  eventId: funeral_id,
                  eventType: "funeral"
                }
              }
            }
          );
        }
      }

      // Determine which absent members should be evaluated for fines
      const unexemptedStillAbsent = previouslyExempt.filter(
        (id) => !normalizedExemptIds.includes(id) && newAbsents.includes(id)
      );
      const candidatesForFines = previouslySkipped
        ? [...newAbsents]
        : Array.from(new Set([...newlyAbsent, ...unexemptedStillAbsent]));

      if (candidatesForFines.length > 0) {
        // Get members who should be excluded from fines (assigned to work, removed, exempt, or special status)
        const cemeteryAssignedIds = (currentFuneral.cemeteryAssignments || []).map(assignment => assignment.member_id);
        const funeralAssignedIds = (currentFuneral.funeralAssignments || []).map(assignment => assignment.member_id);
        const removedCemeteryMemberIds = (currentFuneral.removedCemeteryMembers || []).map(member => member.member_id);
        const removedFuneralMemberIds = (currentFuneral.removedFuneralMembers || []).map(member => member.member_id);
        const removedMemberIds = [
          ...removedCemeteryMemberIds,
          ...removedFuneralMemberIds,
          ...(currentFuneral.removedMembers || []).map(member => member.member_id)
        ];

        // Reuse already-resolved exemptSet for this funeral's date and area
        const settingsExemptMemberIds = candidatesForFines.filter((id) =>
          exemptSet.has(id)
        );

        const excludedFromFines = [
          ...cemeteryAssignedIds,
          ...funeralAssignedIds,
          ...removedMemberIds,
          ...settingsExemptMemberIds,
          ...normalizedExemptIds
        ];

        const eligibleForFines = candidatesForFines.filter(memberId =>
          !excludedFromFines.includes(memberId)
        );
        excludedFromFinesCount = candidatesForFines.length - eligibleForFines.length;

        if (eligibleForFines.length > 0) {
          // Check which members have cemetery-work or funeral-work fines for this funeral
          const membersWithWorkFines = await Member.find({
            member_id: { $in: eligibleForFines },
            fines: {
              $elemMatch: {
                eventId: funeral_id,
                eventType: { $in: ['cemetery-work', 'funeral-work'] }
              }
            }
          }).select('member_id');
          const membersWithWorkFineIds = membersWithWorkFines.map(member => member.member_id);
          excludedDueToWorkFines = membersWithWorkFineIds.length;

          // Check which members already have event absent fine for this funeral
          const membersWithEventFines = await Member.find({
            member_id: { $in: eligibleForFines },
            fines: {
              $elemMatch: {
                eventId: funeral_id,
                eventType: 'funeral'
              }
            }
          }).select('member_id');
          const membersWithEventFineIds = membersWithEventFines.map(member => member.member_id);

          const membersToFine = eligibleForFines.filter(memberId =>
            !membersWithWorkFineIds.includes(memberId) && !membersWithEventFineIds.includes(memberId)
          );

          if (membersToFine.length > 0) {
            await Member.updateMany(
              { member_id: { $in: membersToFine } },
              {
                $push: {
                  fines: {
                    eventId: funeral_id,
                    eventType: "funeral",
                    amount: funeralAttendanceFine,
                    date: currentFuneral.date
                  }
                }
              }
            );
            actualFinesAdded = membersToFine.length;
            console.log(`[updateFuneralAbsents] Successfully added ${membersToFine.length} event absent fines`);
          }
        }
      }
    }

    // Update the funeral document
    const updatedFuneral = await Funeral.findByIdAndUpdate(
      funeral_id,
      {
        eventAbsents: newAbsents,
        exemptEventPresents: newExemptPresents,
        skipAttendanceFines,
        fineExemptAbsents: normalizedExemptIds
      },
      { new: true }
    );
    
    // Respond with the updated document and fine information
    res.status(200).json({
      message: "Funeral attendance updated successfully.",
      funeral: updatedFuneral,
      exemptEventPresents: newExemptPresents,
      skipAttendanceFines,
      fineExemptAbsents: normalizedExemptIds,
      finesAdded: actualFinesAdded,
      finesRemoved: actualFinesRemoved,
      excludedFromFines: excludedFromFinesCount,
      excludedDueToWorkFines: excludedDueToWorkFines
    });
  } catch (error) {
    res.status(500).json({ message: "Internal server error." });
  }
};

// Get members with fines for a specific funeral
exports.getFuneralFines = async (req, res) => {
  try {
    const { funeral_id } = req.params;
    
    if (!funeral_id) {
      return res.status(400).json({ message: "Funeral ID is required" });
    }

    // Find all members who have funeral attendance fines for this funeral
    const membersWithFuneralFines = await Member.find({
      fines: {
        $elemMatch: {
          eventId: funeral_id,
          eventType: 'funeral'
        }
      }
    }).select('member_id name fines');

    // Extract funeral attendance fine details - only include members with non-zero fine amounts
    const finedMembers = membersWithFuneralFines
      .map(member => {
        const funeralFines = member.fines.filter(fine => 
          fine.eventId && fine.eventId.toString() === funeral_id && fine.eventType === 'funeral'
        );
        
        return {
          member_id: member.member_id,
          name: member.name,
          fineAmount: funeralFines[0]?.amount || 0,
          fineCount: funeralFines.length
        };
      })
      .filter(member => member.fineAmount > 0);

    res.status(200).json({
      message: "Funeral attendance fines retrieved successfully",
      finedMembers: finedMembers,
      totalFinedMembers: finedMembers.length,
      totalFineAmount: finedMembers.reduce((sum, member) => sum + member.fineAmount, 0)
    });
  } catch (error) {
    res.status(500).json({ message: "Error retrieving funeral fines", error: error.message });
  }
};

//update funeral extraDue fines
exports.updateMemberExtraDueFines = async (req, res) => {
  try {
    const dueData = req.body;
    if (!dueData) {
      return res.status(400).json({ message: "Invalid request data." });
    }
    //get member document
    const member_Id = await Member.findOne({
      member_id: dueData.dueMemberId,
    }).select("_id member_id area status statusHistory paidFreeYears roles");
    if (!member_Id) {
      return res.status(404).json({ message: "Member not found." });
    }

    // Get funeral object id and date
    const funeralDoc = await Funeral.findOne({
      deceased_id: dueData.deceased_id,
    }).select("_id date");

    const funeralYear = funeralDoc?.date
      ? new Date(funeralDoc.date).getFullYear()
      : new Date().getFullYear();
    const [{ extraDonationExemptStatuses }, adminStructure] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(funeralYear),
    ]);
    const extraDonationOfficerData = getExemptOfficerData(
      adminStructure,
      extraDonationExemptStatuses,
      member_Id.area || null
    );
    if (
      isMemberExempt(
        member_Id,
        extraDonationExemptStatuses,
        extraDonationOfficerData,
        funeralDoc?.date || new Date()
      )
    ) {
      return res.status(400).json({
        message: "මෙම සාමාජිකයා අතිරේක ආධාර ගෙවීමෙන් නිදහස් කර ඇත.",
      });
    }
    const eventId = funeralDoc?._id;
    //update funeral for extraDue members
    const updatedFuneral = await Funeral.findByIdAndUpdate(eventId, {
      $addToSet: { extraDueMembers: dueData.dueMemberId },
    });
    // Update fines of the member
    const updatedDue = await Member.findByIdAndUpdate(
      member_Id,
      {
        $push: {
          // Use MongoDB's $push to add a new fine to the array
          fines: {
            eventId: eventId,
            eventType: "extraDue",
            amount: dueData.amount,
            date: funeralDoc?.date || new Date(),
          },
        },
      },
      { new: false } // Return the updated document
    );
    const { member_id, name, fines } = updatedDue;
    res.status(200).json({
      message: "Funeral extra due updated successfully.",
      updatedDue: { member_id, name, fines },
    });
  } catch (error) {
    console.error("Error updating extra due fines:", error);
  res.status(500).json({ message: "Internal server error." });
  }
};

// Edit an existing extraDue fine (amount and/or member)
exports.editMemberExtraDueFine = async (req, res) => {
  try {
    const {
      fine_id,
      original_member_id,
      new_member_id,
      amount,
      deceased_id,
    } = req.body || {};

    const origId = Number(original_member_id);
    const newId = Number(new_member_id);
    const parsedAmount = Number(amount);

    if (
      !fine_id ||
      !Number.isInteger(origId) ||
      origId <= 0 ||
      !Number.isInteger(newId) ||
      newId <= 0 ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0
    ) {
      return res.status(400).json({
        message: "කරුණාකර වලංගු සාමාජික අංකයක් සහ මුදලක් ඇතුළත් කරන්න.",
      });
    }

    const originalMember = await Member.findOne({ member_id: origId });
    if (!originalMember) {
      return res.status(404).json({ message: "මුල් සාමාජිකයා සොයා ගත නොහැක." });
    }

    const fineDoc = originalMember.fines.id(fine_id);
    if (!fineDoc || fineDoc.eventType !== "extraDue") {
      return res.status(404).json({ message: "අදාළ අතිරේක ආධාර හිඟ සටහන සොයා ගත නොහැක." });
    }

    if (newId === origId) {
      fineDoc.amount = parsedAmount;
      await originalMember.save();
      return res.status(200).json({
        message: "අතිරේක ආධාර හිඟ සටහන සාර්ථකව යාවත්කාලීන කරන ලදී.",
        member_id: newId,
        amount: parsedAmount,
      });
    }

    const targetMember = await Member.findOne({ member_id: newId }).select(
      "_id member_id name area status statusHistory paidFreeYears roles fines"
    );
    if (!targetMember) {
      return res.status(404).json({ message: "නව සාමාජිකයා සොයා ගත නොහැක." });
    }

    const funeralDoc = fineDoc.eventId
      ? await Funeral.findById(fineDoc.eventId).select("_id date")
      : deceased_id
        ? await Funeral.findOne({ deceased_id }).select("_id date")
        : null;

    const funeralYear = funeralDoc?.date
      ? new Date(funeralDoc.date).getFullYear()
      : new Date().getFullYear();
    const [{ extraDonationExemptStatuses }, adminStructure] = await Promise.all([
      getExemptionSettings(),
      getAdminForYear(funeralYear),
    ]);
    const extraDonationOfficerData = getExemptOfficerData(
      adminStructure,
      extraDonationExemptStatuses,
      targetMember.area || null
    );
    if (
      isMemberExempt(
        targetMember,
        extraDonationExemptStatuses,
        extraDonationOfficerData,
        funeralDoc?.date || new Date()
      )
    ) {
      return res.status(400).json({
        message: "මෙම සාමාජිකයා අතිරේක ආධාර ගෙවීමෙන් නිදහස් කර ඇත.",
      });
    }

    const eventId = fineDoc.eventId || funeralDoc?._id;
    const fineDate = fineDoc.date || funeralDoc?.date || new Date();

    // Remove old fine from original member
    originalMember.fines.pull({ _id: fine_id });
    await originalMember.save();

    // Add updated fine to target member
    targetMember.fines.push({
      eventId,
      eventType: "extraDue",
      amount: parsedAmount,
      date: fineDate,
    });
    await targetMember.save();

    if (eventId) {
      const stillHasOtherExtraDue = (originalMember.fines || []).some(
        (f) =>
          f.eventType === "extraDue" &&
          f.eventId &&
          f.eventId.toString() === eventId.toString()
      );
      await Funeral.findByIdAndUpdate(eventId, {
        $addToSet: { extraDueMembers: newId },
      });
      if (!stillHasOtherExtraDue) {
        await Funeral.findByIdAndUpdate(eventId, {
          $pull: { extraDueMembers: { $in: [origId, String(origId)] } },
        });
      }
    }

    return res.status(200).json({
      message: "අතිරේක ආධාර හිඟ සටහන සාර්ථකව යාවත්කාලීන කරන ලදී.",
      member_id: newId,
      amount: parsedAmount,
    });
  } catch (error) {
    console.error("Error editing extra due fine:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

//get Funeral Extra Due Members By DeceasedId
exports.getFuneralExDueMembersByDeceasedId = async (req, res) => {
  try {
    const { deceased_id } = req.query;

    // Find funeral details and select only extraDueMembers
    const { extraDueMembers, _id: funeralId } = await Funeral.findOne({
      deceased_id,
    }).select("_id extraDueMembers");

    if (!extraDueMembers) {
      return res.status(404).json({ message: "No funeral found." });
    }

    // Use Promise.all to resolve all member lookups
    const extraDueMembersInfo = await Promise.all(
      extraDueMembers.map(async (memberId) => {
        const extraDueMember = await Member.findOne({
          member_id: memberId,
        }).select("-_id member_id name fines dateOfDeath nominalMember");

        if (!extraDueMember) return null; // Handle case where the member is not found
        // Filter fines to only include those that match the eventId
        const filteredFines = extraDueMember.fines.filter(
          (fine) => fine.eventId && fine.eventId.toString() === funeralId.toString() && fine.eventType === "extraDue"
        );
        return {
          member_id: extraDueMember.member_id,
          name: getDisplayMemberName(extraDueMember, { withSuffix: true }),
          fines: filteredFines, // Only matching fines
        };
      })
    );
    //structured dues for a member on selected deceased
    const mappedExtraDues = extraDueMembersInfo.filter(Boolean).map((member) => {
      return member.fines.map((fine) => {
        return {
          memberId: member.member_id,
          name: member.name,
          extraDue: fine.amount,
          id:fine._id,
        };
      });
    });
    //getting all to an array
    const extraDueMembersPaidInfo = mappedExtraDues.flat();
    res.status(200).json({
      message: "Funeral extra due fetched successfully.",
      extraDueMembersPaidInfo: extraDueMembersPaidInfo.reverse(),
    });
  } catch (error) {
    console.error("Error fetching extra due members:", error);
    res.status(500).json({ message: "Internal server error." });
  }
};

// Helper: compute normalized coconutGiven, cashPaid, dueAmount for a member collection status
const computeExtraDonationEntry = (entry, donationAmount, coconutPrice) => {
  const safeDonation = Math.max(0, Number(donationAmount) || 0);
  const safeCoconut = Math.max(0, Number(coconutPrice) || 0);
  const status = entry?.status || "coconut_and_cash";
  switch (status) {
    case "coconut_and_cash":
      return { status, coconutGiven: true, cashPaid: safeDonation, dueAmount: 0 };
    case "cash_only":
      return { status, coconutGiven: false, cashPaid: safeDonation + safeCoconut, dueAmount: 0 };
    case "coconut_only":
      return { status, coconutGiven: true, cashPaid: 0, dueAmount: safeDonation };
    case "cash_no_coconut":
      return { status, coconutGiven: false, cashPaid: safeDonation, dueAmount: safeCoconut };
    case "unpaid":
      return { status, coconutGiven: false, cashPaid: 0, dueAmount: safeDonation + safeCoconut };
    case "custom":
      return {
        status,
        coconutGiven: Boolean(entry?.coconutGiven),
        cashPaid: Math.max(0, Number(entry?.cashPaid) || 0),
        dueAmount: Math.max(0, Number(entry?.dueAmount) || 0),
      };
    default:
      return { status: "coconut_and_cash", coconutGiven: true, cashPaid: safeDonation, dueAmount: 0 };
  }
};

// Helper: eligible members for extra donation collection in a specific area as of a funeral date
const getEligibleMembersForExtraDonationArea = async (area, referenceDate) => {
  const refDate = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();
  const [{ extraDonationExemptStatuses }, adminDoc, allAreaMembers] = await Promise.all([
    getExemptionSettings(),
    getAdminForYear(refDate.getFullYear()),
    Member.find({
      area,
      $or: [{ deactivated_at: { $exists: false } }, { deactivated_at: null }],
    })
      .populate("dependents", "dateOfDeath")
      .select("member_id name area status statusHistory paidFreeYears roles dateOfDeath nominalMember dependents")
      .sort({ member_id: 1 })
      .lean(),
  ]);

  const officerData = getExemptOfficerData(adminDoc, extraDonationExemptStatuses, area);
  return allAreaMembers
    .filter((m) => {
      if (m.dateOfDeath && new Date(m.dateOfDeath) <= refDate) {
        const hasLivingDependent = (m.dependents || []).some((d) => d && !d.dateOfDeath);
        if (!hasLivingDependent) return false;
      }
      return !isMemberExempt(m, extraDonationExemptStatuses, officerData, refDate);
    })
    .map((m) => ({
      member_id: m.member_id,
      name: getDisplayMemberName(m, { withSuffix: true }),
      area: m.area || area,
    }));
};

// Helper: build area-by-area summaries and grand totals for a funeral's extra donation collection
const buildExtraDonationSummaries = (funeral, allAreas) => {
  const savedAreas = funeral?.extraDonationCollection?.areas || [];
  const savedByArea = new Map();
  savedAreas.forEach((a) => {
    if (a && a.area) savedByArea.set(a.area, a);
  });

  const mergedAreas = Array.from(new Set([...(allAreas || []), ...Array.from(savedByArea.keys())])).sort();
  let totalCoconuts = 0;
  let totalCash = 0;
  let totalDue = 0;
  let recordedAreasCount = 0;
  let totalRecordedMembers = 0;

  const areaSummaries = mergedAreas.map((areaName) => {
    const saved = savedByArea.get(areaName);
    if (!saved) {
      return {
        area: areaName,
        isRecorded: false,
        memberCount: 0,
        coconuts: 0,
        cashPaid: 0,
        dueAmount: 0,
        updatedAt: null,
      };
    }
    const membersList = saved.members || [];
    const coconuts = membersList.reduce((s, m) => s + (m.coconutGiven ? 1 : 0), 0);
    const cashPaid = membersList.reduce((s, m) => s + (Number(m.cashPaid) || 0), 0);
    const dueAmount = membersList.reduce((s, m) => s + (Number(m.dueAmount) || 0), 0);
    totalCoconuts += coconuts;
    totalCash += cashPaid;
    totalDue += dueAmount;
    recordedAreasCount += 1;
    totalRecordedMembers += membersList.length;

    return {
      area: areaName,
      isRecorded: true,
      memberCount: membersList.length,
      coconuts,
      cashPaid,
      dueAmount,
      updatedAt: saved.updatedAt || null,
    };
  });

  return {
    areaSummaries,
    grandTotals: {
      totalCoconuts,
      totalCash,
      totalDue,
      recordedAreasCount,
      totalAreasCount: mergedAreas.length,
      totalRecordedMembers,
    },
  };
};

// Helper: keep a single Income ledger entry synced with total collected extra donation cash for a funeral
const syncFuneralExtraDonationIncome = async (funeral) => {
  const collection = funeral.extraDonationCollection || {};
  const areas = collection.areas || [];
  let totalCash = 0;
  let totalCoconuts = 0;
  areas.forEach((a) => {
    (a.members || []).forEach((m) => {
      totalCash += Number(m.cashPaid) || 0;
      if (m.coconutGiven) totalCoconuts += 1;
    });
  });

  const existingIncomeId = collection.incomeId || null;

  if (totalCash <= 0) {
    if (existingIncomeId) {
      await Income.findByIdAndDelete(existingIncomeId);
      funeral.extraDonationCollection.incomeId = null;
    }
    return null;
  }

  let deceasedLabel = "";
  let memberIdLabel = "";
  if (funeral.member_id) {
    const memberDoc = funeral.member_id.name
      ? funeral.member_id
      : await Member.findById(funeral.member_id).select("member_id name dependents").lean();
    if (memberDoc) {
      memberIdLabel = `#${memberDoc.member_id}`;
      if (funeral.deceased_id && String(funeral.deceased_id) !== String(memberDoc._id)) {
        const dep = (memberDoc.dependents || []).find(
          (d) => d && String(d._id) === String(funeral.deceased_id)
        );
        deceasedLabel = dep?.name || memberDoc.name || "";
      } else {
        deceasedLabel = memberDoc.name || "";
      }
    }
  }

  const description = `අවමංගල්‍ය අතිරේක ආධාර — ${deceasedLabel || "සාමාජික"} ${memberIdLabel ? `(${memberIdLabel}) ` : ""}| පොල්: ${totalCoconuts}, මුදල්: රු. ${totalCash.toLocaleString()} (ප්‍රදේශ ${areas.length})`;

  if (existingIncomeId) {
    const updated = await Income.findByIdAndUpdate(
      existingIncomeId,
      {
        date: funeral.date || new Date(),
        category: "අවමංගල්‍යයක් සඳහා අතිරේක ආධාර",
        description,
        amount: totalCash,
      },
      { new: true }
    );
    if (updated) return updated._id;
  }

  const created = await Income.create({
    date: funeral.date || new Date(),
    category: "අවමංගල්‍යයක් සඳහා අතිරේක ආධාර",
    description,
    amount: totalCash,
  });
  funeral.extraDonationCollection.incomeId = created._id;
  return created._id;
};

// GET /funeral/extraDonationCollection/:funeralId?area=...
exports.getFuneralExtraDonationCollection = async (req, res) => {
  try {
    const { funeralId } = req.params;
    const requestedArea = req.query.area ? String(req.query.area).trim() : "";

    const [funeral, defaultDonationAmount, rawAreas] = await Promise.all([
      Funeral.findById(funeralId).populate("member_id", "member_id name area dependents").lean(),
      getExtraDonationAmount(),
      Member.distinct("area"),
    ]);

    if (!funeral) {
      return res.status(404).json({ success: false, message: "අවමංගල්‍ය උත්සවය සොයා ගත නොහැක." });
    }

    const allAreas = rawAreas.filter((a) => a && a.trim() !== "").sort();
    const collection = funeral.extraDonationCollection || {};
    const donationAmount =
      collection.donationAmount !== null && collection.donationAmount !== undefined
        ? Number(collection.donationAmount)
        : defaultDonationAmount;
    const coconutPrice = Number(collection.coconutPrice || 0);
    const { areaSummaries, grandTotals } = buildExtraDonationSummaries(funeral, allAreas);

    let activeArea = null;
    if (requestedArea) {
      const eligibleMembers = await getEligibleMembersForExtraDonationArea(
        requestedArea,
        funeral.date ? new Date(funeral.date) : new Date()
      );
      const savedAreaDoc = (collection.areas || []).find((a) => a && a.area === requestedArea);

      // Load any existing extraDue fines for this funeral for members in this area
      const memberIdsToCheck = Array.from(
        new Set([
          ...eligibleMembers.map((m) => m.member_id),
          ...((savedAreaDoc?.members || []).map((m) => m.member_id)),
        ])
      );
      const memberFineDocs = memberIdsToCheck.length > 0
        ? await Member.find({ member_id: { $in: memberIdsToCheck } })
            .select("member_id name fines")
            .lean()
        : [];
      const existingFineByMemberId = new Map();
      memberFineDocs.forEach((doc) => {
        const totalForFuneral = (doc.fines || [])
          .filter(
            (f) =>
              f &&
              f.eventType === "extraDue" &&
              f.eventId &&
              f.eventId.toString() === funeral._id.toString()
          )
          .reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
        if (totalForFuneral > 0) {
          existingFineByMemberId.set(doc.member_id, totalForFuneral);
        }
      });

      const savedMembersMap = new Map();
      (savedAreaDoc?.members || []).forEach((m) => savedMembersMap.set(m.member_id, m));

      const mergedMembers = eligibleMembers.map((em) => {
        const saved = savedMembersMap.get(em.member_id);
        if (saved) {
          savedMembersMap.delete(em.member_id);
          return {
            member_id: em.member_id,
            name: em.name || saved.name || "",
            status: saved.status || "coconut_and_cash",
            coconutGiven: Boolean(saved.coconutGiven),
            cashPaid: Number(saved.cashPaid) || 0,
            dueAmount: Number(saved.dueAmount) || 0,
            remarks: saved.remarks || "",
            hasExistingFine: existingFineByMemberId.has(em.member_id),
          };
        }

        // Preserve existing extraDue fines on unrecorded areas without discarding them
        const existingFine = existingFineByMemberId.get(em.member_id) || 0;
        if (existingFine > 0) {
          if (coconutPrice > 0 && existingFine === donationAmount + coconutPrice) {
            return {
              member_id: em.member_id,
              name: em.name,
              status: "unpaid",
              coconutGiven: false,
              cashPaid: 0,
              dueAmount: existingFine,
              remarks: "",
              hasExistingFine: true,
            };
          }
          if (existingFine === donationAmount) {
            return {
              member_id: em.member_id,
              name: em.name,
              status: "coconut_only",
              coconutGiven: true,
              cashPaid: 0,
              dueAmount: existingFine,
              remarks: "",
              hasExistingFine: true,
            };
          }
          if (coconutPrice > 0 && existingFine === coconutPrice) {
            return {
              member_id: em.member_id,
              name: em.name,
              status: "cash_no_coconut",
              coconutGiven: false,
              cashPaid: donationAmount,
              dueAmount: existingFine,
              remarks: "",
              hasExistingFine: true,
            };
          }
          return {
            member_id: em.member_id,
            name: em.name,
            status: "custom",
            coconutGiven: false,
            cashPaid: 0,
            dueAmount: existingFine,
            remarks: "",
            hasExistingFine: true,
          };
        }

        return {
          member_id: em.member_id,
          name: em.name,
          status: "coconut_and_cash",
          coconutGiven: true,
          cashPaid: donationAmount,
          dueAmount: 0,
          remarks: "",
          hasExistingFine: false,
        };
      });

      // Keep any previously saved members that may have later changed area/status
      savedMembersMap.forEach((saved) => {
        mergedMembers.push({
          member_id: saved.member_id,
          name: saved.name || "",
          status: saved.status || "coconut_and_cash",
          coconutGiven: Boolean(saved.coconutGiven),
          cashPaid: Number(saved.cashPaid) || 0,
          dueAmount: Number(saved.dueAmount) || 0,
          remarks: saved.remarks || "",
          hasExistingFine: existingFineByMemberId.has(saved.member_id),
        });
      });

      mergedMembers.sort((a, b) => a.member_id - b.member_id);

      activeArea = {
        area: requestedArea,
        isRecorded: Boolean(savedAreaDoc),
        updatedAt: savedAreaDoc?.updatedAt || null,
        members: mergedMembers,
      };
    }

    return res.status(200).json({
      success: true,
      funeralId: funeral._id,
      donationAmount,
      defaultDonationAmount,
      coconutPrice,
      incomeId: collection.incomeId || null,
      allAreas,
      areaSummaries,
      grandTotals,
      activeArea,
    });
  } catch (error) {
    console.error("Error fetching funeral extra donation collection:", error);
    return res.status(500).json({
      success: false,
      message: "අතිරේක ආධාර එකතු කිරීම් තොරතුරු ලබා ගැනීමේදී දෝෂයක් ඇති විය.",
    });
  }
};

// PUT /funeral/extraDonationCollection/:funeralId/area
exports.saveAreaExtraDonationCollection = async (req, res) => {
  try {
    const { funeralId } = req.params;
    const { area, donationAmount, coconutPrice, members } = req.body || {};

    const cleanArea = String(area || "").trim();
    const safeDonation = Number(donationAmount);
    const safeCoconut = Number(coconutPrice);

    if (!cleanArea) {
      return res.status(400).json({ success: false, message: "කරුණාකර ප්‍රදේශය තෝරන්න." });
    }
    if (!Number.isFinite(safeDonation) || safeDonation < 0) {
      return res.status(400).json({ success: false, message: "වලංගු අතිරේක ආධාර මුදලක් ඇතුළත් කරන්න." });
    }
    if (!Number.isFinite(safeCoconut) || safeCoconut < 0) {
      return res.status(400).json({ success: false, message: "වලංගු පොල් මිලක් ඇතුළත් කරන්න." });
    }
    if (!Array.isArray(members)) {
      return res.status(400).json({ success: false, message: "වලංගු සාමාජික ලැයිස්තුවක් අවශ්‍ය වේ." });
    }

    const funeral = await Funeral.findById(funeralId).populate("member_id", "member_id name area dependents");
    if (!funeral) {
      return res.status(404).json({ success: false, message: "අවමංගල්‍ය උත්සවය සොයා ගත නොහැක." });
    }

    const normalizedMembers = members
      .map((m) => {
        const memberIdNum = Number(m.member_id);
        if (!Number.isInteger(memberIdNum) || memberIdNum <= 0) return null;
        const computed = computeExtraDonationEntry(m, safeDonation, safeCoconut);
        return {
          member_id: memberIdNum,
          name: String(m.name || "").trim(),
          status: computed.status,
          coconutGiven: computed.coconutGiven,
          cashPaid: computed.cashPaid,
          dueAmount: computed.dueAmount,
          remarks: String(m.remarks || "").trim(),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.member_id - b.member_id);

    if (!funeral.extraDonationCollection) {
      funeral.extraDonationCollection = {
        donationAmount: safeDonation,
        coconutPrice: safeCoconut,
        incomeId: null,
        areas: [],
      };
    }

    funeral.extraDonationCollection.donationAmount = safeDonation;
    funeral.extraDonationCollection.coconutPrice = safeCoconut;

    const existingAreas = funeral.extraDonationCollection.areas || [];
    const areaIdx = existingAreas.findIndex((a) => a && a.area === cleanArea);
    const updatedAreaPayload = {
      area: cleanArea,
      collectedDate: new Date(),
      updatedAt: new Date(),
      members: normalizedMembers,
    };

    if (areaIdx !== -1) {
      existingAreas[areaIdx] = updatedAreaPayload;
    } else {
      existingAreas.push(updatedAreaPayload);
    }
    funeral.extraDonationCollection.areas = existingAreas;
    funeral.markModified("extraDonationCollection");

    // Area-scoped sync with Member.fines (extraDue) and Funeral.extraDueMembers
    const areaMemberIds = normalizedMembers.map((m) => m.member_id);
    const memberDocs = areaMemberIds.length > 0
      ? await Member.find({ member_id: { $in: areaMemberIds } })
      : [];
    const memberDocMap = new Map();
    memberDocs.forEach((doc) => memberDocMap.set(doc.member_id, doc));

    const dueIdsSet = new Set(
      (funeral.extraDueMembers || []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    );

    const fineDate = funeral.date || new Date();
    const savePromises = [];

    normalizedMembers.forEach((entry) => {
      const mDoc = memberDocMap.get(entry.member_id);
      if (!mDoc) return;

      const matchingFineIndices = [];
      (mDoc.fines || []).forEach((f, idx) => {
        if (
          f &&
          f.eventType === "extraDue" &&
          f.eventId &&
          f.eventId.toString() === funeral._id.toString()
        ) {
          matchingFineIndices.push(idx);
        }
      });

      if (entry.dueAmount > 0) {
        if (matchingFineIndices.length > 0) {
          // Update first matching fine; remove duplicates if any
          mDoc.fines[matchingFineIndices[0]].amount = entry.dueAmount;
          mDoc.fines[matchingFineIndices[0]].date = mDoc.fines[matchingFineIndices[0]].date || fineDate;
          if (matchingFineIndices.length > 1) {
            const idsToRemove = matchingFineIndices
              .slice(1)
              .map((i) => mDoc.fines[i]._id)
              .filter(Boolean);
            idsToRemove.forEach((fid) => mDoc.fines.pull({ _id: fid }));
          }
        } else {
          mDoc.fines.push({
            eventId: funeral._id,
            eventType: "extraDue",
            amount: entry.dueAmount,
            date: fineDate,
          });
        }
        dueIdsSet.add(entry.member_id);
        mDoc.markModified("fines");
        savePromises.push(mDoc.save());
      } else if (matchingFineIndices.length > 0) {
        const idsToRemove = matchingFineIndices
          .map((i) => mDoc.fines[i]._id)
          .filter(Boolean);
        idsToRemove.forEach((fid) => mDoc.fines.pull({ _id: fid }));
        dueIdsSet.delete(entry.member_id);
        mDoc.markModified("fines");
        savePromises.push(mDoc.save());
      }
    });

    await Promise.all(savePromises);
    funeral.extraDueMembers = Array.from(dueIdsSet).sort((a, b) => a - b);

    // Sync single Income ledger record for collected cash
    const incomeId = await syncFuneralExtraDonationIncome(funeral);
    await funeral.save();

    const rawAreas = await Member.distinct("area");
    const allAreas = rawAreas.filter((a) => a && a.trim() !== "").sort();
    const { areaSummaries, grandTotals } = buildExtraDonationSummaries(funeral.toObject(), allAreas);

    return res.status(200).json({
      success: true,
      message: `${cleanArea} ප්‍රදේශයේ අතිරේක ආධාර එකතු කිරීම සාර්ථකව සුරකින ලදී.`,
      incomeId: incomeId || null,
      donationAmount: safeDonation,
      coconutPrice: safeCoconut,
      areaSummaries,
      grandTotals,
    });
  } catch (error) {
    console.error("Error saving area extra donation collection:", error);
    return res.status(500).json({
      success: false,
      message: "අතිරේක ආධාර එකතු කිරීම සුරැකීමේදී දෝෂයක් ඇති විය.",
    });
  }
};

// Get available funerals for work attendance
exports.getAvailableFunerals = async (req, res) => {
  try {
    const funerals = await Funeral.find()
      .populate({
        path: "member_id",
        select: "name area member_id dependents",
        populate: {
          path: "dependents",
          select: "name relationship _id"
        }
      })
      .sort({ date: -1 })
      .limit(500);
    
    res.status(200).json({
      message: "Available funerals fetched successfully.",
      funerals: funerals.map((f) => {
        const obj = f.toObject();
        return {
          ...obj,
          hasBenefitSettlement: Boolean(obj.benefitSettlement?.settledDate),
          benefitNetPayable: obj.benefitSettlement?.settledDate
            ? obj.benefitSettlement.netPayableAmount
            : null,
        };
      })
    });
  } catch (error) {
    console.error("Error fetching available funerals:", error);
    res.status(500).json({ 
      message: "Internal server error.",
      error: error.message 
    });
  }
};

// Get funeral by ID with full details
exports.getFuneralById = async (req, res) => {
  try {
    const { funeralId } = req.params;
    
    // Validate the funeralId parameter
    if (!funeralId || funeralId === 'undefined' || funeralId === 'null') {
      return res.status(400).json({ 
        message: "Invalid funeral ID provided." 
      });
    }
    
    const funeral = await Funeral.findById(funeralId)
      .populate({
        path: "member_id",
        select: "name area member_id dependents",
        populate: {
          path: "dependents",
          select: "name relationship _id"
        }
      });
    
    if (!funeral) {
      return res.status(404).json({ message: "Funeral not found." });
    }
    
    res.status(200).json({
      message: "Funeral details fetched successfully.",
      funeral: funeral
    });
  } catch (error) {
    console.error("Error fetching funeral details:", error);
    res.status(500).json({ 
      message: "Internal server error.",
      error: error.message 
    });
  }
};

// Update funeral work attendance
exports.updateWorkAttendance = async (req, res) => {
  try {
    const { funeralId, funeralWorkAbsents = [], cemeteryWorkAbsents = [] } = req.body;
    
    if (!funeralId) {
      return res.status(400).json({ message: "Funeral ID is required." });
    }
    
    const funeral = await Funeral.findById(funeralId);
    
    if (!funeral) {
      return res.status(404).json({ message: "Funeral not found." });
    }
    
    // Get previous absent members for both types
    const previousFuneralAbsents = funeral.funeralWorkAbsents || [];
    const previousCemeteryAbsents = funeral.cemeteryWorkAbsents || [];
    const newFuneralAbsents = funeralWorkAbsents || [];
    const newCemeteryAbsents = cemeteryWorkAbsents || [];
    
    // Find members who were previously absent but now present (remove fines)
    const funeralNowPresent = previousFuneralAbsents.filter(memberId => !newFuneralAbsents.includes(memberId));
    const cemeteryNowPresent = previousCemeteryAbsents.filter(memberId => !newCemeteryAbsents.includes(memberId));
    
    // Find members who are newly absent (add fines)
    const funeralNewlyAbsent = newFuneralAbsents.filter(memberId => !previousFuneralAbsents.includes(memberId));
    const cemeteryNewlyAbsent = newCemeteryAbsents.filter(memberId => !previousCemeteryAbsents.includes(memberId));
    
    // Get fine amounts from database settings
    const fineSettings = await getFineSettings();
    const funeralWorkFine = fineSettings.funeralWorkFine;
    const cemeteryWorkFine = fineSettings.cemeteryWorkFine;
    
    // Track how many event absent fines will be removed when adding work fines
    let eventFinesRemovedCount = 0;
    
    // Check if newly absent members have existing event absent fines (will be removed)
    if (funeralNewlyAbsent.length > 0 || cemeteryNewlyAbsent.length > 0) {
      const allNewlyAbsent = [...new Set([...funeralNewlyAbsent, ...cemeteryNewlyAbsent])];
      const membersWithEventFines = await Member.find({
        member_id: { $in: allNewlyAbsent },
        fines: {
          $elemMatch: {
            eventId: funeralId,
            eventType: 'funeral'
          }
        }
      }).select('member_id');
      eventFinesRemovedCount = membersWithEventFines.length;
    }
    
    // Remove funeral work fines for members who are now present
    if (funeralNowPresent.length > 0) {
      const memberObjectIds = await Member.find({ member_id: { $in: funeralNowPresent } }).select('_id');
      const objectIds = memberObjectIds.map(m => m._id);
      
      await Member.updateMany(
        { _id: { $in: objectIds } },
        { 
          $pull: { 
            fines: { 
              eventId: funeralId,
              eventType: "funeral-work"
            }
          }
        }
      );
    }
    
    // Remove cemetery work fines for members who are now present
    if (cemeteryNowPresent.length > 0) {
      const memberObjectIds = await Member.find({ member_id: { $in: cemeteryNowPresent } }).select('_id');
      const objectIds = memberObjectIds.map(m => m._id);
      
      await Member.updateMany(
        { _id: { $in: objectIds } },
        { 
          $pull: { 
            fines: { 
              eventId: funeralId,
              eventType: "cemetery-work"
            }
          }
        }
      );
    }
    
    // Add funeral work fines for newly absent members and remove event absent fines if they exist
    if (funeralNewlyAbsent.length > 0) {
      const memberObjectIds = await Member.find({ member_id: { $in: funeralNewlyAbsent } }).select('_id');
      
      for (let memberObjId of memberObjectIds) {
        // First, remove any event absent fine for this funeral
        await Member.findByIdAndUpdate(
          memberObjId._id,
          {
            $pull: {
              fines: {
                eventId: funeralId,
                eventType: "funeral"
              }
            }
          }
        );
        
        // Then add the funeral-work fine
        await Member.findByIdAndUpdate(
          memberObjId._id,
          {
            $push: {
              fines: {
                eventId: funeralId,
                eventType: "funeral-work",
                amount: funeralWorkFine,
                date: funeral.date
              }
            }
          }
        );
      }
    }
    
    // Add cemetery work fines for newly absent members and remove event absent fines if they exist
    if (cemeteryNewlyAbsent.length > 0) {
      const memberObjectIds = await Member.find({ member_id: { $in: cemeteryNewlyAbsent } }).select('_id');
      
      for (let memberObjId of memberObjectIds) {
        // First, remove any event absent fine for this funeral
        await Member.findByIdAndUpdate(
          memberObjId._id,
          {
            $pull: {
              fines: {
                eventId: funeralId,
                eventType: "funeral"
              }
            }
          }
        );
        
        // Then add the cemetery-work fine
        await Member.findByIdAndUpdate(
          memberObjId._id,
          {
            $push: {
              fines: {
                eventId: funeralId,
                eventType: "cemetery-work",
                amount: cemeteryWorkFine,
                date: funeral.date
              }
            }
          }
        );
      }
    }
    
    // Update separate absent arrays
    funeral.funeralWorkAbsents = newFuneralAbsents;
    funeral.cemeteryWorkAbsents = newCemeteryAbsents;
    
    // Update combined assignmentAbsents for backward compatibility
    const combinedAbsents = [...new Set([...newFuneralAbsents, ...newCemeteryAbsents])];
    funeral.assignmentAbsents = combinedAbsents;
    
    await funeral.save();
    
    res.status(200).json({
      message: "Funeral work attendance updated successfully.",
      funeral: funeral,
      funeralFinesAdded: funeralNewlyAbsent.length,
      funeralFinesRemoved: funeralNowPresent.length,
      cemeteryFinesAdded: cemeteryNewlyAbsent.length,
      cemeteryFinesRemoved: cemeteryNowPresent.length,
      eventFinesRemoved: eventFinesRemovedCount
    });
  } catch (error) {
    console.error("Error updating funeral work attendance:", error);
    res.status(500).json({ message: "Internal server error." });
  }
};

// Get actual fine amounts for a funeral from member documents
exports.getFuneralWorkFineAmounts = async (req, res) => {
  try {
    const { funeralId } = req.params;
    
    if (!funeralId) {
      return res.status(400).json({ message: "Funeral ID is required." });
    }
    
    console.log(`[getFuneralWorkFineAmounts] Getting fine amounts for funeralId: ${funeralId}`);
    
    // First, get the funeral document to find absent members
    const funeral = await Funeral.findById(funeralId);
    
    if (!funeral) {
      return res.status(404).json({ message: "Funeral not found." });
    }
    
    console.log(`[getFuneralWorkFineAmounts] Funeral found. funeralWorkAbsents: ${funeral.funeralWorkAbsents?.length || 0}, cemeteryWorkAbsents: ${funeral.cemeteryWorkAbsents?.length || 0}`);
    
    let funeralWorkFine = null;
    let cemeteryWorkFine = null;
    
    // Get funeral work fine amount from the first absent member
    if (funeral.funeralWorkAbsents && funeral.funeralWorkAbsents.length > 0) {
      const firstAbsentMemberId = funeral.funeralWorkAbsents[0];
      console.log(`[getFuneralWorkFineAmounts] Looking for funeral-work fine in member: ${firstAbsentMemberId}`);
      
      const member = await Member.findOne({ member_id: firstAbsentMemberId }).select('fines');
      
      if (member && member.fines) {
        const fine = member.fines.find(f => 
          f.eventId && f.eventId.toString() === funeralId.toString() && 
          f.eventType === 'funeral-work'
        );
        
        if (fine) {
          funeralWorkFine = fine.amount;
          console.log(`[getFuneralWorkFineAmounts] ✓ Found funeral-work fine: ${funeralWorkFine} for member ${firstAbsentMemberId}`);
        } else {
          console.log(`[getFuneralWorkFineAmounts] ✗ No funeral-work fine found for member ${firstAbsentMemberId}`);
        }
      }
    }
    
    // Get cemetery work fine amount from the first absent member
    if (funeral.cemeteryWorkAbsents && funeral.cemeteryWorkAbsents.length > 0) {
      const firstAbsentMemberId = funeral.cemeteryWorkAbsents[0];
      console.log(`[getFuneralWorkFineAmounts] Looking for cemetery-work fine in member: ${firstAbsentMemberId}`);
      
      const member = await Member.findOne({ member_id: firstAbsentMemberId }).select('fines');
      
      if (member && member.fines) {
        const fine = member.fines.find(f => 
          f.eventId && f.eventId.toString() === funeralId.toString() && 
          f.eventType === 'cemetery-work'
        );
        
        if (fine) {
          cemeteryWorkFine = fine.amount;
          console.log(`[getFuneralWorkFineAmounts] ✓ Found cemetery-work fine: ${cemeteryWorkFine} for member ${firstAbsentMemberId}`);
        } else {
          console.log(`[getFuneralWorkFineAmounts] ✗ No cemetery-work fine found for member ${firstAbsentMemberId}`);
        }
      }
    }
    
    // If no fines found (no one was absent), use current settings as default
    if (funeralWorkFine === null || cemeteryWorkFine === null) {
      console.log(`[getFuneralWorkFineAmounts] Using current system settings for missing fine amounts.`);
      const fineSettings = await getFineSettings();
      funeralWorkFine = funeralWorkFine || fineSettings.funeralWorkFine;
      cemeteryWorkFine = cemeteryWorkFine || fineSettings.cemeteryWorkFine;
    }
    
    console.log(`[getFuneralWorkFineAmounts] Final amounts - funeralWorkFine: ${funeralWorkFine}, cemeteryWorkFine: ${cemeteryWorkFine}`);
    
    res.status(200).json({
      success: true,
      fineAmounts: {
        funeralWorkFine,
        cemeteryWorkFine
      }
    });
  } catch (error) {
    console.error("Error fetching funeral work fine amounts:", error);
    res.status(500).json({ message: "Internal server error." });
  }
};

// Delete a funeral by deceased_id and cleanup associated fines
exports.deleteFuneralByDeceasedId = async (req, res) => {
  try {
    const { deceased_id } = req.body;
    if (!deceased_id) {
      return res.status(400).json({ success: false, message: 'deceased_id is required' });
    }

    // Find the funeral document
    const funeral = await Funeral.findOne({ deceased_id });
    if (!funeral) {
      return res.status(404).json({ success: false, message: 'Funeral not found for given deceased_id' });
    }

    const memberDoc = funeral.member_id ? await Member.findById(funeral.member_id) : null;
    const { canDelete, blockers } = await getFuneralDeleteBlockers(funeral, memberDoc);
    if (!canDelete) {
      return res.status(400).json({
        success: false,
        message: 'මෙම අවමංගල්‍යයට අදාළ දත්ත ඇතුළත් කර ඇති බැවින් ඉවත් කළ නොහැක.',
        blockers,
      });
    }

    await Funeral.findByIdAndDelete(funeral._id);

    return res.status(200).json({ success: true, message: 'Funeral deleted successfully' });
  } catch (error) {
    console.error('Error deleting funeral by deceased_id:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
  }
};

// Pure + DB-backed blocker check for removing a death/funeral record safely
async function getFuneralDeleteBlockers(funeral, memberDoc = null, hasFineOverride = null) {
  const blockers = [];

  if (funeral) {
    if (
      (funeral.cemeteryAssignments?.length || 0) > 0 ||
      (funeral.funeralAssignments?.length || 0) > 0
    ) {
      blockers.push("කටයුතු පැවරීම් ඇතුළත් කර ඇත");
    }
    if (
      (funeral.eventAbsents?.length || 0) > 0 ||
      (funeral.exemptEventPresents?.length || 0) > 0
    ) {
      blockers.push("අවමංගල්‍ය උත්සව පැමිණීම් සටහන් කර ඇත");
    }
    if (
      (funeral.funeralWorkAbsents?.length || 0) > 0 ||
      (funeral.cemeteryWorkAbsents?.length || 0) > 0 ||
      (funeral.assignmentAbsents?.length || 0) > 0
    ) {
      blockers.push("සුසන භූමි / කටයුතු පැමිණීම් සටහන් කර ඇත");
    }
    if ((funeral.extraDueMembers?.length || 0) > 0) {
      blockers.push("අතිරේක ආධාර හිඟ තොරතුරු ඇතුළත් කර ඇත");
    }
    if ((funeral.extraDonationCollection?.areas?.length || 0) > 0) {
      blockers.push("අතිරේක ආධාර එකතු කිරීමේ තොරතුරු ඇතුළත් කර ඇත");
    }
    if (funeral.benefitSettlement?.settledDate) {
      blockers.push("අවමංගල්‍ය ප්‍රතිලාභ ගෙවීම සටහන් කර ඇත");
    }

    const hasFines =
      hasFineOverride !== null
        ? hasFineOverride
        : (await Member.countDocuments({ "fines.eventId": funeral._id })) > 0;
    if (hasFines) {
      blockers.push("සාමාජික දඩ මුදල් සටහන් කර ඇත");
    }

    const isMainMemberDeceased =
      funeral.deceased_id &&
      funeral.member_id &&
      String(funeral.deceased_id) === String(funeral.member_id);
    if (
      isMainMemberDeceased &&
      memberDoc &&
      (memberDoc.nominalMember?.name || memberDoc.membershipTransferredDate)
    ) {
      blockers.push("නාමික සාමාජිකත්වය හෝ සාමාජිකත්ව මාරුවක් සටහන් කර ඇත");
    }
  } else if (
    memberDoc &&
    (memberDoc.nominalMember?.name || memberDoc.membershipTransferredDate)
  ) {
    blockers.push("නාමික සාමාජිකත්වය හෝ සාමාජිකත්ව මාරුවක් සටහන් කර ඇත");
  }

  return {
    canDelete: blockers.length === 0,
    blockers: Array.from(new Set(blockers)),
  };
}
exports.getFuneralDeleteBlockers = getFuneralDeleteBlockers;

// Atomically validate and remove an accidental death + empty funeral record
exports.safeRemoveDeath = async (req, res) => {
  try {
    const { memberObjectId, deceasedObjectId, isMember } = req.body || {};
    const targetId = isMember ? memberObjectId : deceasedObjectId;

    if (!memberObjectId || !targetId) {
      return res.status(400).json({
        success: false,
        message: "අවශ්‍ය සාමාජික තොරතුරු අසම්පූර්ණයි.",
      });
    }

    const memberDoc = await Member.findById(memberObjectId);
    if (!memberDoc) {
      return res.status(404).json({ success: false, message: "සාමාජිකයා හමු නොවීය." });
    }

    const funeral = await Funeral.findOne({ deceased_id: targetId });
    if (funeral) {
      const { canDelete, blockers } = await getFuneralDeleteBlockers(funeral, memberDoc);
      if (!canDelete) {
        return res.status(400).json({
          success: false,
          message: "මෙම අවමංගල්‍යයට අදාළ දත්ත ඇතුළත් කර ඇති බැවින් ඉවත් කළ නොහැක.",
          blockers,
        });
      }
      await Funeral.findByIdAndDelete(funeral._id);
    } else if (isMember) {
      const { canDelete, blockers } = await getFuneralDeleteBlockers(null, memberDoc);
      if (!canDelete) {
        return res.status(400).json({
          success: false,
          message: "මෙම මරණ වාර්තාවට අදාළ දත්ත ඇතුළත් කර ඇති බැවින් ඉවත් කළ නොහැක.",
          blockers,
        });
      }
    }

    if (isMember) {
      await Member.findByIdAndUpdate(memberObjectId, { dateOfDeath: null });
    } else {
      await Dependent.findByIdAndUpdate(deceasedObjectId, { dateOfDeath: null });
    }

    return res.status(200).json({
      success: true,
      message: "මරණ වාර්තාව සහ අවමංගල්‍යය සාර්ථකව ඉවත් කරන ලදී.",
    });
  } catch (error) {
    console.error("Error safely removing death:", error.message);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Synchronize edited death/funeral date on Member/Dependent and linked Funeral
exports.updateDeathAndFuneralDate = async (req, res) => {
  try {
    const { memberObjectId, deceasedObjectId, isMember, dateOfDeath } = req.body || {};
    const targetId = isMember ? memberObjectId : deceasedObjectId;

    if (!memberObjectId || !targetId || !dateOfDeath) {
      return res.status(400).json({
        success: false,
        message: "දිනය සහ සාමාජික තොරතුරු අවශ්‍යයි.",
      });
    }

    const parsedDate = new Date(dateOfDeath);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "වලංගු දිනයක් ඇතුළත් කරන්න.",
      });
    }

    if (isMember) {
      await Member.findByIdAndUpdate(memberObjectId, { dateOfDeath: parsedDate });
    } else {
      await Dependent.findByIdAndUpdate(deceasedObjectId, { dateOfDeath: parsedDate });
    }

    await Funeral.findOneAndUpdate(
      { deceased_id: targetId },
      { $set: { date: parsedDate } }
    );

    return res.status(200).json({
      success: true,
      dateOfDeath: parsedDate,
      message: "මරණ / අවමංගල්‍ය දිනය සාර්ථකව යාවත්කාලීන කරන ලදී.",
    });
  } catch (error) {
    console.error("Error updating death/funeral date:", error.message);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
