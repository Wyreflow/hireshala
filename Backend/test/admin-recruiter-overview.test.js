import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Application } = await import("../src/modules/application/models/application.model.js");
const { default: Candidate } = await import("../src/modules/candidate/models/candidate.model.js");
const { default: RecruiterAccessAction } = await import("../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js");
const {
  getRecruiterOverviewService,
  updateRecruiterCompanyService,
  updateRecruiterProfileService,
} = await import(
  "../src/modules/admin/recruiter-management/services/recruiter-overview.service.js"
);
const {
  getRecruiterOverviewController,
  updateRecruiterProfileController,
} = await import(
  "../src/modules/admin/recruiter-management/controllers/recruiter-overview.controller.js"
);
const {
  buildRecruiterStats,
  isPaidPost,
  toHiredStatus,
  toOpportunityType,
  getSelectedAt,
  mapHiredCandidate,
  mapRecruiterProfile,
  mapRecruiterCompany,
} = await import("../src/modules/admin/recruiter-management/utils/recruiter-overview.utils.js");

const oid = () => new mongoose.Types.ObjectId();

const withStubs = async (stubs, fn) => {
  const originals = stubs.map(([target, key]) => target[key]);
  stubs.forEach(([target, key, impl]) => {
    target[key] = impl;
  });
  try {
    return await fn();
  } finally {
    stubs.forEach(([target, key], i) => {
      target[key] = originals[i];
    });
  }
};

/** A query stand-in: supports the chain the repositories use and resolves to `result`. */
const query = (result) => {
  const q = {
    select: () => q,
    sort: () => q,
    populate: () => q,
    lean: async () => result,
  };
  return q;
};

test("a post is paid when it is flagged paid or on the premium plan", () => {
  assert.equal(isPaidPost({ isPaid: true }), true);
  assert.equal(isPaidPost({ plan: "PREMIUM" }), true);
  assert.equal(isPaidPost({ postingPlan: "premium" }), true);
  assert.equal(isPaidPost({ plan: "FREE", postingPlan: "free" }), false);
  assert.equal(isPaidPost({}), false);
});

test("stats ignore drafts and split the rest into free and paid", () => {
  const stats = buildRecruiterStats({
    jobs: [{ status: "PUBLISHED" }, { status: "DRAFT" }, { status: "UNDER_REVIEW", isPaid: true }],
    internships: [{ status: "PUBLISHED" }, { status: "CLOSED", plan: "PREMIUM" }],
    totalApplications: 40,
    totalHired: 3,
  });

  assert.deepEqual(stats, {
    totalApplications: 40,
    totalHired: 3,
    totalPosts: 4,
    freePosts: 2,
    paidPosts: 2,
  });
});

test("stats are all zero for a recruiter with no activity", () => {
  assert.deepEqual(buildRecruiterStats({ jobs: [], internships: [], totalApplications: 0, totalHired: 0 }), {
    totalApplications: 0,
    totalHired: 0,
    totalPosts: 0,
    freePosts: 0,
    paidPosts: 0,
  });
});

test("hired statuses and opportunity types get readable labels", () => {
  assert.equal(toHiredStatus("JOINED"), "Joined");
  assert.equal(toHiredStatus("JOINING_PENDING"), "Joining Pending");
  assert.equal(toHiredStatus("OFFER_ACCEPTED"), "Joining Pending");
  assert.equal(toHiredStatus("SELECTED"), "Selected");
  assert.equal(toHiredStatus("ACCEPTED"), "Selected");

  assert.equal(toOpportunityType({}, true), "Internship");
  assert.equal(toOpportunityType({ employmentType: "CONTRACT" }, false), "Contract");
  assert.equal(toOpportunityType({ employmentType: "FULL_TIME" }, false), "Full-Time");
  assert.equal(toOpportunityType(undefined, false), "Full-Time");
});

