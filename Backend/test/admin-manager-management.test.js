import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

// Validations
import {
  createManagerSchema,
  updateManagerSchema,
  assignHrSchema,
  unassignHrSchema,
  validateCreateManager,
  validateUpdateManager,
  validateAssignHr,
  validateUnassignHr,
  setTargetSchema,
  validateSetTarget,
} from "../src/modules/admin/hrmanager-management/validations/manager.validation.js";

// Controllers
import {
  createManager as createManagerCtrl,
  getAllManagers as getAllManagersCtrl,
  getManagerStats as getManagerStatsCtrl,
  getManagerById as getManagerByIdCtrl,
  updateManager as updateManagerCtrl,
  toggleManagerStatus as toggleManagerStatusCtrl,
  deleteManager as deleteManagerCtrl,
  assignHr as assignHrCtrl,
  unassignHr as unassignHrCtrl,
  getManagerPortalDashboard as getManagerPortalDashboardCtrl,
  setHrTarget as setHrTargetCtrl,
  getTargetHistory as getTargetHistoryCtrl,
  getHrJobPosts as getHrJobPostsCtrl,
} from "../src/modules/admin/hrmanager-management/controllers/manager.controller.js";

// Service
import managerService from "../src/modules/admin/hrmanager-management/services/manager.service.js";

// Repositories
import * as managerRepo from "../src/modules/admin/hrmanager-management/repositories/manager.repository.js";
import * as authRepo from "../src/modules/auth/repositories/auth.repository.js";
import { formatHrRecord } from "../src/modules/admin/recruiter-management/repositories/managed-hr-management.repository.js";

// Models
import Manager from "../src/modules/admin/hrmanager-management/models/manager.model.js";
import Counter from "../src/modules/admin/hrmanager-management/models/counter.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import Application from "../src/modules/application/models/application.model.js";
import Job from "../src/modules/job/models/job.model.js";
import Internship from "../src/modules/internship/models/internship.model.js";
import Target from "../src/modules/admin/hrmanager-management/models/target.model.js";
import ApiError from "../src/utils/apiError.util.js";

/* =========================================================================
   1. VALIDATION SCHEMA & MIDDLEWARE TESTS
   ========================================================================= */

test("createManagerSchema validates correct manager creation input", () => {
  const input = {
    fullName: "Rohan Verma",
    email: "rohan.v@example.com",
    mobileNumber: "9876543210",
    password: "Password@123",
    confirmPassword: "Password@123",
    status: "active",
    expiryDate: "2026-12-31",
  };
  const result = createManagerSchema.safeParse(input);
  assert.equal(result.success, true);
});

test("createManagerSchema accepts alternate field names name and mobile", () => {
  const input = {
    name: "Aman Gupta",
    email: "aman@example.com",
    mobile: "9123456789",
    password: "Password@123",
    confirmPassword: "Password@123",
    status: "Active",
  };
  const result = createManagerSchema.safeParse(input);
  assert.equal(result.success, true);
});

test("createManagerSchema rejects mismatched passwords", () => {
  const input = {
    fullName: "Rohan Verma",
    email: "rohan.v@example.com",
    mobileNumber: "9876543210",
    password: "Password@123",
    confirmPassword: "DifferentPassword@123",
    status: "active",
  };
  const result = createManagerSchema.safeParse(input);
  assert.equal(result.success, false);
});

test("createManagerSchema rejects invalid emails and weak passwords", () => {
  assert.equal(createManagerSchema.safeParse({ email: "invalid", password: "123" }).success, false);
});

test("createManagerSchema enforces alphabetic fullName, strict multi-TLD email, and strong password rules", () => {
  const base = {
    fullName: "Rohan Verma",
    email: "rohan@company.co.in",
    mobileNumber: "9876543210",
    password: "Password@123",
    confirmPassword: "Password@123",
  };

  for (const goodEmail of ["rohan@company.com", "rohan@org.in", "rohan@firm.org", "rohan@app.io"]) {
    assert.equal(
      createManagerSchema.safeParse({ ...base, email: goodEmail }).success,
      true,
      `expected ${goodEmail} to pass`
    );
  }

  for (const badEmail of ["rohan@company..com", "rohan@gmial.com", `${"a".repeat(245)}@company.com`]) {
    assert.equal(
      createManagerSchema.safeParse({ ...base, email: badEmail }).success,
      false,
      `expected ${badEmail} to fail`
    );
  }

  for (const badName of ["R", "R".repeat(101), "Rohan 123", "Rohan@Mgr", "---"]) {
    assert.equal(
      createManagerSchema.safeParse({ ...base, fullName: badName }).success,
      false,
      `expected name ${badName} to fail`
    );
  }

  for (const weakPass of [
    "Short@1",
    "lowercase@1",
    "UPPERCASE@1",
    "NoDigit@Pass",
    "NoSpecial123",
    "Space Pass1A",
    `Strong@1${"x".repeat(121)}`,
  ]) {
    assert.equal(
      createManagerSchema.safeParse({ ...base, password: weakPass, confirmPassword: weakPass }).success,
      false,
      `expected weak password ${weakPass} to fail`
    );
  }
});

test("updateManagerSchema validates partial update payloads", () => {
  const input = {
    fullName: "Vikram Sharma Updated",
    mobile: "9988776655",
    status: "inactive",
    expiryDate: null,
  };
  const result = updateManagerSchema.safeParse(input);
  assert.equal(result.success, true);
});

test("assignHrSchema validates recruiter and manager identifiers", () => {
  const valid = assignHrSchema.safeParse({
    recruiterId: "64f1234567890abcdef12345",
    managerId: "HSMG-001",
  });
  assert.equal(valid.success, true);

  const invalid = assignHrSchema.safeParse({
    recruiterId: "",
    managerId: "HSMG-001",
  });
  assert.equal(invalid.success, false);
});

