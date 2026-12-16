import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";

const {
  notifyManagerOpportunityPosted,
  shouldNotifyManagerOnOpportunitySubmit,
} = await import("../src/modules/job/events/opportunity.events.js");
const { createJobService, updateJobService } = await import(
  "../src/modules/job/services/job.service.js"
);
const { createInternshipService, updateInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);
const { NOTIFICATION_TYPES } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const { JOB_STATUS } = await import("../src/modules/job/models/job.model.js");
const { INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Notification } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const { default: Manager } = await import(
  "../src/modules/admin/hrmanager-management/models/manager.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: JobCounter } = await import(
  "../src/modules/job/models/jobCounter.model.js"
);
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: InternshipCounter } = await import(
  "../src/modules/internship/models/internshipCounter.model.js"
);
const { getManagedOpportunityById } = await import(
  "../src/modules/admin/hrmanager-management/repositories/manager.repository.js"
);
const { getManagedOpportunityById: getManagedOpportunityByIdController } = await import(
  "../src/modules/admin/hrmanager-management/controllers/manager.controller.js"
);

const MANAGER_ID = "65a000000000000000000010";
const MANAGER_USER_ID = "65a000000000000000000011";
const RECRUITER_ID = "65a000000000000000000020";
const RECRUITER_USER_ID = "65a000000000000000000021";
const COMPANY_ID = "65a000000000000000000030";
const JOB_ID = "65a000000000000000000040";
const INTERNSHIP_ID = "65a000000000000000000050";

const originals = {
  notificationCreate: Notification.create,
  managerFindById: Manager.findById,
  managerFindOne: Manager.findOne,
  recruiterFindById: Recruiter.findById,
  recruiterFindOne: Recruiter.findOne,
  companyFindOne: Company.findOne,
  jobCreate: Job.create,
  jobFind: Job.find,
  jobFindById: Job.findById,
  jobFindByIdAndUpdate: Job.findByIdAndUpdate,
  jobFindOne: Job.findOne,
  jobCountDocuments: Job.countDocuments,
  jobCounterUpdateOne: JobCounter.updateOne,
  jobCounterFindOneAndUpdate: JobCounter.findOneAndUpdate,
  internshipCreate: Internship.create,
  internshipFind: Internship.find,
  internshipFindById: Internship.findById,
  internshipFindOne: Internship.findOne,
  internshipCountDocuments: Internship.countDocuments,
  internshipCounterUpdateOne: InternshipCounter.updateOne,
  internshipCounterFindOneAndUpdate: InternshipCounter.findOneAndUpdate,
};

const leanChain = (value) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  sort() {
    return this;
  },
  limit() {
    return this;
  },
  skip() {
    return this;
  },
  lean: async () => value,
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const restoreOriginals = () => {
  Notification.create = originals.notificationCreate;
  Manager.findById = originals.managerFindById;
  Manager.findOne = originals.managerFindOne;
  Recruiter.findById = originals.recruiterFindById;
  Recruiter.findOne = originals.recruiterFindOne;
  Company.findOne = originals.companyFindOne;
  Job.create = originals.jobCreate;
  Job.find = originals.jobFind;
  Job.findById = originals.jobFindById;
  Job.findByIdAndUpdate = originals.jobFindByIdAndUpdate;
  Job.findOne = originals.jobFindOne;
  Job.countDocuments = originals.jobCountDocuments;
  JobCounter.updateOne = originals.jobCounterUpdateOne;
  JobCounter.findOneAndUpdate = originals.jobCounterFindOneAndUpdate;
  Internship.create = originals.internshipCreate;
  Internship.find = originals.internshipFind;
  Internship.findById = originals.internshipFindById;
  Internship.findOne = originals.internshipFindOne;
  Internship.countDocuments = originals.internshipCountDocuments;
  InternshipCounter.updateOne = originals.internshipCounterUpdateOne;
  InternshipCounter.findOneAndUpdate = originals.internshipCounterFindOneAndUpdate;
};

afterEach(restoreOriginals);

test("shouldNotifyManagerOnOpportunitySubmit notifies only once per new submission transition", () => {
  assert.equal(shouldNotifyManagerOnOpportunitySubmit(null, "PUBLISHED"), true);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit(null, "UNDER_REVIEW"), true);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("DRAFT", "PUBLISHED"), true);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("DRAFT", "UNDER_REVIEW"), true);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("PENDING_PAYMENT", "PUBLISHED"), true);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("PENDING_PAYMENT", "UNDER_REVIEW"), true);

  assert.equal(shouldNotifyManagerOnOpportunitySubmit(null, "DRAFT"), false);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit(null, "PENDING_PAYMENT"), false);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("PUBLISHED", "PUBLISHED"), false);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("UNDER_REVIEW", "UNDER_REVIEW"), false);
  assert.equal(shouldNotifyManagerOnOpportunitySubmit("PUBLISHED", "CLOSED"), false);
});

