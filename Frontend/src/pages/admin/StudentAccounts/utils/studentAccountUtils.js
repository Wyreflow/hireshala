import { escapeCsvCell, sanitizeCsvCell } from "../../../../utils/helper/exportCsv";

const DEGREE_SHORT_MAP = new Map([
  ["master of business administration (mba)", "MBA"],
  ["master of business administration", "MBA"],
  ["bachelor of technology", "B.Tech"],
  ["bachelor of technology (b.tech)", "B.Tech"],
  ["bachelor of engineering", "B.E."],
  ["bachelor of engineering (b.e.)", "B.E."],
  ["master of technology", "M.Tech"],
  ["master of technology (m.tech)", "M.Tech"],
  ["bachelor of computer applications", "BCA"],
  ["bachelor of computer applications (bca)", "BCA"],
  ["master of computer applications", "MCA"],
  ["master of computer applications (mca)", "MCA"],
  ["bachelor of science", "B.Sc."],
  ["bachelor of science (b.sc.)", "B.Sc."],
  ["master of science", "M.Sc."],
  ["master of science (m.sc.)", "M.Sc."],
  ["bachelor of business administration", "BBA"],
  ["bachelor of business administration (bba)", "BBA"],
  ["bachelor of commerce", "B.Com"],
  ["bachelor of commerce (b.com)", "B.Com"],
  ["master of commerce", "M.Com"],
  ["master of commerce (m.com)", "M.Com"],
  ["bachelor of arts", "B.A."],
  ["master of arts", "M.A."],
]);

/**
 * Formats verbose degree titles into concise labels for uniform table columns.
 */
export const formatDegreeDisplay = (degree) => {
  if (!degree || String(degree).trim() === "" || String(degree).trim() === "N/A") {
    return "N/A";
  }
  const trimmed = String(degree).trim();
  return DEGREE_SHORT_MAP.get(trimmed.toLowerCase()) || trimmed;
};

/**
 * Formats a user's lastLogin timestamp into a readable date and time ("23 Dec 2026, 07:22 PM"), or "Never" if absent.
 */
export const formatLastLogin = (value) => {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  const formattedDate = date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const formattedTime = date
    .toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();
  return `${formattedDate}, ${formattedTime}`;
};

export const formatAccountCreated = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";
  const day = date.toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });
  const time = date.toLocaleTimeString("en-US", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true,
  });
  return `${day}, ${time}`;
};

export const RECENT_LOGIN_ALL = "All Students";
export const RECENT_LOGIN_1_DAY = "Last 1 Day";
export const RECENT_LOGIN_2_DAYS = "Last 2 Days";
export const RECENT_LOGIN_3_DAYS = "Last 3 Days";
export const RECENT_LOGIN_7_DAYS = "Last 7 Days";
export const RECENT_LOGIN_15_DAYS = "Last 15 Days";
export const RECENT_LOGIN_30_DAYS = "Last 30 Days";
export const RECENT_LOGIN_NEVER = "Never Logged In";

export const RECENT_LOGIN_OPTIONS = [
  RECENT_LOGIN_1_DAY,
  RECENT_LOGIN_2_DAYS,
  RECENT_LOGIN_3_DAYS,
  RECENT_LOGIN_7_DAYS,
  RECENT_LOGIN_15_DAYS,
  RECENT_LOGIN_30_DAYS,
  RECENT_LOGIN_NEVER,
];

export const RECENT_LOGIN_API_VALUE_MAP = new Map([
  [RECENT_LOGIN_1_DAY, "1d"],
  [RECENT_LOGIN_2_DAYS, "2d"],
  [RECENT_LOGIN_3_DAYS, "3d"],
  [RECENT_LOGIN_7_DAYS, "7d"],
  [RECENT_LOGIN_15_DAYS, "15d"],
  [RECENT_LOGIN_30_DAYS, "30d"],
  [RECENT_LOGIN_NEVER, "never"],
]);

const RECENT_LOGIN_WINDOW_MS = new Map([
  [RECENT_LOGIN_1_DAY, 24 * 60 * 60 * 1000],
  [RECENT_LOGIN_2_DAYS, 2 * 24 * 60 * 60 * 1000],
  [RECENT_LOGIN_3_DAYS, 3 * 24 * 60 * 60 * 1000],
  [RECENT_LOGIN_7_DAYS, 7 * 24 * 60 * 60 * 1000],
  [RECENT_LOGIN_15_DAYS, 15 * 24 * 60 * 60 * 1000],
  [RECENT_LOGIN_30_DAYS, 30 * 24 * 60 * 60 * 1000],
]);

