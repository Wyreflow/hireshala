export const MAX_SEARCH_LENGTH = 100;

/**
 * Escapes all regular-expression metacharacters so user-controlled text
 * is matched literally inside RegExp / MongoDB $regex patterns.
 */
export const escapeRegExp = (value) => {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * Normalizes scalar search input (string or number) and caps its length to
 * prevent unbounded regex compilation or evaluation. Non-scalar values yield "".
 */
export const normalizeSearchTerm = (
  value,
  { maxLength = MAX_SEARCH_LENGTH } = {},
) => {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).trim().slice(0, maxLength);
};

/**
 * Returns a trimmed, length-bounded, regex-escaped literal pattern string.
 */
export const escapeSearchTerm = (
  value,
  { maxLength = MAX_SEARCH_LENGTH } = {},
) => {
  const normalized = normalizeSearchTerm(value, { maxLength });
  return normalized ? escapeRegExp(normalized) : "";
};

/**
 * Builds a bounded, literal RegExp instance from untrusted scalar input.
 */
export const buildSafeRegex = (
  value,
  { exact = false, flags = "i", maxLength = MAX_SEARCH_LENGTH } = {},
) => {
  const escaped = escapeSearchTerm(value, { maxLength });
  if (!escaped) return null;
  return new RegExp(exact ? `^${escaped}$` : escaped, flags);
};