test("notifyManagerOpportunityPosted creates manager notification with real job metadata", async () => {
  const createdPayloads = [];
  Manager.findById = () => leanChain({ _id: MANAGER_ID, userId: MANAGER_USER_ID });
  Notification.create = async (payload) => {
    createdPayloads.push(payload);
    return payload;
  };

  await notifyManagerOpportunityPosted({
    recruiter: {
      _id: RECRUITER_ID,
      manager: MANAGER_ID,
      firstName: "Riya",
      lastName: "Kapoor",
      managedHiringHrId: "HS-HR-204",
    },
    recruiterId: RECRUITER_ID,
    opportunityType: "JOB",
    opportunityId: JOB_ID,
    title: "Senior Backend Engineer",
  });

  assert.equal(createdPayloads.length, 1);
  assert.deepEqual(createdPayloads[0], {
    recipient: MANAGER_USER_ID,
    title: "New Job Opportunity Posted",
    message: 'Riya Kapoor (HS-HR-204) posted "Senior Backend Engineer".',
    type: NOTIFICATION_TYPES.OPPORTUNITY_POSTED,
    metadata: {
      opportunityId: JOB_ID,
      opportunityType: "JOB",
      title: "Senior Backend Engineer",
      hrId: "HS-HR-204",
      recruiterId: RECRUITER_ID,
    },
  });
});

test("notifyManagerOpportunityPosted falls back to fetching recruiter when manager field is omitted and handles internships", async () => {
  const createdPayloads = [];
  Recruiter.findById = () =>
    leanChain({
      _id: RECRUITER_ID,
      manager: MANAGER_ID,
      firstName: "Aarav",
      lastName: "",
      managedHiringHrId: "HS-HR-309",
    });
  Manager.findById = () => leanChain({ _id: MANAGER_ID, userId: MANAGER_USER_ID });
  Notification.create = async (payload) => {
    createdPayloads.push(payload);
    return payload;
  };

  await notifyManagerOpportunityPosted({
    recruiterId: RECRUITER_ID,
    opportunityType: "internship",
    opportunityId: INTERNSHIP_ID,
    title: "Product Design Intern",
  });

  assert.equal(createdPayloads.length, 1);
  assert.equal(createdPayloads[0].title, "New Internship Opportunity Posted");
  assert.equal(
    createdPayloads[0].message,
    'Aarav (HS-HR-309) posted "Product Design Intern".',
  );
  assert.deepEqual(createdPayloads[0].metadata, {
    opportunityId: INTERNSHIP_ID,
    opportunityType: "INTERNSHIP",
    title: "Product Design Intern",
    hrId: "HS-HR-309",
    recruiterId: RECRUITER_ID,
  });
});

test("notifyManagerOpportunityPosted skips unassigned recruiters and swallows errors safely", async () => {
  const createdPayloads = [];
  Notification.create = async (payload) => {
    createdPayloads.push(payload);
    return payload;
  };

  await notifyManagerOpportunityPosted({
    recruiter: { _id: RECRUITER_ID, manager: null },
    recruiterId: RECRUITER_ID,
    opportunityType: "JOB",
    opportunityId: JOB_ID,
    title: "Unassigned Job",
  });
  assert.equal(createdPayloads.length, 0);

  Manager.findById = () => {
    throw new Error("DB temporary failure");
  };
  await assert.doesNotReject(() =>
    notifyManagerOpportunityPosted({
      recruiter: { _id: RECRUITER_ID, manager: MANAGER_ID },
      recruiterId: RECRUITER_ID,
      opportunityType: "JOB",
      opportunityId: JOB_ID,
      title: "Resilient Job",
    }),
  );
});

