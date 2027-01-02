import assert from "node:assert/strict";
import test, { mock, beforeEach } from "node:test";
import cron from "node-cron";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET ||= "test-only-secret-not-real";
process.env.FRONTEND_URL = "https://portal.test";

const sent = [];
let mailError = null;
const sendMail = async (mail) => {
  if (mailError) throw mailError;
  sent.push(mail);
  return { messageId: "test" };
};
mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  defaultExport: { sendMail },
  namedExports: { sendMail, sendOtpEmail: async () => ({}), sendWelcomeEmail: async () => ({}) },
});

const redisUtil = new URL("../src/utils/otpRedis.util.js", import.meta.url).href;
const actualRedis = await import(redisUtil);
mock.module(redisUtil, {
  namedExports: {
    ...actualRedis,
    getOtp: async () => ({ isVerified: true }),
    consumeVerifiedOtps: async () => true,
  },
});

const load = async (path) => import(`../src/${path}`);
const { default: User } = await load("modules/auth/models/user.model.js");
const { default: Session } = await load("modules/admin/settings/models/session.model.js");
const { default: Recruiter } = await load("modules/recruiter/models/recruiter.model.js");
const { default: Company } = await load("modules/company/models/company.model.js");
const { default: Job } = await load("modules/job/models/job.model.js");
const { default: Internship } = await load("modules/internship/models/internship.model.js");
const { default: Application } = await load("modules/application/models/application.model.js");
const { default: Candidate } = await load("modules/candidate/models/candidate.model.js");
const { default: Payment } = await load("modules/payment/models/payment.model.js");
const { default: PricingModel } = await load(
  "modules/admin/content-management/models/pricing-model.model.js",
);
const { default: Notification } = await load("modules/notification/models/notification.model.js");
const { default: paymentRepository } = await load("modules/payment/repositories/payment.repository.js");
const { default: paymentService } = await load("modules/payment/services/payment.service.js");
const { default: applicationRepository } = await load(
  "modules/application/repositories/application.repository.js",
);
const { default: managedPaymentService } = await load(
  "modules/managed-payment/services/managed-payment.service.js",
);
const { default: applicationService } = await load(
  "modules/application/services/application.service.js",
);
const { changePasswordService } = await load("modules/auth/services/changepassword.service.js");
const { resetPasswordService } = await load("modules/auth/services/resetpassword.service.js");
const { updateRecruiterProfile } = await load("modules/recruiter/services/profile.service.js");
const { updateCompanyService } = await load("modules/company/services/company.service.js");
const { verifyPayment } = await load("modules/recruiter/services/recruiterPayment.service.js");
const emails = await load("services/recruiter-email.service.js");
const jobs = await load("services/recruiter-scheduled-emails.service.js");
const cronModule = await load("cron/recruiterEmails.cron.js");

/* ---------- A tiny in-memory stand-in for the Mongo filters these emails rely on ---------- */

const plain = (value) => (value instanceof Date ? value.getTime() : value ?? null);
const same = (a, b) => String(plain(a)) === String(plain(b));
const read = (doc, path) => path.split(".").reduce((value, key) => value?.[key], doc);
const OPERATORS = {
  $ne: (a, b) => !same(a, b),
  $nin: (a, list) => !list.some((b) => same(a, b)),
  $gt: (a, b) => a != null && plain(a) > plain(b),
  $gte: (a, b) => a != null && plain(a) >= plain(b),
  $lt: (a, b) => a != null && plain(a) < plain(b),
  $lte: (a, b) => a != null && plain(a) <= plain(b),
};
const matchesExpr = (doc, expr) => {
  const [[operator, args]] = Object.entries(expr);
  if (operator === "$and") return args.every((part) => matchesExpr(doc, part));
  return OPERATORS[operator](...args.map((path) => read(doc, path.slice(1))));
};
const matches = (doc, filter) =>
  Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") return expected.some((part) => matches(doc, part));
    if (key === "$expr") return matchesExpr(doc, expected);
    const actual = read(doc, key);
    const operators =
      expected && typeof expected === "object" && !(expected instanceof Date)
        ? Object.entries(expected)
        : [];
    return operators.length && operators[0][0].startsWith("$")
      ? operators.every(([operator, value]) => OPERATORS[operator](actual, value))
      : same(actual, expected);
  });
