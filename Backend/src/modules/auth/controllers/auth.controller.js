// auth.controller.js

import { forgotPasswordService } from "../services/forgotpassword.service.js";
import { sendOtp } from "../services/otp.service.js";
import { loginUser } from "../services/login.service.js";
import { verifyOtpService } from "../services/verifyotp.service.js";
import { refreshTokenService } from "../services/refreshtoken.service.js";
import { logoutUser } from "../services/logout.service.js";
import { verifyResetOtpService } from "../services/verifyresetotp.service.js";
import { resetPasswordService } from "../services/resetpassword.service.js";
import { getCurrentUser } from "../services/getcurrentuser.service.js";
import { googleLoginService } from "../services/google.service.js";
import {
  sendCandidateLoginOtpService,
  verifyCandidateLoginOtpService,
} from "../services/candidateOtpLogin.service.js";
import {
  getCookieOptions,
  getClearCookieOptions,
} from "../../../utils/cookie.util.js";
import jwtConfig from "../../../config/jwt.config.js";

import ApiResponse from "../../../utils/apiResponse.util.js";
import ApiError from "../../../utils/apiError.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import { changePasswordService } from "../services/changepassword.service.js";
import { changeEmailService } from "../services/changeemail.service.js";
import { updateOwnProfileService } from "../services/updateprofile.service.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { getOtp } from "../../../utils/otpRedis.util.js";

// ===============================
// Register Controller
// ===============================
// separate controller for recruiter and candidate registration

// ===============================
// Send OTP Controller
// ===============================

export const sendOtpController = asyncHandler(async (req, res) => {
  const { email, phone, purpose } = req.body;

  if (purpose === OTP_PURPOSE.CHANGE_EMAIL_CURRENT) {
    if (email.toLowerCase().trim() !== req.user.email.toLowerCase().trim()) {
      throw new ApiError(403, "Current email does not match the account");
    }
  }

  if (purpose === OTP_PURPOSE.CHANGE_EMAIL) {
    const currentOtp = await getOtp(
      req.user.email,
      OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
    );
    if (!currentOtp?.isVerified) {
      throw new ApiError(400, "Verify your current email before requesting a new email OTP");
    }
  }

  await sendOtp({
    email,
    phone,
    purpose,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, null, "OTP sent successfully"));
});

// ===============================
// Login Controller
// ===============================

const omitRefreshToken = ({ refreshToken: _refreshToken, ...safePayload }) => safePayload;

export const loginController = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body, {
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.cookie(
    "accessToken",
    result.accessToken,
    getCookieOptions(jwtConfig.accessTokenExpiry),
  );
  res.cookie(
    "refreshToken",
    result.refreshToken,
    getCookieOptions(jwtConfig.refreshTokenExpiry),
  );

  return res
    .status(200)
    .json(new ApiResponse(200, omitRefreshToken(result), "Login successful"));
});

// ===============================
// Verify OTP Controller
// ===============================

export const verifyOtp = asyncHandler(async (req, res) => {
  const { email, purpose } = req.body;

  if (purpose === OTP_PURPOSE.CHANGE_EMAIL_CURRENT) {
    if (email.toLowerCase().trim() !== req.user.email.toLowerCase().trim()) {
      throw new ApiError(403, "Current email does not match the account");
    }
  }

  if (purpose === OTP_PURPOSE.CHANGE_EMAIL) {
    const currentOtp = await getOtp(
      req.user.email,
      OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
    );
    if (!currentOtp?.isVerified) {
      throw new ApiError(400, "Verify your current email before verifying the new email OTP");
    }
  }

  const result = await verifyOtpService(req.body);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "OTP verified successfully"));
});

// ===============================
// Refresh Token Controller
// ===============================