test("unassignHrSchema requires recruiterId", () => {
  assert.equal(unassignHrSchema.safeParse({ recruiterId: "HS-HR-101" }).success, true);
  assert.equal(unassignHrSchema.safeParse({}).success, false);
});

test("validation middlewares pass or call next with error", async () => {
  const nextCalls = [];
  const next = (err) => nextCalls.push(err);

  // validateCreateManager
  const validReq = { body: { fullName: "Test", email: "test@example.com", mobileNumber: "9876543210", password: "Password@123", confirmPassword: "Password@123" } };
  validateCreateManager(validReq, {}, next);
  assert.equal(nextCalls.length, 1);
  assert.equal(nextCalls[0], undefined);

  const invalidReq = { body: {} };
  validateCreateManager(invalidReq, {}, next);
  assert.ok(nextCalls[1]);

  // validateUpdateManager
  validateUpdateManager({ body: { fullName: "Updated" } }, {}, next);
  assert.equal(nextCalls[2], undefined);

  // validateAssignHr
  validateAssignHr({ body: { recruiterId: "rec-1", managerId: "mgr-1" } }, {}, next);
  assert.equal(nextCalls[3], undefined);

  // validateUnassignHr
  validateUnassignHr({ body: { recruiterId: "rec-1" } }, {}, next);
  assert.equal(nextCalls[4], undefined);
});

/* =========================================================================
   2. CONTROLLER TESTS
   ========================================================================= */

const mockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) { res.statusCode = code; return res; },
    json(data) { res.body = data; return res; }
  };
  return res;
};

test("controller handlers invoke service and return ApiResponse", async () => {
  const origCreate = managerService.createManager;
  const origGetAll = managerService.getAllManagers;
  const origGetStats = managerService.getManagerStats;
  const origGetById = managerService.getManagerById;
  const origUpdate = managerService.updateManager;
  const origToggle = managerService.toggleManagerStatus;
  const origDelete = managerService.deleteManager;
  const origAssign = managerService.assignHrToManager;
  const origUnassign = managerService.unassignHrFromManager;

  try {
    managerService.createManager = async (b) => ({ id: "HSMG-001", ...b });
    managerService.getAllManagers = async (q) => [{ id: "HSMG-001" }];
    managerService.getManagerStats = async () => ({ totalManagers: 1 });
    managerService.getManagerById = async (id) => ({ id });
    managerService.updateManager = async (id, b) => ({ id, ...b });
    managerService.toggleManagerStatus = async (id, s) => ({ id, status: s });
    managerService.deleteManager = async (id) => ({ message: "deleted" });
    managerService.assignHrToManager = async (r, m) => ({ recruiterId: r, managerId: m });
    managerService.unassignHrFromManager = async (r) => ({ recruiterId: r, unassigned: true });

    // createManager
    const res1 = mockRes();
    await createManagerCtrl({ body: { email: "a@b.com" } }, res1);
    assert.equal(res1.statusCode, 201);
    assert.equal(res1.body.data.email, "a@b.com");

    // getAllManagers
    const res2 = mockRes();
    await getAllManagersCtrl({ query: { search: "test", status: "all" } }, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.data.length, 1);

    // getManagerStats
    const res3 = mockRes();
    await getManagerStatsCtrl({}, res3);
    assert.equal(res3.statusCode, 200);
    assert.equal(res3.body.data.totalManagers, 1);

    // getManagerById
    const res4 = mockRes();
    await getManagerByIdCtrl({ params: { id: "HSMG-001" } }, res4);
    assert.equal(res4.statusCode, 200);
    assert.equal(res4.body.data.id, "HSMG-001");

    // updateManager
    const res5 = mockRes();
    await updateManagerCtrl({ params: { id: "HSMG-001" }, body: { fullName: "New Name" } }, res5);
    assert.equal(res5.statusCode, 200);
    assert.equal(res5.body.data.fullName, "New Name");

    // toggleManagerStatus
    const res6 = mockRes();
    await toggleManagerStatusCtrl({ params: { id: "HSMG-001" }, body: { status: "inactive" } }, res6);
    assert.equal(res6.statusCode, 200);

    // deleteManager
    const res7 = mockRes();
    await deleteManagerCtrl({ params: { id: "HSMG-001" } }, res7);
    assert.equal(res7.statusCode, 200);

    // assignHr
    const res8 = mockRes();
    await assignHrCtrl({ body: { recruiterId: "r1", managerId: "m1" } }, res8);
    assert.equal(res8.statusCode, 200);

    // unassignHr
    const res9 = mockRes();
    await unassignHrCtrl({ body: { recruiterId: "r1" } }, res9);
    assert.equal(res9.statusCode, 200);
  } finally {
    managerService.createManager = origCreate;
    managerService.getAllManagers = origGetAll;
    managerService.getManagerStats = origGetStats;
    managerService.getManagerById = origGetById;
    managerService.updateManager = origUpdate;
    managerService.toggleManagerStatus = origToggle;
    managerService.deleteManager = origDelete;
    managerService.assignHrToManager = origAssign;
    managerService.unassignHrFromManager = origUnassign;
  }
});

/* =========================================================================
   3. SERVICE ERROR & SUCCESS TESTS
   ========================================================================= */

