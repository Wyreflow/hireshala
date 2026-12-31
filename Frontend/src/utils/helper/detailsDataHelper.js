import { tokenStorage } from "./tokenStorage";
import { sanitizeHtml } from "./sanitizeHtml";

export const cleanText = (htmlOrText) => {
  if (!htmlOrText) return "";
  if (typeof htmlOrText !== "string") return sanitizeHtml(String(htmlOrText));
  const trimmed = htmlOrText.trim();
  if (trimmed === "<p></p>" || trimmed === "<p><br></p>") return "";
  return sanitizeHtml(trimmed);
};

export const stripHtml = (htmlOrText) => {
  if (!htmlOrText || typeof htmlOrText !== "string") return htmlOrText || "";
  return htmlOrText.replace(/<[^>]*>?/gm, "").trim();
};

export const formatArrayText = (arr) => {
  if (!arr) return [];
  if (typeof arr === "string") {
    if (arr.includes("<p>") || arr.includes("<li>")) {
      return arr
        .split(/<\/(?:p|li)>/i)
        .map(cleanText)
        .map(stripHtml)
        .filter(Boolean);
    }
    return arr.split(/\r?\n/).map(cleanText).map(stripHtml).filter(Boolean);
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .map(cleanText)
    .map((item) => (typeof item === "string" ? stripHtml(item) : item))
    .filter(Boolean);
};

export const formatLocationStr = (loc) => {
  if (!loc) return "";
  let rawStr;
  if (typeof loc === "string") {
    rawStr = loc;
  } else {
    const parts = [loc.city, loc.state, loc.country].filter(Boolean);
    const uniqueParts = [...new Set(parts)];
    rawStr = uniqueParts.join(", ");
  }
  const cleaned = rawStr.replace(/^location:\s*/i, "").trim();
  const parts = cleaned.split(",").map((p) => p.trim()).filter(Boolean);
  const unique = parts.filter(
    (p, index) => parts.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === index
  );
  return unique.join(", ");
};

export const formatWorkModeStr = (mode, workModes) => {
  const source = Array.isArray(workModes) && workModes.length > 0 ? workModes : mode;
  if (!source) return "Remote";

  const parts = Array.isArray(source) ? source : String(source).split(",");
  const labels = [];
  const seen = new Set();

  for (const part of parts) {
    for (const token of String(part || "").split(",")) {
      const trimmed = token.trim();
      if (!trimmed) continue;
      const m = trimmed.toUpperCase();
      let label = trimmed;
      if (m === "REMOTE" || m === "WORK FROM HOME" || m === "WORK_FROM_HOME") label = "Remote";
      else if (m === "HYBRID") label = "Hybrid";
      else if (
        m === "ONSITE" ||
        m === "ON-SITE" ||
        m === "ON_SITE" ||
        m === "IN_OFFICE" ||
        m === "IN OFFICE" ||
        m === "OFFICE" ||
        m === "WORK_FROM_OFFICE" ||
        m === "WORK FROM OFFICE"
      ) {
        label = "On-Site";
      }
      if (!seen.has(label)) {
        seen.add(label);
        labels.push(label);
      }
    }
  }

  return labels.join(", ") || "Remote";
};

export const formatEmploymentTypeStr = (type) => {
  if (!type) return "Full Time";
  const t = String(type).toUpperCase();
  if (t === "FULL_TIME") return "Full Time";
  if (t === "PART_TIME") return "Part Time";
  if (t === "CONTRACT") return "Contract";
  if (t === "INTERNSHIP") return "Internship";
  if (t === "FREELANCE") return "Freelance";
  return type.replace(/_/g, " ");
};

const formatPrimitivePkg = (pkg) => {
  const pStr = String(pkg).trim();
  if (!pStr || pStr.toLowerCase() === "not disclosed") return "Not Disclosed";
  if (pStr.includes("₹") || pStr.toLowerCase().includes("lpa")) return pStr;
  const num = Number(pStr);
  if (!Number.isNaN(num) && num > 0) return `₹${num.toLocaleString("en-IN")}`;
  return pStr;
};

const formatPkg = (pkg) => {
  if (!pkg) return "Not Disclosed";
  if (typeof pkg !== "object") return formatPrimitivePkg(pkg);
  if (pkg.isNotDisclosed) return "Not Disclosed";
  const min = pkg.minCTC ?? pkg.min;
  const max = pkg.maxCTC ?? pkg.max;
  if (min == null && max == null) return "Not Disclosed";
  if (min != null && max != null) {
    const nMin = Number(min);
    const nMax = Number(max);
    if (nMin === nMax) return `₹${nMin.toLocaleString("en-IN")}`;
    return `₹${nMin.toLocaleString("en-IN")} - ₹${nMax.toLocaleString("en-IN")}`;
  }
  const single = min ?? max;
  return `₹${Number(single).toLocaleString("en-IN")}`;
};

const formatPrimitiveStipend = (stipend) => {
  const sStr = String(stipend).trim();
  if (!sStr || sStr.toLowerCase() === "not disclosed") return "Not Disclosed";
  if (sStr.toLowerCase() === "unpaid") return "Unpaid";
  if (sStr.includes("₹") || sStr.includes("/month") || sStr.includes("/mo")) return sStr;
  const num = Number(sStr);
  if (!Number.isNaN(num)) {
    if (num === 0) return "Unpaid";
    return `₹${num.toLocaleString("en-IN")}/month`;
  }
  return sStr;
};

const formatStipend = (stipend) => {
  if (!stipend) return "Not Disclosed";
  if (typeof stipend !== "object") return formatPrimitiveStipend(stipend);
  if (stipend.isNotDisclosed) return "Not Disclosed";
  const min = stipend.min ?? stipend.minCTC;
  const max = stipend.max ?? stipend.maxCTC;
  if (min === 0 && max === 0) return "Unpaid";
  if (min == null && max == null) return "Not Disclosed";
  if (min != null && max != null) {
    const nMin = Number(min);
    const nMax = Number(max);
    if (nMin === 0 && nMax === 0) return "Unpaid";
    if (nMin === nMax) return `₹${nMin.toLocaleString("en-IN")}/month`;
    return `₹${nMin.toLocaleString("en-IN")} - ₹${nMax.toLocaleString("en-IN")}/month`;
  }
  const single = min ?? max;
  return `₹${Number(single).toLocaleString("en-IN")}/month`;
};

export const formatPackageStr = (pkg, stipend, internshipType) => {
  const typeStr = String(internshipType || "").toLowerCase();
  if (typeStr === "unpaid") return "Unpaid";
  if (stipend) {
    const isUnpaidStipend = typeof stipend === "object" && Number(stipend.min) === 0 && Number(stipend.max) === 0;
    if (isUnpaidStipend) return "Unpaid";
    const res = formatStipend(stipend);
    if (res !== "Not Disclosed") return res;
  }
  if (pkg) {
    const res = formatPkg(pkg);
    if (res !== "Not Disclosed") return res;
  }
  return "Not Disclosed";
};

export const formatPrettyDate = (dStr) => {
  if (!dStr) return "N/A";
  if (typeof dStr === "string") {
    const trimmed = dStr.trim();
    if (!trimmed) return "N/A";
    if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(trimmed)) return trimmed;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      const day = String(dmyMatch[1]).padStart(2, "0");
      const mIdx = Number.parseInt(dmyMatch[2], 10) - 1;
      const month = months[mIdx] || dmyMatch[2];
      return `${day} ${month} ${dmyMatch[3]}`;
    }
    const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      const day = String(ymdMatch[3]).padStart(2, "0");
      const mIdx = Number.parseInt(ymdMatch[2], 10) - 1;
      const month = months[mIdx] || ymdMatch[2];
      return `${day} ${month} ${ymdMatch[1]}`;
    }
  }
  const d = new Date(dStr);
  if (!Number.isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, "0");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  }
  return String(dStr);
};