test("the selected date is the first hired step, then the last update", () => {
  const first = new Date("2026-10-18T10:00:00Z");
  const withHistory = {
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    statusHistory: [
      { status: "APPLIED", changedAt: new Date("2026-10-01T00:00:00Z") },
      { status: "SELECTED", changedAt: first },
      { status: "JOINING_PENDING", changedAt: new Date("2026-10-25T00:00:00Z") },
    ],
  };

  assert.equal(getSelectedAt(withHistory), first);
  assert.equal(getSelectedAt({ updatedAt: "u", statusHistory: [] }), "u");
  assert.equal(getSelectedAt({ createdAt: "c" }), "c");
  assert.equal(getSelectedAt({}), null);
});

test("a hired candidate row uses the profile name, user email and the real post", () => {
  const userId = oid();
  const application = {
    _id: oid(),
    status: "JOINING_PENDING",
    joiningDate: new Date("2026-11-10T00:00:00Z"),
    updatedAt: new Date("2026-10-21T00:00:00Z"),
    candidateId: { _id: userId, email: "asha@example.com", firstName: "A", lastName: "B" },
  };

  const row = mapHiredCandidate(application, { firstName: "Asha", lastName: "Rao" }, { title: "SDE" }, false);

  assert.equal(row.name, "Asha Rao");
  assert.equal(row.email, "asha@example.com");
  assert.equal(row.candidateId, `HS${String(userId).slice(-6).toUpperCase()}`);
  assert.equal(row.role, "SDE");
  assert.equal(row.type, "Full-Time");
  assert.equal(row.status, "Joining Pending");
  assert.equal(row.joiningDate, application.joiningDate);
});

test("a hired candidate row falls back safely when data is missing", () => {
  const row = mapHiredCandidate({ _id: oid(), status: "SELECTED", candidateId: { firstName: "Sam", lastName: "Lee" } }, undefined, undefined, true);

  assert.equal(row.name, "Sam Lee");
  assert.equal(row.email, "");
  assert.equal(row.role, "Opportunity");
  assert.equal(row.type, "Internship");
  assert.equal(row.joiningDate, null);

  assert.equal(mapHiredCandidate({ _id: oid() }, undefined, undefined, false).name, "Candidate");
});

test("the recruiter profile comes from the saved record, with older field names as fallback", () => {
  const profile = mapRecruiterProfile({
    firstName: "Krushna",
    lastName: "Pawar",
    designation: "tester",
    employeeId: "12",
    personalEmail: "k@example.com",
    userId: { email: "login@example.com" },
    contactNo: "9576767654",
    whatsappNo: "9576767655",
    linkedinUrl: "https://linkedin.com/in/k",
    location: "Pune",
    governmentIdType: "Aadhaar",
    idNumber: "1234",
    accountType: "corporate",
    createdAt: "2026-09-30",
  });

  assert.equal(profile.loginEmail, "login@example.com");
  assert.equal(profile.contactNumber, "9576767654");
  assert.equal(profile.whatsappNumber, "9576767655");
  assert.equal(profile.workLocation, "Pune");
  assert.equal(profile.idProofType, "Aadhaar");
  assert.equal(profile.joinedAt, "2026-09-30");
  assert.equal(mapRecruiterProfile({}).firstName, "");
  assert.equal(mapRecruiterProfile({}).joinedAt, null);
});

test("company details come from the company record and fall back to the recruiter", () => {
  const company = mapRecruiterCompany(
    {
      organizationName: "Edunova",
      officialEmail: "hr@edunova.com",
      contactNumber: "111",
      whatsappNumber: "222",
      website: "https://edunova.com",
      linkedin: "https://linkedin.com/company/edunova",
      instagram: "edunova",
      registrationNumber: "R1",
      cinNumber: "C1",
      yearFounded: "2018",
      companySize: "11-50",
      industry: "EdTech",
      headquartersLocation: "Pune",
      fullAddress: "Baner, Pune",
      logo: "logo.png",
    },
    { companyName: "Ignored" }
  );

  assert.equal(company.name, "Edunova");
  assert.equal(company.headquarters, "Pune");
  assert.equal(company.fullAddress, "Baner, Pune");
  assert.equal(company.instagram, "edunova");

  const fallback = mapRecruiterCompany(null, {
    companyName: "Solo Co",
    companyEmail: "solo@co.com",
    website: "https://solo.co",
    companySize: "1-10",
    industry: "Retail",
    location: "Delhi",
  });

  assert.equal(fallback.name, "Solo Co");
  assert.equal(fallback.officialEmail, "solo@co.com");
  assert.equal(fallback.headquarters, "Delhi");
  assert.equal(fallback.cinNumber, "");
});

