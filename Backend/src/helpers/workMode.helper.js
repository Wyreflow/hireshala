import { escapeRegExp } from "../utils/regex.util.js";

/**
 * Splits a scalar or array workMode input into deduplicated uppercase tokens.
 */
export const extractWorkModeTokens = (value) => {
  if (value === undefined || value === null) return undefined;

  const rawItems = Array.isArray(value) ? value : [value];
  const tokens = [];
  const seen = new Set();

  for (const item of rawItems) {
    if (typeof item !== "string") {
      return null;
    }
    for (const part of item.split(",")) {
      const normalized = part.trim().toUpperCase();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        tokens.push(normalized);
      }
    }
  }

  return tokens;
};

/**
 * Normalizes create/update request bodies so both single-value `workMode`
 * and multi-value `workModes` inputs stay synchronized.
 */
export const preprocessWorkModeBody = (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return data;
  }

  const hasWorkModes = data.workModes !== undefined;
  const hasWorkMode = data.workMode !== undefined;
  if (!hasWorkModes && !hasWorkMode) {
    return data;
  }

  const sourceValue = hasWorkModes ? data.workModes : data.workMode;
  const tokens = extractWorkModeTokens(sourceValue);

  if (tokens === null) {
    return data;
  }

  if (tokens.length === 0) {
    const next = { ...data };
    delete next.workMode;
    next.workModes = [];
    return next;
  }

  return {
    ...data,
    workModes: tokens,
    workMode: tokens.join(", "),
  };
};

/**
 * Ensures Mongoose documents and plain service payloads keep `workMode`
 * and `workModes` synchronized when either field is provided.
 */
export const syncWorkModeFields = (target, allowedModes) => {
  if (!target || typeof target !== "object") return target;
  if (target.workModes === undefined && target.workMode === undefined) {
    return target;
  }

  const source =
    Array.isArray(target.workModes) && target.workModes.length > 0
      ? target.workModes
      : target.workMode;
  const tokens = extractWorkModeTokens(source);

  if (!Array.isArray(tokens)) return target;

  const validSet = Array.isArray(allowedModes) ? new Set(allowedModes) : null;
  const filtered = validSet ? tokens.filter((t) => validSet.has(t)) : tokens;

  target.workModes = filtered;
  if (filtered.length > 0) {
    target.workMode = filtered.join(", ");
  }

  return target;
};

/**
 * Builds a MongoDB condition matching single-mode and multi-mode listings.
 */
export const buildWorkModeCondition = (workMode) => {
  if (!workMode) return null;
  const normalized = String(workMode).trim();
  if (!normalized) return null;

  const pattern = new RegExp(`(?:^|,\\s*)${escapeRegExp(normalized)}(?:,|$)`, "i");
  return {
    $or: [{ workModes: normalized }, { workMode: pattern }],
  };
};

/**
 * Applies a multi-mode-aware workMode filter without clobbering existing $or/$and clauses.
 */
export const applyWorkModeFilter = (query, workMode) => {
  const condition = buildWorkModeCondition(workMode);
  if (!condition) return query;

  if (query.$or) {
    query.$and = [...(query.$and || []), { $or: query.$or }, condition];
    delete query.$or;
  } else if (query.$and) {
    query.$and.push(condition);
  } else {
    query.$or = condition.$or;
  }

  return query;
};

const WORK_MODE_DISPLAY_MAP = {
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  ONSITE: "On-site",
  WORK_FROM_OFFICE: "On-site",
  IN_OFFICE: "On-site",
  ON_SITE: "On-site",
  OFFICE: "On-site",
};

/**
 * Formats one or more work mode codes/labels into a readable comma-separated label.
 */
export const formatWorkModeDisplay = (workMode, workModes) => {
  const tokens = extractWorkModeTokens(
    Array.isArray(workModes) && workModes.length > 0 ? workModes : workMode
  );
  if (!Array.isArray(tokens) || tokens.length === 0) return "";

  return tokens
    .map((token) => WORK_MODE_DISPLAY_MAP[token] || token)
    .filter((label, idx, arr) => arr.indexOf(label) === idx)
    .join(", ");
};
