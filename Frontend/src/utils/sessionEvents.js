import toast from "react-hot-toast";
import { clearAuthStorage } from "./helper/storageHelper";
import { stopTokenExpirationWatcher } from "./session/tokenExpirationHandler";
import { resolveApiBaseUrl } from "./apiBaseUrl";
import {
  ACCOUNT_DELETED_CODE,
  handleAccountDeletedSession,
} from "./session/accountDeletionHandler";

const BASE_API_URL = resolveApiBaseUrl();

let activeSource = null;
let activeToken = null;
let activeRevokedHandler = null;
let activeErrorHandler = null;
let subscriberCount = 0;

const closeActiveSource = () => {
  if (activeSource) {
    if (typeof activeSource.removeEventListener === "function") {
      if (activeRevokedHandler) {
        activeSource.removeEventListener("session-revoked", activeRevokedHandler);
      }
      if (activeErrorHandler) {
        activeSource.removeEventListener("error", activeErrorHandler);
      }
    }
    activeSource.close();
    activeSource = null;
    activeToken = null;
    activeRevokedHandler = null;
    activeErrorHandler = null;
  }
};

/**
 * Subscribe the current authenticated tab to real-time session revocation events.
 * Returns an unsubscribe cleanup function.
 */
export const subscribeSessionRevocation = (token, redirectTo = "/candidate-login") => {
  if (!token || typeof EventSource === "undefined") {
    return () => {};
  }

  subscriberCount += 1;

  if (!activeSource || activeToken !== token) {
    closeActiveSource();
    activeToken = token;
    const url = `${BASE_API_URL}/auth/session-events`;
    const source = new EventSource(url, { withCredentials: true });

    const handleSessionRevoked = (event) => {
      let reason = "";
      if (event?.data) {
        try {
          const parsed = JSON.parse(event.data);
          reason = parsed?.reason || "";
        } catch {
          // Ignore malformed event payloads and fall back to default revocation handling
        }
      }

      if (reason === ACCOUNT_DELETED_CODE) {
        handleAccountDeletedSession({
          redirectPath: redirectTo,
          onBeforeClear: closeActiveSource,
        });
        return;
      }

      closeActiveSource();
      stopTokenExpirationWatcher();
      clearAuthStorage();
      toast.error("Your password was changed. Please log in again.", {
        id: "session-revoked-toast",
      });
      if (typeof window !== "undefined") {
        window.location.replace(redirectTo);
      }
    };

    const handleError = () => {
      if (source.readyState === EventSource.CLOSED) {
        closeActiveSource();
      }
    };

    source.addEventListener("session-revoked", handleSessionRevoked);
    source.addEventListener("error", handleError);

    activeSource = source;
    activeRevokedHandler = handleSessionRevoked;
    activeErrorHandler = handleError;
  }

  return () => {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0) {
      closeActiveSource();
    }
  };
};
