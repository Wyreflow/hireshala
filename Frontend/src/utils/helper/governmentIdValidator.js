const stripAllWhitespace = (val) => String(val ?? "").replace(/\s+/g, "").toUpperCase();
const stripSpacesAndHyphensUpper = (val) => String(val ?? "").replace(/[\s-]+/g, "").toUpperCase();
const trimUpper = (val) => String(val ?? "").trim().toUpperCase();
const trimRaw = (val) => String(val ?? "").trim();

const idSpec = (regex, placeholder, message, normalize, maxLength) => ({
  regex,
  placeholder,
  message,
  normalize,
  maxLength,
});

const AADHAAR_MAX_LENGTH = 12;

const ID_RULES = {
  "aadhaar card": idSpec(
    /^[1-9][0-9]{11}$/,
    "e.g. 234567890123",
    "Enter valid Aadhaar number",
    trimRaw,
    AADHAAR_MAX_LENGTH
  ),
  "pan card": idSpec(
    /^[A-Z]{5}[0-9]{4}[A-Z]$/,
    "e.g. ABCDE1234F",
    "Enter valid PAN number",
    trimUpper,
    10
  ),
  passport: idSpec(
    /^[A-Z][0-9]{7}$/,
    "e.g. A1234567",
    "Enter valid Passport number",
    trimUpper,
    8
  ),
  "voter id": idSpec(
    /^[A-Z]{3}[0-9]{7}$/,
    "e.g. ABC1234567",
    "Enter valid Voter ID number",
    stripAllWhitespace,
    12
  ),
  "driving license": idSpec(
    /^[A-Z]{2}[0-9]{2}[0-9]{4}[0-9]{7}$/,
    "e.g. AP0220201234567",
    "Enter valid Driving License number",
    stripSpacesAndHyphensUpper,
    17
  ),
};

const resolveRuleKey = (idType) => {
  const lower = String(idType || "").trim().toLowerCase();
  if (!lower) return "";
  if (lower.includes("aadhaar") || lower.includes("aadhar")) return "aadhaar card";
  if (lower.includes("pan")) return "pan card";
  if (lower.includes("passport")) return "passport";
  if (lower.includes("voter") || lower.includes("epic")) return "voter id";
  if (lower.includes("driving") || lower === "dl") return "driving license";
  return "";
};

export const getGovernmentIdMeta = (idType) =>
  ID_RULES[resolveRuleKey(idType)] || {
    placeholder: "Enter ID number",
    maxLength: 30,
  };

export const isMaskedAadhaar = (value) =>
  /^XXXX[ -]?XXXX[ -]?[0-9]{4}$/i.test(String(value || "").trim());

export const maskAadhaarNumber = (value) => {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  if (isMaskedAadhaar(trimmed)) {
    const tail = trimmed.slice(-4);
    return `XXXX XXXX ${tail}`;
  }
  const digits = trimmed.replace(/[\s-]+/g, "");
  if (digits.length === 12) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }
  return trimmed;
};

/**
 * Mask any government ID value before client-side session persistence.
 * Aadhaar uses spaced 4-4-4 masking; other IDs retain at most the trailing characters.
 */
export const maskGovernmentIdNumber = (idType, value) => {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";

  if (String(idType || "").toLowerCase().includes("aadhaar")) {
    const aadhaarMasked = maskAadhaarNumber(trimmed);
    if (isMaskedAadhaar(aadhaarMasked)) {
      return aadhaarMasked;
    }
  }

  const compact = trimmed.replace(/\s+/g, "");
  if (compact.length <= 2) {
    return "X".repeat(compact.length);
  }
  if (compact.length <= 4) {
    return `${"X".repeat(compact.length - 2)}${compact.slice(-2)}`;
  }
  return `${"X".repeat(compact.length - 4)}${compact.slice(-4)}`;
};

export const formatGovernmentIdInput = (idType, value) => {
  const str = String(value ?? "");
  const key = resolveRuleKey(idType);
  if (!key) return str;
  if (key === "aadhaar card") {
    return str.replace(/\D/g, "").slice(0, AADHAAR_MAX_LENGTH);
  }
  return str.toUpperCase();
};

export const validateGovernmentId = (
  idType,
  value,
  { allowMaskedAadhaar = false } = {}
) => {
  const key = resolveRuleKey(idType);
  if (!key) return "Select a valid government ID type";

  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "ID Number is required";

  if (key === "aadhaar card" && allowMaskedAadhaar && isMaskedAadhaar(trimmed)) {
    return true;
  }

  const rule = ID_RULES[key];
  const normalized = rule.normalize(trimmed);
  return rule.regex.test(normalized) ? true : rule.message;
};

export const prepareGovernmentIdForSubmit = (idType, value) => {
  const key = resolveRuleKey(idType);
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";
  if (key === "aadhaar card") {
    return isMaskedAadhaar(trimmed)
      ? maskAadhaarNumber(trimmed)
      : trimmed.replace(/[\s-]+/g, "");
  }
  const rule = ID_RULES[key];
  return rule ? rule.normalize(trimmed) : trimmed;
};
