import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f09";

const state = {
  usersById: new Map([
    ["admin-1", { _id: "admin-1", email: "admin@hireshala.com", role: "admin", isActive: true }],
    ["sub-export-yes", { _id: "sub-export-yes", email: "subyes@hireshala.com", role: "subadmin", isActive: true }],
    ["sub-export-no", { _id: "sub-export-no", email: "subno@hireshala.com", role: "subadmin", isActive: true }],
    ["sub-no-module", { _id: "sub-no-module", email: "subnomod@hireshala.com", role: "subadmin", isActive: true }],
    ["candidate-1", { _id: "candidate-1", email: "student@hireshala.com", role: "candidate", isActive: true }],
  ]),
  subAdminProfiles: new Map([
    [
      "sub-export-yes",
      {
        user: "sub-export-yes",
        isActive: true,
        canExportCsv: true,
        permissions: [
          { module: "roles-and-permissions", actions: ["view"] },
          { module: "industry-partner-management", actions: ["view"] },
          { module: "dashboard", actions: ["view"] },
        ],
      },
    ],
    [
      "sub-export-no",
      {
        user: "sub-export-no",
        isActive: true,
        canExportCsv: false,
        permissions: [
          { module: "roles-and-permissions", actions: ["view"] },
          { module: "industry-partner-management", actions: ["view"] },
          { module: "dashboard", actions: ["view"] },
        ],
      },
    ],
    [
      "sub-no-module",
      {
        user: "sub-no-module",
        isActive: true,
        canExportCsv: true,
        permissions: [{ module: "career-guidance", actions: ["view"] }],
      },
    ],
  ]),
  exportedSubAdmins: [
    {
      _id: "sa-1",
      fullName: "=CMD|'/C calc'!A0",
      user: { email: "ops@hireshala.com" },
      role: { _id: "role-1", name: "Operations Admin" },
      permissions: [
        { module: "dashboard", actions: ["view"] },
        { module: "student-account-status", actions: [] },
      ],
      isActive: true,
      expiryDate: null,
    },
    {
      _id: "sa-2",
      fullName: "Expired User",
      user: { email: "exp@hireshala.com" },
      role: { _id: "role-2", name: "Finance Admin" },
      permissions: [{ module: "payment-management", actions: ["view", "edit"] }],
      isActive: true,
      expiryDate: "2020-01-01T00:00:00.000Z",
    },
  ],
  lastFindFilter: null,
};

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserById: async (id) => state.usersById.get(id) || null,
  },
});

mock.module(new URL("../src/modules/admin/settings/models/session.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async ({ _id, isActive }) =>
      _id === "session-f09" && isActive
        ? { _id, isActive: true, lastActivityAt: null, save: async () => {} }
        : null,
  },
});

mock.module(
  new URL("../src/modules/admin/access-management/repositories/access-management.repository.js", import.meta.url).href,
  {
    namedExports: {
      findProfileByUserId: async (userId) => state.subAdminProfiles.get(String(userId)) || null,
      findProfiles: async (filter) => {
        state.lastFindFilter = filter;
        return { profiles: state.exportedSubAdmins, total: state.exportedSubAdmins.length };
      },
      findRoleById: async (id) => ({ _id: id, name: "Operations Admin" }),
      findRoles: async () => [],
      countRoles: async () => 1,
      createRole: async (d) => d,
      findRoleByName: async () => null,
      countProfiles: async () => 0,
      countActiveProfiles: async () => 0,
    },
  },
);

mock.module(new URL("../src/modules/company/controllers/company.controller.js", import.meta.url).href, {
  namedExports: {
    createCompanyController: (_req, res) => res.status(200).end(),
    getMyCompanyController: (_req, res) => res.status(200).end(),
    updateMyCompanyController: (_req, res) => res.status(200).end(),
    getCompanyByIdController: (_req, res) => res.status(200).end(),
    getAllCompanyLogosController: (_req, res) => res.status(200).end(),
    getHomepageLogosController: (_req, res) => res.status(200).end(),
    updateCompanyHomepageVisibilityController: (_req, res) => res.status(200).end(),
    updateCompanyDirectoryVisibilityController: (_req, res) => res.status(200).end(),
    getWebsiteLogosController: (_req, res) => res.status(200).end(),
    createWebsiteLogoController: (_req, res) => res.status(200).end(),
    updateWebsiteLogoController: (_req, res) => res.status(200).end(),
    deleteWebsiteLogoController: (_req, res) => res.status(200).end(),
    updateWebsiteLogoVisibilityController: (_req, res) => res.status(200).end(),
    updateCompanyController: (_req, res) => res.status(200).end(),
    uploadCompanyLogoController: (_req, res) => res.status(200).end(),
    verifyCompanyController: (_req, res) => res.status(200).end(),
    deleteCompanyController: (_req, res) => res.status(200).end(),
    getDirectoryCompaniesController: (_req, res) => res.status(200).end(),
    getNotListedCompaniesController: (_req, res) => res.status(200).end(),
    promoteCompanyController: (_req, res) => res.status(200).end(),
    getAdminCompaniesController: (_req, res) => res.status(200).end(),
    getAdminCompanyByIdController: (_req, res) => res.status(200).end(),
    createAdminCompanyController: (_req, res) => res.status(200).end(),
    importCompaniesController: (_req, res) => res.status(200).end(),
    exportCompaniesController: (_req, res) => res.status(200).type("text/csv").send("Name\nAcme"),
  },
});

