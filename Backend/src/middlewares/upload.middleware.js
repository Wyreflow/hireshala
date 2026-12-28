import multer from "multer";
import { Readable } from "stream";
import { randomUUID } from "node:crypto";
import cloudinary, {
  isCloudinaryConfigured,
} from "../config/cloudinary.config.js";

import env from "../config/env.config.js";
import ApiError from "../utils/apiError.util.js";
import {
  assertValidCsvBuffer,
  detectAllowedFileType,
  getCloudinaryResourceType,
} from "../services/upload.service.js";
import { detectSuspiciousUpload } from "../modules/security/services/applicationAttackDetection.service.js";

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const fileFilter = (req, file, cb) => {
  void Promise.resolve(detectSuspiciousUpload({ req, file })).catch(() => {});
  if (!allowedMimeTypes.has(file.mimetype)) {
    return cb(
      new ApiError(400, "Only JPG, PNG, WEBP, PDF, DOC, and DOCX files are allowed."),
    );
  }

  cb(null, true);
};

const cloudinaryStorage = {
  _handleFile(req, file, cb) {
    const chunks = [];
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cb(err);
    };

    file.stream.on("error", fail);
    file.stream.on("data", (chunk) => chunks.push(chunk));
    file.stream.on("end", () => {
      if (settled) return;

      let detected;
      const buffer = Buffer.concat(chunks);
      try {
        detected = detectAllowedFileType(buffer, file.mimetype);
      } catch (err) {
        void Promise.resolve(
          detectSuspiciousUpload({
            req,
            file,
            errorCode: err?.code,
            reason: err?.message,
          }),
        ).catch(() => {});
        return fail(err);
      }

      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: env.CLOUDINARY_FOLDER,
          public_id: `upload-${randomUUID()}`,
          resource_type: detected.resourceType,
        },
        (error, result) => {
          if (settled) return;
          if (error) {
            // Handle Cloudinary errors with proper error codes
            if (error.status === 403 || error.http_code === 403) {
              return fail(new ApiError(403, "Cloudinary authentication failed. Invalid API credentials.", "CLOUDINARY_AUTH_FAILED"));
            }
            if (error.status === 401 || error.http_code === 401) {
              return fail(new ApiError(401, "Cloudinary authentication failed.", "CLOUDINARY_AUTH_FAILED"));
            }
            return fail(new ApiError(error.status || error.http_code || 500, error.message || "Cloudinary upload failed.", "CLOUDINARY_UPLOAD_FAILED"));
          }

          settled = true;
          cb(null, {
            path: result.secure_url,
            filename: result.public_id,
            size: result.bytes,
          });
        }
      );

      Readable.from(buffer).pipe(uploadStream);
    });
  },

  _removeFile(req, file, cb) {
    if (!file.filename) return cb(null);

    cloudinary.uploader.destroy(
      file.filename,
      {
        resource_type: getCloudinaryResourceType(file.mimetype),
      },
      cb
    );
  },
};

// Use memory storage for all uploads - Cloudinary upload happens in the service layer
const memoryStorage = multer.memoryStorage();

const upload = multer({
  storage: isCloudinaryConfigured ? cloudinaryStorage : memoryStorage,
  fileFilter,
  limits: {
    fileSize: env.CLOUDINARY_MAX_FILE_SIZE || 10 * 1024 * 1024, // 10MB default
  },
});

/* -------------------------------------------------------------------------- */
/*                              CSV Upload                                    */
/* -------------------------------------------------------------------------- */

/*
 * CSV import ke liye separate memory storage use hoga.
 *
 * CSV Cloudinary par upload nahi hogi.
 * Controller ko req.file.buffer milega.
 */

const csvFileFilter = (req, file, cb) => {
  void Promise.resolve(detectSuspiciousUpload({ req, file })).catch(() => {});
  const allowedCsvMimeTypes = new Set([
    "text/csv",
    "application/csv",
    "text/plain",
    "application/vnd.ms-excel",
  ]);

  if (!allowedCsvMimeTypes.has(file.mimetype)) {
    return cb(new ApiError(400, "Only CSV files are allowed."));
  }

  cb(null, true);
};

const csvUpload = multer({
  storage: multer.memoryStorage(),

  fileFilter: csvFileFilter,

  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

/*
 * CSV upload middleware.
 *
 * Route:
 * uploadCSV("file")
 *
 * Controller:
 * req.file.buffer
 */
const validateUploadedBuffers = (req) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === "object") {
    for (const group of Object.values(req.files)) {
      if (Array.isArray(group)) files.push(...group);
    }
  }
  for (const file of files) {
    if (file?.buffer) {
      try {
        detectAllowedFileType(file.buffer, file.mimetype);
      } catch (err) {
        void Promise.resolve(
          detectSuspiciousUpload({
            req,
            file,
            errorCode: err?.code,
            reason: err?.message,
          }),
        ).catch(() => {});
        throw err;
      }
    }
  }
};

const withMagicByteCheck = (multerMiddleware) => (req, res, next) => {
  multerMiddleware(req, res, (err) => {
    if (err) return next(err);
    try {
      validateUploadedBuffers(req);
      return next();
    } catch (validationErr) {
      return next(validationErr);
    }
  });
};

export const uploadCSV = (fieldName = "file") => {
  const csvMiddleware = csvUpload.single(fieldName);
  return (req, res, next) => {
    csvMiddleware(req, res, (err) => {
      if (err) return next(err);
      try {
        if (req.file?.buffer) {
          assertValidCsvBuffer(req.file.buffer);
        }
        return next();
      } catch (validationErr) {
        void Promise.resolve(
          detectSuspiciousUpload({
            req,
            file: req.file,
            errorCode: validationErr?.code,
            reason: validationErr?.message,
          }),
        ).catch(() => {});
        return next(validationErr);
      }
    });
  };
};

export const uploadSingle = (fieldName = "file") =>
  withMagicByteCheck(upload.single(fieldName));
export const uploadArray = (fieldName = "files", maxCount = 5) =>
  withMagicByteCheck(upload.array(fieldName, maxCount));
export const uploadFields = (fields) =>
  withMagicByteCheck(upload.fields(fields));

export default upload;