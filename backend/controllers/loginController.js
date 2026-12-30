const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const Member = require("../models/Member");
const { Admin, AdminUser } = require("../models/Admin");
const { resolveMemberRolesWithAdmin } = require("../utils/officerRoleHelper");
const { getAdminForYear } = require("../utils/adminHelper");

//login member or admin
exports.login = async (req, res) => {
  const { member_id, password } = req.body;

  if (
    member_id === undefined ||
    member_id === null ||
    String(member_id).trim() === "" ||
    !password
  ) {
    return res.status(400).json({
      code: "MISSING_CREDENTIALS",
      message: "කරුණාකර සාමාජික අංකය සහ මුරපදය ඇතුළත් කරන්න.",
    });
  }

  try {
    let user = null;
    let userType = null;
    let roles = [];
    let userExists = false;
    let hasPassword = false;

    // First check AdminUser collection
    const currentYear = new Date().getFullYear();
    const adminUser = await AdminUser.findOne({ member_id, isActive: true });
    const isAdminUserEffective =
      adminUser &&
      (adminUser.role === "super-admin" ||
        adminUser.effectiveYear === null ||
        adminUser.effectiveYear === undefined ||
        Number(adminUser.effectiveYear) === currentYear);
    if (isAdminUserEffective) {
      userExists = true;
      if (adminUser.password) {
        hasPassword = true;
        const isMatch = await bcrypt.compare(password, adminUser.password);
        if (isMatch) {
          user = adminUser;
          userType = "admin";
          roles = [adminUser.role];
        }
      }
    }

    // If not authenticated as AdminUser, check Member collection
    if (!user) {
      const member = await Member.findOne({ member_id });
      if (member) {
        userExists = true;
        if (member.password) {
          hasPassword = true;
          const isMatch = await bcrypt.compare(password, member.password);
          if (isMatch) {
            user = member;
            userType = "member";
            const admin = await getAdminForYear(currentYear);
            roles = resolveMemberRolesWithAdmin(member, admin);
            const memberIdNum = Number(member.member_id);
            const extraCommitteeRoles = [];
            if (Array.isArray(admin?.areaAdmins)) {
              const isAreaAdmin = admin.areaAdmins.some(
                (aa) => aa && aa.memberId !== null && aa.memberId !== undefined && Number(aa.memberId) === memberIdNum
              );
              if (isAreaAdmin) extraCommitteeRoles.push("area-admin");
              const isAreaHelper = admin.areaAdmins.some(
                (aa) =>
                  aa &&
                  ((aa.helper1?.memberId !== null && aa.helper1?.memberId !== undefined && Number(aa.helper1.memberId) === memberIdNum) ||
                    (aa.helper2?.memberId !== null && aa.helper2?.memberId !== undefined && Number(aa.helper2.memberId) === memberIdNum))
              );
              if (isAreaHelper) extraCommitteeRoles.push("area-helper");
            }
            if (
              Array.isArray(admin?.adjudicationPanel) &&
              admin.adjudicationPanel.some(
                (p) => p && p.memberId !== null && p.memberId !== undefined && Number(p.memberId) === memberIdNum
              )
            ) {
              extraCommitteeRoles.push("adjudication-panel");
            }
            roles = Array.from(new Set([...roles, ...extraCommitteeRoles]));
          }
        }
      }
    }

    // Distinguish between unknown member_id, missing password hash, and wrong password
    if (!user) {
      if (!userExists) {
        return res.status(400).json({
          code: "USER_NOT_FOUND",
          message: "මෙම සාමාජික අංකය සොයාගත නොහැක.",
        });
      }
      if (!hasPassword) {
        return res.status(400).json({
          code: "PASSWORD_NOT_SET",
          message: "මෙම ගිණුම සඳහා මුරපදයක් සකසා නොමැත. කරුණාකර පරිපාලකයා අමතන්න.",
        });
      }
      return res.status(400).json({
        code: "INVALID_PASSWORD",
        message: "මුරපදය වැරදියි. කරුණාකර නිවැරදි මුරපදය ඇතුළත් කරන්න.",
      });
    }

    // Generate a JWT token
    const JWT_SECRET = process.env.JWT_SECRET?.trim(); 
    if (!JWT_SECRET) {
      throw new Error("JWT_SECRET is undefined");
    }
    
    const payload = {
        member_id: user.member_id,
        name: user.name,
        roles: roles,
        userType: userType, // To distinguish between admin and member
    };

    // Set token to expire in 365 days (effectively keeping user logged in until explicit logout)
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "365d" });

    res.status(200).json({
      message: "Login successful",
      token,
      roles: roles,
      userType: userType,
      name: user.name,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Other auth-related methods could go here (e.g., signup, password reset, etc.)
