import test, { mock } from "node:test";
import assert from "node:assert/strict";

const now = new Date();
const currentYear = now.getFullYear();
const currentMonth = now.getMonth();
const thisMonthDate = new Date(currentYear, currentMonth, 5, 10, 0, 0);
const earlierThisYearDate = new Date(
  currentYear,
  currentMonth > 0 ? currentMonth - 1 : 0,
  2,
  10,
  0,
  0
);
const lastYearDate = new Date(currentYear - 1, 5, 10, 10, 0, 0);

const sampleJobs = [
  {
    _id: "6b21751977ece1643f1adc79",
    title: "Software Development Engineer",
    isManaged: true,
    status: "PUBLISHED",
    createdAt: lastYearDate,
    publishedAt: lastYearDate,
    recruiterId: {
      _id: "rec-1",
      firstName: "Asha",
      lastName: "Verma",
      isManagedHiringHr: true,
      recruiterUniqueId: "HSR39A5C9",
      managedHiringHrId: "HR-101",
      contactNumber: "9876543210",
      companyEmail: "asha@acme.com",
    },
    companyId: { organizationName: "Acme" },
    location: { city: "Bengaluru", country: "India" },
    package: { minCTC: 800000, maxCTC: 1200000 },
    numberOfOpenings: 2,
    aboutTheRole:
      "<p>Build <strong>robust</strong> APIs &amp; systems</p><ul><li>Own services</li><li>Write tests</li></ul>",
  },
  {
    _id: "6b218987e9717486c8809784",
    title: "Frontend Developer",
    postedByType: "MANAGED_BY_HIRESHALA",
    postingPlan: "PREMIUM",
    status: "CLOSED",
    createdAt: thisMonthDate,
    publishedAt: thisMonthDate,
    recruiterId: {
      _id: "rec-2",
      firstName: "Ravi",
      lastName: "Kumar",
      recruiterUniqueId: "EMS230",
      contactNumber: "9857741236",
      companyEmail: "ravi@acme.com",
    },
    companyId: { organizationName: "Acme" },
    location: { city: "Pune", country: "India" },
    package: { isNotDisclosed: true },
    numberOfOpenings: 1,
    aboutTheRole: "Build UI",
  },
  {
    _id: "non-premium-job",
    title: "Free Standard Job",
    isManaged: false,
    postingPlan: "FREE",
    status: "PUBLISHED",
    createdAt: thisMonthDate,
    recruiterId: { _id: "rec-3", firstName: "Free", lastName: "User" },
    companyId: { organizationName: "FreeCo" },
  },
  {
    _id: "paid-standard-job",
    title: "Paid Standard Job",
    isManaged: false,
    postedByType: "COMPANY",
    postingPlan: "PREMIUM",
    plan: "PREMIUM",
    status: "PUBLISHED",
    createdAt: thisMonthDate,
    recruiterId: { _id: "rec-4", firstName: "Paid", lastName: "User" },
    companyId: { organizationName: "PaidCo" },
  },
];

const sampleInternships = [
  {
    _id: "6b218042533f7617b9c60100",
    title: "Data Science Intern",
    postedByType: "MANAGED_BY_HIRESHALA",
    status: "PUBLISHED",
    createdAt: earlierThisYearDate,
    publishedAt: earlierThisYearDate,
    recruiterId: {
      _id: "rec-4",
      firstName: "Harleen",
      lastName: "Keswani",
      managedHiringHrId: "HR-1116",
      contactNumber: "9479488300",
      personalEmail: "harleen@gmail.com",
    },
    companyId: { organizationName: "Wyreflow" },
    location: "Remote",
    stipend: { min: 15000, max: 20000 },
    numberOfOpenings: 3,
    aboutRole: "Analyze <em>data</em> &amp; report findings",
  },
];

const makeChain = (rows) => ({
  populate() {
    return this;
  },
  lean: async () => rows,
});

mock.module(
  new URL("../src/modules/job/models/job.model.js", import.meta.url).href,
  {
    defaultExport: { find: () => makeChain(sampleJobs) },
    namedExports: {
      JOB_STATUS: { PUBLISHED: "PUBLISHED" },
      JOB_POSTED_BY_TYPES: { MANAGED_BY_HIRESHALA: "MANAGED_BY_HIRESHALA" },
    },
  }
);

mock.module(
  new URL("../src/modules/internship/models/internship.model.js", import.meta.url).href,
  {
    defaultExport: { find: () => makeChain(sampleInternships) },
    namedExports: {
      INTERNSHIP_STATUS: { PUBLISHED: "PUBLISHED" },
      INTERNSHIP_POSTED_BY_TYPES: { MANAGED_BY_HIRESHALA: "MANAGED_BY_HIRESHALA" },
    },
  }
);