// Like Mongoose, leaves out undefined values instead of storing them.
const applySet = (doc, values = {}) =>
  Object.assign(doc, Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)));
const fakeUpdateOne = (getDocs) => async (filter, update) => {
  await null;
  const doc = getDocs().find((item) => matches(item, filter));
  if (!doc) return { modifiedCount: 0 };
  applySet(doc, update.$set);
  Object.keys(update.$unset || {}).forEach((key) => delete doc[key]);
  return { modifiedCount: 1 };
};
const query = (value) => {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    lean: async () => (value && !Array.isArray(value) ? { ...value } : value),
  };
  chain.then = (resolve, reject) => Promise.resolve(value).then(resolve, reject);
  return chain;
};

const RECRUITER_ID = "64b000000000000000000001";
const USER_ID = "64b000000000000000000002";
const COMPANY_ID = "64b000000000000000000003";
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2027-01-10T06:30:00.000Z"); // noon in India
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

let recruiter;
let company;
let user;
let jobDocs;
let internshipDocs;
let payment;
let notifications;

beforeEach(() => {
  sent.length = 0;
  mailError = null;
  notifications = [];
  jobDocs = [];
  internshipDocs = [];
  recruiter = {
    _id: RECRUITER_ID,
    userId: USER_ID,
    firstName: "Asha",
    lastName: "Rao",
    companyName: "Acme",
    companyId: COMPANY_ID,
    accountStatus: "under_review",
    personalEmail: "asha@example.test",
    contactNumber: "9000000000",
    whatsappNumber: "9000000000",
    designation: "HR",
    workLocation: "Pune",
    toObject() {
      const { toObject, ...rest } = this;
      return rest;
    },
  };
  company = {
    _id: COMPANY_ID,
    createdByModel: "Recruiter",
    createdBy: RECRUITER_ID,
    recruiterId: RECRUITER_ID,
    verificationStatus: "PENDING",
    organizationName: "Acme",
    officialEmail: "hr@acme.test",
    contactNumber: "9000000000",
    industry: "IT",
    companySize: "1-10",
    location: "Pune",
    fullAddress: "MG Road, Pune",
  };
  user = {
    _id: USER_ID,
    email: "asha@acme.test",
    role: "recruiter",
    provider: "LOCAL",
    isActive: true,
    isEmailVerified: true,
    comparePassword: async (value) => value === "old-password",
    save: async () => user,
  };
  payment = {
    _id: "64b000000000000000000009",
    userId: USER_ID,
    moduleType: "RecruiterPosting",
    amount: 499,
    currency: "INR",
    paymentStatus: "SUCCESS",
    razorpayPaymentId: "pay_TEST123",
    razorpaySignature: "secret-signature",
    paymentDate: new Date("2027-01-10T20:00:00.000Z"),
  };

  Recruiter.findOne = () => query(recruiter);
  Recruiter.findById = () => query(recruiter);
  Recruiter.updateOne = fakeUpdateOne(() => [recruiter]);
  const saveRecruiter = (_filter, update) => query(applySet(recruiter, update.$set));
  Recruiter.findOneAndUpdate = saveRecruiter;
  Recruiter.findByIdAndUpdate = saveRecruiter;
  Company.findOne = () => query(company);
  Company.findById = () => query(company);
  Company.findByIdAndUpdate = (_id, update) =>
    query(applySet(company, update.$set || update));
  User.findById = () => query(user);
  User.findOne = () => query(user);
  Session.updateMany = async () => ({});
  Job.updateOne = fakeUpdateOne(() => jobDocs);
  Internship.updateOne = fakeUpdateOne(() => internshipDocs);
  const fakeFind = (getDocs) => (filter) =>
    query(getDocs().filter((doc) => matches(doc, filter)).map((doc) => ({ ...doc })));
  Job.find = fakeFind(() => jobDocs);
  Internship.find = fakeFind(() => internshipDocs);
  Payment.updateOne = fakeUpdateOne(() => [payment]);
  PricingModel.findOne = () => query({ price: 499, visibilityDuration: 30 });
  Application.countDocuments = async () => 17;
  Notification.create = async (data) => {
    notifications.push(data);
    return { _id: "n", ...data };
  };
});

