import assert from "node:assert/strict";
import test, { mock, beforeEach } from "node:test";
import bcrypt from "bcrypt";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET ||= "test-only-secret-not-real";
process.env.FRONTEND_URL = "https://portal.test";

const sent = [];
let mailError = null;

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  defaultExport: {},
  namedExports: {
    sendMail: async (mail) => {
      if (mailError) throw mailError;
      sent.push(mail);
      return { messageId: "test" };
    },
    sendOtpEmail: async () => ({}),
    sendWelcomeEmail: async () => ({}),
  },
});

const redisUtil = new URL("../src/utils/otpRedis.util.js", import.meta.url).href;
const actualRedis = await import(redisUtil);
let otpRecord = null;
mock.module(redisUtil, {
  namedExports: {
    ...actualRedis,
    getOtp: async () => otpRecord,
    markOtpVerified: async () => {},
    deleteOtp: async () => {},
  },
});

const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Notification } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const emails = await import("../src/services/recruiter-email.service.js");
const { notifyRecruiterPostApproved, notifyRecruiterPostDeleted, notifyRecruiterPostRecheck } = await import(
  "../src/modules/job/events/opportunity.events.js"
);
const { verifyOtpService } = await import("../src/modules/auth/services/verifyotp.service.js");
const { updateRecruiterStatusController } = await import(
  "../src/modules/admin/recruiter-management/controllers/recruiter-management.controller.js"
);

const query = (value) => {
  const chain = { select: () => chain, populate: () => chain, sort: () => chain, lean: async () => value };
  chain.then = (resolve, reject) => Promise.resolve(value).then(resolve, reject);
  return chain;
};

const RECRUITER_ID = "64b000000000000000000001";
const USER_ID = "64b000000000000000000002";
let recruiter;
let user;

beforeEach(() => {
  sent.length = 0;
  mailError = null;
  recruiter = {
    _id: RECRUITER_ID,
    userId: USER_ID,
    firstName: "Asha",
    lastName: "Rao",
    companyName: "Acme",
    accountStatus: "under_review",
    personalEmail: "asha@example.test",
    contactNumber: "9000000000",
    whatsappNumber: "9000000000",
    designation: "HR",
    workLocation: "Pune",
  };
  user = { _id: USER_ID, email: "asha@acme.test", role: "recruiter", isEmailVerified: false, save: async () => {} };
  Company.findOne = () =>
    query({
      createdByModel: "Recruiter",
      createdBy: RECRUITER_ID,
      organizationName: "Acme",
      officialEmail: "hr@acme.test",
      contactNumber: "9000000000",
      industry: "IT",
      companySize: "1-10",
      location: "Pune",
      fullAddress: "Pune",
    });
  Recruiter.findOne = () => query(recruiter);
  Recruiter.findById = () => query(recruiter);
  Recruiter.updateOne = async () => ({ modifiedCount: 1 });
  Job.updateOne = async () => ({ modifiedCount: 1 });
  Internship.updateOne = async () => ({ modifiedCount: 1 });
  Job.findById = () => query(null);
  Internship.findById = () => query(null);
  User.findById = () => query(user);
  User.findOne = () => query(user);
  RecruiterAccessAction.create = async (data) => data;
  Notification.create = async (data) => ({ _id: "n", ...data });
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const setStatus = async (status, reason) => {
  Recruiter.findByIdAndUpdate = () => query({ ...recruiter, accountStatus: status });
  let error;
  const res = { status: () => res, json: () => res };
  await updateRecruiterStatusController(
    { params: { recruiterId: RECRUITER_ID }, body: { status, reason }, user: { id: USER_ID } },
    res,
    (e) => { error = e; },
  );
  await settle();
  assert.equal(error, undefined);
};

test("verifying the sign-up OTP sends one welcome email to a recruiter", async () => {
  otpRecord = { otpHash: await bcrypt.hash("123456", 4), attempts: 0, isVerified: false };
  const body = { email: user.email, otp: "123456", purpose: "REGISTER" };

  await verifyOtpService(body);
  await settle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "asha@acme.test");
  assert.match(sent[0].subject, /^Welcome to Hireshala,/);
  assert.match(sent[0].text, /^Dear Recruiter,/);
  assert.match(sent[0].html, /https:\/\/portal\.test\/recruiter\/info/);

  await verifyOtpService(body);
  await settle();
  assert.equal(sent.length, 1, "an already verified account is not welcomed again");
});

test("a student verifying an OTP gets no recruiter email", async () => {
  otpRecord = { otpHash: await bcrypt.hash("123456", 4), attempts: 0, isVerified: false };
  user.role = "student";
  user.studentId = "HS1";
  await verifyOtpService({ email: user.email, otp: "123456", purpose: "REGISTER" });
  await settle();
  assert.equal(sent.length, 0);
});

test("admin approval emails the recruiter once", async () => {
  await setStatus("approved");
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /Account Has Been Approved!$/);

  recruiter.accountStatus = "approved";
  await setStatus("approved");
  assert.equal(sent.length, 1, "saving the same status again sends nothing");
});