test("managerService createManager creates user, manager profile, and handles duplicate", async () => {
  const origUserFindOne = User.findOne;
  const origUserCreate = User.create;
  const origUserDelete = User.findByIdAndDelete;
  const origCounterUpdate = Counter.findOneAndUpdate;
  const origMgrCreate = Manager.create;

  try {
    const dummyUserId = new mongoose.Types.ObjectId();
    const dummyMgrId = new mongoose.Types.ObjectId();

    const createQuery = (val) => {
      const q = {
        select: () => q,
        session: () => q,
        then: (resolve) => Promise.resolve(val).then(resolve),
      };
      return q;
    };

    User.findOne = () => createQuery(null);
    User.create = async (arr) => {
      const isArr = Array.isArray(arr);
      const data = isArr ? arr[0] : arr;
      const doc = { _id: dummyUserId, email: data.email, isActive: true };
      return isArr ? [doc] : doc;
    };
    Counter.findOneAndUpdate = async () => ({ seq: 99 });
    Manager.create = async (arr) => {
      const data = Array.isArray(arr) ? arr[0] : arr;
      return [
        {
          _id: dummyMgrId,
          userId: dummyUserId,
          managerID: data.managerID,
          fullName: data.fullName,
          mobileNumber: data.mobileNumber,
          expiryDate: data.expiryDate,
          createdAt: new Date(),
        },
      ];
    };

    const res = await managerService.createManager({
      email: "newmgr@test.com",
      password: "Password@123",
      fullName: "New Manager",
      mobileNumber: "9876543210",
      expiryDate: "2027-01-01",
    });

    assert.equal(res.id, "HSMG-099");
    assert.equal(res.name, "New Manager");
    assert.equal(res.email, "newmgr@test.com");

    // Test rollback of User if Manager profile creation fails
    let deletedUserId = null;
    User.findByIdAndDelete = async (id) => {
      deletedUserId = id;
      return null;
    };
    Manager.create = async () => {
      throw new Error("Profile insert failed");
    };
    await assert.rejects(
      async () => managerService.createManager({ email: "rollback@test.com", password: "Password@123" }),
      (err) => err.message === "Profile insert failed"
    );
    assert.equal(deletedUserId, dummyUserId);

    // Test duplicate email
    User.findOne = () => createQuery({ _id: dummyUserId, email: "exists@test.com" });
    await assert.rejects(
      async () => managerService.createManager({ email: "exists@test.com", password: "123" }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );

    // Test code 11000 duplicate
    User.findOne = () => {
      const err = new Error("Duplicate");
      err.code = 11000;
      throw err;
    };
    await assert.rejects(
      async () => managerService.createManager({ email: "dup@test.com", password: "123" }),
      (err) => err.statusCode === 409 || err.code === 11000
    );
  } finally {
    User.findOne = origUserFindOne;
    User.create = origUserCreate;
    User.findByIdAndDelete = origUserDelete;
    Counter.findOneAndUpdate = origCounterUpdate;
    Manager.create = origMgrCreate;
  }
});

test("managerService delegates and handles 404s and errors", async () => {
  const origFindById = Manager.findById;
  const origFindOne = Manager.findOne;
  const origRecFind = Recruiter.findOne;

  try {
    Manager.findById = () => ({ populate: () => Promise.resolve(null) });
    Manager.findOne = () => ({ populate: () => Promise.resolve(null) });
    Recruiter.findOne = () => Promise.resolve(null);

    // getManagerById 404
    await assert.rejects(
      async () => managerService.getManagerById("nonexistent-id-999"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // updateManager 404
    await assert.rejects(
      async () => managerService.updateManager("nonexistent-id-999", { fullName: "X" }),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // toggleManagerStatus 404
    await assert.rejects(
      async () => managerService.toggleManagerStatus("nonexistent-id-999", "active"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // deleteManager 404
    await assert.rejects(
      async () => managerService.deleteManager("nonexistent-id-999"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // assignHrToManager error
    await assert.rejects(
      async () => managerService.assignHrToManager("invalid-rec", "invalid-mgr"),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    // unassignHrFromManager error
    await assert.rejects(
      async () => managerService.unassignHrFromManager("invalid-rec"),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  } finally {
    Manager.findById = origFindById;
    Manager.findOne = origFindOne;
    Recruiter.findOne = origRecFind;
  }
});

/* =========================================================================
   4. REPOSITORY METHOD TESTS WITH MOCKED MONGOOSE
   ========================================================================= */

test("manager.repository generateManagerID produces sequential HSMG ids", async () => {
  const origFindOneAndUpdate = Counter.findOneAndUpdate;
  try {
    Counter.findOneAndUpdate = async () => ({ seq: 7 });
    const id = await managerRepo.generateManagerID({});
    assert.equal(id, "HSMG-007");
  } finally {
    Counter.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("manager.repository findManagerByIdOrManagerID handles ObjectId and string ID", async () => {
  const origFindById = Manager.findById;
  const origFindOne = Manager.findOne;

  try {
    const fakeManager = {
      _id: new mongoose.Types.ObjectId(),
      managerID: "HSMG-001",
      userId: { email: "mgr@test.com", isActive: true },
    };

    Manager.findById = (id) => ({
      populate: () => Promise.resolve(fakeManager),
    });
    Manager.findOne = (q) => ({
      populate: () => Promise.resolve(fakeManager),
    });

    const res1 = await managerRepo.findManagerByIdOrManagerID(fakeManager._id.toString());
    assert.equal(res1.managerID, "HSMG-001");

    const res2 = await managerRepo.findManagerByIdOrManagerID("HSMG-001");
    assert.equal(res2.managerID, "HSMG-001");
  } finally {
    Manager.findById = origFindById;
    Manager.findOne = origFindOne;
  }
});

test("manager.repository findAllManagersWithStats filters and aggregates correctly", async () => {
  const origManagerFind = Manager.find;
  const origManagerFindOne = Manager.findOne;
  const origManagerFindById = Manager.findById;
  const origRecruiterFind = Recruiter.find;
  const origRecruiterCount = Recruiter.countDocuments;
  const origJobFind = Job.find;
  const origInternshipFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  try {
    const dummyMgrId = new mongoose.Types.ObjectId();
    const dummyRecId = new mongoose.Types.ObjectId();

    Recruiter.countDocuments = async () => 1;

    const dummyManagerList = [
      {
        _id: dummyMgrId,
        managerID: "HSMG-001",
        fullName: "Rohan Verma",
        mobileNumber: "9876543210",
        expiryDate: new Date("2026-12-31"),
        createdAt: new Date(),
        userId: { email: "rohan@test.com", isActive: true, lastLogin: new Date() },
      },
    ];

    Manager.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: () => Promise.resolve(dummyManagerList),
        }),
        lean: () => Promise.resolve(dummyManagerList),
      }),
    });

    Manager.findOne = () => ({
      populate: () => Promise.resolve(dummyManagerList[0]),
    });
    Manager.findById = () => ({
      populate: () => Promise.resolve(dummyManagerList[0]),
    });

    Recruiter.findOne = async () => null;
    Recruiter.find = () => ({
      select: () => ({
        lean: () => Promise.resolve([
          {
            _id: dummyRecId,
            managedHiringHrId: "HS-HR-001",
            fullName: "Priya HR",
            email: "priya@test.com",
            mobileNumber: "9123456780",
            manager: dummyMgrId,
            accountStatus: "active",
            createdAt: new Date(),
          },
        ]),
      }),
    });

    Job.find = () => ({
      select: () => ({
        lean: () => Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), recruiterId: dummyRecId },
        ]),
      }),
    });

    Internship.find = () => ({
      select: () => ({
        lean: () => Promise.resolve([]),
      }),
    });

    Application.aggregate = () => Promise.resolve([
      {
        _id: dummyRecId,
        total: 10,
        today: 2,
        thisMonth: 5,
        thisYear: 10,
        interviewsCompleted: 3,
        selected: 1,
      },
    ]);

    // Test with all statuses and empty search
    const list1 = await managerRepo.findAllManagersWithStats({ search: "", status: "all" });
    assert.equal(list1.length, 1);
    assert.equal(list1[0].managerID, "HSMG-001");
    assert.equal(list1[0].assignedHrs, 1);

    // Test with search filter match
    const list2 = await managerRepo.findAllManagersWithStats({ search: "rohan", status: "active" });
    assert.equal(list2.length, 1);

    // Test with search filter mismatch
    const list3 = await managerRepo.findAllManagersWithStats({ search: "nonexistent", status: "all" });
    assert.equal(list3.length, 0);

    // Test getManagerStats
    const stats = await managerRepo.getManagerStats();
    assert.equal(stats.totalManagers, 1);
    assert.equal(stats.activeManagers, 1);
    assert.equal(stats.assignedHrs, 1);

    // Test getManagerWithAssignedHrs
    const mgrWithHrs = await managerRepo.getManagerWithAssignedHrs("HSMG-001");
    assert.equal(mgrWithHrs.managerID, "HSMG-001");
    assert.equal(mgrWithHrs.assignedHrsList.length, 1);
  } finally {
    Manager.find = origManagerFind;
    Manager.findOne = origManagerFindOne;
    Manager.findById = origManagerFindById;
    Recruiter.find = origRecruiterFind;
    Recruiter.countDocuments = origRecruiterCount;
    Job.find = origJobFind;
    Internship.find = origInternshipFind;
    Application.aggregate = origAppAggregate;
  }
});

test("manager.repository update, toggle, delete, assign, unassign workflows", async () => {
  const origFindById = Manager.findById;
  const origFindOne = Manager.findOne;
  const origMgrUpdate = Manager.findByIdAndUpdate;
  const origUserUpdate = User.findByIdAndUpdate;
  const origMgrDelete = Manager.findByIdAndDelete;
  const origUserDelete = User.findByIdAndDelete;
  const origRecUpdateMany = Recruiter.updateMany;
  const origRecFindOne = Recruiter.findOne;

  try {
    const dummyMgrId = new mongoose.Types.ObjectId();
    const dummyUserId = new mongoose.Types.ObjectId();
    const dummyRecId = new mongoose.Types.ObjectId();

    const fakeManager = {
      _id: dummyMgrId,
      managerID: "HSMG-001",
      userId: { _id: dummyUserId, email: "m@test.com", isActive: true },
      save: async () => fakeManager,
    };

    Manager.findById = () => ({
      populate: () => Promise.resolve(fakeManager),
    });
    Manager.findOne = () => ({
      populate: () => Promise.resolve(fakeManager),
    });

    Manager.findByIdAndUpdate = async (id, data) => ({ ...fakeManager, ...data });
    User.findByIdAndUpdate = async (id, data) => ({ _id: id, ...data });
    Manager.findByIdAndDelete = async () => fakeManager;
    User.findByIdAndDelete = async () => ({ _id: dummyUserId });
    Recruiter.updateMany = async () => ({ modifiedCount: 1 });

    // updateManager
    const updated = await managerRepo.updateManager("HSMG-001", {
      fullName: "Updated Manager",
      mobileNumber: "9988776655",
      status: "Inactive",
      expiryDate: "2027-01-01",
    });
    assert.ok(updated);

    // toggleManagerStatus
    const toggled = await managerRepo.toggleManagerStatus("HSMG-001", "inactive");
    assert.equal(toggled.status, "Inactive");

    // deleteManager
    const deleted = await managerRepo.deleteManager("HSMG-001");
    assert.equal(deleted, true);

    // assignHrToManager
    const fakeRecruiter = {
      _id: dummyRecId,
      fullName: "Priya HR",
      managedHiringHrId: "HS-HR-001",
      manager: null,
      save: async () => fakeRecruiter,
    };
    Recruiter.findOne = () => Promise.resolve(fakeRecruiter);

    const assignRes = await managerRepo.assignHrToManager(dummyRecId.toString(), "HSMG-001");
    assert.equal(assignRes.managerId, "HSMG-001");

    // unassignHrFromManager
    fakeRecruiter.manager = dummyMgrId;
    const unassignRes = await managerRepo.unassignHrFromManager(dummyRecId.toString());
    assert.equal(unassignRes.unassigned, true);
  } finally {
    Manager.findById = origFindById;
    Manager.findOne = origFindOne;
    Manager.findByIdAndUpdate = origMgrUpdate;
    User.findByIdAndUpdate = origUserUpdate;
    Manager.findByIdAndDelete = origMgrDelete;
    User.findByIdAndDelete = origUserDelete;
    Recruiter.updateMany = origRecUpdateMany;
    Recruiter.findOne = origRecFindOne;
  }
});

/* =========================================================================
   5. MANAGED-HR-MANAGEMENT REPOSITORY FORMATTING TESTS
   ========================================================================= */

test("formatHrRecord correctly formats populated manager and computed metrics", () => {
  const dummyMgrId = new mongoose.Types.ObjectId();
  const dummyRecId = new mongoose.Types.ObjectId();

  const recruiterDoc = {
    _id: dummyRecId,
    managedHiringHrId: "HS-HR-001",
    fullName: "Priya Sharma",
    email: "priya@example.com",
    mobileNumber: "9876543210",
    accountStatus: "active",
    createdAt: new Date("2026-01-15"),
    manager: {
      _id: dummyMgrId,
      managerID: "HSMG-001",
      fullName: "Rohan Verma",
    },
  };

  const stats = {
    jobs: 10,
    applications: 25,
    today: 4,
    interviewsCompleted: 8,
    candidatesSelected: 3,
  };

  const record = formatHrRecord(recruiterDoc, stats, Array(10).fill({}));
  assert.equal(record.id, "HS-HR-001");
  assert.equal(record.assignedManagerId, "HSMG-001");
  assert.equal(record.assignedManagerName, "Rohan Verma");
  assert.equal(record.totalJobsPosted, 10);
  assert.equal(record.applicationsToday, 4);
  assert.equal(record.interviewsCompleted, 8);
  assert.equal(record.candidatesSelected, 3);
});


/* =========================================================================
   6. PORTAL DASHBOARD, TARGETS & JOBS TESTS
   ========================================================================= */

test("setTargetSchema validates valid target payload and rejects invalid targets", () => {
  const valid = {
    recruiterId: new mongoose.Types.ObjectId().toString(),
    targetApplications: 120,
    month: "October 2026",
    note: "Q4 push",
  };
  const parsed = setTargetSchema.safeParse(valid);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.targetApplications, 120);

  const invalid = {
    recruiterId: "",
    targetApplications: -5,
  };
  const invalidParsed = setTargetSchema.safeParse(invalid);
  assert.equal(invalidParsed.success, false);
});

test("validateSetTarget middleware passes valid payload and blocks invalid", () => {
  let nextCalledWith = null;
  const next = (err) => { nextCalledWith = err; };

  const validReq = {
    body: {
      recruiterId: "rec-123",
      targetApplications: 150,
      month: "November 2026",
    },
  };
  validateSetTarget(validReq, {}, next);
  assert.equal(nextCalledWith, undefined);

  let errorCaptured = null;
  const invalidReq = { body: { targetApplications: "not-a-number" } };
  validateSetTarget(invalidReq, {}, (err) => { errorCaptured = err; });
  assert.equal(errorCaptured instanceof ApiError, true);
  assert.equal(errorCaptured.statusCode, 400);
});

test("getPeriodDateRange returns expected start and end dates", () => {
  const { getPeriodDateRange } = managerRepo;
  const todayRange = getPeriodDateRange("Today");
  assert.equal(todayRange.start instanceof Date, true);
  assert.equal(todayRange.end instanceof Date, true);

  const lastMonthRange = getPeriodDateRange("Last month");
  assert.equal(lastMonthRange.start instanceof Date, true);
  assert.equal(lastMonthRange.end instanceof Date, true);

  const thisYearRange = getPeriodDateRange("This year");
  assert.equal(thisYearRange.start instanceof Date, true);

  const allTimeRange = getPeriodDateRange("All time");
  assert.equal(allTimeRange.start.getTime(), 0);

  const defaultRange = getPeriodDateRange("Unknown");
  assert.equal(defaultRange.start instanceof Date, true);
});

test("portal dashboard controller handlers invoke service successfully", async () => {
  const origDashboard = managerService.getManagerPortalDashboard;
  const origSetTarget = managerService.setHrTarget;
  const origGetHistory = managerService.getTargetHistory;
  const origGetPosts = managerService.getHrJobPosts;

  try {
    managerService.getManagerPortalDashboard = async () => ({ summaryMetrics: { appsPeriod: 42 } });
    managerService.setHrTarget = async () => ({ success: true, target: 100 });
    managerService.getTargetHistory = async () => [{ id: "th-1", newTarget: 100 }];
    managerService.getHrJobPosts = async () => [{ id: "job-1", title: "Dev" }];

    const resObj = {
      statusCode: null,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(data) { this.body = data; return this; },
    };

    await getManagerPortalDashboardCtrl({ params: {}, query: {} }, resObj, () => {});
    assert.equal(resObj.statusCode, 200);
    assert.equal(resObj.body.data.summaryMetrics.appsPeriod, 42);

    await setHrTargetCtrl({ body: {} }, resObj, () => {});
    assert.equal(resObj.statusCode, 201);
    assert.equal(resObj.body.data.success, true);

    await getTargetHistoryCtrl({ query: {} }, resObj, () => {});
    assert.equal(resObj.statusCode, 200);
    assert.equal(resObj.body.data.length, 1);

    await getHrJobPostsCtrl({ params: { hrId: "rec-1" } }, resObj, () => {});
    assert.equal(resObj.statusCode, 200);
    assert.equal(resObj.body.data[0].title, "Dev");
  } finally {
    managerService.getManagerPortalDashboard = origDashboard;
    managerService.setHrTarget = origSetTarget;
    managerService.getTargetHistory = origGetHistory;
    managerService.getHrJobPosts = origGetPosts;
  }
});

test("manager repository getManagerPortalDashboard and getHrJobPosts handle empty and populated cases", async () => {
  const origMgrFindOne = Manager.findOne;
  const origRecFind = Recruiter.find;
  const origRecFindOne = Recruiter.findOne;
  const origTargetFind = Target.find;
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  try {
    // 1. When no manager exists
    Manager.findOne = () => ({
      populate: () => ({
        sort: async () => null,
      }),
    });

    const emptyResult = await managerRepo.getManagerPortalDashboard();
    assert.equal(emptyResult.manager, null);
    assert.equal(emptyResult.assignedHrs.length, 0);

    // 2. When manager and assigned recruiters exist
    const dummyMgrId = new mongoose.Types.ObjectId();
    const dummyRecId = new mongoose.Types.ObjectId();

    const dummyManagerObj = {
      _id: dummyMgrId,
      managerID: "HSMG-001",
      fullName: "Vikram Sharma",
      mobileNumber: "9876543210",
      userId: { email: "vikram@example.com", isActive: true },
    };
    Manager.findOne = () => ({
      populate: () => ({
        sort: async () => dummyManagerObj,
        then: (cb) => Promise.resolve(dummyManagerObj).then(cb),
      }),
      then: (cb) => Promise.resolve(dummyManagerObj).then(cb),
    });

    Recruiter.find = () => ({
      select: () => ({
        lean: async () => [
          {
            _id: dummyRecId,
            managedHiringHrId: "HS-HR-101",
            firstName: "Ananya",
            lastName: "Sharma",
            personalEmail: "ananya@example.com",
            contactNumber: "9123456789",
          },
        ],
      }),
    });

    Target.find = () => ({
      populate: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [
              {
                _id: new mongoose.Types.ObjectId(),
                recruiterId: { firstName: "Ananya", lastName: "Sharma", managedHiringHrId: "HS-HR-101" },
                month: "October 2026",
                targetApplications: 120,
                previousTarget: 100,
                createdAt: new Date(),
              },
            ],
          }),
        }),
      }),
      sort: () => ({
        lean: async () => [
          {
            recruiterId: dummyRecId,
            targetApplications: 120,
          },
        ],
      }),
    });

    Job.find = () => ({
      select: () => ({
        lean: async () => [{ _id: new mongoose.Types.ObjectId(), recruiterId: dummyRecId }],
      }),
    });

    Internship.find = () => ({
      select: () => ({
        lean: async () => [],
      }),
    });

    Application.aggregate = async () => [
      {
        _id: { targetId: dummyRecId, dateStr: "2026-10-15" },
        total: 10,
        today: 2,
        inPeriod: 10,
        interviewsDone: 3,
        interviewsPending: 1,
      },
    ];

    const result = await managerRepo.getManagerPortalDashboard("HSMG-001", { period: "This month" });
    assert.equal(result.manager.managerID, "HSMG-001");
    assert.equal(result.assignedHrs.length, 1);
    assert.equal(result.assignedHrs[0].name, "Ananya Sharma");
    assert.equal(result.assignedHrs[0].target, 120);

    // 3. Test getHrJobPosts with invalid recruiter
    const noPosts = await managerRepo.getHrJobPosts("non-existent");
    assert.equal(Array.isArray(noPosts), true);
    assert.equal(noPosts.length, 0);
  } finally {
    Manager.findOne = origMgrFindOne;
    Recruiter.find = origRecFind;
    Recruiter.findOne = origRecFindOne;
    Target.find = origTargetFind;
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAggregate;
  }
});