const assertSafeMail = (mail) => {
  assert.equal(mail.to, "asha@acme.test");
  assert.ok(mail.html && mail.text);
  assert.doesNotMatch(mail.html, /<script/i);
  assert.doesNotMatch(mail.subject, /[\r\n]/);
};

/* ------------------------------ Repeat clicks on decisions ------------------------------ */

test("two simultaneous approvals of an account or a post send one email each", async () => {
  const account = { recruiterId: RECRUITER_ID, previousStatus: "under_review", status: "approved" };
  await Promise.all([
    emails.sendRecruiterAccountStatusEmail(account),
    emails.sendRecruiterAccountStatusEmail(account),
  ]);
  assert.equal(sent.length, 1);

  jobDocs = [{ _id: "j1" }];
  const post = { recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "j1", title: "Dev", previousStatus: "UNDER_REVIEW", decision: "approved" };
  await Promise.all([
    emails.sendRecruiterPostDecisionEmail(post),
    emails.sendRecruiterPostDecisionEmail(post),
  ]);
  assert.equal(sent.length, 2);
});

test("a repeated decision or a post brought back from hold is not announced again", async () => {
  jobDocs = [{ _id: "j1" }, { _id: "j2" }];
  const post = { recruiterId: RECRUITER_ID, opportunityType: "JOB", title: "Dev" };
  const decide = (opportunityId, previousStatus, decision) =>
    emails.sendRecruiterPostDecisionEmail({ ...post, opportunityId, previousStatus, decision });

  assert.equal(await decide("j1", "REJECTED", "rejected"), false);
  assert.equal(await decide("j1", "UNDER_REVIEW", "approved"), true);
  assert.equal(await decide("j1", "ON_HOLD", "approved"), false);
  assert.equal(await decide("j2", "ON_HOLD", "approved"), true, "held before it was ever live");
  assert.equal(sent.length, 2);
});

test("every kind of HireShala HR account gets premium portal links", async () => {
  recruiter.isAdminManaged = true;
  await emails.sendRecruiterAccountStatusEmail({ recruiterId: RECRUITER_ID, status: "approved" });
  assert.match(sent[0].html, /\/premium-hr-recruiter\/dashboard/);
});

/* ---------------------------------------- Email 3 ---------------------------------------- */

const saveProfile = async () => {
  await updateRecruiterProfile(USER_ID, { designation: "HR Lead" }, "asha@acme.test");
  await settle();
};
const saveCompany = async (data = { fullAddress: "MG Road, Pune" }) => {
  await updateCompanyService(COMPANY_ID, USER_ID, data, "asha@acme.test");
  await settle();
};

test("under review: profile first then company sends one email, and later edits send none", async () => {
  company.fullAddress = "";
  await saveProfile();
  assert.equal(sent.length, 0, "the company is still incomplete");

  await saveCompany();
  assert.equal(sent.length, 1);
  assertSafeMail(sent[0]);
  assert.equal(sent[0].subject, "Profile completed successfully");
  assert.match(sent[0].html, /https:\/\/portal\.test\/recruiter\/profile/);

  recruiter.lastEmailEvent.at = new Date(Date.now() - DAY);
  await saveProfile();
  await saveCompany();
  assert.equal(sent.length, 1);
});

test("under review: company first then profile sends one email", async () => {
  recruiter.designation = "";
  await saveCompany();
  assert.equal(sent.length, 0);
  await saveProfile();
  assert.equal(sent.length, 1);
});

test("under review: a rejected recruiter who resubmits gets it once for the new review", async () => {
  for (const save of [saveProfile, saveCompany]) {
    sent.length = 0;
    Object.assign(recruiter, {
      accountStatus: "rejected",
      reviewEmailSentAt: new Date(Date.now() - DAY),
      lastEmailEvent: { event: "account.rejected", at: new Date() },
    });
    await save();
    assert.equal(recruiter.accountStatus, "under_review");
    assert.equal(sent.length, 1);
    await save();
    assert.equal(sent.length, 1);
  }
});

