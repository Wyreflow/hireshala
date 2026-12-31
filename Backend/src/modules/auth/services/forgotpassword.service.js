 import bcrypt from "bcrypt";

import ApiError from "../../../utils/apiError.util.js";
import ROLES, { isRoleAllowedForPortal } from "../../../constants/roles.constant.js";

import {
  findUserForPasswordReset,
} from "../repositories/auth.repository.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import { findRecruiterByUserId } from "../../recruiter/repositories/recruiter.repository.js";

import { sendMail } from "../../../services/email.service.js";
import { generateOTP } from "../../../utils/generateOtp.js";

import { passwordResetTemplate } from "../../../templates/emails/passwordReset.template.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";

import {
  storeOtp,
  deleteOtp,
} from "../../../utils/otpRedis.util.js";
import { detectOtpSendEvent } from "../../security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

const getPasswordResetName = async (user) => {
  if (user.role === ROLES.RECRUITER) {
    const recruiter = await findRecruiterByUserId(user._id);
    return recruiter?.firstName?.trim() || "there";
  }

  if ([ROLES.CANDIDATE, ROLES.STUDENT].includes(user.role)) {
    const candidate = await findCandidateByUserId(user._id);
    const name = [candidate?.firstName, candidate?.lastName]
      .filter((part) => typeof part === "string" && part.trim())
      .map((part) => part.trim())
      .join(" ");
    return name || "there";
  }

  return "there";
};
const CANDIDATE_ROLES = new Set([ROLES.STUDENT, ROLES.CANDIDATE]);

export const forgotPasswordService = async (email, requestMeta = {}, portal = null) => {
  email = email.toLowerCase().trim();

  // Find user
  const user = await findUserForPasswordReset(email);

  // Return silently for non-existent, disabled, unverified, wrong-portal,
  // or non-candidate Google accounts to prevent email/provider/role enumeration.
  if (
    !user ||
    user.isActive === false ||
    !user.isEmailVerified ||
    (portal && !isRoleAllowedForPortal(user.role, portal)) ||
    (user.provider === "GOOGLE" && !CANDIDATE_ROLES.has(user.role))
  ) {
    return true;
  }

  const name = await getPasswordResetName(user);

  // Generate OTP
  const otp = generateOTP();

  // Hash OTP before storing
  const otpHash = await bcrypt.hash(otp, 12);

  // Remove previous forgot-password OTP from Redis
  await deleteOtp(
    email,
    OTP_PURPOSE.FORGOT_PASSWORD,
  );

  // Store new OTP in Redis
  await storeOtp({
    email,
    purpose: OTP_PURPOSE.FORGOT_PASSWORD,
    otpHash,
    attempts: 0,
    isVerified: false,
  });

  // Prepare email template
  const emailData = passwordResetTemplate(otp, name);

  // Send email
  await sendMail({
    to: user.email,
    subject: emailData.subject,
    html: emailData.html,
    text: emailData.text,
  });

  dispatchPassiveTelemetry(
    () =>
      detectOtpSendEvent({
        identifier: email,
        isPhone: false,
        purpose: OTP_PURPOSE.FORGOT_PASSWORD,
        user,
        outcome: "SENT",
        requestMeta,
      }),
    "forgotPasswordService.SENT",
  );

  return true;
};