test("manager repository setHrTarget creates target and handles missing manager or recruiter", async () => {
  const origMgrFindOne = Manager.findOne;
  const origRecFindById = Recruiter.findById;
  const origRecFindOne = Recruiter.findOne;
  const origTargetFindOne = Target.findOne;
  const origTargetCreate = Target.create;

  try {
    // 1. Missing manager throws
    Manager.findOne = () => ({ sort: async () => null });
    await assert.rejects(
      async () => {
        await managerRepo.setHrTarget({
          recruiterId: "rec-1",
          targetApplications: 100,
        });
      },
      { message: "Manager account not found" }
    );

    // 2. Manager exists, missing recruiter throws
    const mockManager = { _id: new mongoose.Types.ObjectId(), fullName: "Test Manager" };
    Manager.findOne = () => ({ sort: async () => mockManager });
    Recruiter.findById = async () => null;
    Recruiter.findOne = async () => null;

    await assert.rejects(
      async () => {
        await managerRepo.setHrTarget({
          recruiterId: "rec-invalid",
          targetApplications: 100,
        });
      },
      { message: "HR Recruiter not found" }
    );

    // 3. Success case with previous target
    const mockRecruiter = {
      _id: new mongoose.Types.ObjectId(),
      managedHiringHrId: "HS-HR-001",
      firstName: "Jane",
      lastName: "Doe",
    };
    Recruiter.findOne = async () => mockRecruiter;
    Target.findOne = () => ({
      sort: async () => ({ targetApplications: 80 }),
    });
    Target.create = async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      ...doc,
      createdAt: new Date(),
    });

    const created = await managerRepo.setHrTarget({
      recruiterId: "HS-HR-001",
      targetApplications: 120,
      month: "October 2026",
      note: "Bump target",
      changedBy: "Admin Manager",
    });

    assert.equal(created.previousTarget, 80);
    assert.equal(created.targetApplications, 120);
    assert.equal(created.hrName, "Jane Doe");
  } finally {
    Manager.findOne = origMgrFindOne;
    Recruiter.findById = origRecFindById;
    Recruiter.findOne = origRecFindOne;
    Target.findOne = origTargetFindOne;
    Target.create = origTargetCreate;
  }
});

