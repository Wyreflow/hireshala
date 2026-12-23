import axios from "axios";
import getTokenForPrivateApi from "./helper/getTokenForPrivateApi";
import { handleApiError, isAuthError, isRequestCanceled } from "./error/errorHandler";
import { clearAuthStorage } from "./helper/storageHelper";
import { normalizeRole, isManagerRole } from "./helper/roleUtils";
import { ADMIN_LOGIN_ROUTE } from "./helper/recruiterBasePath";
import { resolveApiBaseUrl } from "./apiBaseUrl";
import toast from "react-hot-toast";
import {
  startTokenExpirationWatcher,
  stopTokenExpirationWatcher,
} from "./session/tokenExpirationHandler";
import {
  ACCOUNT_DELETED_CODE,
  ACCOUNT_DELETED_MESSAGE,
  RECRUITER_DELETED_CODE,
  handleAccountDeletedSession,
  isDeletedAccountError,
  isDeletedAccountPayload,
} from "./session/accountDeletionHandler";

const getLoginRedirectPath = () => {
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  const role =
    typeof localStorage !== "undefined"
      ? String(localStorage.getItem("userRole") || "").toLowerCase()
      : "";

  if (
    path.startsWith("/admin") ||
    path.startsWith("/premium-job-manager") ||
    role === "admin" ||
    normalizeRole(role) === "subadmin" ||
    isManagerRole(role)
  ) {
    return import.meta.env.VITE_SUPER_ADMIN_ROUTE || "/hs-secure-root-9874/login";
  }

  if (
    path.startsWith("/premium-hr-recruiter") ||
    path.startsWith("/recruiter-manage-hiring") ||
    role === "managed_hiring_recruiter" ||
    role === "managed_recruiter"
  ) {
    return ADMIN_LOGIN_ROUTE;
  }

  if (
    path.startsWith("/recruiter") ||
    role === "recruiter" ||
    role === "employer"
  ) {
    return "/recruiter-login";
  }
  if (
    path.startsWith("/student") ||
    path.startsWith("/candidate") ||
    role === "candidate" ||
    role === "student"
  ) {
    return "/candidate-login";
  }
  return "/";
};

let pendingRedirectTimer = null;

export const clearPendingLoginRedirect = () => {
  if (pendingRedirectTimer !== null) {
    clearTimeout(pendingRedirectTimer);
    pendingRedirectTimer = null;
  }
};

const scheduleLoginRedirect = (delayMs) => {
  const redirectPath = getLoginRedirectPath();
  if (!redirectPath || typeof window === "undefined") {
    return null;
  }

  clearPendingLoginRedirect();
  pendingRedirectTimer = setTimeout(() => {
    pendingRedirectTimer = null;
    if (typeof window !== "undefined" && window.location?.replace) {
      window.location.replace(redirectPath);
    }
  }, delayMs);

  return pendingRedirectTimer;
};

const PrivateApi = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true, // Automatically send cookies including refresh token
  timeout: 15000,
});

