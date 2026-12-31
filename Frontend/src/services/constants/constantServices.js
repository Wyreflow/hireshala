import API from "../../utils/api";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import { clearAuthStorage } from "../../utils/helper/storageHelper";
import PrivateApi from "../../utils/privateApi";

async function executeAuthRequest(requestFn) {
  try {
    const response = await requestFn();
    return ApiResponseMessage.success(response.data);
  } catch (er) {
    return ApiResponseMessage.err(er);
  }
}

function extractJwtUserRole(responseData, token) {
  let role =
    responseData?.data?.user?.role ||
    responseData?.data?.user?.userRole ||
    responseData?.data?.role ||
    responseData?.data?.userRole;

  if (!role && token) {
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(
          atob(parts[1].replaceAll("-", "+").replaceAll("_", "/")),
        );
        role = payload?.role || payload?.userRole;
      }
    } catch {
      // Ignore JWT decode failures
    }
  }

  return role ? String(role).toLowerCase() : "";
}

function loginWithCredentials({ email, password, portal }) {
  return API.post(
    "/auth/login",
    { email, password, ...(portal ? { portal } : {}) },
    { suppressErrorToast: true },
  );
}

async function sendOtpHandler(email, purpose) {
  try {
    const response = await API.post("/auth/send-otp", {
      email: email.trim().toLowerCase(),
      purpose,
    },
    { suppressErrorToast: true },
  );
    return ApiResponseMessage.success({
      message: response.data?.message || "OTP sent successfully",
    });
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function verifyOtpHandler(email, otp, purpose) {
  try {
    const response = await API.post("/auth/verify-otp", {
      email: email.trim().toLowerCase(),
      otp,
      purpose,
    },
     { suppressErrorToast: true },
  );
    return ApiResponseMessage.success({
      message: response.data?.message || "OTP verified successfully",
    });
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

async function logoutHandler() {
  try {
    await PrivateApi.post("/auth/logout");
  } catch (error) {
    console.error("Logout API error:", error);
  } finally {
    // Always clear storage, even if API fails
    clearAuthStorage();
  }
}

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

function ForotPasswordHandler(email, portal) {
  return executeAuthRequest(() =>
    API.post(
      "/auth/forgot-password",
      { email: normalizeEmail(email), ...(portal ? { portal } : {}) },
      { suppressErrorToast: true },
    ),
  );
}

function VerifyPasswordHandler(email, otp, portal) {
  return executeAuthRequest(() =>
    API.post(
      "/auth/verify-reset-otp",
      { email: normalizeEmail(email), otp, ...(portal ? { portal } : {}) },
      { suppressErrorToast: true },
    ),
  );
}

function resetPasswordHandler(email, newPassword, confirmPassword, portal) {
  return executeAuthRequest(() =>
    API.post(
      "/auth/reset-password",
      {
        email: normalizeEmail(email),
        newPassword,
        confirmPassword,
        ...(portal ? { portal } : {}),
      },
      { suppressErrorToast: true },
    ),
  );
}

// /auth/change-password
function changePasswordHandler(currentPassword, newPassword, confirmPassword) {
  return executeAuthRequest(() =>
    API.patch(
      "/auth/change-password",
      { currentPassword, newPassword, confirmPassword },
      { suppressErrorToast: true },
    ),
  );
}

function changeEmailHandler(newEmail) {
  return executeAuthRequest(() =>
    API.patch("/auth/change-email", { newEmail }),
  );
}

export {
  changeEmailHandler,
  sendOtpHandler,
  changePasswordHandler,
  resetPasswordHandler,
  ForotPasswordHandler,
  logoutHandler,
  verifyOtpHandler,
  VerifyPasswordHandler,
  extractJwtUserRole,
  loginWithCredentials,
};
