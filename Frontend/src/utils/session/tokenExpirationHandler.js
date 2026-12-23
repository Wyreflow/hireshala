import toast from "react-hot-toast";
import { jwtDecode } from "jwt-decode";

/**
 * Global Token Expiration Handler
 * 
 * Manages a single global timer that watches the current access token and shows a warning
 * when the token has 13 minutes (780 seconds) remaining until expiration.
 * 
 * Key Features:
 * - Only one timer runs at a time (no duplicate timers)
 * - Recognizes when the same token is already being watched
 * - Automatically resets when a new/fresh token is received
 * - Handles malformed/invalid JWT gracefully
 * - Shows warning only once per token session
 * - Cleans up on logout
 */

// ============================================================================
// State Management
// ============================================================================

// The token currently being watched
let currentWatchedToken = null;

// Timer ID for the expiration warning
let expirationWarningTimeoutId = null;

// Toast ID to prevent duplicate toasts
let activeExpirationToastId = null;

// Configuration
const TOKEN_WARNING_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes in milliseconds (show warning only when 2 min or less remaining)
const MAX_TIMEOUT_MS = 2_147_483_647; // Max 32-bit signed int delay supported by setTimeout (~24.8 days)
const PERSISTENT_STUDENT_ROLES = new Set(["student", "candidate"]);

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Safely decode a JWT and extract the exp claim and role
 * @param {string} token - The JWT token
 * @returns {Object} { expirationTime: number | null, role: string, error: string | null }
 */
function decodeTokenExpiration(token) {
  try {
    if (!token || typeof token !== "string") {
      return { expirationTime: null, role: "", error: "Token is not a valid string" };
    }

    const decoded = jwtDecode(token);
    const role = String(
      decoded?.role || decoded?.userRole || decoded?.type || "",
    ).toLowerCase();

    // Check if exp claim exists
    if (!decoded.exp || typeof decoded.exp !== "number") {
      return { expirationTime: null, role, error: "Token does not have exp claim" };
    }

    // Convert exp (seconds) to milliseconds
    const expirationTime = decoded.exp * 1000;

    return { expirationTime, role, error: null };
  } catch (error) {
    console.warn("[TokenExpirationHandler] Failed to decode token:", error.message);
    return { expirationTime: null, role: "", error: error.message };
  }
}

/**
 * Calculate how many milliseconds remain until token expiration
 * @param {number} expirationTime - Token expiration timestamp in milliseconds
 * @returns {number} Milliseconds remaining (can be negative if expired)
 */
function calculateTimeRemaining(expirationTime) {
  return expirationTime - Date.now();
}

/**
 * Clear the current expiration warning timer
 */
function clearExpirationTimer() {
  if (expirationWarningTimeoutId !== null) {
    clearTimeout(expirationWarningTimeoutId);
    expirationWarningTimeoutId = null;
    console.log("[TokenExpirationHandler] Cleared expiration warning timer");
  }
}

/**
 * Dismiss the active expiration toast
 */
function dismissExpirationToast() {
  if (activeExpirationToastId !== null) {
    toast.dismiss(activeExpirationToastId);
    activeExpirationToastId = null;
    console.log("[TokenExpirationHandler] Dismissed expiration warning toast");
  }
}

/**
 * Show the session expiration warning to the user
 */
function showExpirationWarning() {
  console.log("[TokenExpirationHandler] Token expired or near expiration");
  
  // Set flag in sessionStorage so we can detect this on reload
  try {
    sessionStorage.setItem("tokenExpiredFlag", "true");
  } catch (err) {
    console.warn("[TokenExpirationHandler] Failed to set expired flag:", err);
  }
  
  // Silent handling — no intrusive "token expired" toast popup is shown to the user.
  // Silent refresh / redirect on private API handles actual expiry gracefully.
}

/**
 * Schedule the expiration warning based on token expiration time
 * @param {number} expirationTime - Token expiration timestamp in milliseconds
 */
