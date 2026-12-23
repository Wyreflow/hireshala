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

const BLOCK_HTML_TAGS = new Set([
  "address", "article", "aside", "blockquote", "dd", "div", "dl", "dt",
  "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3",
  "h4", "h5", "h6", "header", "hr", "main", "nav", "ol", "p", "section",
  "table", "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);

const findClosingBlockTag = (source, lowerSource, tagName, fromIndex) => {
  const closePrefix = `</${tagName}`;
  let searchFrom = fromIndex;
  while (searchFrom < lowerSource.length) {
    const closeIdx = lowerSource.indexOf(closePrefix, searchFrom);
    if (closeIdx === -1) return -1;
    let cursor = closeIdx + closePrefix.length;
    while (cursor < source.length && /\s/.test(source[cursor])) {
      cursor += 1;
    }
    if (source[cursor] === ">") {
      return cursor + 1;
    }
    searchFrom = closeIdx + closePrefix.length;
  }
  return -1;
};

const stripHtmlToText = (value) => {
  const lower = value.toLowerCase();
  let out = "";
  let i = 0;

  while (i < value.length) {
    const lt = value.indexOf("<", i);
    if (lt === -1) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, lt);

    if (value.startsWith("<!--", lt)) {
      const commentEnd = value.indexOf("-->", lt + 4);
      if (commentEnd !== -1) {
        out += " ";
        i = commentEnd + 3;
        continue;
      }
    }

    const gt = value.indexOf(">", lt + 1);
    if (gt === -1) {
      out += value.slice(lt);
      break;
    }

    const tagContent = value.slice(lt + 1, gt);
    const tagMatch = /^(\/?)([a-z][a-z0-9]*)(?![a-z0-9_])/i.exec(tagContent);
    if (tagMatch) {
      const isClosing = tagMatch[1] === "/";
      const tagName = tagMatch[2].toLowerCase();

      if (!isClosing && (tagName === "script" || tagName === "style")) {
        const blockEnd = findClosingBlockTag(value, lower, tagName, gt + 1);
        if (blockEnd !== -1) {
          out += " ";
          i = blockEnd;
          continue;
        }
      }

      if (tagName === "li") {
        if (!isClosing) {
          out += "\n- ";
          i = gt + 1;
          continue;
        }
        if (/^\/li\s*$/i.test(tagContent)) {
          out += "\n";
          i = gt + 1;
          continue;
        }
      } else if (!isClosing && tagName === "br" && /^br\s*\/?$/i.test(tagContent)) {
        out += "\n";
        i = gt + 1;
        continue;
      } else if (BLOCK_HTML_TAGS.has(tagName)) {
        out += "\n";
        i = gt + 1;
        continue;
      }
    }

    out += " ";
    i = gt + 1;
  }

  return out;
};

export const htmlToPlainText = (value) => {
  if (typeof value !== "string" || !value) return "";

  const normalized = decodeHtmlEntities(stripHtmlToText(value))
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ");

  return normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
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
