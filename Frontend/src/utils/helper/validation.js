// Only these domain endings are accepted. Any provider is fine
// (gmail, yahoo, a company domain) as long as it ends in one of these.
// A Set rather than an array — .has() is a direct lookup instead of a scan.
const ALLOWED_TLDS = new Set(["com", "in"]);
const RESERVED_INVALID_TLDS = new Set([
  "invalid",
  "localhost",
  "local",
  "internal",
  "example",
]);

// Strict syntactic email validation shared across forms:
// requires valid local-part, single @, valid domain labels, and 2-63 letter TLD.
const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

const MANAGED_HR_LOCAL_PART_REGEX = /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*$/;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const damerauLevenshteinDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
};

const isMisspelledGmailLabel = (label) => {
  if (!label || label === "gmail") return false;
  if (label === "gmailcom") return true;
  // Catch single-edit/transposition Gmail domain typos (e.g. gmial, gmai, gmal, gamil, gnail, gmaill)
  // without rejecting non-g domains like mail.com or email.com.
  return label.startsWith("g") && damerauLevenshteinDistance(label, "gmail") <= 1;
};

/**
 * Trims surrounding whitespace and normalizes email casing.
 * @param {string} email - Raw email input
 * @returns {string} Normalized email string
 */
export const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

/**
 * Checks syntactic validity of an email address (does not verify mailbox existence).
 * @param {string} email - Email to check
 * @returns {boolean} True when syntactically valid
 */
export const isValidEmailSyntax = (email, { maxLength = 254 } = {}) => {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > maxLength) return false;
  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex > 64) return false;
  if (!STRICT_EMAIL_REGEX.test(normalized)) return false;

  const domain = normalized.slice(atIndex + 1);
  if (domain.length > 253) return false;
  const labels = domain.split(".");
  const tld = labels[labels.length - 1];
  if (RESERVED_INVALID_TLDS.has(tld)) return false;
  if (labels.some((label) => label === "gmail") && domain !== "gmail.com") {
    return false;
  }
  if (labels.some((label) => isMisspelledGmailLabel(label))) {
    return false;
  }
  return true;
};

/**
 * Strict validator for Managed HR Add Account emails:
 * requires exact gmail.com for Gmail or a valid .com domain, rejecting typos and other TLDs.
 * @param {string} email - Email to validate
 * @returns {boolean} True when accepted
 */
export const isValidManagedHrEmail = (email) => {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 254) return false;

  const parts = normalized.split("@");
  if (parts.length !== 2) return false;

  const [localPart, domain] = parts;
  if (!localPart || localPart.length > 64) return false;
  if (!MANAGED_HR_LOCAL_PART_REGEX.test(localPart)) return false;

  if (!domain || domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  if (labels.some((label) => !DOMAIN_LABEL_REGEX.test(label))) return false;

  if (labels[labels.length - 1] !== "com") return false;

  // Require the primary company/domain label before .com to start with a letter and have >= 2 chars
  // (rejects digits-only and digit-prefixed garbage domains like 12345.com or 123sdasd.com).
  const primaryLabel = labels[labels.length - 2];
  if (primaryLabel.length < 2 || !/^[a-z]/.test(primaryLabel)) return false;

  if (labels.some((label) => label === "gmail") && domain !== "gmail.com") {
    return false;
  }
  if (labels.some((label) => isMisspelledGmailLabel(label))) {
    return false;
  }

  return true;
};

/**
 * Validates email format
 * @param {string} email - Email to validate
 * @returns {string} Error message or empty string if valid
 */
export const validateEmail = (
  email,
  { maxLength = 100, allowAllTlds = false } = {}
) => {
  const trimmed = typeof email === "string" ? email.trim() : "";
  if (!trimmed) {
    return "Email is required";
  }

  if (trimmed.length > maxLength) {
    return `Email address cannot exceed ${maxLength} characters`;
  }

  if (!isValidEmailSyntax(trimmed, { maxLength })) {
    return "Please enter a valid email address";
  }

  if (allowAllTlds) {
    return "";
  }

  // Everything after the last dot — "com" in mail.yahoo.com, "in" in company.in
  const tld = trimmed.split("@")[1]?.toLowerCase().split(".").pop();
  if (!ALLOWED_TLDS.has(tld)) {
    return "Email must end in .com or .in";
  }

  return "";
};

/**
 * Validates password
 * @param {string} password - Password to validate
 * @param {Object} options - Validation options
 * @param {number} options.minLength - Minimum password length (default: 6)
 * @returns {string} Error message or empty string if valid
 */
export const validatePassword = (password, options = {}) => {
  const { minLength = 6 } = options;

  if (!password) {
    return "Password is required";
  }

  if (password.length < minLength) {
    return `Password must be at least ${minLength} characters long`;
  }

  return "";
};

