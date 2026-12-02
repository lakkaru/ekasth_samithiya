const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const {
  getAllOfficers,
  getOfficerById,
  createOfficer,
  updateOfficer,
  deactivateOfficer,
  reactivateOfficer,
  deleteOfficer,
  changePassword,
  getOfficersByRole,
} = require("../controllers/officerController");

const requireSuperAdmin = authMiddleware(["super-admin"]);
const requireAuth = authMiddleware();

// Specific routes must come before /:id
router.get("/all", requireSuperAdmin, getAllOfficers);
router.post("/create", requireSuperAdmin, createOfficer);
router.put("/update/:id", requireSuperAdmin, updateOfficer);
router.put("/deactivate/:id", requireSuperAdmin, deactivateOfficer);
router.put("/reactivate/:id", requireSuperAdmin, reactivateOfficer);
router.delete("/delete/:id", requireSuperAdmin, deleteOfficer);

// RESTful route aliases
router.get("/", requireSuperAdmin, getAllOfficers);
router.get("/role/:role", requireSuperAdmin, getOfficersByRole);
router.get("/:id", requireSuperAdmin, getOfficerById);
router.post("/", requireSuperAdmin, createOfficer);
router.put("/:id", requireSuperAdmin, updateOfficer);
router.put("/:id/deactivate", requireSuperAdmin, deactivateOfficer);
router.put("/:id/reactivate", requireSuperAdmin, reactivateOfficer);
router.delete("/:id", requireSuperAdmin, deleteOfficer);

// Password change route (officers can change their own password)
router.put("/:id/change-password", requireAuth, changePassword);

module.exports = router;