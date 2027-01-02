import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { ACCESS_MODULES, DEFAULT_ADMIN_ROLES } = await import("../src/modules/admin/access-management/services/access-management.service.js");
const {
  assertSubAdminAccessState,
  assertSubAdminPermission,
} = await import("../src/modules/admin/access-management/services/access-management.service.js");
const { requireAccessPermission } = await import("../src/middlewares/sub-admin-access.middleware.js");
const { adminMiddleware } = await import("../src/middlewares/admin.middleware.js");
const {
  createSubAdminSchema,
  updateSubAdminSchema,
} = await import("../src/modules/admin/access-management/validations/access-management.validation.js");
const { default: accessManagementRouter } = await import("../src/modules/admin/access-management/index.js");
const { default: adminRouter } = await import("../src/modules/admin/index.js");

test("access-management exposes all guarded UI permission modules", () => {
  assert.deepEqual(DEFAULT_ADMIN_ROLES, [
    "Operations Admin", "Recruiter Admin", "Candidate Support Admin",
    "Finance Admin", "Program Admin", "Compliance Admin", "Technical Admin",
  ]);
  assert.ok(ACCESS_MODULES.length >= 22);
  const keys = ACCESS_MODULES.map(({ key }) => key);
  ["audit-logs", "reports", "support-management", "interview-management", "industry-partner-management", "subscription-management", "manager-management", "total-vacancies"]
    .forEach((key) => assert.ok(keys.includes(key), `missing ${key}`));
  assert.ok(ACCESS_MODULES.every(({ actions }) =>
    JSON.stringify(actions) === JSON.stringify(["view", "create", "edit", "delete"])
  ));
});

test("sub-admin create payload validates roles and module permissions", () => {
  const parsed = createSubAdminSchema.safeParse({
    fullName: "Asha Sharma",
    email: "asha@example.com",
    password: "secure-password",
    confirmPassword: "secure-password",
    roleId: "507f1f77bcf86cd799439011",
    permissions: [{ module: "dashboard", actions: ["view", "edit"] }],
  });
  assert.ok(parsed.success);

  const mismatchedPasswords = createSubAdminSchema.safeParse({ ...parsed.data, confirmPassword: "other-password" });
  assert.equal(mismatchedPasswords.success, false);
});

test("createSubAdminSchema accepts today and future expiryDate and rejects past or invalid dates", () => {
  const pad = (n) => String(n).padStart(2, "0");
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const todayEndOfDayIso = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  ).toISOString();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
  const yesterdayEndOfDayIso = new Date(
    yesterday.getFullYear(),
    yesterday.getMonth(),
    yesterday.getDate(),
    23,
    59,
    59,
    999
  ).toISOString();
  const future = new Date(now.getFullYear() + 1, 0, 15);
  const futureStr = `${future.getFullYear()}-01-15`;

  const basePayload = {
    fullName: "Asha Sharma",
    email: "asha@example.com",
    password: "secure-password",
    confirmPassword: "secure-password",
    roleId: "507f1f77bcf86cd799439011",
  };

  assert.equal(
    createSubAdminSchema.safeParse({ ...basePayload, expiryDate: todayStr }).success,
    true
  );
  assert.equal(
    createSubAdminSchema.safeParse({ ...basePayload, expiryDate: todayEndOfDayIso }).success,
    true
  );
  assert.equal(
    createSubAdminSchema.safeParse({ ...basePayload, expiryDate: futureStr }).success,
    true
  );

  const pastDateOnly = createSubAdminSchema.safeParse({
    ...basePayload,
    expiryDate: yesterdayStr,
  });
  assert.equal(pastDateOnly.success, false);
  assert.equal(
    pastDateOnly.error.issues[0].message,
    "Expiry date cannot be earlier than the current date."
  );

  const pastIso = createSubAdminSchema.safeParse({
    ...basePayload,
    expiryDate: yesterdayEndOfDayIso,
  });
  assert.equal(pastIso.success, false);

  const invalidRollover = createSubAdminSchema.safeParse({
    ...basePayload,
    expiryDate: "2026-02-30",
  });
  assert.equal(invalidRollover.success, false);
});

test("sub-admin create and update payloads preserve the canExportCsv permission", () => {
  const created = createSubAdminSchema.safeParse({
    fullName: "Asha Sharma",
    email: "asha@example.com",
    password: "secure-password",
    confirmPassword: "secure-password",
    roleId: "507f1f77bcf86cd799439011",
    canExportCsv: true,
  });
  assert.ok(created.success);
  assert.equal(created.data.canExportCsv, true);

  const updated = updateSubAdminSchema.safeParse({ canExportCsv: false });
  assert.ok(updated.success);
  assert.equal(updated.data.canExportCsv, false);
});

