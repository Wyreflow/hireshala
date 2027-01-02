import { useEffect, useRef } from "react";

/**
 * Triggers a silent sync callback on interval (when the tab is visible),
 * window focus, and document visibilitychange so views stay fresh without page reload.
 */
export function useAutoSync(callback, { enabled = true, intervalMs = 30000 } = {}) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;

    const triggerIfVisible = () => {
      if (
        typeof document === "undefined" ||
        document.visibilityState === "visible"
      ) {
        callbackRef.current?.();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        callbackRef.current?.();
      }
    };

    window.addEventListener("focus", triggerIfVisible);
    document.addEventListener("visibilitychange", onVisibilityChange);
    const timer = window.setInterval(triggerIfVisible, intervalMs);

    return () => {
      window.removeEventListener("focus", triggerIfVisible);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.clearInterval(timer);
    };
  }, [enabled, intervalMs]);
}

export default useAutoSync;
