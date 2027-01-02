import { Readable } from "stream";
import { randomUUID } from "node:crypto";
import cloudinary, { isCloudinaryConfigured } from "../config/cloudinary.config.js";
import env from "../config/env.config.js";
import ApiError from "../utils/apiError.util.js";

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const RAW_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const BINARY_CSV_PREFIXES = [
  PNG_MAGIC,
  OLE2_MAGIC,
  Buffer.from([0xff, 0xd8, 0xff]), // JPEG
  Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]), // %PDF-
  Buffer.from([0x50, 0x4b, 0x03, 0x04]), // ZIP / DOCX
  Buffer.from([0x4d, 0x5a]), // PE/EXE
  Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF
  Buffer.from([0x1f, 0x8b]), // GZIP
];

export const getCloudinaryResourceType = (mimeType) =>
  RAW_DOCUMENT_MIME_TYPES.has(mimeType) ? "raw" : "image";

export const detectAllowedFileType = (buffer, declaredMimeType) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    throw new ApiError(
      400,
      "Invalid or unsupported file content. Only JPG, PNG, WEBP, PDF, DOC, and DOCX files are allowed.",
      "INVALID_FILE_CONTENT",
    );
  }

  let detected = null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detected = { mimeType: "image/jpeg", resourceType: "image" };
  } else if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    detected = { mimeType: "image/png", resourceType: "image" };
  } else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    detected = { mimeType: "image/webp", resourceType: "image" };
  } else if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    detected = { mimeType: "application/pdf", resourceType: "raw" };
  } else if (buffer.length >= 8 && buffer.subarray(0, 8).equals(OLE2_MAGIC)) {
    detected = { mimeType: "application/msword", resourceType: "raw" };
  } else if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    detected = {
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      resourceType: "raw",
    };
  }

  if (!detected) {
    throw new ApiError(
      400,
      "Invalid or unsupported file content. Only JPG, PNG, WEBP, PDF, DOC, and DOCX files are allowed.",
      "INVALID_FILE_CONTENT",
    );
  }

  if (declaredMimeType && declaredMimeType !== detected.mimeType) {
    throw new ApiError(
      400,
      "Uploaded file content does not match its declared MIME type.",
      "MIME_TYPE_MISMATCH",
    );
  }

  return detected;
};

export const assertValidCsvBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, "Invalid CSV file content.", "INVALID_CSV_CONTENT");
  }
  if (buffer.includes(0x00)) {
    throw new ApiError(400, "Invalid CSV file content.", "INVALID_CSV_CONTENT");
  }
  if (BINARY_CSV_PREFIXES.some((prefix) => buffer.length >= prefix.length && buffer.subarray(0, prefix.length).equals(prefix))) {
    throw new ApiError(400, "Invalid CSV file content.", "INVALID_CSV_CONTENT");
  }
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new ApiError(400, "Invalid CSV file content.", "INVALID_CSV_CONTENT");
  }
};

export const uploadBufferToCloudinary = (buffer, options = {}) => {
  if (!isCloudinaryConfigured) {
    throw new ApiError(503, "Cloudinary is not configured.");
  }

  const { expectedMimeType, resource_type: _ignoredResourceType, ...uploadOptions } = options;
  const detected = detectAllowedFileType(buffer, expectedMimeType);

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: env.CLOUDINARY_FOLDER,
        public_id: `upload-${randomUUID()}`,
        ...uploadOptions,
        resource_type: detected.resourceType,
      },
      (error, result) => {
        if (error) {
          // Handle Cloudinary errors with proper error codes
          if (error.status === 403 || error.http_code === 403) {
            return reject(new ApiError(403, "Cloudinary authentication failed. Invalid API credentials.", "CLOUDINARY_AUTH_FAILED"));
          }
          if (error.status === 401 || error.http_code === 401) {
            return reject(new ApiError(401, "Cloudinary authentication failed.", "CLOUDINARY_AUTH_FAILED"));
          }
          return reject(new ApiError(error.status || error.http_code || 500, error.message || "Cloudinary upload failed.", "CLOUDINARY_UPLOAD_FAILED"));
        }
        resolve(result);
      }
    );

    Readable.from(buffer).pipe(uploadStream);
  });
};

export const deleteFromCloudinary = async (publicId, options = {}) => {
  if (!isCloudinaryConfigured) {
    throw new ApiError(503, "Cloudinary is not configured.");
  }

  return cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    ...options,
  });
};

export const normalizeUploadedFile = async (file) => {
  if (!file) return null;

  if (file.path || file.secure_url) {
    return {
      url: file.path || file.secure_url,
      publicId: file.filename || file.public_id,
      fileName: file.originalname,
      fileType: file.mimetype,
      uploadedAt: new Date(),
    };
  }

  if (file.buffer) {
    const uploaded = await uploadBufferToCloudinary(file.buffer, {
      public_id: `upload-${randomUUID()}`,
      expectedMimeType: file.mimetype,
    });

    return {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      fileName: file.originalname,
      fileType: file.mimetype,
      uploadedAt: new Date(),
    };
  }

  return file;
};

export default {
  uploadBufferToCloudinary,
  deleteFromCloudinary,
  normalizeUploadedFile,
};
