import ApiResponseMessage from "./apiResponseMessage";
import { tokenStorage } from "./tokenStorage";
import { clearAuthStorage } from "./storageHelper";
import API from "../api";
import toast from "react-hot-toast";
import { HttpStatusCode } from "axios";

const isValidToken = (token) => {
  if (typeof token !== "string") {
    return false;
  }
  const jwtPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  return jwtPattern.test(token) && token.length < 10000;
};

let refreshPromise = null;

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

/**
 * Robust token getter and silent refresh handler
 * - Validates local access token
 * - If valid and unexpired, returns it immediately
 * - If expired, triggers a single unified refresh request (with mutual exclusion)
 * - Supports both POST and GET endpoints for /auth/refresh-token
 * - Gracefully parses multiple standard token response formats
 * - Safely cleans all auth storage on unrecoverable session expiry
 */
async function getTokenForPrivateApi({ forceRefresh = false } = {}) {
  try {
    const token = tokenStorage.getToken();
    if (!token) {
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
      // Concurrency lock: if a refresh is already underway, wait for it
      if (refreshPromise) {
        return refreshPromise;
      }

      refreshPromise = (async () => {
        try {
          let response;
          try {
            // Attempt standard POST refresh
            response = await API.post(
              "/auth/refresh-token",
              {},
              {
                withCredentials: true,
                suppressErrorToast: true,
              },
            );
          } catch (postErr) {
            // Fallback to GET if backend only exposes GET /auth/refresh-token
            if (postErr.response?.status === 404 || postErr.response?.status === 405) {
              response = await API.get("/auth/refresh-token", {
                withCredentials: true,
                suppressErrorToast: true,
              });
            } else {
              throw postErr;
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

          // Update token in storage
          tokenStorage.setToken(newToken);

          // Show session reactivated toast if returning from previous expiry
          checkAndShowReactivationToast();

          return ApiResponseMessage.success({ token: newToken });
        } catch (refreshErr) {
          console.error("Token refresh error:", refreshErr.response?.data || refreshErr.message);

          // Clear the expired flag
          clearTokenExpiredFlag();

          // Full auth cleanup on refresh failure
          clearAuthStorage();

          const errorCode = refreshErr.response?.data?.code;
          const isRefreshTokenDead =
            errorCode === "REFRESH_TOKEN_INVALID" ||
            errorCode === "REFRESH_TOKEN_EXPIRED" ||
            errorCode === "REFRESH_TOKEN_MISSING" ||
            errorCode === "SESSION_NOT_FOUND" ||
            errorCode === "SESSION_INVALID" ||
            errorCode === "SESSION_INACTIVE" ||
            errorCode === "SESSION_EXPIRED" ||
            refreshErr.response?.status === 401 ||
            refreshErr.response?.status === 403;

          if (isRefreshTokenDead) {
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
            status: HttpStatusCode.Unauthorized,
            message: "Failed to refresh token",
            response: { data: { code: "REFRESH_FAILED" } },
          });
        } finally {
          refreshPromise = null;
        }
      })();

      return refreshPromise;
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
