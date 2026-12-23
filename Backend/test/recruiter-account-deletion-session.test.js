import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.REDIS_ENABLED = "true";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const { default: env } = await import("../src/config/env.config.js");
const { default: ROLES } = await import("../src/constants/roles.constant.js");
const { ACCOUNT_DELETED_CODE, RECRUITER_DELETED_MESSAGE } = await import(
  "../src/constants/access.constant.js"
);
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Session } = await import("../src/modules/admin/settings/models/session.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const { default: authRouter } = await import("../src/modules/auth/routes/auth.routes.js");
const { default: recruiterRouter } = await import("../src/modules/recruiter/routes/recruiter.routes.js");
const { default: recruiterAccessRoutes } = await import(
  "../src/modules/admin/recruiter-management/routes/recruiter-management.routes.js"
);
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");
const { getRefreshToken, storeRefreshToken } = await import(
  "../src/utils/refreshTokenRedis.util.js"
);
const { deleteManagedHrAccount } = await import(
  "../src/modules/admin/recruiter-management/repositories/managed-hr-management.repository.js"
);
const { subscribeSessionEventsController } = await import(
  "../src/utils/sessionEvents.util.js"
);

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/recruiter", recruiterRouter);
app.use("/api/v1/admin/recruiter-management", recruiterAccessRoutes);
app.use(errorHandler);

const dispatch = (method, url, headers = {}, body = {}, cookies = {}) =>
  new Promise((resolve, reject) => {
    const req = {
      method,
      url,
      originalUrl: url,
      headers: Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
      ),
      cookies,
      body,
      _body: true,
      query: {},
      params: {},
      ip: "127.0.0.1",
      get(name) {
        return this.headers[name.toLowerCase()];
      },
      header(name) {
        return this.headers[name.toLowerCase()];
      },
    };

    const resHeaders = {};
    const clearedCookies = [];
    const setCookies = {};
    let settled = false;

    const finish = (statusCode, parsedBody) => {
      if (settled) return;
      settled = true;
      resolve({
        status: statusCode,
        body: parsedBody,
        headers: resHeaders,
        clearedCookies,
        setCookies,
      });
    };

    const res = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      getHeader(k) {
        return resHeaders[k.toLowerCase()];
      },
      removeHeader(k) {
        delete resHeaders[k.toLowerCase()];
      },
      cookie(name, val) {
        setCookies[name] = val;
        return this;
      },
      clearCookie(name) {
        clearedCookies.push(name);
        return this;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.headersSent = true;
        finish(this.statusCode, data);
        return this;
      },
      send(data) {
        this.headersSent = true;
        finish(this.statusCode, data);
        return this;
      },
      end(data) {
        this.headersSent = true;
        finish(this.statusCode, data);
        return this;
      },
    };

    app.handle(req, res, (err) => {
      if (err) return reject(err);
      if (!settled) finish(res.statusCode, null);
    });
  });

const makeQuery = (resolver) => {
  const q = {
    select() {
      return q;
    },
    sort() {
      return q;
    },
    populate() {
      return q;
    },
    lean() {
      return Promise.resolve(resolver());
    },
    then(resolve, reject) {
      return Promise.resolve(resolver()).then(resolve, reject);
    },
  };
  return q;
};

const withPatchedModels = async (fn) => {
  const origRedisEnabled = env.REDIS_ENABLED;
  env.REDIS_ENABLED = true;
  const originals = {
    userFindOne: User.findOne,
    userFindById: User.findById,
    userFindByIdAndUpdate: User.findByIdAndUpdate,
    userFindByIdAndDelete: User.findByIdAndDelete,
    userFindOneAndDelete: User.findOneAndDelete,
    userUpdateOne: User.updateOne,
    recruiterFindOne: Recruiter.findOne,
    recruiterFindById: Recruiter.findById,
    recruiterUpdateOne: Recruiter.updateOne,
    recruiterFindByIdAndDelete: Recruiter.findByIdAndDelete,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
    accessCreate: RecruiterAccessAction.create,
    accessFindOne: RecruiterAccessAction.findOne,
    jobFind: Job.find,
    jobUpdateMany: Job.updateMany,
    internshipFind: Internship.find,
    internshipUpdateMany: Internship.updateMany,
    companyFindById: Company.findById,
    companyDeleteMany: Company.deleteMany,
  };

  try {
    return await fn();
  } finally {
    env.REDIS_ENABLED = origRedisEnabled;
    User.findOne = originals.userFindOne;
    User.findById = originals.userFindById;
    User.findByIdAndUpdate = originals.userFindByIdAndUpdate;
    User.findByIdAndDelete = originals.userFindByIdAndDelete;
    User.findOneAndDelete = originals.userFindOneAndDelete;
    User.updateOne = originals.userUpdateOne;
    Recruiter.findOne = originals.recruiterFindOne;
    Recruiter.findById = originals.recruiterFindById;
    Recruiter.updateOne = originals.recruiterUpdateOne;
    Recruiter.findByIdAndDelete = originals.recruiterFindByIdAndDelete;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    RecruiterAccessAction.create = originals.accessCreate;
    RecruiterAccessAction.findOne = originals.accessFindOne;
    Job.find = originals.jobFind;
    Job.updateMany = originals.jobUpdateMany;
    Internship.find = originals.internshipFind;
    Internship.updateMany = originals.internshipUpdateMany;
    Company.findById = originals.companyFindById;
    Company.deleteMany = originals.companyDeleteMany;
  }
};

