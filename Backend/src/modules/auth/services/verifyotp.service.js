import bcrypt from "bcrypt";

import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";
import { OTP_PURPOSE, PURPOSES_TO_PRESERVE_AFTER_VERIFY } from "../../../constants/otp.constant.js";
import { ROLES } from "../../../constants/roles.constant.js";

import { findUserByEmailWithoutPassword } from "../repositories/auth.repository.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import User from "../models/user.model.js";
import { sendStudentWelcomeEmail } from "../utils/studentWelcomeEmail.util.js";

import {
  getOtp,
  incrementOtpAttempts,
  markOtpVerified,
  deleteOtp,
} from "../../../utils/otpRedis.util.js";
import { detectOtpVerificationOutcome } from "../../security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";
import { sendRecruiterWelcomeEmail } from "../../../services/recruiter-email.service.js";

const resolveIdentifier = ({ email, phone }) => {
  const isPhoneOtp = !email && Boolean(phone);
  return {
    isPhoneOtp,
    identifier: isPhoneOtp ? phone.trim() : email.toLowerCase().trim(),
  };
};

const validateOtpRecord = async (otpRecord, { identifier, isPhoneOtp, purpose, requestMeta }) => {
  if (!otpRecord) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier,
          isPhone: isPhoneOtp,
          purpose,
          outcome: "EXPIRED",
          requestMeta,
        }),
      "verifyOtp.EXPIRED",
    );
    throw new ApiError(404, "OTP not found or expired");
  }
  if (otpRecord.isVerified) {
    throw new ApiError(400, "OTP already verified");
  }
  if (otpRecord.attempts >= 5) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier,
          isPhone: isPhoneOtp,
          purpose,
          outcome: "LOCKED",
          attempts: otpRecord.attempts,
          requestMeta,
        }),
      "verifyOtp.LOCKED",
    );
    throw new ApiError(400, "Too many attempts. Request new OTP");
  }
};

const verifyOtpCode = async (otp, otpRecord, identifier, purpose, isPhoneOtp, requestMeta) => {
  const isMatch = await bcrypt.compare(otp, otpRecord.otpHash);
  if (isMatch) return;

  const updated = await incrementOtpAttempts(identifier, purpose);
  const attempts = updated?.attempts ?? (Number(otpRecord.attempts) || 0) + 1;
  dispatchPassiveTelemetry(
    () =>
      detectOtpVerificationOutcome({
        identifier,
        isPhone: isPhoneOtp,
        purpose,
        outcome: attempts >= 5 ? "LOCKED" : "INVALID",
        attempts,
        requestMeta,
      }),
    "verifyOtp.INVALID",
  );
  throw new ApiError(400, "Invalid OTP");
};

const sendVerifiedStudentWelcomeEmail = async (user, identifier) => {
  let firstName = "";
  let lastName = "";
  try {
    const candidate = await findCandidateByUserId(user._id);
    firstName = candidate?.firstName || "";
    lastName = candidate?.lastName || "";
  } catch (error) {
    logger.error("Failed to load candidate profile for welcome email", {
      userId: String(user._id),
      message: error instanceof Error ? error.message : String(error),
    });
  }

  await sendStudentWelcomeEmail(
    { _id: user._id, email: user.email || identifier },
    firstName,
    lastName,
  );
};

const updateRegistrationUser = async (identifier, purpose, isPhoneOtp) => {
  if (purpose !== OTP_PURPOSE.REGISTER || isPhoneOtp) return;

  const user = await findUserByEmailWithoutPassword(identifier);
  if (!user) return;

  const isFirstVerification = !user.isEmailVerified;
  const isStudentAccount = [ROLES.STUDENT, ROLES.CANDIDATE].includes(user.role);
  const shouldSendWelcomeEmail = isFirstVerification && isStudentAccount;

  user.isEmailVerified = true;
  if (isStudentAccount && !user.studentId) {
    await User.saveStudentAccount(user);
  } else {
    await user.save();
  }

  if (shouldSendWelcomeEmail) {
    await sendVerifiedStudentWelcomeEmail(user, identifier);
  }

  if (isFirstVerification && user.role === ROLES.RECRUITER) {
    void sendRecruiterWelcomeEmail({ userId: user._id });
  }
};

const cleanupOtp = async (identifier, purpose) => {
  if (!PURPOSES_TO_PRESERVE_AFTER_VERIFY.includes(purpose)) {
    await deleteOtp(identifier, purpose);
  }
};

export const verifyOtpService = async ({ email, phone, otp, purpose }, requestMeta = {}) => {
  const { isPhoneOtp, identifier } = resolveIdentifier({ email, phone });
  const otpRecord = await getOtp(identifier, purpose);

  await validateOtpRecord(otpRecord, { identifier, isPhoneOtp, purpose, requestMeta });
  await verifyOtpCode(otp, otpRecord, identifier, purpose, isPhoneOtp, requestMeta);
  await markOtpVerified(identifier, purpose);
  await updateRegistrationUser(identifier, purpose, isPhoneOtp);
  await cleanupOtp(identifier, purpose);

  return {
    message: "OTP verified successfully",
  };
};
