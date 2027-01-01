import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  adminMiddleware,
  requireAdminModulePermission,
  requireAnyAdminModulePermission,
  viewOrEditForMethod,
  MULTI_MODULE_ALIASES,
} = await import("../src/middlewares/admin.middleware.js");
const { allowAdminOrSubAdmin } = await import(
  "../src/modules/admin/dashboard/middleware/dashboard.middleware.js"
);

const runMiddleware = (middleware, req) =>
  new Promise((resolve) => {
    middleware(req, {}, (err) => resolve(err));
  });

const makeSubAdminReq = ({ baseUrl, method = "GET", permissions = [] }) => ({
  user: { id: "sub-1", role: "subadmin" },
  baseUrl,
  method,
  headers: {},
  subAdminProfile: {
    isActive: true,
    expiryDate: new Date("2099-01-01"),
    permissions,
  },
});

test("H10: inner adminMiddleware honors every allowed module under multi-module routers", async () => {
  const cases = [
    ["/api/v1/admin/jobs", "under-review"],
    ["/api/v1/admin/jobs", "job-posted-list"],
    ["/api/v1/admin/recruiter-management", "recruiter-plan-management"],
    ["/api/v1/admin/recruiter-management", "managed-hiring-enquiry"],
    ["/api/v1/admin/recruiter-management", "recruiter-account-management"],
    ["/api/v1/admin/premium-management", "corporate-launchpad-enquiry"],
    ["/api/v1/admin/premium-management", "student-contact-us-enquiry"],
    ["/api/v1/admin/premium-management", "tpo-college-list"],
    ["/api/v1/admin/premium-management", "premium-internship-program"],
    ["/api/v1/college-enquiries", "tpo-college-list"],
  ];

  for (const [baseUrl, grantedModule] of cases) {
    const req = makeSubAdminReq({
      baseUrl,
      method: "GET",
      permissions: [{ module: grantedModule, actions: ["view"] }],
    });
    const outerModules =
      MULTI_MODULE_ALIASES[baseUrl.split("/").findLast(Boolean)];

    const outerErr = await runMiddleware(
      requireAnyAdminModulePermission(outerModules),
      req,
    );
    assert.equal(
      outerErr,
      undefined,
      `Outer middleware should allow ${grantedModule} on ${baseUrl}`,
    );

    const innerErr = await runMiddleware(adminMiddleware, req);
    assert.equal(
      innerErr,
      undefined,
      `Inner adminMiddleware should allow ${grantedModule} on ${baseUrl}`,
    );
  }
});

test("H10: inner adminMiddleware still rejects sub-admins without any allowed module", async () => {
  const bases = [
    "/api/v1/admin/jobs",
    "/api/v1/admin/recruiter-management",
    "/api/v1/admin/premium-management",
  ];

  for (const baseUrl of bases) {
    const req = makeSubAdminReq({
      baseUrl,
      method: "GET",
      permissions: [{ module: "dashboard", actions: ["view", "edit"] }],
    });
    const err = await runMiddleware(adminMiddleware, req);
    assert.equal(err?.statusCode, 403, `${baseUrl} should reject unrelated module`);
  }
});

test("H10: /dashboard and /dashboard/employers/* use consistent view/edit actions across outer and inner middlewares", async () => {
  const outerDashboard = requireAdminModulePermission(
    "dashboard",
    viewOrEditForMethod,
  );

  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
    const editCapableReq = makeSubAdminReq({
      baseUrl: "/api/v1/admin/dashboard/employers",
      method,
      permissions: [{ module: "dashboard", actions: ["view", "edit"] }],
    });

    const outerErr = await runMiddleware(outerDashboard, editCapableReq);
    assert.equal(outerErr, undefined, `Outer dashboard should allow ${method} with view+edit`);

    const innerErr = await runMiddleware(allowAdminOrSubAdmin, editCapableReq);
    assert.equal(innerErr, undefined, `Inner allowAdminOrSubAdmin should allow ${method} with view+edit`);
  }

  for (const mutatingMethod of ["POST", "PUT", "PATCH", "DELETE"]) {
    const viewOnlyReq = makeSubAdminReq({
      baseUrl: "/api/v1/admin/dashboard/employers",
      method: mutatingMethod,
      permissions: [{ module: "dashboard", actions: ["view"] }],
    });

    const outerErr = await runMiddleware(outerDashboard, viewOnlyReq);
    assert.equal(outerErr?.statusCode, 403, `Outer dashboard should reject ${mutatingMethod} for view-only`);

    const innerErr = await runMiddleware(allowAdminOrSubAdmin, viewOnlyReq);
    assert.equal(innerErr?.statusCode, 403, `Inner allowAdminOrSubAdmin should reject ${mutatingMethod} for view-only`);
  }
});