const MISSING_LOGIN_STRINGS = new Set(["", "never", "n/a", "null", "undefined"]);

/**
 * Returns true only when a raw last-login value is genuinely missing or null.
 */
export const isMissingLastLogin = (value) => {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") {
    return MISSING_LOGIN_STRINGS.has(value.trim().toLowerCase());
  }
  return false;
};

/**
 * Parses a raw lastLogin value into UTC epoch milliseconds, or null if missing/invalid.
 */
export const parseLastLoginTimestamp = (value) => {
  if (isMissingLastLogin(value)) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

/**
 * Evaluates whether a student record matches the selected Recent Login filter.
 * Uses a rolling 48-hour window for the 2-day option and UTC epoch comparisons.
 */
export const matchesRecentLogin = (student, filterValue, now = new Date()) => {
  if (!filterValue || filterValue === RECENT_LOGIN_ALL) return true;

  const rawValue =
    student?.rawLastLogin !== undefined
      ? student.rawLastLogin
      : student?.lastLogin ?? student?.lastActive ?? null;

  if (filterValue === RECENT_LOGIN_NEVER) {
    return isMissingLastLogin(rawValue);
  }

  const windowMs = RECENT_LOGIN_WINDOW_MS.get(filterValue);
  if (!windowMs) return true;

  const loginMs = parseLastLoginTimestamp(rawValue);
  if (loginMs === null) return false;

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (!Number.isFinite(nowMs)) return false;

  const elapsedMs = nowMs - loginMs;
  return elapsedMs >= 0 && elapsedMs <= windowMs;
};

/**
 * Resolves profile completion percentage (20% per section across 5 profile pages = 100%).
 */
export const resolveProfilePercentage = (student = {}) => {
  const raw = student.profileCompletionPercentage ?? student.profilePercentage;
  if (raw !== undefined && raw !== null && raw !== "") {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.min(100, Math.max(0, Math.round(parsed)));
    }
  }

  if (student.profileCompleted === true) return 100;
  return 0;
};

export const normalizePercentage = (v) => {
  if (!v || v === "N/A") return "N/A";
  if (v === "Above 60%" || v === "Below 60%") return v;
  const n = Number.parseFloat(String(v).replace("%", ""));
  if (Number.isNaN(n)) return v;
  return n >= 60 ? "Above 60%" : "Below 60%";
};

export const resolveCandidateStatus = (s) => {
  if (s.status === "Blocked" || s.isBlocked) return "Blocked";
  if (s.status === "Complete Profile" || s.status === "Completed" || s.profileCompleted === true) {
    return "Complete Profile";
  }
  return "Incomplete Profile";
};

export const resolveRoleLookingFor = (s) => {
  const candidates = [
    s.preferredRoles,
    s.preferredDomains,
    s.whichRoleLookingFor,
    s.role,
    s.preferredProfile,
    s.lookingFor,
  ];
  for (const val of candidates) {
    if (Array.isArray(val) && val.length > 0) {
      return val.join(", ");
    }
    if (typeof val === "string" && val.trim() !== "" && val.trim() !== "N/A") {
      return val.trim();
    }
  }
  return "N/A";
};

export const resolveOpportunities = (s) => {
  const opp = s.opportunities || s.opportunity || s.preferences?.preferredJobTypes;
  if (Array.isArray(opp)) return opp.join(", ") || "N/A";
  return opp ? String(opp) : "N/A";
};

export const resolveWorkMode = (s) => {
  const mode = s.workMode || s.preferredWorkMode || s.preferences?.workMode;
  if (Array.isArray(mode)) return mode.join(", ") || "N/A";
  return mode ? String(mode) : "N/A";
};

export const formatStudentIdValue = (val) => {
  if (val === undefined || val === null) return "";
  const str = String(val).trim();
  if (!str || str === "N/A") return "";
  if (/^[a-fA-F0-9]{24}$/.test(str)) {
    return `HS${str.slice(-6).toUpperCase()}`;
  }
  return str;
};