const YMD_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates an optional manager expiry date in YYYY-MM-DD format with a 4-digit year (1900-9999)
 * and verifies that month/day form a real calendar date.
 * @param {string|null|undefined} rawValue
 * @returns {{ valid: boolean, message: string }}
 */
export const validateManagerExpiryDate = (rawValue) => {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return { valid: true, message: "" };
  }

  const trimmed = String(rawValue).trim();
  const match = YMD_DATE_REGEX.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      message: "Please enter a valid expiry date with a 4-digit year (YYYY-MM-DD).",
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!Number.isInteger(year) || year < 1900 || year > 9999) {
    return {
      valid: false,
      message: "Please enter a valid 4-digit year between 1900 and 9999.",
    };
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  const isRealCalendarDate =
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day;

  if (!isRealCalendarDate) {
    return {
      valid: false,
      message: "Please enter a valid calendar expiry date.",
    };
  }

  return { valid: true, message: "" };
};

/**
 * Validates pasted input for a manager expiry date input (4-digit year or full YYYY-MM-DD date).
 * @param {string} rawText
 * @returns {boolean}
 */
export const isAllowedExpiryPaste = (rawText) => {
  const pasted = String(rawText || "").trim();
  if (!pasted) return true;
  if (/^\d{4}$/.test(pasted)) {
    const yr = Number(pasted);
    return yr >= 1900 && yr <= 9999;
  }
  if (YMD_DATE_REGEX.test(pasted)) {
    return validateManagerExpiryDate(pasted).valid;
  }
  return false;
};

export const DESIGNATION_MIN_LENGTH = 2;
export const DESIGNATION_MAX_LENGTH = 100;
export const EMPLOYEE_ID_MAX_LENGTH = 50;

export const DESIGNATION_REGEX = /^[A-Za-z ]+$/;
export const EMPLOYEE_ID_REGEX = /^[A-Za-z0-9_/-]+$/;

export const DESIGNATION_ERROR_MESSAGE =
  "Designation must contain only alphabets and spaces (2–100 characters).";
export const EMPLOYEE_ID_ERROR_MESSAGE =
  "Employee ID must contain only letters, numbers, hyphens, underscores or forward slashes (maximum 50 characters).";

/**
 * Validates recruiter designation (2-100 alphabets and spaces after trim).
 * @param {string|null|undefined} value
 * @param {{ required?: boolean }} options
 * @returns {string} Error message or empty string if valid
 */
export const validateRecruiterDesignation = (value, { required = false } = {}) => {
  const raw = typeof value === "string" ? value : "";
  const trimmed = raw.trim();

  if (!trimmed) {
    if (required) return "Designation is required";
    if (raw.length > 0) return DESIGNATION_ERROR_MESSAGE;
    return "";
  }

  if (
    trimmed.length < DESIGNATION_MIN_LENGTH ||
    trimmed.length > DESIGNATION_MAX_LENGTH ||
    !DESIGNATION_REGEX.test(trimmed)
  ) {
    return DESIGNATION_ERROR_MESSAGE;
  }

  return "";
};

/**
 * Validates optional recruiter Employee ID (1-50 letters, numbers, -, _, / after trim).
 * @param {string|null|undefined} value
 * @returns {string} Error message or empty string if valid
 */
export const validateRecruiterEmployeeId = (value) => {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return "";

  if (trimmed.length > EMPLOYEE_ID_MAX_LENGTH || !EMPLOYEE_ID_REGEX.test(trimmed)) {
    return EMPLOYEE_ID_ERROR_MESSAGE;
  }

  return "";
};


/**
 * Checks whether non-empty input consists strictly of digits (ignoring whitespace).
 * @param {string|null|undefined} value
 * @returns {boolean}
 */
export const isNumericOnlyText = (value) => {
  const compact = String(value ?? "").trim().replaceAll(/\s+/g, "");
  return compact.length > 0 && /^\d+$/.test(compact);
};

/**
 * Validates a required text field while rejecting numeric-only input.
 * @param {string|null|undefined} value
 * @param {{ requiredMessage: string, numericOnlyMessage: string, checkRequired?: boolean }} options
 * @returns {string}
 */
export const validateNonNumericTextField = (
  value,
  { requiredMessage, numericOnlyMessage, checkRequired = false }
) => {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return checkRequired ? requiredMessage : "";
  }
  if (isNumericOnlyText(trimmed)) {
    return numericOnlyMessage;
  }
  return "";
};

/**
 * Computes the resulting input string for a paste event, returning null when clipboard data is unavailable.
 * @param {ClipboardEvent} event
 * @param {string} currentValue
 * @returns {string|null}
 */
export const resolvePastedInputValue = (event, currentValue) => {
  const pasted = event?.clipboardData?.getData("text");
  if (typeof pasted !== "string") return null;

  event.preventDefault();
  const base = String(currentValue ?? "");
  const input = event.currentTarget;
  const start = input?.selectionStart ?? base.length;
  const end = input?.selectionEnd ?? base.length;
  return `${base.slice(0, start)}${pasted}${base.slice(end)}`;
};
export const isValidIndianMobileNumber = (value) =>
  /^[6-9]\d{9}$/.test(String(value ?? "").trim());