test("createJobService and updateJobService notify assigned manager only once when draft is submitted", async () => {
  const createdPayloads = [];
  const completeRecruiter = {
    _id: RECRUITER_ID,
    manager: MANAGER_ID,
    isAdminManaged: true,
    isManagedHiringHr: true,
    managedHiringHrId: "HS-HR-501",
    personalEmail: "hr501@hireshala.com",
    companyEmail: "hr501@hireshala.com",
    firstName: "Neha",
    lastName: "Verma",
    companyName: "HireShala",
    contactNumber: "9876543210",
    whatsappNumber: "9876543210",
    designation: "HR Executive",
    workLocation: "Pune",
    jobPostingLimit: 100,
    accountStatus: "ACTIVE",
    deletedOpportunities: [],
  };

  Company.findOne = () => leanChain({ _id: COMPANY_ID, organizationName: "HireShala", website: "https://hireshala.com", logo: "logo.png" });
  Recruiter.findOne = () => leanChain(completeRecruiter);
  Manager.findById = () => leanChain({ _id: MANAGER_ID, userId: MANAGER_USER_ID });
  Notification.create = async (payload) => {
    createdPayloads.push(payload);
    return payload;
  };

  let currentJob = null;
  Job.find = () => leanChain([]);
  Job.findOne = () => leanChain(null);
  Job.countDocuments = async () => 0;
  JobCounter.updateOne = async () => ({ acknowledged: true });
  JobCounter.findOneAndUpdate = () => leanChain({ sequence: 101 });
  Internship.countDocuments = async () => 0;
  Job.create = async (doc) => {
    currentJob = { _id: JOB_ID, recruiterId: RECRUITER_ID, ...doc };
    return currentJob;
  };
  Job.findById = () => leanChain(currentJob);
  Job.findByIdAndUpdate = (_id, update) => {
    currentJob = { ...currentJob, ...update };
    return leanChain(currentJob);
  };

  const user = { id: RECRUITER_USER_ID, role: "recruiter", email: "hr501@hireshala.com" };

  // 1. Draft creation should NOT send notification
  await createJobService({ title: "Cloud Engineer", status: JOB_STATUS.DRAFT }, user);
  assert.equal(createdPayloads.length, 0);

  // 2. Submitting Draft -> PUBLISHED should notify manager once
  await updateJobService(JOB_ID, { status: JOB_STATUS.PUBLISHED, title: "Cloud Engineer" }, user);
  assert.equal(createdPayloads.length, 1);
  assert.equal(createdPayloads[0].recipient, MANAGER_USER_ID);
  assert.equal(createdPayloads[0].metadata.opportunityId, JOB_ID);
  assert.equal(createdPayloads[0].metadata.opportunityType, "JOB");

  // 3. Re-updating already PUBLISHED job should NOT send duplicate notification
  await updateJobService(JOB_ID, { title: "Cloud Engineer Updated", status: JOB_STATUS.PUBLISHED }, user);
  assert.equal(createdPayloads.length, 1);
});

test("createInternshipService and updateInternshipService notify assigned manager only once when internship is submitted", async () => {
  const createdPayloads = [];
  const completeRecruiter = {
    _id: RECRUITER_ID,
    manager: MANAGER_ID,
    isAdminManaged: true,
    isManagedHiringHr: true,
    managedHiringHrId: "HS-HR-502",
    personalEmail: "hr502@hireshala.com",
    companyEmail: "hr502@hireshala.com",
    firstName: "Meera",
    lastName: "Nair",
    companyName: "HireShala",
    contactNumber: "9876543210",
    whatsappNumber: "9876543210",
    designation: "HR Lead",
    workLocation: "Bengaluru",
    jobPostingLimit: 100,
    accountStatus: "ACTIVE",
    deletedOpportunities: [],
  };

  Recruiter.findOne = () => leanChain(completeRecruiter);
  Manager.findById = () => leanChain({ _id: MANAGER_ID, userId: MANAGER_USER_ID });
  Notification.create = async (payload) => {
    createdPayloads.push(payload);
    return payload;
  };
  Job.countDocuments = async () => 0;
  Internship.countDocuments = async () => 0;
  Internship.find = () => leanChain([]);
  Internship.findOne = () => leanChain(null);
  InternshipCounter.updateOne = async () => ({ acknowledged: true });
  InternshipCounter.findOneAndUpdate = () => leanChain({ sequence: 201 });

  let currentInternship = null;
  Internship.create = async (doc) => {
    currentInternship = {
      _id: INTERNSHIP_ID,
      recruiterId: RECRUITER_ID,
      ...doc,
      set(nextFields) {
        Object.assign(this, nextFields);
      },
      async save() {
        return this;
      },
    };
    return currentInternship;
  };
  Internship.findById = () => leanChain(currentInternship);

  const user = { id: RECRUITER_USER_ID, role: "recruiter", email: "hr502@hireshala.com" };
  const company = { _id: COMPANY_ID, organizationName: "HireShala", website: "https://hireshala.com", logo: "logo.png" };

  // 1. Draft creation should NOT send notification
  await createInternshipService(
    { title: "Frontend Intern", status: INTERNSHIP_STATUS.DRAFT },
    user,
    company,
  );
  assert.equal(createdPayloads.length, 0);

  // 2. Submitting Draft -> PUBLISHED should notify manager once
  await updateInternshipService(
    INTERNSHIP_ID,
    { title: "Frontend Intern", status: INTERNSHIP_STATUS.PUBLISHED },
    RECRUITER_USER_ID,
  );
  assert.equal(createdPayloads.length, 1);
  assert.equal(createdPayloads[0].recipient, MANAGER_USER_ID);
  assert.equal(createdPayloads[0].metadata.opportunityId, INTERNSHIP_ID);
  assert.equal(createdPayloads[0].metadata.opportunityType, "INTERNSHIP");

  // 3. Updating published internship again should NOT create duplicate notification
  await updateInternshipService(
    INTERNSHIP_ID,
    { title: "Frontend Intern Updated", status: INTERNSHIP_STATUS.PUBLISHED },
    RECRUITER_USER_ID,
  );
  assert.equal(createdPayloads.length, 1);
});

