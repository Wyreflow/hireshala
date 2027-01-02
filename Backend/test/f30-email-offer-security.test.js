import test, { mock } from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { escapeHtml, safeEmailUrl, stripHeaderNewlines } = await import(
  "../src/utils/html.util.js"
);
const { recruiterEnquiryTemplate } = await import(
  "../src/templates/emails/recruiterEnquiry.template.js"
);
const opportunityPublishedTemplate = (
  await import("../src/templates/emails/opportunity-published.template.js")
).default;
const { otpTemplate } = await import("../src/templates/emails/otp.template.js");
const { passwordResetTemplate } = await import(
  "../src/templates/emails/passwordReset.template.js"
);
const { buildOfferEmail } = await import(
  "../src/modules/offer/services/offer-email.service.js"
);
const { sendOfferBodySchema } = await import(
  "../src/modules/offer/validations/offer.validation.js"
);
const { createRecruiterEnquirySchema } = await import(
  "../src/modules/recruiterEnquiry/validations/recruiterEnquiry.validation.js"
);

// ---------------------------------------------------------------------------
// 1. HTML Injection, URL Validation & Header Injection
// ---------------------------------------------------------------------------

test("F-30: html.util escapes untrusted HTML, blocks unsafe URLs, and strips CR/LF headers", () => {
  const payload = `<script>alert("xss")</script>'&`;
  assert.equal(
    escapeHtml(payload),
    "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&#39;&amp;",
  );
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");

  assert.equal(safeEmailUrl("https://hireshala.com/opportunities"), "https://hireshala.com/opportunities");
  assert.equal(safeEmailUrl("javascript:alert(1)"), "#");
  assert.equal(safeEmailUrl("data:text/html,<script>alert(1)</script>"), "#");
  assert.equal(safeEmailUrl("//evil.example/phish"), "#");

  assert.equal(stripHeaderNewlines("Offer\r\nBcc: evil@attacker.com"), "Offer Bcc: evil@attacker.com");
});