test("manager repository getTargetHistory retrieves history logs with and without managerId", async () => {
  const origTargetFind = Target.find;
  const origMgrFindOne = Manager.findOne;

  try {
    const mockLogs = [
      {
        _id: new mongoose.Types.ObjectId(),
        recruiterId: { firstName: "Rohit", lastName: "Kumar", managedHiringHrId: "HR-99" },
        month: "November 2026",
        previousTarget: 50,
        targetApplications: 90,
        changedBy: "Manager",
        note: "Updated target",
        createdAt: new Date(),
      },
    ];

    Target.find = () => ({
      populate: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => mockLogs,
          }),
        }),
      }),
    });

    const logs = await managerRepo.getTargetHistory({ limit: 10 });
    assert.equal(logs.length, 1);
    assert.equal(logs[0].hrName, "Rohit Kumar");
    assert.equal(logs[0].newTarget, 90);
  } finally {
    Target.find = origTargetFind;
    Manager.findOne = origMgrFindOne;
  }
});

test("manager repository getHrJobPosts formats jobs and internships with application counts", async () => {
  const origRecFindOne = Recruiter.findOne;
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  try {
    const recId = new mongoose.Types.ObjectId();
    const jobId = new mongoose.Types.ObjectId();
    const internId = new mongoose.Types.ObjectId();

    Recruiter.findOne = async () => ({ _id: recId, managedHiringHrId: "HS-HR-200" });

    Job.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: jobId,
              jobTitle: "Senior Node Engineer",
              companyName: "Tech Corp",
              jobType: "Full-time",
              location: "Bengaluru",
              workMode: "Hybrid",
              createdAt: new Date(),
              isActive: true,
            },
          ],
        }),
      }),
    });

    Internship.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: internId,
              internshipTitle: "React Intern",
              companyName: "Tech Corp",
              location: "Remote",
              workMode: "Remote",
              createdAt: new Date(),
              isActive: true,
            },
          ],
        }),
      }),
    });

    Application.aggregate = async () => [
      { _id: jobId, count: 25, interviews: 5 },
      { _id: internId, count: 12, interviews: 2 },
    ];

    const posts = await managerRepo.getHrJobPosts("HS-HR-200");
    assert.equal(posts.length, 2);
    assert.equal(posts[0].title, "Senior Node Engineer");
    assert.equal(posts[0].applications, 25);
    assert.equal(posts[0].interviews, 5);
    assert.equal(posts[1].title, "React Intern");
    assert.equal(posts[1].applications, 12);
  } finally {
    Recruiter.findOne = origRecFindOne;
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAggregate;
  }
});

