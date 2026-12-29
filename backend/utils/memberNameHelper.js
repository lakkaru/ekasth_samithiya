/**
 * Check whether a member record should display its nominal member name
 * (original member is deceased and a nominal member name is assigned).
 */
function isNominalDisplayMember(member) {
  return Boolean(
    member?.dateOfDeath &&
      member?.nominalMember?.name &&
      String(member.nominalMember.name).trim()
  );
}

/**
 * Resolve the display name for a member.
 * Returns the nominal member's name (optionally suffixed with "(නාමික)")
 * when the original member is deceased and a nominal member is assigned;
 * otherwise returns the original member's name.
 */
function getDisplayMemberName(member, { withSuffix = false } = {}) {
  if (isNominalDisplayMember(member)) {
    const nominalName = String(member.nominalMember.name).trim();
    return withSuffix ? `${nominalName} (නාමික)` : nominalName;
  }
  return member?.name || "";
}

module.exports = {
  isNominalDisplayMember,
  getDisplayMemberName,
};
