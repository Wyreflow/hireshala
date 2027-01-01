export const HTML_TAG_RE = /<[a-z][\s\S]*>/i;

export function splitPlainList(str) {
  return str
    .split(/\\n|\n/)
    .map((item) => item.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Preserves HTML responsibility strings intact (as a single-element array so the
 * return type is always an Array) while normalizing plain-text strings/arrays
 * into clean bullet items.
 */
export function normalizeResponsibilities(responsibilities, fallbackItems = []) {
  if (typeof responsibilities === 'string' && HTML_TAG_RE.test(responsibilities)) {
    return [responsibilities];
  }

  if (typeof responsibilities === 'string') {
    return splitPlainList(responsibilities);
  }

  const rawItems = Array.isArray(responsibilities) ? responsibilities : fallbackItems;
  return rawItems
    .flatMap((item) => (typeof item === 'string' ? splitPlainList(item) : [item]))
    .filter(Boolean);
}

const stripTagsAndWhitespace = (value) =>
  String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Returns true when responsibilities contain non-empty content that differs
 * from the main about/description text, avoiding duplicate section rendering.
 */
export function hasDistinctResponsibilitiesContent(responsibilities, aboutText) {
  const rawResp = Array.isArray(responsibilities)
    ? responsibilities.join(' ')
    : responsibilities;
  const plainResp = stripTagsAndWhitespace(rawResp);
  if (!plainResp) return false;
  return plainResp !== stripTagsAndWhitespace(aboutText);
}

const isMissingDisplayValue = (value) => {
  if (!value) return true;
  if (Array.isArray(value)) return value.length === 0;
  const trimmed = String(value).trim().toLowerCase();
  return !trimmed || trimmed === 'not specified';
};

/**
 * Returns preferred items when non-empty, otherwise falls back to skills.
 */
export function resolvePreferredOrSkills(preferred, skills = []) {
  if (!isMissingDisplayValue(preferred)) return preferred;
  if (!isMissingDisplayValue(skills)) return skills;
  return preferred || skills;
}
