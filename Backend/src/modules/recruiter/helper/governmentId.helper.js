import crypto from "node:crypto";
import { z } from "zod";
import ApiError from "../../../utils/apiError.util.js";

export const ALLOWED_GOVERNMENT_ID_TYPES = Object.freeze([
  "Aadhaar Card",
  "PAN Card",
  "Passport",
  "Voter ID",
  "Driving License",
]);

const AADHAAR_FORMAT_REGEX = /^[2-9][0-9]{11}$/;
const LEGACY_AADHAAR_DISPLAY_REGEX = /^[2-9][0-9]{3}[ -]?[0-9]{4}[ -]?[0-9]{4}$/;
const MASKED_AADHAAR_REGEX = /^X{4}\s+X{4}\s+([0-9]{4})$/i;
const PAN_FORMAT_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const PASSPORT_FORMAT_REGEX = /^[A-Z][1-9][0-9][0-9]{4}[1-9]$/;
const VOTER_ID_FORMAT_REGEX = /^[A-Z]{3}[0-9]{7}$/;
const DRIVING_LICENSE_FORMAT_REGEX = /^[A-Z]{2}[0-9]{2}[0-9]{4}[0-9]{7}$/;

// Verhoeff dihedral multiplication, permutation, and inverse tables for 12-digit Aadhaar checksum verification.
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export const isAllowedGovernmentIdType = (value) =>
  typeof value === "string" && ALLOWED_GOVERNMENT_ID_TYPES.includes(value.trim());

export const isAadhaarIdType = (value) =>
  typeof value === "string" && value.trim().toLowerCase().includes("aadhaar");

export const isMaskedAadhaar = (value) =>
  typeof value === "string" && MASKED_AADHAAR_REGEX.test(value.trim());

export const normalizeMaskedAadhaar = (value) => {
  if (typeof value !== "string") return "";
  const match = value.trim().match(MASKED_AADHAAR_REGEX);
  return match ? `XXXX XXXX ${match[1]}` : "";
};

export const maskAadhaarNumber = (value) => {
  if (value === undefined || value === null) return "";
  const trimmed = String(value).trim();
  if (!trimmed) return "";

  const maskedMatch = trimmed.match(MASKED_AADHAAR_REGEX);
  if (maskedMatch) {
    return `XXXX XXXX ${maskedMatch[1]}`;
  }

  const digits = trimmed.replace(/[\s-]+/g, "");
  if (/^[0-9]{12}$/.test(digits)) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }

  return trimmed;
};

export const verifyVerhoeff = (digits) => {
  if (typeof digits !== "string" || !/^[0-9]+$/.test(digits)) {
    return false;
  }

  let checksum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const digit = Number(digits[digits.length - 1 - i]);
    checksum = VERHOEFF_D[checksum][VERHOEFF_P[i % 8][digit]];
  }
  return checksum === 0;
};

export const computeAadhaarHash = (digits) => {
  const secret =
    process.env.AADHAAR_HASH_SECRET ||
    process.env.JWT_SECRET ||
    "hireshala-aadhaar-hmac";
  return crypto.createHmac("sha256", secret).update(digits).digest("hex");
};

export const sanitizeIdNumberForDisplay = (idType, idNumber) => {
  if (idNumber === undefined || idNumber === null) return "";
  const trimmed = String(idNumber).trim();
  if (!trimmed) return "";

  if (isAadhaarIdType(idType)) {
    return maskAadhaarNumber(trimmed);
  }

  const digits = trimmed.replace(/[\s-]+/g, "");
  if (!idType && LEGACY_AADHAAR_DISPLAY_REGEX.test(trimmed) && /^[0-9]{12}$/.test(digits)) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }

  return trimmed;
};

export const sanitizeRecruiterGovernmentId = (recruiter) => {
  if (!recruiter || typeof recruiter !== "object") return recruiter;
  const sanitized =
    typeof recruiter.toObject === "function"
      ? recruiter.toObject()
      : { ...recruiter };
  delete sanitized.idNumberHash;

  const idType = sanitized.governmentIdType || sanitized.idProofType || "";
  if (sanitized.idNumber) {
    sanitized.idNumber = sanitizeIdNumberForDisplay(idType, sanitized.idNumber);
  }

  return sanitized;
};

