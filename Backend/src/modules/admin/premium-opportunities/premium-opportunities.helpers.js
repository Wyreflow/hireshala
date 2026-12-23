import { JOB_POSTED_BY_TYPES } from "../../job/models/job.model.js";
import { INTERNSHIP_POSTED_BY_TYPES } from "../../internship/models/internship.model.js";

const decodeHtmlEntities = (value) => {
  const namedEntities = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"',
  };

  return value.replace(
    /&(#(?:x[\da-f]{1,6}|\d{1,7})|amp|apos|gt|lt|nbsp|quot);/gi,
    (entity, value) => {
      if (!value.startsWith("#")) {
        return namedEntities[value.toLowerCase()] || entity;
      }

      const isHex = value[1].toLowerCase() === "x";
      const codePoint = Number.parseInt(
        value.slice(isHex ? 2 : 1),
        isHex ? 16 : 10
      );
      if (
        !Number.isInteger(codePoint) ||
        codePoint <= 0 ||
        codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff)
      ) {
        return entity;
      }
      return String.fromCodePoint(codePoint);
    }
  );
};

export const htmlToPlainText = (value) => {
  if (typeof value !== "string" || !value) return "";

  const text = value
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/li\s*>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(
      /<\/?(?:address|article|aside|blockquote|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|main|nav|ol|p|section|table|tbody|td|tfoot|th|thead|tr|ul)\b[^>]*>/gi,
      "\n"
    )
    .replace(/<[^>]*>/g, " ");

  return decodeHtmlEntities(text)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
};

export const isPremiumRecord = (record) => {
  const recruiter =
    record.recruiterId && typeof record.recruiterId === "object"
      ? record.recruiterId
      : {};

  return (
    record.isManaged === true ||
    recruiter.isManagedHiringHr === true ||
    recruiter.isAdminManaged === true ||
    Boolean(recruiter.managedHiringHrId) ||
    record.badge === "Managed by Hireshala" ||
    record.postedByType === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    record.postedByType === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    String(record.postingPlan || "").toUpperCase() === "PREMIUM" ||
    String(record.plan || "").toUpperCase() === "PREMIUM"
  );
};

const getTimestamp = (value) => {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const buildPremiumOpportunityIdMap = (records) =>
  new Map(
    [...records]
      .sort((a, b) => {
        const timeDiff =
          getTimestamp(a.record.createdAt || a.record.publishedAt) -
          getTimestamp(b.record.createdAt || b.record.publishedAt);
        if (timeDiff !== 0) return timeDiff;
        return String(a.record._id || "").localeCompare(
          String(b.record._id || "")
        );
      })
      .map(({ record }, index) => [String(record._id), `HSPO${index + 1}`])
  );
