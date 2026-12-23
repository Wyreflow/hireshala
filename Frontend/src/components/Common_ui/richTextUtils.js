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
