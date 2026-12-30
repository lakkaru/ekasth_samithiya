const express = require('express');
const router = express.Router();
const { Admin, AdminUser } = require('../models/Admin');
const Member = require('../models/Member');
const authMiddleware = require('../middleware/authMiddleware');
const {
  PRIMARY_ADMIN_FIELDS,
  syncMemberOfficerRolesFromAdmin,
} = require('../utils/officerRoleHelper');
const {
  MAIN_OFFICER_FIELDS,
  parseYearParam,
  cloneAdminStructureFields,
  getMainOfficerConsecutiveYears,
  getAdjudicationPanelConsecutiveYears,
} = require('../utils/adminHelper');

const ADJUDICATION_PANEL_MAX = 5;

function isMemberInAdjudicationPanel(adminDoc, memberId) {
  const numId = Number(memberId);
  if (!adminDoc || !Array.isArray(adminDoc.adjudicationPanel) || !Number.isFinite(numId)) {
    return false;
  }
  return adminDoc.adjudicationPanel.some(
    (p) => p && p.memberId !== null && p.memberId !== undefined && Number(p.memberId) === numId
  );
}

function getConflictingPrimaryOrAreaAdminRole(adminDoc, memberId) {
  const numId = Number(memberId);
  if (!adminDoc || !Number.isFinite(numId)) return null;

  for (const field of PRIMARY_ADMIN_FIELDS) {
    const assignedId = adminDoc[field]?.memberId;
    if (assignedId !== null && assignedId !== undefined && Number(assignedId) === numId) {
      return { type: 'primary', role: field };
    }
  }

  if (Array.isArray(adminDoc.areaAdmins)) {
    for (const aa of adminDoc.areaAdmins) {
      if (aa && aa.memberId !== null && aa.memberId !== undefined && Number(aa.memberId) === numId) {
        return { type: 'area-admin', area: aa.area || '' };
      }
    }
  }

  return null;
}

