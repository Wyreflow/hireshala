import assert from "node:assert/strict";
import test from "node:test";

import {
  isStrictEmailSyntax,
  assertDeliverableEmailDomain,
} from "../src/utils/emailValidation.util.js";
import { sendOtpSchema } from "../src/modules/auth/validations/otp.validation.js";
import { sendCandidateLoginOtpSchema } from "../src/modules/auth/validations/candidateOtpLogin.validation.js";
import { forgotPasswordSchema } from "../src/modules/auth/validations/forgotpassword.validation.js";
import { candidateSignupSchema } from "../src/modules/candidate/validations/candidate.validation.js";
import { recruiterSignupSchema } from "../src/modules/recruiter/validations/signup.valdiation.js";

test("isStrictEmailSyntax rejects malformed, reserved TLD, and misspelled Gmail addresses", () => {
  for (const valid of [
    "user@gmail.com",
    "hr.team+hiring@acme-corp.co.in",
    "recruiter@company.org",
  ]) {
    assert.equal(isStrictEmailSyntax(valid, { maxLength: 100 }), true, valid);
  }

  for (const invalid of [
    "",
    "invalid-email",
    "user@gmial.com",
    "user@gmal.com",
    "user@test.invalid",
    "user@test.local",
    "user@-bad.com",
    "user@bad..com",
  ]) {
    assert.equal(isStrictEmailSyntax(invalid, { maxLength: 100 }), false, invalid);
  }
});

test("assertDeliverableEmailDomain rejects non-existent and null-MX domains and accepts valid MX/A domains", async () => {
  await assert.rejects(
    () =>
      assertDeliverableEmailDomain("user@missing-domain-xyz.com", {
        resolveMx: async () => {
          throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
        },
        resolve4: async () => {
          throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
        },
      }),
    (err) => err.statusCode === 400 && /active email domain/i.test(err.message),
  );

  await assert.rejects(
    () =>
      assertDeliverableEmailDomain("user@nullmx.com", {
        resolveMx: async () => [{ exchange: "", priority: 0 }],
      }),
    (err) => err.statusCode === 400 && /active email domain/i.test(err.message),
  );

  assert.equal(
    await assertDeliverableEmailDomain("user@acme.com", {
      resolveMx: async () => [{ exchange: "mx.acme.com", priority: 10 }],
    }),
    true,
  );

  assert.equal(
    await assertDeliverableEmailDomain("user@fallback.com", {
      resolveMx: async () => {
        throw Object.assign(new Error("ENODATA"), { code: "ENODATA" });
      },
      resolve4: async () => ["93.184.216.34"],
    }),
    true,
  );
});

test("auth and signup Zod schemas reject invalid or typo emails", () => {
  for (const invalidEmail of ["user@gmial.com", "user@test.invalid", "bad@-domain.com"]) {
    assert.equal(
      sendOtpSchema.safeParse({ email: invalidEmail, purpose: "REGISTER" }).success,
      false,
    );
    assert.equal(
      sendCandidateLoginOtpSchema.safeParse({ email: invalidEmail }).success,
      false,
    );
    assert.equal(
      forgotPasswordSchema.safeParse({ email: invalidEmail }).success,
      false,
    );
    assert.equal(
      candidateSignupSchema.safeParse({
        firstName: "Asha",
        lastName: "Rao",
        email: invalidEmail,
        password: "Password@123",
        confirmPassword: "Password@123",
      }).success,
      false,
    );
    assert.equal(
      recruiterSignupSchema.safeParse({
        firstName: "Asha",
        lastName: "Rao",
        companyName: "Acme",
        email: invalidEmail,
        password: "Password@123",
        confirmPassword: "Password@123",
      }).success,
      false,
    );
  }
});