test("getPeriodDateRange handles all period options and invalid from/to", () => {
  const { getPeriodDateRange } = managerRepo;
  const r2 = getPeriodDateRange("last 2 months");
  assert.equal(r2.start instanceof Date, true);

  const rTwo = getPeriodDateRange("two");
  assert.equal(rTwo.start instanceof Date, true);

  const customValid = getPeriodDateRange("custom", "2026-01-01", "2026-01-31");
  assert.equal(customValid.start.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(customValid.end.toISOString(), "2026-01-31T23:59:59.999Z");

  const customIso = getPeriodDateRange(
    "custom",
    "2026-12-10T18:30:00.000Z",
    "2026-12-11T18:29:59.999Z"
  );
  assert.equal(customIso.start.toISOString(), "2026-12-10T18:30:00.000Z");
  assert.equal(customIso.end.toISOString(), "2026-12-11T18:29:59.999Z");

  const customInvalid = getPeriodDateRange("custom", "invalid-date", "also-invalid");
  assert.equal(customInvalid.start instanceof Date, true);
});

test("targetHistory and setHrTarget return ISO UTC createdAt and Asia/Kolkata formatted dateTime", async () => {
  const origMgrFindOne = Manager.findOne;
  const origRecFind = Recruiter.find;
  const origRecFindOne = Recruiter.findOne;
  const origTargetFind = Target.find;
  const origTargetFindOne = Target.findOne;
  const origTargetCreate = Target.create;
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAggregate = Application.aggregate;

  try {
    const fixedIso = "2026-12-11T07:30:00.000Z";
    const fixedDate = new Date(fixedIso);
    const mgrId = new mongoose.Types.ObjectId();
    const recId = new mongoose.Types.ObjectId();

    const expectedIstDateTime = fixedDate.toLocaleString("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    const mockLog = {
      _id: new mongoose.Types.ObjectId(),
      recruiterId: { firstName: "Anita", lastName: "Rao", managedHiringHrId: "HS-HR-50" },
      month: "December 2026",
      previousTarget: 40,
      targetApplications: 85,
      changedBy: "Manager",
      note: "Q4 bump",
      createdAt: fixedDate,
    };

    Target.find = (query) => {
      const chain = {
        populate: () => chain,
        sort: () => chain,
        limit: () => chain,
        lean: async () => [mockLog],
      };
      return chain;
    };

    const historyLogs = await managerRepo.getTargetHistory({ limit: 5 });
    assert.equal(historyLogs.length, 1);
    assert.equal(historyLogs[0].createdAt, fixedIso);
    assert.equal(historyLogs[0].timestamp, fixedIso);
    assert.equal(historyLogs[0].dateTime, expectedIstDateTime);
    assert.match(historyLogs[0].dateTime.toLowerCase(), /11 dec 2026.*1:00\s*pm|11 dec 2026.*01:00\s*pm/);

    Manager.findOne = () => ({
      populate: () => ({ sort: async () => ({ _id: mgrId, managerID: "HSMG-010", fullName: "Test Mgr" }) }),
      sort: async () => ({ _id: mgrId, managerID: "HSMG-010", fullName: "Test Mgr" }),
    });
    Recruiter.find = () => ({
      select: () => ({ lean: async () => [{ _id: recId, firstName: "Anita", lastName: "Rao" }] }),
    });
    Job.find = () => ({ select: () => ({ lean: async () => [] }) });
    Internship.find = () => ({ select: () => ({ lean: async () => [] }) });
    Application.aggregate = async () => [];

    const dashboard = await managerRepo.getManagerPortalDashboard("default", { period: "This month" });
    assert.equal(dashboard.targetHistory.length, 1);
    assert.equal(dashboard.targetHistory[0].createdAt, fixedIso);
    assert.equal(dashboard.targetHistory[0].timestamp, fixedIso);
    assert.equal(dashboard.targetHistory[0].dateTime, expectedIstDateTime);

    Recruiter.findOne = async () => ({
      _id: recId,
      managedHiringHrId: "HS-HR-50",
      firstName: "Anita",
      lastName: "Rao",
    });
    Target.findOne = () => ({ sort: async () => null });
    Target.create = async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      ...doc,
      createdAt: fixedDate,
    });

    const createdTarget = await managerRepo.setHrTarget({
      recruiterId: "HS-HR-50",
      targetApplications: 85,
      month: "December 2026",
    });
    assert.equal(createdTarget.createdAt, fixedIso);
    assert.equal(createdTarget.timestamp, fixedIso);
    assert.equal(createdTarget.dateTime, expectedIstDateTime);
  } finally {
    Manager.findOne = origMgrFindOne;
    Recruiter.find = origRecFind;
    Recruiter.findOne = origRecFindOne;
    Target.find = origTargetFind;
    Target.findOne = origTargetFindOne;
    Target.create = origTargetCreate;
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAggregate;
  }
});

