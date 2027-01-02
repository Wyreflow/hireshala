const CHUNK_RELOAD_STORAGE_KEY = "hireshala:chunk_reload_at";
const CHUNK_RELOAD_COOLDOWN_MS = 15000;

const CHUNK_ERROR_PATTERNS = [
  "chunkloaderror",
  "failed to fetch dynamically imported module",
  "importing a module script failed",
  "error loading dynamically imported module",
  "unable to preload css",
];

export const isChunkLoadError = (error) => {
  if (!error) return false;
  const name = String(error.name || "").toLowerCase();
  const message = String(error.message || error || "").toLowerCase();
  return CHUNK_ERROR_PATTERNS.some(
    (pattern) => name.includes(pattern) || message.includes(pattern),
  );
};

export const attemptChunkRecoveryReload = () => {
  if (typeof window === "undefined") return false;
  try {
    const now = Date.now();
    const lastAttempt = Number(
      window.sessionStorage?.getItem(CHUNK_RELOAD_STORAGE_KEY) || 0,
    );
    if (Number.isFinite(lastAttempt) && now - lastAttempt < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage?.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    window.location?.reload?.();
    return true;
  } catch {
    return false;
  }
};

export const registerChunkErrorRecovery = () => {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return () => {};
  }
  const onPreloadError = (event) => {
    if (attemptChunkRecoveryReload()) {
      event?.preventDefault?.();
    }
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  return () => {
    window.removeEventListener("vite:preloadError", onPreloadError);
  };
};