const overviewStubs = ({ recruiter, company, jobs, internships, count, hired, candidates, access = [] }) => [
  [Recruiter, "findById", () => query(recruiter)],
  [Company, "findById", () => query(company)],
  [Company, "findOne", () => query(company)],
  [Job, "find", () => query(jobs)],
  [Internship, "find", () => query(internships)],
  [Application, "countDocuments", async () => count],
  [Application, "find", () => query(hired)],
  [Candidate, "find", () => query(candidates)],
  [RecruiterAccessAction, "aggregate", async () => access],
];

test("the overview service throws 404 when the recruiter does not exist", async () => {
  await withStubs([[Recruiter, "findById", () => query(null)]], async () => {
    await assert.rejects(() => getRecruiterOverviewService(String(oid())), { statusCode: 404 });
  });
});

test("the overview service joins profile, company, counts and hired candidates", async () => {
  const recruiterId = oid();
  const jobId = oid();
  const internshipId = oid();
  const userA = oid();
  const userB = oid();

  const stubs = overviewStubs({
    recruiter: { _id: recruiterId, firstName: "Krushna", lastName: "Pawar", companyName: "Edunova", companyId: oid() },
    company: { organizationName: "Edunova", yearFounded: "2018" },
    jobs: [{ _id: jobId, title: "SDE", status: "PUBLISHED", employmentType: "FULL_TIME" }],
    internships: [{ _id: internshipId, title: "UI Intern", status: "PUBLISHED", isPaid: true }],
    count: 12,
    hired: [
      { _id: oid(), jobId, status: "SELECTED", candidateId: { _id: userA, email: "a@x.com" } },
      { _id: oid(), internshipId, status: "JOINED", candidateId: { _id: userB, email: "b@x.com" } },
    ],
    candidates: [{ userId: userA, firstName: "Asha", lastName: "Rao" }],
    access: [{ _id: recruiterId, status: "blocked", reason: "Fake documents" }],
  });

  await withStubs(stubs, async () => {
    const overview = await getRecruiterOverviewService(String(recruiterId));

    assert.deepEqual(overview.access, { status: "blocked", reason: "Fake documents" });
    assert.equal(overview.profile.firstName, "Krushna");
    assert.equal(overview.company.name, "Edunova");
    assert.equal(overview.company.yearFounded, "2018");
    assert.deepEqual(overview.stats, {
      totalApplications: 12,
      totalHired: 2,
      totalPosts: 2,
      freePosts: 1,
      paidPosts: 1,
    });
    assert.equal(overview.hiredCandidates.length, 2);
    assert.equal(overview.hiredCandidates[0].name, "Asha Rao");
    assert.equal(overview.hiredCandidates[0].role, "SDE");
    assert.equal(overview.hiredCandidates[0].type, "Full-Time");
    assert.equal(overview.hiredCandidates[1].role, "UI Intern");
    assert.equal(overview.hiredCandidates[1].type, "Internship");
    assert.equal(overview.hiredCandidates[1].status, "Joined");
  });
});

test("a recruiter with no company link falls back to the company that points at them", async () => {
  const recruiterId = oid();
  const stubs = overviewStubs({
    recruiter: { _id: recruiterId, firstName: "Sam", lastName: "Lee", companyName: "Solo" },
    company: { organizationName: "Solo Records" },
    jobs: [],
    internships: [],
    count: 0,
    hired: [],
    candidates: [],
  });

  await withStubs(stubs, async () => {
    const overview = await getRecruiterOverviewService(String(recruiterId));

    assert.deepEqual(overview.access, { status: "active", reason: "" });
    assert.equal(overview.company.name, "Solo Records");
    assert.equal(overview.stats.totalPosts, 0);
    assert.deepEqual(overview.hiredCandidates, []);
  });
});

