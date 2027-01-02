import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Notification } = await import("../src/modules/notification/models/notification.model.js");
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const {
  applyRecruiterAccessAction,
  recordRecruiterRejection,
  getAccessSummaries,
  getAccessBlockMessage,
  buildAccessMessage,
} = await import("../src/modules/admin/recruiter-management/services/recruiter-access.service.js");
const { findDeletedRecruiterIds } = await import(
  "../src/modules/admin/recruiter-management/repositories/recruiter-access.repository.js"
);
const { updateRecruiterAccessController } = await import(
  "../src/modules/admin/recruiter-management/controllers/recruiter-access.controller.js"
);
const { updateRecruiterStatusController } = await import(
  "../src/modules/admin/recruiter-management/controllers/recruiter-management.controller.js"
);
const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { authMiddleware } = await import("../src/middlewares/auth.middleware.js");
const { default: jwt } = await import("jsonwebtoken");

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

const query = (result) => {
  const q = { select: () => q, sort: () => q, lean: async () => result };
  return q;
};

/** Stubs for one admin action on an account whose newest access entry is `latest`. */
const scenario = ({ latest = null, missing = false, published = {}, emails = {} } = {}) => {
  const userId = oid();
  const recruiterDoc = missing
    ? null
    : { _id: oid(), userId, personalEmail: emails.personal, companyEmail: emails.company };
  const userEmail = "userEmail" in emails ? emails.userEmail : "old@example.com";
  const calls = {
    created: [],
    userUpdates: [],
    recruiterUpdates: [],
    jobMoves: [],
    internshipMoves: [],
    notifications: [],
  };

  const stubs = [
    [Recruiter, "findById", () => query(recruiterDoc)],
    [RecruiterAccessAction, "findOne", () => query(latest)],
    [RecruiterAccessAction, "create", async (data) => (calls.created.push(data), data)],
    [User, "findById", () => query(userEmail ? { email: userEmail } : null)],
    [User, "findByIdAndUpdate", async (id, update) => (calls.userUpdates.push([id, update]), null)],
    [Recruiter, "updateOne", async (filter, update) => (calls.recruiterUpdates.push([filter, update]), null)],
    [Job, "find", () => query((published.jobIds || []).map((_id) => ({ _id })))],
    [Internship, "find", () => query((published.internshipIds || []).map((_id) => ({ _id })))],
    [Job, "updateMany", async (filter, update) => (calls.jobMoves.push([filter, update]), null)],
    [Internship, "updateMany", async (filter, update) => (calls.internshipMoves.push([filter, update]), null)],
    [Notification, "create", async (data) => (calls.notifications.push(data), data)],
  ];

  return { stubs, calls, recruiterDoc, userId };
};

test("each closed state gets a clear message for the recruiter, and an open one gets none", () => {
  assert.match(buildAccessMessage("blocked", "Fake documents"), /blocked by HireShala\. Reason: Fake documents\./);
  assert.match(buildAccessMessage("blacklisted", "Fraud"), /permanently restricted.*Reason: Fraud\./);
  assert.match(buildAccessMessage("deleted", ""), /has been removed/);
  assert.doesNotMatch(buildAccessMessage("blocked", ""), /Reason/);
  assert.equal(buildAccessMessage("active", ""), null);
});

test("an unknown action is rejected", async () => {
  await assert.rejects(
    () => applyRecruiterAccessAction({ recruiterId: oid(), action: "explode", reason: "x" }),
    { statusCode: 400 }
  );
});

test("block, blacklist and delete need a reason", async () => {
  for (const action of ["block", "blacklist", "delete"]) {
    await assert.rejects(
      () => applyRecruiterAccessAction({ recruiterId: oid(), action, reason: " ab " }),
      { statusCode: 400 }
    );
  }
});

test("an unknown recruiter is a 404", async () => {
  const { stubs } = scenario({ missing: true });

  await withStubs(stubs, async () => {
    await assert.rejects(
      () => applyRecruiterAccessAction({ recruiterId: oid(), action: "block", reason: "Bad actor" }),
      { statusCode: 404 }
    );
  });
});

