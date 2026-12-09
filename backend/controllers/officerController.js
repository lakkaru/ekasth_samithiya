const { AdminUser } = require("../models/Admin");
const Member = require("../models/Member");
const bcrypt = require("bcrypt");

// Check if an officer is the sole remaining active super-admin
async function isLastActiveSuperAdmin(officer) {
  if (!officer || officer.role !== "super-admin" || !officer.isActive) {
    return false;
  }
  const activeSuperAdminCount = await AdminUser.countDocuments({
    role: "super-admin",
    isActive: true,
  });
  return activeSuperAdminCount <= 1;
}

// Get all officers (both active and inactive so dashboard stats and list reflect all)
exports.getAllOfficers = async (req, res) => {
  try {
    const query = {};
    if (req.query.year) {
      const yr = parseInt(req.query.year, 10);
      if (Number.isInteger(yr)) {
        query.$or = [
          { effectiveYear: yr },
          { effectiveYear: null },
          { effectiveYear: { $exists: false } },
        ];
      }
    }
    const officers = await AdminUser.find(query).select('-password').sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      officers: officers,
    });
  } catch (error) {
    console.error('Error fetching officers:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching officers',
      error: error.message,
    });
  }
};

// Get officer by ID
exports.getOfficerById = async (req, res) => {
  try {
    const { id } = req.params;
    const officer = await AdminUser.findById(id).select('-password');
    
    if (!officer || !officer.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Officer not found',
      });
    }

    res.status(200).json({
      success: true,
      officer: officer,
    });
  } catch (error) {
    console.error('Error fetching officer:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching officer',
      error: error.message,
    });
  }
};

// Create new officer
exports.createOfficer = async (req, res) => {
  try {
    const { member_id, name, role, password, effectiveYear } = req.body;

    // Validate required fields
    if (!member_id || !name || !role || !password) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required: member_id, name, role, password',
      });
    }

    // Check if officer with this member_id already exists
    const existingOfficer = await AdminUser.findOne({ member_id });
    if (existingOfficer) {
      return res.status(400).json({
        success: false,
        message: 'Officer with this member ID already exists',
      });
    }

    // Check if member exists (optional validation)
    const member = await Member.findOne({ member_id });
    if (!member) {
      return res.status(400).json({
        success: false,
        message: 'Member with this ID does not exist',
      });
    }

    const parsedYear =
      role === 'super-admin' || effectiveYear === undefined || effectiveYear === null || effectiveYear === ''
        ? null
        : parseInt(effectiveYear, 10);

    // Create new officer
    const newOfficer = new AdminUser({
      member_id,
      name,
      role,
      password, // Will be hashed by the pre-save hook
      effectiveYear: Number.isInteger(parsedYear) ? parsedYear : null,
    });

    await newOfficer.save();

    // Return officer data without password
    const { password: _, ...officerData } = newOfficer.toObject();

    res.status(201).json({
      success: true,
      message: 'Officer created successfully',
      officer: officerData,
    });
  } catch (error) {
    console.error('Error creating officer:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating officer',
      error: error.message,
    });
  }
};

// Update officer
exports.updateOfficer = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, role, isActive, password, effectiveYear } = req.body;

    const officer = await AdminUser.findById(id);
    if (!officer) {
      return res.status(404).json({
        success: false,
        message: 'Officer not found',
      });
    }

    if (
      (isActive === false || (role !== undefined && role !== 'super-admin')) &&
      (await isLastActiveSuperAdmin(officer))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Cannot deactivate or demote the only active Super Administrator',
      });
    }

    if (name !== undefined) officer.name = name;
    if (role !== undefined) officer.role = role;
    if (isActive !== undefined) officer.isActive = isActive;
    if (password) officer.password = password;
    if (effectiveYear !== undefined) {
      if ((role || officer.role) === 'super-admin' || effectiveYear === null || effectiveYear === '') {
        officer.effectiveYear = null;
      } else {
        const parsedYear = parseInt(effectiveYear, 10);
        if (Number.isInteger(parsedYear)) {
          officer.effectiveYear = parsedYear;
        }
      }
    }

    await officer.save();
    const { password: _, ...officerData } = officer.toObject();

    res.status(200).json({
      success: true,
      message: 'Officer updated successfully',
      officer: officerData,
    });
  } catch (error) {
    console.error('Error updating officer:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating officer',
      error: error.message,
    });
  }
};

// Deactivate officer (soft delete)
exports.deactivateOfficer = async (req, res) => {
  try {
    const { id } = req.params;

    const officer = await AdminUser.findById(id).select('-password');
    if (!officer) {
      return res.status(404).json({
        success: false,
        message: 'Officer not found',
      });
    }

    if (await isLastActiveSuperAdmin(officer)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot deactivate the only active Super Administrator',
      });
    }

    officer.isActive = false;
    await officer.save();

    res.status(200).json({
      success: true,
      message: 'Officer deactivated successfully',
      officer: officer,
    });
  } catch (error) {
    console.error('Error deactivating officer:', error);
    res.status(500).json({
      success: false,
      message: 'Error deactivating officer',
      error: error.message,
    });
  }
};

// Reactivate officer
exports.reactivateOfficer = async (req, res) => {
  try {
    const { id } = req.params;

    const officer = await AdminUser.findByIdAndUpdate(
      id,
      { isActive: true },
      { new: true }
    ).select('-password');

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: 'Officer not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Officer reactivated successfully',
      officer: officer,
    });
  } catch (error) {
    console.error('Error reactivating officer:', error);
    res.status(500).json({
      success: false,
      message: 'Error reactivating officer',
      error: error.message,
    });
  }
};

// Delete officer permanently (only for super-admin)
exports.deleteOfficer = async (req, res) => {
  try {
    const { id } = req.params;

    const officer = await AdminUser.findById(id);
    if (!officer) {
      return res.status(404).json({
        success: false,
        message: 'Officer not found',
      });
    }

    if (await isLastActiveSuperAdmin(officer)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete the only active Super Administrator',
      });
    }

    await AdminUser.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Officer deleted permanently',
    });
  } catch (error) {
    console.error('Error deleting officer:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting officer',
      error: error.message,
    });
  }
};

// Change officer password
exports.changePassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required',
      });
    }

    const officer = await AdminUser.findById(id);

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: 'Officer not found',
      });
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, officer.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    // Update password (will be hashed by pre-save hook)
    officer.password = newPassword;
    await officer.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({
      success: false,
      message: 'Error changing password',
      error: error.message,
    });
  }
};

// Get officers by role
exports.getOfficersByRole = async (req, res) => {
  try {
    const { role } = req.params;
    
    const officers = await AdminUser.find({ 
      role: role, 
      isActive: true 
    }).select('-password');

    res.status(200).json({
      success: true,
      officers: officers,
    });
  } catch (error) {
    console.error('Error fetching officers by role:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching officers by role',
      error: error.message,
    });
  }
};