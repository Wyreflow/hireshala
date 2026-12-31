 import bcrypt from "bcrypt";

import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";

import { generateOTP } from "../../../utils/generateOtp.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { ROLES } from "../../../constants/roles.constant.js";
import { sendOtpEmail } from "../../../services/email.service.js";
import { assertDeliverableEmailDomain } from "../../../utils/emailValidation.util.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import { findRecruiterByUserId } from "../../recruiter/repositories/recruiter.repository.js";

import {
  findUserByEmailWithoutPassword,
} from "../repositories/auth.repository.js";

import {
  storeOtp,
  deleteOtp,
} from "../../../utils/otpRedis.util.js";
import { detectOtpSendEvent } from "../../security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

const throwIfEmailAlreadyRegistered = (purpose, user) => {
  if (!user) return;

  if (purpose === OTP_PURPOSE.REGISTER && user.isEmailVerified) {
    throw new ApiError(409, "Email already exists");
  }

  if (purpose === OTP_PURPOSE.CHANGE_EMAIL) {
    throw new ApiError(409, "Email already registered.");
  }
};

const isUserRequiredPurpose = (purpose) =>
  [
    OTP_PURPOSE.LOGIN,
    OTP_PURPOSE.FORGOT_PASSWORD,
    OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
  ].includes(purpose);

const isEmailChangePurpose = (purpose) =>
  [
    OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
    OTP_PURPOSE.CHANGE_EMAIL,
  ].includes(purpose);

const validateOtpRequest = (purpose, user, isPhoneOtp = false) => {
  if (isUserRequiredPurpose(purpose) && !isPhoneOtp) {
    if (!user) {
      throw new ApiError(404, "Email is not registered.");
    }
    if ([OTP_PURPOSE.LOGIN, OTP_PURPOSE.FORGOT_PASSWORD].includes(purpose)) {
      if (user.isActive === false) {
        throw new ApiError(
          403,
          "Your account has been disabled. Please contact support.",
        );
      }
      if (!user.isEmailVerified) {
        throw new ApiError(
          403,
          "This email address is not registered with Hireshala. Please sign up to create your account.",
        );
      }
    }
  }

  throwIfEmailAlreadyRegistered(purpose, user);
};

const getRegistrationEmailDetails = async (user, purpose) => {
  if (purpose !== OTP_PURPOSE.REGISTER || !user) {
    return null;
  }

  if (user.role === ROLES.RECRUITER) {
    const recruiter = await findRecruiterByUserId(user._id);
    if (!recruiter?.firstName?.trim() || !recruiter?.companyName?.trim()) {
      return null;
    }

    return {
      type: "recruiter",
      firstName: recruiter.firstName,
      companyName: recruiter.companyName,
    };
  }

  if ([ROLES.CANDIDATE, ROLES.STUDENT].includes(user.role)) {
    const candidate = await findCandidateByUserId(user._id);
    const studentName = [candidate?.firstName, candidate?.lastName]
      .filter((name) => typeof name === "string" && name.trim())
      .map((name) => name.trim())
      .join(" ");

    if (!studentName) {
      return null;
    }

    return {
      type: "student",
      studentName,
    };
  }

  return null;
};

const logPhoneOtp = (purpose) => {
  logger.info("[SMS MOCK] Phone OTP generated successfully", { purpose });
};

const sendEmailChangeOtp = async (identifier, otp, purpose, expiryMinutes) => {
  try {
    await sendOtpEmail(identifier, otp, expiryMinutes);
  } catch (error) {
    try {
      await deleteOtp(identifier, purpose);
    } catch (cleanupError) {
      logger.error("Failed to clear OTP after email delivery failure", {
        purpose,
        error: cleanupError.message,
      });
    }
    logger.error("Failed to send OTP email", {
      purpose,
      error: error.message,
    });
    throw new ApiError(503, "Failed to send OTP email. Please try again.");
  }

  logger.info("OTP sent successfully", { purpose });
};

const deliverOtp = async ({
  identifier,
  isPhoneOtp,
  otp,
  purpose,
  expiryMinutes,
  registrationDetails,
}) => {
  if (isPhoneOtp) {
    logPhoneOtp(purpose);
    return;
  }

  if (isEmailChangePurpose(purpose)) {
    await sendEmailChangeOtp(identifier, otp, purpose, expiryMinutes);
    return;
  }

  sendOtpEmail(identifier, otp, expiryMinutes, registrationDetails).catch((error) => {
    logger.error("Failed to send OTP email in background", {
      purpose,
      error: error.message,
    });
  });

  logger.info("OTP generated successfully", { purpose });
};

export const sendOtp = async ({ email, phone, purpose }, requestMeta = {}) => {
  try {
    // Preserve the existing email flow when email is supplied. Phone is used
    // only for phone-only requests, which keeps existing clients compatible.
    const isPhoneOtp = !email && Boolean(phone);
    const identifier = isPhoneOtp
      ? phone.trim()
      : email.toLowerCase().trim();

    const user = isPhoneOtp
      ? null
      : await findUserByEmailWithoutPassword(identifier);
    validateOtpRequest(purpose, user, isPhoneOtp);
    if (!isPhoneOtp && !isUserRequiredPurpose(purpose)) {
      await assertDeliverableEmailDomain(identifier);
    }
    const registrationDetails = await getRegistrationEmailDetails(user, purpose);

    const otp = generateOTP();
    const otpHash = await bcrypt.hash(otp, 10);

    await storeOtp({
      email: identifier,
      purpose,
      otpHash,
      attempts: 0,
      isVerified: false,
    });

    const expiryMinutes = purpose === OTP_PURPOSE.REGISTER ? 10 : 5;
    await deliverOtp({
      identifier,
      isPhoneOtp,
      otp,
      purpose,
      expiryMinutes,
      registrationDetails,
    });

    dispatchPassiveTelemetry(
      () =>
        detectOtpSendEvent({
          identifier,
          isPhone: isPhoneOtp,
          purpose,
          user,
          outcome: "SENT",
          requestMeta,
        }),
      "otp.service.SENT",
    );

    return true;
  } catch (error) {
    logger.error("Failed to generate OTP", {
      purpose,
      message: error.message,
    });

    throw error;
  }
};