test("an action that does not fit the current state is a 409", async () => {
  const blocked = scenario({ latest: { resultingStatus: "blocked" } });
  await withStubs(blocked.stubs, async () => {
    await assert.rejects(
      () => applyRecruiterAccessAction({ recruiterId: oid(), action: "block", reason: "Again" }),
      { statusCode: 409 }
    );
  });

  const active = scenario();
  await withStubs(active.stubs, async () => {
    await assert.rejects(() => applyRecruiterAccessAction({ recruiterId: oid(), action: "unblock" }), {
      statusCode: 409,
    });
  });
});

test("blocking logs the action, disables the login and hides only the published posts", async () => {
  const jobId = oid();
  const internshipId = oid();
  const { stubs, calls, recruiterDoc } = scenario({ published: { jobIds: [jobId], internshipIds: [internshipId] } });
  const adminId = oid();

  await withStubs(stubs, async () => {
    const result = await applyRecruiterAccessAction({
      recruiterId: recruiterDoc._id,
      action: "block",
      reason: "  Fake documents ",
      adminId,
    });

    assert.deepEqual(result, {
      recruiterId: recruiterDoc._id,
      accessStatus: "blocked",
      accessReason: "Fake documents",
    });
    assert.equal(calls.created[0].resultingStatus, "blocked");
    assert.equal(calls.created[0].performedBy, adminId);
    assert.deepEqual(calls.created[0].hiddenJobIds, [jobId]);
    assert.deepEqual(calls.created[0].hiddenInternshipIds, [internshipId]);
    assert.deepEqual(calls.userUpdates[0], [recruiterDoc.userId, { $set: { isActive: false } }]);
    assert.deepEqual(calls.jobMoves[0][0], { _id: { $in: [jobId] }, status: "PUBLISHED" });
    assert.deepEqual(calls.jobMoves[0][1], { $set: { status: "ON_HOLD" } });
    assert.deepEqual(calls.internshipMoves[0][1], { $set: { status: "ON_HOLD" } });
    assert.equal(calls.notifications.length, 0);
  });
});

test("unblocking restores the account and exactly the posts that were hidden, and tells the recruiter", async () => {
  const jobId = oid();
  const latest = { resultingStatus: "blocked", hiddenJobIds: [jobId], hiddenInternshipIds: [] };
  const { stubs, calls, recruiterDoc } = scenario({ latest });

  await withStubs(stubs, async () => {
    const result = await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "unblock" });

    assert.equal(result.accessStatus, "active");
    assert.deepEqual(calls.userUpdates[0][1], { $set: { isActive: true } });
    assert.deepEqual(calls.jobMoves[0][0], { _id: { $in: [jobId] }, status: "ON_HOLD" });
    assert.deepEqual(calls.jobMoves[0][1], { $set: { status: "PUBLISHED" } });
    assert.deepEqual(calls.created[0].hiddenJobIds, []);
    assert.equal(calls.notifications[0].title, "Account access restored");
    assert.equal(String(calls.notifications[0].recipient), String(recruiterDoc.userId));
  });
});

test("blacklisting a blocked account keeps the posts hidden by the block so they can be restored later", async () => {
  const earlier = oid();
  const later = oid();
  const latest = { resultingStatus: "blocked", hiddenJobIds: [earlier], hiddenInternshipIds: [] };
  const { stubs, calls, recruiterDoc } = scenario({ latest, published: { jobIds: [later, earlier] } });

  await withStubs(stubs, async () => {
    await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "blacklist", reason: "Fraud" });

    assert.deepEqual(calls.created[0].hiddenJobIds.map(String).sort(), [String(earlier), String(later)].sort());
    assert.equal(calls.created[0].resultingStatus, "blacklisted");
  });
});

test("removing a blacklist restores the account", async () => {
  const { stubs, calls, recruiterDoc } = scenario({ latest: { resultingStatus: "blacklisted" } });

  await withStubs(stubs, async () => {
    const result = await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "unblacklist" });

    assert.equal(result.accessStatus, "active");
    assert.equal(calls.notifications.length, 1);
  });
});

test("deleting closes the live posts and disables the login for good", async () => {
  const { stubs, calls, recruiterDoc } = scenario({ latest: { resultingStatus: "blacklisted" } });

  await withStubs(stubs, async () => {
    const result = await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "delete", reason: "Left" });

    assert.equal(result.accessStatus, "deleted");
    assert.deepEqual(calls.userUpdates[0][1], { $set: { isActive: false } });
    assert.deepEqual(calls.jobMoves[0][1], { $set: { status: "CLOSED" } });
    assert.deepEqual(calls.internshipMoves[0][1], { $set: { status: "CLOSED" } });
  });
});

