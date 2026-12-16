import test, { after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import User from "../src/modules/auth/models/user.model.js";

process.env.SKIP_DB_CONNECTION = "true";
process.env.REDIS_ENABLED = "false";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

// Mount only the admin router (not the whole app) so no background timers keep the suite alive.
const { default: adminRouter } = await import("../src/modules/admin/admin.routes.js");
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);

const app = express();
app.use(express.json());
app.use("/api/v1/admin", adminRouter);
app.use(errorHandler);

const server = app.listen(0);
await once(server, "listening");
const { port } = server.address();
const ID = "64f0c0ffee0000000000abcd";

const call = (method, path, headers = {}) =>
  fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: method === "GET" ? undefined : "{}",
  });

after(() => {
  server.close();
});

test("recruiter-management routes answer 401 without a login, not 500", async () => {
  const detail = await call("GET", `/api/v1/admin/recruiter-management/${ID}`);
  const status = await call("PATCH", `/api/v1/admin/recruiter-management/${ID}/status`);
  const stats = await call("GET", "/api/v1/admin/recruiter-management/stats");

  assert.equal(detail.status, 401);
  assert.equal(status.status, 401);
  assert.equal(stats.status, 401);
});

test("recruiter-management routes reject a malformed token with 401", async () => {
  const res = await call("PATCH", `/api/v1/admin/recruiter-management/${ID}/status`, {
    authorization: "Bearer not-a-real-token",
  });

  assert.equal(res.status, 401);
});

test("the other admin recruiter routes keep answering 401 without a login", async () => {
  assert.equal((await call("GET", "/api/v1/admin/recruiters")).status, 401);
  assert.equal((await call("GET", "/api/v1/admin/jobs")).status, 401);
});

test("F-01 regression: ?x=/managed-hr query bypass cannot bypass auth on provision-managed or plans", async () => {
  const routes = [
    ["POST", `/api/v1/admin/recruiter-management/${ID}/provision-managed`],
    ["POST", `/api/v1/admin/recruiter-management/${ID}/provision-managed?x=/managed-hr`],
    ["GET", "/api/v1/admin/recruiter-management/plans?x=/managed-hr"],
    ["GET", "/api/v1/admin/recruiter-management/stats?x=/managed-hr"],
    ["GET", "/api/v1/admin/recruiter-management/export?x=/managed-hr"],
  ];

  for (const [method, path] of routes) {
    const res = await call(method, path);
    assert.equal(res.status, 401, `${method} ${path} should return 401`);
  }
});

test("F-01 regression: non-admin JWT with ?x=/managed-hr is rejected with 403", async (t) => {
  t.mock.method(User, "findById", () => ({
    select: async () => ({
      _id: ID,
      email: "student@example.com",
      role: "candidate",
      isActive: true,
    }),
  }));

  const candidateToken = jwt.sign(
    { id: ID, role: "candidate", email: "student@example.com" },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
  const headers = { authorization: `Bearer ${candidateToken}` };

  const provisionRes = await call(
    "POST",
    `/api/v1/admin/recruiter-management/${ID}/provision-managed?x=/managed-hr`,
    headers
  );
  const plansRes = await call(
    "GET",
    "/api/v1/admin/recruiter-management/plans?x=/managed-hr",
    headers
  );
  const managedHrRes = await call(
    "GET",
    "/api/v1/admin/recruiter-management/managed-hr/accounts",
    headers
  );

  assert.equal(provisionRes.status, 403);
  assert.equal(plansRes.status, 403);
  assert.equal(managedHrRes.status, 403);
});
