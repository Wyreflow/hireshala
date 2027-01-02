import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-f10";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Session } = await import(
  "../src/modules/admin/settings/models/session.model.js"
);
const { ROLES } = await import("../src/constants/roles.constant.js");
const {
  escapeRegExp,
  normalizeSearchTerm,
  escapeSearchTerm,
  buildSafeRegex,
  MAX_SEARCH_LENGTH,
} = await import("../src/utils/regex.util.js");
const { findUnsafeNoSqlKey, rejectNoSqlOperators } = await import(
  "../src/middlewares/noSqlInjection.middleware.js"
);
const companyRepository = await import(
  "../src/modules/company/repositories/company.repository.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { getEmployersService, exportEmployersService } = await import(
  "../src/modules/Employer/services/employer.service.js"
);
const { default: Employer } = await import(
  "../src/modules/Employer/models/employer.model.js"
);
const { findRecruiters } = await import(
  "../src/modules/admin/recruiter-acc-status/repositories/recruiter.repository.js"
);
const { exportRecruiters } = await import(
  "../src/modules/admin/recruiter-management/repositories/recruiter-management.repository.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const { default: candidateManagementRepository } = await import(
  "../src/modules/admin/candidate-management/repositories/candidate-management.repository.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: enrollmentRepository } = await import(
  "../src/modules/admin/enrollment-management/repositories/enrollment-management.repository.js"
);
const { default: LaunchpadEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js"
);
const { default: InternshipEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js"
);
const { getPremiumOpportunitiesService } = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.service.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Interview } = await import(
  "../src/modules/interview/models/interview.model.js"
);

const signToken = (userId, role) =>
  jwt.sign(
    { id: String(userId), role, sessionId: "session-f10" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );

const stubAuthUser = (role) => {
  const userId = new mongoose.Types.ObjectId();
  const originalFindById = User.findById;
  const originalSessionFindOne = Session.findOne;
  User.findById = (id) => ({
    select: async () =>
      String(id) === String(userId)
        ? {
            _id: userId,
            role,
            email: `${role}@test.hireshala.com`,
            isActive: true,
            isDeleted: false,
          }
        : null,
  });
  Session.findOne = async ({ _id, isActive }) =>
    _id === "session-f10" && isActive
      ? { _id: "session-f10", isActive: true, lastActivityAt: null, save: async () => {} }
      : null;
  return {
    userId,
    token: signToken(userId, role),
    restore: () => {
      User.findById = originalFindById;
      Session.findOne = originalSessionFindOne;
    },
  };
};

// ---------------------------------------------------------------------------
// 1. Regex & Search Escaping Utility Tests
// ---------------------------------------------------------------------------

test("F-10: regex.util escapes metacharacters, handles punctuation, bounds length, and avoids ReDoS", () => {
  const specials = ".*+?^${}()|[]\\";
  assert.equal(
    escapeRegExp(specials),
    String.raw`\.\*\+\?\^\$\{\}\(\)\|\[\]\\`,
  );

  // Legitimate search terms retain literal meaning without wildcard matching
  const emailRegex = buildSafeRegex("student.name+1@gmail.com");
  assert.equal(emailRegex.test("student.name+1@gmail.com"), true);
  assert.equal(emailRegex.test("STUDENT.NAME+1@GMAIL.COM"), true);
  assert.equal(emailRegex.test("studentXname+1@gmailXcom"), false);

  const orgRegex = buildSafeRegex("Tech (India) Pvt. Ltd.");
  assert.equal(orgRegex.test("Acme Tech (India) Pvt. Ltd. Solutions"), true);
  assert.equal(orgRegex.test("Acme Tech XIndiaX PvtX LtdX Solutions"), false);

  // Exact match anchors literally
  const exactIndustry = buildSafeRegex("FinTech (B2B)", { exact: true });
  assert.equal(exactIndustry.test("fintech (b2b)"), true);
  assert.equal(exactIndustry.test("FinTech (B2B) Services"), false);

  // Non-scalar values return empty/null safely
  assert.equal(normalizeSearchTerm({ $ne: "x" }), "");
  assert.equal(escapeSearchTerm(["a", "b"]), "");
  assert.equal(buildSafeRegex({ $regex: ".*" }), null);

  // Length capping and catastrophic backtracking safety
  const evilPattern = "(a+)+$";
  const safeEvilRegex = buildSafeRegex(evilPattern);
  const start = performance.now();
  assert.equal(safeEvilRegex.test("a".repeat(200) + "!"), false);
  assert.equal(safeEvilRegex.test("prefix (a+)+$ suffix"), true);
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 50, `Expected bounded execution, took ${elapsedMs}ms`);

  const overlong = "x".repeat(500);
  assert.equal(normalizeSearchTerm(overlong).length, MAX_SEARCH_LENGTH);
});

