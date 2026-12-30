const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");

const {getLastAssignmentInfo, createFuneral, updateFuneralAssignments, getFuneralByDeceasedId, deleteFuneralByDeceasedId, safeRemoveDeath, updateDeathAndFuneralDate, updateFuneralAbsents, getFuneralFines, updateMemberExtraDueFines, editMemberExtraDueFine, getFuneralExDueMembersByDeceasedId, getFuneralExtraDonationCollection, saveAreaExtraDonationCollection, getAvailableFunerals, getFuneralById, updateWorkAttendance, getFuneralWorkFineAmounts} = require("../controllers/funeralController");
const { getFuneralBenefitSettlement, saveFuneralBenefitSettlement, deleteFuneralBenefitSettlement } = require("../controllers/funeralBenefitController");


router.get("/getLastAssignmentInfo",  authMiddleware(['vice-secretary']), getLastAssignmentInfo);
router.post("/createFuneral",  authMiddleware(['vice-secretary']), createFuneral);
router.put("/updateFuneralAssignments/:funeral_id",  authMiddleware(['vice-secretary']), updateFuneralAssignments);
router.get("/getFuneralId",  authMiddleware(['vice-secretary']), getFuneralByDeceasedId);
router.post("/deleteFuneralByDeceasedId", authMiddleware(['vice-secretary']), deleteFuneralByDeceasedId);
router.post("/safeRemoveDeath", authMiddleware(['vice-secretary']), safeRemoveDeath);
router.patch("/updateDeathDate", authMiddleware(['vice-secretary']), updateDeathAndFuneralDate);
router.post("/funeralAbsents",  authMiddleware(['vice-secretary']), updateFuneralAbsents);
router.get("/getFuneralFines/:funeral_id",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getFuneralFines);
router.post("/updateMemberExtraDueFines",  authMiddleware(['vice-secretary', 'treasurer', 'vice-chairman']), updateMemberExtraDueFines);
router.put("/updateExtraDueFine", authMiddleware(['vice-secretary', 'treasurer', 'vice-chairman']), editMemberExtraDueFine);
router.get("/getFuneralExDueMembersByDeceasedId",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getFuneralExDueMembersByDeceasedId);
router.get("/extraDonationCollection/:funeralId", authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getFuneralExtraDonationCollection);
router.put("/extraDonationCollection/:funeralId/area", authMiddleware(['vice-secretary', 'treasurer', 'vice-chairman']), saveAreaExtraDonationCollection);
router.get("/getAvailableFunerals",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getAvailableFunerals);
router.get("/getFuneralById/:funeralId",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getFuneralById);
router.post("/updateWorkAttendance",  authMiddleware(['vice-secretary']), updateWorkAttendance);
router.get("/workFineAmounts/:funeralId",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getFuneralWorkFineAmounts);
router.get("/benefitSettlement/:funeralId", authMiddleware(['treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getFuneralBenefitSettlement);
router.put("/benefitSettlement/:funeralId", authMiddleware(['treasurer']), saveFuneralBenefitSettlement);
router.delete("/benefitSettlement/:funeralId", authMiddleware(['treasurer']), deleteFuneralBenefitSettlement);

module.exports = router;