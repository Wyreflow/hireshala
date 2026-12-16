import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f02";
process.env.REDIS_ENABLED = "false";

mock.module(
  new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href,
  {
    namedExports: {
      findUserById: async (id) => ({
        _id: id,
        email: "user@hireshala.com",
        role: "candidate",
        isActive: true,
      }),
    },
  }
);

mock.module(
  new URL("../src/middlewares/upload.middleware.js", import.meta.url).href,
  {
    namedExports: {
      uploadSingle: () => (req, _res, next) => {
        req.file = {
          originalname: "resume.pdf",
          mimetype: "application/pdf",
          secure_url: "https://cdn.example.com/resume.pdf",
          public_id: "hireshala/resume-1",
        };
        next();
      },
    },
  }
);

mock.module(
  new URL("../src/modules/upload/controllers/upload.controller.js", import.meta.url).href,
  {
    namedExports: {
      uploadToCloudinaryController: (req, res) =>
        res.status(201).json({ success: true, data: req.file }),
    },
  }
);

const { default: uploadRouter } = await import("../src/modules/upload/routes/upload.routes.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

const app = express();
app.set("trust proxy", 1);
app.use("/api/v1/uploads", uploadRouter);
app.use(errorHandler);

const makeToken = (id = "user-f02-1") =>
  jwt.sign({ id, email: "user@hireshala.com", role: "candidate" }, process.env.JWT_SECRET, {
    expiresIn: "15m",
  });

test("F-02: unauthenticated upload to /api/v1/uploads/cloudinary returns 401", async () => {
  const res = await request(app).post("/api/v1/uploads/cloudinary");
  assert.equal(res.status, 401);
  assert.equal(res.body.code, "ACCESS_TOKEN_MISSING");
});

test("F-02: authenticated upload succeeds up to 15 requests and returns 429 on 16th with 20m window", async () => {
  const token = makeToken("user-f02-burst");

  for (let i = 0; i < 15; i += 1) {
    const okRes = await request(app)
      .post("/api/v1/uploads/cloudinary")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.headers["x-ratelimit-limit"], "15");
  }

  const limitedRes = await request(app)
    .post("/api/v1/uploads/cloudinary")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(limitedRes.status, 429);
  assert.equal(limitedRes.body.code, "RATE_LIMIT_EXCEEDED");
  assert.match(limitedRes.body.message, /20 minutes/);
  assert.ok(Number(limitedRes.headers["retry-after"]) > 900);
});

test("F-02: rotating client IP cannot bypass per-user 15-upload limit", async () => {
  const token = makeToken("user-f02-ip-rotate");

  for (let i = 0; i < 15; i += 1) {
    const okRes = await request(app)
      .post("/api/v1/uploads/cloudinary")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Forwarded-For", `203.0.113.${i + 1}`);
    assert.equal(okRes.status, 201);
  }

  const limitedRes = await request(app)
    .post("/api/v1/uploads/cloudinary")
    .set("Authorization", `Bearer ${token}`)
    .set("X-Forwarded-For", "198.51.100.99");
  assert.equal(limitedRes.status, 429);
  assert.equal(limitedRes.body.code, "RATE_LIMIT_EXCEEDED");
});