export const resolveUniqueId = (s = {}) => {
  if (s.uniqueId && String(s.uniqueId).trim() !== "" && s.uniqueId !== "N/A") {
    return String(s.uniqueId).trim();
  }
  const rawUserId = s.userId && typeof s.userId === "object" ? s.userId._id : s.userId;
  const refId = rawUserId || s.candidateId || s._id || s.id;
  return refId ? `HS${String(refId).slice(-6).toUpperCase()}` : "N/A";
};

/**
 * Resolves the Student ID (`HS...` / `uniqueId` / `studentId`) from an enrollment record
 * using the linked student/candidate/user reference, matching Student Accounts formatting.
 */
export const resolveStudentDisplayId = (item = {}) => {
  if (!item || typeof item !== "object") return "";
  const nestedRefs = [item.candidate, item.user, item.userId, item.candidateId]
    .filter((v) => v && typeof v === "object");

  const explicit =
    formatStudentIdValue(item.studentId) ||
    nestedRefs.map((ref) => formatStudentIdValue(ref.studentId || ref.uniqueId)).find(Boolean);
  if (explicit) return explicit;

  const strRef =
    (typeof item.userId === "string" && item.userId) ||
    (typeof item.candidateId === "string" && item.candidateId);
  const objRef = nestedRefs.map((ref) => ref._id || ref.candidateId).find(Boolean);
  const refId = strRef || objRef || "";
  return refId ? `HS${String(refId).slice(-6).toUpperCase()}` : "";
};

const resolveExperienceFlag = (nestedValue, flatValue) => {
  if (nestedValue === undefined || nestedValue === null) {
    return flatValue || "No";
  }

  if (typeof nestedValue === "string") {
    const normalized = nestedValue.trim().toLowerCase();
    if (normalized === "yes" || normalized === "true") return "Yes";
    if (normalized === "no" || normalized === "false") return "No";
  }

  return nestedValue ? "Yes" : "No";
};

export const resolveTotalExperience = (s = {}) =>
  s.experience?.workingExperience ||
  s.experience?.totalExperience ||
  s.experience?.experienceLevel ||
  s.totalExp ||
  s.workingExperience ||
  s.totalExperience ||
  "N/A";

const cleanStateText = (val) => {
  if (val === undefined || val === null) return "";
  const trimmed = String(val).trim();
  return trimmed && trimmed.toUpperCase() !== "N/A" ? trimmed : "";
};

export const resolveBirthplaceState = (s = {}) => {
  const permanentState = cleanStateText(s.personal?.permanentAddress?.address?.state);
  if (permanentState) return permanentState;

  const projected = cleanStateText(s.birthplaceState);
  if (projected) return projected;

  if (s.personal?.permanentAddress?.sameAsCurrent) {
    return (
      cleanStateText(s.currentState) ||
      cleanStateText(s.personal?.currentAddress?.state) ||
      cleanStateText(s.state) ||
      "N/A"
    );
  }

  return "N/A";
};

export const matchesStudentStateFilters = (student = {}, filters = {}) => {
  const checks = [
    [filters.currentState, student?.currentState],
    [filters.birthplaceState, student?.birthplaceState],
    [filters.collegeState, student?.collegeState],
  ];
  return checks.every(([expected, actual]) => {
    const cleanExpected = cleanStateText(expected);
    if (!cleanExpected || cleanExpected.toLowerCase() === "all states") return true;
    const cleanActual = cleanStateText(actual);
    if (!cleanActual) return false;
    return cleanActual.toLowerCase() === cleanExpected.toLowerCase();
  });
};