test("admin middleware maps access-management to the roles-and-permissions module", async () => {
  const req = {
    user: { role: "subadmin" },
    baseUrl: "/api/v1/admin/access-management",
    method: "GET",
    subAdminProfile: {
      isActive: true,
      expiryDate: new Date("2099-01-01"),
      permissions: [{ module: "roles-and-permissions", actions: ["view"] }],
    },
  };

  await new Promise((resolve, reject) => {
    adminMiddleware(req, {}, (err) => {
      try {
        assert.equal(err, undefined);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
});

test("admin middleware maps sidebar section routers to their permission modules", async () => {
  const cases = [
    ["/api/v1/managed-hiring", "recruiter-account-management"],
    // Path-scoped router.use keeps the scoped segment in req.baseUrl.
    ["/api/v1/admin/recruiter-management/managed-hr", "recruiter-account-management"],
    ["/api/v1/college-enquiries", "premium-internship-program"],
    ["/api/v1/admin/internship-profiles", "internship-profiles"],
    ["/api/v1/admin/launchpad-profiles", "launchpad-profiles"],
    ["/api/v1/admin/premium-opportunities", "premium-opportunities"],
    ["/api/v1/admin/student-accounts", "student-account-status"],
    ["/api/v1/admin/student-management", "student-account-status"],
    ["/api/v1/admin/user-management", "student-account-status"],
  ];

  for (const [baseUrl, module] of cases) {
    const req = {
      user: { role: "subadmin" },
      baseUrl,
      method: "GET",
      subAdminProfile: {
        isActive: true,
        expiryDate: new Date("2099-01-01"),
        permissions: [{ module, actions: ["view"] }],
      },
    };
    await new Promise((resolve, reject) => {
      adminMiddleware(req, {}, (err) => {
        try {
          assert.equal(err, undefined, `${baseUrl} should map to ${module}`);
          resolve();
        } catch (e) {
          reject(e);
        }
      });
    });
  }
});

test("company admin middleware lets sub-admins with the partner module through", async () => {
  const { adminMiddleware: companyAdminMiddleware } = await import(
    "../src/modules/company/permissions/company.permissions.js"
  );
  const profile = {
    isActive: true,
    expiryDate: new Date("2099-01-01"),
    permissions: [{ module: "industry-partner-management", actions: ["view"] }],
  };

  await new Promise((resolve, reject) => {
    companyAdminMiddleware(
      { user: { role: "subadmin" }, method: "GET", subAdminProfile: profile },
      {},
      (err) => {
        try {
          assert.equal(err, undefined);
          resolve();
        } catch (e) {
          reject(e);
        }
      }
    );
  });

  await new Promise((resolve, reject) => {
    companyAdminMiddleware(
      {
        user: { role: "subadmin" },
        method: "GET",
        subAdminProfile: { ...profile, permissions: [] },
      },
      {},
      (err) => {
        try {
          assert.equal(err?.statusCode, 403);
          resolve();
        } catch (e) {
          reject(e);
        }
      }
    );
  });

  // Non-admin, non-sub-admin roles keep the legacy rejection.
  await new Promise((resolve, reject) => {
    companyAdminMiddleware({ user: { role: "recruiter" }, method: "GET" }, {}, (err) => {
      try {
        assert.equal(err?.message, "Only admin can perform this action.");
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
});

test("sub-admin update payload accepts a status-only hold or activate request", () => {
  const parsed = updateSubAdminSchema.safeParse({ isActive: false });
  assert.ok(parsed.success);
  assert.equal(parsed.data.isActive, false);
});

test("sub-admin authorization rejects inactive and expired accounts", () => {
  assert.throws(
    () => assertSubAdminAccessState({ isActive: false, permissions: [] }),
    { statusCode: 403, message: "Sub-admin account is inactive" },
  );
  assert.throws(
    () => assertSubAdminAccessState({ isActive: true, expiryDate: new Date("2020-01-01"), permissions: [] }),
    { statusCode: 403, message: "Sub-admin account has expired" },
  );
});

test("sub-admin authorization allows granted permissions and rejects missing or invalid ones", () => {
  const profile = {
    isActive: true,
    expiryDate: new Date("2099-01-01"),
    permissions: [{ module: "dashboard", actions: ["view"] }],
  };
  assert.equal(assertSubAdminPermission(profile, "dashboard", "view"), profile);
  assert.throws(
    () => assertSubAdminPermission(profile, "dashboard", "delete"),
    { statusCode: 403, message: "You do not have permission to perform this action" },
  );
  assert.throws(
    () => assertSubAdminPermission(profile, "unknown-module", "view"),
    { statusCode: 400, message: "Unsupported permission module: unknown-module" },
  );
  assert.throws(
    () => assertSubAdminPermission(profile, "dashboard", "approve"),
    { statusCode: 400, message: "Unsupported permission action: approve" },
  );
});

test("legacy industry-partners grants satisfy industry-partner-management checks", () => {
  const profile = {
    isActive: true,
    expiryDate: new Date("2099-01-01"),
    permissions: [{ module: "industry-partners", actions: ["view"] }],
  };
  assert.equal(
    assertSubAdminPermission(profile, "industry-partner-management", "view"),
    profile
  );
});

test("sub-admin update payload requires a matching confirmation when changing password", () => {
  const parsed = updateSubAdminSchema.safeParse({
    password: "new-secure-password",
    confirmPassword: "different-password",
  });
  assert.equal(parsed.success, false);
});

test("permission middleware returns 403 when a sub-admin permission is absent", async () => {
  const req = {
    user: { role: "subadmin" },
    subAdminProfile: {
      isActive: true,
      expiryDate: new Date("2099-01-01"),
      permissions: [{ module: "dashboard", actions: ["view"] }],
    },
  };

  await new Promise((resolve, reject) => {
    requireAccessPermission("dashboard", "view")(req, {}, (err) => {
      try {
        assert.equal(err, undefined);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });

  await new Promise((resolve, reject) => {
    requireAccessPermission("dashboard", "delete")(req, {}, (err) => {
      try {
        assert.equal(err?.statusCode, 403);
        assert.equal(err?.message, "You do not have permission to perform this action");
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
});

test("managed-HR admin routes require authentication", async () => {
  const app = express();
  app.use("/api/v1/admin", adminRouter);
  app.use((err, _req, res, _next) =>
    res.status(err.statusCode || 500).json({ message: err.message })
  );

  const res = await request(app).get(
    "/api/v1/admin/recruiter-management/managed-hr/accounts"
  );
  assert.equal(res.status, 401);
});

test("college-enquiry admin routes require authentication", async () => {
  const { default: collegeEnquiryRouter } = await import(
    "../src/modules/college-enquiry/index.js"
  );
  const app = express();
  app.use("/api/v1/college-enquiries", collegeEnquiryRouter);
  app.use((err, _req, res, _next) =>
    res.status(err.statusCode || 500).json({ message: err.message })
  );

  const listRes = await request(app).get("/api/v1/college-enquiries");
  assert.equal(listRes.status, 401);

  const patchRes = await request(app)
    .patch("/api/v1/college-enquiries/507f1f77bcf86cd799439011")
    .send({ status: "CONTACTED" });
  assert.equal(patchRes.status, 401);
});

test("access-management router contains the add, list, view, update, status and delete flow", () => {
  const routeSignatures = accessManagementRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => `${Object.keys(layer.route.methods).sort().join(",")} ${layer.route.path}`);

  assert.deepEqual(routeSignatures, [
    "get /modules",
    "get /stats",
    "get,post /roles",
    "delete,patch /roles/:roleId",
    "get,post /sub-admins",
    "get /sub-admins/export",
    "delete,get,patch /sub-admins/:subAdminId",
    "patch /sub-admins/:subAdminId/status",
  ]);

  const matchesAccessRoute = adminRouter.stack.some(
    (layer) => layer.route?.path === "/access-management" || layer.matchers?.[0]?.("/access-management"),
  );
  assert.ok(matchesAccessRoute);
});

test("selected-students permission is decoupled from job-posted-list", () => {
  const selectedStudentsOnly = {
    isActive: true,
    status: "active",
    permissions: [{ module: "selected-students", actions: ["view"] }],
  };
  const jobPostedOnly = {
    isActive: true,
    status: "active",
    permissions: [{ module: "job-posted-list", actions: ["view", "edit"] }],
  };

  assert.doesNotThrow(() =>
    assertSubAdminPermission(selectedStudentsOnly, "selected-students", "view"),
  );
  assert.throws(
    () => assertSubAdminPermission(selectedStudentsOnly, "job-posted-list", "view"),
    (err) => err?.statusCode === 403,
  );
  assert.throws(
    () => assertSubAdminPermission(jobPostedOnly, "selected-students", "view"),
    (err) => err?.statusCode === 403,
  );
  assert.doesNotThrow(() =>
    assertSubAdminPermission(jobPostedOnly, "job-posted-list", "view"),
  );
});
