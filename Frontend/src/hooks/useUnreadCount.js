import { useState, useEffect, useCallback } from "react";
import { useAbortableRequest } from "./useAbortableRequest";

/**
 * Custom hook to manage unread notification count with live event sync
 * @param {Function} fetchUnreadApiFn - API service function to fetch unread count
 * @returns {number} unreadCount
 */
export function useUnreadNotificationCount(fetchUnreadApiFn) {
  const [unreadCount, setUnreadCount] = useState(0);
  const { start, abort } = useAbortableRequest();

  const fetchUnread = useCallback(async () => {
    if (typeof fetchUnreadApiFn !== "function") return;
    const req = start();

    try {
      const res = await fetchUnreadApiFn({ signal: req.signal });
      if (!req.isCurrent()) return;
      if (res?.success) {
        const payload = res.data?.data || res.data || {};
        const rawCount = payload.count ?? payload.unreadCount ?? 0;
        setUnreadCount(Number(rawCount));
      }
    } catch (err) {
      if (req.shouldIgnoreError(err)) return;
      console.error("Failed to fetch unread notification count:", err);
    }
  }, [fetchUnreadApiFn, start]);

  useEffect(() => {
    void (async () => {
      await fetchUnread();
    })();

    const handleUpdate = () => {
      fetchUnread();
    };

    window.addEventListener("notification-updated", handleUpdate);
    return () => {
      abort();
      window.removeEventListener("notification-updated", handleUpdate);
    };
  }, [fetchUnread, abort]);

  return unreadCount;
}