test("F-30: recruiterEnquiryTemplate escapes malicious HTML in all dynamic fields while preserving normal values", () => {
  const malicious = recruiterEnquiryTemplate({
    recruiterFullName: `<img src=x onerror="alert(1)">`,
    designation: `<b>HR</b> & "Lead"`,
    companyName: `<a href="https://evil.test">EvilCorp</a>`,
    contactNumber: `9876543210<script>`,
    officialEmail: `hr+"test"@evil.com`,
  });

  assert.equal(malicious.html.includes("<img"), false);
  assert.equal(malicious.html.includes("<script>"), false);
  assert.equal(malicious.html.includes(`<a href="https://evil.test">`), false);
  assert.equal(malicious.html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"), true);
  assert.equal(malicious.html.includes("&lt;b&gt;HR&lt;/b&gt; &amp; &quot;Lead&quot;"), true);

  const normal = recruiterEnquiryTemplate({
    recruiterFullName: "Yash Yadav",
    designation: "HR Manager",
    companyName: "HireShala Technologies",
    contactNumber: "9876543210",
    officialEmail: "hr@hireshala.com",
  });
  assert.equal(normal.subject, "New Recruiter Enquiry - Managed Hiring");
  assert.equal(normal.html.includes("Yash Yadav"), true);
  assert.equal(normal.html.includes("HireShala Technologies"), true);
});

test("F-30: opportunityPublishedTemplate escapes HTML in job/internship fields and validates CTA URL", () => {
  const prevFrontendUrl = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = "javascript:alert(1)";

  const rendered = opportunityPublishedTemplate(
    {
      title: `SDE <script>alert(1)</script>`,
      location: { city: `Bengaluru" onmouseover="alert(1)`, state: "KA", country: "India" },
      employmentType: `FULL_TIME<svg onload=alert(1)>`,
      companyId: { organizationName: `Acme & "Co" <img src=x>` },
      opportunityType: "JOB",
    },
    `<b>Asha</b>`,
  );

  assert.equal(rendered.html.includes("<script>"), false);
  assert.equal(rendered.html.includes("<svg"), false);
  assert.equal(rendered.html.includes("<img"), false);
  assert.equal(rendered.html.includes("<b>Asha</b>"), false);
  assert.equal(rendered.html.includes("&lt;b&gt;Asha&lt;/b&gt;"), true);
  assert.equal(rendered.html.includes('href="javascript:'), false);
  assert.equal(rendered.html.includes('href="#"'), true);

  process.env.FRONTEND_URL = "https://hireshala.com";
  const legitimate = opportunityPublishedTemplate(
    {
      title: "Backend Intern",
      location: { city: "Pune", state: "MH" },
      companyId: { organizationName: "WyreFlow" },
      opportunityType: "INTERNSHIP",
    },
    "Riya",
  );
  assert.equal(legitimate.html.includes("Backend Intern"), true);
  assert.equal(legitimate.html.includes('href="https://hireshala.com/opportunities"'), true);

  if (prevFrontendUrl === undefined) delete process.env.FRONTEND_URL;
  else process.env.FRONTEND_URL = prevFrontendUrl;
});

test("F-30: otpTemplate and passwordResetTemplate escape HTML and buildOfferEmail escapes offer HTML", () => {
  const otp = otpTemplate("<script>123456</script>", "<5>");
  assert.equal(otp.html.includes("<script>"), false);
  assert.equal(otp.html.includes("&lt;script&gt;123456&lt;/script&gt;"), true);

  const reset = passwordResetTemplate(
    `<img src=x onerror=alert(1)>`,
    `<b>Asha</b>`,
  );
  assert.equal(reset.html.includes("<img"), false);
  assert.equal(reset.html.includes("<b>Asha</b>"), false);
  assert.equal(reset.html.includes("&lt;b&gt;Asha&lt;/b&gt;"), true);
  assert.equal(reset.subject, "Password Reset OTP – Hireshala");
  assert.match(reset.html, /Valid for 10 minutes/);
  assert.match(reset.text, /Please do not share it with anyone/);

  const offerEmail = buildOfferEmail({
    candidateName: `<b>Candidate</b>`,
    role: `Engineer\r\n<script>alert(1)</script>`,
    department: `"Platform"`,
    compensation: 12,
    compensationType: "LPA",
    targetDoj: "2026-07-01",
    companyName: `<Evil & Co>`,
    offerType: "JOB",
  });
  assert.equal(offerEmail.subject.includes("\r"), false);
  assert.equal(offerEmail.subject.includes("\n"), false);
  assert.equal(offerEmail.html.includes("<script>"), false);
  assert.equal(offerEmail.html.includes("<b>Candidate</b>"), false);
  assert.equal(offerEmail.html.includes("&lt;Evil &amp; Co&gt;"), true);
});

// ---------------------------------------------------------------------------
// 2. Schema Validation (Offer & Public Recruiter Enquiry)
// ---------------------------------------------------------------------------

test("F-30: offer validation strips emailHtml and rejects conflicting jobId + internshipId", () => {
  const validWithEmailHtml = sendOfferBodySchema.safeParse({
    offerType: "JOB",
    jobId: "507f1f77bcf86cd799439011",
    targetDoj: "2026-07-01",
    emailHtml: "<h1>Fake HTML</h1>",
  });
  assert.equal(validWithEmailHtml.success, true);
  assert.equal("emailHtml" in validWithEmailHtml.data, false);

  const conflictingJob = sendOfferBodySchema.safeParse({
    offerType: "JOB",
    jobId: "507f1f77bcf86cd799439011",
    internshipId: "507f1f77bcf86cd799439012",
    targetDoj: "2026-07-01",
  });
  assert.equal(conflictingJob.success, false);

  const conflictingInternship = sendOfferBodySchema.safeParse({
    offerType: "INTERNSHIP",
    jobId: "507f1f77bcf86cd799439011",
    internshipId: "507f1f77bcf86cd799439012",
    targetDoj: "2026-07-01",
  });
  assert.equal(conflictingInternship.success, false);
});

test("F-30: public recruiter enquiry validation preserves legitimate payload and enforces email size limit", () => {
  const ok = createRecruiterEnquirySchema.safeParse({
    recruiterFullName: "Yash Yadav",
    designation: "HR Manager",
    companyName: "HireShala Technologies",
    contactNumber: "9876543210",
    officialEmail: "HR@HireShala.com",
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data.officialEmail, "hr@hireshala.com");

  const oversizedEmail = `${"a".repeat(250)}@b.com`;
  const tooLong = createRecruiterEnquirySchema.safeParse({
    recruiterFullName: "Yash Yadav",
    designation: "HR Manager",
    companyName: "HireShala Technologies",
    contactNumber: "9876543210",
    officialEmail: oversizedEmail,
  });
  assert.equal(tooLong.success, false);
});

// ---------------------------------------------------------------------------
// 3. Offer Ownership, Application Verification & Spoofing Prevention
// ---------------------------------------------------------------------------

test("F-30: sendOfferService enforces posting ownership, candidate application, and ignores spoofed emailHtml/company/recipient", async () => {
  const OWN_RECRUITER_USER_ID = "user-recruiter-1";
  const OWN_RECRUITER_PROFILE_ID = "rec-profile-1";
  const OTHER_RECRUITER_PROFILE_ID = "rec-profile-2";
  const OWN_JOB_ID = "507f1f77bcf86cd799439011";
  const OTHER_JOB_ID = "507f1f77bcf86cd799439012";
  const CANDIDATE_USER_ID = "507f1f77bcf86cd799439099";
  const OWN_COMPANY_ID = "507f1f77bcf86cd799439055";

  const state = {
    jobs: {
      [OWN_JOB_ID]: {
        _id: OWN_JOB_ID,
        recruiterId: OWN_RECRUITER_PROFILE_ID,
        companyId: OWN_COMPANY_ID,
        title: "Backend Engineer",
        department: "Engineering",
        package: { minCTC: 10, maxCTC: 14 },
      },
      [OTHER_JOB_ID]: {
        _id: OTHER_JOB_ID,
        recruiterId: OTHER_RECRUITER_PROFILE_ID,
        companyId: "507f1f77bcf86cd799439056",
        title: "Secret Competitor Role",
        department: "Secret",
        package: { minCTC: 20, maxCTC: 25 },
      },
    },
    applications: [
      {
        _id: "app-1",
        candidateId: CANDIDATE_USER_ID,
        applicationType: "JOB",
        jobId: OWN_JOB_ID,
        status: "SHORTLISTED",
      },
    ],
    sentMails: [],
    createdOffers: [],
  };

  mock.module("../src/services/email.service.js", {
    namedExports: {
      sendMail: async (payload) => {
        state.sentMails.push(payload);
        return { messageId: "msg-1" };
      },
    },
  });
  mock.module("../src/services/whatsapp.service.js", {
    namedExports: {
      sendWhatsAppTemplate: async () => ({ sent: true }),
    },
  });
  mock.module("../src/modules/notification/services/notification.service.js", {
    namedExports: {
      createNotification: async () => ({ _id: "notif-1" }),
    },
  });
  mock.module("../src/modules/offer/events/offer.events.js", {
    namedExports: {
      OFFER_EVENTS: { CREATED: "CREATED", SENT: "SENT", STATUS_UPDATED: "STATUS_UPDATED", REMINDER_SENT: "REMINDER_SENT" },
      emitOfferEvent: () => {},
    },
  });
  mock.module("../src/modules/recruiter/repositories/recruiter.repository.js", {
    namedExports: {
      findRecruiterByUserId: async (uid) =>
        uid === OWN_RECRUITER_USER_ID
          ? { _id: OWN_RECRUITER_PROFILE_ID, userId: OWN_RECRUITER_USER_ID, companyName: "Recruiter Co" }
          : null,
    },
  });
  mock.module("../src/modules/company/models/company.model.js", {
    defaultExport: {
      findById: (id) => ({
        select: () => ({
          lean: async () =>
            id === OWN_COMPANY_ID
              ? { _id: OWN_COMPANY_ID, organizationName: "Official WyreFlow Corp" }
              : null,
        }),
      }),
    },
  });
  mock.module("../src/modules/auth/models/user.model.js", {
    defaultExport: {
      findById: (id) => ({
        lean: async () =>
          id === CANDIDATE_USER_ID
            ? { _id: CANDIDATE_USER_ID, email: "real.candidate@example.com", role: "candidate" }
            : null,
      }),
    },
  });
  mock.module("../src/modules/candidate/models/candidate.model.js", {
    defaultExport: {
      findOne: (query) => ({
        lean: async () => {
          const matches = (query?.$or || []).some(
            (cond) => cond?._id === "cand-profile-1" || cond?.userId === CANDIDATE_USER_ID,
          );
          return matches
            ? {
                _id: "cand-profile-1",
                userId: CANDIDATE_USER_ID,
                firstName: "Asha",
                lastName: "Rao",
                personal: { contactNumber: "9876543210" },
              }
            : null;
        },
      }),
    },
  });
  mock.module("../src/modules/job/models/job.model.js", {
    defaultExport: {
      findById: (id) => ({
        lean: async () => state.jobs[id] || null,
      }),
    },
  });
  mock.module("../src/modules/internship/models/internship.model.js", {
    defaultExport: {
      findById: () => ({ lean: async () => null }),
    },
  });
  mock.module("../src/modules/application/models/application.model.js", {
    namedExports: {
      Status: {
        APPLIED: "APPLIED",
        SHORTLISTED: "SHORTLISTED",
        INTERVIEW_SCHEDULED: "INTERVIEW_SCHEDULED",
        SELECTED: "SELECTED",
        WITHDRAWN: "WITHDRAWN",
        REJECTED: "REJECTED",
        OFFER_DECLINED: "OFFER_DECLINED",
        NOT_JOINED: "NOT_JOINED",
      },
    },
    defaultExport: {
      findOne: (filter) => ({
        lean: async () =>
          state.applications.find(
            (app) =>
              app.candidateId === filter.candidateId &&
              app.applicationType === filter.applicationType &&
              (filter.applicationType === "JOB"
                ? app.jobId === filter.jobId
                : app.internshipId === filter.internshipId),
          ) || null,
      }),
    },
  });
  mock.module("../src/modules/offer/repositories/offer.repository.js", {
    namedExports: {
      findOfferByCandidateAndPosting: async () => null,
      createOffer: async (doc) => {
        const created = { _id: "offer-1", ...doc };
        state.createdOffers.push(created);
        return created;
      },
      findOfferById: async () => null,
      updateOfferById: async (_id, _rid, update) => ({ _id: "offer-1", ...state.createdOffers[0], ...update }),
    },
  });

  const { sendOfferService } = await import(
    `../src/modules/offer/services/offer-command.service.js?t=${Date.now()}`
  );
  const recruiterUser = { _id: OWN_RECRUITER_USER_ID, role: "recruiter" };

  // A. Cross-recruiter posting -> 403, no offer created, no email sent
  await assert.rejects(
    () =>
      sendOfferService(recruiterUser, CANDIDATE_USER_ID, {
        offerType: "JOB",
        jobId: OTHER_JOB_ID,
        targetDoj: "2026-07-01",
      }),
    (err) => err.statusCode === 403,
  );
  assert.equal(state.createdOffers.length, 0);
  assert.equal(state.sentMails.length, 0);

  // B. Missing posting ID -> 404, no side effects
  await assert.rejects(
    () =>
      sendOfferService(recruiterUser, CANDIDATE_USER_ID, {
        offerType: "JOB",
        jobId: "507f1f77bcf86cd799439999",
        targetDoj: "2026-07-01",
      }),
    (err) => err.statusCode === 404,
  );
  assert.equal(state.createdOffers.length, 0);
  assert.equal(state.sentMails.length, 0);

  // C. Candidate never applied to this posting -> 403, no side effects
  state.applications = [];
  await assert.rejects(
    () =>
      sendOfferService(recruiterUser, CANDIDATE_USER_ID, {
        offerType: "JOB",
        jobId: OWN_JOB_ID,
        targetDoj: "2026-07-01",
      }),
    (err) => err.statusCode === 403,
  );
  assert.equal(state.createdOffers.length, 0);
  assert.equal(state.sentMails.length, 0);

  // D. Candidate applied, but application is WITHDRAWN -> 400, no side effects
  state.applications = [
    {
      _id: "app-2",
      candidateId: CANDIDATE_USER_ID,
      applicationType: "JOB",
      jobId: OWN_JOB_ID,
      status: "WITHDRAWN",
    },
  ];
  await assert.rejects(
    () =>
      sendOfferService(recruiterUser, CANDIDATE_USER_ID, {
        offerType: "JOB",
        jobId: OWN_JOB_ID,
        targetDoj: "2026-07-01",
      }),
    (err) => err.statusCode === 400,
  );
  assert.equal(state.createdOffers.length, 0);
  assert.equal(state.sentMails.length, 0);

  // E. Legitimate offer with spoofed emailHtml, companyName, candidateEmail, role -> succeeds with DB truth & server HTML
  state.applications = [
    {
      _id: "app-3",
      candidateId: CANDIDATE_USER_ID,
      applicationType: "JOB",
      jobId: OWN_JOB_ID,
      status: "SHORTLISTED",
    },
  ];
  const result = await sendOfferService(recruiterUser, CANDIDATE_USER_ID, {
    offerType: "JOB",
    jobId: OWN_JOB_ID,
    targetDoj: "2026-07-01",
    companyName: "Google Spoofed",
    candidateEmail: "attacker@evil.com",
    candidateName: "Spoofed Name",
    role: "Spoofed CEO",
    emailHtml: "<script>alert('pwned')</script>",
    emailText: "Spoofed plain text",
  });

  assert.equal(state.createdOffers.length, 1);
  assert.equal(state.sentMails.length, 1);
  assert.equal(state.sentMails[0].to, "real.candidate@example.com");
  assert.equal(state.sentMails[0].html.includes("<script>"), false);
  assert.equal(state.sentMails[0].html.includes("Google Spoofed"), false);
  assert.equal(state.sentMails[0].html.includes("Official WyreFlow Corp"), true);
  assert.equal(state.sentMails[0].html.includes("Backend Engineer"), true);
  assert.equal(state.sentMails[0].html.includes("Asha Rao"), true);
  assert.equal(result.companyName, "Official WyreFlow Corp");
  assert.equal(result.candidateEmail, "real.candidate@example.com");
  assert.equal(result.role, "Backend Engineer");

  // F. Candidate applied to a DIFFERENT job -> 403, no side effects
  state.applications = [
    {
      _id: "app-diff",
      candidateId: CANDIDATE_USER_ID,
      applicationType: "JOB",
      jobId: OTHER_JOB_ID,
      status: "SHORTLISTED",
    },
  ];
  await assert.rejects(
    () =>
      sendOfferService(recruiterUser, CANDIDATE_USER_ID, {
        offerType: "JOB",
        jobId: OWN_JOB_ID,
        targetDoj: "2026-07-01",
      }),
    (err) => err.statusCode === 403,
  );
  assert.equal(state.createdOffers.length, 1);
  assert.equal(state.sentMails.length, 1);

  // G. Invalid/missing candidate ID -> 404, no side effects
  await assert.rejects(
    () =>
      sendOfferService(recruiterUser, "507f1f77bcf86cd799430000", {
        offerType: "JOB",
        jobId: OWN_JOB_ID,
        targetDoj: "2026-07-01",
      }),
    (err) => err.statusCode === 404,
  );
  assert.equal(state.createdOffers.length, 1);
  assert.equal(state.sentMails.length, 1);
});

test("F-30: public recruiterEnquiry route stays accessible without auth and escapes HTML in sent admin email", async () => {
  const sentEmails = [];
  mock.module("../src/config/mailer.config.js", {
    namedExports: {
      mailFrom: "careers@wyreflow.com",
      isMailerConfigured: true,
    },
    defaultExport: {
      sendMail: async (mail) => {
        sentEmails.push(mail);
        return { messageId: "enq-1" };
      },
    },
  });
  mock.module("../src/modules/recruiterEnquiry/repositories/recruiterEnquiry.repository.js", {
    namedExports: {
      createRecruiterEnquiry: async (doc) => ({ _id: "enq-db-1", ...doc }),
    },
  });

  const envConfig = (await import("../src/config/env.config.js")).default;
  const prevAdminEmail = envConfig.ADMIN_EMAIL;
  envConfig.ADMIN_EMAIL = "admin@hireshala.com";

  const { createRecruiterEnquiryService } = await import(
    `../src/modules/recruiterEnquiry/services/recruiterEnquiry.service.js?t=${Date.now()}`
  );
  const express = (await import("express")).default;
  const { default: recruiterEnquiryRoutes } = await import(
    `../src/modules/recruiterEnquiry/routes/recruiterEnquiry.routes.js?t=${Date.now()}`
  );
  const request = (await import("supertest")).default;

  const enquiryResult = await createRecruiterEnquiryService({
    recruiterFullName: `<script>alert("xss")</script>Yash`,
    designation: `<b>HR</b>`,
    companyName: `WyreFlow & "Partners"`,
    contactNumber: "9876543210",
    officialEmail: "hr@wyreflow.com",
  });
  assert.equal(enquiryResult._id, "enq-db-1");
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].html.includes("<script>"), false);
  assert.equal(sentEmails[0].html.includes("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;Yash"), true);

  // Also verify public route works without Authorization header
  const app = express();
  app.use(express.json());
  app.use("/api/v1/recruiter-enquiry", recruiterEnquiryRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  });

  const res = await request(app).post("/api/v1/recruiter-enquiry").send({
    recruiterFullName: "Priya Sharma",
    designation: "Talent Lead",
    companyName: "HireShala",
    contactNumber: "9876543210",
    officialEmail: "priya@hireshala.com",
  });
  assert.equal(res.status, 201);

  envConfig.ADMIN_EMAIL = prevAdminEmail;
});