test("under review: simultaneous saves send one, HR accounts none, and a failed send can retry", async () => {
  const send = () => emails.sendRecruiterUnderReviewEmail({ recruiterId: RECRUITER_ID });
  mailError = new Error("SMTP down");
  await saveProfile();
  assert.equal(recruiter.reviewEmailSentAt, null);

  mailError = null;
  assert.deepEqual((await Promise.all([send(), send()])).sort(), [false, true]);

  recruiter.reviewEmailSentAt = null;
  recruiter.lastEmailEvent = undefined;
  recruiter.isManagedHiringHr = true;
  assert.equal(await send(), false);
});

/* ---------------------------------------- Email 8 ---------------------------------------- */

const digestRow = (overrides = {}) => ({
  _id: RECRUITER_ID,
  previousSentAt: null,
  since: new Date(NOW.getTime() - DAY),
  posts: [
    { title: "Web Developer", count: 12 },
    { title: "<script>x</script>", count: 1 },
  ],
  ...overrides,
});

test("digest: lists each post, and two servers at the same moment send one", async () => {
  Application.aggregate = async () => [digestRow()];
  const runs = await Promise.all([
    jobs.sendApplicationDigests({ now: NOW }),
    jobs.sendApplicationDigests({ now: NOW }),
  ]);
  assert.equal(runs[0].sent + runs[1].sent, 1);
  assert.equal(runs[0].skipped + runs[1].skipped, 1);
  assertSafeMail(sent[0]);
  assert.equal(sent[0].subject, "You received 13 new applications today");
  assert.doesNotMatch(sent[0].html, / Information<|aria-hidden/, "no title or icon");
  assert.match(sent[0].text, /Web Developer: 12/);
  assert.match(sent[0].html, /&lt;script&gt;/);
  assert.match(sent[0].html, /\/recruiter\/applications/);
  assert.deepEqual(recruiter.applicationDigestSentAt, NOW);
});

test("digest: nothing new sends nothing, and one application is singular", async () => {
  Application.aggregate = async () => [];
  assert.deepEqual(await jobs.sendApplicationDigests({ now: NOW }), { sent: 0, skipped: 0, failed: 0 });
  Application.aggregate = async () => [digestRow({ posts: [{ title: "Dev", count: 1 }] })];
  await jobs.sendApplicationDigests({ now: NOW });
  assert.equal(sent[0].subject, "You received 1 new application today");
});

test("digest: a failed send restores the date so the next run includes the same applications", async () => {
  mailError = new Error("SMTP down");
  const row = digestRow();
  Application.aggregate = async () => [row];
  assert.equal((await jobs.sendApplicationDigests({ now: NOW })).failed, 1);
  assert.deepEqual(recruiter.applicationDigestSentAt, row.since, "a first run keeps its start");

  mailError = null;
  const next = new Date(NOW.getTime() + DAY);
  Application.aggregate = async () => [digestRow({ previousSentAt: row.since, since: row.since })];
  assert.equal((await jobs.sendApplicationDigests({ now: next })).sent, 1);
});

test("digest: one failure does not stop the others", async () => {
  Application.aggregate = async () => Array.from({ length: 7 }, () => digestRow());
  const original = Recruiter.updateOne;
  let calls = 0;
  Recruiter.updateOne = async (...args) => {
    calls += 1;
    if (calls === 1) throw new Error("db hiccup");
    return original(...args);
  };
  const counts = await jobs.sendApplicationDigests({ now: NOW });
  assert.deepEqual(counts, { sent: 1, skipped: 5, failed: 1 });
});

test("applying notifies the recruiter's user account and sends no recruiter email", async () => {
  const internship = {
    _id: "64b0000000000000000000aa",
    title: `Intern ${"x".repeat(600)}`,
    applicationDeadline: new Date(Date.now() + DAY),
  };
  Candidate.findOne = async () => ({ firstName: "Ria", profileCompletionPercentage: 90, resume: { url: "https://x.test/cv.pdf" } });
  // The public lookup hides the recruiter; the second lookup reads the owner.
  Internship.findOne = () => query({ ...internship, isPaid: true });
  Internship.findById = () => query({ ...internship, recruiterId: RECRUITER_ID });
  applicationRepository.findExistingApplication = async () => null;
  applicationRepository.createApplication = async (data) => ({ _id: "app1", ...data });
  managedPaymentService.assertPaymentCompleted = async () => {};

  const apply = () =>
    applicationService.applyForOpportunity("64b0000000000000000000bb", {
      applicationType: "INTERNSHIP",
      internshipId: internship._id,
    });
  await apply();
  await settle();

  const notice = notifications.find(({ type }) => type === "NEW_CANDIDATE_APPLIED");
  assert.equal(notice.recipient, USER_ID);
  assert.match(notice.message, /^A new candidate applied to Intern/);
  assert.ok(notice.title.length <= 120 && notice.message.length <= 500);
  assert.doesNotMatch(JSON.stringify(notice), /Ria|cv\.pdf/);
  assert.equal(sent.filter(({ subject }) => /new application/i.test(subject)).length, 0);

  Notification.create = async () => { throw new Error("db down"); };
  assert.equal((await apply())._id, "app1", "a failed notification never fails the application");
  await settle();
});

