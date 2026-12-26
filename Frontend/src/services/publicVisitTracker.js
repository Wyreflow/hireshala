import API from "../utils/api";
import { tokenStorage } from "../utils/helper/tokenStorage";

const DEDUP_WINDOW_MS = 1500;
let lastTrackedVisit = { path: "", timestamp: 0 };

const hasActivePortalSession = () => {
  if (tokenStorage.getToken() || tokenStorage.getVerifiedUser()) {
    return true;
  }
  try {
    return Boolean(localStorage.getItem("user") || localStorage.getItem("role"));
  } catch {
    return false;
  }
};

export const resetPublicVisitTrackerForTests = () => {
  lastTrackedVisit = { path: "", timestamp: 0 };
};

export const trackPreLoginPublicVisit = (pathname) => {
  if (hasActivePortalSession()) return;

  const now = Date.now();
  if (
    lastTrackedVisit.path === pathname &&
    now - lastTrackedVisit.timestamp < DEDUP_WINDOW_MS
  ) {
    return;
  }

  lastTrackedVisit = { path: pathname, timestamp: now };
  API.post(
    "/analytics/public-visit",
    { path: pathname },
    { suppressErrorToast: true }
  ).catch(() => {});
};