mock.module(
  new URL("../src/modules/application/models/application.model.js", import.meta.url).href,
  {
    defaultExport: {
      aggregate: async () => [
        {
          _id: { opportunityId: "6b21751977ece1643f1adc79", date: "2026-01-01" },
          count: 2,
        },
        {
          _id: { opportunityId: "6b218987e9717486c8809784", date: "2026-01-02" },
          count: 1,
        },
        {
          _id: { opportunityId: "6b218042533f7617b9c60100", date: "2026-01-03" },
          count: 5,
        },
      ],
    },
    namedExports: {
      Status: {
        APPLIED: "APPLIED",
        UNDER_REVIEW: "UNDER_REVIEW",
        INTERVIEW_SCHEDULED: "INTERVIEW_SCHEDULED",
        SELECTED: "SELECTED",
        ACCEPTED: "ACCEPTED",
        OFFER_ACCEPTED: "OFFER_ACCEPTED",
        JOINING_PENDING: "JOINING_PENDING",
        JOINED: "JOINED",
        REJECTED: "REJECTED",
        WITHDRAWN: "WITHDRAWN",
        OFFER_DECLINED: "OFFER_DECLINED",
        NOT_JOINED: "NOT_JOINED",
      },
    },
  }
);

mock.module(
  new URL("../src/modules/interview/models/interview.model.js", import.meta.url).href,
  {
    defaultExport: {
      aggregate: async () => [],
    },
  }
);

const { getPremiumOpportunitiesService } = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.service.js"
);

test("assigns sequential HSPO1, HSPO2, HSPO3 IDs and returns full All stats", async () => {
  const result = await getPremiumOpportunitiesService({ type: "All" });

  assert.equal(result.opportunities.length, 3);
  assert.deepEqual(
    result.opportunities.map((o) => o.jobId),
    ["HSPO3", "HSPO2", "HSPO1"]
  );
  assert.equal(result.stats.totalOpportunities, 3);
  assert.equal(result.stats.active, 2);
  assert.equal(result.stats.inactive, 1);
  assert.equal(result.stats.totalApplications, 8);
  const ashaOpp = result.opportunities.find((o) => o.recruiterName === "Asha Verma");
  assert.equal(ashaOpp.recruiterId, "HR-101");
});

test("Jobs tab returns only premium jobs and job-specific KPI stats", async () => {
  const result = await getPremiumOpportunitiesService({ type: "Job" });

  assert.equal(result.opportunities.length, 2);
  assert.ok(result.opportunities.every((o) => o.type === "Job"));
  assert.deepEqual(
    result.opportunities.map((o) => o.jobId),
    ["HSPO3", "HSPO1"]
  );
  assert.equal(result.stats.totalOpportunities, 2);
  assert.equal(result.stats.active, 1);
  assert.equal(result.stats.inactive, 1);
  assert.equal(result.stats.totalApplications, 3);
  assert.equal(result.pagination.total, 2);
});

test("Internships tab returns only premium internships and internship-specific KPI stats", async () => {
  const result = await getPremiumOpportunitiesService({ type: "Internship" });

  assert.equal(result.opportunities.length, 1);
  assert.equal(result.opportunities[0].type, "Internship");
  assert.equal(result.opportunities[0].jobId, "HSPO2");
  assert.equal(result.stats.totalOpportunities, 1);
  assert.equal(result.stats.active, 1);
  assert.equal(result.stats.inactive, 0);
  assert.equal(result.stats.totalApplications, 5);
  assert.equal(result.pagination.total, 1);
});

test("supports searching by HSPO ID and filtering by status", async () => {
  const byId = await getPremiumOpportunitiesService({ search: "HSPO2" });
  assert.equal(byId.opportunities.length, 1);
  assert.equal(byId.opportunities[0].title || byId.opportunities[0].profile, "Data Science Intern");

  const inactiveOnly = await getPremiumOpportunitiesService({ type: "Job", status: "Inactive" });
  assert.equal(inactiveOnly.opportunities.length, 1);
  assert.equal(inactiveOnly.opportunities[0].jobId, "HSPO3");
  assert.equal(inactiveOnly.stats.totalOpportunities, 2);
});

test("returns premium opportunity descriptions as readable plain text", async () => {
  const result = await getPremiumOpportunitiesService({ type: "All" });
  const job = result.opportunities.find(
    (opportunity) => opportunity.profile === "Software Development Engineer"
  );
  const internship = result.opportunities.find(
    (opportunity) => opportunity.type === "Internship"
  );

  assert.equal(
    job.description,
    "Build robust APIs & systems\n- Own services\n- Write tests"
  );
  assert.equal(internship.description, "Analyze data & report findings");
});

test("prefers canonical jobId and internshipId over fallback HSPO IDs when present", async () => {
  sampleJobs[0].jobId = "HSPJ42";
  sampleInternships[0].internshipId = "HSPI17";
  try {
    const result = await getPremiumOpportunitiesService({ type: "All" });
    const job = result.opportunities.find((o) => o.id === sampleJobs[0]._id);
    const internship = result.opportunities.find((o) => o.id === sampleInternships[0]._id);
    assert.equal(job?.jobId, "HSPJ42");
    assert.equal(internship?.jobId, "HSPI17");
  } finally {
    delete sampleJobs[0].jobId;
    delete sampleInternships[0].internshipId;
  }
});