/* ---------------------------------------- Email 9 ---------------------------------------- */

const changePassword = () =>
  changePasswordService(USER_ID, {
    currentPassword: "old-password",
    newPassword: "New-password-1",
    confirmPassword: "New-password-1",
  });

test("password change and reset email a recruiter without the password", async () => {
  user.password = "$2b$04$abcdefghijklmnopqrstuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu";
  await changePassword();
  await settle();
  recruiter.lastEmailEvent.at = new Date(Date.now() - DAY);
  await resetPasswordService({ email: user.email, newPassword: "New-password-2" });
  await settle();

  assert.equal(sent.length, 2);
  for (const mail of sent) {
    assertSafeMail(mail);
    assert.equal(mail.subject, "Your HireShala password was changed");
    assert.match(mail.text, /India time/);
    assert.match(mail.html, /https:\/\/portal\.test\/recruiter-login/);
    assert.doesNotMatch(mail.html + mail.text, /New-password/);
  }
});

test("a student changing or resetting a password gets no new email", async () => {
  user.role = "student";
  user.password = "$2b$04$abcdefghijklmnopqrstuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu";
  await changePassword();
  await resetPasswordService({ email: user.email, newPassword: "New-password-2" });
  await settle();
  assert.equal(sent.length, 0);
});

/* ---------------------------------------- Email 10 --------------------------------------- */

const setupPayment = (isJob) => {
  const post = {
    _id: "64b0000000000000000000cc",
    recruiterId: RECRUITER_ID,
    title: "Dev\r\nBcc: x@evil.test <script>",
    status: "PENDING_PAYMENT",
    isPaid: false,
    workModes: ["REMOTE"],
    companyId: { _id: COMPANY_ID, organizationName: "Acme" },
    numberOfOpenings: 3,
    ...(isJob
      ? {
          location: { city: "Pune", state: "Maharashtra" },
          package: { minCTC: 600000, maxCTC: 800000 },
          employmentType: "FULL_TIME",
          experience: "Fresher",
          applicationEndDate: new Date("2037-01-15T18:29:59.000Z"),
        }
      : {
          location: "Indore",
          internshipType: "Paid",
          stipend: { min: 10000, max: 10000 },
          internshipDuration: "6 Months",
          applicationDeadline: new Date("2037-01-15T18:29:59.999Z"),
        }),
    save: async () => post,
  };
  payment.referenceId = post._id;
  Job.findById = () => query(isJob ? post : null);
  Internship.findById = () => query(isJob ? null : post);
  paymentRepository.findPaymentByOrderId = async () => payment;
  paymentService.verifyPayment = async () => payment;
  return {
    post,
    verify: async () => {
      const result = await verifyPayment({
        userId: USER_ID,
        opportunityType: isJob ? "job" : "internship",
        opportunityId: post._id,
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_TEST123",
        razorpay_signature: "secret-signature",
      });
      await settle();
      return result;
    },
  };
};

