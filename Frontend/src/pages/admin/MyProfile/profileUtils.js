import { safeSetStoredUser } from "../../../utils/helper/storageHelper";

export const ADMIN_PROFILE_UPDATED_EVENT = "admin-profile-updated";

export const getStoredProfileUser = () => {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem("user");
    const user = JSON.parse(raw || "null");
    return user && typeof user === "object" ? user : {};
  } catch {
    return {};
  }
};

export const persistProfileUser = (updates = {}) => {
  const current = getStoredProfileUser();
  const merged = { ...current, ...updates };
  safeSetStoredUser(merged);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ADMIN_PROFILE_UPDATED_EVENT, { detail: merged }));
  }
  return merged;
};

const getLocalDayStart = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export const formatLastLogin = (lastLogin, lastLoginIp, now = new Date()) => {
  if (!lastLogin) return "Not recorded";
  const parsed = new Date(lastLogin);
  if (Number.isNaN(parsed.getTime())) return "Not recorded";

  const timeLabel = parsed.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const todayStart = getLocalDayStart(now);
  const parsedDayStart = getLocalDayStart(parsed);
  const oneDayMs = 24 * 60 * 60 * 1000;

  let datePrefix;
  if (parsedDayStart === todayStart) {
    datePrefix = "Today";
  } else if (parsedDayStart === todayStart - oneDayMs) {
    datePrefix = "Yesterday";
  } else {
    datePrefix = parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  const cleanIp = typeof lastLoginIp === "string" ? lastLoginIp.trim() : "";
  const ipSuffix =
    cleanIp && cleanIp.toLowerCase() !== "unknown" ? ` from ${cleanIp}` : "";
  return `${datePrefix}, ${timeLabel}${ipSuffix}`;
};