// ---------------------------------------------------------------------------
// 2. Global NoSQL Operator Injection Middleware Tests
// ---------------------------------------------------------------------------

test("F-10: rejectNoSqlOperators detects $ keys and bracket notation without silent stripping", async () => {
  assert.equal(findUnsafeNoSqlKey({ status: { $ne: "REJECTED" } }), "$ne");
  assert.equal(findUnsafeNoSqlKey({ filter: [{ nested: { $gt: "" } }] }), "$gt");
  assert.equal(
    findUnsafeNoSqlKey({ "status[$ne]": "REJECTED" }, { checkBracketOperators: true }),
    "status[$ne]",
  );
  // Dollar signs inside string values remain allowed for literal text search
  assert.equal(findUnsafeNoSqlKey({ search: "$100 bonus" }, { checkBracketOperators: true }), null);

  let nextErr = null;
  rejectNoSqlOperators(
    {
      query: {},
      params: {},
      body: { credentials: { $where: "this.password != ''" } },
    },
    {},
    (err) => {
      nextErr = err;
    },
  );
  assert.equal(nextErr?.statusCode, 400);
  assert.equal(nextErr?.code, "NOSQL_OPERATOR_REJECTED");

  // Null-prototype object like Express 5 query parsers produce
  const nullProtoQuery = Object.create(null);
  nullProtoQuery["status[$ne]"] = "REJECTED";
  let queryErr = null;
  rejectNoSqlOperators(
    { query: nullProtoQuery, params: {}, body: {} },
    {},
    (err) => {
      queryErr = err;
    },
  );
  assert.equal(queryErr?.statusCode, 400);
  assert.equal(queryErr?.code, "NOSQL_OPERATOR_REJECTED");
});

// ---------------------------------------------------------------------------
// 3. HTTP End-to-End NoSQL Injection, Strict Query Validation & RBAC Tests
// ---------------------------------------------------------------------------