test("immediate session termination across auth middleware, refresh token, login, and other roles when admin deletes a recruiter", async () => {
  await withPatchedModels(async () => {
    const adminUserId = new mongoose.Types.ObjectId();
    const adminSessionId = new mongoose.Types.ObjectId();
    const rec1UserId = new mongoose.Types.ObjectId();
    const rec1Id = new mongoose.Types.ObjectId();
    const rec2UserId = new mongoose.Types.ObjectId();
    const rec2Id = new mongoose.Types.ObjectId();
    const candUserId = new mongoose.Types.ObjectId();

    const users = new Map([
      [
        String(adminUserId),
        {
          _id: adminUserId,
          email: "admin@hireshala.com",
          role: ROLES.ADMIN,
          provider: "LOCAL",
          isActive: true,
          isEmailVerified: true,
          comparePassword: async (pw) => pw === "Admin@123",
        },
      ],
      [
        String(rec1UserId),
        {
          _id: rec1UserId,
          email: "rec1@acme.com",
          role: ROLES.RECRUITER,
          provider: "LOCAL",
          isActive: true,
          isEmailVerified: true,
          comparePassword: async (pw) => pw === "Recruiter@123",
        },
      ],
      [
        String(rec2UserId),
        {
          _id: rec2UserId,
          email: "rec2@beta.com",
          role: ROLES.RECRUITER,
          provider: "LOCAL",
          isActive: true,
          isEmailVerified: true,
          comparePassword: async (pw) => pw === "Recruiter@123",
        },
      ],
      [
        String(candUserId),
        {
          _id: candUserId,
          email: "student@example.com",
          role: ROLES.CANDIDATE,
          provider: "LOCAL",
          isActive: true,
          isEmailVerified: true,
          comparePassword: async (pw) => pw === "Student@123",
        },
      ],
    ]);

    const recruiters = new Map([
      [
        String(rec1Id),
        {
          _id: rec1Id,
          userId: rec1UserId,
          firstName: "Aarav",
          lastName: "Sharma",
          companyName: "Acme Corp",
          personalEmail: "rec1@gmail.com",
          companyEmail: "rec1@acme.com",
          companyId: null,
          accountStatus: "approved",
          profileCompleted: true,
        },
      ],
      [
        String(rec2Id),
        {
          _id: rec2Id,
          userId: rec2UserId,
          firstName: "Neha",
          lastName: "Verma",
          companyName: "Beta Corp",
          personalEmail: "rec2@gmail.com",
          companyEmail: "rec2@beta.com",
          companyId: null,
          accountStatus: "approved",
          profileCompleted: true,
        },
      ],
    ]);

    const accessActions = [];
    const sessions = new Map();

    User.findOne = (filter = {}) =>
      makeQuery(() => {
        for (const u of users.values()) {
          if (filter.email && u.email === filter.email) return u;
        }
        return null;
      });
    User.findById = (id) => makeQuery(() => users.get(String(id)) || null);
    User.findByIdAndUpdate = async (id, update) => {
      const user = users.get(String(id));
      if (user && update?.$set) Object.assign(user, update.$set);
      return user || null;
    };
    User.updateOne = async (filter, update) => {
      const user = users.get(String(filter?._id));
      if (user && update?.$set) Object.assign(user, update.$set);
      return { acknowledged: true };
    };

    Recruiter.findById = (id) => makeQuery(() => recruiters.get(String(id)) || null);
    Recruiter.findOne = (filter = {}) =>
      makeQuery(() => {
        for (const r of recruiters.values()) {
          if (filter.userId && String(r.userId) === String(filter.userId)) return r;
          if (Array.isArray(filter.$or)) {
            for (const cond of filter.$or) {
              if (cond.userId && String(r.userId) === String(cond.userId)) return r;
              if (cond.personalEmail && r.personalEmail === cond.personalEmail) return r;
            }
          }
        }
        return null;
      });
    Recruiter.updateOne = async (filter, update) => {
      const rec = recruiters.get(String(filter?._id));
      if (rec && update?.$set) Object.assign(rec, update.$set);
      return { acknowledged: true };
    };

    Session.create = async (doc) => {
      const created = {
        _id: adminSessionId,
        ...doc,
        save: async function () {
          sessions.set(String(this._id), this);
          return this;
        },
      };
      sessions.set(String(created._id), created);
      return created;
    };
    Session.findOne = (filter = {}) =>
      makeQuery(() => {
        const s = sessions.get(String(filter._id));
        if (!s) return null;
        if (filter.isActive !== undefined && s.isActive !== filter.isActive) return null;
        return s;
      });

    RecruiterAccessAction.create = async (doc) => {
      const entry = { _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date(Date.now() + accessActions.length) };
      accessActions.push(entry);
      return entry;
    };
    RecruiterAccessAction.findOne = (filter = {}) =>
      makeQuery(() => {
        const matching = accessActions.filter(
          (a) => String(a.recruiterId) === String(filter.recruiterId) && a.resultingStatus !== null,
        );
        return matching.length ? matching[matching.length - 1] : null;
      });

    Job.find = () => makeQuery(() => []);
    Internship.find = () => makeQuery(() => []);
    Job.updateMany = async () => ({ acknowledged: true });
    Internship.updateMany = async () => ({ acknowledged: true });
    Company.findById = () => makeQuery(() => null);

    // 1. Log in Admin, Recruiter 1, Recruiter 2, and Candidate
    const adminLoginRes = await dispatch(
      "POST",
      "/api/v1/auth/login",
      {},
      { email: "admin@hireshala.com", password: "Admin@123" },
    );
    assert.equal(adminLoginRes.status, 200);
    const adminAccessToken = adminLoginRes.body.data.accessToken;

    const rec1LoginRes = await dispatch(
      "POST",
      "/api/v1/auth/login",
      {},
      { email: "rec1@acme.com", password: "Recruiter@123" },
    );
    assert.equal(rec1LoginRes.status, 200);
    const rec1AccessToken = rec1LoginRes.body.data.accessToken;
    const rec1RefreshToken = rec1LoginRes.setCookies.refreshToken;
    assert.ok(rec1AccessToken);
    assert.ok(rec1RefreshToken);
    assert.equal(await getRefreshToken(String(rec1UserId)), rec1RefreshToken);

    const rec2LoginRes = await dispatch(
      "POST",
      "/api/v1/auth/login",
      {},
      { email: "rec2@beta.com", password: "Recruiter@123" },
    );
    assert.equal(rec2LoginRes.status, 200);
    const rec2AccessToken = rec2LoginRes.body.data.accessToken;
    const rec2RefreshToken = rec2LoginRes.setCookies.refreshToken;

    const candLoginRes = await dispatch(
      "POST",
      "/api/v1/auth/login",
      {},
      { email: "student@example.com", password: "Student@123" },
    );
    assert.equal(candLoginRes.status, 200);
    const candAccessToken = candLoginRes.body.data.accessToken;

    // 2. Active Recruiter 1 can access protected APIs before deletion
    const preDeleteProfile = await dispatch(
      "GET",
      "/api/v1/recruiter/profile",
      { authorization: `Bearer ${rec1AccessToken}` },
    );
    assert.equal(preDeleteProfile.status, 200);

    // 3. Admin deletes Recruiter 1
    const deleteRes = await dispatch(
      "PATCH",
      `/api/v1/admin/recruiter-management/${rec1Id}/access`,
      { authorization: `Bearer ${adminAccessToken}` },
      { action: "delete", reason: "Account removed by admin" },
    );
    assert.equal(deleteRes.status, 200);
    assert.equal(deleteRes.body.data.accessStatus, "deleted");
    assert.equal(users.get(String(rec1UserId)).isActive, false);
    assert.equal(await getRefreshToken(String(rec1UserId)), null);

    // 4. Recruiter 1's previously issued access token is IMMEDIATELY rejected on protected APIs
    for (const [method, path] of [
      ["GET", "/api/v1/recruiter/profile"],
      ["PATCH", "/api/v1/recruiter/profile"],
      ["GET", "/api/v1/recruiter/dashboard/stats"],
      ["GET", "/api/v1/auth/me"],
    ]) {
      const blockedRes = await dispatch(
        method,
        path,
        { authorization: `Bearer ${rec1AccessToken}` },
      );
      assert.equal(blockedRes.status, 403, `${method} ${path} should return 403`);
      assert.equal(blockedRes.body.code, ACCOUNT_DELETED_CODE);
      assert.equal(blockedRes.body.message, RECRUITER_DELETED_MESSAGE);
      assert.ok(blockedRes.clearedCookies.includes("accessToken"));
      assert.ok(blockedRes.clearedCookies.includes("refreshToken"));
    }

    // 5. Even if user.isActive were still true, deleted RecruiterAccessAction still rejects the token
    users.get(String(rec1UserId)).isActive = true;
    const raceRes = await dispatch(
      "GET",
      "/api/v1/recruiter/profile",
      { authorization: `Bearer ${rec1AccessToken}` },
    );
    assert.equal(raceRes.status, 403);
    assert.equal(raceRes.body.code, ACCOUNT_DELETED_CODE);
    assert.equal(raceRes.body.message, RECRUITER_DELETED_MESSAGE);
    users.get(String(rec1UserId)).isActive = false;

    // 6. Deleted recruiter cannot refresh their token
    const refreshRes = await dispatch(
      "POST",
      "/api/v1/auth/refresh-token",
      {},
      {},
      { refreshToken: rec1RefreshToken },
    );
    assert.equal(refreshRes.status, 403);
    assert.equal(refreshRes.body.code, ACCOUNT_DELETED_CODE);
    assert.equal(refreshRes.body.message, RECRUITER_DELETED_MESSAGE);
    assert.ok(refreshRes.clearedCookies.includes("accessToken"));
    assert.ok(refreshRes.clearedCookies.includes("refreshToken"));

    // 7. Deleted recruiter cannot log in again (old email was released, and placeholder email is rejected)
    const reloginOldEmail = await dispatch(
      "POST",
      "/api/v1/auth/login",
      {},
      { email: "rec1@acme.com", password: "Recruiter@123" },
    );
    assert.equal(reloginOldEmail.status, 401);

    const placeholderEmail = users.get(String(rec1UserId)).email;
    const reloginPlaceholder = await dispatch(
      "POST",
      "/api/v1/auth/login",
      {},
      { email: placeholderEmail, password: "Recruiter@123" },
    );
    assert.equal(reloginPlaceholder.status, 403);
    assert.equal(reloginPlaceholder.body.code, ACCOUNT_DELETED_CODE);
    assert.equal(reloginPlaceholder.body.message, RECRUITER_DELETED_MESSAGE);

    // 8. Another active recruiter (rec2) can still access protected endpoints and refresh token
    const rec2Profile = await dispatch(
      "GET",
      "/api/v1/recruiter/profile",
      { authorization: `Bearer ${rec2AccessToken}` },
    );
    assert.equal(rec2Profile.status, 200);

    const rec2Refresh = await dispatch(
      "POST",
      "/api/v1/auth/refresh-token",
      {},
      {},
      { refreshToken: rec2RefreshToken },
    );
    assert.equal(rec2Refresh.status, 200);
    assert.ok(rec2Refresh.body.data.accessToken);

    // 9. Admin and Candidate accounts remain completely unaffected
    const adminMe = await dispatch(
      "GET",
      "/api/v1/auth/me",
      { authorization: `Bearer ${adminAccessToken}` },
    );
    assert.equal(adminMe.status, 200);

    const candMe = await dispatch(
      "GET",
      "/api/v1/auth/me",
      { authorization: `Bearer ${candAccessToken}` },
    );
    assert.equal(candMe.status, 200);

    // 10. Repeated deletion does not cause unexpected behavior (returns clean 409 Conflict)
    const repeatDelete = await dispatch(
      "PATCH",
      `/api/v1/admin/recruiter-management/${rec1Id}/access`,
      { authorization: `Bearer ${adminAccessToken}` },
      { action: "delete", reason: "Second attempt" },
    );
    assert.equal(repeatDelete.status, 409);
  });
});

