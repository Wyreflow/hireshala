import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  getRecentSecurityAlerts,
  getSecurityAlertStreamUrl,
} from "../../../../services/admin/securityMonitoringService";

const MAX_RECENT_ALERTS = 25;
const MAX_SEEN_IDS = 200;

export function useSecurityAlertsStream({ enabled = true, onAlert } = {}) {
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [alerts, setAlerts] = useState([]);
  const [streamError, setStreamError] = useState(null);

  const onAlertRef = useRef(onAlert);
  useEffect(() => {
    onAlertRef.current = onAlert;
  }, [onAlert]);

  const seenIdsRef = useRef(new Set());
  const seenQueueRef = useRef([]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    let cancelled = false;
    let source = null;
    let reconnectTimer = null;
    let retryCount = 0;

    const recordAlert = (alert, { notifyToast = false } = {}) => {
      if (!alert || !alert.alertId) return false;
      if (seenIdsRef.current.has(alert.alertId)) return false;

      seenIdsRef.current.add(alert.alertId);
      seenQueueRef.current.push(alert.alertId);
      if (seenQueueRef.current.length > MAX_SEEN_IDS) {
        const oldest = seenQueueRef.current.shift();
        if (oldest) seenIdsRef.current.delete(oldest);
      }

      setAlerts((prev) => [alert, ...prev].slice(0, MAX_RECENT_ALERTS));

      if (notifyToast) {
        const label = alert.title || alert.eventType || "Security Alert";
        if (alert.severity === "CRITICAL") {
          toast.error(`Critical Alert: ${label}`, { id: `sec-alert-${alert.alertId}` });
        } else if (alert.severity === "HIGH") {
          toast(`High Security Alert: ${label}`, {
            id: `sec-alert-${alert.alertId}`,
            icon: "⚠️",
          });
        }
      }

      return true;
    };

    const loadRecentCatchUp = async () => {
      const res = await getRecentSecurityAlerts({ limit: 15 });
      if (cancelled || !res.success) return;
      const recent = Array.isArray(res.data?.alerts) ? res.data.alerts : [];
      // Keep recent order newest-first without toast spam on initial mount
      for (let i = recent.length - 1; i >= 0; i -= 1) {
        recordAlert(recent[i], { notifyToast: false });
      }
    };

    const handleConnected = () => {
      if (cancelled) return;
      retryCount = 0;
      setConnectionStatus("connected");
      setStreamError(null);
    };

    const handleSecurityAlert = (event) => {
      if (cancelled || !event?.data) return;
      try {
        const parsed = JSON.parse(event.data);
        const added = recordAlert(parsed, { notifyToast: true });
        if (added) {
          onAlertRef.current?.(parsed);
        }
      } catch {
        // Ignore malformed SSE JSON payload cleanly
      }
    };

    const cleanupSource = () => {
      if (source) {
        if (typeof source.removeEventListener === "function") {
          source.removeEventListener("connected", handleConnected);
          source.removeEventListener("security-alert", handleSecurityAlert);
          source.removeEventListener("error", handleError);
        }
        source.close();
        source = null;
      }
    };

    const connectStream = () => {
      if (cancelled || typeof EventSource === "undefined") {
        setConnectionStatus("disconnected");
        return;
      }
      cleanupSource();
      setConnectionStatus(retryCount > 0 ? "reconnecting" : "connecting");

      const nextSource = new EventSource(getSecurityAlertStreamUrl(), {
        withCredentials: true,
      });
      nextSource.addEventListener("connected", handleConnected);
      nextSource.addEventListener("security-alert", handleSecurityAlert);
      nextSource.addEventListener("error", handleError);
      source = nextSource;
    };

    function handleError() {
      if (cancelled) return;
      // EventSource.CLOSED === 2
      if (source && source.readyState === 2) {
        cleanupSource();
        setConnectionStatus("reconnecting");
        setStreamError("Live alert connection lost. Reconnecting...");
        const delayMs = Math.min(30000, 3000 * 2 ** Math.min(retryCount, 3));
        retryCount += 1;
        reconnectTimer = setTimeout(connectStream, delayMs);
      } else {
        setConnectionStatus("reconnecting");
      }
    }

    void loadRecentCatchUp();
    connectStream();

    return () => {
      cancelled = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      cleanupSource();
    };
  }, [enabled]);

  return {
    connectionStatus: enabled ? connectionStatus : "disconnected",
    alerts,
    streamError: enabled ? streamError : null,
  };
}