test("getManagedOpportunityById returns UNDER_REVIEW and PUBLISHED jobs/internships only for the owning Manager", async () => {
  const OTHER_MANAGER_ID = "65a000000000000000000099";

  // Mock manager lookup via userId (findById returns null, findOne returns Manager)
  Manager.findById = () => leanChain(null);
  Manager.findOne = () => leanChain({ _id: MANAGER_ID, userId: MANAGER_USER_ID });

  Job.findOne = () =>
    leanChain({
      _id: JOB_ID,
      title: "Backend Developer",
      status: JOB_STATUS.UNDER_REVIEW,
      recruiterId: {
        _id: RECRUITER_ID,
        manager: MANAGER_ID,
        firstName: "Ananya",
        lastName: "Sharma",
        managedHiringHrId: "HS-HR-101",
      },
    });

  const underReviewJob = await getManagedOpportunityById("job", JOB_ID, {
    managerUserId: MANAGER_USER_ID,
  });
  assert.equal(underReviewJob._id, JOB_ID);
  assert.equal(underReviewJob.status, JOB_STATUS.UNDER_REVIEW);
  assert.equal(underReviewJob.opportunityType, "JOB");

  Internship.findOne = () =>
    leanChain({
      _id: INTERNSHIP_ID,
      title: "Cloud Intern",
      status: INTERNSHIP_STATUS.PUBLISHED,
      recruiterId: {
        _id: RECRUITER_ID,
        manager: MANAGER_ID,
        managedHiringHrId: "HS-HR-101",
      },
    });

  const publishedInternship = await getManagedOpportunityById("internship", INTERNSHIP_ID, {
    managerUserId: MANAGER_USER_ID,
  });
  assert.equal(publishedInternship._id, INTERNSHIP_ID);
  assert.equal(publishedInternship.status, INTERNSHIP_STATUS.PUBLISHED);
  assert.equal(publishedInternship.opportunityType, "INTERNSHIP");

  // Controller enforces ownership for manager role
  const res = {
    statusCode: null,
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
  await getManagedOpportunityByIdController(
    {
      params: { opportunityType: "job", opportunityId: JOB_ID },
      user: { id: MANAGER_USER_ID, role: "manager" },
    },
    res,
    (err) => {
      throw err;
    },
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data._id, JOB_ID);

  // Another manager's opportunity is forbidden (403)
  Job.findOne = () =>
    leanChain({
      _id: JOB_ID,
      title: "Other Manager Job",
      status: JOB_STATUS.UNDER_REVIEW,
      recruiterId: { _id: RECRUITER_ID, manager: OTHER_MANAGER_ID },
    });
  await assert.rejects(
    () =>
      getManagedOpportunityById("job", JOB_ID, {
        managerUserId: MANAGER_USER_ID,
      }),
    (err) => err.statusCode === 403,
  );

  // Invalid type / ID / not found validation
  await assert.rejects(
    () => getManagedOpportunityById("contract", JOB_ID, { managerUserId: MANAGER_USER_ID }),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () => getManagedOpportunityById("job", "not-an-object-id", { managerUserId: MANAGER_USER_ID }),
    (err) => err.statusCode === 400,
  );
  Job.findOne = () => leanChain(null);
  await assert.rejects(
    () => getManagedOpportunityById("job", JOB_ID, { managerUserId: MANAGER_USER_ID }),
    (err) => err.statusCode === 404,
  );
});