function scheduleExpirationWarning(expirationTime) {
  // Clear any existing timer
  clearExpirationTimer();

  const timeRemaining = calculateTimeRemaining(expirationTime);

  if (timeRemaining <= 0) {
    // Token is already expired - don't show "about to expire" warning
    // Let the existing auth/refresh flow handle it
    console.log("[TokenExpirationHandler] Token is already expired");
    return;
  }

  if (timeRemaining <= TOKEN_WARNING_THRESHOLD_MS) {
    // Token is within warning window (2 minutes or less) - show warning immediately
    console.log(
      `[TokenExpirationHandler] Token has ${Math.round(timeRemaining / 1000)} seconds remaining - showing warning immediately`,
    );
    showExpirationWarning();
  } else {
    // Token has more than 2 minutes - schedule warning for when it enters the warning window
    const delayUntilWarning = timeRemaining - TOKEN_WARNING_THRESHOLD_MS;

    // Avoid 32-bit signed timer overflow in browsers where delays > 24.8 days fire immediately
    if (delayUntilWarning > MAX_TIMEOUT_MS) {
      return;
    }

    console.log(
      `[TokenExpirationHandler] Token has ${Math.round(timeRemaining / 1000)} seconds remaining - scheduling warning in ${Math.round(delayUntilWarning / 1000)} seconds`,
    );

    expirationWarningTimeoutId = setTimeout(() => {
      showExpirationWarning();
    }, delayUntilWarning);
  }
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Start or reset the token expiration watcher
 * If the same token is already being watched, this is a no-op
 * If a different token is provided, the old watcher is cancelled and a new one is started
 * 
 * @param {string} token - The JWT access token
 */
export function startTokenExpirationWatcher(token) {
  // Validate token exists
  if (!token || typeof token !== "string") {
    console.warn("[TokenExpirationHandler] startTokenExpirationWatcher called with invalid token");
    return;
  }

  // Optimization: If the same token is already being watched, skip
  if (currentWatchedToken === token) {
    console.log("[TokenExpirationHandler] Same token already being watched - skipping");
    return;
  }

  // New token detected - reset the old watcher
  console.log("[TokenExpirationHandler] New token detected - resetting watcher");
  resetTokenExpirationWatcher(token);
}

/**
 * Reset the token expiration watcher with a new token
 * Clears the old timer/warning and schedules a new one
 * 
 * @param {string} token - The new JWT access token
 */
export function resetTokenExpirationWatcher(token) {
  // Clear existing timer and toast
  clearExpirationTimer();
  dismissExpirationToast();

  // Update the watched token
  currentWatchedToken = token;

  // Decode and validate the new token
  const { expirationTime, role, error } = decodeTokenExpiration(token);

  if (PERSISTENT_STUDENT_ROLES.has(role)) {
    try {
      sessionStorage.removeItem("tokenExpiredFlag");
    } catch {
      // Ignore storage cleanup errors
    }
    return;
  }

  if (error) {
    console.warn("[TokenExpirationHandler] Could not decode token expiration:", error);
    currentWatchedToken = null;
    return;
  }

  // Schedule the warning based on the new token's expiration
  scheduleExpirationWarning(expirationTime);
}

/**
 * Stop the token expiration watcher
 * Called during logout or when the session ends
 */
export function stopTokenExpirationWatcher() {
  console.log("[TokenExpirationHandler] Stopping token expiration watcher");

  currentWatchedToken = null;
  clearExpirationTimer();
  dismissExpirationToast();
}

/**
 * Get the current state for debugging
 * @returns {Object} Current state information
 */
export function getExpirationHandlerState() {
  return {
    isWatching: currentWatchedToken !== null,
    timerActive: expirationWarningTimeoutId !== null,
    toastActive: activeExpirationToastId !== null,
    watchedTokenExists: !!currentWatchedToken,
  };
}

// ============================================================================
// Default Export
// ============================================================================

export const tokenExpirationHandler = {
  start: startTokenExpirationWatcher,
  reset: resetTokenExpirationWatcher,
  stop: stopTokenExpirationWatcher,
  getState: getExpirationHandlerState,
};

export default tokenExpirationHandler;
