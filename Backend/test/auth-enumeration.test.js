import test, { mock } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => ({
      isOpen: true,
      get: async () => null,
      set: async () => "OK",
      del: async () => 1,
    }),
  },
});

const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: ROLES } = await import("../src/constants/roles.constant.js");
const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { forgotPasswordService } = await import("../src/modules/auth/services/forgotpassword.service.js");
const { resetPasswordService } = await import("../src/modules/auth/services/resetpassword.service.js");
const { sendOtp } = await import("../src/modules/auth/services/otp.service.js");
const { OTP_PURPOSE } = await import("../src/constants/otp.constant.js");

test("loginUser prevents email, Google-provider, role, and account-status enumeration", async (t) => {
  const passwordHash = await bcrypt.hash("CorrectPass@123", 10);
  const usersByEmail = new Map([
    [
      "google.student@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "google.student@example.com",
        role: ROLES.STUDENT,
        provider: "GOOGLE",
        password: undefined,
        isActive: true,
        isEmailVerified: true,
        async comparePassword() {
          return false;
        },
      },
    ],
    [
      "local.student@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "local.student@example.com",
        role: ROLES.STUDENT,
        provider: "LOCAL",
        password: passwordHash,
        isActive: true,
        isEmailVerified: true,
        async comparePassword(pw) {
          return bcrypt.compare(pw, this.password);
        },
      },
    ],
    [
      "disabled.recruiter@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "disabled.recruiter@example.com",
        role: ROLES.RECRUITER,
        provider: "LOCAL",
        password: passwordHash,
        isActive: false,
        blockReason: "Policy violation",
        isEmailVerified: true,
        async comparePassword(pw) {
          return bcrypt.compare(pw, this.password);
        },
      },
    ],
    [
      "unverified.recruiter@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "unverified.recruiter@example.com",
        role: ROLES.RECRUITER,
        provider: "LOCAL",
        password: passwordHash,
        isActive: true,
        isEmailVerified: false,
        async comparePassword(pw) {
          return bcrypt.compare(pw, this.password);
        },
      },
    ],
  ]);

  t.mock.method(User, "findOne", ({ email }) => ({
    select: async () => usersByEmail.get(String(email || "").toLowerCase().trim()) || null,
  }));

  // 1. Google student email entered on Recruiter portal (or any portal) must NOT return "Please login using Google"
  for (const portal of ["recruiter", "candidate", "admin", undefined]) {
    await assert.rejects(
      () =>
        loginUser({
          email: "google.student@example.com",
          password: "SomePassword@123",
          ...(portal ? { portal } : {}),
        }),
      (err) => err.statusCode === 401 && err.message === "Invalid email or password",
    );
  }

  // 2. Local student email with valid password rejected generically on recruiter/admin portals
  for (const portal of ["recruiter", "admin"]) {
    await assert.rejects(
      () =>
        loginUser({
          email: "local.student@example.com",
          password: "CorrectPass@123",
          portal,
        }),
      (err) => err.statusCode === 401 && err.message === "Invalid email or password",
    );
  }

  // 3. Disabled / unverified accounts with WRONG password return generic 401 (no 403 leak)
  await assert.rejects(
    () =>
      loginUser({
        email: "disabled.recruiter@example.com",
        password: "WrongPassword@999",
        portal: "recruiter",
      }),
    (err) => err.statusCode === 401 && err.message === "Invalid email or password",
  );
  await assert.rejects(
    () =>
      loginUser({
        email: "unverified.recruiter@example.com",
        password: "WrongPassword@999",
        portal: "recruiter",
      }),
    (err) => err.statusCode === 401 && err.message === "Invalid email or password",
  );
});

test("forgotPassword, resetPassword, and sendOtp reject unregistered, Google-recruiter, disabled, and wrong-portal emails", async (t) => {
  const usersByEmail = new Map([
    [
      "google.recruiter@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "google.recruiter@example.com",
        role: ROLES.RECRUITER,
        provider: "GOOGLE",
        isActive: true,
        isEmailVerified: true,
      },
    ],
    [
      "disabled@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "disabled@example.com",
        role: ROLES.STUDENT,
        provider: "LOCAL",
        isActive: false,
        isEmailVerified: true,
      },
    ],
    [
      "student@example.com",
      {
        _id: new mongoose.Types.ObjectId(),
        email: "student@example.com",
        role: ROLES.STUDENT,
        provider: "LOCAL",
        isActive: true,
        isEmailVerified: true,
      },
    ],
  ]);

  t.mock.method(User, "findOne", ({ email }) => {
    const found = usersByEmail.get(String(email || "").toLowerCase().trim()) || null;
    return {
      select: async () => found,
      then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
    };
  });

  await assert.rejects(
    () => forgotPasswordService("missing@example.com"),
    (err) => err.statusCode === 404 && /not registered/i.test(err.message),
  );
  await assert.rejects(
    () => forgotPasswordService("disabled@example.com"),
    (err) => err.statusCode === 403 && /disabled/i.test(err.message),
  );
  await assert.rejects(
    () => forgotPasswordService("student@example.com", {}, "recruiter"),
    (err) => err.statusCode === 404 && /not registered for this portal/i.test(err.message),
  );
  await assert.rejects(
    () => forgotPasswordService("google.recruiter@example.com", {}, "recruiter"),
    (err) => err.statusCode === 400 && err.code === "GOOGLE_AUTH_USER",
  );

  // resetPassword without an OTP returns generic 400 rather than 404 "User not found"
  await assert.rejects(
    () => resetPasswordService({ email: "missing@example.com", newPassword: "NewPassword@123" }),
    (err) => err.statusCode === 400 && /not found or expired/i.test(err.message),
  );

  // sendOtp for unauthenticated LOGIN / FORGOT_PASSWORD with unregistered email rejects with 404
  await assert.rejects(
    () => sendOtp({ email: "missing@example.com", purpose: OTP_PURPOSE.FORGOT_PASSWORD }),
    (err) => err.statusCode === 404 && /not registered/i.test(err.message),
  );
  await assert.rejects(
    () => sendOtp({ email: "missing@example.com", purpose: OTP_PURPOSE.LOGIN }),
    (err) => err.statusCode === 404 && /not registered/i.test(err.message),
  );
});