export const ADMIN_ACCOUNT_NAME_MIN_LENGTH = 2;
export const ADMIN_ACCOUNT_NAME_MAX_LENGTH = 100;
export const ADMIN_ACCOUNT_NAME_REGEX = /^[A-Za-z][A-Za-z\s'-]{1,99}$/;
export const ADMIN_ACCOUNT_EMAIL_MAX_LENGTH = 254;
export const STRONG_PASSWORD_MIN_LENGTH = 8;
export const STRONG_PASSWORD_MAX_LENGTH = 128;

/**
 * Validates an admin-created account full name (2-100 chars, alphabetic with spaces, hyphens, apostrophes).
 * Trims leading/trailing whitespace before validating.
 * @param {string|null|undefined} name
 * @returns {string} Error message or empty string if valid
 */
export const validateAdminAccountFullName = (name) => {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed) {
    return "Full name is required";
  }
  if (
    trimmed.length < ADMIN_ACCOUNT_NAME_MIN_LENGTH ||
    trimmed.length > ADMIN_ACCOUNT_NAME_MAX_LENGTH
  ) {
    return `Full name must be between ${ADMIN_ACCOUNT_NAME_MIN_LENGTH} and ${ADMIN_ACCOUNT_NAME_MAX_LENGTH} characters`;
  }
  if (!ADMIN_ACCOUNT_NAME_REGEX.test(trimmed)) {
    return "Full name must contain only letters, spaces, hyphens, and apostrophes";
  }
  return "";
};

/**
 * Validates an admin-created account email using strict shared syntax checks (max 254 chars, all valid TLDs).
 * @param {string|null|undefined} email
 * @returns {string} Error message or empty string if valid
 */
export const validateAdminAccountEmail = (email) => {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return "Email ID is required";
  }
  if (normalized.length > ADMIN_ACCOUNT_EMAIL_MAX_LENGTH) {
    return `Email address cannot exceed ${ADMIN_ACCOUNT_EMAIL_MAX_LENGTH} characters`;
  }
  if (!isValidEmailSyntax(normalized, { maxLength: ADMIN_ACCOUNT_EMAIL_MAX_LENGTH })) {
    return "Please enter a valid email address";
  }
  return "";
};

/**
 * Evaluates strong password rules without trimming or mutating the raw password.
 * @param {string|null|undefined} password
 * @returns {{ minLength: boolean, maxLength: boolean, uppercase: boolean, lowercase: boolean, digit: boolean, special: boolean, isValid: boolean }}
 */
export const getStrongPasswordChecklist = (password) => {
  const raw = typeof password === "string" ? password : "";
  const minLength = raw.length >= STRONG_PASSWORD_MIN_LENGTH;
  const maxLength = raw.length <= STRONG_PASSWORD_MAX_LENGTH;
  const uppercase = /[A-Z]/.test(raw);
  const lowercase = /[a-z]/.test(raw);
  const digit = /\d/.test(raw);
  const special = /[^A-Za-z0-9\s]/.test(raw);

  return {
    minLength,
    maxLength,
    uppercase,
    lowercase,
    digit,
    special,
    isValid: minLength && maxLength && uppercase && lowercase && digit && special,
  };
};

/**
 * Validates strong password policy (8-128 chars, uppercase, lowercase, digit, non-whitespace special char).
 * @param {string|null|undefined} password
 * @returns {string} Error message or empty string if valid
 */
export const validateStrongPassword = (password) => {
  const raw = typeof password === "string" ? password : "";
  if (!raw) {
    return "Password is required";
  }
  const checks = getStrongPasswordChecklist(raw);
  if (!checks.minLength) {
    return `Password must be at least ${STRONG_PASSWORD_MIN_LENGTH} characters long`;
  }
  if (!checks.maxLength) {
    return `Password cannot exceed ${STRONG_PASSWORD_MAX_LENGTH} characters`;
  }
  if (!checks.uppercase) {
    return "Password must contain at least one uppercase letter";
  }
  if (!checks.lowercase) {
    return "Password must contain at least one lowercase letter";
  }
  if (!checks.digit) {
    return "Password must contain at least one number";
  }
  if (!checks.special) {
    return "Password must contain at least one special character";
  }
  return "";
};

/**
 * Validates confirm password against password without trimming.
 * @param {string|null|undefined} password
 * @param {string|null|undefined} confirmPassword
 * @returns {string} Error message or empty string if valid
 */
export const validateConfirmPassword = (password, confirmPassword) => {
  const rawConfirm = typeof confirmPassword === "string" ? confirmPassword : "";
  if (!rawConfirm) {
    return "Confirm password is required";
  }
  if ((typeof password === "string" ? password : "") !== rawConfirm) {
    return "Passwords do not match";
  }
  return "";
};