PrivateApi.interceptors.request.use(
  async (config) => {
    const tokenResult = await getTokenForPrivateApi();
    const { data, success } = tokenResult;

    if (success && data?.token) {
      if (config.headers?.set) {
        config.headers.set("Authorization", `Bearer ${data.token}`);
      } else {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${data.token}`;
      }

      // Start or reset the token expiration watcher
      clearPendingLoginRedirect();
      startTokenExpirationWatcher(data.token);

      return config;
    }

    if (isDeletedAccountError(tokenResult)) {
      handleAccountDeletedSession({
        redirectPath: getLoginRedirectPath(),
        onBeforeClear: clearPendingLoginRedirect,
      });

      const deletedErr = new Error(ACCOUNT_DELETED_MESSAGE);
      deletedErr.code = ACCOUNT_DELETED_CODE;
      deletedErr.isAuthError = true;
      throw deletedErr;
    }

    if (tokenResult?.error?.code === "REFRESH_FAILED") {
      const transientErr = new Error(
        tokenResult.message || "Temporarily unable to verify session",
      );
      transientErr.code = "REFRESH_FAILED";
      throw transientErr;
    }

    // Stop watcher & clear auth state
    stopTokenExpirationWatcher();
    clearAuthStorage();

    // Redirect to relevant login page after brief pause
    scheduleLoginRedirect(1200);

    const authErr = new Error("No authentication token found");
    authErr.isAuthError = true;
    throw authErr;
  },
  (error) => {
    throw error;
  },
);

const isUserNotFoundPayload = (code, message) =>
  code === "USER_NOT_FOUND" ||
  (typeof message === "string" && message.toLowerCase().includes("user not found"));

const handleUserNotFoundSession = (warnMessage, toastMessage) => {
  console.warn(warnMessage);
  clearAuthStorage();
  stopTokenExpirationWatcher();
  toast.error(toastMessage, { id: "user-not-found-toast" });
  scheduleLoginRedirect(1000);
};

const NON_REFRESHABLE_CODES = new Set([
  "REFRESH_FAILED",
  "REFRESH_TOKEN_EXPIRED",
  "SESSION_REVOKED",
  "SESSION_INVALID",
  "PASSWORD_CHANGED",
  ACCOUNT_DELETED_CODE,
  RECRUITER_DELETED_CODE,
]);

PrivateApi.interceptors.response.use(
  (response) => {
    if (
      response?.data?.success === false &&
      isDeletedAccountPayload({
        code: response?.data?.code,
        message: response?.data?.message,
        status: response?.status,
      })
    ) {
      handleAccountDeletedSession({
        redirectPath: getLoginRedirectPath(),
        onBeforeClear: clearPendingLoginRedirect,
      });
      return response;
    }

    // Check if backend returns 200 OK with success: false and USER_NOT_FOUND
    if (
      response?.data?.success === false &&
      isUserNotFoundPayload(response?.data?.code, response?.data?.message)
    ) {
      handleUserNotFoundSession(
        "[PrivateApi] USER_NOT_FOUND in response data. Logging out...",
        "User session expired or user not found. Please log in again.",
      );
    }
    return response;
  },
  async (error) => {
    if (isRequestCanceled?.(error)) {
      throw error;
    }

    const originalConfig = error.config || {};
    const errCode = error.response?.data?.code;
    const errMsg = error.response?.data?.message || error?.message;

    // Immediately terminate session when backend reports account deletion
    if (isDeletedAccountError(error)) {
      handleAccountDeletedSession({
        redirectPath: getLoginRedirectPath(),
        onBeforeClear: clearPendingLoginRedirect,
      });
      throw error;
    }

    // Check for USER_NOT_FOUND in error response
    if (isUserNotFoundPayload(errCode, errMsg)) {
      handleUserNotFoundSession(
        "[PrivateApi] USER_NOT_FOUND error response. Logging out...",
        "User account not found or session invalid. Please log in again.",
      );
      throw error;
    }

    // Handle 401 Unauthorized - try to refresh token
    if (
      isAuthError(error) &&
      !originalConfig._retry &&
      !NON_REFRESHABLE_CODES.has(errCode)
    ) {
      originalConfig._retry = true;

      // Get fresh token (forceRefresh bypasses stale client clock checks; concurrency lock in getTokenForPrivateApi prevents duplicate calls)
      const refreshResult = await getTokenForPrivateApi({
        forceRefresh: true,
      });
      const { data: tokenData, success } = refreshResult;

      if (success && tokenData?.token) {
        if (originalConfig.headers?.set) {
          originalConfig.headers.set("Authorization", `Bearer ${tokenData.token}`);
        } else {
          originalConfig.headers = originalConfig.headers || {};
          originalConfig.headers.Authorization = `Bearer ${tokenData.token}`;
        }

        startTokenExpirationWatcher(tokenData.token);

        // Retry original request
        return PrivateApi(originalConfig);
      }

      if (isDeletedAccountError(refreshResult)) {
        handleAccountDeletedSession({
          redirectPath: getLoginRedirectPath(),
          onBeforeClear: clearPendingLoginRedirect,
        });
        throw error;
      }

      if (refreshResult?.error?.code === "REFRESH_FAILED") {
        throw error;
      }

      // Refresh failed - clean auth and redirect
      stopTokenExpirationWatcher();
      clearAuthStorage();
      toast.error("Your session has expired. Please log in again.", {
        id: "session-expired-toast",
      });

      scheduleLoginRedirect(1500);

      throw error;
    }

    if (isAuthError(error) && NON_REFRESHABLE_CODES.has(errCode)) {
      stopTokenExpirationWatcher();
      clearAuthStorage();
      toast.error("Your session has expired. Please log in again.", {
        id: "session-expired-toast",
      });
      scheduleLoginRedirect(100);
      throw error;
    }

    // Use global error handler for all other errors
    const isSkipToast =
      (isAuthError(error) && originalConfig._retry) ||
      Boolean(originalConfig.skipToast || originalConfig.suppressErrorToast);

    handleApiError(error, {
      showToast: !isSkipToast,
      logError: true,
    });

    throw error;
  },
);

export default PrivateApi;