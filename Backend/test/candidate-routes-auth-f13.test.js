import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f13-candidate";

const usersById = new Map([
  ["user-candidate", { _id: "user-candidate", email: "cand@hireshala.com", role: "candidate", isActive: true }],
  ["user-student", { _id: "user-student", email: "stu@hireshala.com", role: "student", isActive: true }],
  ["user-recruiter", { _id: "user-recruiter", email: "rec@hireshala.com", role: "recruiter", isActive: true }],
  ["user-admin", { _id: "user-admin", email: "adm@hireshala.com", role: "admin", isActive: true }],
]);

let controllerCalls = 0;

mock.module("../src/modules/auth/models/user.model.js", {
  defaultExport: {
    findById(id) {
      return {
        select: async () => usersById.get(String(id)) || null,
      };
    },
  },
});

mock.module("../src/modules/admin/settings/models/session.model.js", {
  defaultExport: {
    findOne: async () => ({ _id: "sess-1", isActive: true, save: async () => {} }),
  },
});

mock.module("../src/modules/admin/recruiter-management/services/recruiter-access.service.js", {
  namedExports: {
    getAccessBlockMessage: () => null,
    verifyRecruiterPortalExpiry: async () => {},
  },
});

mock.module("../src/middlewares/rateLimiter.middleware.js", {
  namedExports: {
    signupRateLimiter: (_req, _res, next) => next(),
    uploadRateLimiter: (_req, _res, next) => next(),
    loginRateLimiter: (_req, _res, next) => next(),
    otpSendRateLimiter: (_req, _res, next) => next(),
    otpVerifyRateLimiter: (_req, _res, next) => next(),
    passwordResetRateLimiter: (_req, _res, next) => next(),
    refreshTokenRateLimiter: (_req, _res, next) => next(),
    credentialMutationRateLimiter: (_req, _res, next) => next(),
    recruiterEnquiryRateLimiter: (_req, _res, next) => next(),
  },
});

const okHandler = (status = 200) => (req, res) => {
  controllerCalls += 1;
  return res.status(status).json({
    success: true,
    section: req.params.section || null,
    role: req.user?.role || null,
  });
};

mock.module("../src/modules/candidate/controllers/candidate.controller.js", {
  defaultExport: {
    signupCandidate: okHandler(201),
    getProfile: okHandler(200),
    updateSection: okHandler(200),
    updateSkills: okHandler(200),
    getResume: okHandler(200),
    updateResume: okHandler(200),
    deleteResume: okHandler(200),
    getDashboard: okHandler(200),
    lookupPincode: okHandler(200),
  },
});

const { default: candidateRouter } = await import(
  "../src/modules/candidate/routes/candidate.routes.js"
);
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);

const app = express();
app.use(express.json());
app.use("/api/v1/candidate", candidateRouter);
app.use(errorHandler);

const makeToken = (userId, role, extra = {}) =>
  jwt.sign({ id: userId, role, ...extra }, process.env.JWT_SECRET, { expiresIn: "1h" });

const protectedProfileRoutes = [
  { method: "get", path: "/api/v1/candidate/profile" },
  {
    method: "patch",
    path: "/api/v1/candidate/profile/personal",
    body: { firstName: "Aman", lastName: "Mishra" },
  },
  {
    method: "patch",
    path: "/api/v1/candidate/profile/academics",
    body: { higherEducation: { collegeName: "ABC University" } },
  },
  {
    method: "patch",
    path: "/api/v1/candidate/profile/experience",
    body: { hasExperience: false },
  },
  {
    method: "patch",
    path: "/api/v1/candidate/profile/preferences",
    body: {
      preferredJobTypes: ["Full Time"],
      preferredLocations: ["Noida"],
      preferredRoles: ["Backend"],
      workMode: "Remote",
    },
  },
  {
    method: "patch",
    path: "/api/v1/candidate/profile/skills",
    body: { skills: ["Node.js"] },
  },
  { method: "get", path: "/api/v1/candidate/profile/resume" },
  {
    method: "post",
    path: "/api/v1/candidate/profile/resume",
    body: { resumeUrl: "https://drive.google.com/file/d/abc/view" },
  },
  { method: "delete", path: "/api/v1/candidate/profile/resume" },
];

test("F-13: unauthenticated requests to protected /profile* routes receive 401", async () => {
  controllerCalls = 0;
  for (const route of protectedProfileRoutes) {
    const req = request(app)[route.method](route.path);
    if (route.body) req.send(route.body);
    const res = await req;
    assert.equal(res.status, 401, `${route.method.toUpperCase()} ${route.path} should return 401`);
  }
  assert.equal(controllerCalls, 0);
});

test("F-13: authenticated recruiter and admin requests receive 403 on candidate-only /profile* routes", async () => {
  const recruiterToken = makeToken("user-recruiter", "recruiter");
  const adminToken = makeToken("user-admin", "admin", { sessionId: "sess-1" });

  for (const [label, token] of [
    ["recruiter", recruiterToken],
    ["admin", adminToken],
  ]) {
    controllerCalls = 0;
    for (const route of protectedProfileRoutes) {
      const req = request(app)[route.method](route.path).set("Authorization", `Bearer ${token}`);
      if (route.body) req.send(route.body);
      const res = await req;
      assert.equal(
        res.status,
        403,
        `${label} on ${route.method.toUpperCase()} ${route.path} should return 403`,
      );
    }
    assert.equal(controllerCalls, 0, `${label} should never reach candidate controllers`);
  }
});

test("F-13: authenticated candidate and student requests retain access to /profile* routes", async () => {
  const candidateToken = makeToken("user-candidate", "candidate");
  const studentToken = makeToken("user-student", "student");

  for (const [label, token] of [
    ["candidate", candidateToken],
    ["student", studentToken],
  ]) {
    controllerCalls = 0;
    for (const route of protectedProfileRoutes) {
      const req = request(app)[route.method](route.path).set("Authorization", `Bearer ${token}`);
      if (route.body) req.send(route.body);
      const res = await req;
      assert.equal(
        res.status,
        200,
        `${label} on ${route.method.toUpperCase()} ${route.path} should return 200`,
      );
    }
    assert.equal(controllerCalls, protectedProfileRoutes.length);
  }
});

test("F-13: public POST /signup works without authentication and /pincode remains accessible to authenticated users", async () => {
  controllerCalls = 0;
  const signupRes = await request(app)
    .post("/api/v1/candidate/signup")
    .send({
      firstName: "Aman",
      lastName: "Mishra",
      email: "aman.mishra@example.com",
      password: "Password@123",
      confirmPassword: "Password@123",
    });
  assert.equal(signupRes.status, 201);

  const recruiterToken = makeToken("user-recruiter", "recruiter");
  const pincodeRes = await request(app)
    .get("/api/v1/candidate/pincode/201301")
    .set("Authorization", `Bearer ${recruiterToken}`);
  assert.equal(pincodeRes.status, 200);
  assert.equal(controllerCalls, 2);
});