test("F-10 HTTP: public directory rejects NoSQL operators, array/object params, unexpected params, and overlong search with 400 while serving valid searches", async () => {
  // 1. Operator injection attempts -> 400
  const opRes1 = await request(app).get("/api/v1/companies/directory?status[$ne]=REJECTED");
  assert.equal(opRes1.status, 400);

  const opRes2 = await request(app).get("/api/v1/companies/directory?search[$regex]=.*");
  assert.equal(opRes2.status, 400);

  // 2. Unexpected query parameter -> 400
  const extraRes = await request(app).get("/api/v1/companies/directory?unexpectedParam=1");
  assert.equal(extraRes.status, 400);

  // 3. Array where string is expected -> 400
  const arrRes = await request(app).get("/api/v1/companies/directory?search=foo&search=bar");
  assert.equal(arrRes.status, 400);

  // 4. Excessively long search (>100) -> 400
  const longRes = await request(app).get(`/api/v1/companies/directory?search=${"a".repeat(150)}`);
  assert.equal(longRes.status, 400);

  // 5. Legitimate directory request with metacharacters -> 200 and safely escaped regex in Mongo pipeline
  const origAggregate = Company.aggregate;
  const origCount = Company.countDocuments;
  let capturedMatch = null;
  try {
    Company.aggregate = async (pipeline) => {
      capturedMatch = pipeline?.[0]?.$match || null;
      return [{ _id: new mongoose.Types.ObjectId(), organizationName: "Acme (India)" }];
    };
    Company.countDocuments = async () => 1;

    const okRes = await request(app).get(
      "/api/v1/companies/directory?page=1&limit=10&search=Acme%20(India)&industry=Ed%2BTech",
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
    assert.equal(capturedMatch.organizationName.$regex, String.raw`Acme \(India\)`);
    assert.equal(capturedMatch.industry.$regex, String.raw`^Ed\+Tech$`);
  } finally {
    Company.aggregate = origAggregate;
    Company.countDocuments = origCount;
  }
});

test("F-10 HTTP: enrollment & candidate admin endpoints reject NoSQL operators/invalid params with 400, preserve RBAC, and serve valid requests", async () => {
  // Unauthenticated must still fail closed with 401
  const unauthRes = await request(app).get(
    "/api/v1/admin/enrollment-management/corporate-launchpad",
  );
  assert.equal(unauthRes.status, 401);

  // Candidate role must still fail closed with 403 even with valid filters
  const candidateAuth = stubAuthUser(ROLES.CANDIDATE);
  try {
    const forbRes = await request(app)
      .get("/api/v1/admin/enrollment-management/corporate-launchpad?status=PENDING")
      .set("Authorization", `Bearer ${candidateAuth.token}`);
    assert.equal(forbRes.status, 403);
  } finally {
    candidateAuth.restore();
  }

  // Admin role tests
  const adminAuth = stubAuthUser(ROLES.ADMIN);
  const origLaunchpadAggregate = LaunchpadEnrollment.aggregate;
  const origCandidateAggregate = Candidate.aggregate;
  let capturedLaunchpadPipeline = null;
  let capturedStudentPipeline = null;
  try {
    LaunchpadEnrollment.aggregate = async (pipeline) => {
      capturedLaunchpadPipeline = pipeline;
      return [{ data: [], metadata: [{ total: 0 }] }];
    };
    Candidate.aggregate = async (pipeline) => {
      capturedStudentPipeline = pipeline;
      return [{ students: [], totalCount: [{ total: 0 }] }];
    };

    // NoSQL operators in query and body -> 400
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/enrollment-management/corporate-launchpad?status[$ne]=REJECTED")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/enrollment-management/corporate-launchpad?status[$gt]=")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .post("/api/v1/admin/candidate-management/students")
          .set("Authorization", `Bearer ${adminAuth.token}`)
          .send({ email: { $ne: null }, nested: { $where: "1==1" } })
      ).status,
      400,
    );

    // Invalid status enum, invalid ObjectId, unexpected parameter, overlong search -> 400
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/enrollment-management/corporate-launchpad?status=HACKED")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/enrollment-management/corporate-launchpad?companyId=not-an-id")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/enrollment-management/corporate-launchpad?bogus=1")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get(`/api/v1/admin/candidate-management/students?search=${"z".repeat(120)}`)
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/candidate-management/students?unexpected=true")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/candidate-management/account-status/stats?status[$ne]=x")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );

    // Legitimate launchpad query -> 200 with escaped search pattern
    const validCompanyId = new mongoose.Types.ObjectId().toString();
    const okLaunchpad = await request(app)
      .get(
        `/api/v1/admin/enrollment-management/corporate-launchpad?page=1&limit=10&status=PENDING&companyId=${validCompanyId}&sortBy=createdAt&sortOrder=desc&search=user.name%2B1%40test.com`,
      )
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(okLaunchpad.status, 200);
    assert.equal(okLaunchpad.body.success, true);
    const searchStage = capturedLaunchpadPipeline.find((stage) => stage.$match?.$or);
    assert.equal(
      searchStage.$match.$or[0].enrollmentId.$regex,
      String.raw`user\.name\+1@test\.com`,
    );

    // Legitimate student query with lookingFor metacharacters -> 200
    const okStudents = await request(app)
      .get(
        "/api/v1/admin/candidate-management/students?page=1&limit=10&period=all&lookingFor=UI%2FUX%20(Design)&passingYear=All%20Years&profileStatus=All",
      )
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(okStudents.status, 200);
    assert.equal(okStudents.body.success, true);
    assert.ok(Array.isArray(capturedStudentPipeline));
  } finally {
    LaunchpadEnrollment.aggregate = origLaunchpadAggregate;
    Candidate.aggregate = origCandidateAggregate;
    adminAuth.restore();
  }
});