test("a recruiter whose linked company record is missing uses the company that points at them", async () => {
  const recruiterId = oid();
  const stubs = overviewStubs({
    recruiter: { _id: recruiterId, firstName: "Sam", lastName: "Lee", companyId: oid(), companyName: "Solo" },
    company: null,
    jobs: [],
    internships: [],
    count: 0,
    hired: [],
    candidates: [],
  });

  await withStubs(stubs, async () => {
    const overview = await getRecruiterOverviewService(String(recruiterId));

    assert.equal(overview.company.name, "Solo");
  });
});

const runController = async (recruiterId) => {
  const res = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  let error;
  await getRecruiterOverviewController({ params: { recruiterId } }, res, (e) => {
    error = e;
  });
  return { res, error };
};

test("the controller rejects an invalid recruiter id", async () => {
  const { error } = await runController("not-an-id");

  assert.equal(error.statusCode, 400);
});

test("the controller returns the overview with a 200", async () => {
  const recruiterId = oid();
  const stubs = overviewStubs({
    recruiter: { _id: recruiterId, firstName: "Sam", lastName: "Lee", companyName: "Solo" },
    company: null,
    jobs: [],
    internships: [],
    count: 0,
    hired: [],
    candidates: [],
  });

  await withStubs(stubs, async () => {
    const { res, error } = await runController(String(recruiterId));

    assert.equal(error, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.profile.firstName, "Sam");
  });
});

test("updateRecruiterProfileService and controller persist admin edits to that recruiter", async () => {
  const recruiterId = oid();
  let saved = false;
  const recruiterDoc = {
    _id: recruiterId,
    firstName: "Old",
    lastName: "Name",
    personalEmail: "old@example.com",
    contactNumber: "1111111111",
    whatsappNumber: "1111111111",
    designation: "HR",
    employeeId: "EMP1",
    workLocation: "Pune",
    linkedinUrl: "",
    userId: { email: "login@example.com" },
    async save() {
      saved = true;
    },
    toObject() {
      return { ...this };
    },
  };

  await withStubs(
    [[Recruiter, "findById", () => ({ populate: async () => recruiterDoc })]],
    async () => {
      const res = {
        statusCode: 0,
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        },
      };
      let error;
      await updateRecruiterProfileController(
        {
          params: { recruiterId: String(recruiterId) },
          validatedBody: {
            firstName: "New",
            lastName: "Recruiter",
            personalEmail: "new@example.com",
            contactNumber: "9876543210",
            whatsappNumber: "9876543211",
            designation: "Lead HR",
            employeeId: "EMP99",
            workLocation: "Bengaluru",
            linkedinUrl: "https://linkedin.com/in/new-recruiter",
          },
        },
        res,
        (e) => {
          error = e;
        }
      );

      assert.equal(error, undefined);
      assert.equal(saved, true);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.data.profile.firstName, "New");
      assert.equal(res.body.data.profile.workLocation, "Bengaluru");
      assert.equal(recruiterDoc.contactNo, "9876543210");
      assert.equal(recruiterDoc.whatsappNo, "9876543211");
      assert.equal(recruiterDoc.location, "Bengaluru");
    }
  );
});

