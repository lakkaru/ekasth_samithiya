const { Admin } = require("../models/Admin");
const { ADMIN_FIELD_TO_ROLE } = require("./officerRoleHelper");

const MAIN_OFFICER_FIELDS = Object.keys(ADMIN_FIELD_TO_ROLE);

/**
 * Parses an optional year parameter safely into an integer calendar year.
 */
function parseYearParam(rawYear, fallbackYear = new Date().getFullYear()) {
  if (rawYear === undefined || rawYear === null || String(rawYear).trim() === "") {
    return fallbackYear;
  }
  const num = parseInt(rawYear, 10);
  if (!Number.isInteger(num) || num < 2000 || num > 2100) {
    return fallbackYear;
  }
  return num;
}

/**
 * Resolves the effective Admin document for `targetYear` from a list of Admin docs:
 *  1) Exact `doc.year === targetYear`
 *  2) Latest prior year `doc.year < targetYear`
 *  3) Earliest available year `doc.year > targetYear`
 *  4) Legacy doc without a numeric `year` field, or null.
 */
function resolveAdminDocForYear(adminDocs = [], targetYear = new Date().getFullYear()) {
  if (!Array.isArray(adminDocs) || adminDocs.length === 0) return null;
  const yr = Number(targetYear) || new Date().getFullYear();

  const exact = adminDocs.find((d) => Number(d?.year) === yr);
  if (exact) return exact;

  const dated = adminDocs
    .filter((d) => Number.isInteger(Number(d?.year)))
    .sort((a, b) => Number(a.year) - Number(b.year));

  if (dated.length > 0) {
    let prior = null;
    for (const d of dated) {
      if (Number(d.year) < yr) {
        prior = d;
      } else {
        break;
      }
    }
    if (prior) return prior;
    return dated[0];
  }

  return adminDocs.find((d) => d?.year === undefined || d?.year === null) || adminDocs[0];
}

/**
 * Fetches all Admin documents once and resolves the document effective for `targetYear`.
 */
async function getAdminForYear(targetYear = new Date().getFullYear(), AdminModel = Admin) {
  const allAdminDocs = await AdminModel.find({}).lean();
  return resolveAdminDocForYear(allAdminDocs, targetYear);
}

/**
 * Loads all Admin documents once into an in-memory lookup context for multi-year callers.
 */
async function getAdminByYearContext(AdminModel = Admin) {
  const allAdminDocs = await AdminModel.find({}).lean();
  const cache = new Map();
  return {
    allAdminDocs,
    forYear: (year) => {
      const yr = Number(year) || new Date().getFullYear();
      if (!cache.has(yr)) {
        cache.set(yr, resolveAdminDocForYear(allAdminDocs, yr));
      }
      return cache.get(yr);
    },
  };
}

/**
 * Scans all Admin documents and returns the member's officer / area-admin history by year,
 * sorted descending by year: `[{ year, roles: [{ role, area }] }]`.
 */