test("receipt: one email with the amount in rupees, and repeat verification sends nothing", async () => {
  for (const isJob of [true, false]) {
    sent.length = 0;
    payment.receiptEmailSentAt = null;
    const { verify } = setupPayment(isJob);
    await verify();
    assert.equal((await verify()).alreadyVerified, true);

    const label = isJob ? "job" : "internship";
    assert.equal(sent.length, 1, "the receipt replaces the post received email");
    assertSafeMail(sent[0]);
    assert.ok(sent[0].subject.startsWith(`Payment received for your ${label} post: Dev`));
    assert.match(sent[0].text, /Amount paid: INR 499\.00/);
    assert.match(sent[0].text, /Razorpay payment ID: pay_TEST123/);
    assert.match(sent[0].text, /Payment date: 11 January 2027/, "the date is in India time");
    assert.match(sent[0].text, /Post status: Under review/);
    assert.match(
      sent[0].text,
      isJob
        ? /\n\nJob Information\nDesignation: Dev[^\n]*\nLocation: Pune, Maharashtra\nWork mode: Remote\nSalary: ₹6,00,000 - ₹8,00,000 per year\nJob type: Full time\nOpenings: 3\nExperience: Fresher\n\nView your posts: /
        : /\n\nInternship Information\nDesignation: Dev[^\n]*\nLocation: Indore\nWork mode: Remote\nStipend: ₹10,000 per month\nDuration: 6 Months\nOpenings: 3\n\nView your posts: /,
    );
    assert.match(
      sent[0].text,
      /\n\nPayment Information\nAmount paid: [^\n]+\nRazorpay payment ID: [^\n]+\nPayment date: [^\n]+\nPost status: Under review\n\n/,
    );
    assert.doesNotMatch(sent[0].text + sent[0].html, / role:|(Job|Internship) post:|Company:|Last date/, "no dropped or repeated rows");
    const inOrder = [
      "Payment Information</td>", ">Amount paid:</td>", ">Razorpay payment ID:</td>", ">Payment date:</td>", ">Post status:</td>",
      `${isJob ? "Job" : "Internship"} Information</td>`, ">Designation:</td>", ">Location:</td>", ">Work mode:</td>",
      ...(isJob
        ? [">Salary:</td>", ">Job type:</td>", ">Openings:</td>", ">Experience:</td>"]
        : [">Stipend:</td>", ">Duration:</td>", ">Openings:</td>"]),
      "<a ", ">Best regards,<br>",
    ].map((part) => {
      assert.equal(sent[0].html.split(part).length, 2, `once: ${part}`);
      return sent[0].html.indexOf(part);
    });
    assert.deepEqual(inOrder, [...inOrder].sort((a, b) => a - b));
    assert.match(sent[0].text, /^Hi Asha Rao,[\s\S]*Best regards,\nTeam HireShala$/);
    assert.match(sent[0].html, new RegExp(`/recruiter/${label}s"`));
    assert.doesNotMatch(sent[0].html + sent[0].text, /secret-signature|tax invoice/i);
  }
});

test("post deleted: emailed when an admin deletes a post, never when recruiters delete their own", async () => {
  const { deleteJobService } = await load("modules/job/services/job.service.js");
  const { deleteInternshipService } = await load("modules/internship/services/internship.service.js");
  const { deleteAdminJobService } = await load("modules/admin/job-management/services/job-management.service.js");
  const { deleteAdminInternshipService } = await load("modules/admin/internship-list/services/internship-list.service.js");
  for (const path of ["saved-internship", "internship-report", "internship-event"]) {
    (await load(`modules/internship/models/${path}.model.js`)).default.deleteMany = async () => ({});
  }

  for (const [Model, docs, label, byRecruiter, byAdmin] of [
    [Job, () => jobDocs, "Job", (id) => deleteJobService(id, USER_ID), deleteAdminJobService],
    [Internship, () => internshipDocs, "Internship",
      (id) => deleteInternshipService(id, { id: USER_ID, role: "recruiter" }), deleteAdminInternshipService],
  ]) {
    const post = () => ({
      _id: "64b00000000000000000000a", recruiterId: RECRUITER_ID, title: "Dev", status: "UNDER_REVIEW",
      companyId: { organizationName: "Acme" },
    });
    const reset = () => docs().splice(0, docs().length, post());
    const update = (_id, change) => query(applySet(docs()[0], change.$set || change));
    Model.findById = Model.findOne = () => query({ ...docs()[0] });
    Model.findByIdAndUpdate = Model.findOneAndUpdate = update;

    sent.length = 0;
    reset();
    await byRecruiter(post()._id);
    await settle();
    assert.equal(docs()[0].status, "DELETED");
    assert.equal(sent.length, 0, `${label}: the recruiter deleted it`);

    reset();
    await byAdmin(post()._id, "Duplicate post", USER_ID);
    await settle();
    assert.equal(docs()[0].isDeleted, true);
    assert.equal(sent.length, 1, `${label}: an admin deleted it`);
    assertSafeMail(sent[0]);
    assert.equal(sent[0].subject, `Update: Your ${label} Post Has Been Deleted`);
    assert.ok(sent[0].text.includes(`Reason: Duplicate post\n\n${label} Information\nDesignation: Dev\n`));

    mailError = new Error("SMTP down");
    reset();
    await byAdmin(post()._id, "Duplicate post", USER_ID);
    await settle();
    assert.equal(docs()[0].status, "DELETED", "a mail failure does not stop the delete");
    mailError = null;
  }
});

