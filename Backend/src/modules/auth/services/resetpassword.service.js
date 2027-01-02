 import ApiError from "../../../utils/apiError.util.js";
import ROLES from "../../../constants/roles.constant.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";

import {
  findUserForPasswordReset,
  updatePasswordAndClearToken,
} from "../repositories/auth.repository.js";

import {
  getOtp,
  consumeVerifiedOtps,
} from "../../../utils/otpRedis.util.js";

import { sendRecruiterPasswordChangedEmail } from "../../../services/recruiter-email.service.js";

const CANDIDATE_ROLES = new Set([ROLES.STUDENT, ROLES.CANDIDATE]);

export const resetPasswordService = async ({
  email,
  newPassword,
}) => {
  email = email.toLowerCase().trim();

  // Validate OTP before inspecting user account so unauthenticated requests
  // cannot probe email existence, provider, or verification status.
  const otpRecord = await getOtp(
    email,
    OTP_PURPOSE.FORGOT_PASSWORD,
  );

  if (!otpRecord) {
    throw new ApiError(
      400,
      "Reset OTP not found or expired",
    );
  }

  // OTP must be verified first
  if (!otpRecord.isVerified) {
    throw new ApiError(
      400,
      "Please verify OTP first",
    );
  }

  // Find user
  const user = await findUserForPasswordReset(email);

  if (
    !user ||
    !user.isActive ||
    !user.isEmailVerified ||
    (user.provider === "GOOGLE" && !CANDIDATE_ROLES.has(user.role))
  ) {
    throw new ApiError(
      400,
      "Reset OTP not found or expired",
    );
  }


  // Only compare against existing password when one is already set
  if (user.password) {
    const isSamePassword = await user.comparePassword(newPassword);
    if (isSamePassword) {
      throw new ApiError(
        400,
        "New password cannot be the same as the previous password",
      );
    }
  }

  // Atomically consume the verified reset OTP to prevent replay and concurrent resets
  const consumed = await consumeVerifiedOtps([
    { email, purpose: OTP_PURPOSE.FORGOT_PASSWORD },
  ]);
  if (!consumed) {
    throw new ApiError(
      400,
      "Reset OTP not found or expired",
    );
  }

  // Update password and clear existing refresh token
  await updatePasswordAndClearToken(
    user,
    newPassword,
  );

  if (user.role === ROLES.RECRUITER) {
    void sendRecruiterPasswordChangedEmail({ userId: user._id });
  }

  return true;
};