// Get all configured effective years for admin structures
router.get('/years', authMiddleware(['super-admin', 'vice-secretary']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const docs = await Admin.find({ year: { $ne: null } })
      .select('year')
      .sort({ year: -1 })
      .lean();
    const yearsSet = new Set(docs.map((d) => Number(d.year)).filter(Number.isInteger));
    yearsSet.add(currentYear);
    const years = Array.from(yearsSet).sort((a, b) => b - a);
    res.json({ success: true, years, currentYear });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Read-only society officers directory (main roles, sub roles, adjudication panel, area admins & helpers)
// Available to chairman and super-admin; does NOT expose AdminUser accounts or password hashes.
router.get('/officers-view', authMiddleware(['super-admin', 'chairman', 'secretary', 'auditor', 'vice-chairman']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const targetYear = parseYearParam(req.query.year, currentYear);

    const allYearDocs = await Admin.find({}).lean();
    const yearsSet = new Set(
      allYearDocs.map((d) => Number(d.year)).filter((y) => Number.isInteger(y))
    );
    yearsSet.add(currentYear);
    const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

    let adminDoc = allYearDocs.find((d) => Number(d.year) === targetYear) || null;
    if (!adminDoc && targetYear === currentYear) {
      adminDoc = allYearDocs.find((d) => d.year === undefined || d.year === null) || null;
    }

    const existsForYear = Boolean(adminDoc);
    const admin = adminDoc || { year: targetYear, areaAdmins: [], adjudicationPanel: [] };

    const docsForStreak = existsForYear
      ? [
          ...allYearDocs.filter((d) => Number(d?.year) !== targetYear),
          { ...admin, year: targetYear },
        ]
      : allYearDocs;

    // Collect all member IDs needed for single batched lookup
    const memberIdSet = new Set();
    for (const role of MAIN_OFFICER_FIELDS) {
      const mId = admin[role]?.memberId;
      if (mId !== null && mId !== undefined) memberIdSet.add(Number(mId));
    }
    (admin.areaAdmins || []).forEach((aa) => {
      if (!aa) return;
      if (aa.memberId !== null && aa.memberId !== undefined) memberIdSet.add(Number(aa.memberId));
      if (aa.helper1?.memberId !== null && aa.helper1?.memberId !== undefined) {
        memberIdSet.add(Number(aa.helper1.memberId));
      }
      if (aa.helper2?.memberId !== null && aa.helper2?.memberId !== undefined) {
        memberIdSet.add(Number(aa.helper2.memberId));
      }
    });
    const rawPanel = Array.isArray(admin.adjudicationPanel)
      ? admin.adjudicationPanel.filter((p) => p && p.memberId !== null && p.memberId !== undefined)
      : [];
    rawPanel.forEach((p) => memberIdSet.add(Number(p.memberId)));

    const allMemberIds = Array.from(memberIdSet).filter((n) => Number.isFinite(n));
    const memberDocs =
      allMemberIds.length > 0
        ? await Member.find({ member_id: { $in: allMemberIds } })
            .select('member_id name area phone mobile whatsApp')
            .lean()
        : [];
    const memberMap = new Map(memberDocs.map((m) => [Number(m.member_id), m]));

    // Build main + sub officers
    const mainOfficers = [];
    for (const role of MAIN_OFFICER_FIELDS) {
      const assigned = admin[role];
      if (assigned && assigned.memberId !== null && assigned.memberId !== undefined) {
        const mId = Number(assigned.memberId);
        const memberData = memberMap.get(mId);
        const { consecutiveYears, sinceYear } = getMainOfficerConsecutiveYears(
          docsForStreak,
          role,
          mId,
          targetYear
        );
        mainOfficers.push({
          role,
          member_id: mId,
          name: assigned.name || memberData?.name || '',
          area: memberData?.area || '',
          phone: memberData?.phone || '',
          mobile: memberData?.mobile || '',
          whatsApp: memberData?.whatsApp || '',
          year: targetYear,
          consecutiveYears,
          consecutiveSinceYear: sinceYear,
        });
      }
    }

    // Build area officers (area admin + helper 1 + helper 2)
    const areaOfficers = [];
    (admin.areaAdmins || []).forEach((aa) => {
      if (!aa) return;
      const pushAreaEntry = (entry, roleKey) => {
        if (!entry || entry.memberId === null || entry.memberId === undefined) return;
        const mId = Number(entry.memberId);
        const memberData = memberMap.get(mId);
        areaOfficers.push({
          memberId: mId,
          name: entry.name || memberData?.name || '',
          area: aa.area || '',
          role: roleKey,
          phone: memberData?.phone || '',
          mobile: memberData?.mobile || '',
          whatsApp: memberData?.whatsApp || '',
          year: targetYear,
        });
      };
      pushAreaEntry(aa, 'area-admin');
      pushAreaEntry(aa.helper1, 'area-helper-1');
      pushAreaEntry(aa.helper2, 'area-helper-2');
    });

    // Build adjudication panel (up to 5)
    const adjudicationPanel = rawPanel.map((p) => {
      const mId = Number(p.memberId);
      const memberData = memberMap.get(mId);
      const { consecutiveYears, sinceYear } = getAdjudicationPanelConsecutiveYears(
        docsForStreak,
        mId,
        targetYear
      );
      return {
        memberId: mId,
        name: p.name || memberData?.name || '',
        area: memberData?.area || '',
        phone: memberData?.phone || '',
        mobile: memberData?.mobile || '',
        whatsApp: memberData?.whatsApp || '',
        year: targetYear,
        consecutiveYears,
        consecutiveSinceYear: sinceYear,
      };
    });

    res.json({
      success: true,
      year: targetYear,
      currentYear,
      isCurrentYear: targetYear === currentYear,
      existsForYear,
      availableYears,
      mainOfficers,
      areaOfficers,
      adjudicationPanel,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get admin structure for a specific effective year (defaults to current calendar year)
router.get('/admin-structure', authMiddleware(['super-admin', 'vice-secretary']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const targetYear = parseYearParam(req.query.year, currentYear);

    const [adminUsers, allYearDocs] = await Promise.all([
      AdminUser.find({}),
      Admin.find({}).lean(),
    ]);

    const yearsSet = new Set(
      allYearDocs.map((d) => Number(d.year)).filter((y) => Number.isInteger(y))
    );
    yearsSet.add(currentYear);
    const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

    let adminDoc = allYearDocs.find((d) => Number(d.year) === targetYear) || null;
    if (!adminDoc && targetYear === currentYear) {
      // Fall back to legacy undated Admin doc if present and tag it for currentYear
      const legacy = allYearDocs.find((d) => d.year === undefined || d.year === null);
      if (legacy) {
        adminDoc = await Admin.findByIdAndUpdate(
          legacy._id,
          { $set: { year: currentYear } },
          { new: true }
        ).lean();
      } else {
        const created = new Admin({ year: currentYear });
        await created.save();
        adminDoc = created.toObject();
      }
    }

    const existsForYear = Boolean(adminDoc);
    const admin = adminDoc || { year: targetYear, areaAdmins: [] };

    const docsForStreak = existsForYear
      ? [
          ...allYearDocs.filter((d) => Number(d?.year) !== targetYear),
          admin,
        ]
      : allYearDocs;

    // Get main officers from Admin collection for targetYear
    const mainOfficers = [];
    for (const role of MAIN_OFFICER_FIELDS) {
      if (admin[role] && admin[role].memberId) {
        const memberData = await Member.findOne({ member_id: admin[role].memberId })
          .select('member_id name area phone mobile whatsApp')
          .lean();
        const { consecutiveYears, sinceYear } = getMainOfficerConsecutiveYears(
          docsForStreak,
          role,
          admin[role].memberId,
          targetYear
        );

        mainOfficers.push({
          role: role,
          member_id: admin[role].memberId,
          name: admin[role].name || memberData?.name || '',
          area: memberData?.area || '',
          phone: memberData?.phone,
          mobile: memberData?.mobile,
          whatsApp: memberData?.whatsApp,
          roles: [role], // For compatibility with frontend
          year: targetYear,
          consecutiveYears,
          consecutiveSinceYear: sinceYear,
        });
      }
    }

    // Get area officers
    let areaOfficers = [];
    (admin.areaAdmins || []).forEach((areaAdmin) => {
      if (areaAdmin.memberId) {
        areaOfficers.push({
          memberId: areaAdmin.memberId,
          name: areaAdmin.name,
          area: areaAdmin.area,
          role: 'area-admin',
          year: targetYear,
        });
      }
      if (areaAdmin.helper1 && areaAdmin.helper1.memberId) {
        areaOfficers.push({
          memberId: areaAdmin.helper1.memberId,
          name: areaAdmin.helper1.name,
          area: areaAdmin.area,
          role: 'area-helper-1',
          year: targetYear,
        });
      }
      if (areaAdmin.helper2 && areaAdmin.helper2.memberId) {
        areaOfficers.push({
          memberId: areaAdmin.helper2.memberId,
          name: areaAdmin.helper2.name,
          area: areaAdmin.area,
          role: 'area-helper-2',
          year: targetYear,
        });
      }
    });

    // Fetch phone numbers for area officers
    const memberIds = areaOfficers.map((officer) => officer.memberId);
    const membersWithPhone =
      memberIds.length > 0
        ? await Member.find({ member_id: { $in: memberIds } })
            .select('member_id phone mobile whatsApp')
            .lean()
        : [];

    areaOfficers = areaOfficers.map((officer) => {
      const memberData = membersWithPhone.find((m) => m.member_id === officer.memberId);
      return {
        ...officer,
        phone: memberData?.phone,
        mobile: memberData?.mobile,
        whatsApp: memberData?.whatsApp,
      };
    });

    // Enrich adjudication panel members (up to 5)
    const rawPanel = Array.isArray(admin.adjudicationPanel)
      ? admin.adjudicationPanel.filter((p) => p && p.memberId !== null && p.memberId !== undefined)
      : [];
    const panelMemberIds = rawPanel.map((p) => Number(p.memberId));
    const panelMemberDocs =
      panelMemberIds.length > 0
        ? await Member.find({ member_id: { $in: panelMemberIds } })
            .select('member_id name area phone mobile whatsApp')
            .lean()
        : [];
    const adjudicationPanel = rawPanel.map((p) => {
      const m = panelMemberDocs.find((doc) => Number(doc.member_id) === Number(p.memberId));
      const { consecutiveYears, sinceYear } = getAdjudicationPanelConsecutiveYears(
        docsForStreak,
        p.memberId,
        targetYear
      );
      return {
        memberId: Number(p.memberId),
        name: p.name || m?.name || '',
        area: m?.area || '',
        phone: m?.phone,
        mobile: m?.mobile,
        whatsApp: m?.whatsApp,
        year: targetYear,
        consecutiveYears,
        consecutiveSinceYear: sinceYear,
      };
    });

    // Build previous-year officer lookup (targetYear - 1) for per-role copy actions
    const previousYear = targetYear - 1;
    const prevAdminDoc =
      allYearDocs.find((d) => Number(d?.year) === previousYear) || null;
    const previousYearMainOfficers = {};
    const previousYearAreaOfficers = [];
    const previousYearAdjudicationPanel = [];

    if (prevAdminDoc) {
      for (const role of MAIN_OFFICER_FIELDS) {
        if (prevAdminDoc[role] && prevAdminDoc[role].memberId) {
          previousYearMainOfficers[role] = {
            member_id: prevAdminDoc[role].memberId,
            name: prevAdminDoc[role].name || "",
          };
        }
      }
      (prevAdminDoc.areaAdmins || []).forEach((aa) => {
        if (!aa) return;
        if (aa.memberId) {
          previousYearAreaOfficers.push({
            area: aa.area,
            role: 'area-admin',
            memberId: aa.memberId,
            name: aa.name || "",
          });
        }
        if (aa.helper1 && aa.helper1.memberId) {
          previousYearAreaOfficers.push({
            area: aa.area,
            role: 'area-helper-1',
            memberId: aa.helper1.memberId,
            name: aa.helper1.name || "",
          });
        }
        if (aa.helper2 && aa.helper2.memberId) {
          previousYearAreaOfficers.push({
            area: aa.area,
            role: 'area-helper-2',
            memberId: aa.helper2.memberId,
            name: aa.helper2.name || "",
          });
        }
      });
      if (Array.isArray(prevAdminDoc.adjudicationPanel)) {
        prevAdminDoc.adjudicationPanel.forEach((p) => {
          if (p && p.memberId !== null && p.memberId !== undefined) {
            previousYearAdjudicationPanel.push({
              memberId: Number(p.memberId),
              name: p.name || "",
            });
          }
        });
      }
    }

    res.json({
      year: targetYear,
      currentYear,
      isCurrentYear: targetYear === currentYear,
      existsForYear,
      availableYears,
      adminUsers,
      admin,
      mainOfficers,
      areaOfficers,
      adjudicationPanel,
      previousYear,
      previousYearMainOfficers,
      previousYearAreaOfficers,
      previousYearAdjudicationPanel,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Copy all officer and area admin appointments from sourceYear to targetYear
router.post('/copy-year', authMiddleware(['super-admin']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const sourceYear = parseYearParam(req.body.sourceYear, null);
    const targetYear = parseYearParam(req.body.targetYear, null);
    const overwrite = Boolean(req.body.overwrite);

    if (!sourceYear || !targetYear) {
      return res.status(400).json({ error: 'Valid sourceYear and targetYear are required' });
    }
    if (sourceYear === targetYear) {
      return res.status(400).json({ error: 'sourceYear and targetYear must be different' });
    }

    const sourceDoc = await Admin.findOne({ year: sourceYear }).lean();
    if (!sourceDoc) {
      return res.status(404).json({ error: `No officer structure found for year ${sourceYear}` });
    }

    const existingTarget = await Admin.findOne({ year: targetYear });
    if (existingTarget && !overwrite) {
      return res.status(400).json({
        error: `${targetYear} සඳහා දැනටමත් නිලධාරි ලේඛනයක් පවතී`,
      });
    }

    const clonedFields = cloneAdminStructureFields(sourceDoc);
    let savedDoc;
    if (existingTarget) {
      Object.assign(existingTarget, clonedFields);
      savedDoc = await existingTarget.save();
    } else {
      savedDoc = await Admin.create({ year: targetYear, ...clonedFields });
    }

    if (targetYear === currentYear) {
      await syncMemberOfficerRolesFromAdmin(savedDoc, Member);
    }

    res.json({
      success: true,
      message: `${sourceYear} වසරේ නිලධාරි සැකැස්ම ${targetYear} වසරට පිටපත් කරන ලදී`,
      year: targetYear,
      admin: savedDoc,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update member roles for a specific effective year (defaults to current year)
router.put('/assign-role', authMiddleware(['super-admin']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const { member_id, roles, name } = req.body;
    const targetYear = parseYearParam(req.body.year, currentYear);

    const member = await Member.findOne({ member_id });
    if (!member) {
      return res.status(404).json({ error: 'Member not found' });
    }

    let admin = await Admin.findOne({ year: targetYear });
    if (!admin) {
      admin = new Admin({ year: targetYear });
    }

    if (role === 'area-admin' && isMemberInAdjudicationPanel(admin, member_id)) {
      return res.status(400).json({
        error: 'විනිශ්චය මණ්ඩලයේ සාමාජිකයෙකුට ප්‍රධාන වසම් පරිපාලක (කාරක සභික) තනතුරක් පැවරිය නොහැක',
      });
    }

    const officerRolesOnly = Array.from(
      new Set((roles || []).filter((role) => role !== 'member'))
    );
    const primaryRolesSelected = officerRolesOnly.filter((role) =>
      PRIMARY_ADMIN_FIELDS.includes(role)
    );
    if (primaryRolesSelected.length > 1) {
      return res.status(400).json({
        error: 'සාමාජිකයෙකුට ප්‍රධාන නිලධාරී තනතුරු එකකට වඩා පැවරිය නොහැක',
      });
    }
    if (primaryRolesSelected.length > 0 && isMemberInAdjudicationPanel(admin, member_id)) {
      return res.status(400).json({
        error: 'විනිශ්චය මණ්ඩලයේ සාමාජිකයෙකුට ප්‍රධාන නිලධාරී තනතුරක් පැවරිය නොහැක',
      });
    }

    // Remove member from all current positions for targetYear first
    MAIN_OFFICER_FIELDS.forEach((role) => {
      if (
        admin[role] &&
        admin[role].memberId !== null &&
        admin[role].memberId !== undefined &&
        Number(admin[role].memberId) === Number(member_id)
      ) {
        admin[role] = { memberId: null, name: "" };
      }
    });

    for (const role of officerRolesOnly) {
      if (MAIN_OFFICER_FIELDS.includes(role)) {
        admin[role] = {
          memberId: member_id,
          name: name,
        };
      }
    }

    await admin.save();
    if (targetYear === currentYear) {
      await syncMemberOfficerRolesFromAdmin(admin, Member);
    }

    res.json({
      success: true,
      year: targetYear,
      message: `Roles updated for ${targetYear}`,
      member: {
        member_id,
        name,
        roles: officerRolesOnly,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get suitable officers
router.get('/suitable-officers', authMiddleware(['super-admin', 'vice-secretary']), async (req, res) => {
  try {
    const members = await Member.find({
      status: { $ne: 'inactive' },
      deactivated_at: null,
      dateOfDeath: null,
    })
      .select('member_id name area roles phone mobile whatsApp email')
      .sort({ name: 1 });
    res.json(members);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get members by area (with grouping for administrative areas)
router.get('/members-by-area/:area', authMiddleware(['super-admin', 'vice-secretary']), async (req, res) => {
  try {
    let { area } = req.params;

    let areaQuery = {};
    if (area === 'වලව් ගංගොඩ') {
      areaQuery = { area: { $in: ['වලව් ගංගොඩ 1', 'වලව් ගංගොඩ 2'] } };
    } else if (area === 'මහවතු ගංගොඩ') {
      areaQuery = { area: { $in: ['මහවතු ගංගොඩ 1', 'මහවතු ගංගොඩ 2'] } };
    } else {
      areaQuery = { area };
    }

    const members = await Member.find({
      ...areaQuery,
      status: { $ne: 'inactive' },
      deactivated_at: null,
      dateOfDeath: null,
    })
      .select('member_id name area roles phone mobile')
      .sort({ name: 1 });

    res.json(members);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Assign area admin or helper for a specific effective year (defaults to current year)
router.put('/assign-area-role', authMiddleware(['super-admin']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const { member_id, name, area, role } = req.body;
    const targetYear = parseYearParam(req.body.year, currentYear);

    let admin = await Admin.findOne({ year: targetYear });
    if (!admin) {
      admin = new Admin({ year: targetYear });
    }

    if (role === 'area-admin' && isMemberInAdjudicationPanel(admin, member_id)) {
      return res.status(400).json({
        error: 'විනිශ්චය මණ්ඩලයේ සාමාජිකයෙකුට ප්‍රධාන වසම් පරිපාලක (කාරක සභික) තනතුරක් පැවරිය නොහැක',
      });
    }

    let areaAdmin = admin.areaAdmins.find((aa) => aa.area === area);
    if (!areaAdmin) {
      areaAdmin = { area, memberId: null, name: "", helper1: {}, helper2: {} };
      admin.areaAdmins.push(areaAdmin);
    }

    const areaAdminIndex = admin.areaAdmins.findIndex((aa) => aa.area === area);
    if (role === 'area-admin') {
      admin.areaAdmins[areaAdminIndex].memberId = member_id;
      admin.areaAdmins[areaAdminIndex].name = name;
    } else if (role === 'area-helper-1') {
      admin.areaAdmins[areaAdminIndex].helper1 = { memberId: member_id, name };
    } else if (role === 'area-helper-2') {
      admin.areaAdmins[areaAdminIndex].helper2 = { memberId: member_id, name };
    }

    await admin.save();
    res.json({
      success: true,
      year: targetYear,
      message: `Assigned ${name} as ${role} for ${area} (${targetYear})`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Remove area admin or helper for a specific effective year (defaults to current year)
router.delete('/remove-area-role', authMiddleware(['super-admin']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const { area, role } = req.body;
    const targetYear = parseYearParam(req.body.year, currentYear);

    const admin = await Admin.findOne({ year: targetYear });
    if (!admin) {
      return res.status(404).json({ error: `Admin document not found for year ${targetYear}` });
    }

    const areaAdminIndex = admin.areaAdmins.findIndex((aa) => aa.area === area);
    if (areaAdminIndex === -1) {
      return res.status(404).json({ error: 'Area admin record not found' });
    }

    if (role === 'area-admin') {
      admin.areaAdmins[areaAdminIndex].memberId = null;
      admin.areaAdmins[areaAdminIndex].name = "";
    } else if (role === 'area-helper-1') {
      admin.areaAdmins[areaAdminIndex].helper1 = {};
    } else if (role === 'area-helper-2') {
      admin.areaAdmins[areaAdminIndex].helper2 = {};
    }

    await admin.save();
    res.json({
      success: true,
      year: targetYear,
      message: `Removed ${role} for ${area} (${targetYear})`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add a member to the 5-member Adjudication Panel for a specific year
router.put('/adjudication-panel', authMiddleware(['super-admin']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const { member_id, name } = req.body;
    const targetYear = parseYearParam(req.body.year, currentYear);
    const numId = Number(member_id);

    if (!Number.isFinite(numId) || numId <= 0) {
      return res.status(400).json({ error: 'Valid member_id is required' });
    }

    const member = await Member.findOne({ member_id: numId });
    if (!member) {
      return res.status(404).json({ error: 'Member not found' });
    }

    let admin = await Admin.findOne({ year: targetYear });
    if (!admin) {
      admin = new Admin({ year: targetYear });
    }

    if (!Array.isArray(admin.adjudicationPanel)) {
      admin.adjudicationPanel = [];
    }

    if (isMemberInAdjudicationPanel(admin, numId)) {
      return res.status(400).json({
        error: 'මෙම සාමාජිකයා දැනටමත් විනිශ්චය මණ්ඩලයේ සිටී',
      });
    }

    if (admin.adjudicationPanel.length >= ADJUDICATION_PANEL_MAX) {
      return res.status(400).json({
        error: `විනිශ්චය මණ්ඩලයට උපරිම සාමාජිකයන් ${ADJUDICATION_PANEL_MAX} දෙනෙකු පමණක් පත් කළ හැක`,
      });
    }

    const conflict = getConflictingPrimaryOrAreaAdminRole(admin, numId);
    if (conflict) {
      return res.status(400).json({
        error:
          conflict.type === 'primary'
            ? 'ප්‍රධාන නිලධාරී තනතුරක් දරන සාමාජිකයෙකු විනිශ්චය මණ්ඩලයට පත් කළ නොහැක'
            : 'ප්‍රධාන වසම් පරිපාලක (කාරක සභික) තනතුරක් දරන සාමාජිකයෙකු විනිශ්චය මණ්ඩලයට පත් කළ නොහැක',
      });
    }

    admin.adjudicationPanel.push({
      memberId: numId,
      name: name || member.name || '',
    });

    await admin.save();

    res.json({
      success: true,
      year: targetYear,
      adjudicationPanel: admin.adjudicationPanel,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Remove a member from the Adjudication Panel for a specific year
router.delete('/adjudication-panel', authMiddleware(['super-admin']), async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    const { member_id } = req.body;
    const targetYear = parseYearParam(req.body.year, currentYear);
    const numId = Number(member_id);

    const admin = await Admin.findOne({ year: targetYear });
    if (!admin) {
      return res.status(404).json({ error: `Admin document not found for year ${targetYear}` });
    }

    admin.adjudicationPanel = (admin.adjudicationPanel || []).filter(
      (p) => p && Number(p.memberId) !== numId
    );
    await admin.save();

    res.json({
      success: true,
      year: targetYear,
      adjudicationPanel: admin.adjudicationPanel,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
