const PRIMARY_ADMIN_FIELDS = [
  "chairman",
  "viceChairman",
  "secretary",
  "viceSecretary",
  "treasurer",
  "loanTreasurer",
];

const SUB_OFFICER_FIELDS = [
  "auditor",
  "speakerHandler",
  "cemeteryInspector",
  "storeKeeper",
];

const ADMIN_FIELD_TO_ROLE = {
  chairman: "chairman",
  secretary: "secretary",
  viceChairman: "vice-chairman",
  viceSecretary: "vice-secretary",
  treasurer: "treasurer",
  loanTreasurer: "loan-treasurer",
  auditor: "auditor",
  speakerHandler: "speaker-handler",
  cemeteryInspector: "cemetery-inspector",
  storeKeeper: "store-keeper",
};

const MANAGED_OFFICER_ROLES = Object.values(ADMIN_FIELD_TO_ROLE);

/**
 * Derive a member's effective roles from the Admin document plus non-officer member roles.
 * @param {object} member - Member document or plain object with member_id and roles
 * @param {object|null} admin - Admin document or null
 * @returns {string[]} Effective roles array
 */
function resolveMemberRolesWithAdmin(member, admin) {
  const existingRoles = Array.isArray(member?.roles) ? member.roles : [];
  if (!admin) {
    return existingRoles.length > 0 ? existingRoles : ["member"];
  }

  const memberIdNum = Number(member?.member_id);
  const derivedOfficerRoles = Object.entries(ADMIN_FIELD_TO_ROLE)
    .filter(([field]) => {
      const assignedId = admin[field]?.memberId;
      return assignedId !== null && assignedId !== undefined && Number(assignedId) === memberIdNum;
    })
    .map(([, role]) => role);

  const nonOfficerRoles = existingRoles.filter(
    (role) => !MANAGED_OFFICER_ROLES.includes(role)
  );

  return Array.from(new Set(["member", ...nonOfficerRoles, ...derivedOfficerRoles]));
}

/**
 * Sync Member.roles across affected members to match current Admin officer assignments.
 * @param {object} admin - Admin document
 * @param {import("mongoose").Model} Member - Mongoose Member model
 */
async function syncMemberOfficerRolesFromAdmin(admin, Member) {
  if (!admin) return;

  const assignedMemberIds = Object.keys(ADMIN_FIELD_TO_ROLE)
    .map((field) => admin[field]?.memberId)
    .filter((id) => id !== null && id !== undefined)
    .map((id) => Number(id));

  const affectedMembers = await Member.find({
    $or: [
      { member_id: { $in: assignedMemberIds } },
      { roles: { $in: MANAGED_OFFICER_ROLES } },
    ],
  }).select("_id member_id roles");

  for (const member of affectedMembers) {
    const nextRoles = resolveMemberRolesWithAdmin(member, admin);
    const currentRoles = Array.isArray(member.roles) ? member.roles : [];
    const unchanged =
      currentRoles.length === nextRoles.length &&
      nextRoles.every((role) => currentRoles.includes(role));

    if (!unchanged) {
      await Member.updateOne({ _id: member._id }, { $set: { roles: nextRoles } });
    }
  }
}

module.exports = {
  PRIMARY_ADMIN_FIELDS,
  SUB_OFFICER_FIELDS,
  ADMIN_FIELD_TO_ROLE,
  MANAGED_OFFICER_ROLES,
  resolveMemberRolesWithAdmin,
  syncMemberOfficerRolesFromAdmin,
};
