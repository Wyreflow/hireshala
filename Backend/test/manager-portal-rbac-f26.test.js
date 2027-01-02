import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import express from "express";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.REDIS_ENABLED = "false";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-f26";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  namedExports: {},
});

const { default: app } = await import("../src/app.js");
const { default: managerRoutes } = await import(
  "../src/modules/admin/hrmanager-management/routes/manager.routes.js"
);
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);
const { default: ROLES } = await import("../src/constants/roles.constant.js");
const { generateAccessToken } = await import("../src/utils/jwt.util.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Session } = await import("../src/modules/admin/settings/models/session.model.js");
const { default: SubAdminProfile } = await import(
  "../src/modules/admin/access-management/models/adminProfile.model.js"
);
const { default: Manager } = await import(
  "../src/modules/admin/hrmanager-management/models/manager.model.js"
);
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Target } = await import(
  "../src/modules/admin/hrmanager-management/models/target.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Application } = await import("../src/modules/application/models/application.model.js");

const dispatch = (expressApp, method, url, headers = {}, body = {}) =>
  new Promise((resolve, reject) => {
    const req = new EventEmitter();
    Object.assign(req, {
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
      socket: { remoteAddress: "127.0.0.1" },
      connection: { remoteAddress: "127.0.0.1" },
      get(name) {
        return this.headers[name.toLowerCase()];
      },
      header(name) {
        return this.headers[name.toLowerCase()];
      },
    });

    const res = new EventEmitter();
    const resHeaders = {};
    let settled = false;
    const finish = (statusCode, parsedBody) => {
      if (settled) return;
      settled = true;
      res.writableEnded = true;
      res.emit("finish");
      resolve({ status: statusCode, body: parsedBody });
    };

    Object.assign(res, {
      statusCode: 200,
      headersSent: false,
      writableEnded: false,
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
      get(k) {
        return resHeaders[k.toLowerCase()];
      },
      set(k, v) {
        if (typeof k === "string") {
          resHeaders[k.toLowerCase()] = v;
        }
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
    });

    expressApp.handle(req, res, (err) => {
      if (err) return reject(err);
      if (!settled) finish(res.statusCode, null);
    });
  });

const standaloneApp = express();
standaloneApp.use(express.json());
standaloneApp.use("/api/v1/admin/managers", managerRoutes);
standaloneApp.use(errorHandler);

const MOUNT_PREFIXES = [
  "/api/admin/managers",
  "/api/v1/admin/managers",
  "/api/v1/admin/manager-management",
  "/api/v1/admin/hrmanager-management",
];

test("F-26: sub-admin RBAC is enforced on manager portal endpoints across app.js, admin.routes.js, and standalone router", async () => {
  const origUserFindById = User.findById;
  const origSessionFindOne = Session.findOne;
  const origProfileFindOne = SubAdminProfile.findOne;
  const origManagerFind = Manager.find;
  const origManagerFindById = Manager.findById;
  const origManagerFindOne = Manager.findOne;
  const origRecruiterFind = Recruiter.find;
  const origRecruiterFindById = Recruiter.findById;
  const origRecruiterFindOne = Recruiter.findOne;
  const origTargetFind = Target.find;
  const origTargetFindOne = Target.findOne;
  const origTargetCreate = Target.create;
  const origJobFind = Job.find;
  const origJobFindOne = Job.findOne;
  const origInternFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  const ids = {
    admin: new mongoose.Types.ObjectId(),
    subNoPerm: new mongoose.Types.ObjectId(),
    subDisabled: new mongoose.Types.ObjectId(),
    subExpired: new mongoose.Types.ObjectId(),
    subViewOnly: new mongoose.Types.ObjectId(),
    subViewAndCreate: new mongoose.Types.ObjectId(),
    manager: new mongoose.Types.ObjectId(),
    candidate: new mongoose.Types.ObjectId(),
    session: new mongoose.Types.ObjectId(),
    managerProfile: new mongoose.Types.ObjectId(),
    recruiter: new mongoose.Types.ObjectId(),
    job: new mongoose.Types.ObjectId(),
  };

  const usersById = new Map([
    [String(ids.admin), { _id: ids.admin, email: "admin@hireshala.com", role: ROLES.ADMIN, isActive: true }],
    [String(ids.subNoPerm), { _id: ids.subNoPerm, email: "sub-noperm@hireshala.com", role: ROLES.SUB_ADMIN, isActive: true }],
    [String(ids.subDisabled), { _id: ids.subDisabled, email: "sub-disabled@hireshala.com", role: ROLES.SUB_ADMIN, isActive: true }],
    [String(ids.subExpired), { _id: ids.subExpired, email: "sub-expired@hireshala.com", role: ROLES.SUB_ADMIN, isActive: true }],
    [String(ids.subViewOnly), { _id: ids.subViewOnly, email: "sub-view@hireshala.com", role: ROLES.SUB_ADMIN, isActive: true }],
    [String(ids.subViewAndCreate), { _id: ids.subViewAndCreate, email: "sub-create@hireshala.com", role: ROLES.SUB_ADMIN, isActive: true }],
    [String(ids.manager), { _id: ids.manager, email: "mgr@hireshala.com", role: ROLES.MANAGER, isActive: true }],
    [String(ids.candidate), { _id: ids.candidate, email: "cand@hireshala.com", role: ROLES.CANDIDATE, isActive: true }],
  ]);

  const profilesByUserId = new Map([
    [
      String(ids.subNoPerm),
      {
        isActive: true,
        expiryDate: new Date("2099-01-01T00:00:00.000Z"),
        permissions: [{ module: "dashboard", actions: ["view"] }],
      },
    ],
    [
      String(ids.subDisabled),
      {
        isActive: false,
        expiryDate: new Date("2099-01-01T00:00:00.000Z"),
        permissions: [{ module: "manager-management", actions: ["view", "create", "edit", "delete"] }],
      },
    ],
    [
      String(ids.subExpired),
      {
        isActive: true,
        expiryDate: new Date("2020-01-01T00:00:00.000Z"),
        permissions: [{ module: "manager-management", actions: ["view", "create", "edit", "delete"] }],
      },
    ],
    [
      String(ids.subViewOnly),
      {
        isActive: true,
        expiryDate: new Date("2099-01-01T00:00:00.000Z"),
        permissions: [{ module: "manager-management", actions: ["view"] }],
      },
    ],
    [
      String(ids.subViewAndCreate),
      {
        isActive: true,
        expiryDate: new Date("2099-01-01T00:00:00.000Z"),
        permissions: [{ module: "manager-management", actions: ["view", "create"] }],
      },
    ],
  ]);

  const mgrDoc = {
    _id: ids.managerProfile,
    userId: ids.manager,
    managerID: "HSMG-001",
    fullName: "Vikram Manager",
    mobileNumber: "9876543210",
  };

  const tokens = {
    admin: generateAccessToken(usersById.get(String(ids.admin)), ids.session),
    subNoPerm: generateAccessToken(usersById.get(String(ids.subNoPerm)), ids.session),
    subDisabled: generateAccessToken(usersById.get(String(ids.subDisabled)), ids.session),
    subExpired: generateAccessToken(usersById.get(String(ids.subExpired)), ids.session),
    subViewOnly: generateAccessToken(usersById.get(String(ids.subViewOnly)), ids.session),
    subViewAndCreate: generateAccessToken(usersById.get(String(ids.subViewAndCreate)), ids.session),
    manager: generateAccessToken(usersById.get(String(ids.manager))),
    candidate: generateAccessToken(usersById.get(String(ids.candidate))),
  };

  try {
    User.findById = (id) => ({ select: async () => usersById.get(String(id)) || null });
    Session.findOne = async () => ({
      _id: ids.session,
      isActive: true,
      lastActivityAt: new Date(),
      save: async () => {},
    });
    SubAdminProfile.findOne = ({ user }) => ({
      select: () => ({
        lean: async () => profilesByUserId.get(String(user)) || null,
      }),
    });

    Manager.find = () => ({
      populate: () => ({ sort: () => ({ lean: async () => [] }) }),
    });
    Manager.findById = () => ({ populate: async () => mgrDoc });
    Manager.findOne = () => ({
      populate: () => Promise.resolve(mgrDoc),
      sort: async () => mgrDoc,
      then: (cb) => Promise.resolve(mgrDoc).then(cb),
    });
    Recruiter.find = () => ({
      select: () => ({
        lean: async () => [
          {
            _id: ids.recruiter,
            manager: ids.managerProfile,
            managedHiringHrId: "HS-HR-1",
            firstName: "A",
            lastName: "B",
          },
        ],
      }),
    });
    Recruiter.findById = async () => ({
      _id: ids.recruiter,
      manager: ids.managerProfile,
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
    Job.findOne = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => ({
            _id: ids.job,
            title: "Backend Engineer",
            recruiterId: { _id: ids.recruiter, manager: ids.managerProfile },
          }),
        }),
      }),
    });
    Internship.find = () => ({
      select: () => ({ lean: async () => [] }),
      populate: () => ({ sort: () => ({ lean: async () => [] }) }),
    });
    Application.aggregate = async () => [];

    const targetPayload = {
      recruiterId: String(ids.recruiter),
      targetApplications: 25,
      month: "December 2026",
    };

    const portalRequestsFor = (prefix) => [
      ["GET", `${prefix}/portal-dashboard`],
      ["POST", `${prefix}/targets`, targetPayload],
      ["GET", `${prefix}/targets/history`],
      ["GET", `${prefix}/hr-accounts/${ids.recruiter}/jobs`],
      ["GET", `${prefix}/${ids.managerProfile}/portal-dashboard`],
      ["GET", `${prefix}/opportunities/job/${ids.job}`],
    ];

    // 1. Sub-admins without manager-management permission, disabled, or expired are rejected (403)
    //    across all mounts (/api/admin/managers, /api/v1/admin/*) and standalone router.
    for (const prefix of MOUNT_PREFIXES) {
      for (const [method, path, body] of portalRequestsFor(prefix)) {
        assert.equal(
          (await dispatch(app, method, path)).status,
          401,
          `unauthenticated ${method} ${path} should return 401`
        );
        assert.equal(
          (await dispatch(app, method, path, { authorization: `Bearer ${tokens.candidate}` }, body)).status,
          403,
          `candidate ${method} ${path} should return 403`
        );
        assert.equal(
          (await dispatch(app, method, path, { authorization: `Bearer ${tokens.subNoPerm}` }, body)).status,
          403,
          `subadmin without manager-management ${method} ${path} should return 403`
        );
        assert.equal(
          (await dispatch(app, method, path, { authorization: `Bearer ${tokens.subDisabled}` }, body)).status,
          403,
          `disabled subadmin ${method} ${path} should return 403`
        );
        assert.equal(
          (await dispatch(app, method, path, { authorization: `Bearer ${tokens.subExpired}` }, body)).status,
          403,
          `expired subadmin ${method} ${path} should return 403`
        );
      }
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/stats`, { authorization: `Bearer ${tokens.subNoPerm}` })).status,
        403,
        `subadmin without manager-management GET ${prefix}/stats should return 403`
      );
    }

    // Standalone router enforcement
    for (const [method, path, body] of portalRequestsFor("/api/v1/admin/managers")) {
      assert.equal(
        (await dispatch(standaloneApp, method, path, { authorization: `Bearer ${tokens.subNoPerm}` }, body)).status,
        403
      );
    }

    // 2. View-only sub-admin can read portal endpoints (200), but cannot POST /targets (403)
    for (const prefix of ["/api/admin/managers", "/api/v1/admin/managers"]) {
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/portal-dashboard`, { authorization: `Bearer ${tokens.subViewOnly}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/targets/history`, { authorization: `Bearer ${tokens.subViewOnly}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/hr-accounts/${ids.recruiter}/jobs`, { authorization: `Bearer ${tokens.subViewOnly}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/${ids.managerProfile}/portal-dashboard`, { authorization: `Bearer ${tokens.subViewOnly}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/opportunities/job/${ids.job}`, { authorization: `Bearer ${tokens.subViewOnly}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "POST", `${prefix}/targets`, { authorization: `Bearer ${tokens.subViewOnly}` }, targetPayload)).status,
        403
      );

      // 3. Sub-admin with view + create can POST /targets (201)
      assert.equal(
        (await dispatch(app, "POST", `${prefix}/targets`, { authorization: `Bearer ${tokens.subViewAndCreate}` }, targetPayload)).status,
        201
      );

      // 4. Manager keeps portal access on both /api/admin/managers and /api/v1/admin/managers,
      //    and remains blocked on admin-only routes.
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/portal-dashboard`, { authorization: `Bearer ${tokens.manager}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "POST", `${prefix}/targets`, { authorization: `Bearer ${tokens.manager}` }, targetPayload)).status,
        201
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/targets/history`, { authorization: `Bearer ${tokens.manager}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/hr-accounts/${ids.recruiter}/jobs`, { authorization: `Bearer ${tokens.manager}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/${ids.managerProfile}/portal-dashboard`, { authorization: `Bearer ${tokens.manager}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/opportunities/job/${ids.job}`, { authorization: `Bearer ${tokens.manager}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/stats`, { authorization: `Bearer ${tokens.manager}` })).status,
        403
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}`, { authorization: `Bearer ${tokens.manager}` })).status,
        403
      );

      // 5. Full admin keeps full access across /api/admin/managers and /api/v1/admin/managers
      assert.equal(
        (await dispatch(app, "GET", `${prefix}/portal-dashboard`, { authorization: `Bearer ${tokens.admin}` })).status,
        200
      );
      assert.equal(
        (await dispatch(app, "POST", `${prefix}/targets`, { authorization: `Bearer ${tokens.admin}` }, targetPayload)).status,
        201
      );
      assert.equal(
        (await dispatch(app, "GET", `${prefix}`, { authorization: `Bearer ${tokens.admin}` })).status,
        200
      );
    }
  } finally {
    User.findById = origUserFindById;
    Session.findOne = origSessionFindOne;
    SubAdminProfile.findOne = origProfileFindOne;
    Manager.find = origManagerFind;
    Manager.findById = origManagerFindById;
    Manager.findOne = origManagerFindOne;
    Recruiter.find = origRecruiterFind;
    Recruiter.findById = origRecruiterFindById;
    Recruiter.findOne = origRecruiterFindOne;
    Target.find = origTargetFind;
    Target.findOne = origTargetFindOne;
    Target.create = origTargetCreate;
    Job.find = origJobFind;
    Job.findOne = origJobFindOne;
    Internship.find = origInternFind;
    Application.aggregate = origAppAggregate;
  }
});
