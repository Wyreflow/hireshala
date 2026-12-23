 import bcrypt from "bcrypt";

import ApiError from "../../../utils/apiError.util.js";

import {
  findUserForPasswordReset,
} from "../repositories/auth.repository.js";
import { ROLES } from "../../../constants/roles.constant.js";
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

export const forgotPasswordService = async (email) => {
  email = email.toLowerCase().trim();

  // Find user
  const user = await findUserForPasswordReset(email);

  if (!user) {
    throw new ApiError(404, "Email is not registered");
  }

  if (user.isActive === false) {
    throw new ApiError(
      403,
      "Your account has been disabled. Please contact support.",
    );
  }

  // Prevent Google users from resetting password
  if (user.provider === "GOOGLE") {
    throw new ApiError(
      400,
      "Google account cannot reset password. Please login using Google.",
    );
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

  return true;
};