test("F-10 HTTP: candidate feedback validates scalar ObjectIds before database access and uses canonical IDs", async () => {
  const adminAuth = stubAuthUser(ROLES.ADMIN);
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const candidateId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const candidate = {
    _id: candidateId,
    adminFeedback: "Saved feedback",
    adminFeedbackUpdatedAt: new Date("2026-12-01T00:00:00Z"),
  };

  try {
    const capturedQueries = [];
    Candidate.findById = (id) => {
      capturedQueries.push({ method: "findById", id });
      return { select: () => ({ lean: async () => null }) };
    };
    Candidate.findOne = (filter) => {
      capturedQueries.push({ method: "findOne", filter });
      return { select: () => ({ lean: async () => candidate }) };
    };

    const candidateIdResponse = await request(app)
      .get(`/api/v1/admin/candidate-management/feedback?candidateId=${candidateId}`)
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(candidateIdResponse.status, 200);
    assert.equal(capturedQueries[0].method, "findById");
    assert.ok(capturedQueries[0].id instanceof mongoose.Types.ObjectId);
    assert.equal(String(capturedQueries[0].id), String(candidateId));
    assert.deepEqual(capturedQueries[1].filter, {
      userId: new mongoose.Types.ObjectId(String(candidateId)),
    });

    capturedQueries.length = 0;
    const userIdResponse = await request(app)
      .get(`/api/v1/admin/candidate-management/feedback?userId=${userId}`)
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(userIdResponse.status, 200);
    assert.equal(capturedQueries.length, 1);
    assert.equal(capturedQueries[0].method, "findOne");
    assert.ok(capturedQueries[0].filter.userId instanceof mongoose.Types.ObjectId);
    assert.equal(String(capturedQueries[0].filter.userId), String(userId));

    let databaseCalls = 0;
    Candidate.findById = () => {
      databaseCalls += 1;
      throw new Error("invalid feedback query reached Candidate.findById");
    };
    Candidate.findOne = () => {
      databaseCalls += 1;
      throw new Error("invalid feedback query reached Candidate.findOne");
    };

    const invalidQueries = [
      "candidateId=not-an-object-id",
      "userId=not-an-object-id",
      "candidateId[$ne]=x",
      "userId[$gt]=x",
      "candidateId[$where]=this._id",
      "userId=aaaaaaaaaaaaaaaaaaaaaaaa&userId=bbbbbbbbbbbbbbbbbbbbbbbb",
      "candidateId[]=aaaaaaaaaaaaaaaaaaaaaaaa",
    ];
    for (const query of invalidQueries) {
      const response = await request(app)
        .get(`/api/v1/admin/candidate-management/feedback?${query}`)
        .set("Authorization", `Bearer ${adminAuth.token}`);
      assert.equal(response.status, 400, `Expected 400 for ${query}`);
    }

    const invalidBodyResponse = await request(app)
      .patch("/api/v1/admin/candidate-management/feedback")
      .set("Authorization", `Bearer ${adminAuth.token}`)
      .send({ userId: { $ne: null }, feedbackNotes: "unchanged" });
    assert.equal(invalidBodyResponse.status, 400);
        const invalidFeedbackBodies = [
      { userId: userId.toString(), feedbackNotes: { $ne: null } },
      { userId: userId.toString(), feedbackNotes: ["unexpected"] },
      { userId: userId.toString(), feedbackNotes: "x".repeat(2001) },
    ];

    for (const body of invalidFeedbackBodies) {
      const response = await request(app)
        .patch("/api/v1/admin/candidate-management/feedback")
        .set("Authorization", `Bearer ${adminAuth.token}`)
        .send(body);

      assert.equal(response.status, 400);
    }
    assert.equal(databaseCalls, 0);
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    adminAuth.restore();
  }
});

test("F-10 HTTP: recruiter and employer admin endpoints validate query params and block operators", async () => {
  const adminAuth = stubAuthUser(ROLES.ADMIN);
  const origUserFind = User.find;
  const origRecruiterFind = Recruiter.find;
  const origRecruiterCount = Recruiter.countDocuments;
  const origActionFind = RecruiterAccessAction.find;
  const origActionAgg = RecruiterAccessAction.aggregate;
  const origEmployerFind = Employer.find;
  const origEmployerCount = Employer.countDocuments;

  try {
    User.find = () => ({
      select: () => ({
        lean: async () => [],
      }),
    });
    Recruiter.find = () => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            skip: () => ({
              limit: () => ({
                lean: async () => [],
              }),
            }),
          }),
        }),
        lean: async () => [],
      }),
    });
    Recruiter.countDocuments = async () => 0;
    RecruiterAccessAction.find = () => ({
      select: () => ({ lean: async () => [] }),
    });
    RecruiterAccessAction.aggregate = async () => [];
    Employer.find = () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [],
          }),
        }),
      }),
    });
    Employer.countDocuments = async () => 0;

    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/recruiters?status[$ne]=approved")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/recruiters?unexpected=1")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/recruiters?page=1&limit=10&status=approved&search=Razor%2BPay")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      200,
    );

    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/dashboard/employers?unexpected=1")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/dashboard/employers?page=1&limit=10&search=Tech%20(Pvt)")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      200,
    );
  } finally {
    User.find = origUserFind;
    Recruiter.find = origRecruiterFind;
    Recruiter.countDocuments = origRecruiterCount;
    RecruiterAccessAction.find = origActionFind;
    RecruiterAccessAction.aggregate = origActionAgg;
    Employer.find = origEmployerFind;
    Employer.countDocuments = origEmployerCount;
    adminAuth.restore();
  }
});

