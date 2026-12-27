import {
  APP_ATTACK_LIMITS,
  APP_ATTACK_RULES,
  RICH_TEXT_FIELD_NAMES,
} from "../constants/applicationAttackDetection.constants.js";
import { FORBIDDEN_SECURITY_KEY_PATTERN } from "../constants/security.constants.js";
import { sanitizeSecurityText, sha256Hex } from "./canonicalize.util.js";

const SENSITIVE_FIELD_TOKENS = new Set([
  "password",
  "newpassword",
  "confirmpassword",
  "currentpassword",
  "passcode",
  "pin",
  "otp",
  "otpcode",
  "secret",
  "token",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "cookie",
  "cookies",
  "auth",
  "authorization",
  "signature",
  "cvv",
  "cardnumber",
  "razorpaysecret",
  "razorpaykey",
  "webhooksecret",
]);

const NON_SENSITIVE_FIELD_NAMES = new Set(["pincode", "zippincode"]);

const DOUBLE_ENCODED_MARKER_RE = /%25(?:2e|2f|5c|3c|3e|27|22|3b|24|7b|7d|00)/i;

// Context-aware, bounded, ReDoS-safe patterns (applied only to strings sliced to <= 4096 chars)
const SQLI_PATTERNS = [
  /\bunion\s+(?:all\s+)?select\b/i,
  /['"`]\s*(?:or|and)\s+['"`]?\d{1,6}['"`]?\s*=\s*['"`]?\d{1,6}/i,
  /['"`]\s*(?:or|and)\s+['"`]([a-z0-9_]{1,16})['"`]\s*=\s*['"`]\1['"`]/i,
  /;\s*(?:drop\s+table|drop\s+database|truncate\s+table|alter\s+table|delete\s+from|exec(?:ute)?\s+)/i,
  /\b(?:waitfor\s+delay|pg_sleep|benchmark)\s*\(/i,
  /\bsleep\s*\(\s*\d{1,4}\s*\)/i,
  /\binformation_schema\.(?:tables|columns)\b|\bxp_cmdshell\b/i,
];

const COMMAND_INJECTION_PATTERNS = [
  /(?:;|\|\||&&|\$\(|\x60)\s*(?:cat|ls|id|whoami|uname|curl|wget|nc|netcat|bash|sh|powershell|cmd(?:\.exe)?|rm\s+-rf)\b/i,
  /\$\(\s*(?:cat|id|whoami|uname|curl|wget|sh|bash|python[23]?)\b/i,
  /\x60\s*(?:cat|id|whoami|uname|curl|wget|sh|bash)[^\x60]{0,80}\x60/i,
];

const TEMPLATE_OR_JS_INJECTION_PATTERNS = [
  /\{\{\s*(?:7\s*\*\s*7|constructor|__proto__|process\.env|require\s*\(|global\.)/i,
  /\$\{\s*(?:7\s*\*\s*7|process\.env|require\s*\(|global\.|child_process)/i,
  /<%=?\s*(?:process\.|require\s*\(|global\.)/i,
  /\b(?:eval|Function)\s*\(\s*(?:atob|Buffer\.from|require\s*\(|['"][^'"]{0,60}(?:process|require|document\.cookie))/i,
  /\bprocess\.(?:mainModule|binding)|child_process\b/,
];

const XSS_PATTERNS = [
  /<\s*script\b[^>]{0,120}>/i,
  /<\/\s*script\s*>/i,
  /\bon(?:error|load|click|mouseover|mouseenter|focus|blur|submit|input|change)\s*=\s*['"`]?[a-z_$]/i,
  /(?:javascript|vbscript)\s*:\s*(?:alert|confirm|prompt|eval|fetch|document|window|void\s*\()/i,
  /<\s*(?:iframe|object|embed)\b[^>]{0,160}>/i,
  /<\s*svg\b[^>]{0,200}\bon[a-z]{2,20}\s*=/i,
];

const PATH_TRAVERSAL_PATTERNS = [
  /(?:\.\.[\/\\]){2,}/,
  /(?:^|[\/\\=])\.\.[\/\\](?:etc|usr|var|proc|root|home|windows|winnt|boot\.ini)\b/i,
  /\/etc\/(?:passwd|shadow|hosts|group)\b/i,
  /[a-z]:\\(?:windows|winnt)\\/i,
];

const DANGEROUS_FILENAME_EXT_RE =
  /\.(?:php\d?|phtml|phar|exe|sh|bash|bat|cmd|ps1|vbs|vbe|js|mjs|cjs|jsp|jspx|asp|aspx|cgi|dll|so|hta|jar|scr|msi)(?:\.|$)/i;

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

export const isSensitiveInspectionKey = (key) => {
  if (!key || typeof key !== "string") return false;
  const compact = key.replace(/[^a-z0-9]/gi, "").toLowerCase();
  if (!compact || NON_SENSITIVE_FIELD_NAMES.has(compact)) return false;
  if (FORBIDDEN_SECURITY_KEY_PATTERN.test(key)) return true;

  const tokens = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .split(/[^a-zA-Z0-9]+/)
    .map((t) => t.toLowerCase())
    .filter(Boolean);

  return tokens.some((token) => SENSITIVE_FIELD_TOKENS.has(token));
};

export const isPrototypeKey = (key) =>
  key === "__proto__" || key === "constructor" || key === "prototype";

export const createRedactedSnippet = (value) => {
  if (typeof value !== "string") return "";
  const compact = value.replace(/\s+/g, " ").trim();
  return sanitizeSecurityText(compact, APP_ATTACK_LIMITS.EVIDENCE_SNIPPET_MAX_LEN);
};

/**
 * Safely produces up to MAX_DECODE_PASSES URL-decoded views of a bounded string
 * to detect encoded payloads without catastrophic amplification.
 */
export const buildBoundedDecodeVariants = (raw) => {
  if (typeof raw !== "string") return [];
  const base = raw.slice(0, APP_ATTACK_LIMITS.MAX_STRING_INSPECT_LENGTH);
  const variants = [{ text: base, encodedPass: 0, malformedEncoding: false }];
  let current = base;

  for (let pass = 1; pass <= APP_ATTACK_LIMITS.MAX_DECODE_PASSES; pass += 1) {
    if (!current.includes("%")) break;
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      const bounded = decoded.slice(0, APP_ATTACK_LIMITS.MAX_STRING_INSPECT_LENGTH);
      variants.push({ text: bounded, encodedPass: pass, malformedEncoding: false });
      current = bounded;
    } catch {
      // Malformed % sequence can itself be an obfuscation/manipulation clue when repeated or paired with indicators
      variants[variants.length - 1].malformedEncoding = true;
      break;
    }
  }

  return variants;
};

const matchFirstPattern = (text, patterns) => {
  for (const regex of patterns) {
    if (regex.test(text)) return true;
  }
  return false;
};

/**
 * Inspects a single string value for injection, XSS, path traversal, and encoded manipulation indicators.
 * Safe HTML formatting in rich-text fields is preserved unless dangerous execution constructs appear.
 */
export const inspectStringValue = (rawValue, { fieldKey = "", location = "body" } = {}) => {
  if (typeof rawValue !== "string" || rawValue.length < 3) return [];

  const normalizedKey = String(fieldKey || "").toLowerCase();
  const isRichText = RICH_TEXT_FIELD_NAMES.has(normalizedKey);
  const findings = [];
  const variants = buildBoundedDecodeVariants(rawValue);
  const doubleEncoded = DOUBLE_ENCODED_MARKER_RE.test(
    rawValue.slice(0, APP_ATTACK_LIMITS.MAX_STRING_INSPECT_LENGTH),
  );

  for (const variant of variants) {
    const text = variant.text;
    const isEncodedVariant = variant.encodedPass > 0 || doubleEncoded;

    if (matchFirstPattern(text, SQLI_PATTERNS)) {
      findings.push({
        rule: APP_ATTACK_RULES.SQL_INJECTION_INDICATOR,
        indicator: isEncodedVariant ? "encoded_sqli_pattern" : "sqli_syntax_pattern",
        location,
        fieldKey: sanitizeSecurityText(fieldKey || location, 64),
        isEncoded: isEncodedVariant,
        snippetHash: sha256Hex(text).slice(0, 16),
      });
    }

    if (matchFirstPattern(text, COMMAND_INJECTION_PATTERNS)) {
      findings.push({
        rule: APP_ATTACK_RULES.COMMAND_INJECTION_INDICATOR,
        indicator: isEncodedVariant ? "encoded_command_chain" : "shell_command_chain",
        location,
        fieldKey: sanitizeSecurityText(fieldKey || location, 64),
        isEncoded: isEncodedVariant,
        snippetHash: sha256Hex(text).slice(0, 16),
      });
    }

    if (matchFirstPattern(text, TEMPLATE_OR_JS_INJECTION_PATTERNS)) {
      findings.push({
        rule: APP_ATTACK_RULES.TEMPLATE_OR_JS_INJECTION_INDICATOR,
        indicator: isEncodedVariant ? "encoded_template_js_probe" : "template_or_js_probe",
        location,
        fieldKey: sanitizeSecurityText(fieldKey || location, 64),
        isEncoded: isEncodedVariant,
        snippetHash: sha256Hex(text).slice(0, 16),
      });
    }

    if (matchFirstPattern(text, XSS_PATTERNS)) {
      findings.push({
        rule: APP_ATTACK_RULES.XSS_ATTACK_INDICATOR,
        indicator: isEncodedVariant
          ? "encoded_script_execution_tag"
          : isRichText
            ? "rich_text_executable_html"
            : "xss_execution_indicator",
        location,
        fieldKey: sanitizeSecurityText(fieldKey || location, 64),
        isEncoded: isEncodedVariant,
        snippetHash: sha256Hex(text).slice(0, 16),
      });
    }

    const hasNullByteWithPath =
      (text.includes("\x00") || rawValue.toLowerCase().includes("%00")) &&
      (/[\/\\]/.test(text) || /\.\./.test(text));
    if (hasNullByteWithPath || matchFirstPattern(text, PATH_TRAVERSAL_PATTERNS)) {
      findings.push({
        rule: APP_ATTACK_RULES.PATH_TRAVERSAL_INDICATOR,
        indicator: hasNullByteWithPath
          ? "null_byte_path_traversal"
          : isEncodedVariant
            ? "encoded_path_traversal"
            : "directory_traversal_sequence",
        location,
        fieldKey: sanitizeSecurityText(fieldKey || location, 64),
        isEncoded: isEncodedVariant,
        snippetHash: sha256Hex(text).slice(0, 16),
      });
    }

    if (findings.length > 0) break; // Stop once matched in raw/first decoded pass
  }

  return findings;
};

/**
 * Traverses request parts with strict depth, node, and sensitive-key boundaries.
 */
export const inspectRequestPayload = (req) => {
  const findings = [];
  const seenRuleIds = new Set();
  const state = {
    nodesVisited: 0,
    depthExceeded: false,
    nodeLimitReached: false,
    arrayPollutionKeys: 0,
  };

  const addFinding = (finding) => {
    if (!finding?.rule?.ruleId) return;
    if (seenRuleIds.has(finding.rule.ruleId)) return;
    if (findings.length >= APP_ATTACK_LIMITS.MAX_FINDINGS_PER_REQUEST) return;
    seenRuleIds.add(finding.rule.ruleId);
    findings.push(finding);
  };

  const walk = (value, location, fieldKey, depth) => {
    if (findings.length >= APP_ATTACK_LIMITS.MAX_FINDINGS_PER_REQUEST) return;
    if (state.nodesVisited >= APP_ATTACK_LIMITS.MAX_INSPECTED_NODES) {
      state.nodeLimitReached = true;
      return;
    }
    if (depth > APP_ATTACK_LIMITS.MAX_INSPECTION_DEPTH) {
      state.depthExceeded = true;
      return;
    }
    if (value === null || value === undefined) return;

    state.nodesVisited += 1;

    if (typeof value === "string") {
      if (isSensitiveInspectionKey(fieldKey)) return;
      const strFindings = inspectStringValue(value, { fieldKey, location });
      for (const f of strFindings) addFinding(f);
      return;
    }

    if (typeof value !== "object") return;

    if (Array.isArray(value)) {
      if (location === "query" && value.length > 1) {
        state.arrayPollutionKeys += 1;
      }
      if (value.length > APP_ATTACK_LIMITS.MAX_PARAM_ARRAY_LENGTH) {
        addFinding({
          rule: APP_ATTACK_RULES.REQUEST_MANIPULATION_INDICATOR,
          indicator: "excessive_array_parameters",
          location,
          fieldKey: sanitizeSecurityText(fieldKey || location, 64),
          isEncoded: false,
          observedLength: value.length,
        });
      }
      const maxItems = Math.min(value.length, APP_ATTACK_LIMITS.MAX_PARAM_ARRAY_LENGTH);
      for (let i = 0; i < maxItems; i += 1) {
        walk(value[i], location, fieldKey, depth + 1);
      }
      return;
    }

    const keys = Object.keys(value);
    for (const key of keys) {
      if (isPrototypeKey(key) || key.startsWith("$")) {
        // Also flag if somehow reached after middleware (defensive coverage)
        addFinding({
          rule: isPrototypeKey(key)
            ? APP_ATTACK_RULES.PROTOTYPE_POLLUTION_REJECTED
            : APP_ATTACK_RULES.NOSQL_OPERATOR_REJECTED,
          indicator: isPrototypeKey(key) ? "prototype_key_present" : "dollar_operator_present",
          location,
          fieldKey: sanitizeSecurityText(key, 64),
          isEncoded: false,
        });
      }
      if (isSensitiveInspectionKey(key)) continue;
      walk(value[key], location, key, depth + 1);
    }
  };

  if (req?.params && typeof req.params === "object") walk(req.params, "params", "", 0);
  if (req?.query && typeof req.query === "object") walk(req.query, "query", "", 0);

  // Also check raw URL query string for double-encoded anomalies or path traversal
  if (typeof req?.originalUrl === "string" && req.originalUrl.includes("?")) {
    const rawQuery = req.originalUrl.split("?")[1] || "";
    if (rawQuery.length <= APP_ATTACK_LIMITS.MAX_STRING_INSPECT_LENGTH) {
      for (const f of inspectStringValue(rawQuery, { fieldKey: "url_query", location: "query" })) {
        addFinding(f);
      }
      if (DOUBLE_ENCODED_MARKER_RE.test(rawQuery) && findings.length === 0) {
        addFinding({
          rule: APP_ATTACK_RULES.REQUEST_MANIPULATION_INDICATOR,
          indicator: "double_encoded_query_sequence",
          location: "query",
          fieldKey: "url_query",
          isEncoded: true,
        });
      }
    }
  }

  // Skip oversized body inspection beyond a quick request-manipulation structure check
  if (req?.body && typeof req.body === "object") {
    const approxContentLength = Number(req.headers?.["content-length"] || 0);
    if (approxContentLength > APP_ATTACK_LIMITS.MAX_BODY_APPROX_BYTES) {
      // Bounded key-only top-level scan without traversing giant payload bodies
      walk(Object.fromEntries(Object.keys(req.body).slice(0, 20).map((k) => [k, ""])), "body", "", 0);
    } else {
      walk(req.body, "body", "", 0);
    }
  }

  if (state.depthExceeded || state.nodeLimitReached || state.arrayPollutionKeys >= 5) {
    addFinding({
      rule: APP_ATTACK_RULES.REQUEST_MANIPULATION_INDICATOR,
      indicator: state.depthExceeded
        ? "excessive_nesting_depth"
        : state.nodeLimitReached
          ? "excessive_payload_nodes"
          : "query_parameter_pollution",
      location: state.arrayPollutionKeys >= 5 ? "query" : "body",
      fieldKey: "structure",
      isEncoded: false,
      depthExceeded: state.depthExceeded,
      nodeLimitReached: state.nodeLimitReached,
      arrayPollutionKeys: state.arrayPollutionKeys,
    });
  }

  return findings;
};

/**
 * Passively inspects uploaded file metadata (never raw buffer bytes).
 */
export const inspectUploadFileMetadata = (file = {}) => {
  const findings = [];
  const originalname = typeof file.originalname === "string" ? file.originalname : "";
  const mimetype = typeof file.mimetype === "string" ? file.mimetype : "";
  const safeExtMatch = originalname.match(/\.([a-z0-9]{1,12})$/i);
  const terminalExt = safeExtMatch ? safeExtMatch[1].toLowerCase() : null;

  if (!originalname) return { findings, metaSummary: { terminalExt, mimeGroup: mimetype.split("/")[0] || "unknown" } };

  const hasPathManipulation =
    originalname.includes("..") ||
    originalname.includes("/") ||
    originalname.includes("\\") ||
    originalname.includes("\x00") ||
    /%00|%2e%2e/i.test(originalname);

  const hasControlOrOverlong =
    originalname.length > APP_ATTACK_LIMITS.MAX_FILENAME_LENGTH ||
    CONTROL_CHAR_RE.test(originalname);

  const hasDangerousExtension = DANGEROUS_FILENAME_EXT_RE.test(originalname);

  if (hasPathManipulation || hasControlOrOverlong || hasDangerousExtension) {
    findings.push({
      rule: APP_ATTACK_RULES.UPLOAD_SUSPICIOUS_FILENAME,
      indicator: hasPathManipulation
        ? "filename_path_or_null_manipulation"
        : hasDangerousExtension
          ? "dangerous_or_double_extension"
          : "abnormal_filename_structure",
      terminalExt,
      declaredMimeType: sanitizeSecurityText(mimetype, 64),
      filenameHash: sha256Hex(originalname).slice(0, 16),
      filenameLength: originalname.length,
    });
  }

  return {
    findings,
    metaSummary: {
      terminalExt,
      declaredMimeType: sanitizeSecurityText(mimetype, 64),
      filenameHash: sha256Hex(originalname).slice(0, 16),
      sizeBytes: typeof file.size === "number" ? file.size : null,
    },
  };
};

/**
 * Strips credentials, query parameters, fragments, and paths from URLs before SSRF security event recording.
 */
export const sanitizeUrlTargetForEvent = (rawUrl) => {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return {
      scheme: null,
      hostHash: null,
      targetSummary: "invalid_empty_url",
      hasEmbeddedCredentials: false,
      isDangerousScheme: false,
    };
  }

  try {
    const parsed = new URL(rawUrl.trim());
    const scheme = (parsed.protocol || "").replace(":", "").toLowerCase();
    const hasEmbeddedCredentials = Boolean(parsed.username || parsed.password);
    const isDangerousScheme = scheme !== "http" && scheme !== "https";
    const hostname = (parsed.hostname || "").toLowerCase();
    const portSuffix = parsed.port ? `:${parsed.port}` : "";

    return {
      scheme: sanitizeSecurityText(scheme, 24),
      hostHash: hostname ? sha256Hex(hostname).slice(0, 20) : null,
      targetSummary: sanitizeSecurityText(`${scheme}://${hostname || "unknown"}${portSuffix}`, 120),
      hasEmbeddedCredentials,
      isDangerousScheme,
    };
  } catch {
    return {
      scheme: "unparseable",
      hostHash: sha256Hex(rawUrl.slice(0, 256)).slice(0, 20),
      targetSummary: "malformed_url",
      hasEmbeddedCredentials: false,
      isDangerousScheme: false,
    };
  }
};