export const normalizeCandidateRecord = (s, idx, currentPage = 1, pageSize = 10) => ({
  id: s._id || s.candidateId || idx + 1,
  _id: s._id || s.candidateId,
  candidateId: s.candidateId || s._id,
  userId: s.userId,
  sNo: (currentPage - 1) * pageSize + idx + 1,
  name: s.name || `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Candidate",
  uniqueId: resolveUniqueId(s),
  email: s.email || "N/A",
  mobileNo: s.mobileNo || s.contactNumber || "N/A",
  gender: s.gender || "N/A",
  passingYear: s.passingYear || "N/A",
  currentAcademicYear: s.currentAcademicYear || "N/A",
  currentState: s.currentState || s.state || "N/A",
  currentCity: s.currentCity || s.city || "N/A",
  birthplaceState: resolveBirthplaceState(s),
  collegeState: s.collegeState || s.collegeLocation || "N/A",
  tenthPercentage: normalizePercentage(s.tenthPercentage),
  twelfthPercentage: normalizePercentage(s.twelfthPercentage),
  collegeName: s.collegeName || s.college || "N/A",
  degree: s.degree || s.course || "N/A",
  branch: s.branch || "N/A",
  internshipExp: resolveExperienceFlag(
    s.experience?.hasInternshipExperience,
    s.internshipExp
  ),
  fullTimeExp: resolveExperienceFlag(
    s.experience?.hasFullTimeExperience,
    s.fullTimeExp
  ),
  totalExp: resolveTotalExperience(s),
  preferredProfile: s.preferredProfile || s.lookingFor || "N/A",
  whichRoleLookingFor: resolveRoleLookingFor(s),
  opportunities: resolveOpportunities(s),
  workMode: resolveWorkMode(s),
  openToWork: s.openToWork !== undefined ? s.openToWork : true,
  isBlocked: Boolean(s.isBlocked || s.status === "Blocked"),
  status: resolveCandidateStatus(s),
  profileCompleted: Boolean(
    s.profileCompleted || s.status === "Complete Profile" || s.status === "Completed"
  ),
  profilePercentage: resolveProfilePercentage(s),
  rawLastLogin: s.lastLogin ?? s.lastActive ?? null,
  lastLogin: formatLastLogin(s.lastLogin || s.lastActive),
  rawCreatedAt: s.createdAt ?? null,
  createdAt: s.createdAt ? String(s.createdAt).slice(0, 10) : "N/A",
});

const triggerBlobDownload = (blob, filename, fallbackDataUri) => {
  const link = document.createElement("a");
  const canUseObjectUrl = typeof URL?.createObjectURL === "function";
  const href = canUseObjectUrl ? URL.createObjectURL(blob) : fallbackDataUri;

  try {
    link.setAttribute("href", href);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    if (canUseObjectUrl && typeof URL?.revokeObjectURL === "function") {
      URL.revokeObjectURL(href);
    }
  }
};

/**
 * Generates and triggers a CSV download from headers and row arrays,
 * releasing the temporary Blob URL immediately after triggering download.
 */
export const downloadCsvFile = (headers, rows, filename) => {
  const csvLines = [
    headers.join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const csvBody = csvLines.join("\n");
  const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
  triggerBlobDownload(
    blob,
    filename,
    `data:text/csv;charset=utf-8,${encodeURIComponent(csvBody)}`
  );
};

const escapeXml = (val) =>
  String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const toColumnRef = (colIdx) => {
  let n = colIdx + 1;
  let ref = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    ref = String.fromCharCode(65 + rem) + ref;
    n = Math.floor((n - 1) / 26);
  }
  return ref;
};

const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const createZipBytes = (entries) => {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  entries.forEach(({ name, content }) => {
    const nameBytes = encoder.encode(name);
    const dataBytes = encoder.encode(content);
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLength = offset + centralSize + endRecord.length;
  const archive = new Uint8Array(totalLength);
  let cursor = 0;
  [...localParts, ...centralParts, endRecord].forEach((part) => {
    archive.set(part, cursor);
    cursor += part.length;
  });
  return archive;
};

/**
 * Builds a genuine OOXML (.xlsx) Blob from headers and row arrays without external dependencies.
 */
export const buildXlsxBlob = (headers, rows, sheetName = "Candidates") => {
  const allRows = [headers, ...rows];
  const sheetRowsXml = allRows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${toColumnRef(cIdx)}${rIdx + 1}`;
          const styleAttr = rIdx === 0 ? ' s="1"' : "";
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(sanitizeCsvCell(val))}</t></is></c>`;
        })
        .join("");
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join("");

  const entries = [
    {
      name: "[Content_Types].xml",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        "</Types>",
    },
    {
      name: "_rels/.rels",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        "</Relationships>",
    },
    {
      name: "xl/workbook.xml",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
        "</workbook>",
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        "</Relationships>",
    },
    {
      name: "xl/styles.xml",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        "</styleSheet>",
    },
    {
      name: "xl/worksheets/sheet1.xml",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<sheetData>${sheetRowsXml}</sheetData>` +
        "</worksheet>",
    },
  ];

  return new Blob([createZipBytes(entries)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
};

/**
 * Generates and triggers a genuine .xlsx Excel download from headers and row arrays.
 */
export const downloadExcelFile = (headers, rows, filename) => {
  const safeName = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  const blob = buildXlsxBlob(headers, rows);
  triggerBlobDownload(
    blob,
    safeName,
    "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,"
  );
};