export const formatDateStr = (dStr) => {
  if (!dStr) return null;
  if (typeof dStr === "string") {
    const trimmed = dStr.trim();
    const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      const day = String(dmyMatch[1]).padStart(2, "0");
      const month = String(dmyMatch[2]).padStart(2, "0");
      const year = dmyMatch[3];
      return `${day}/${month}/${year}`;
    }
    const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      const year = ymdMatch[1];
      const month = String(ymdMatch[2]).padStart(2, "0");
      const day = String(ymdMatch[3]).padStart(2, "0");
      return `${day}/${month}/${year}`;
    }
  }
  const d = new Date(dStr);
  if (Number.isNaN(d.getTime())) return null;
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export const getStoredCompanyName = () => {
  return tokenStorage.getRecruiterCompanyName?.() || null;
};

export const extractDatePostedStr = (obj) => {
  if (!obj) return formatDateStr(new Date());
  const rawDate = obj.publishedAt || obj.createdAt || obj.updatedAt || obj.datePosted || obj.postedDate || obj.date;
  if (rawDate) {
    const formatted = formatDateStr(rawDate);
    if (formatted) return formatted;
  }
  return formatDateStr(new Date());
};

export const extractLogoUrl = (...sources) => {
  for (const src of sources) {
    if (!src) continue;
    if (typeof src === "string" && src.trim()) return src.trim();
    if (typeof src === "object") {
      const url =
        src.logo ||
        src.companyLogo ||
        src.logoUrl ||
        src.companyId?.logo ||
        src.companyId?.companyLogo ||
        src.companyId?.logoUrl ||
        src.companyDetails?.logo ||
        src.companyDetails?.companyLogo ||
        src.recruiterId?.logo ||
        src.recruiterId?.companyLogo ||
        src.url ||
        src.secure_url ||
        src.src;
      if (typeof url === "string" && url.trim()) return url.trim();
      if (url?.url || url?.secure_url) return url.url || url.secure_url;
    }
  }
  return "";
};

const isPlaceholderCompany = (value) => {
  if (typeof value !== "string") return true;
  const trimmed = value.trim();
  return !trimmed || trimmed === "HireShala Partner" || trimmed === "HireShala";
};

export const extractCompanyName = (...sources) => {
  for (const src of sources) {
    if (!src) continue;
    if (typeof src === "string") {
      if (!isPlaceholderCompany(src)) return src.trim();
      continue;
    }
    if (typeof src === "object") {
      const candidates = [
        src.organizationName,
        src.companyName,
        src.name,
        src.companyId?.organizationName,
        src.companyId?.companyName,
        src.companyId?.name,
        src.companyDetails?.organizationName,
        src.companyDetails?.companyName,
        src.recruiterId?.organizationName,
        src.recruiterId?.companyName,
        src.company,
      ];
      for (const candidate of candidates) {
        if (!isPlaceholderCompany(candidate)) {
          return candidate.trim();
        }
      }
    }
  }
  return "HireShala";
};