test("managerService portal methods execute and wrap errors cleanly", async () => {
  const origMgrFindOne = Manager.findOne;
  const origRecFindOne = Recruiter.findOne;
  const origTargetFind = Target.find;

  try {
    // 1. setHrTarget throws ApiError with TARGET_UPDATE_ERROR when manager is missing
    Manager.findOne = () => ({
      populate: () => ({ sort: async () => null }),
      sort: async () => null,
    });
    await assert.rejects(
      async () => {
        await managerService.setHrTarget({ recruiterId: "rec-1", targetApplications: 100 });
      },
      (err) => {
        assert.equal(err instanceof ApiError, true);
        assert.equal(err.statusCode, 400);
        assert.equal(err.code, "TARGET_UPDATE_ERROR");
        return true;
      }
    );

    // 2. getManagerPortalDashboard delegates
    const dash = await managerService.getManagerPortalDashboard("default");
    assert.equal(dash.manager, null);
    assert.equal(Array.isArray(dash.assignedHrs), true);

    // 3. getTargetHistory delegates
    Target.find = () => ({
      populate: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [],
          }),
        }),
      }),
    });
    const hist = await managerService.getTargetHistory();
    assert.equal(Array.isArray(hist), true);

    // 4. getHrJobPosts delegates
    Recruiter.findOne = async () => null;
    const posts = await managerService.getHrJobPosts("rec-none");
    assert.equal(Array.isArray(posts), true);
    assert.equal(posts.length, 0);
  } finally {
    Manager.findOne = origMgrFindOne;
    Recruiter.findOne = origRecFindOne;
    Target.find = origTargetFind;
  }
});

