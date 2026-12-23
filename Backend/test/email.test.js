import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";

const { sendMail, sendOtpEmail, sendWelcomeEmail } = await import("../src/services/email.service.js");
const { default: logger } = await import("../src/config/logger.config.js");
const { default: transporter } = await import("../src/config/mailer.config.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { ROLES } = await import("../src/constants/roles.constant.js");
const { recruiterRegistrationOtpTemplate } = await import(
  "../src/templates/emails/recruiter-registration-otp.template.js"
);
const { studentRegistrationOtpTemplate } = await import(
  "../src/templates/emails/student-registration-otp.template.js"
);

User.exists = async () => null;

test("sendOtpEmail does not log plaintext OTP or recipient when mailer is not configured", async (t) => {
  const loggedPayloads = [];
  t.mock.method(logger, "info", (_message, meta) => {
    loggedPayloads.push(JSON.stringify(meta || {}));
  });

  await sendOtpEmail("otpuser@example.com", "849201", 5);

  const combined = loggedPayloads.join("\n");
  assert.equal(combined.includes("849201"), false);
  assert.equal(combined.includes("otpuser@example.com"), false);
});

test("sendMail generates an email without SMTP credentials", async () => {
  const result = await sendMail({
    to: "test@example.com",
    subject: "Test email",
    text: "Hello from test",
  });

  assert.equal(typeof result.message, "string");
  assert.match(result.message, /Test email/);
});

test("sendMail suppresses emails addressed to blocked student accounts", async (t) => {
  let sent = false;
  let blockedLookup;
  t.mock.method(User, "exists", async (filter) => {
    blockedLookup = filter;
    return { _id: "blocked-student-id" };
  });
  t.mock.method(transporter, "sendMail", async () => {
    sent = true;
    return { messageId: "should-not-send" };
  });

  const result = await sendMail({
    to: "Blocked Student <blocked@example.com>",
    subject: "Application status update",
    text: "Your application status changed.",
  });

  assert.deepStrictEqual(result, {
    skipped: true,
    reason: "BLOCKED_STUDENT_ACCOUNT",
  });
  assert.deepStrictEqual(blockedLookup, {
    email: { $in: ["blocked@example.com"] },
    role: { $in: [ROLES.STUDENT, ROLES.CANDIDATE] },
    isActive: false,
  });
  assert.equal(sent, false);
});

test("OTP and welcome email helpers are available", () => {
  assert.equal(typeof sendOtpEmail, "function");
  assert.equal(typeof sendWelcomeEmail, "function");
});

test("recruiter registration OTP template includes escaped identity and the dynamic code", () => {
  const email = recruiterRegistrationOtpTemplate({
    firstName: "Asha <script>",
    companyName: "Acme & Co.",
    otp: "849201",
    expiryMinutes: 10,
  });

  assert.equal(email.subject, "Verify Your Recruiter Account | HireShala");
  assert.match(email.html, /Verify Your Recruiter Account/);
  assert.match(email.html, /Hi <strong>Asha &lt;script&gt;<\/strong>/);
  assert.match(email.html, /Acme &amp; Co\./);
  assert.match(email.html, />849201</);
  assert.match(email.html, /This OTP is valid for 10 minutes/);
  assert.doesNotMatch(email.html, /<script>/);
  assert.match(email.text, /Acme & Co\./);
  assert.match(email.text, /849201/);
});

test("sendOtpEmail uses the recruiter template when recruiter details are provided", async () => {
  const result = await sendOtpEmail("asha@acme.com", "849201", 10, {
    type: "recruiter",
    firstName: "Asha",
    companyName: "Acme",
  });

  assert.match(result.message, /Verify Your Recruiter Account/);
  assert.match(result.message, /Asha/);
  assert.match(result.message, /Acme/);
  assert.match(result.message, /849201/);
});

test("student registration OTP template uses the shared theme and requested content", () => {
  const email = studentRegistrationOtpTemplate({
    studentName: "Asha <script> Rao",
    otp: "849201",
    expiryMinutes: 10,
  });

  assert.equal(email.subject, "Verify Your Student Account | HireShala");
  assert.match(email.html, /Hi <strong>Asha &lt;script&gt; Rao<\/strong>/);
  assert.match(email.html, /Thank you for creating your account on Hireshala!/);
  assert.match(email.html, /Your Verification OTP/);
  assert.match(email.html, />849201</);
  assert.match(email.html, /This OTP is valid for 10 minutes/);
  assert.match(email.html, /Please do not share it with anyone/);
  assert.match(email.html, /jobs, internships, and career opportunities on Hireshala/);
  assert.match(email.text, /Your Verification OTP: 849201/);
  assert.match(email.text, /Your next step starts here!/);
  assert.doesNotMatch(email.html, /<script>/);
});

test("sendOtpEmail uses the student template for student registration details", async () => {
  const result = await sendOtpEmail("asha@example.com", "849201", 10, {
    type: "student",
    studentName: "Asha Rao",
  });

  assert.match(result.message, /Verify Your Student Account/);
  assert.match(result.message, /Asha Rao/);
  assert.match(result.message, /Your Verification OTP/);
  assert.match(result.message, /849201/);
});





// import {  sendWelcomeEmail } from "../services/email.service.js";

// const testEmail = async () => {
//   try {
//     const response = await sendWelcomeEmail(
//       "test@gmail.com",
//       " Abhi Brother"
//     );

     

//     console.log("EMAIL SENT SUCCESSFULLY");
//     console.log(response);

//   } catch (error) {
//     console.log("EMAIL FAILED");
//     console.log(error.message);
//   }
// };

// testEmail();