function getMemberOfficerHistory(memberId, allAdminDocs = []) {
  const numId = Number(memberId);
  if (!Number.isFinite(numId) || !Array.isArray(allAdminDocs) || allAdminDocs.length === 0) {
    return [];
  }

  const fallbackYear = new Date().getFullYear();
  const byYear = new Map();

  for (const doc of allAdminDocs) {
    if (!doc) continue;
    const yr = Number.isInteger(Number(doc.year)) ? Number(doc.year) : fallbackYear;
    const yearRoles = [];

    for (const [field, roleKey] of Object.entries(ADMIN_FIELD_TO_ROLE)) {
      const assignedId = doc[field]?.memberId;
      if (assignedId !== null && assignedId !== undefined && Number(assignedId) === numId) {
        yearRoles.push({ role: roleKey, area: null });
      }
    }

    if (Array.isArray(doc.areaAdmins)) {
      for (const aa of doc.areaAdmins) {
        if (!aa) continue;
        if (aa.memberId !== null && aa.memberId !== undefined && Number(aa.memberId) === numId) {
          yearRoles.push({ role: "area-admin", area: aa.area || null });
        }
        if (
          aa.helper1?.memberId !== null &&
          aa.helper1?.memberId !== undefined &&
          Number(aa.helper1.memberId) === numId
        ) {
          yearRoles.push({ role: "area-helper", area: aa.area || null });
        }
        if (
          aa.helper2?.memberId !== null &&
          aa.helper2?.memberId !== undefined &&
          Number(aa.helper2.memberId) === numId
        ) {
          yearRoles.push({ role: "area-helper", area: aa.area || null });
        }
      }
    }

    if (Array.isArray(doc.adjudicationPanel)) {
      for (const panelMember of doc.adjudicationPanel) {
        if (
          panelMember &&
          panelMember.memberId !== null &&
          panelMember.memberId !== undefined &&
          Number(panelMember.memberId) === numId
        ) {
          yearRoles.push({ role: "adjudication-panel", area: null });
        }
      }
    }

    if (yearRoles.length > 0) {
      const prev = byYear.get(yr) || [];
      byYear.set(yr, [...prev, ...yearRoles]);
    }
  }

  return Array.from(byYear.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([year, roles]) => {
      const seen = new Set();
      const deduped = [];
      for (const r of roles) {
        const key = `${r.role}|${r.area || ""}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduped.push(r);
        }
      }
      return { year, roles: deduped };
    });
}

/**
 * Produces a clean shallow/deep copy of all officer & areaAdmin fields from `sourceDoc`
 * suitable for initializing or cloning into another calendar year.
 */
function cloneAdminStructureFields(sourceDoc = {}) {
  const cloned = {};
  for (const field of MAIN_OFFICER_FIELDS) {
    const val = sourceDoc?.[field];
    cloned[field] =
      val && (val.memberId !== undefined || val.name !== undefined)
        ? {
            ...(val.memberId !== undefined && val.memberId !== null
              ? { memberId: Number(val.memberId) }
              : {}),
            ...(val.name ? { name: String(val.name) } : {}),
          }
        : {};
  }

  cloned.areaAdmins = Array.isArray(sourceDoc?.areaAdmins)
    ? sourceDoc.areaAdmins.map((aa) => ({
        area: aa.area || "",
        ...(aa.memberId !== undefined && aa.memberId !== null
          ? { memberId: Number(aa.memberId) }
          : { memberId: null }),
        name: aa.name || "",
        helper1: aa.helper1
          ? {
              ...(aa.helper1.memberId !== undefined && aa.helper1.memberId !== null
                ? { memberId: Number(aa.helper1.memberId) }
                : { memberId: null }),
              name: aa.helper1.name || "",
            }
          : {},
        helper2: aa.helper2
          ? {
              ...(aa.helper2.memberId !== undefined && aa.helper2.memberId !== null
                ? { memberId: Number(aa.helper2.memberId) }
                : { memberId: null }),
              name: aa.helper2.name || "",
            }
          : {},
      }))
    : [];

  cloned.adjudicationPanel = Array.isArray(sourceDoc?.adjudicationPanel)
    ? sourceDoc.adjudicationPanel
        .filter((p) => p && p.memberId !== null && p.memberId !== undefined)
        .slice(0, 5)
        .map((p) => ({
          memberId: Number(p.memberId),
          name: p.name ? String(p.name) : "",
        }))
    : [];

  return cloned;
}

/**
 * Computes how many consecutive calendar years `memberId` has held `roleField`
 * ending at `targetYear` (inclusive).
 */
function getMainOfficerConsecutiveYears(allAdminDocs = [], roleField, memberId, targetYear) {
  const numId = Number(memberId);
  const startYr = Number(targetYear);
  if (!Number.isFinite(numId) || !Number.isInteger(startYr) || !roleField) {
    return { consecutiveYears: 0, sinceYear: null };
  }

  const docByYear = new Map();
  if (Array.isArray(allAdminDocs)) {
    for (const doc of allAdminDocs) {
      if (doc && Number.isInteger(Number(doc.year))) {
        docByYear.set(Number(doc.year), doc);
      }
    }
  }

  let consecutiveYears = 0;
  let sinceYear = null;
  let yr = startYr;
  while (docByYear.has(yr)) {
    const assignedId = docByYear.get(yr)?.[roleField]?.memberId;
    if (assignedId !== null && assignedId !== undefined && Number(assignedId) === numId) {
      consecutiveYears += 1;
      sinceYear = yr;
      yr -= 1;
    } else {
      break;
    }
  }

  return { consecutiveYears, sinceYear };
}

/**
 * Computes how many consecutive calendar years `memberId` has served on the
 * Adjudication Panel ending at `targetYear` (inclusive).
 */
function getAdjudicationPanelConsecutiveYears(allAdminDocs = [], memberId, targetYear) {
  const numId = Number(memberId);
  const startYr = Number(targetYear);
  if (!Number.isFinite(numId) || !Number.isInteger(startYr)) {
    return { consecutiveYears: 0, sinceYear: null };
  }

  const docByYear = new Map();
  if (Array.isArray(allAdminDocs)) {
    for (const doc of allAdminDocs) {
      if (doc && Number.isInteger(Number(doc.year))) {
        docByYear.set(Number(doc.year), doc);
      }
    }
  }

  let consecutiveYears = 0;
  let sinceYear = null;
  let yr = startYr;
  while (docByYear.has(yr)) {
    const panel = docByYear.get(yr)?.adjudicationPanel;
    const isMember =
      Array.isArray(panel) &&
      panel.some(
        (p) => p && p.memberId !== null && p.memberId !== undefined && Number(p.memberId) === numId
      );
    if (isMember) {
      consecutiveYears += 1;
      sinceYear = yr;
      yr -= 1;
    } else {
      break;
    }
  }

  return { consecutiveYears, sinceYear };
}

module.exports = {
  MAIN_OFFICER_FIELDS,
  parseYearParam,
  resolveAdminDocForYear,
  getAdminForYear,
  getAdminByYearContext,
  getMemberOfficerHistory,
  cloneAdminStructureFields,
  getMainOfficerConsecutiveYears,
  getAdjudicationPanelConsecutiveYears,
};