test("receipt: simultaneous sends give one email, and a mail failure never fails the payment", async () => {
  const receipt = { recruiterId: RECRUITER_ID, payment, opportunityType: "JOB", title: "Dev", status: "PUBLISHED" };
  await Promise.all([
    emails.sendRecruiterPaymentReceiptEmail(receipt),
    emails.sendRecruiterPaymentReceiptEmail(receipt),
  ]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Post status: Live/);

  mailError = new Error("SMTP down");
  payment.receiptEmailSentAt = null;
  const { verify, post } = setupPayment(true);
  assert.equal((await verify()).success, true);
  assert.equal(post.status, "UNDER_REVIEW");
});

test("receipt: a failed payment or wrong signature sends nothing", async () => {
  const { verify, post } = setupPayment(true);
  paymentService.verifyPayment = async () => { throw new Error("Invalid payment signature."); };
  await assert.rejects(verify, /signature/);
  await settle();
  assert.equal(sent.length, 0);
  assert.equal(post.isPaid, false);
});

/* ---------------------------------- Emails 11a and 11b ----------------------------------- */

const endOfIstDay = (offsetDays) => new Date(Date.UTC(2027, 0, 10 + offsetDays, 18, 29, 59));
const livePost = (daysLeft, overrides = {}) => ({
  _id: `post-${daysLeft}`,
  recruiterId: RECRUITER_ID,
  title: "Dev",
  isPaid: true,
  status: "PUBLISHED",
  publishedAt: new Date(NOW.getTime() - 20 * DAY),
  applicationEndDate: endOfIstDay(daysLeft),
  ...overrides,
});
const remind = (now = NOW) => jobs.sendExpiryReminders({ now });

test("closing soon: sent at 3 days, 1 day and today, but not at 4 days or for a free post", async () => {
  const cases = [
    [4, {}, null],
    [3, {}, "in 3 days"],
    [1, {}, "in 1 day"],
    [0, {}, "today"],
    [2, { isPaid: false }, null],
    [2, { status: "CLOSED" }, null],
  ];
  for (const [days, overrides, when] of cases) {
    sent.length = 0;
    jobDocs = [livePost(days, overrides)];
    await remind();
    assert.equal(sent.length, when ? 1 : 0, `${days} days ${JSON.stringify(overrides)}`);
    if (!when) continue;
    assertSafeMail(sent[0]);
    assert.equal(sent[0].subject, `Your job post closes ${when}: Dev`);
    assert.match(sent[0].text, new RegExp(`${10 + days} January 2027`));
    assert.doesNotMatch(sent[0].text, /extend/i);
  }
});

test("closing soon: once per last date, and again after reopening with a new date", async () => {
  const post = livePost(2);
  jobDocs = [post];
  await Promise.all([remind(), remind()]);
  await remind();
  assert.equal(sent.length, 1);
  assert.deepEqual(post.expiryReminderSentFor, post.applicationEndDate);

  post.reopenedAt = endOfIstDay(4);
  post.applicationEndDate = endOfIstDay(14);
  await remind(new Date(NOW.getTime() + 12 * DAY));
  assert.equal(sent.length, 2);
});

test("closing soon: skips a post that went live or was reopened with 3 days or less left", async () => {
  jobDocs = [
    livePost(2, { publishedAt: new Date(NOW.getTime() - DAY / 2) }),
    livePost(3, { reopenedAt: new Date(NOW.getTime() - DAY / 4) }),
  ];
  await remind();
  assert.equal(sent.length, 0);
});