const trimStringToValue = (value) =>
  typeof value === "string" ? value.trim() : value;

const idTypeEnumSchema = z.preprocess(
  trimStringToValue,
  z
    .union([
      z.literal(""),
      z.enum(ALLOWED_GOVERNMENT_ID_TYPES, {
        error: "Select a valid government ID type",
      }),
    ])
    .optional(),
);

export const governmentIdZodFields = {
  governmentIdType: idTypeEnumSchema,
  idProofType: idTypeEnumSchema,
  idNumber: z.preprocess(trimStringToValue, z.string().optional()),
};

export const refineGovernmentIdPayload = (data, ctx) => {
  const effectiveType = data.governmentIdType || data.idProofType;
  if (!data.idNumber || !effectiveType) {
    return;
  }

  const check = validateAndNormalizeGovernmentId(effectiveType, data.idNumber, {
    allowMaskedAadhaar: true,
  });

  if (!check.valid) {
    const typePath = data.governmentIdType !== undefined ? "governmentIdType" : "idProofType";
    ctx.addIssue({
      code: "custom",
      path: [check.field === "governmentIdType" ? typePath : "idNumber"],
      message: check.message,
    });
  }
};

/**
 * Resolves validated government ID updates against an existing recruiter document,
 * masking Aadhaar values and preserving verified masked submissions on subsequent saves.
 */
export const resolveGovernmentIdUpdate = ({
  incomingIdType,
  incomingIdNumber,
  existingRecruiter = null,
}) => {
  const existingIdType =
    existingRecruiter?.governmentIdType || existingRecruiter?.idProofType || "";
  const trimmedIncomingType =
    typeof incomingIdType === "string" ? incomingIdType.trim() : "";
  const trimmedIncomingNumber =
    typeof incomingIdNumber === "string" ? incomingIdNumber.trim() : "";

  // Identity verification is optional: allow omitting or clearing both fields.
  if (
    incomingIdType !== undefined &&
    trimmedIncomingType === "" &&
    (incomingIdNumber === undefined || trimmedIncomingNumber === "")
  ) {
    return {
      governmentIdType: "",
      idProofType: "",
      idNumber: "",
      idNumberHash: "",
    };
  }

  if (
    incomingIdType === undefined &&
    incomingIdNumber !== undefined &&
    trimmedIncomingNumber === "" &&
    !existingIdType
  ) {
    return {
      governmentIdType: "",
      idProofType: "",
      idNumber: "",
      idNumberHash: "",
    };
  }

  const effectiveIdType = trimmedIncomingType || existingIdType;
  const updates = {};

  if (incomingIdType !== undefined) {
    if (!isAllowedGovernmentIdType(incomingIdType)) {
      const msg = "Select a valid government ID type";
      throw new ApiError(400, msg, "VALIDATION_ERROR", [
        { field: "governmentIdType", message: msg },
      ]);
    }
    updates.governmentIdType = trimmedIncomingType;
    updates.idProofType = trimmedIncomingType;
  }

  if (incomingIdNumber !== undefined) {
    if (trimmedIncomingNumber === "") {
      updates.idNumber = "";
      updates.idNumberHash = "";
      return updates;
    }

    const result = validateAndNormalizeGovernmentId(
      effectiveIdType,
      incomingIdNumber,
      { allowMaskedAadhaar: true },
    );

    if (!result.valid) {
      throw new ApiError(400, result.message, "VALIDATION_ERROR", [
        { field: result.field, message: result.message },
      ]);
    }

    if (result.isMasked) {
      const existingMasked = maskAadhaarNumber(existingRecruiter?.idNumber);
      if (!isAadhaarIdType(existingIdType) || existingMasked !== result.idNumber) {
        const msg = "Enter valid Aadhaar number (12 digits)";
        throw new ApiError(400, msg, "VALIDATION_ERROR", [
          { field: "idNumber", message: msg },
        ]);
      }

      updates.governmentIdType = result.governmentIdType;
      updates.idProofType = result.governmentIdType;
      updates.idNumber = existingMasked;

      const existingDigits = String(existingRecruiter?.idNumber || "").replace(/[\s-]+/g, "");
      if (/^[0-9]{12}$/.test(existingDigits)) {
        updates.idNumberHash = computeAadhaarHash(existingDigits);
      }
    } else {
      updates.governmentIdType = result.governmentIdType;
      updates.idProofType = result.governmentIdType;
      updates.idNumber = result.idNumber;
      updates.idNumberHash = result.idNumberHash;
    }
  } else if (
    incomingIdType !== undefined &&
    existingRecruiter?.idNumber &&
    trimmedIncomingType !== existingIdType
  ) {
    // Switching ID type without submitting a new ID number clears stale ID values.
    updates.idNumber = "";
    updates.idNumberHash = "";
  }

  return updates;
};