test("createManagerSchema and updateManagerSchema enforce 4-digit year and valid calendar expiry dates", () => {
  const baseInput = {
    fullName: "Rohan Verma",
    email: "rohan.v@example.com",
    mobileNumber: "9876543210",
    password: "Password@123",
    confirmPassword: "Password@123",
    status: "active",
  };

  for (const goodDate of ["2026-12-31", "2027-01-15", "2030-06-30", "2028-02-29"]) {
    assert.equal(
      createManagerSchema.safeParse({ ...baseInput, expiryDate: goodDate }).success,
      true,
      `expected createManagerSchema to accept ${goodDate}`
    );
    assert.equal(
      updateManagerSchema.safeParse({ expiryDate: goodDate }).success,
      true,
      `expected updateManagerSchema to accept ${goodDate}`
    );
  }

  for (const badDate of [
    "26-12-31",
    "202-12-31",
    "0026-12-31",
    "0202-12-31",
    "20267-12-31",
    "202600-12-31",
    "abcd-12-31",
    "20ab-12-31",
    "20@6-12-31",
    "2026-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-13-01",
  ]) {
    assert.equal(
      createManagerSchema.safeParse({ ...baseInput, expiryDate: badDate }).success,
      false,
      `expected createManagerSchema to reject ${badDate}`
    );
    assert.equal(
      updateManagerSchema.safeParse({ expiryDate: badDate }).success,
      false,
      `expected updateManagerSchema to reject ${badDate}`
    );
  }
});
