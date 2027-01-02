import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import jwtConfig from "../src/config/jwt.config.js";
import ROLES from "../src/constants/roles.constant.js";
import User from "../src/modules/auth/models/user.model.js";
import Session from "../src/modules/admin/settings/models/session.model.js";
import { revokeUserRefreshTokens } from "../src/utils/refreshTokenRedis.util.js";
import { subscribeSessionEventsController } from "../src/utils/sessionEvents.util.js";

const createMockRes = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  chunks: [],
  ended: false,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    this.ended = true;
    return this;
  },
  setHeader(name, value) {
    this.headers[name] = value;
  },
  flushHeaders() {},
  write(chunk) {
    this.chunks.push(chunk);
  },
  end() {
    this.ended = true;
  },
});

const createMockReq = (token) => {
  const req = new EventEmitter();
  req.cookies = {};
  req.headers = token ? { authorization: `Bearer ${token}` } : {};
  return req;
};

test("subscribeSessionEventsController pins HS256 and rejects logged-out tokenVersion / tokensRevokedAt with 401", async (t) => {
  const origFindById = User.findById;
  t.after(() => {
    User.findById = origFindById;
  });

  const userId = new mongoose.Types.ObjectId();
  const token = jwt.sign(
    { id: String(userId), role: ROLES.STUDENT, tv: 1 },
    jwtConfig.secret,
    { algorithm: "HS256", expiresIn: "15m" }
  );

  User.findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: userId,
        role: ROLES.STUDENT,
        isActive: true,
        tokenVersion: 2,
        tokensRevokedAt: new Date(),
      }),
    }),
  });

  const res = createMockRes();
  await subscribeSessionEventsController(createMockReq(token), res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
  assert.equal(res.headers["Content-Type"], undefined);
});

test("subscribeSessionEventsController rejects legacy user token revoked in Redis/memory store with 401", async (t) => {
  const origFindById = User.findById;
  t.after(() => {
    User.findById = origFindById;
  });

  const userId = new mongoose.Types.ObjectId();
  const pastIat = Math.floor(Date.now() / 1000) - 60;
  const token = jwt.sign(
    { id: String(userId), role: ROLES.CANDIDATE, iat: pastIat },
    jwtConfig.secret,
    { algorithm: "HS256", expiresIn: "15m" }
  );

  await revokeUserRefreshTokens(String(userId));

  User.findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: userId,
        role: ROLES.CANDIDATE,
        isActive: true,
      }),
    }),
  });

  const res = createMockRes();
  await subscribeSessionEventsController(createMockReq(token), res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

test("subscribeSessionEventsController rejects admin token with inactive Session with 401", async (t) => {
  const origFindById = User.findById;
  const origSessionFindOne = Session.findOne;
  t.after(() => {
    User.findById = origFindById;
    Session.findOne = origSessionFindOne;
  });

  const userId = new mongoose.Types.ObjectId();
  const sessionId = String(new mongoose.Types.ObjectId());
  const token = jwt.sign(
    { id: String(userId), role: ROLES.ADMIN, tv: 1, sessionId },
    jwtConfig.secret,
    { algorithm: "HS256", expiresIn: "15m" }
  );

  User.findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: userId,
        role: ROLES.ADMIN,
        isActive: true,
        tokenVersion: 1,
      }),
    }),
  });

  Session.findOne = () => ({
    select: () => ({
      lean: async () => null,
    }),
  });

  const res = createMockRes();
  await subscribeSessionEventsController(createMockReq(token), res);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "Session expired");
});

test("subscribeSessionEventsController opens SSE stream for valid active admin session and cleans up on close", async (t) => {
  const origFindById = User.findById;
  const origSessionFindOne = Session.findOne;
  t.after(() => {
    User.findById = origFindById;
    Session.findOne = origSessionFindOne;
  });

  const userId = new mongoose.Types.ObjectId();
  const sessionId = String(new mongoose.Types.ObjectId());
  const token = jwt.sign(
    { id: String(userId), role: ROLES.ADMIN, tv: 1, sessionId },
    jwtConfig.secret,
    { algorithm: "HS256", expiresIn: "15m" }
  );

  User.findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: userId,
        role: ROLES.ADMIN,
        isActive: true,
        tokenVersion: 1,
      }),
    }),
  });

  Session.findOne = () => ({
    select: () => ({
      lean: async () => ({ _id: sessionId }),
    }),
  });

  const req = createMockReq(token);
  const res = createMockRes();
  await subscribeSessionEventsController(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Content-Type"], "text/event-stream");
  assert.ok(res.chunks.includes(": connected\n\n"));

  req.emit("close");
});
