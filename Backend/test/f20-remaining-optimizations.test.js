import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";
import LaunchpadEnrollment from "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";

import { loadConfirmedPaymentSummaries } from "../src/modules/admin/payment-management/repositories/payment-management.repository.js";
import { buildMasterDashboardPayload } from "../src/modules/admin/dashboard/utils/master-dashboard.utils.js";
import {
  isPremiumRecord,
  buildPremiumOpportunityMongoFilter,
} from "../src/modules/admin/premium-opportunities/premium-opportunities.service.js";
import {
  convertToCSV,
  formatGuidanceCsvChunk,
} from "../src/modules/admin/career-guidance-management/utils/career-guidance-management.utils.js";
import {
  resolveUploadedCompanyLogoValue,
  resolveCompanyPayloadLogos,
} from "../src/modules/company/utils/websiteLogo.validation.js";
import { exportGuidanceRequestsController } from "../src/modules/admin/career-guidance-management/controllers/career-guidance-management.controller.js";

const makeChain = (rows) => ({
  select: () => makeChain(rows),
  lean: async () => rows,
});

const matchesMongoCondition = (doc, cond) => {
  if (!cond || typeof cond !== "object") return true;
  if (Array.isArray(cond.$or)) {
    return cond.$or.some((sub) => matchesMongoCondition(doc, sub));
  }
  return Object.entries(cond).every(([key, expected]) => {
    const val = doc?.[key];
    if (expected && typeof expected === "object" && !Array.isArray(expected) && !(expected instanceof RegExp)) {
      if ("$in" in expected) {
        return expected.$in.some((item) => String(item) === String(val));
      }
      if ("$regex" in expected) {
        const rx = expected.$regex instanceof RegExp ? expected.$regex : new RegExp(expected.$regex, "i");
        return val !== undefined && val !== null && rx.test(String(val));
      }
    }
    return val === expected;
  });
};

test("F-20 Phase 1: loadConfirmedPaymentSummaries keeps only SUCCESS records and matches master dashboard parity", async (t) => {
  const origPaymentFind = Payment.find;
  const origLpFind = LaunchpadEnrollment.find;
  t.after(() => {
    Payment.find = origPaymentFind;
    LaunchpadEnrollment.find = origLpFind;
  });

  const now = new Date("2026-12-19T10:00:00.000Z");
  Payment.find = () =>
    makeChain([
      {
        _id: "p1",
        moduleType: PAYMENT_MODULES.RECRUITER_POSTING,
        amount: 300,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        paymentDate: now,
        createdAt: now,
      },
      {
        _id: "p2",
        moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
        amount: 999,
        paymentStatus: PAYMENT_STATUSES.PENDING,
        createdAt: now,
      },
      {
        _id: "p3",
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        amount: 40000,
        paymentStatus: PAYMENT_STATUSES.FAILED,
        createdAt: now,
      },
    ]);

  LaunchpadEnrollment.find = () =>
    makeChain([
      {
        _id: "lp1",
        enrollmentId: "LP-1",
        createdAt: now,
        payments: [
          { _id: "ins1", amount: 5000, verification: "Payment Done", date: now, isOffline: true },
          { _id: "ins2", amount: 5000, verification: "Pending", date: now, isOffline: true },
        ],
      },
    ]);

  const summaries = await loadConfirmedPaymentSummaries();
  assert.equal(summaries.length, 2);
  assert.equal(summaries.reduce((s, r) => s + r.amount, 0), 5300);

  const sharedCollections = {
    candidates: [
      { userId: "u-active", createdAt: now, profileCompleted: true, preferences: { openToWork: true } },
      { userId: "u-old", createdAt: new Date("2025-01-01T00:00:00.000Z"), profileCompleted: false },
    ],
    recruiters: [{ _id: "r1", userId: "u-active", accountStatus: "approved" }],
    companies: [{ _id: "c1", organizationName: "Acme", verificationStatus: "VERIFIED" }],
    jobs: [{ _id: "j1", status: "PUBLISHED", isPaid: true, createdAt: now }],
    internships: [],
    applications: [{ _id: "a1", jobId: "j1", status: "SHORTLISTED", appliedAt: now }],
    managers: [],
    pricingModels: [{ key: "JOB_POSTING", price: 300, isActive: true }],
    careerGuidances: [],
    internshipEnrollments: [],
    launchpadEnrollments: [],
    launchpadApplications: [],
    collegeEnquiries: [],
    managedHiringRequests: [],
    premiumEnquiries: [],
    internshipProgramQueries: [],
    launchpadHelpEnquiries: [],
    tickets: [],
    deletedRecruiterIds: [],
  };

  const legacyPayload = buildMasterDashboardPayload(
    {
      ...sharedCollections,
      users: [
        { _id: "u-active", role: "CANDIDATE", isActive: true, lastLogin: now },
        { _id: "u-old", role: "CANDIDATE", isActive: true, lastLogin: new Date("2025-01-01T00:00:00.000Z") },
      ],
      refunds: [{ _id: "ref1", status: "PENDING" }],
      premiumApplications: [{ _id: "pa1", applicationStatus: "SUBMITTED" }],
      recruiterEnquiries: [{ _id: "re1", createdAt: now }],
      payments: [
        ...summaries,
        { rawStatus: "PENDING", paymentStatus: "Pending", serviceName: "Career Support", amount: 999, paidAtMs: now.getTime() },
      ],
    },
    { month: "ALL_MONTHS", date: "", now }
  );

  const optimizedPayload = buildMasterDashboardPayload(
    {
      ...sharedCollections,
      users: [{ _id: "u-active", isActive: true, lastLogin: now }],
      refunds: [],
      premiumApplications: [],
      recruiterEnquiries: [],
      payments: summaries,
    },
    { month: "ALL_MONTHS", date: "", now }
  );

  assert.deepEqual(optimizedPayload, legacyPayload);
});