test("SSE session-events stream pushes ACCOUNT_DELETED and closes when recruiter account is deleted", async () => {
  await withPatchedModels(async () => {
    const userId = new mongoose.Types.ObjectId();
    const recId = new mongoose.Types.ObjectId();
    let isActive = true;
    let deleted = false;

    User.findById = () =>
      makeQuery(() => ({
        _id: userId,
        role: ROLES.RECRUITER,
        isActive,
        passwordChangedAt: null,
      }));
    Recruiter.findOne = () => makeQuery(() => ({ _id: recId, userId }));
    RecruiterAccessAction.findOne = () =>
      makeQuery(() => (deleted ? { resultingStatus: "deleted" } : null));

    const token = jwt.sign(
      { id: String(userId), role: ROLES.RECRUITER },
      process.env.JWT_SECRET,
      { expiresIn: "15m" },
    );

    const chunks = [];
    let ended = false;
    const req = {
      query: {},
      cookies: { accessToken: token },
      headers: {},
      on() {},
    };
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      flushHeaders() {},
      write(chunk) {
        chunks.push(String(chunk));
      },
      end() {
        ended = true;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };

    // Simulate subscribing AFTER deletion (reconnection / late tab)
    isActive = false;
    deleted = true;
    await subscribeSessionEventsController(req, res);

    assert.equal(ended, true);
    const fullStream = chunks.join("");
    assert.match(fullStream, /event: session-revoked/);
    assert.match(fullStream, /"reason":"ACCOUNT_DELETED"/);
    assert.ok(fullStream.includes(RECRUITER_DELETED_MESSAGE));
  });
});