export const refreshTokenController = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

  let tokens;
  try {
    tokens = await refreshTokenService(refreshToken);
  } catch (err) {
    if (
      err?.statusCode === 401 ||
      err?.statusCode === 403 ||
      err?.statusCode === 404
    ) {
      res.clearCookie("accessToken", getClearCookieOptions());
      res.clearCookie("refreshToken", getClearCookieOptions());
    }
    throw err;
  }

  res.cookie(
    "accessToken",
    tokens.accessToken,
    getCookieOptions(jwtConfig.accessTokenExpiry),
  );
  res.cookie(
    "refreshToken",
    tokens.refreshToken,
    getCookieOptions(jwtConfig.refreshTokenExpiry),
  );

  return res
    .status(200)
    .json(
      new ApiResponse(200, omitRefreshToken(tokens), "Token refreshed successfully"),
    );
});

// ===============================
// Logout Controller
// ===============================

export const logoutController = asyncHandler(async (req, res) => {
  await logoutUser(req.user.id);

  res.clearCookie("accessToken", getClearCookieOptions());
  res.clearCookie("refreshToken", getClearCookieOptions());

  return res.status(200).json(new ApiResponse(200, {}, "Logout successful"));
});

// ===============================
// Forgot Password Controller
// ===============================

export const forgotPasswordController = asyncHandler(async (req, res) => {
  const { email } = req.body;

  await forgotPasswordService(email);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password reset OTP sent successfully"));
});

// ===============================
// Verify Reset OTP Controller
// ===============================

export const verifyResetOtpController = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  await verifyResetOtpService(email, otp);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "OTP verified successfully"));
});

// ===============================
// Reset Password Controller
// ===============================

export const resetPasswordController = asyncHandler(async (req, res) => {
  await resetPasswordService(req.body);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password reset successfully"));
});

// ===============================
//  getMeController
// ===============================

export const getMeController = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user.id);

  return res
    .status(200)
    .json(new ApiResponse(200, user, "User profile fetched successfully"));
});


export const updateOwnProfileController = asyncHandler(async (req, res) => {
  const user = await updateOwnProfileService(req.user.id, req.body);

  return res
    .status(200)
    .json(new ApiResponse(200, user, "Profile updated successfully"));
});

// ===============================
//   Change Password Controller
// ===============================

export const changePasswordController = asyncHandler(async (req, res) => {
  await changePasswordService(req.user.id, req.body);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password changed successfully"));
});

// ===============================
//   Change Email Controller
// ===============================

export const changeEmailController = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const { newEmail } = req.body;

    await changeEmailService(userId, newEmail);
    res.clearCookie("accessToken", getClearCookieOptions());
    res.clearCookie("refreshToken", getClearCookieOptions());

    return res.status(200).json({
      success: true,

      message: "Email updated successfully",
    });
  } catch (error) {
    next(error);
  }
};

// ===============================
//   google Controller
// ===============================

export const googleLoginController = asyncHandler(async (req, res) => {
  const { token } = req.body;

  const result = await googleLoginService(token, {
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.cookie(
    "accessToken",
    result.accessToken,
    getCookieOptions(jwtConfig.accessTokenExpiry),
  );
  res.cookie(
    "refreshToken",
    result.refreshToken,
    getCookieOptions(jwtConfig.refreshTokenExpiry),
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      omitRefreshToken(result),
      "Google login successful",
    ),
  );
});

// ===============================
//   Candidate Email OTP Login
// ===============================

export const sendCandidateLoginOtpController = asyncHandler(async (req, res) => {
  const result = await sendCandidateLoginOtpService(req.body);

  return res
    .status(200)
    .json(new ApiResponse(200, null, result.message));
});

export const verifyCandidateLoginOtpController = asyncHandler(async (req, res) => {
  const result = await verifyCandidateLoginOtpService(req.body);

  res.cookie(
    "accessToken",
    result.accessToken,
    getCookieOptions(jwtConfig.accessTokenExpiry),
  );
  res.cookie(
    "refreshToken",
    result.refreshToken,
    getCookieOptions(jwtConfig.refreshTokenExpiry),
  );

  return res
    .status(200)
    .json(new ApiResponse(200, omitRefreshToken(result), "Login successful"));
});
