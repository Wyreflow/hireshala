import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";

const { sendMail, sendOtpEmail, sendWelcomeEmail } = await import("../src/services/email.service.js");
const { default: logger } = await import("../src/config/logger.config.js");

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

test("OTP and welcome email helpers are available", () => {
  assert.equal(typeof sendOtpEmail, "function");
  assert.equal(typeof sendWelcomeEmail, "function");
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