test("permanent deletion of managed HR recruiter revokes refresh token and rejects old access/refresh tokens", async () => {
  await withPatchedModels(async () => {
    const hrUserId = new mongoose.Types.ObjectId();
    const hrRecId = new mongoose.Types.ObjectId();
    let userExists = true;

    const hrToken = jwt.sign(
      { id: String(hrUserId), email: "hr@hireshala.com", role: ROLES.RECRUITER },
      process.env.JWT_SECRET,
      { expiresIn: "15m" },
    );
    const hrRefreshToken = jwt.sign(
      { id: String(hrUserId), role: ROLES.RECRUITER },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );
    await storeRefreshToken(String(hrUserId), hrRefreshToken);

    Recruiter.findById = () =>
      makeQuery(() => (userExists ? { _id: hrRecId, userId: hrUserId, personalEmail: "hr@hireshala.com" } : null));
    Recruiter.findByIdAndDelete = async () => {
      userExists = false;
      return { _id: hrRecId };
    };
    User.findByIdAndDelete = async () => ({ _id: hrUserId });
    User.findOneAndDelete = async () => null;
    Company.deleteMany = async () => ({ deletedCount: 0 });
    Job.find = () => makeQuery(() => []);
    Internship.find = () => makeQuery(() => []);
    Job.updateMany = async () => ({ modifiedCount: 0 });
    Internship.updateMany = async () => ({ modifiedCount: 0 });
    User.findById = () =>
      makeQuery(() =>
        userExists
          ? { _id: hrUserId, email: "hr@hireshala.com", role: ROLES.RECRUITER, isActive: true }
          : null,
      );

    await deleteManagedHrAccount(String(hrRecId));
    assert.equal(await getRefreshToken(String(hrUserId)), null);

    const apiRes = await dispatch(
      "GET",
      "/api/v1/recruiter/profile",
      { authorization: `Bearer ${hrToken}` },
    );
    assert.equal(apiRes.status, 403);
    assert.equal(apiRes.body.code, ACCOUNT_DELETED_CODE);
    assert.equal(apiRes.body.message, RECRUITER_DELETED_MESSAGE);

    const refreshRes = await dispatch(
      "POST",
      "/api/v1/auth/refresh-token",
      {},
      {},
      { refreshToken: hrRefreshToken },
    );
    assert.equal(refreshRes.status, 403);
    assert.equal(refreshRes.body.code, ACCOUNT_DELETED_CODE);
    assert.equal(refreshRes.body.message, RECRUITER_DELETED_MESSAGE);
  });
});

test("SSE session-events rejects tokens with non-ObjectId id without querying DB", async () => {
  await withPatchedModels(async () => {
    let userQueried = false;
    let recruiterQueried = false;
    User.findById = () => {
      userQueried = true;
      return makeQuery(() => null);
    };
    Recruiter.findOne = () => {
      recruiterQueried = true;
      return makeQuery(() => null);
    };

    for (const badId of ["not-an-objectid", { $ne: null }]) {
      const token = jwt.sign(
        { id: badId, role: ROLES.RECRUITER },
        process.env.JWT_SECRET,
        { expiresIn: "15m" },
      );
      const req = {
        query: {},
        cookies: { accessToken: token },
        headers: {},
        on() {},
      };
      const res = {
        statusCode: 200,
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          this.body = body;
          return this;
        },
      };

      await subscribeSessionEventsController(req, res);
      assert.equal(res.statusCode, 401);
      assert.equal(res.body.message, "Invalid token");
    }

    assert.equal(userQueried, false);
    assert.equal(recruiterQueried, false);
  });
});
