import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.REDIS_ENABLED = "false";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const { default: ROLES } = await import("../src/constants/roles.constant.js");
const { generateAccessToken } = await import("../src/utils/jwt.util.js");
const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Session } = await import("../src/modules/admin/settings/models/session.model.js");
const { default: Manager } = await import("../src/modules/admin/hrmanager-management/models/manager.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Application } = await import("../src/modules/application/models/application.model.js");
const { default: Target } = await import("../src/modules/admin/hrmanager-management/models/target.model.js");
const { default: managerRoutes } = await import(
  "../src/modules/admin/hrmanager-management/routes/manager.routes.js"
);
const managerController = await import(
  "../src/modules/admin/hrmanager-management/controllers/manager.controller.js"
);
const { default: managerService } = await import(
  "../src/modules/admin/hrmanager-management/services/manager.service.js"
);
const managerRepo = await import(
  "../src/modules/admin/hrmanager-management/repositories/manager.repository.js"
);
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

const app = express();
app.use("/api/v1/admin/managers", managerRoutes);
app.use(errorHandler);

const dispatch = (method, url, headers = {}, body = {}) =>
  new Promise((resolve, reject) => {
    const req = {
      method,
      url,
      originalUrl: url,
      headers: Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
      ),
      cookies: {},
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
    let settled = false;
    const finish = (statusCode, parsedBody) => {
      if (settled) return;
      settled = true;
      resolve({ status: statusCode, body: parsedBody });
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

test("loginUser handles credential errors, admin session, recruiter, and manager login paths", async () => {
  const origUserFindOne = User.findOne;
  const origUserUpdateOne = User.updateOne;
  const origSessionCreate = Session.create;
  const origManagerFindOne = Manager.findOne;
  const origRecruiterFindOne = Recruiter.findOne;
  const origAccessActionFindOne = RecruiterAccessAction.findOne;

  const userId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();

  const makeUser = (overrides = {}) => ({
    _id: userId,
    email: "user@hireshala.com",
    role: ROLES.CANDIDATE,
    provider: "LOCAL",
    isActive: true,
    isEmailVerified: true,
    comparePassword: async (pw) => pw === "Password@123",
    ...overrides,
  });

  try {
    User.updateOne = async () => ({ acknowledged: true });
    RecruiterAccessAction.findOne = () => ({ sort: () => ({ lean: async () => null }) });

    // 1. Missing user -> 401
    User.findOne = () => ({ select: async () => null });
    await assert.rejects(
      () => loginUser({ email: "missing@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 401
    );

    // 2. Disabled user -> 403
    Recruiter.findOne = () => ({ select: () => ({ lean: async () => null }), lean: async () => null });
    User.findOne = () => ({ select: async () => makeUser({ isActive: false }) });
    await assert.rejects(
      () => loginUser({ email: "disabled@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 403 && err.message === "Account is disabled"
    );

    // 3. Unverified email -> 403
    User.findOne = () => ({ select: async () => makeUser({ isEmailVerified: false }) });
    await assert.rejects(
      () => loginUser({ email: "unverified@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 403
    );

    // 4. Non-LOCAL provider without local password -> 401 (anti-enumeration)
    User.findOne = () => ({ select: async () => makeUser({ provider: "GOOGLE" }) });
    await assert.rejects(
      () => loginUser({ email: "google@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 401
    );

    // 5. Wrong password -> 401
    User.findOne = () => ({ select: async () => makeUser() });
    await assert.rejects(
      () => loginUser({ email: "user@hireshala.com", password: "WrongPassword" }),
      (err) => err.statusCode === 401
    );

    // 6. Admin login creates MongoDB Session
    let savedSession = false;
    Session.create = async (doc) => ({
      _id: sessionId,
      ...doc,
      save: async function () {
        savedSession = true;
        return this;
      },
    });
    User.findOne = () => ({ select: async () => makeUser({ role: ROLES.ADMIN }) });
    const adminRes = await loginUser(
      { email: "admin@hireshala.com", password: "Password@123" },
      { ipAddress: "8.8.8.8", userAgent: "Mozilla/5.0" }
    );
    assert.equal(adminRes.user.role, ROLES.ADMIN);
    assert.equal(savedSession, true);

    // 7. Candidate login stores refresh token via Redis path
    User.findOne = () => ({ select: async () => makeUser({ role: ROLES.CANDIDATE }) });
    const candRes = await loginUser({ email: "cand@hireshala.com", password: "Password@123" });
    assert.equal(candRes.user.role, ROLES.CANDIDATE);
    assert.equal("isFirstLogin" in candRes.user, false);
    assert.ok(candRes.accessToken);

    // 7b. Standard recruiter first login vs subsequent login
    Recruiter.findOne = () => ({ lean: async () => null });
    User.findOne = () => ({ select: async () => makeUser({ role: ROLES.RECRUITER, lastLogin: null }) });
    const firstRecRes = await loginUser({ email: "newrec@hireshala.com", password: "Password@123" });
    assert.equal(firstRecRes.user.isFirstLogin, true);

    User.findOne = () => ({ select: async () => makeUser({ role: ROLES.RECRUITER, lastLogin: new Date("2026-01-01T00:00:00.000Z") }) });
    const repeatRecRes = await loginUser({ email: "newrec@hireshala.com", password: "Password@123" });
    assert.equal(repeatRecRes.user.isFirstLogin, false);

    // 8. Managed hiring recruiter: active, rejected (403), expired (403), non-managed
    User.findOne = () => ({ select: async () => makeUser({ role: ROLES.RECRUITER }) });
    Recruiter.findOne = () => ({
      lean: async () => ({
        _id: new mongoose.Types.ObjectId(),
        userId,
        personalEmail: "user@hireshala.com",
        accountType: "managed_hiring",
        isManaged: true,
        managedHiringHrId: "HS-HR-101",
        jobPostingLimit: 30,
        portalExpiry: new Date("2099-01-01T00:00:00.000Z"),
      }),
    });
    const recRes = await loginUser({ email: "user@hireshala.com", password: "Password@123" });
    assert.equal(recRes.user.isManagedHiring, true);
    assert.equal(recRes.user.managedHiringHrId, "HS-HR-101");

    Recruiter.findOne = () => ({
      lean: async () => ({
        isManagedHiringHr: true,
        accountStatus: "rejected",
      }),
    });
    await assert.rejects(
      () => loginUser({ email: "user@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 403
    );

    Recruiter.findOne = () => ({
      lean: async () => ({
        isManagedHiringHr: true,
        portalExpiry: new Date("2020-01-01T00:00:00.000Z"),
      }),
    });
    await assert.rejects(
      () => loginUser({ email: "user@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 403
    );

    Recruiter.findOne = () => ({ lean: async () => null });
    const nonManagedRec = await loginUser({ email: "user@hireshala.com", password: "Password@123" });
    assert.equal(nonManagedRec.user.isManagedHiring, undefined);

    // 9. Manager login: valid manager returns metadata; missing profile still succeeds; expired -> 403
    User.findOne = () => ({ select: async () => makeUser({ role: ROLES.MANAGER }) });
    Manager.findOne = () => ({
      lean: async () => ({
        _id: managerId,
        userId,
        managerID: "HSMG-005",
        fullName: "Neha Manager",
        expiryDate: new Date("2099-01-01T00:00:00.000Z"),
      }),
    });
    const mgrRes = await loginUser({ email: "mgr@hireshala.com", password: "Password@123" });
    assert.equal(mgrRes.user.role, ROLES.MANAGER);
    assert.equal(mgrRes.user.managerID, "HSMG-005");
    assert.equal(String(mgrRes.user.managerProfileId), String(managerId));
    assert.equal(mgrRes.user.fullName, "Neha Manager");

    Manager.findOne = () => ({ lean: async () => null });
    const mgrNoProfile = await loginUser({ email: "mgr@hireshala.com", password: "Password@123" });
    assert.equal(mgrNoProfile.user.managerID, undefined);

    Manager.findOne = () => ({
      lean: async () => ({
        _id: managerId,
        userId,
        managerID: "HSMG-005",
        fullName: "Neha Manager",
        expiryDate: new Date("2020-01-01T00:00:00.000Z"),
      }),
    });
    await assert.rejects(
      () => loginUser({ email: "mgr@hireshala.com", password: "Password@123" }),
      (err) => err.statusCode === 403 && /expired/i.test(err.message)
    );
  } finally {
    User.findOne = origUserFindOne;
    User.updateOne = origUserUpdateOne;
    Session.create = origSessionCreate;
    Manager.findOne = origManagerFindOne;
    Recruiter.findOne = origRecruiterFindOne;
    RecruiterAccessAction.findOne = origAccessActionFindOne;
  }
});

test("manager.routes enforces auth, allowAdminOrManager, and adminMiddleware", async () => {
  const origUserFindById = User.findById;
  const origSessionFindOne = Session.findOne;
  const origManagerFindById = Manager.findById;
  const origManagerFindOne = Manager.findOne;
  const origRecruiterFind = Recruiter.find;
  const origRecruiterFindById = Recruiter.findById;
  const origRecruiterFindOne = Recruiter.findOne;
  const origTargetFind = Target.find;
  const origTargetFindOne = Target.findOne;
  const origTargetCreate = Target.create;
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  const userId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const recId = new mongoose.Types.ObjectId();

  const mgrUser = { _id: userId, email: "mgr@hireshala.com", role: ROLES.MANAGER, isActive: true };
  const candUser = { _id: userId, email: "cand@hireshala.com", role: ROLES.CANDIDATE, isActive: true };
  const adminUser = { _id: userId, email: "admin@hireshala.com", role: ROLES.ADMIN, isActive: true };

  const mgrToken = generateAccessToken(mgrUser);
  const candToken = generateAccessToken(candUser);
  const adminToken = generateAccessToken(adminUser, sessionId);

  const mgrDoc = {
    _id: managerId,
    userId,
    managerID: "HSMG-001",
    fullName: "Vikram Manager",
    mobileNumber: "9876543210",
  };

  try {
    // 1. Unauthenticated -> 401
    assert.equal((await dispatch("GET", "/api/v1/admin/managers/portal-dashboard")).status, 401);

    // 2. Candidate rejected on portal routes (403)
    User.findById = () => ({ select: async () => candUser });
    assert.equal(
      (await dispatch("GET", "/api/v1/admin/managers/portal-dashboard", { authorization: `Bearer ${candToken}` })).status,
      403
    );

    // 3. Manager allowed on portal routes, blocked on admin-only routes
    User.findById = () => ({ select: async () => mgrUser });
    Manager.findById = () => ({ populate: async () => null });
    Manager.findOne = () => ({
      populate: () => Promise.resolve(mgrDoc),
      sort: async () => mgrDoc,
      then: (cb) => Promise.resolve(mgrDoc).then(cb),
    });
    Recruiter.find = () => ({
      select: () => ({
        lean: async () => [{ _id: recId, manager: managerId, managedHiringHrId: "HS-HR-1", firstName: "A", lastName: "B" }],
      }),
    });
    Recruiter.findById = async () => ({
      _id: recId,
      manager: managerId,
      managedHiringHrId: "HS-HR-1",
      firstName: "A",
      lastName: "B",
    });
    Recruiter.findOne = async () => null;
    Target.find = () => ({
      populate: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }),
      sort: () => ({ lean: async () => [] }),
    });
    Target.findOne = () => ({ sort: async () => null });
    Target.create = async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() });
    Job.find = () => ({
      select: () => ({ lean: async () => [] }),
      populate: () => ({ sort: () => ({ lean: async () => [] }) }),
    });
    Internship.find = () => ({
      select: () => ({ lean: async () => [] }),
      populate: () => ({ sort: () => ({ lean: async () => [] }) }),
    });
    Application.aggregate = async () => [];

    assert.equal(
      (await dispatch("GET", "/api/v1/admin/managers/portal-dashboard", { authorization: `Bearer ${mgrToken}` })).status,
      200
    );
    assert.equal(
      (await dispatch("GET", "/api/v1/admin/managers/targets/history", { authorization: `Bearer ${mgrToken}` })).status,
      200
    );
    assert.equal(
      (await dispatch("GET", `/api/v1/admin/managers/hr-accounts/${recId}/jobs`, { authorization: `Bearer ${mgrToken}` })).status,
      200
    );
    assert.equal(
      (
        await dispatch(
          "POST",
          "/api/v1/admin/managers/targets",
          { authorization: `Bearer ${mgrToken}` },
          { recruiterId: String(recId), targetApplications: 20, month: "December 2026" }
        )
      ).status,
      201
    );

    // Admin-only routes blocked for manager (403)
    assert.equal((await dispatch("GET", "/api/v1/admin/managers", { authorization: `Bearer ${mgrToken}` })).status, 403);
    assert.equal((await dispatch("GET", "/api/v1/admin/managers/stats", { authorization: `Bearer ${mgrToken}` })).status, 403);

    // 4. Admin allowed on admin-only routes
    User.findById = () => ({ select: async () => adminUser });
    Session.findOne = async () => ({
      _id: sessionId,
      userId,
      isActive: true,
      lastActivityAt: new Date(),
      save: async () => {},
    });
    Manager.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [],
        }),
      }),
    });
    assert.equal((await dispatch("GET", "/api/v1/admin/managers", { authorization: `Bearer ${adminToken}` })).status, 200);
  } finally {
    User.findById = origUserFindById;
    Session.findOne = origSessionFindOne;
    Manager.findById = origManagerFindById;
    Manager.findOne = origManagerFindOne;
    Recruiter.find = origRecruiterFind;
    Recruiter.findById = origRecruiterFindById;
    Recruiter.findOne = origRecruiterFindOne;
    Target.find = origTargetFind;
    Target.findOne = origTargetFindOne;
    Target.create = origTargetCreate;
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAggregate;
  }
});

test("manager.controller and manager.repository enforce manager ownership and userId lookup", async () => {
  const origManagerFindById = Manager.findById;
  const origManagerFindOne = Manager.findOne;
  const origRecruiterFindById = Recruiter.findById;
  const origRecruiterFindOne = Recruiter.findOne;
  const origTargetFind = Target.find;
  const origGetPortal = managerService.getManagerPortalDashboard;
  const origSetTarget = managerService.setHrTarget;
  const origGetHistory = managerService.getTargetHistory;
  const origGetJobs = managerService.getHrJobPosts;

  const userId = new mongoose.Types.ObjectId();
  const managerId = new mongoose.Types.ObjectId();
  const otherManagerId = new mongoose.Types.ObjectId();

  try {
    // 1. findManagerByIdOrManagerID resolves via userId when findById returns null
    Manager.findById = () => ({ populate: async () => null });
    Manager.findOne = () => ({
      populate: async () => ({ _id: managerId, userId, managerID: "HSMG-077" }),
    });
    const resolved = await managerRepo.findManagerByIdOrManagerID(String(userId));
    assert.equal(resolved.managerID, "HSMG-077");

    // 2. setHrTarget with enforceOwnership rejects unassigned HR
    Manager.findOne = () => ({ populate: async () => ({ _id: managerId, fullName: "Owner Mgr" }) });
    Recruiter.findById = async () => null;
    Recruiter.findOne = async () => ({ _id: new mongoose.Types.ObjectId(), manager: otherManagerId });
    await assert.rejects(
      () =>
        managerRepo.setHrTarget({
          recruiterId: "HS-HR-OTHER",
          managerId: String(userId),
          targetApplications: 10,
          enforceOwnership: true,
        }),
      { message: "You are not authorized to update targets for this HR Recruiter" }
    );

    // 3. getTargetHistory returns [] when managerId does not resolve to a manager
    Manager.findById = () => ({ populate: async () => null });
    Manager.findOne = () => ({ populate: async () => null });
    const emptyHistory = await managerRepo.getTargetHistory({ managerId: "HSMG-MISSING" });
    assert.deepEqual(emptyHistory, []);

    // 4. getTargetHistory filters by manager._id when managerId resolves
    Manager.findOne = () => ({ populate: async () => ({ _id: managerId }) });
    Target.find = (query) => {
      assert.equal(String(query.managerId), String(managerId));
      return {
        populate: () => ({
          sort: () => ({
            limit: () => ({
              lean: async () => [],
            }),
          }),
        }),
      };
    };
    await managerRepo.getTargetHistory({ managerId: "HSMG-077" });

    // 5. getHrJobPosts returns [] when managerUserId does not own recruiter
    Recruiter.findById = async () => null;
    Recruiter.findOne = async () => ({ _id: new mongoose.Types.ObjectId(), manager: otherManagerId });
    Manager.findById = () => ({ populate: async () => null });
    Manager.findOne = () => ({ populate: async () => ({ _id: managerId }) });
    const forbiddenJobs = await managerRepo.getHrJobPosts("HS-HR-OTHER", { managerUserId: String(userId) });
    assert.deepEqual(forbiddenJobs, []);

    // 6. Controller passes scoped arguments for ROLES.MANAGER
    let capturedArgs = {};
    managerService.getManagerPortalDashboard = async (id) => {
      capturedArgs.dashboardId = id;
      return {};
    };
    managerService.setHrTarget = async (payload) => {
      capturedArgs.targetPayload = payload;
      return {};
    };
    managerService.getTargetHistory = async (opts) => {
      capturedArgs.historyOpts = opts;
      return [];
    };
    managerService.getHrJobPosts = async (hrId, opts) => {
      capturedArgs.jobsOpts = { hrId, opts };
      return [];
    };

    const mockRes = () => ({
      status() {
        return this;
      },
      json() {
        return this;
      },
    });
    const mgrReqBase = { user: { id: String(userId), role: ROLES.MANAGER } };

    await managerController.getManagerPortalDashboard(
      { ...mgrReqBase, params: { id: "HSMG-OTHER" }, query: { managerId: "HSMG-OTHER" } },
      mockRes(),
      () => {}
    );
    assert.equal(capturedArgs.dashboardId, String(userId));

    await managerController.setHrTarget(
      { ...mgrReqBase, body: { recruiterId: "r1", managerId: "other", targetApplications: 5, month: "Dec" } },
      mockRes(),
      () => {}
    );
    assert.equal(capturedArgs.targetPayload.managerId, String(userId));
    assert.equal(capturedArgs.targetPayload.enforceOwnership, true);

    await managerController.getTargetHistory(
      { ...mgrReqBase, query: { managerId: "HSMG-OTHER", limit: "10" } },
      mockRes(),
      () => {}
    );
    assert.equal(capturedArgs.historyOpts.managerId, String(userId));

    await managerController.getHrJobPosts(
      { ...mgrReqBase, params: { hrId: "HS-HR-1" } },
      mockRes(),
      () => {}
    );
    assert.equal(capturedArgs.jobsOpts.opts.managerUserId, String(userId));
  } finally {
    Manager.findById = origManagerFindById;
    Manager.findOne = origManagerFindOne;
    Recruiter.findById = origRecruiterFindById;
    Recruiter.findOne = origRecruiterFindOne;
    Target.find = origTargetFind;
    managerService.getManagerPortalDashboard = origGetPortal;
    managerService.setHrTarget = origSetTarget;
    managerService.getTargetHistory = origGetHistory;
    managerService.getHrJobPosts = origGetJobs;
  }
});