// ---------------------------------------------------------------------------
// 4. Repository & Service Unit Tests Across All 7 Regex Remediation Targets
// ---------------------------------------------------------------------------

test("F-10 Repositories: company, employer, recruiter, candidate, enrollment & premium services escape regex metacharacters cleanly", async () => {
  const malicious = "(a+)+$.*[evil]";
  const expectedEscaped = String.raw`\(a\+\)\+\$\.\*\[evil\]`;

  // 4a. company.repository.js
  const origCompFind = Company.find;
  const origCompAgg = Company.aggregate;
  const origCompCount = Company.countDocuments;
  const seenCompanyRegexes = [];
  try {
    Company.find = (match) => {
      seenCompanyRegexes.push(match?.organizationName?.$regex);
      return {
        select: () => ({
          sort: () => ({
            lean: async () => [],
          }),
        }),
      };
    };
    Company.aggregate = async (pipeline) => {
      seenCompanyRegexes.push(pipeline?.[0]?.$match?.organizationName?.$regex);
      return [];
    };
    Company.countDocuments = async (match) => {
      seenCompanyRegexes.push(match?.organizationName?.$regex);
      return 0;
    };

    await companyRepository.getAdminCompanies({ search: malicious });
    await companyRepository.getAdminCompaniesCount({ search: malicious });
    await companyRepository.getCompaniesForExport({ search: malicious });
    await companyRepository.getDirectoryCompanies({ search: malicious });
    await companyRepository.getDirectoryCompaniesCount({ search: malicious });
    await companyRepository.getNotListedCompanies({ search: malicious });
    await companyRepository.getNotListedCompaniesCount({ search: malicious });

    assert.equal(seenCompanyRegexes.length, 7);
    assert.ok(seenCompanyRegexes.every((val) => val === expectedEscaped));
  } finally {
    Company.find = origCompFind;
    Company.aggregate = origCompAgg;
    Company.countDocuments = origCompCount;
  }

  // 4b. employer.service.js
  const origEmpFind = Employer.find;
  const origEmpCount = Employer.countDocuments;
  const seenEmployerFilters = [];
  try {
    Employer.find = (filter) => {
      seenEmployerFilters.push(filter);
      return {
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: async () => [],
            }),
          }),
        }),
      };
    };
    Employer.countDocuments = async () => 0;

    await getEmployersService({ search: malicious, industry: "AI (Gen)^$" });
    await exportEmployersService({ search: malicious, industry: "AI (Gen)^$" });

    assert.equal(seenEmployerFilters.length, 2);
    for (const f of seenEmployerFilters) {
      assert.equal(f.$or[0].companyName.test("(a+)+$.*[evil] Corp"), true);
      assert.equal(f.$or[0].companyName.test("aaaaaX"), false);
      assert.equal(f.industry.test("ai (gen)^$"), true);
      assert.equal(f.industry.test("ai gen"), false);
    }
  } finally {
    Employer.find = origEmpFind;
    Employer.countDocuments = origEmpCount;
  }

  // 4c. recruiter.repository.js & recruiter-management.repository.js
  const origRecUserFind = User.find;
  const origRecFind = Recruiter.find;
  const origRecCount = Recruiter.countDocuments;
  const origRecActionFind = RecruiterAccessAction.find;
  const origRecActionAgg = RecruiterAccessAction.aggregate;
  let capturedRecQuery = null;
  try {
    User.find = () => ({
      select: () => ({
        lean: async () => [],
      }),
    });
    RecruiterAccessAction.find = () => ({
      select: () => ({ lean: async () => [] }),
    });
    RecruiterAccessAction.aggregate = async () => [];
    Recruiter.find = (query) => {
      capturedRecQuery = query;
      return {
        populate: () => ({
          populate: () => ({
            sort: () => ({
              skip: () => ({
                limit: () => ({
                  lean: async () => [],
                }),
              }),
            }),
          }),
          lean: async () => [
            { firstName: "Literal (a+)+$.*[evil]", lastName: "HR", companyName: "Alpha" },
            { firstName: "aaaaaX", lastName: "User", companyName: "Beta" },
          ],
        }),
      };
    };
    Recruiter.countDocuments = async () => 0;

    await findRecruiters({ search: malicious });
    assert.equal(capturedRecQuery.$or[0].firstName.$regex, expectedEscaped);

    const exported = await exportRecruiters({ search: malicious });
    assert.equal(exported.length, 1);
    assert.equal(exported[0].companyName, "Alpha");
  } finally {
    User.find = origRecUserFind;
    Recruiter.find = origRecFind;
    Recruiter.countDocuments = origRecCount;
    RecruiterAccessAction.find = origRecActionFind;
    RecruiterAccessAction.aggregate = origRecActionAgg;
  }

  // 4d. candidate-management.repository.js (`lookingFor` + `degree`)
  const origCandAgg = Candidate.aggregate;
  let capturedCandPipeline = null;
  try {
    Candidate.aggregate = async (pipeline) => {
      capturedCandPipeline = pipeline;
      return [{ students: [], totalCount: [{ total: 0 }] }];
    };
    await candidateManagementRepository.getStudents({
      lookingFor: malicious,
      degree: "B.Tech (CS)",
    });
    const serialized = JSON.stringify(capturedCandPipeline);
    assert.ok(serialized.includes(JSON.stringify(expectedEscaped)));
    assert.ok(serialized.includes(JSON.stringify(String.raw`B\.Tech \(CS\)`)));
  } finally {
    Candidate.aggregate = origCandAgg;
  }

  // 4e. enrollment-management.repository.js (`getEnrollmentsList`)
  const origCandFind = Candidate.find;
  const origUserFind = User.find;
  const origEnrollFind = InternshipEnrollment.find;
  const origEnrollCount = InternshipEnrollment.countDocuments;
  let capturedCandFindQuery = null;
  const makeSelectableEmpty = () => {
    const thenable = Promise.resolve([]);
    thenable.lean = async () => [];
    return thenable;
  };
  try {
    Candidate.find = (q) => {
      if (!capturedCandFindQuery) capturedCandFindQuery = q;
      return { select: makeSelectableEmpty };
    };
    User.find = () => ({ select: makeSelectableEmpty });
    const chain = {
      populate: () => chain,
      sort: () => chain,
      skip: () => chain,
      limit: () => chain,
      lean: async () => [],
    };
    InternshipEnrollment.find = () => chain;
    InternshipEnrollment.countDocuments = async () => 0;

    await enrollmentRepository.findEnrollments({ search: malicious });
    assert.equal(capturedCandFindQuery.$or[0].firstName.$regex, expectedEscaped);
  } finally {
    Candidate.find = origCandFind;
    User.find = origUserFind;
    InternshipEnrollment.find = origEnrollFind;
    InternshipEnrollment.countDocuments = origEnrollCount;
  }

  // 4f. premium-opportunities.service.js (^, $, | were previously unescaped)
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAgg = Application.aggregate;
  const origIntAgg = Interview.aggregate;
  try {
    Job.find = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => [
            { _id: new mongoose.Types.ObjectId(), title: "Data|Scientist^1", isManaged: true, recruiterId: {}, companyId: {} },
            { _id: new mongoose.Types.ObjectId(), title: "Scientist", isManaged: true, recruiterId: {}, companyId: {} },
          ],
        }),
      }),
    });
    Internship.find = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => [],
        }),
      }),
    });
    Application.aggregate = async () => [];
    Interview.aggregate = async () => [];

    const premResult = await getPremiumOpportunitiesService({ search: "|Scientist^" });
    assert.equal(premResult.opportunities.length, 1);
    assert.equal(premResult.opportunities[0].profile, "Data|Scientist^1");
  } finally {
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAgg;
    Interview.aggregate = origIntAgg;
  }
});


