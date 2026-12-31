const express = require("express");
// const memberController=require('../controllers/memberController')
const {
  getMemberById,
  getProfileInfo,
  updateProfileInfo,
  getMemberHasLoanById,
  getMyLoan,
  // getMemberLoanInfo,
  blacklistDueLoanMembers,
  getMember,
  getPayments,
  getFines,
  getMemberDueById,
  getFamily,
  updateDiedStatus,
  updateDependentDiedStatus,
  getActiveMembers,
  getAdminsForFuneral,
  getMembershipDeathById,
  getMemberAllInfoById,
  getNextId,
  getMemberIdsForFuneralAttendance,
  getMembersForFuneralDocument,
  getMembersForCommonWorkDocument,
  getMembersForMeetingAttendance,
  deleteFineById,
  createMember,
  getMemberForUpdate,
  transferMembershipToDependent,
  assignNominalMember,
  updateMember,
  deleteMember,
  getAllMembersWithStatus,
  searchMembersByArea,
  searchMembersByName,
  getAreas,
  getMembersForCollection,
  getMembersForCollectionMarking,
  getMembersStatusPublic,
  getAllMembersDue,
  getMembersWithSiblings,
  searchMemberDirectory,
  updateOpening2024Balance,
  getSpecialStatusesByYear,
  assignSpecialStatusForYear,
  removeSpecialStatusForYear,
  copySpecialStatusesFromPreviousYear,
} = require("../controllers/memberController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Route to get member profile information (requires authentication)
router.get("/profile", authMiddleware(), getProfileInfo);
// Route to update member profile information (requires authentication)
router.put("/profile", authMiddleware(), updateProfileInfo);
// Route to get  member info (requires authentication)
router.get("/hasLoan", authMiddleware(), getMemberHasLoanById);
router.get("/myLoan", authMiddleware(), getMyLoan);
// router.get("/memberLoan", authMiddleware(), getMemberLoanInfo);
router.get("/getMemberById/:memberId", authMiddleware(), getMemberById);
router.get("/info", authMiddleware(), getMember);
router.get("/payments", authMiddleware(), getPayments);
router.get("/fines", authMiddleware(), getFines);
router.get("/due", authMiddleware(), getMemberDueById);
//for vice-secretory
router.get(
  "/getFamily/:member_id",
  authMiddleware(["vice-secretary"]),
  getFamily
);
router.post(
  "/updateDiedStatus",
  authMiddleware(["vice-secretary"]),
  updateDiedStatus
);
router.post(
  "/updateDependentDiedStatus",
  authMiddleware(["vice-secretary"]),
  updateDependentDiedStatus
);
router.get(
  "/getActiveMembers",
  authMiddleware(["vice-secretary"]),
  getActiveMembers
);
router.get(
  "/getAdminsForFuneral",
  authMiddleware(["vice-secretary"]),
  getAdminsForFuneral
);
router.get(
  "/getMembershipDeathById",
  authMiddleware(["vice-secretary", "treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]),
  getMembershipDeathById
);
router.get(
  "/getMemberAllInfoById",
  authMiddleware(["vice-secretary", "treasurer", "loan-treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]),
  getMemberAllInfoById
);
router.get("/getNextId", authMiddleware(["vice-secretary", "treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getNextId);
router.get("/getMemberIdsForFuneralAttendance", authMiddleware(["vice-secretary", "treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getMemberIdsForFuneralAttendance);
router.get("/getMembersForFuneralDocument", authMiddleware(["vice-secretary", "treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getMembersForFuneralDocument);
router.get("/getMembersForCommonWorkDocument", authMiddleware(["vice-secretary", "treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getMembersForCommonWorkDocument);
router.get("/getMembersForMeetingAttendance", authMiddleware(["vice-secretary", "treasurer", "auditor", "chairman", "super-admin", "secretary", "vice-chairman"]), getMembersForMeetingAttendance);
router.post("/deleteFine", authMiddleware(["vice-secretary", "treasurer", "vice-chairman"]), deleteFineById);

//backlist loan overdue members
router.get("/blacklist", authMiddleware(["loan-treasurer"]), blacklistDueLoanMembers);

// Route to get member id object by member_id (requires authentication)
// router.get("/_id/:memberId", authMiddleware(), get_id);
// Route to get member  basic info by member_id(requires authentication)

//getting admins for work assignments
// router.get("/getAdminsForFuneral", adminController.getAdminsForFuneral);
// router.get("/get-all-data-by-id",authMiddleware(["vice-secretory"]) , getAllDataById);
// get-admin-for-

//create member
router.post("/create", authMiddleware(["secretary"]), createMember);
//get member for update
router.get("/get/:member_id", authMiddleware(["vice-secretary", "chairman", "super-admin", "secretary", "auditor", "vice-chairman"]), getMemberForUpdate);
router.post("/transfer/:member_id", authMiddleware(["secretary"]), transferMembershipToDependent);
router.post("/nominal/:member_id", authMiddleware(["secretary"]), assignNominalMember);
//update member
router.put("/update/:member_id", authMiddleware(["secretary"]), updateMember);
//update 2024 starting balance (treasurer only)
router.put("/opening2024Balance/:member_id", authMiddleware(["treasurer"]), updateOpening2024Balance);
//delete member
router.delete("/delete/:member_id", authMiddleware(["secretary"]), deleteMember);
//get all members with membership status
router.get("/allWithStatus", authMiddleware(["vice-secretary", "chairman", "super-admin", "secretary", "auditor", "vice-chairman"]), getAllMembersWithStatus);
//search members by area
router.get("/searchByArea", authMiddleware(["vice-secretary", "chairman", "super-admin", "secretary", "vice-chairman"]), searchMembersByArea);
//search members by name
router.get("/searchByName", authMiddleware(["vice-secretary", "chairman", "super-admin", "secretary", "vice-chairman"]), searchMembersByName);
//get all areas
router.get("/areas", authMiddleware(), getAreas);
//get members for collection list
router.get("/forCollection", authMiddleware(), getMembersForCollection);
//get members for collection marking
router.get("/forCollectionMarking", authMiddleware(), getMembersForCollectionMarking);
// public free members list for landing page
router.get("/freePublic", getMembersStatusPublic);
//get all members with their due/remaining amounts
router.get("/getAllMembersDue", authMiddleware(["vice-secretary", "treasurer", "chairman", "super-admin", "secretary", "auditor", "vice-chairman"]), getAllMembersDue);
// get all members that have siblings in their dependent list (available to all logged-in members)
router.get("/withSiblings", authMiddleware(), getMembersWithSiblings);
// non-sensitive member & dependent directory search (available to all logged-in members)
router.get("/directory", authMiddleware(), searchMemberDirectory);

// year-based special member status management
router.get(
  "/special-statuses",
  authMiddleware([
    "secretary",
    "chairman",
    "super-admin",
    "auditor",
    "vice-chairman",
    "vice-secretary",
    "treasurer",
  ]),
  getSpecialStatusesByYear
);
router.post(
  "/special-statuses/assign",
  authMiddleware(["secretary"]),
  assignSpecialStatusForYear
);
router.post(
  "/special-statuses/remove",
  authMiddleware(["secretary"]),
  removeSpecialStatusForYear
);
router.post(
  "/special-statuses/copy-previous",
  authMiddleware(["secretary"]),
  copySpecialStatusesFromPreviousYear
);

module.exports = router;
