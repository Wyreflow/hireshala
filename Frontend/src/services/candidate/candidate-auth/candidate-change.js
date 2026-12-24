import PrivateApi from "../../../utils/privateApi";
import ApiResponseMessage from "../../../utils/helper/apiResponseMessage";
import { safeSetItem, safeSetStoredUser } from "../../../utils/helper/storageHelper";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const SUPPRESS_TOAST_CONFIG = { skipToast: true, suppressErrorToast: true };

async function runPrivateRequest(requestFn, errorLabel) {
  try {
    const response = await requestFn();
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`${errorLabel}:`, err.response?.data?.message || err.message);
    return ApiResponseMessage.err(err);
  }
}

function syncUpdatedEmailSession(updatedEmail, responseData) {
  if (!updatedEmail) return;

  const rotatedToken =
    responseData?.data?.accessToken || responseData?.accessToken;
  if (rotatedToken) {
    tokenStorage.setToken(rotatedToken);
  }

  const updatedProvider =
    responseData?.data?.user?.authProvider ||
    responseData?.data?.user?.provider ||
    responseData?.data?.authProvider ||
    responseData?.data?.provider;
  const hasPasswordFlag =
    typeof responseData?.data?.hasPassword === "boolean"
      ? responseData.data.hasPassword
      : responseData?.data?.user?.hasPassword;

  try {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      parsed.email = updatedEmail;
      if (updatedProvider) {
        parsed.authProvider = updatedProvider;
        parsed.provider = updatedProvider;
        parsed.type = updatedProvider;
      }
      if (typeof hasPasswordFlag === "boolean") {
        parsed.hasPassword = hasPasswordFlag;
      }
      safeSetStoredUser(parsed);
    }

    if (updatedProvider) {
      safeSetItem("userType", updatedProvider);
    }

    if (localStorage.getItem("email")) {
      safeSetItem("email", updatedEmail);
    }

    const signupInfo = tokenStorage.getCandidateSignupInfo?.();
    if (
      signupInfo &&
      (signupInfo.email || signupInfo.firstName || signupInfo.lastName)
    ) {
      tokenStorage.setCandidateSignupInfo(
        signupInfo.firstName,
        signupInfo.lastName,
        updatedEmail,
      );
    }
  } catch (err) {
    console.error("Failed to sync updated email in storage:", err);
  }
}

function changePassword({ currentPassword, newPassword, confirmPassword }) {
  return runPrivateRequest(
    () =>
      PrivateApi.patch(
        "/auth/change-password",
        { currentPassword, newPassword, confirmPassword },
        SUPPRESS_TOAST_CONFIG,
      ),
    "Change password failed",
  );
}

function sendEmailOtp({ email, purpose }) {
  return runPrivateRequest(
    () =>
      PrivateApi.post(
        "/auth/send-otp",
        { email: normalizeEmail(email), purpose },
        SUPPRESS_TOAST_CONFIG,
      ),
    "Send OTP failed",
  );
}

function verifyEmailOtp({ email, otp, purpose }) {
  return runPrivateRequest(
    () =>
      PrivateApi.post(
        "/auth/verify-otp",
        { email: normalizeEmail(email), otp, purpose },
        SUPPRESS_TOAST_CONFIG,
      ),
    "Verify OTP failed",
  );
}

async function changeEmail(newEmail) {
  const normalizedEmail = normalizeEmail(newEmail);
  const result = await runPrivateRequest(
    () =>
      PrivateApi.patch(
        "/auth/change-email",
        { newEmail: normalizedEmail },
        SUPPRESS_TOAST_CONFIG,
      ),
    "Change email failed",
  );
  if (result.success) {
    syncUpdatedEmailSession(normalizedEmail, result.data);
  }
  return result;
}

function getCurrentUser() {
  return runPrivateRequest(
    () => PrivateApi.get("/auth/me"),
    "Get current user failed",
  );
}

function updateOwnProfile({ fullName }) {
  return runPrivateRequest(
    () =>
      PrivateApi.patch(
        "/auth/me",
        { fullName },
        SUPPRESS_TOAST_CONFIG,
      ),
    "Update profile failed",
  );
}

export {
  changePassword,
  sendEmailOtp,
  verifyEmailOtp,
  changeEmail,
  getCurrentUser,
  updateOwnProfile,
};