test("F-20 Phase 2: buildPremiumOpportunityMongoFilter matches isPremiumRecord across all edge cases", () => {
  const managedRecruiters = [
    { _id: "rec-managed-hr", isManagedHiringHr: true },
    { _id: "rec-admin-managed", isAdminManaged: true },
    { _id: "rec-hr-id", managedHiringHrId: "HR-101" },
  ];
  const standardRecruiters = [
    { _id: "rec-std", isManagedHiringHr: false, isAdminManaged: false, managedHiringHrId: "" },
    { _id: "rec-null-hr", managedHiringHrId: null },
  ];
  const recruiterMap = new Map([...managedRecruiters, ...standardRecruiters].map((r) => [r._id, r]));

  const pastDate = new Date("2024-01-01T00:00:00.000Z");
  const futureDate = new Date("2027-01-01T00:00:00.000Z");

  const fixtures = [
    { _id: "1", isManaged: true, status: "PUBLISHED", applicationEndDate: futureDate },
    { _id: "2", badge: "Managed by Hireshala", status: "CLOSED", applicationEndDate: pastDate },
    { _id: "3", postedByType: "MANAGED_BY_HIRESHALA", status: "DRAFT" },
    { _id: "4", postingPlan: "premium", status: "PUBLISHED", applicationDeadline: pastDate },
    { _id: "5", plan: "Premium", status: "PUBLISHED", isActive: false },
    { _id: "6", recruiterId: "rec-managed-hr", postingPlan: "FREE" },
    { _id: "7", recruiterId: "rec-admin-managed", plan: null },
    { _id: "8", recruiterId: "rec-hr-id" },
    { _id: "9", recruiterId: "rec-std", isManaged: false, postingPlan: "FREE", plan: "FREE" },
    { _id: "10", recruiterId: "rec-null-hr", badge: "", postedByType: "RECRUITER" },
    { _id: "11", recruiterId: null, isManaged: null, postingPlan: null, plan: undefined },
  ];

  const mongoFilter = buildPremiumOpportunityMongoFilter(managedRecruiters.map((r) => r._id));

  const jsMatchedIds = fixtures
    .filter((doc) =>
      isPremiumRecord({
        ...doc,
        recruiterId: doc.recruiterId ? recruiterMap.get(doc.recruiterId) || {} : null,
      })
    )
    .map((d) => d._id);

  const mongoMatchedIds = fixtures
    .filter((doc) => matchesMongoCondition(doc, mongoFilter))
    .map((d) => d._id);

  assert.deepEqual(mongoMatchedIds, jsMatchedIds);
  assert.deepEqual(mongoMatchedIds, ["1", "2", "3", "4", "5", "6", "7", "8"]);
});

