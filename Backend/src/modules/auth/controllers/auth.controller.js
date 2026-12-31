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
  getRefreshTokenCookieOptions,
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

const buildAuthRequestMeta = (req) => ({
  requestId: req.headers?.["x-request-id"],
  ipAddress: req.ip,
  userAgent: req.headers?.["user-agent"],
  origin: req.headers?.origin,
  path: req.originalUrl || req.path,
  method: req.method,
  clientHints: {
    ua: req.headers?.["sec-ch-ua"],
    platform: req.headers?.["sec-ch-ua-platform"],
    mobile: req.headers?.["sec-ch-ua-mobile"],
  },
});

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

  await sendOtp(
    {
      email,
      phone,
      purpose,
    },
    buildAuthRequestMeta(req),
  );

  return res
    .status(200)
    .json(new ApiResponse(200, null, "OTP sent successfully"));
});

// ===============================
// Login Controller
// ===============================

const omitRefreshToken = (payload) => {
  const safePayload = { ...payload };
  delete safePayload.refreshToken;
  delete safePayload.persistentSession;
  return safePayload;
};

const setAuthCookies = (res, result) => {
  const persistentSession =
    typeof result.persistentSession === "boolean"
      ? result.persistentSession
      : ["student", "candidate"].includes(
          String(result.user?.role || "").toLowerCase(),
        );

  res.cookie(
    "accessToken",
    result.accessToken,
    getRefreshTokenCookieOptions(
      jwtConfig.accessTokenExpiry,
      persistentSession,
    ),
  );
  res.cookie(
    "refreshToken",
    result.refreshToken,
    getRefreshTokenCookieOptions(
      jwtConfig.refreshTokenExpiry,
      persistentSession,
    ),
  );
};

export const loginController = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body, buildAuthRequestMeta(req));

  setAuthCookies(res, result);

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

  const result = await verifyOtpService(req.body, buildAuthRequestMeta(req));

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
    tokens = await refreshTokenService(refreshToken, buildAuthRequestMeta(req));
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

  setAuthCookies(res, tokens);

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
  const { email, portal } = req.body;

  await forgotPasswordService(email, buildAuthRequestMeta(req), portal);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        {},
        "If an eligible account exists for this email, a password reset OTP has been sent.",
      ),
    );
});

// ===============================
// Verify Reset OTP Controller
// ===============================

export const verifyResetOtpController = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  await verifyResetOtpService(email, otp, buildAuthRequestMeta(req));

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

  const result = await googleLoginService(token, buildAuthRequestMeta(req));

  setAuthCookies(res, result);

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
  const result = await sendCandidateLoginOtpService(
    req.body,
    buildAuthRequestMeta(req),
  );

  return res
    .status(200)
    .json(new ApiResponse(200, null, result.message));
});

export const verifyCandidateLoginOtpController = asyncHandler(async (req, res) => {
  const result = await verifyCandidateLoginOtpService(
    req.body,
    buildAuthRequestMeta(req),
  );

  setAuthCookies(res, result);

  return res
    .status(200)
    .json(new ApiResponse(200, omitRefreshToken(result), "Login successful"));
});
