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

const CANDIDATE_ROLES = new Set([ROLES.STUDENT, ROLES.CANDIDATE]);

export const resetPasswordService = async ({
  email,
  newPassword,
}) => {
  email = email.toLowerCase().trim();

  // Find user
  const user = await findUserForPasswordReset(email);

  if (!user) {
    throw new ApiError(
      404,
      "User not found",
    );
  }

  // Allow eligible Google-authenticated candidate accounts; block non-candidate Google accounts.
  if (user.provider === "GOOGLE") {
    if (!CANDIDATE_ROLES.has(user.role)) {
      throw new ApiError(
        400,
        "Google account cannot reset password.",
      );
    }
    if (!user.isActive) {
      throw new ApiError(403, "Account is disabled");
    }
    if (!user.isEmailVerified) {
      throw new ApiError(403, "Please verify your email first");
    }
  }

  // Get reset OTP from Redis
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

  return true;
};