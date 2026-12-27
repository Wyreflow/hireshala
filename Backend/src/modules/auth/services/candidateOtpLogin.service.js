import bcrypt from "bcrypt";

import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";
import ROLES from "../../../constants/roles.constant.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { generateOTP } from "../../../utils/generateOtp.js";
import { sendOtpEmail } from "../../../services/email.service.js";
import {
  generateAccessToken,
  generateRefreshToken,
} from "../../../utils/jwt.util.js";
import {
  storeOtp,
  getOtp,
  incrementOtpAttempts,
  consumeOtp,
  deleteOtp,
  acquireOtpResendCooldown,
  releaseOtpResendCooldown,
  OTP_RESEND_COOLDOWN_SECONDS,
  MAX_OTP_ATTEMPTS,
} from "../../../utils/otpRedis.util.js";
import { findUserByEmailWithoutPassword } from "../repositories/auth.repository.js";
import {
  persistRefreshToken,
  recordUserLogin,
  throwDisabledAccountError,
} from "./login.service.js";
import {
  detectOtpSendEvent,
  detectOtpVerificationOutcome,
} from "../../security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";
import { detectAuthContextAnomalies } from "../../security/services/authContextAnomaly.service.js";

export const GENERIC_OTP_SENT_MESSAGE =
  "If an eligible candidate account exists for this email, an OTP has been sent.";

const CANDIDATE_ROLES = new Set([ROLES.STUDENT, ROLES.CANDIDATE]);
const ALLOWED_PROVIDERS = new Set(["LOCAL", "GOOGLE"]);
const CANDIDATE_LOGIN_OTP_EXPIRY_MINUTES = 5;

const isEligibleCandidateAccount = (user) =>
  Boolean(user) &&
  CANDIDATE_ROLES.has(user.role) &&
  user.isActive === true &&
  user.isEmailVerified === true &&
  ALLOWED_PROVIDERS.has(user.provider);

export const sendCandidateLoginOtpService = async ({ email }, requestMeta = {}) => {
  const normalizedEmail = email.toLowerCase().trim();

  // Apply resend cooldown uniformly before account checks to avoid email enumeration.
  const cooldownAcquired = await acquireOtpResendCooldown(
    normalizedEmail,
    OTP_PURPOSE.CANDIDATE_LOGIN,
    OTP_RESEND_COOLDOWN_SECONDS,
  );
  if (!cooldownAcquired) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpSendEvent({
          identifier: normalizedEmail,
          purpose: OTP_PURPOSE.CANDIDATE_LOGIN,
          outcome: "COOLDOWN",
          requestMeta,
        }),
      "candidateOtpLogin.COOLDOWN",
    );
    throw new ApiError(
      429,
      "Please wait 60 seconds before requesting another OTP.",
      "OTP_RESEND_COOLDOWN",
    );
  }

  dispatchPassiveTelemetry(
    () =>
      detectOtpSendEvent({
        identifier: normalizedEmail,
        purpose: OTP_PURPOSE.CANDIDATE_LOGIN,
        outcome: "SENT",
        requestMeta,
      }),
    "candidateOtpLogin.SENT",
  );

  const user = await findUserByEmailWithoutPassword(normalizedEmail);
  if (!isEligibleCandidateAccount(user)) {
    return { message: GENERIC_OTP_SENT_MESSAGE };
  }

  const otp = generateOTP();
  const otpHash = await bcrypt.hash(otp, 10);

  await storeOtp({
    email: normalizedEmail,
    purpose: OTP_PURPOSE.CANDIDATE_LOGIN,
    otpHash,
    attempts: 0,
    isVerified: false,
  });

  try {
    await sendOtpEmail(normalizedEmail, otp, CANDIDATE_LOGIN_OTP_EXPIRY_MINUTES);
  } catch (error) {
    try {
      await deleteOtp(normalizedEmail, OTP_PURPOSE.CANDIDATE_LOGIN);
    } catch (cleanupError) {
      logger.error("Failed to clear candidate login OTP after email error", {
        message: cleanupError.message,
      });
    }
    try {
      await releaseOtpResendCooldown(
        normalizedEmail,
        OTP_PURPOSE.CANDIDATE_LOGIN,
      );
    } catch (cooldownCleanupError) {
      logger.error("Failed to clear candidate login cooldown after email error", {
        message: cooldownCleanupError.message,
      });
    }
    logger.error("Failed to send candidate login OTP email", {
      message: error instanceof Error ? error.message : String(error),
    });
    throw new ApiError(503, "Failed to send OTP email. Please try again.");
  }

  return { message: GENERIC_OTP_SENT_MESSAGE };
};

