 import bcrypt from "bcrypt";

import ApiError from "../../../utils/apiError.util.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";

import {
  getOtp,
  incrementOtpAttempts,
  markOtpVerified,
} from "../../../utils/otpRedis.util.js";
import { detectOtpVerificationOutcome } from "../../security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

export const verifyResetOtpService = async (email, otp, requestMeta = {}) => {
  email = email.toLowerCase().trim();

  // Get reset OTP from Redis
  const otpRecord = await getOtp(
    email,
    OTP_PURPOSE.FORGOT_PASSWORD,
  );

  if (!otpRecord) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier: email,
          purpose: OTP_PURPOSE.FORGOT_PASSWORD,
          outcome: "EXPIRED",
          requestMeta,
        }),
      "verifyResetOtpService.EXPIRED",
    );
    throw new ApiError(404, "OTP not found or expired");
  }

  // Check if already verified
  if (otpRecord.isVerified) {
    throw new ApiError(400, "OTP already verified");
  }

  // Check max attempts
  if (otpRecord.attempts >= 5) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier: email,
          purpose: OTP_PURPOSE.FORGOT_PASSWORD,
          outcome: "LOCKED",
          attempts: otpRecord.attempts,
          requestMeta,
        }),
      "verifyResetOtpService.LOCKED",
    );
    throw new ApiError(
      400,
      "Too many attempts. Request new OTP",
    );
  }

  // Verify OTP hash
  const isValidOTP = await bcrypt.compare(
    otp,
    otpRecord.otpHash,
  );

  if (!isValidOTP) {
    const updated = await incrementOtpAttempts(
      email,
      OTP_PURPOSE.FORGOT_PASSWORD,
    );
    const attempts = updated?.attempts ?? (Number(otpRecord.attempts) || 0) + 1;
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier: email,
          purpose: OTP_PURPOSE.FORGOT_PASSWORD,
          outcome: attempts >= 5 ? "LOCKED" : "INVALID",
          attempts,
          requestMeta,
        }),
      "verifyResetOtpService.INVALID",
    );

    throw new ApiError(400, "Invalid OTP");
  }

  // Mark OTP as verified in Redis
  await markOtpVerified(
    email,
    OTP_PURPOSE.FORGOT_PASSWORD,
  );

  return true;
};