/**
 * Validates and normalizes government ID type and ID number for recruiter profiles.
 * Masks valid 12-digit Aadhaar numbers as `XXXX XXXX <last4>` and emits an HMAC hash.
 */
export const validateAndNormalizeGovernmentId = (
  rawIdType,
  rawIdNumber,
  { allowMaskedAadhaar = false } = {},
) => {
  const idType = typeof rawIdType === "string" ? rawIdType.trim() : "";
  if (!isAllowedGovernmentIdType(idType)) {
    return {
      valid: false,
      field: "governmentIdType",
      message: "Select a valid government ID type",
    };
  }

  const rawValue = typeof rawIdNumber === "string" ? rawIdNumber : "";
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {
      valid: false,
      field: "idNumber",
      message: "Enter valid ID number",
    };
  }

  switch (idType) {
    case "Aadhaar Card": {
      if (allowMaskedAadhaar && isMaskedAadhaar(trimmed)) {
        return {
          valid: true,
          governmentIdType: idType,
          idNumber: normalizeMaskedAadhaar(trimmed),
          idNumberHash: null,
          isMasked: true,
        };
      }

      if (!AADHAAR_FORMAT_REGEX.test(trimmed)) {
        return {
          valid: false,
          field: "idNumber",
          message: "Enter valid Aadhaar number (12 digits)",
        };
      }

      const digits = trimmed.replace(/[\s-]+/g, "");
      if (!verifyVerhoeff(digits)) {
        return {
          valid: false,
          field: "idNumber",
          message: "Enter valid Aadhaar number (12 digits)",
        };
      }

      return {
        valid: true,
        governmentIdType: idType,
        idNumber: `XXXX XXXX ${digits.slice(-4)}`,
        idNumberHash: computeAadhaarHash(digits),
        isMasked: false,
      };
    }

    case "PAN Card": {
      const normalized = trimmed.toUpperCase();
      if (!PAN_FORMAT_REGEX.test(normalized)) {
        return {
          valid: false,
          field: "idNumber",
          message: "Enter valid PAN number (10 characters)",
        };
      }
      return {
        valid: true,
        governmentIdType: idType,
        idNumber: normalized,
        idNumberHash: "",
        isMasked: false,
      };
    }

    case "Passport": {
      const normalized = trimmed.toUpperCase();
      if (!PASSPORT_FORMAT_REGEX.test(normalized)) {
        return {
          valid: false,
          field: "idNumber",
          message: "Enter valid Passport number (8 characters)",
        };
      }
      return {
        valid: true,
        governmentIdType: idType,
        idNumber: normalized,
        idNumberHash: "",
        isMasked: false,
      };
    }

    case "Voter ID": {
      const normalized = trimmed.replace(/\s+/g, "").toUpperCase();
      if (!VOTER_ID_FORMAT_REGEX.test(normalized)) {
        return {
          valid: false,
          field: "idNumber",
          message: "Enter valid Voter ID number (10 characters)",
        };
      }
      return {
        valid: true,
        governmentIdType: idType,
        idNumber: normalized,
        idNumberHash: "",
        isMasked: false,
      };
    }

    case "Driving License": {
      const normalized = trimmed.replace(/[\s-]+/g, "").toUpperCase();
      if (!DRIVING_LICENSE_FORMAT_REGEX.test(normalized)) {
        return {
          valid: false,
          field: "idNumber",
          message: "Enter valid Driving License number (15 characters)",
        };
      }
      return {
        valid: true,
        governmentIdType: idType,
        idNumber: normalized,
        idNumberHash: "",
        isMasked: false,
      };
    }

    default:
      return {
        valid: false,
        field: "governmentIdType",
        message: "Select a valid government ID type",
      };
  }
};