// ---------------------------------------------------------------------------
// 5. Student Accounts CSV / XLSX Export Integration Tests
// ---------------------------------------------------------------------------

test("F-10 HTTP Export: StudentAccounts exact CSV/XLSX requests (page, limit, period, format) succeed while invalid formats/limits/operators return 400", async () => {
  const adminAuth = stubAuthUser(ROLES.ADMIN);
  const origCandAgg = Candidate.aggregate;
  let exportCallCount = 0;

  try {
    Candidate.aggregate = async () => {
      exportCallCount += 1;
      return [
        {
          candidateId: "cand-1",
          firstName: "Asha",
          lastName: "Verma",
          email: "asha@test.com",
        },
      ];
    };

    const csvRes = await request(app)
      .get("/api/v1/admin/candidate-management/students/export?page=1&limit=100&period=all&format=csv")
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(csvRes.status, 200);
    assert.equal(csvRes.body.success, true);

    const excelRes = await request(app)
      .get("/api/v1/admin/candidate-management/students/export?page=1&limit=100&period=all&format=excel")
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(excelRes.status, 200);
    assert.equal(excelRes.body.success, true);

    const xlsxRes = await request(app)
      .get("/api/v1/admin/candidate-management/students/export?page=1&limit=100&period=all&format=xlsx&lookingFor=UI%2FUX%20(Design)")
      .set("Authorization", `Bearer ${adminAuth.token}`);
    assert.equal(xlsxRes.status, 200);
    assert.equal(xlsxRes.body.success, true);
    assert.equal(exportCallCount, 3);

    // Invalid format, over-limit, NoSQL operator, unexpected key -> 400
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/candidate-management/students/export?page=1&limit=100&period=all&format=pdf")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/candidate-management/students/export?page=1&limit=5000&period=all&format=csv")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/candidate-management/students/export?status[$ne]=x")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/candidate-management/students/export?unexpected=1")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );
  } finally {
    Candidate.aggregate = origCandAgg;
    adminAuth.restore();
  }
});