test("account rejection emails the reason once", async () => {
  await setStatus("rejected", "GST <b>number</b> is wrong");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "asha@acme.test");
  assert.equal(sent[0].subject, "Update on Your Hireshala Account Verification");
  assert.match(sent[0].text, /Reason: GST <b>number<\/b> is wrong/);
  assert.match(sent[0].html, /GST &lt;b&gt;number&lt;\/b&gt; is wrong/);
  assert.match(sent[0].html, /https:\/\/portal\.test\/recruiter\/profile/);

  recruiter.accountStatus = "rejected";
  await setStatus("rejected", "GST number is wrong");
  assert.equal(sent.length, 1);
});

test("putting an account on hold emails the recruiter once", async () => {
  await setStatus("on_hold");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "asha@acme.test");
  assert.equal(sent[0].subject, "Your HireShala recruiter account is on hold");
  assert.ok(sent[0].html && sent[0].text);
  assert.match(sent[0].html, /https:\/\/portal\.test\/recruiter\/profile/);

  recruiter.accountStatus = "on_hold";
  await setStatus("on_hold");
  assert.equal(sent.length, 1);
});

test("removing a post emails the recruiter the reason, for jobs and internships", async () => {
  for (const [opportunityType, label] of [["JOB", "job"], ["INTERNSHIP", "internship"]]) {
    sent.length = 0;
    await notifyRecruiterPostDeleted({
      recruiterId: RECRUITER_ID,
      opportunityType,
      opportunityId: "p1",
      title: "Dev",
      previousStatus: "PUBLISHED",
      reason: "Duplicate <script>post</script>",
    });
    await settle();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "asha@acme.test");
    assert.equal(sent[0].subject, `Update: Your ${label === "job" ? "Job" : "Internship"} Post Has Been Deleted`);
    assert.match(sent[0].text, /Reason: Duplicate/);
    assert.match(sent[0].html, /Duplicate &lt;script&gt;/);
    assert.doesNotMatch(sent[0].html, /<script>/);
    assert.match(sent[0].html, new RegExp(`/recruiter/${label}s"`));
  }
});

test("reopening a post straight to live sends nothing, but reopening into review is acknowledged", async () => {
  for (const [opportunityType, label] of [["JOB", "job"], ["INTERNSHIP", "internship"]]) {
    for (const previousStatus of ["CLOSED", "EXPIRED", "ON_HOLD", "PUBLISHED"]) {
      sent.length = 0;
      const post = { recruiterId: RECRUITER_ID, opportunityType, opportunityId: "p1", title: "Dev", previousStatus };

      assert.equal(await emails.sendRecruiterPostSubmittedEmail({ ...post, status: "PUBLISHED" }), false);
      assert.equal(sent.length, 0, `${label} reopened from ${previousStatus}`);

      await emails.sendRecruiterPostSubmittedEmail({ ...post, status: "UNDER_REVIEW" });
      assert.equal(sent.length, 1, `${label} from ${previousStatus} to review`);
      assert.equal(sent[0].subject, `Your ${label === "job" ? "Job" : "Internship"} Post Has Been Submitted Successfully!`);
    }
  }
});

