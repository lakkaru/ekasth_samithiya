const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");

const {
  getCommonWorkById,
  getCommonWorkByDate,
  getAllCommonWorks,
  createOrUpdateCommonWorkMetadata,
  updateCommonWorkMetadata,
  saveCommonWorkAttendance,
  deleteCommonWork,
  getCommonWorkStats,
  getCommonWorkFineAmount
} = require("../controllers/commonWorkController");

// Get all common works with filtering and pagination
router.get("/", authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getAllCommonWorks);

// Get common work statistics
router.get("/stats", authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getCommonWorkStats);

// Get common work by date
router.get("/date", authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getCommonWorkByDate);

// Get common work by ID
router.get("/:workId", authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getCommonWorkById);

// Get fine amount for a common work from member documents
router.get("/fineAmount/:workId", authMiddleware(['vice-secretary', 'treasurer', 'auditor', 'chairman', 'super-admin', 'secretary', 'vice-chairman']), getCommonWorkFineAmount);

// Create or update common work metadata (e.g., when printing attendance sheet, without creating fines)
router.post("/create", authMiddleware(['vice-secretary']), createOrUpdateCommonWorkMetadata);

// Save/update common work attendance
router.post("/attendance", authMiddleware(['vice-secretary']), saveCommonWorkAttendance);

// Update common work metadata (non-critical fields)
router.patch("/:workId", authMiddleware(['vice-secretary']), updateCommonWorkMetadata);

// Delete common work (guarded)
router.delete("/:workId", authMiddleware(['vice-secretary']), deleteCommonWork);

module.exports = router;