// ---------------------------------------------------------------------------
// 6. Company Name Regex Escaping Verification (resolveUnlistedCompany)
// ---------------------------------------------------------------------------

test("F-10 Company Service: resolveUnlistedCompany & findExistingCompanyByName treat metacharacters literally without ReDoS", async () => {
  const { resolveUnlistedCompany, findExistingCompanyByName, normalizeCompanyName } =
    await import("../src/modules/company/services/company.service.js");

  const origFindOne = Company.findOne;
  const origRecUpdate = Recruiter.findByIdAndUpdate;
  const capturedRegexes = [];

  try {
    Recruiter.findByIdAndUpdate = async () => ({ _id: new mongoose.Types.ObjectId() });
    Company.findOne = async (query) => {
      if (query?.organizationName?.$regex) {
        capturedRegexes.push(query.organizationName.$regex);
      }
      return {
        _id: new mongoose.Types.ObjectId(),
        organizationName: "Acme (India).*",
        verificationStatus: "VERIFIED",
      };
    };

    const dummyRecruiter = {
      _id: new mongoose.Types.ObjectId(),
      firstName: "Dev",
      lastName: "HR",
    };

    await resolveUnlistedCompany({
      Recruiter,
      recruiter: dummyRecruiter,
      payload: { organizationName: "Acme (India).*" },
      normalizedName: normalizeCompanyName("Acme (India).*"),
    });
    assert.equal(capturedRegexes[0].test("acme (india).*"), true);
    assert.equal(capturedRegexes[0].test("acme india anything"), false);

    // Test Razor+Pay, $100, and catastrophic-backtracking input (a+)+$
    for (const rawName of ["Razor+Pay", "$100 Solutions", "(a+)+$ Corp"]) {
      const t0 = performance.now();
      await resolveUnlistedCompany({
        Recruiter,
        recruiter: dummyRecruiter,
        payload: { organizationName: rawName },
        normalizedName: normalizeCompanyName(rawName),
      });
      await findExistingCompanyByName(rawName);
      const elapsed = performance.now() - t0;
      assert.ok(elapsed < 50, `Expected bounded execution, took ${elapsed}ms`);
    }

    assert.ok(capturedRegexes.length >= 4);
    for (const rx of capturedRegexes) {
      assert.ok(rx instanceof RegExp);
      assert.equal(rx.test("aaaaaaaaaaaaaaaaaaaaaaaa!"), false);
    }
  } finally {
    Company.findOne = origFindOne;
    Recruiter.findByIdAndUpdate = origRecUpdate;
  }
});

// ---------------------------------------------------------------------------
// 7. Medium Validation Gaps & Multipart Post-Multer Guard Tests
// ---------------------------------------------------------------------------

