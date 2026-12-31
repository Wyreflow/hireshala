/**
 * Centralized Auth Validation Utilities
 * Enforces email format, domain TLD verification, password strength, and sanitization.
 */

import { isValidEmailSyntax } from "../../../utils/helper/validation";

// Only these domain endings are accepted when strict TLD validation is enabled.
const ALLOWED_TLDS = new Set(["com", "in"]);

const COMPANY_NAME_REGEX = /^(?=.*[a-zA-Z])[a-zA-Z0-9\s.,&'’"()\-/+:!#]+$/;

/**
 * Validates Email input.
 * @param {string} val Email string
 * @param {object} options { isCorporate: boolean, allowAllTlds: boolean, maxLength: number }
 * @returns {string} Error message or empty string
 */
export function validateEmail(
  val,
  { isCorporate = false, allowAllTlds = false, maxLength = 100 } = {}
) {
  if (!val?.trim()) {
    return "Email address is required";
  }

  const trimmed = val.trim();

  if (trimmed.length > maxLength) {
    return `Email address cannot exceed ${maxLength} characters`;
  }

  if (!isValidEmailSyntax(trimmed, { maxLength })) {
    return "Please enter a valid email address (e.g. name@domain.com)";
  }

  if (isCorporate || allowAllTlds) {
    return "";
  }

  const domain = trimmed.split("@")[1]?.toLowerCase();

  // Everything after the last dot — "com" in mail.yahoo.com, "in" in company.in
  const tld = domain?.split(".").pop();
  if (!ALLOWED_TLDS.has(tld)) {
    return "Email must end in .com or .in";
  }

  return "";
}

/**
 * Validates Password input.
 * @param {string} val Password string
 * @param {object} options { minLength: number, maxLength: number, strict: boolean }
 * @returns {string} Error message or empty string
 */
export function validatePassword(val, { minLength = 6, maxLength = 50, strict = false } = {}) {
  if (!val) {
    return "Password is required";
  }

  if (val.length < minLength) {
    return `Password must be at least ${minLength} characters`;
  }

  if (val.length > maxLength) {
    return `Password cannot exceed ${maxLength} characters`;
  }

  if (strict) {
    if (!/[A-Z]/.test(val)) {
      return "Password must include at least one uppercase letter";
    }
    if (!/[a-z]/.test(val)) {
      return "Password must include at least one lowercase letter";
    }
    if (!/\d/.test(val)) {
      return "Password must include at least one number";
    }
    if (!/[!@#$%^&*(),.?":{}|<>_\-+=~`[\]\\/;']/.test(val)) {
      return "Password must include at least one special character";
    }
  }

  return "";
}

/**
 * Validates Confirm Password field.
 */
export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) {
    return "Please confirm your password";
  }
  if (password !== confirmPassword) {
    return "Passwords do not match";
  }
  return "";
}

/**
 * Validates Name input (First Name, Last Name).
 * @param {string} name Name string
 * @param {string} label Field label used in the error message
 * @param {object} options { minLength: number, maxLength: number }
 * @returns {string} Error message or empty string
 */
export function validateName(name, label = "Name", { minLength = 3, maxLength = 50 } = {}) {
  if (!name?.trim()) {
    return `${label} is required`;
  }
  const trimmed = name.trim();
  if (trimmed.length < minLength) {
    return `${label} must be at least ${minLength} characters`;
  }
  if (trimmed.length > maxLength) {
    return `${label} cannot exceed ${maxLength} characters`;
  }
  if (!/^[a-zA-Z\s'-]+$/.test(trimmed)) {
    return `${label} can only contain letters`;
  }
  return "";
}

/**
 * Validates Company Name.
 * @param {string} company Company / organization name
 * @param {object} options { minLength: number, maxLength: number }
 * @returns {string} Error message or empty string
 */
export function validateCompany(company, { minLength = 2, maxLength = 200 } = {}) {
  if (!company?.trim()) {
    return "Company / Organization name is required";
  }
  const trimmed = company.trim();
  if (trimmed.length > maxLength) {
    return `Company name cannot exceed ${maxLength} characters`;
  }
  if (trimmed.length < minLength || !COMPANY_NAME_REGEX.test(trimmed)) {
    return "Please enter a valid company name.";
  }
  return "";
}

/**
 * SEO Document Hook for Auth Pages
 */
export function setAuthMeta({ title, description, preventIndex = true }) {
  if (title) document.title = title;

  let metaDesc = document.querySelector('meta[name="description"]');
  if (description) {
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.name = "description";
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute("content", description);
  }

  if (preventIndex) {
    let metaRobots = document.querySelector('meta[name="robots"]');
    if (!metaRobots) {
      metaRobots = document.createElement("meta");
      metaRobots.name = "robots";
      document.head.appendChild(metaRobots);
    }
    metaRobots.setAttribute("content", "noindex, nofollow");
  }
}

/**
 * Applies strict noindex/nofollow/noarchive meta tags for restricted portals
 * and returns a cleanup callback for React useEffect.
 */
export function applyNoIndexMetaShield(title) {
  const tags = [
    ["robots", "noindex, nofollow, noarchive, nosnippet, noimageindex"],
    ["googlebot", "noindex, nofollow, noarchive, nosnippet"],
  ].map(([name, content]) => {
    let tag = document.querySelector(`meta[name="${name}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute("name", name);
      document.head.appendChild(tag);
    }
    tag.setAttribute("content", content);
    return tag;
  });

  if (title) document.title = title;

  return () => tags.forEach((tag) => tag?.remove());
}