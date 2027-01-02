import DOMPurify from "dompurify";

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "a",
  "span",
  "div",
  "blockquote",
  "code",
  "pre",
];

const ALLOWED_ATTR = ["href", "target", "rel", "class"];

const ALLOWED_URI_REGEXP = /^(?:(?:https?|mailto):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

/**
 * Sanitizes HTML strings using DOMPurify with an explicit allowlist of tags,
 * attributes, and safe URI schemes to prevent Stored/Reflected XSS.
 */
export function sanitizeHtml(htmlOrText) {
  if (htmlOrText === null || htmlOrText === undefined) return "";
  const raw = typeof htmlOrText === "string" ? htmlOrText : String(htmlOrText);
  if (!raw.trim()) return "";

  return DOMPurify.sanitize(raw, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP,
    ALLOW_DATA_ATTR: false,
  });
}

const findClosingTagEnd = (lowerSource, tagName, fromIndex) => {
  const closePrefix = `</${tagName}`;
  let searchFrom = fromIndex;
  while (searchFrom < lowerSource.length) {
    const closeIdx = lowerSource.indexOf(closePrefix, searchFrom);
    if (closeIdx === -1) return -1;
    let cursor = closeIdx + closePrefix.length;
    while (cursor < lowerSource.length && /\s/.test(lowerSource[cursor])) {
      cursor += 1;
    }
    if (lowerSource[cursor] === ">") {
      return cursor + 1;
    }
    searchFrom = closeIdx + closePrefix.length;
  }
  return -1;
};

/**
 * Strips HTML tags in linear time without regex backtracking.
 */
export function stripHtmlTags(
  input,
  { replacement = "", stripScriptStyle = false, newlineTags = null } = {},
) {
  if (input === null || input === undefined) return "";
  const source = typeof input === "string" ? input : String(input);
  if (!source) return "";

  const lower = stripScriptStyle ? source.toLowerCase() : "";
  let out = "";
  let i = 0;

  while (i < source.length) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      out += source.slice(i);
      break;
    }
    out += source.slice(i, lt);

    const gt = source.indexOf(">", lt + 1);
    if (gt === -1) {
      out += source.slice(lt);
      break;
    }

    const tagContent = source.slice(lt + 1, gt);
    const tagMatch = /^(\/?)([a-z][a-z0-9]*)(?![a-z0-9_])/i.exec(tagContent);
    if (tagMatch) {
      const isClosing = tagMatch[1] === "/";
      const tagName = tagMatch[2].toLowerCase();

      if (stripScriptStyle && !isClosing && (tagName === "script" || tagName === "style")) {
        const blockEnd = findClosingTagEnd(lower, tagName, gt + 1);
        if (blockEnd !== -1) {
          i = blockEnd;
          continue;
        }
      }

      if (newlineTags) {
        if (!isClosing && tagName === "br" && /^br\s*\/?$/i.test(tagContent)) {
          out += "\n";
          i = gt + 1;
          continue;
        }
        if (
          isClosing &&
          newlineTags.has(tagName) &&
          tagContent.slice(1).trim().toLowerCase() === tagName
        ) {
          out += "\n";
          i = gt + 1;
          continue;
        }
      }
    }

    out += replacement;
    i = gt + 1;
  }

  return out;
}