test("F-10 Hardening: medium admin/recruiter query schemas, enrollment upper bound, career-guidance export, and post-Multer guard reject invalid inputs with 400", async () => {
  const adminAuth = stubAuthUser(ROLES.ADMIN);
  try {
    // Enrollment upper limit bound (>1000)
    assert.equal(
      (
        await request(app)
          .get("/api/v1/admin/enrollment-management?limit=2000")
          .set("Authorization", `Bearer ${adminAuth.token}`)
      ).status,
      400,
    );

    // Medium admin endpoints reject unexpected params, array/object params, and overlong searches
    const invalidAdminUrls = [
      "/api/v1/admin/audit-logs?action[ne]=LOGIN",
      "/api/v1/admin/audit-logs?unexpected=1",
      "/api/v1/admin/support-management/tickets?status[]=OPEN&status[]=CLOSED",
      "/api/v1/admin/support-management/tickets?unexpected=1",
      "/api/v1/admin/subscription-management?planName[ne]=Pro",
      "/api/v1/admin/subscription-management?unexpected=1",
      "/api/v1/admin/industry-partners?unexpected=1",
      `/api/v1/admin/industry-partners?search=${"a".repeat(120)}`,
      "/api/v1/admin/interviews?unexpected=1",
      "/api/v1/admin/interviews?startDate=not-a-date",
      "/api/v1/admin/payments/stats?unexpected=1",
      "/api/v1/admin/payments/trends?period=invalid",
      "/api/v1/admin/payments/analytics?trendPeriod=invalid&revenuePeriod=Yearly",
      "/api/v1/admin/payments/analytics?unexpected=1",
      "/api/v1/admin/career-guidance/export?unexpected=1",
      "/api/v1/admin/career-guidance/export?status[$ne]=PENDING",
      "/api/v1/admin/recruiter-management/managed-hr/accounts?unexpected=1",
      "/api/v1/admin/recruiter-management/plans?unexpected=1",
      "/api/v1/admin/managers?unexpected=1",
    ];

    for (const url of invalidAdminUrls) {
      const res = await request(app)
        .get(url)
        .set("Authorization", `Bearer ${adminAuth.token}`);
      assert.equal(res.status, 400, `Expected 400 for ${url}, got ${res.status}`);
    }
  } finally {
    adminAuth.restore();
  }

  // Recruiter ticket & application endpoints reject unexpected / invalid query params
  const recruiterAuth = stubAuthUser(ROLES.RECRUITER);
  const origRecruiterFindOne = Recruiter.findOne;
  try {
    Recruiter.findOne = () => ({
      select: () => ({ lean: async () => null }),
    });
    for (const url of [
      "/api/v1/recruiter/tickets?unexpected=1",
      `/api/v1/recruiter/tickets?search=${"x".repeat(120)}`,
      "/api/v1/applications/recruiter/stats?unexpected=1",
      "/api/v1/applications/recruiter/applications?unexpected=1",
      "/api/v1/applications/recruiter/selected?unexpected=1",
    ]) {
      const res = await request(app)
        .get(url)
        .set("Authorization", `Bearer ${recruiterAuth.token}`);
      assert.equal(res.status, 400, `Expected 400 for ${url}, got ${res.status}`);
    }
  } finally {
    Recruiter.findOne = origRecruiterFindOne;
    recruiterAuth.restore();
  }

  // Multipart post-Multer NoSQL operator rejection on candidate profile resume
  const candAuth = stubAuthUser(ROLES.CANDIDATE);
  try {
    const multipartRes = await request(app)
      .post("/api/v1/candidate/profile/resume")
      .set("Authorization", `Bearer ${candAuth.token}`)
      .field("resumeUrl[$ne]", "https://drive.google.com/file/d/abc123/view");
    assert.equal(multipartRes.status, 400);
    assert.equal(multipartRes.body.code, "NOSQL_OPERATOR_REJECTED");
  } finally {
    candAuth.restore();
  }
});

test("F-10 Payment Analytics: UI period labels normalize cleanly while rejecting invalid or operator inputs", async () => {
  const { getPaymentTrendsQuerySchema } = await import(
    "../src/modules/admin/payment-management/validations/payment-management.validation.js"
  );

  const parsedUiDefaults = getPaymentTrendsQuerySchema.parse({
    trendPeriod: "Week",
    revenuePeriod: "Yearly",
    service: "All",
  });
  assert.equal(parsedUiDefaults.trendPeriod, "week");
  assert.equal(parsedUiDefaults.revenuePeriod, "year");
  assert.equal(parsedUiDefaults.service, "All");

  const parsedUiMixed = getPaymentTrendsQuerySchema.parse({
    trendPeriod: "Month",
    revenuePeriod: "This week",
  });
  assert.equal(parsedUiMixed.trendPeriod, "month");
  assert.equal(parsedUiMixed.revenuePeriod, "week");

  assert.throws(() =>
    getPaymentTrendsQuerySchema.parse({ trendPeriod: "invalid", revenuePeriod: "Yearly" }),
  );
  assert.throws(() =>
    getPaymentTrendsQuerySchema.parse({ trendPeriod: { $ne: "week" } }),
  );
  assert.throws(() =>
    getPaymentTrendsQuerySchema.parse({ revenuePeriod: ["Yearly"] }),
  );
});
