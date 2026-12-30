const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");

const {getAttendance, saveAttendance, getMeetingByDate, getMeetingFines} = require("../controllers/attendanceController");


router.get("/attendance",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getAttendance);
router.get("/attendance/date",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getMeetingByDate);
router.get("/fines/:meeting_id",  authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getMeetingFines);
router.post("/absents",  authMiddleware(['vice-secretary']), saveAttendance);

module.exports = router;