test("deleting frees the account's emails so the person can sign up again, and keeps a record of them", async () => {
  const { stubs, calls, recruiterDoc } = scenario({
    emails: { personal: "me@example.com", company: "hr@acme.com" },
  });

  await withStubs(stubs, async () => {
    await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "delete", reason: "Left" });

    const placeholder = `deleted-${recruiterDoc._id}@deleted.hireshala.invalid`;

    assert.deepEqual(calls.created[0].releasedEmails, {
      user: "old@example.com",
      personal: "me@example.com",
      company: "hr@acme.com",
    });
    assert.deepEqual(calls.userUpdates[1], [recruiterDoc.userId, { $set: { email: placeholder } }]);
    assert.deepEqual(calls.recruiterUpdates[0], [
      { _id: recruiterDoc._id },
      { $set: { personalEmail: placeholder, companyEmail: placeholder } },
    ]);
  });
});

test("deleting a recruiter never changes or removes the company they filled in", async () => {
  const { stubs, recruiterDoc } = scenario({ emails: { personal: "me@example.com" } });
  const touched = [];
  const companyWrites = ["create", "findByIdAndUpdate", "findOneAndUpdate", "updateOne", "updateMany", "deleteOne", "deleteMany", "findByIdAndDelete", "findOneAndDelete"];
  const guards = companyWrites.map((name) => [Company, name, async () => (touched.push(name), null)]);

  await withStubs([...stubs, ...guards], async () => {
    await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "delete", reason: "Left" });
    await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "block", reason: "Spam" }).catch(() => {});

    assert.deepEqual(touched, []);
  });
});

test("deleting an account with no saved emails leaves those records alone", async () => {
  const { stubs, calls, recruiterDoc } = scenario({ emails: { userEmail: "" } });

  await withStubs(stubs, async () => {
    await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "delete", reason: "Left" });

    assert.equal(calls.userUpdates.length, 1); // only the login being switched off
    assert.equal(calls.recruiterUpdates.length, 0);
  });
});

test("blocking or blacklisting keeps the email, so the recruiter cannot sign up again", async () => {
  const { stubs, calls, recruiterDoc } = scenario({ emails: { personal: "me@example.com" } });

  await withStubs(stubs, async () => {
    await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "blacklist", reason: "Fraud" });

    assert.equal(calls.created[0].releasedEmails, undefined);
    assert.equal(calls.userUpdates.length, 1);
    assert.equal(calls.recruiterUpdates.length, 0);
  });
});

test("a failed notification does not undo an unblock", async () => {
  const { stubs, calls, recruiterDoc } = scenario({ latest: { resultingStatus: "blocked" } });
  stubs.push([Notification, "create", async () => { throw new Error("push down"); }]);

  await withStubs(stubs, async () => {
    const result = await applyRecruiterAccessAction({ recruiterId: recruiterDoc._id, action: "unblock" });

    assert.equal(result.accessStatus, "active");
    assert.equal(calls.userUpdates.length, 1);
  });
});

test("a rejection with a reason is recorded and the recruiter is told why", async () => {
  const { stubs, calls } = scenario();
  const recruiterId = oid();
  const userId = oid();

  await withStubs(stubs, async () => {
    await recordRecruiterRejection({ recruiterId, userId, reason: " Logo missing ", adminId: oid() });

    assert.equal(calls.created[0].action, "reject");
    assert.equal(calls.created[0].resultingStatus, null);
    assert.equal(calls.created[0].reason, "Logo missing");
    assert.match(calls.notifications[0].message, /Reason: Logo missing\./);
    assert.equal(calls.notifications[0].type, "ACCOUNT_STATUS_UPDATED");
  });
});

test("a rejection without a reason records nothing, and a failed record does not stop it", async () => {
  const { stubs, calls } = scenario();

  await withStubs(stubs, async () => {
    await recordRecruiterRejection({ recruiterId: oid(), userId: oid(), reason: "  " });
    assert.equal(calls.created.length, 0);
    assert.equal(calls.notifications.length, 0);
  });

  await withStubs(
    [...stubs, [RecruiterAccessAction, "create", async () => { throw new Error("db down"); }]],
    async () => {
      await recordRecruiterRejection({ recruiterId: oid(), userId: oid(), reason: "Because" });
      assert.equal(calls.notifications.length, 1);
    }
  );
});

