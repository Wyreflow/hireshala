const BASE_API_URL = (import.meta.env.VITE_BASE_URL || "http://localhost:5000/api/v1").replace(/\/+$/, "");

const listeners = new Set();
let sharedEventSource = null;

const handleRemovedEvent = (event) => {
  try {
    const payload = JSON.parse(event.data);
    listeners.forEach((listener) => {
      try {
        listener(payload);
      } catch {
        // Ignore subscriber errors so other listeners continue receiving events.
      }
    });
  } catch {
    // Ignore malformed event payloads.
  }
};

const ensureConnected = () => {
  if (sharedEventSource || typeof EventSource === "undefined") return;
  try {
    sharedEventSource = new EventSource(`${BASE_API_URL}/jobs/events/stream`);
    sharedEventSource.addEventListener("opportunity-removed", handleRemovedEvent);
  } catch {
    sharedEventSource = null;
  }
};

const cleanupIfUnused = () => {
  if (listeners.size > 0 || !sharedEventSource) return;
  sharedEventSource.removeEventListener("opportunity-removed", handleRemovedEvent);
  sharedEventSource.close();
  sharedEventSource = null;
};

/**
 * Subscribe to real-time opportunity removal events (SSE) across student views.
 * Returns an unsubscribe cleanup callback.
 */
export const subscribeOpportunityRemoved = (callback) => {
  if (typeof callback !== "function") return () => {};
  listeners.add(callback);
  ensureConnected();

  return () => {
    listeners.delete(callback);
    cleanupIfUnused();
  };
};
