 import ApiError from "../../../utils/apiError.util.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";

import {
  findUserForPasswordReset,
  updatePasswordAndClearToken,
} from "../repositories/auth.repository.js";

import {
  getOtp,
  deleteOtp,
} from "../../../utils/otpRedis.util.js";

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

  // Prevent Google users from resetting password
  if (user.provider === "GOOGLE") {
    throw new ApiError(
      400,
      "Google account cannot reset password.",
    );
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


  // NEW: new password must not be the same as the current password
  const isSamePassword = await user.comparePassword(newPassword);
  if (isSamePassword) {
    throw new ApiError(
      400,
      "New password cannot be the same as the previous password",
    );
  }

  // Update password and clear existing refresh token
  await updatePasswordAndClearToken(
    user,
    newPassword,
  );

  // Delete reset OTP from Redis
  await deleteOtp(
    email,
    OTP_PURPOSE.FORGOT_PASSWORD,
  );

  return true;
};