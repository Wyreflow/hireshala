import ApiError from "../utils/apiError.util.js";
import { detectNoSqlOrPrototypeRejection } from "../modules/security/services/applicationAttackDetection.service.js";

const MAX_INSPECTION_DEPTH = 20;
const BRACKET_OPERATOR_KEY_REGEX = /\[\s*(?:\$|(?:__proto__|constructor|prototype)\s*\])/i;
export const DANGEROUS_PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isSkippableObject = (value) =>
  value instanceof Date ||
  value instanceof RegExp ||
  Buffer.isBuffer(value);

const isPlainMergeObject = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value) || isSkippableObject(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Recursively clones plain objects/arrays while dropping dangerous prototype
 * keys (`__proto__`, `constructor`, `prototype`) and `$`-prefixed operator keys.
 */
export const sanitizeMergePayload = (value, depth = 0, seen = new WeakSet()) => {
  if (value === null || value === undefined || typeof value !== "object" || isSkippableObject(value)) {
    return value;
  }
  if (depth > MAX_INSPECTION_DEPTH) {
    return undefined;
  }
  if (seen.has(value)) {
    return undefined;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeMergePayload(item, depth + 1, seen))
      .filter((item) => item !== undefined);
  }

  if (!isPlainMergeObject(value)) {
    return value;
  }

  const result = {};
  for (const key of Object.keys(value)) {
    if (DANGEROUS_PROTOTYPE_KEYS.has(key) || key.startsWith("$")) {
      continue;
    }
    const sanitized = sanitizeMergePayload(value[key], depth + 1, seen);
    if (sanitized !== undefined) {
      Object.defineProperty(result, key, {
        value: sanitized,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
  }
  return result;
};

/**
 * Recursively detects MongoDB query operator keys (`$...`), prototype-pollution
 * keys (`__proto__`, `constructor`, `prototype`), or bracket notation in parsed request containers.
 */
export const findUnsafeNoSqlKey = (
  value,
  { checkBracketOperators = false } = {},
  depth = 0,
  seen = new Set(),
) => {
  if (value === null || value === undefined || typeof value !== "object") {
    return null;
  }

  if (isSkippableObject(value) || depth > MAX_INSPECTION_DEPTH) {
    return null;
  }

  if (seen.has(value)) {
    return null;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (const item of value) {
      const nested = findUnsafeNoSqlKey(
        item,
        { checkBracketOperators: false },
        depth + 1,
        seen,
      );
      if (nested) return nested;
    }
    return null;
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || DANGEROUS_PROTOTYPE_KEYS.has(key)) {
      return key;
    }
    if (checkBracketOperators && BRACKET_OPERATOR_KEY_REGEX.test(key)) {
      return key;
    }

    const nested = findUnsafeNoSqlKey(
      value[key],
      { checkBracketOperators: false },
      depth + 1,
      seen,
    );
    if (nested) return nested;
  }

  return null;
};

/**
 * Rejects requests containing MongoDB query operator keys or prototype-pollution
 * keys anywhere in req.body, req.query, or req.params with HTTP 400.
 */
export const rejectNoSqlOperators = (req, _res, next) => {
  const parts = [
    { name: "query", value: req.query, checkBracketOperators: true },
    { name: "params", value: req.params, checkBracketOperators: false },
    { name: "body", value: req.body, checkBracketOperators: false },
  ];

  for (const part of parts) {
    const unsafeKey = findUnsafeNoSqlKey(part.value, {
      checkBracketOperators: part.checkBracketOperators,
    });
    if (unsafeKey) {
      void Promise.resolve(
        detectNoSqlOrPrototypeRejection({
          req,
          partName: part.name,
          unsafeKey,
        }),
      ).catch(() => {});
      return next(
        new ApiError(
          400,
          "Invalid request parameters",
          "NOSQL_OPERATOR_REJECTED",
          [`Disallowed operator key '${unsafeKey}' in request ${part.name}.`],
        ),
      );
    }
  }

  return next();
};