test("updateRecruiterCompanyService isolates shared/legacy company into a recruiter-specific record without mutating the shared company", async () => {
  const recAId = oid();
  const sharedCompanyId = oid();
  const isolatedCompanyId = oid();
  let sharedMutated = false;
  let createdPayload = null;

  const recADoc = {
    _id: recAId,
    companyId: sharedCompanyId,
    companyName: "A1",
    accountStatus: "approved",
    async save() {},
    toObject() {
      return { ...this };
    },
  };

  const sharedCompany = {
    _id: sharedCompanyId,
    organizationName: "A1",
    officialEmail: "old@a1.com",
    contactNumber: "9999999999",
    location: "Pune",
    verificationStatus: "verified",
    createdBy: oid(),
    createdByModel: "Recruiter",
  };

  await withStubs(
    [
      [Recruiter, "findById", async () => recADoc],
      [Company, "findById", () => query(sharedCompany)],
      [Recruiter, "exists", async () => ({ _id: oid() })],
      [
        Company,
        "findByIdAndUpdate",
        async () => {
          sharedMutated = true;
          return sharedCompany;
        },
      ],
      [
        Company,
        "create",
        async (doc) => {
          createdPayload = doc;
          return { ...doc, _id: isolatedCompanyId };
        },
      ],
    ],
    async () => {
      const result = await updateRecruiterCompanyService(String(recAId), {
        organizationName: "A1",
        officialEmail: "recA@a1.com",
      });

      assert.equal(sharedMutated, false);
      assert.equal(createdPayload.officialEmail, "recA@a1.com");
      assert.equal(String(createdPayload.createdBy), String(recAId));
      assert.equal(createdPayload.showInDirectory, false);
      assert.equal(String(recADoc.companyId), String(isolatedCompanyId));
      assert.equal(result.company.officialEmail, "recA@a1.com");
      assert.equal(result.company.isListed, false);
    }
  );
});

test("getRecruiterOverviewService marks company.isListed true only for listed Partner Companies", async () => {
  const recruiterId = oid();
  const companyId = oid();

  await withStubs(
    overviewStubs({
      recruiter: { _id: recruiterId, firstName: "A", lastName: "B", companyName: "Wyreflow", companyId },
      company: { _id: companyId, organizationName: "Wyreflow", verificationStatus: "VERIFIED", showInDirectory: true },
      jobs: [],
      internships: [],
      count: 0,
      hired: [],
      candidates: [],
    }),
    async () => {
      const overview = await getRecruiterOverviewService(String(recruiterId));
      assert.equal(overview.company.isListed, true);
    }
  );

  await withStubs(
    overviewStubs({
      recruiter: { _id: recruiterId, firstName: "A", lastName: "B", companyName: "Wyreflow", companyId },
      company: { _id: companyId, organizationName: "Wyreflow", verificationStatus: "PENDING", showInDirectory: true },
      jobs: [],
      internships: [],
      count: 0,
      hired: [],
      candidates: [],
    }),
    async () => {
      const overview = await getRecruiterOverviewService(String(recruiterId));
      assert.equal(overview.company.isListed, false);
    }
  );
});

test("getRecruiterOverviewService exposes incomplete profileCompletion and companyCompletion for signup-only recruiters", async () => {
  const recruiterId = oid();
  const sharedCompanyId = oid();

  await withStubs(
    overviewStubs({
      recruiter: {
        _id: recruiterId,
        firstName: "Ronit",
        lastName: "Patel",
        companyName: "Amazon",
        personalEmail: "58patelronit@gmail.com",
        workLocation: "Global",
        accountStatus: "under_review",
        companyId: sharedCompanyId,
      },
      company: {
        _id: sharedCompanyId,
        organizationName: "Amazon",
        officialEmail: "hr@amazon.com",
        contactNumber: "9876543210",
        industry: "Technology",
        companySize: "1000+",
        headquartersLocation: "Bengaluru",
        fullAddress: "Bengaluru",
        verificationStatus: "VERIFIED",
        createdBy: oid(),
        createdByModel: "Recruiter",
      },
      jobs: [],
      internships: [],
      count: 0,
      hired: [],
      candidates: [],
    }),
    async () => {
      const overview = await getRecruiterOverviewService(String(recruiterId));
      assert.equal(overview.profileCompletion.completed, false);
      assert.ok(overview.profileCompletion.incomplete.includes("Contact number"));
      assert.ok(overview.profileCompletion.incomplete.includes("Designation"));
      assert.equal(overview.companyCompletion.completed, false);
    }
  );
});