export const verifyCandidateLoginOtpService = async ({ email, otp }, requestMeta = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const otpRecord = await getOtp(normalizedEmail, OTP_PURPOSE.CANDIDATE_LOGIN);

  if (!otpRecord) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier: normalizedEmail,
          purpose: OTP_PURPOSE.CANDIDATE_LOGIN,
          outcome: "EXPIRED",
          requestMeta,
        }),
      "candidateOtpLogin.EXPIRED",
    );
    throw new ApiError(400, "Invalid or expired OTP", "OTP_INVALID_OR_EXPIRED");
  }

  if ((Number(otpRecord.attempts) || 0) >= MAX_OTP_ATTEMPTS) {
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier: normalizedEmail,
          purpose: OTP_PURPOSE.CANDIDATE_LOGIN,
          outcome: "LOCKED",
          attempts: otpRecord.attempts,
          requestMeta,
        }),
      "candidateOtpLogin.LOCKED",
    );
    throw new ApiError(
      429,
      "Too many verification attempts. Please request a new OTP.",
      "OTP_MAX_ATTEMPTS",
    );
  }

  const isMatch = await bcrypt.compare(otp, otpRecord.otpHash);
  if (!isMatch) {
    const updated = await incrementOtpAttempts(
      normalizedEmail,
      OTP_PURPOSE.CANDIDATE_LOGIN,
    );
    const attempts = Number(updated?.attempts) || (Number(otpRecord.attempts) || 0) + 1;
    dispatchPassiveTelemetry(
      () =>
        detectOtpVerificationOutcome({
          identifier: normalizedEmail,
          purpose: OTP_PURPOSE.CANDIDATE_LOGIN,
          outcome: attempts >= MAX_OTP_ATTEMPTS ? "LOCKED" : "INVALID",
          attempts,
          requestMeta,
        }),
      "candidateOtpLogin.INVALID",
    );
    if (updated && (Number(updated.attempts) || 0) >= MAX_OTP_ATTEMPTS) {
      throw new ApiError(
        429,
        "Too many verification attempts. Please request a new OTP.",
        "OTP_MAX_ATTEMPTS",
      );
    }
    throw new ApiError(400, "Invalid OTP", "OTP_INVALID");
  }

  const user = await findUserByEmailWithoutPassword(normalizedEmail);
  if (!user) {
    throw new ApiError(403, "Account is not eligible for candidate OTP login");
  }

  if (!user.isActive) {
    await throwDisabledAccountError(user);
  }

  if (!user.isEmailVerified) {
    throw new ApiError(403, "Please verify your email first");
  }

  if (!CANDIDATE_ROLES.has(user.role) || !ALLOWED_PROVIDERS.has(user.provider)) {
    throw new ApiError(
      403,
      "Access denied. Candidate login is only for candidate/student accounts.",
    );
  }

  // Atomically consume the OTP so concurrent or repeated requests cannot reuse it.
  const consumed = await consumeOtp(
    normalizedEmail,
    OTP_PURPOSE.CANDIDATE_LOGIN,
    MAX_OTP_ATTEMPTS,
  );
  if (!consumed) {
    throw new ApiError(400, "Invalid or expired OTP", "OTP_INVALID_OR_EXPIRED");
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  await persistRefreshToken(user._id, refreshToken, null, {
    persistent: CANDIDATE_ROLES.has(user.role),
  });
  const loggedInAt = await recordUserLogin(user);

  void Promise.resolve(
    detectAuthContextAnomalies({
      user,
      requestMeta,
    }),
  ).catch(() => {});

  return {
    user: {
      id: user._id,
      email: user.email,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      isActive: user.isActive,
      authProvider: user.provider,
      lastLogin: loggedInAt,
    },
    accessToken,
    refreshToken,
  };
};