test("post approval and recheck email the recruiter with the admin's comment escaped", async () => {
  const post = { recruiterId: RECRUITER_ID, opportunityId: "p1", title: "Dev <b>" };
  await notifyRecruiterPostApproved({ ...post, opportunityType: "JOB" });
  await notifyRecruiterPostRecheck({ ...post, opportunityType: "INTERNSHIP", reason: "Add <script>pay</script>" });
  await settle();

  assert.equal(sent.length, 2);
  assert.match(sent[0].subject, /^Your Job Post Is Approved and Live/);
  assert.match(sent[0].html, /\/recruiter\/jobs"/);
  assert.match(sent[1].subject, /Resubmit Your Internship Post$/);
  assert.match(sent[1].html, /Add &lt;script&gt;/);
  assert.doesNotMatch(sent[1].html, /<script>/);
});

test("a submitted post is acknowledged only when it enters review or goes live", async () => {
  const post = { recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "p1", title: "Dev" };
  await emails.sendRecruiterPostSubmittedEmail({ ...post, status: "DRAFT" });
  await emails.sendRecruiterPostSubmittedEmail({ ...post, status: "PENDING_PAYMENT" });
  await emails.sendRecruiterPostSubmittedEmail({ ...post, previousStatus: "UNDER_REVIEW", status: "UNDER_REVIEW" });
  assert.equal(sent.length, 0);

  await emails.sendRecruiterPostSubmittedEmail({ ...post, previousStatus: "RECHECK", status: "UNDER_REVIEW" });
  recruiter.isManagedHiringHr = true;
  await emails.sendRecruiterPostSubmittedEmail({ ...post, status: "PUBLISHED" });
  assert.match(sent[0].subject, /^Your Job Post Has Been Submitted/);
  assert.match(sent[1].subject, /is live/);
  assert.match(sent[1].html, /\/premium-hr-recruiter\/jobs/);
});

test("access changes email the right address and skip deleted placeholders", async () => {
  await emails.sendRecruiterAccessEmail({ recruiterId: RECRUITER_ID, accessStatus: "blocked", reason: "Spam" });
  assert.match(sent[0].text, /Reason: Spam/);

  user.email = "deleted-1@deleted.hireshala.invalid";
  await emails.sendRecruiterAccessEmail({ recruiterId: RECRUITER_ID, accessStatus: "deleted", to: "asha@acme.test" });
  assert.equal(sent[1].to, "asha@acme.test");
  assert.equal(await emails.sendRecruiterAccessEmail({ recruiterId: RECRUITER_ID, accessStatus: "active" }), false);
  assert.equal(sent.length, 2);
});

test("a mail failure never reaches the caller", async () => {
  mailError = new Error("SMTP down");
  await setStatus("approved");
  assert.equal(await emails.sendRecruiterWelcomeEmail({ userId: USER_ID }), false);
});

/* ------------------------------ Approved wording ------------------------------ */

const escape = (value) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Checks the whole plain text, and that the HTML shows the same parts once, in the same order. */
const assertMail = (mail, { subject, body, button }) => {
  assert.equal(mail.subject, subject);
  const parts = body.trim().split("\n\n");
  const signOff = parts.pop();
  const [buttonText, page] = button;
  assert.equal(
    mail.text,
    [...parts, `${buttonText}: https://portal.test/recruiter/${page}`, signOff].join("\n\n"),
  );

  let position = mail.html.indexOf("</h1>");
  assert.ok(position > 0, "has a heading");
  const expectNext = (html) => {
    const found = mail.html.indexOf(html, position);
    assert.ok(found >= 0, `HTML is missing or misplaces: ${html}`);
    assert.equal(mail.html.split(html).length, 2, `HTML repeats: ${html}`);
    position = found;
  };
  const buttonLink = `href="https://portal.test/recruiter/${page}"`;
  const hasPostDetails = /^(Job|Internship) Information$/m.test(mail.text);
  for (const part of parts) {
    const [title, ...rows] = part.split("\n");
    if (/ Information$/.test(title)) {
      expectNext(`&nbsp; ${title}</td>`);
      for (const row of rows) {
        const [, label, value] = row.match(/^([^:]+): (.+)$/);
        expectNext(`>${escape(label)}:</td>`);
        expectNext(`>${escape(value)}</td>`);
      }
      if (title !== "Payment Information") expectNext(buttonLink);
    } else if (/^(Reason|What to change|Note from our team): /.test(part)) {
      const [, label, value] = part.match(/^([^:]+): (.+)$/);
      expectNext(`>${label}</p>`);
      expectNext(`>${escape(value)}</p>`);
    } else {
      expectNext(`>${escape(part)}</p>`);
    }
  }
  if (!hasPostDetails) expectNext(buttonLink);
  assert.equal(mail.html.split("<a ").length, 2, "one button");
  const [closing, team] = signOff.split("\n");
  expectNext(`>${closing}<br><strong style="color:#0b2a6f;">${team}</strong></p>`);
  assert.doesNotMatch(mail.html, /Best regards|Hi Asha/);
};

const WELCOME = `Dear Recruiter,

Welcome to Hireshala!

We're glad to have you onboard.

To get started, please complete your recruiter profile by providing the required details. A complete profile is essential for verification and approval by the Hireshala team.

Once your profile is approved, you can start connecting with potential candidates through job and internship opportunities.

We're excited to have you as part of the Hireshala community!

Keep choosing Hireshala!

Warm regards,
Team Hireshala`;

const UNDER_REVIEW = `Dear Recruiter,

Thank you for completing your profile on Hireshala!

Your recruiter profile has been successfully submitted and is currently under review by the Hireshala team.

We will notify you via email once your profile is reviewed and approved.

Meanwhile, you can start creating and submitting job and internship opportunities. Please note that your job posts will become visible to candidates only after your recruiter profile is approved.

Thank you for choosing Hireshala.

Keep choosing Hireshala!

Warm regards,
Team Hireshala`;

const APPROVED = `Dear Recruiter,

Congratulations!

Your Hireshala account has been successfully reviewed and approved by our team.

You can now access your recruiter dashboard and start posting job and internship opportunities to connect with potential candidates.

Once your job posts go live, you will start receiving applications and can explore the profiles of candidates who have applied directly through your recruiter dashboard.

We're excited to have you onboard and look forward to supporting your hiring journey.

Thank you for choosing Hireshala!

Warm regards,
Team Hireshala`;

const rejectedBody = (reason) => `Dear Recruiter,

Thank you for registering with Hireshala.

After reviewing your account details, we regret to inform you that your account could not be approved by the Hireshala team.

This may be due to incomplete, incorrect, or unverifiable information provided during registration.
${reason ? `\nReason: ${reason}\n` : ""}
We request you to review your profile details and make the necessary corrections before submitting it again for verification.

For any assistance or clarification, please feel free to contact our support team.

Thank you for your understanding.
Team Hireshala`;

const submittedBody = (post, details) => `Dear Recruiter,

Great news!

Your ${post} post has been successfully submitted on Hireshala and is currently under review by our team.

${details}

Our team will review the submitted details, and you will be notified once your ${post} post is approved.

Once approved, your ${post} post will go live on Hireshala, and candidates will be able to view and apply for the opportunity.

Thank you for choosing Hireshala!

Keep choosing Hireshala!

Warm regards,
Team Hireshala`;

const recheckBody = (post, details, comment) => `Dear Recruiter,

Thank you for posting an opportunity on Hireshala.

After reviewing your ${post} post, our team found that some details need improvement or clarification before it can be approved.

We request you to revisit your ${post} post, make the necessary changes, and resubmit it for review.
${comment ? `\nWhat to change: ${comment}\n` : ""}
${details}

Once resubmitted, our team will review it again and notify you about the approval status.

Thank you for your cooperation.

Keep choosing Hireshala!

Warm regards,
Team Hireshala`;

const liveBody = (post, details, note) => `Dear Recruiter,

Great news!

Your ${post} post has been successfully reviewed, approved, and is now live on Hireshala!

${details}

Your opportunity is now visible to candidates, and you can start receiving applications through your recruiter dashboard.

You can explore candidate profiles, review applications, and manage your hiring process directly from your dashboard.

Wishing you a successful hiring experience with Hireshala!

Thank you for choosing Hireshala!
${note ? `\nNote from our team: ${note}\n` : ""}
Warm regards,
Team Hireshala`;

const postRejectedBody = (post, details, reason) => `Dear Recruiter,

Thank you for submitting your ${post} post on Hireshala.

After reviewing the submitted details, we regret to inform you that your ${post} post has not been approved by the Hireshala team.
${reason ? `\nReason: ${reason}\n` : ""}
${details}

Please note that this ${post} post has been rejected and cannot be resubmitted.

If you wish to publish the opportunity, you may create and submit a new ${post} post with the updated details for review.

Thank you for your understanding.

Keep choosing Hireshala!

Warm regards,
Team Hireshala`;

const postDeletedBody = (post, details, reason) => `Dear Recruiter,

This is to inform you that your ${post} post on Hireshala has been deleted by the admin team.
${reason ? `\nReason: ${reason}\n` : ""}
${details}

The ${post} post is no longer available on the platform, and candidates will not be able to view or apply for this opportunity.

If you have any questions or need further clarification, please feel free to contact our support team.

Thank you for your understanding.

Keep choosing Hireshala!

Warm regards,
Team Hireshala`;

const SAMPLE_JOB = {
  title: "Web Developer",
  companyId: { organizationName: "Acme Technologies" },
  location: { city: "Pune", state: "Maharashtra", country: "India" },
  workModes: ["HYBRID", "WORK_FROM_OFFICE"],
  package: { isNotDisclosed: false, minCTC: 600000, maxCTC: 800000 },
  employmentType: "FULL_TIME",
  experience: "1-3 years",
  numberOfOpenings: 4,
  applicationEndDate: new Date("2027-01-15T18:29:59.000Z"),
};
const SAMPLE_INTERNSHIP = {
  title: "Design Intern",
  companyId: { organizationName: "Acme Technologies" },
  location: "Indore, Madhya Pradesh",
  workModes: ["ONSITE", "REMOTE"],
  internshipType: "Paid",
  stipend: { min: 10000, max: 15000 },
  internshipDuration: "3 Months",
  numberOfOpenings: 2,
  applicationDeadline: new Date("2027-01-15T18:29:59.999Z"),
};
const JOB_ROWS = `Job Information
Designation: Web Developer
Location: Pune, Maharashtra
Work mode: Hybrid, Work from office
Salary: ₹6,00,000 - ₹8,00,000 per year
Job type: Full time
Openings: 4
Experience: 1-3 years`;
const INTERNSHIP_ROWS = `Internship Information
Designation: Design Intern
Location: Indore, Madhya Pradesh
Work mode: On-site, Remote
Stipend: ₹10,000 - ₹15,000 per month
Duration: 3 Months
Openings: 2`;

const submit = async (opportunityType, post, title = post?.title) => {
  sent.length = 0;
  const Model = opportunityType === "JOB" ? Job : Internship;
  Model.findById = () => query(post);
  await emails.sendRecruiterPostSubmittedEmail({
    recruiterId: RECRUITER_ID, opportunityType, opportunityId: "p1", title, status: "UNDER_REVIEW",
  });
  assert.equal(sent.length, 1);
  return sent[0];
};
const decide = async (decision, opportunityType, title, reason, post = null) => {
  sent.length = 0;
  const Model = opportunityType === "JOB" ? Job : Internship;
  Model.findById = () => query(post);
  await emails.sendRecruiterPostDecisionEmail({
    recruiterId: RECRUITER_ID, opportunityType, opportunityId: "p1", title, decision, reason, previousStatus: "UNDER_REVIEW",
  });
  assert.equal(sent.length, 1);
  return sent[0];
};

test("approved wording: welcome, under review and account approved", async () => {
  await emails.sendRecruiterWelcomeEmail({ userId: USER_ID });
  await emails.sendRecruiterUnderReviewEmail({ recruiterId: RECRUITER_ID });
  await emails.sendRecruiterAccountStatusEmail({ recruiterId: RECRUITER_ID, status: "approved" });
  assertMail(sent[0], {
    subject: "Welcome to Hireshala, complete your profile to get started",
    body: WELCOME, button: ["Complete your profile", "info"],
  });
  assertMail(sent[1], {
    subject: "Profile completed successfully",
    body: UNDER_REVIEW, button: ["View your profile", "profile"],
  });
  assertMail(sent[2], {
    subject: "Your Hireshala Account Has Been Approved!",
    body: APPROVED, button: ["Go to your dashboard", "dashboard"],
  });
});

const withButton = (body, button) => ({ body, button });
const BOX = 'background-color:#f5f8fe; border-left:4px solid #1769e0; border-radius:12px;';

test("approved wording: account rejected, with and without a reason", async () => {
  for (const reason of ["GST number is wrong", "", "   "]) {
    sent.length = 0;
    await emails.sendRecruiterAccountStatusEmail({ recruiterId: RECRUITER_ID, status: "rejected", reason });
    const shown = reason.trim();
    assertMail(sent[0], {
      subject: "Update on Your Hireshala Account Verification",
      ...withButton(rejectedBody(shown), ["Update your profile", "profile"]),
    });
    assert.equal(sent[0].html.includes(BOX), Boolean(shown));
    assert.doesNotMatch(sent[0].html + sent[0].text, /Warm regards/);
  }
});

test("approved wording: post submitted, for a job and an internship", async () => {
  assertMail(await submit("JOB", SAMPLE_JOB), {
    subject: "Your Job Post Has Been Submitted Successfully!",
    ...withButton(submittedBody("job", JOB_ROWS), ["View your posts", "jobs"]),
  });
  assertMail(await submit("INTERNSHIP", SAMPLE_INTERNSHIP), {
    subject: "Your Internship Post Has Been Submitted Successfully!",
    ...withButton(submittedBody("internship", INTERNSHIP_ROWS), ["View your posts", "internships"]),
  });
});

test("approved wording: every admin decision, with and without a message", async () => {
  const decisions = [
    ["recheck", recheckBody, (Post) => `Action Required: Please Review and Resubmit Your ${Post} Post`],
    ["approved", liveBody, (Post) => `Your ${Post} Post Is Approved and Live on Hireshala!`],
    ["rejected", postRejectedBody, (Post) => `Update: Your ${Post} Post Has Been Rejected`],
    ["deleted", postDeletedBody, (Post) => `Update: Your ${Post} Post Has Been Deleted`],
  ];
  for (const [type, label, Post, sample, rows] of [
    ["JOB", "job", "Job", SAMPLE_JOB, JOB_ROWS],
    ["INTERNSHIP", "internship", "Internship", SAMPLE_INTERNSHIP, INTERNSHIP_ROWS],
  ]) {
    for (const [decision, body, subject] of decisions) {
      for (const message of ["Please add the salary", "", "  "]) {
        const shown = message.trim();
        const mail = await decide(decision, type, sample.title, message, sample);
        assertMail(mail, {
          subject: subject(Post),
          ...withButton(body(label, rows, shown), ["View your posts", `${label}s`]),
        });
        assert.equal(mail.html.includes(BOX), Boolean(shown), `${decision} box`);
      }
    }
  }
});

test("a soft-deleted post is still read for the deleted email, by its id only", async () => {
  sent.length = 0;
  const lookups = [];
  Job.findById = (...args) => {
    lookups.push(args);
    return query({ ...SAMPLE_JOB, status: "DELETED", isDeleted: true });
  };
  await emails.sendRecruiterPostDecisionEmail({
    recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "p1", title: "Web Developer",
    decision: "deleted", previousStatus: "PUBLISHED",
  });
  assert.deepEqual(lookups, [["p1"]]);
  assert.ok(sent[0].text.includes(JOB_ROWS));
});

test("the post lookup loads every field the table shows and nothing it dropped", async () => {
  for (const [type, Model] of [["JOB", Job], ["INTERNSHIP", Internship]]) {
    const calls = {};
    const chain = {
      select: (fields) => { calls.fields = fields.split(" "); return chain; },
      lean: async () => null,
    };
    Model.findById = () => chain;
    await emails.sendRecruiterPostSubmittedEmail({
      recruiterId: RECRUITER_ID, opportunityType: type, opportunityId: "p1", title: "Dev", status: "UNDER_REVIEW",
    });
    const sample = type === "JOB" ? SAMPLE_JOB : SAMPLE_INTERNSHIP;
    const notShown = ["title", "companyId", "applicationEndDate", "applicationDeadline"];
    for (const field of [...Object.keys(sample).filter((key) => !notShown.includes(key)), "workMode"]) {
      assert.ok(calls.fields.includes(field), `${type} loads ${field}`);
      assert.ok(Model.schema.path(field) || Model.schema.nested[field], `${type} has ${field}`);
    }
    for (const field of notShown) assert.ok(!calls.fields.includes(field), `${type} does not load ${field}`);
  }
});

const rowOf = (mail, label) => mail.text.match(new RegExp(`^${label}: (.*)$`, "m"))?.[1];
const assertNoJunk = (mail) => assert.doesNotMatch(mail.html + mail.text, /undefined|null|NaN|Job role|Internship role|Company:|Last date/);

test("post details: every salary case", async () => {
  const cases = [
    [{ minCTC: 600000, maxCTC: 800000 }, "₹6,00,000 - ₹8,00,000 per year"],
    [{ minCTC: 12500000, maxCTC: null }, "₹1,25,00,000 per year"],
    [{ minCTC: null, maxCTC: 800000 }, "₹8,00,000 per year"],
    [{ minCTC: 600000, maxCTC: 600000 }, "₹6,00,000 per year"],
    [{ isNotDisclosed: true, minCTC: 600000, maxCTC: 800000 }, "Not disclosed"],
    [{ isNotDisclosed: false, minCTC: null, maxCTC: null }, "Not disclosed"],
    [undefined, "Not disclosed"],
  ];
  for (const [pay, expected] of cases) {
    const mail = await submit("JOB", { ...SAMPLE_JOB, package: pay });
    assert.equal(rowOf(mail, "Salary"), expected);
    assertNoJunk(mail);
  }
});

test("post details: every stipend case", async () => {
  const cases = [
    ["Paid", { min: 10000, max: 15000 }, "₹10,000 - ₹15,000 per month"],
    ["Paid", { min: 10000, max: 10000 }, "₹10,000 per month"],
    ["Paid", { min: 10000 }, "₹10,000 per month"],
    ["Paid", { min: 0, max: 15000 }, "₹15,000 per month"],
    ["Paid", { min: 0, max: 0 }, "Unpaid"],
    ["Unpaid", { min: 10000, max: 15000 }, "Unpaid"],
    ["Paid", undefined, undefined],
  ];
  for (const [internshipType, stipend, expected] of cases) {
    const mail = await submit("INTERNSHIP", { ...SAMPLE_INTERNSHIP, internshipType, stipend });
    assert.equal(rowOf(mail, "Stipend"), expected);
    assertNoJunk(mail);
  }
});

test("post details: every work mode case", async () => {
  const cases = [
    [{ workModes: ["REMOTE"] }, "Remote"],
    [{ workModes: ["HYBRID"] }, "Hybrid"],
    [{ workModes: ["WORK_FROM_OFFICE"] }, "Work from office"],
    [{ workModes: ["ONSITE"] }, "On-site"],
    [{ workModes: [], workMode: "REMOTE, WORK_FROM_OFFICE" }, "Remote, Work from office"],
    [{ workModes: ["REMOTE", "HYBRID"], workMode: "REMOTE" }, "Remote, Hybrid"],
    [{ workModes: [], workMode: undefined }, undefined],
  ];
  for (const [modes, expected] of cases) {
    const mail = await submit("JOB", { ...SAMPLE_JOB, workModes: undefined, ...modes });
    assert.equal(rowOf(mail, "Work mode"), expected);
    assertNoJunk(mail);
  }
});

test("post details: job type and openings", async () => {
  const cases = [
    ["Job type", { employmentType: "PART_TIME" }, "Part time"],
    ["Job type", { employmentType: "CONTRACT" }, "Contract"],
    ["Openings", { numberOfOpenings: 1 }, "1"],
    ["Openings", { numberOfOpenings: 0 }, undefined],
  ];
  for (const [label, fields, expected] of cases) {
    const mail = await submit("JOB", { ...SAMPLE_JOB, ...fields });
    assert.equal(rowOf(mail, label), expected);
    assertNoJunk(mail);
  }
});

test("post details: a post with nothing filled in shows no empty rows", async () => {
  const job = await submit("JOB", { title: "Dev", companyId: null, experience: " ", employmentType: undefined });
  assert.match(job.text, /\n\nJob Information\nDesignation: Dev\nSalary: Not disclosed\n\n/);
  const internship = await submit("INTERNSHIP", { title: "Dev", internshipDuration: "null", experience: "2 years" });
  assert.match(internship.text, /\n\nInternship Information\nDesignation: Dev\n\n/);
  for (const mail of [job, internship]) assertNoJunk(mail);
});

test("post details: an empty or partly filled location", async () => {
  for (const [location, expected] of [
    [{ city: "Pune" }, "Pune"],
    [{ city: "", state: "Goa" }, "Goa"],
    [{ city: " ", state: null }, undefined],
    [undefined, undefined],
  ]) {
    const mail = await submit("JOB", { ...SAMPLE_JOB, location });
    assert.equal(rowOf(mail, "Location"), expected);
    assertNoJunk(mail);
  }
  const internship = await submit("INTERNSHIP", { ...SAMPLE_INTERNSHIP, location: "" });
  assert.equal(rowOf(internship, "Location"), undefined);
  assert.doesNotMatch(internship.html, />Location</);
});

test("post details: a failed or empty post lookup still sends the email with the title", async () => {
  const titleOnly = {
    subject: "Your Job Post Has Been Submitted Successfully!",
    ...withButton(submittedBody("job", "Job Information\nDesignation: Dev"), ["View your posts", "jobs"]),
  };
  assertMail(await submit("JOB", null, "Dev"), titleOnly);

  sent.length = 0;
  for (const findById of [
    () => { throw new Error("db down"); },
    () => {
      const chain = { select: () => chain, populate: () => chain, lean: async () => { throw new Error("db down"); } };
      return chain;
    },
  ]) {
    sent.length = 0;
    Job.findById = findById;
    assert.equal(await emails.sendRecruiterPostSubmittedEmail({
      recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "p1", title: "Dev", status: "UNDER_REVIEW",
    }), true);
    assertMail(sent[0], titleOnly);

    for (const decision of ["recheck", "approved", "rejected", "deleted"]) {
      sent.length = 0;
      assert.equal(await emails.sendRecruiterPostDecisionEmail({
        recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "p1", title: "Dev", decision,
      }), true);
      assert.match(sent[0].text, /\n\nJob Information\nDesignation: Dev\n\n/);
    }
  }
});

test("special characters in a title, location, experience or reason are escaped", async () => {
  const title = `Dev <script>alert("x")</script> & 'Ops'`;
  const post = { ...SAMPLE_JOB, title, experience: "A&B <b>years</b>", location: { city: "<img src=x>" } };
  const mails = [await submit("JOB", post)];
  for (const decision of ["recheck", "approved", "rejected", "deleted"]) {
    mails.push(await decide(decision, "JOB", title, "<script>y</script>", post));
    assert.ok(mails.at(-1).html.includes("&lt;script&gt;y&lt;/script&gt;"));
  }
  for (const mail of mails) {
    assert.ok(mail.html.includes("Dev &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;Ops&#39;"));
    assert.ok(mail.html.includes("A&amp;B &lt;b&gt;years&lt;/b&gt;"));
    assert.doesNotMatch(mail.html, /<script|<img src=x|<b>/);
  }
});

test("emails outside the approved nine keep their greeting and sign-off", async () => {
  await emails.sendRecruiterAccountStatusEmail({ recruiterId: RECRUITER_ID, status: "on_hold" });
  await emails.sendRecruiterPasswordChangedEmail({ userId: USER_ID });
  await emails.sendRecruiterPostSubmittedEmail({
    recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "p1", title: "Dev", status: "PUBLISHED",
  });
  assert.equal(sent.length, 3);
  for (const mail of sent) {
    assert.match(mail.text, /^Hi Asha Rao,\n\n/);
    assert.match(mail.text, /\n\nBest regards,\nTeam HireShala$/);
    assert.match(mail.html, />Hi Asha Rao,</);
    assert.match(mail.html, /Best regards,<br><strong[^>]*>Team HireShala<\/strong>/);
    assert.doesNotMatch(mail.html + mail.text, /Dear Recruiter|Warm regards/);
  }
  assert.equal(sent[2].subject, "Your job post is live: Dev");
});

test("layout: one shared look, safe for email apps, with the public logo and its name as text", async () => {
  await emails.sendRecruiterWelcomeEmail({ userId: USER_ID });
  const mails = [sent[0], await submit("JOB", SAMPLE_JOB), await decide("rejected", "INTERNSHIP", "Dev", "Spam")];
  for (const { html } of mails) {
    assert.ok(html.includes('<img src="https://hireshala.com/favicon.png" width="40" height="40" alt=""'));
    assert.ok(html.includes('>Hire<span style="color:#1769e0;">shala</span></td>'));
    assert.match(html, /max-width:600px; background-color:#ffffff; border-radius:16px;/);
    assert.doesNotMatch(html, /Connecting Talent|<style|<link|<script|<svg|flex|grid|background-image|@import|class=/i);
  }
});

test("a mail without post data has no post details title, and its button comes after the last paragraph", async () => {
  await emails.sendRecruiterWelcomeEmail({ userId: USER_ID });
  await emails.sendRecruiterAccountStatusEmail({ recruiterId: RECRUITER_ID, status: "rejected", reason: "GST" });
  await emails.sendRecruiterPasswordChangedEmail({ userId: USER_ID });
  await emails.sendRecruiterPostSubmittedEmail({
    recruiterId: RECRUITER_ID, opportunityType: "JOB", opportunityId: "p1", title: "Dev", status: "PUBLISHED",
  });
  assert.equal(sent.length, 4);
  for (const { html, text } of sent) {
    assert.doesNotMatch(html + text, /Information<|Information\n|Designation|\u{1F4BC}/u);
    assert.equal(html.split("<a ").length, 2);
    assert.match(html.slice(html.indexOf("<a ")), /^[^]*?<\/table>\s*<p style="margin:24px 0 0;/);
  }
});