mock.module(new URL("../src/modules/Employer/controllers/employer.controller.js", import.meta.url).href, {
  namedExports: {
    createEmployerController: (_req, res) => res.status(200).end(),
    getEmployersController: (_req, res) => res.status(200).end(),
    getEmployerByIdController: (_req, res) => res.status(200).end(),
    updateEmployerController: (_req, res) => res.status(200).end(),
    updateEmployerStatusController: (_req, res) => res.status(200).end(),
    deleteEmployerController: (_req, res) => res.status(200).end(),
    getEmployerStatsController: (_req, res) => res.status(200).end(),
    exportEmployersCsvController: (_req, res) => res.status(200).type("text/csv").send("Company\nBeta"),
  },
});

const jwtConfig = (await import("../src/config/jwt.config.js")).default;
const { default: accessManagementRouter } = await import(
  "../src/modules/admin/access-management/routes/access-management.routes.js"
);
const { default: companyRouter } = await import("../src/modules/company/routes/company.routes.js");
const { default: employerRouter } = await import("../src/modules/Employer/routes/employer.routes.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

const app = express();
app.use(express.json());
app.use("/api/v1/admin/access-management", accessManagementRouter);
app.use("/api/v1/companies", companyRouter);
app.use("/api/v1/admin/dashboard/employers", employerRouter);
app.use(errorHandler);

const makeToken = (id) => {
  const user = state.usersById.get(id);
  return jwt.sign(
    { id: user._id, email: user.email, role: user.role, sessionId: "session-f09" },
    jwtConfig.secret,
    { expiresIn: "15m" },
  );
};

test("F-09: sub-admins CSV export enforces auth, module RBAC, and canExportCsv", async () => {
  const unauth = await request(app).get("/api/v1/admin/access-management/sub-admins/export");
  assert.equal(unauth.status, 401);

  const cand = await request(app)
    .get("/api/v1/admin/access-management/sub-admins/export")
    .set("Authorization", `Bearer ${makeToken("candidate-1")}`);
  assert.equal(cand.status, 403);

  const noModule = await request(app)
    .get("/api/v1/admin/access-management/sub-admins/export")
    .set("Authorization", `Bearer ${makeToken("sub-no-module")}`);
  assert.equal(noModule.status, 403);

  const noCsvPerm = await request(app)
    .get("/api/v1/admin/access-management/sub-admins/export")
    .set("Authorization", `Bearer ${makeToken("sub-export-no")}`);
  assert.equal(noCsvPerm.status, 403);

  const allowedSub = await request(app)
    .get("/api/v1/admin/access-management/sub-admins/export?search=ops&status=true")
    .set("Authorization", `Bearer ${makeToken("sub-export-yes")}`);
  assert.equal(allowedSub.status, 200);
  assert.match(allowedSub.headers["content-type"], /text\/csv/);
  assert.match(allowedSub.headers["content-disposition"], /sub-admin-accounts-\d{4}-\d{2}-\d{2}\.csv/);
  assert.equal(state.lastFindFilter.search, "ops");
  assert.equal(state.lastFindFilter.status, true);

  const lines = allowedSub.text.split("\n");
  assert.equal(lines[0], '"S.No","Name","Email","Role","Granted Pages","Status"');
  assert.match(lines[1], /^"1","'=CMD\|'\/C calc'!A0","ops@hireshala\.com","Operations Admin","1","Active"$/);
  assert.match(lines[2], /^"2","Expired User","exp@hireshala\.com","Finance Admin","1","Expired"$/);

  const badStatus = await request(app)
    .get("/api/v1/admin/access-management/sub-admins/export?status=invalid")
    .set("Authorization", `Bearer ${makeToken("admin-1")}`);
  assert.equal(badStatus.status, 400);
});

test("F-09: company and employer CSV exports enforce canExportCsv permission on backend", async () => {
  const deniedCompany = await request(app)
    .get("/api/v1/companies/export")
    .set("Authorization", `Bearer ${makeToken("sub-export-no")}`);
  assert.equal(deniedCompany.status, 403);

  const allowedCompany = await request(app)
    .get("/api/v1/companies/export")
    .set("Authorization", `Bearer ${makeToken("sub-export-yes")}`);
  assert.equal(allowedCompany.status, 200);

  const deniedEmployer = await request(app)
    .get("/api/v1/admin/dashboard/employers/export")
    .set("Authorization", `Bearer ${makeToken("sub-export-no")}`);
  assert.equal(deniedEmployer.status, 403);

  const allowedEmployer = await request(app)
    .get("/api/v1/admin/dashboard/employers/export")
    .set("Authorization", `Bearer ${makeToken("admin-1")}`);
  assert.equal(allowedEmployer.status, 200);

  const allowedSubEmployer = await request(app)
    .get("/api/v1/admin/dashboard/employers/export")
    .set("Authorization", `Bearer ${makeToken("sub-export-yes")}`);
  assert.equal(allowedSubEmployer.status, 200);

  const noModEmployer = await request(app)
    .get("/api/v1/admin/dashboard/employers/export")
    .set("Authorization", `Bearer ${makeToken("sub-no-module")}`);
  assert.equal(noModEmployer.status, 403);
});

test("F-09: sanitizeCsvCell neutralizes formula injection including leading whitespace and newlines while preserving legitimate values", async () => {
  const { sanitizeCsvCell, convertToCsv } = await import(
    "../src/modules/admin/reports/exporters/csv.exporter.js"
  );

  assert.equal(sanitizeCsvCell("=1+1"), "'=1+1");
  assert.equal(sanitizeCsvCell("+SUM(1,1)"), "'+SUM(1,1)");
  assert.equal(sanitizeCsvCell("-1+1"), "'-1+1");
  assert.equal(sanitizeCsvCell("@SUM(1,1)"), "'@SUM(1,1)");
  assert.equal(sanitizeCsvCell(" =1+1"), "' =1+1");
  assert.equal(sanitizeCsvCell("\n=1+1"), "'\n'=1+1");
  assert.equal(sanitizeCsvCell("\r=1+1"), "'\r'=1+1");
  assert.equal(sanitizeCsvCell("\t=1+1"), "'\t=1+1");
  assert.equal(sanitizeCsvCell("safe\n=1+1"), "safe\n'=1+1");

  // Legitimate text, Unicode, emails, commas, quotes, and benign multiline preserved
  assert.equal(sanitizeCsvCell("José 🚀 日本語"), "José 🚀 日本語");
  assert.equal(sanitizeCsvCell("user@example.com"), "user@example.com");
  assert.equal(sanitizeCsvCell("line1\nline2"), "line1\nline2");

  const csv = convertToCsv(
    [{ name: 'Alice, "Ops"', notes: " =1+1" }],
    [
      { label: "Name", value: (r) => r.name },
      { label: "Notes", value: (r) => r.notes },
    ],
  );
  assert.equal(csv, '"Name","Notes"\n"Alice, ""Ops""","\' =1+1"');
});

test("htmlToPlainText and sanitizeCsvCell handle malformed and repetitive inputs in linear time", async () => {
  const { sanitizeCsvCell } = await import(
    "../src/modules/admin/reports/exporters/csv.exporter.js"
  );
  const { htmlToPlainText } = await import(
    "../src/modules/admin/premium-opportunities/premium-opportunities.helpers.js"
  );

  assert.equal(sanitizeCsvCell("safe\n\n  =1+1"), "safe\n\n'  =1+1");
  const manyNewlines = `${"\n".repeat(30000)}safe`;
  const csvStart = performance.now();
  assert.equal(sanitizeCsvCell(`ok${manyNewlines}`), `ok${manyNewlines}`);
  assert.ok(performance.now() - csvStart < 200);

  assert.equal(
    htmlToPlainText(
      "<!-- hidden --><style>.a{}</style><p>Role &amp; Scope</p><ul><li>Build APIs</li><li>Write tests</li></ul>",
    ),
    "Role & Scope\n- Build APIs\n- Write tests",
  );

  const manyAngles = "<".repeat(50000);
  const htmlStart = performance.now();
  assert.equal(htmlToPlainText(manyAngles), manyAngles);
  assert.ok(performance.now() - htmlStart < 200);
});