test("a notification without a recipient is skipped", async () => {
  const { stubs, calls } = scenario();

  await withStubs(stubs, async () => {
    await recordRecruiterRejection({ recruiterId: oid(), userId: null, reason: "Because" });

    assert.equal(calls.created.length, 1);
    assert.equal(calls.notifications.length, 0);
  });
});

test("access summaries default to active for accounts nobody has touched", async () => {
  const touched = oid();

  await withStubs(
    [[RecruiterAccessAction, "aggregate", async () => [{ _id: touched, status: "blocked", reason: "Spam" }]]],
    async () => {
      const accessOf = await getAccessSummaries([touched, oid()]);

      assert.deepEqual(accessOf(touched), { status: "blocked", reason: "Spam" });
      assert.deepEqual(accessOf(oid()), { status: "active", reason: "" });
    }
  );

  const none = await getAccessSummaries([]);
  assert.deepEqual(none(oid()), { status: "active", reason: "" });
});

test("only recruiters whose newest entry is a delete count as deleted", async () => {
  const gone = oid();

  await withStubs([[RecruiterAccessAction, "aggregate", async () => [{ _id: gone, status: "deleted" }]]], async () => {
    assert.deepEqual(await findDeletedRecruiterIds(), [gone]);
  });
});

test("the sign-in message comes from the newest access entry", async () => {
  const recruiterId = oid();

  await withStubs([[Recruiter, "findOne", () => query(null)]], async () => {
    assert.equal(await getAccessBlockMessage(oid()), null);
  });

  await withStubs(
    [
      [Recruiter, "findOne", () => query({ _id: recruiterId })],
      [RecruiterAccessAction, "findOne", () => query(null)],
    ],
    async () => {
      assert.equal(await getAccessBlockMessage(oid()), null);
    }
  );

  await withStubs(
    [
      [Recruiter, "findOne", () => query({ _id: recruiterId })],
      [RecruiterAccessAction, "findOne", () => query({ resultingStatus: "blocked", reason: "Spam" })],
    ],
    async () => {
      assert.match(await getAccessBlockMessage(oid()), /blocked by HireShala\. Reason: Spam\./);
    }
  );

  await withStubs(
    [
      [Recruiter, "findOne", () => query({ _id: recruiterId })],
      [RecruiterAccessAction, "findOne", () => query({ resultingStatus: "active", reason: "" })],
    ],
    async () => {
      assert.equal(await getAccessBlockMessage(oid()), null);
    }
  );
});

const runController = async (controller, req) => {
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
  await controller(req, res, (e) => {
    error = e;
  });
  return { res, error };
};

test("the access controller rejects an invalid recruiter id", async () => {
  const { error } = await runController(updateRecruiterAccessController, {
    params: { recruiterId: "nope" },
    body: { action: "block", reason: "Spam" },
  });

  assert.equal(error.statusCode, 400);
});

test("the access controller applies the action as the signed-in admin", async () => {
  const adminId = oid();
  const { stubs, calls, recruiterDoc } = scenario();

  await withStubs(stubs, async () => {
    const { res, error } = await runController(updateRecruiterAccessController, {
      params: { recruiterId: String(recruiterDoc._id) },
      body: { action: "block", reason: "Spam" },
      user: { id: adminId },
    });

    assert.equal(error, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.accessStatus, "blocked");
    assert.equal(calls.created[0].performedBy, adminId);
  });

  const missingBody = await runController(updateRecruiterAccessController, {
    params: { recruiterId: String(oid()) },
  });
  assert.equal(missingBody.error.statusCode, 400);
});

test("rejecting a recruiter through the status endpoint records the reason", async () => {
  const { stubs, calls } = scenario();
  const recruiterId = oid();
  const userId = oid();

  await withStubs(
    [...stubs, [Recruiter, "findByIdAndUpdate", () => ({ lean: async () => ({ _id: recruiterId, userId, accountStatus: "rejected" }) })]],
    async () => {
      const { res, error } = await runController(updateRecruiterStatusController, {
        params: { recruiterId: String(recruiterId) },
        body: { status: "rejected", reason: "Documents unclear" },
        user: { id: oid() },
      });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(calls.created[0].reason, "Documents unclear");
      assert.equal(calls.notifications.length, 1);
    }
  );
});

