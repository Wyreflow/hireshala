import ApiResponseMessage from "./apiResponseMessage";
import { tokenStorage } from "./tokenStorage";
import { clearAuthStorage } from "./storageHelper";
import API from "../api";
import toast from "react-hot-toast";
import { HttpStatusCode } from "axios";
import {
  ACCOUNT_DELETED_CODE,
  ACCOUNT_DELETED_MESSAGE,
  isDeletedAccountError,
  persistAccountDeletedNotice,
} from "../session/accountDeletionHandler";

const isValidToken = (token) => {
  if (typeof token !== "string") {
    return false;
  }
  const jwtPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  return jwtPattern.test(token) && token.length < 10000;
};

let refreshPromise = null;
let authMePromise = null;

export const ensureVerifiedAuthUser = async ({ onTransientError } = {}) => {
  const existing = tokenStorage.getVerifiedUser();
  if (existing && (existing.role || existing.userRole || existing.type)) {
    return existing;
  }

  let token = tokenStorage.getToken();
  if (!token) {
    return null;
  }

  if (!authMePromise) {
    authMePromise = (async () => {
      const fetchMe = async (activeToken) => {
        const response = await API.get("/auth/me", {
          headers: { Authorization: `Bearer ${activeToken}` },
          withCredentials: true,
          suppressErrorToast: true,
        });
        return (
          response.data?.data?.user ||
          response.data?.data ||
          response.data?.user ||
          null
        );
      };

      try {
        let user;
        try {
          user = await fetchMe(token);
        } catch (err) {
          const status = err?.response?.status;
          const code = err?.response?.data?.code;
          if (status === 401 && (!code || code === "ACCESS_TOKEN_EXPIRED")) {
            const refreshed = await refreshAccessTokenFromCookie();
            if (refreshed?.success && refreshed?.data?.token) {
              token = refreshed.data.token;
              user = await fetchMe(token);
            } else {
              return {
                user: null,
                transient: refreshed?.error?.code === "REFRESH_FAILED",
              };
            }
          } else {
            return {
              user: null,
              transient: !err?.response || status >= 500,
            };
          }
        }

        if (
          user &&
          typeof user === "object" &&
          (user.role || user.userRole || user.type)
        ) {
          tokenStorage.setVerifiedUser(user);
          return { user: tokenStorage.getVerifiedUser(), transient: false };
        }
        return { user: null, transient: false };
      } catch (err) {
        const status = err?.response?.status;
        return {
          user: null,
          transient: !err?.response || status >= 500,
        };
      } finally {
        authMePromise = null;
      }
    })();
  }

  const result = await authMePromise;
  if (!result.user && result.transient) {
    onTransientError?.();
  }
  return result.user;
};

/**
 * Check if token was marked as expired in previous session and show reactivation toast
 * This is called once after a successful token refresh following expiration
 */
function checkAndShowReactivationToast() {
  try {
    const wasExpired = sessionStorage.getItem("tokenExpiredFlag");
    if (wasExpired === "true") {
      sessionStorage.removeItem("tokenExpiredFlag");

      toast.success("Session reactivated", {
        id: "token-reactivated-toast",
        duration: 4000,
        position: "top-right",
      });

      console.log("[TokenRefresh] Token reactivated after previous expiration");
    }
  } catch (err) {
    console.warn("[TokenRefresh] Failed to check/clear expired flag:", err);
  }
}

/**
 * Clear the token expired flag (called on logout or token removal)
 */
export function clearTokenExpiredFlag() {
  try {
    sessionStorage.removeItem("tokenExpiredFlag");
  } catch (err) {
    console.warn("[TokenRefresh] Failed to clear expired flag:", err);
  }
}

export const hasStoredSessionHint = () => {
  try {
    return Boolean(
      localStorage.getItem("user") ||
        localStorage.getItem("userRole") ||
        localStorage.getItem("role")
    );
  } catch {
    return false;
  }
};

const DEFAULT_HYDRATION_RETRY_DELAYS_MS = [800, 1500];

const waitMs = (ms) =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

const isDeadRefreshError = (refreshErr) => {
  const errorCode = refreshErr?.response?.data?.code;
  return (
    errorCode === "REFRESH_TOKEN_INVALID" ||
    errorCode === "REFRESH_TOKEN_EXPIRED" ||
    errorCode === "REFRESH_TOKEN_MISSING" ||
    errorCode === "SESSION_ID_MISSING" ||
    errorCode === "SESSION_NOT_FOUND" ||
    errorCode === "SESSION_INVALID" ||
    errorCode === "SESSION_INACTIVE" ||
    errorCode === "SESSION_EXPIRED" ||
    errorCode === "USER_NOT_FOUND" ||
    refreshErr?.response?.status === 401 ||
    refreshErr?.response?.status === 403 ||
    refreshErr?.response?.status === 404
  );
};

const isTransientRefreshError = (refreshErr) =>
  !isDeadRefreshError(refreshErr) &&
  !isDeletedAccountError(refreshErr) &&
  (!refreshErr?.response || refreshErr.response.status >= 500);

const requestTokenRefresh = async () => {
  try {
    return await API.post(
      "/auth/refresh-token",
      {},
      {
        withCredentials: true,
        suppressErrorToast: true,
        timeout: 10000,
      },
    );
  } catch (postErr) {
    const status = postErr.response?.status;
    const hasStructuredCode = Boolean(postErr.response?.data?.code);
    if (status === 405 || (status === 404 && !hasStructuredCode)) {
      return await API.get("/auth/refresh-token", {
        withCredentials: true,
        suppressErrorToast: true,
        timeout: 10000,
      });
    }
    throw postErr;
  }
};