test("F-20 Phase 3: streamed Career Guidance CSV export matches convertToCSV on 550 rows, empty sets, and handles errors", async (t) => {
  const origFind = CareerGuidance.find;
  t.after(() => {
    CareerGuidance.find = origFind;
  });

  const sampleDocs = Array.from({ length: 550 }, (_, idx) => ({
    fullName: `Candidate ${idx + 1}`,
    emailAddress: `cand${idx + 1}@example.com`,
    mobileNumber: `9800000${String(idx).padStart(3, "0")}`,
    bookingDate: "2026-12-19",
    scheduledTime: "11:00 AM",
    bookingStatus: idx % 2 === 0 ? "COMPLETED" : "PENDING",
    callingDate: idx % 3 === 0 ? new Date("2026-12-19T10:30:00.000Z") : null,
    goalsAndChallenges: `Goal, line ${idx + 1}`,
  }));

  let cursorClosed = false;
  CareerGuidance.find = () => ({
    sort: () => ({
      select: () => ({
        lean: () => ({
          cursor: () => ({
            async *[Symbol.asyncIterator]() {
              for (const doc of sampleDocs) {
                yield doc;
              }
            },
            close: async () => {
              cursorClosed = true;
            },
          }),
        }),
      }),
    }),
  });

  const makeStreamRes = () => {
    const res = new EventEmitter();
    res.headers = {};
    res.chunks = [];
    res.statusCode = 200;
    res.writableEnded = false;
    res.destroyed = false;
    res.setHeader = (k, v) => {
      res.headers[k] = v;
    };
    res.attachment = (name) => {
      res.headers["Content-Disposition"] = `attachment; filename="${name}"`;
    };
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.write = (chunk) => {
      res.chunks.push(String(chunk));
      return true;
    };
    res.end = (body) => {
      if (body !== undefined) res.chunks.push(String(body));
      res.writableEnded = true;
      return res;
    };
    res.send = (body) => res.end(body);
    res.destroy = () => {
      res.destroyed = true;
    };
    return res;
  };

  const req = new EventEmitter();
  req.validatedQuery = { status: "COMPLETED" };
  const res = makeStreamRes();

  await new Promise((resolve, reject) => {
    exportGuidanceRequestsController(req, res, (err) => (err ? reject(err) : resolve()));
    res.endOrig = res.end;
    const checkDone = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(checkDone);
        resolve();
      }
    }, 5);
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Content-Type"], "text/csv");
  assert.ok(res.headers["Content-Disposition"]?.includes("career-guidance-"));
  assert.equal(res.chunks.join(""), convertToCSV(sampleDocs));
  assert.equal(cursorClosed, true);

  // Empty export
  CareerGuidance.find = () => ({
    sort: () => ({
      select: () => ({
        lean: () => ({
          cursor: () => ({
            async *[Symbol.asyncIterator]() {},
            close: async () => {},
          }),
        }),
      }),
    }),
  });
  const emptyRes = makeStreamRes();
  await new Promise((resolve, reject) => {
    exportGuidanceRequestsController(new EventEmitter(), emptyRes, (err) => (err ? reject(err) : resolve()));
    const checkDone = setInterval(() => {
      if (emptyRes.writableEnded) {
        clearInterval(checkDone);
        resolve();
      }
    }, 5);
  });
  assert.equal(emptyRes.statusCode, 200);
  assert.equal(emptyRes.chunks.join(""), formatGuidanceCsvChunk([], 0, true));

  // Pre-header cursor failure forwards to next(err)
  CareerGuidance.find = () => ({
    sort: () => ({
      select: () => ({
        lean: () => ({
          cursor: () => ({
            async *[Symbol.asyncIterator]() {
              throw new Error("Simulated cursor failure");
            },
            close: async () => {},
          }),
        }),
      }),
    }),
  });
  const errRes = makeStreamRes();
  const forwardedErr = await new Promise((resolve) => {
    exportGuidanceRequestsController(new EventEmitter(), errRes, (err) => resolve(err));
  });
  assert.equal(forwardedErr.message, "Simulated cursor failure");
});

test("F-20 Phase 4 Part A: base64 company logos upload to Cloudinary, preserve HTTP URLs, and reject invalid magic bytes", async () => {
  const pngBytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngBytes);
  pngBytes.write("IHDR", 12, "ascii");
  const validPngDataUrl = `data:image/png;base64,${pngBytes.toString("base64")}`;

  let uploadCalls = 0;
  const mockUploader = async (buffer, opts) => {
    uploadCalls += 1;
    assert.ok(Buffer.isBuffer(buffer));
    assert.equal(opts.folder, "hireshala/company-logos");
    assert.equal(opts.expectedMimeType, "image/png");
    return { secure_url: "https://res.cloudinary.com/demo/image/upload/hireshala/company-logos/logo-1.png" };
  };

  const resolved = await resolveCompanyPayloadLogos(
    { name: "Acme", logoUrl: validPngDataUrl },
    { uploader: mockUploader, cloudinaryEnabled: true }
  );
  assert.equal(uploadCalls, 1);
  assert.equal(
    resolved.logoUrl,
    "https://res.cloudinary.com/demo/image/upload/hireshala/company-logos/logo-1.png"
  );

  // Existing HTTPS URL passes through without calling uploader
  const existingUrl = await resolveUploadedCompanyLogoValue("https://res.cloudinary.com/demo/existing.png", {
    uploader: mockUploader,
    cloudinaryEnabled: true,
  });
  assert.equal(existingUrl, "https://res.cloudinary.com/demo/existing.png");
  assert.equal(uploadCalls, 1);

  // Disabled Cloudinary keeps validated Data URL cleanly
  const fallbackDataUrl = await resolveUploadedCompanyLogoValue(validPngDataUrl, {
    uploader: mockUploader,
    cloudinaryEnabled: false,
  });
  assert.equal(fallbackDataUrl, validPngDataUrl);
  assert.equal(uploadCalls, 1);

  // Spoofed JPEG MIME with PNG bytes fails before uploader is called
  await assert.rejects(
    () =>
      resolveUploadedCompanyLogoValue(`data:image/jpeg;base64,${pngBytes.toString("base64")}`, {
        uploader: mockUploader,
        cloudinaryEnabled: true,
      }),
    (err) => err.statusCode === 400
  );
  assert.equal(uploadCalls, 1);
});