test("approving a recruiter through the status endpoint records nothing extra when both profiles are complete", async () => {
  const { stubs, calls } = scenario();
  const recruiterId = oid();
  const companyId = oid();
  const completeRecruiter = {
    _id: recruiterId,
    firstName: "Asha",
    lastName: "Rao",
    companyName: "Acme Inc",
    personalEmail: "asha@acme.com",
    contactNumber: "9876543210",
    whatsappNumber: "9876543211",
    designation: "HR Manager",
    workLocation: "Bengaluru",
    companyId,
  };
  const completeCompany = {
    _id: companyId,
    organizationName: "Acme Inc",
    officialEmail: "hr@acme.com",
    contactNumber: "9876543210",
    industry: "Technology",
    companySize: "51-200",
    headquartersLocation: "Bengaluru",
    fullAddress: "MG Road, Bengaluru",
    createdBy: recruiterId,
    createdByModel: "Recruiter",
  };

  await withStubs(
    [
      ...stubs,
      [Recruiter, "findById", () => ({ populate: () => ({ lean: async () => completeRecruiter }) })],
      [Company, "findById", () => ({ lean: async () => completeCompany })],
      [Recruiter, "findByIdAndUpdate", () => ({ lean: async () => ({ _id: recruiterId, accountStatus: "approved" }) })],
    ],
    async () => {
      const { res, error } = await runController(updateRecruiterStatusController, {
        params: { recruiterId: String(recruiterId) },
        body: { status: "approved" },
      });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(calls.created.length, 0);
      assert.equal(calls.notifications.length, 0);
    }
  );
});

const closedAccountStubs = (recruiterFound) => [
  [Recruiter, "findOne", () => query(recruiterFound ? { _id: oid() } : null)],
  [RecruiterAccessAction, "findOne", () => query({ resultingStatus: "blocked", reason: "Spam" })],
];

test("a blocked recruiter who tries to sign in is told why", async () => {
  const user = {
    _id: oid(),
    isActive: false,
    role: "recruiter",
    provider: "LOCAL",
    comparePassword: async () => true,
  };

  await withStubs(
    [[User, "findOne", () => ({ select: async () => user })], ...closedAccountStubs(true)],
    async () => {
      await assert.rejects(() => loginUser({ email: "A@B.com", password: "whatever12" }), (error) => {
        assert.equal(error.statusCode, 403);
        assert.match(error.message, /blocked by HireShala\. Reason: Spam\./);
        return true;
      });
    }
  );
});

test("any other disabled account still gets the plain message at sign in", async () => {
  const user = {
    _id: oid(),
    isActive: false,
    role: "student",
    provider: "LOCAL",
    comparePassword: async () => true,
  };

  await withStubs(
    [[User, "findOne", () => ({ select: async () => user })], ...closedAccountStubs(false)],
    async () => {
      await assert.rejects(() => loginUser({ email: "a@b.com", password: "whatever12" }), {
        statusCode: 403,
        message: "Account is disabled",
      });
    }
  );
});

test("a recruiter blocked while signed in is cut off with the reason on the next request", async () => {
  const user = { _id: oid(), isActive: false, role: "recruiter", email: "a@b.com" };
  const token = jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET);

  await withStubs(
    [[User, "findById", () => ({ select: async () => user })], ...closedAccountStubs(true)],
    async () => {
      const req = { cookies: {}, headers: { authorization: `Bearer ${token}` } };
      let error;
      await authMiddleware(req, {}, (e) => {
        error = e;
      });

      assert.equal(error.statusCode, 403);
      assert.equal(error.code ?? error.errorCode, "ACCOUNT_DISABLED");
      assert.match(error.message, /blocked by HireShala/);
    }
  );
});

test("a disabled account that is not a closed recruiter keeps the plain message on later requests", async () => {
  const user = { _id: oid(), isActive: false, role: "student", email: "a@b.com" };
  const token = jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET);

  await withStubs(
    [[User, "findById", () => ({ select: async () => user })], ...closedAccountStubs(false)],
    async () => {
      let error;
      await authMiddleware({ cookies: {}, headers: { authorization: `Bearer ${token}` } }, {}, (e) => {
        error = e;
      });

      assert.equal(error.message, "Account is disabled");
    }
  );
});
