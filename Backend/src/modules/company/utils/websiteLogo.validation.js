import ApiError from "../../../utils/apiError.util.js";
import { isCloudinaryConfigured } from "../../../config/cloudinary.config.js";
import { uploadBufferToCloudinary } from "../../../services/upload.service.js";

export const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_BASE64_LENGTH = 4 * Math.ceil(MAX_LOGO_SIZE_BYTES / 3);
const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

const invalidLogo = (message = "Logo must be a valid PNG, JPEG, WebP, or SVG image.") => {
  throw new ApiError(400, message, "INVALID_WEBSITE_LOGO");
};

const validateImageBytes = (mimeType, bytes) => {
  if (mimeType === "image/png") {
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature) || bytes.toString("ascii", 12, 16) !== "IHDR") {
      invalidLogo("Logo data does not match its PNG MIME type.");
    }
    return;
  }

  if (mimeType === "image/jpeg") {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      invalidLogo("Logo data does not match its JPEG MIME type.");
    }
    return;
  }

  if (mimeType === "image/webp") {
    if (bytes.length < 12 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") {
      invalidLogo("Logo data does not match its WebP MIME type.");
    }
    return;
  }

  let svg;
  try {
    svg = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    invalidLogo("Logo data is not valid UTF-8 SVG text.");
  }
  if (!/<svg\b/i.test(svg)) invalidLogo("Logo data does not contain an SVG element.");
};

const validateLogoValue = (value) => {
  if (value === undefined || value === null || value === "") return;
  if (typeof value !== "string") invalidLogo("Logo must be an image Data URL or an HTTP(S) image URL.");

  const normalized = value.trim();
  if (!normalized) return;
  if (/^https?:\/\/[^\s]+$/i.test(normalized)) return;
  if (!/^data:/i.test(normalized)) invalidLogo("Logo must be a valid image Data URL or an HTTP(S) image URL.");

  // Bound the encoded string before regex processing or Buffer allocation.
  if (normalized.length > MAX_BASE64_LENGTH + 64) {
    throw new ApiError(413, "Logo exceeds the maximum size of 2048 KB.", "WEBSITE_LOGO_TOO_LARGE");
  }

  const match = normalized.match(/^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!match) invalidLogo("Logo Data URL must use a supported image MIME type and valid base64 data.");

  const mimeType = match[1].toLowerCase();
  const encoded = match[2];
  if (!ALLOWED_IMAGE_MIMES.has(mimeType) || encoded.length % 4 !== 0 || encoded.length > MAX_BASE64_LENGTH) {
    if (encoded.length > MAX_BASE64_LENGTH) {
      throw new ApiError(413, "Logo exceeds the maximum size of 2048 KB.", "WEBSITE_LOGO_TOO_LARGE");
    }
    invalidLogo("Logo Data URL must use a supported image MIME type and valid base64 data.");
  }

  const decoded = Buffer.from(encoded, "base64");
  if (decoded.length === 0 || decoded.toString("base64") !== encoded) {
    invalidLogo("Logo Data URL contains invalid base64 data.");
  }
  if (decoded.length > MAX_LOGO_SIZE_BYTES) {
    throw new ApiError(413, "Logo exceeds the maximum size of 2048 KB.", "WEBSITE_LOGO_TOO_LARGE");
  }
  validateImageBytes(mimeType, decoded);
};

export const parseBase64ImageDataUrl = (value) => {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || /^https?:\/\/[^\s]+$/i.test(normalized)) return null;

  validateLogoValue(normalized);
  const match = normalized.match(/^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!match) return null;

  const mimeType = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  return { mimeType, buffer };
};

export const resolveUploadedCompanyLogoValue = async (
  value,
  {
    uploader = uploadBufferToCloudinary,
    cloudinaryEnabled = isCloudinaryConfigured,
    folder = "hireshala/company-logos",
  } = {}
) => {
  if (value === undefined || value === null || typeof value !== "string") {
    return value;
  }

  const normalized = value.trim();
  if (!normalized) return "";

  validateLogoValue(normalized);
  if (/^https?:\/\/[^\s]+$/i.test(normalized)) {
    return normalized;
  }

  const parsed = parseBase64ImageDataUrl(normalized);
  if (!parsed || parsed.mimeType === "image/svg+xml" || !cloudinaryEnabled) {
    return normalized;
  }

  const uploaded = await uploader(parsed.buffer, {
    folder,
    expectedMimeType: parsed.mimeType,
  });
  return uploaded?.secure_url || uploaded?.url || normalized;
};

export const resolveCompanyPayloadLogos = async (payload = {}, options = {}) => {
  if (!payload || typeof payload !== "object") return payload;
  const next = { ...payload };
  for (const field of ["logoUrl", "logo"]) {
    if (Object.hasOwn(next, field) && typeof next[field] === "string" && next[field].trim()) {
      next[field] = await resolveUploadedCompanyLogoValue(next[field], options);
    }
  }
  return next;
};

export const validateWebsiteLogoPayload = (payload = {}) => {
  for (const field of ["logoUrl", "logo"]) {
    if (Object.hasOwn(payload, field)) validateLogoValue(payload[field]);
  }
};
