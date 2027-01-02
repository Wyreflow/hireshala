import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import express from "express";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f15";

const uploadCalls = [];

mock.module(new URL("../src/config/cloudinary.config.js", import.meta.url).href, {
  defaultExport: {
    uploader: {
      upload_stream: (options, cb) => {
        uploadCalls.push(options);
        const chunks = [];
        return new Writable({
          write(chunk, _encoding, callback) {
            chunks.push(chunk);
            callback();
          },
          final(callback) {
            cb(null, {
              secure_url: `https://cdn.example.com/${options.folder}/${options.public_id}`,
              public_id: `${options.folder}/${options.public_id}`,
              bytes: Buffer.concat(chunks).length,
            });
            callback();
          },
        });
      },
      destroy: (_publicId, _options, cb) => cb?.(null, { result: "ok" }),
    },
  },
  namedExports: {
    isCloudinaryConfigured: true,
  },
});

const {
  assertValidCsvBuffer,
  detectAllowedFileType,
  normalizeUploadedFile,
  uploadBufferToCloudinary,
} = await import("../src/services/upload.service.js");
const { uploadCSV, uploadSingle } = await import("../src/middlewares/upload.middleware.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

const PNG_BUF = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_BUF = Buffer.from("RIFF\x00\x00\x00\x00WEBPVP8 ", "latin1");
const PDF_BUF = Buffer.from("%PDF-1.7\n1 0 obj\n", "ascii");
const DOC_BUF = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);
const DOCX_BUF = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);

const app = express();
app.post("/upload", uploadSingle("file"), (req, res) => {
  res.status(201).json({ file: req.file });
});
app.post("/csv", uploadCSV("file"), (req, res) => {
  res.status(200).json({ size: req.file.buffer.length });
});
app.use(errorHandler);

test.beforeEach(() => {
  uploadCalls.length = 0;
});

test("F-15: detectAllowedFileType accepts valid magic bytes and rejects spoofed or mismatched content", () => {
  assert.deepEqual(detectAllowedFileType(JPEG_BUF, "image/jpeg"), {
    mimeType: "image/jpeg",
    resourceType: "image",
  });
  assert.deepEqual(detectAllowedFileType(PNG_BUF, "image/png"), {
    mimeType: "image/png",
    resourceType: "image",
  });
  assert.deepEqual(detectAllowedFileType(WEBP_BUF, "image/webp"), {
    mimeType: "image/webp",
    resourceType: "image",
  });
  assert.deepEqual(detectAllowedFileType(PDF_BUF, "application/pdf"), {
    mimeType: "application/pdf",
    resourceType: "raw",
  });
  assert.deepEqual(detectAllowedFileType(DOC_BUF, "application/msword"), {
    mimeType: "application/msword",
    resourceType: "raw",
  });
  assert.deepEqual(
    detectAllowedFileType(
      DOCX_BUF,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ),
    {
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      resourceType: "raw",
    }
  );

  assert.throws(
    () => detectAllowedFileType(Buffer.from("<svg onload=alert(1)>"), "image/png"),
    { statusCode: 400, code: "INVALID_FILE_CONTENT" }
  );
  assert.throws(
    () => detectAllowedFileType(PNG_BUF, "application/pdf"),
    { statusCode: 400, code: "MIME_TYPE_MISMATCH" }
  );
  assert.throws(
    () => detectAllowedFileType(Buffer.alloc(0), "image/png"),
    { statusCode: 400, code: "INVALID_FILE_CONTENT" }
  );
});

test("F-15: normalizeUploadedFile uses UUID public_id and explicit resource_type instead of auto/originalname", async () => {
  const result = await normalizeUploadedFile({
    originalname: "../../evil-traversal.pdf",
    mimetype: "application/pdf",
    buffer: PDF_BUF,
  });

  assert.equal(uploadCalls.length, 1);
  assert.equal(uploadCalls[0].resource_type, "raw");
  assert.notEqual(uploadCalls[0].resource_type, "auto");
  assert.match(uploadCalls[0].public_id, /^upload-[0-9a-f-]{36}$/i);
  assert.ok(!result.publicId.includes("evil-traversal"));

  await uploadBufferToCloudinary(PNG_BUF, { resource_type: "auto" });
  assert.equal(uploadCalls[1].resource_type, "image");
});

test("F-15: uploadSingle middleware rejects spoofed HTML disguised as image/png and accepts valid PNG", async () => {
  const badRes = await request(app)
    .post("/upload")
    .attach("file", Buffer.from("<html><script>alert(1)</script></html>"), {
      filename: "xss.png",
      contentType: "image/png",
    });

  assert.equal(badRes.status, 400);
  assert.equal(uploadCalls.length, 0);

  const okRes = await request(app)
    .post("/upload")
    .attach("file", PNG_BUF, {
      filename: "../avatar.png",
      contentType: "image/png",
    });

  assert.equal(okRes.status, 201);
  assert.equal(uploadCalls.length, 1);
  assert.equal(uploadCalls[0].resource_type, "image");
  assert.match(uploadCalls[0].public_id, /^upload-[0-9a-f-]{36}$/i);
});

test("F-15: uploadCSV rejects binary content disguised as text/csv and accepts valid UTF-8 CSV", async () => {
  const badRes = await request(app)
    .post("/csv")
    .attach("file", PDF_BUF, {
      filename: "fake.csv",
      contentType: "text/csv",
    });
  assert.equal(badRes.status, 400);

  assert.throws(() => assertValidCsvBuffer(Buffer.from([0x00, 0x61, 0x62])), {
    statusCode: 400,
    code: "INVALID_CSV_CONTENT",
  });

  const bomCsv = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from("name,email\nAsha,asha@example.com\n"),
  ]);
  const okRes = await request(app)
    .post("/csv")
    .attach("file", bomCsv, {
      filename: "companies.csv",
      contentType: "text/csv",
    });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.size, bomCsv.length);
});