test("closing soon: internships use their own date and wording, and a failed send retries", async () => {
  const { applicationEndDate, ...rest } = livePost(1);
  internshipDocs = [{ ...rest, applicationDeadline: applicationEndDate }];
  mailError = new Error("SMTP down");
  assert.equal((await remind()).failed, 1);
  assert.equal(internshipDocs[0].expiryReminderSentFor, null);
  mailError = null;
  assert.equal((await remind()).sent, 1);
  assert.match(sent[0].subject, /^Your internship post closes in 1 day/);
});

const closedPost = (overrides = {}) =>
  livePost(-1, {
    _id: "closed",
    status: "EXPIRED",
    applicationEndDate: new Date(NOW.getTime() - DAY / 2),
    closedAt: new Date(NOW.getTime() - DAY / 2 + 60_000),
    ...overrides,
  });
const notifyClosed = () => jobs.sendClosedPostEmails({ now: NOW });

test("closed: one email with the application total for jobs and internships", async () => {
  const { applicationEndDate, ...rest } = closedPost();
  jobDocs = [closedPost()];
  internshipDocs = [{ ...rest, status: "CLOSED", applicationDeadline: applicationEndDate }];
  await Promise.all([notifyClosed(), notifyClosed()]);
  await notifyClosed();

  assert.deepEqual(
    sent.map(({ subject }) => subject).sort(),
    ["Your internship post has closed: Dev", "Your job post has closed: Dev"],
  );
  sent.forEach(assertSafeMail);
  assert.match(sent[0].text, /Total applications: 17/);
  assert.match(sent[0].html, />Total applications:<\/td>\s*<td [^>]*>17<\/td>/);
  assert.doesNotMatch(sent[0].html, / Information<|aria-hidden/, "no title or icon");
  assert.match(sent[0].text, /reopen it with a new last date/);
});

test("closed: nothing for a free post, a post the recruiter closed, or one closed long ago", async () => {
  const end = closedPost().applicationEndDate.getTime();
  jobDocs = [
    closedPost({ isPaid: false }),
    closedPost({ closedAt: new Date(end - 60_000) }),
    closedPost({ closedAt: new Date(NOW.getTime() - 2 * DAY), applicationEndDate: new Date(NOW.getTime() - 3 * DAY) }),
  ];
  await notifyClosed();
  assert.equal(sent.length, 0);
});

test("closed: reopening is not offered once the paid days have run out", async () => {
  jobDocs = [closedPost({ publishedAt: new Date(NOW.getTime() - 31 * DAY) })];
  await notifyClosed();
  assert.equal(sent.length, 1);
  assert.doesNotMatch(sent[0].text, /reopen/);
});

/* ------------------------------------------ Cron ------------------------------------------ */

test("the cron starts only when switched on, and only once", () => {
  const saved = { ...process.env };
  const start = (values) => {
    Object.assign(process.env, { NODE_ENV: "production", SKIP_DB_CONNECTION: "false" }, values);
    return cronModule.startRecruiterEmailsCron();
  };
  const schedule = mock.method(cron, "schedule");
  try {
    delete process.env.RECRUITER_CRON_EMAILS_ENABLED;
    assert.equal(start({}), null, "off by default");
    assert.equal(start({ RECRUITER_CRON_EMAILS_ENABLED: "false" }), null);
    assert.equal(start({ RECRUITER_CRON_EMAILS_ENABLED: "true", NODE_ENV: "test" }), null);
    assert.equal(start({ RECRUITER_CRON_EMAILS_ENABLED: "true", SKIP_DB_CONNECTION: "true" }), null);

    const tasks = start({ RECRUITER_CRON_EMAILS_ENABLED: "true" });
    assert.equal(tasks.length, 1);
    assert.equal(start({ RECRUITER_CRON_EMAILS_ENABLED: "true" }), tasks);

    // Only the daily summary: paid posts no longer close on their last date.
    assert.deepEqual(
      schedule.mock.calls.map(({ arguments: [time, run, options] }) => [time, run, options]),
      [["0 18 * * *", cronModule.runDailyRecruiterEmails, { timezone: "Asia/Kolkata" }]],
    );
  } finally {
    schedule.mock.restore();
    cronModule.stopRecruiterEmailsCron();
    for (const key of ["NODE_ENV", "SKIP_DB_CONNECTION", "RECRUITER_CRON_EMAILS_ENABLED"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