const refreshAccessTokenFromCookie = async ({ retryDelaysMs = [] } = {}) => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      let response;
      for (let attempt = 0; ; attempt += 1) {
        try {
          response = await requestTokenRefresh();
          break;
        } catch (refreshErr) {
          if (
            attempt < retryDelaysMs.length &&
            isTransientRefreshError(refreshErr)
          ) {
            await waitMs(retryDelaysMs[attempt]);
            continue;
          }
          throw refreshErr;
        }
      }

      const newToken =
        response.data?.data?.accessToken ||
        response.data?.accessToken ||
        response.data?.token ||
        response.data?.data?.token;

      if (!isValidToken(newToken)) {
        clearAuthStorage();
        return ApiResponseMessage.err({
          status: HttpStatusCode.Unauthorized,
          message: "Invalid Token received from server",
          response: { data: { code: "INVALID_TOKEN" } },
        });
      }

      tokenStorage.setToken(newToken);
      checkAndShowReactivationToast();

      return ApiResponseMessage.success({ token: newToken });
    } catch (refreshErr) {
      console.error("Token refresh error:", refreshErr.response?.data || refreshErr.message);
      if (isDeletedAccountError(refreshErr)) {
        clearTokenExpiredFlag();
        tokenStorage.removeToken();
        clearAuthStorage();
        persistAccountDeletedNotice(ACCOUNT_DELETED_MESSAGE);
        toast.error(ACCOUNT_DELETED_MESSAGE, {
          id: "account-deleted-toast",
          duration: 6000,
        });
        return ApiResponseMessage.err({
          status: HttpStatusCode.Forbidden,
          message: ACCOUNT_DELETED_MESSAGE,
          response: {
            status: HttpStatusCode.Forbidden,
            data: {
              code: ACCOUNT_DELETED_CODE,
              message: ACCOUNT_DELETED_MESSAGE,
            },
          },
        });
      }

      if (isDeadRefreshError(refreshErr)) {
        clearTokenExpiredFlag();
        tokenStorage.removeToken();
        clearAuthStorage();
        toast.error("Your session has expired. Please log in again.", {
          id: "session-expired-toast",
        });
        return ApiResponseMessage.err({
          status: HttpStatusCode.Unauthorized,
          message: "Session expired",
          response: {
            data: {
              code: "REFRESH_TOKEN_EXPIRED",
            },
          },
        });
      }

      return ApiResponseMessage.err({
        status: refreshErr.response?.status || HttpStatusCode.ServiceUnavailable,
        message: "Failed to refresh token",
        response: { data: { code: "REFRESH_FAILED" } },
      });
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

export const hydrateSessionFromCookie = async ({
  retryDelaysMs = DEFAULT_HYDRATION_RETRY_DELAYS_MS,
} = {}) => {
  const token = tokenStorage.getToken();
  if (token) {
    const { valid, expired } = tokenStorage.getPayload(token);
    if (valid && !expired) {
      await ensureVerifiedAuthUser();
      return ApiResponseMessage.success({ token });
    }
  }
  if (!hasStoredSessionHint()) {
    return ApiResponseMessage.err({
      status: HttpStatusCode.Unauthorized,
      message: "No authentication token found",
      response: { data: { code: "NO_TOKEN" } },
    });
  }
  const refreshed = await refreshAccessTokenFromCookie({ retryDelaysMs });
  if (refreshed?.success) {
    await ensureVerifiedAuthUser();
  }
  return refreshed;
};

/**
 * Robust token getter and silent refresh handler
 * - Validates in-memory access token
 * - If missing in memory on reload, silently refreshes from HttpOnly cookie
 * - If valid and unexpired, returns it immediately
 * - If expired, triggers a single unified refresh request (with mutual exclusion)
 */
async function getTokenForPrivateApi({ forceRefresh = false } = {}) {
  try {
    const token = tokenStorage.getToken();
    if (!token) {
      if (hasStoredSessionHint()) {
        return await refreshAccessTokenFromCookie();
      }
      clearAuthStorage();
      return ApiResponseMessage.err({
        status: HttpStatusCode.Unauthorized,
        message: "No authentication token found",
        response: { data: { code: "NO_TOKEN" } },
      });
    }

    const { valid, expired } = tokenStorage.getPayload(token);

    // Check if token was marked as expired in a previous session
    const wasExpiredBefore =
      sessionStorage.getItem("tokenExpiredFlag") === "true";

    if (!forceRefresh && valid && !expired && !wasExpiredBefore) {
      // Token is valid and fresh
      return ApiResponseMessage.success({ token });
    }

    if (valid && (forceRefresh || expired || wasExpiredBefore)) {
      return await refreshAccessTokenFromCookie();
    }

    // Completely malformed or non-JWT token
    clearAuthStorage();
    return ApiResponseMessage.err({
      status: HttpStatusCode.Unauthorized,
      message: "Invalid Token",
      response: { data: { code: "INVALID_TOKEN" } },
    });
  } catch (err) {
    clearAuthStorage();
    return ApiResponseMessage.err(err);
  }
}

export default getTokenForPrivateApi;
