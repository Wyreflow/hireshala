import { useEffect } from "react";
import { subscribeOpportunityRemoved } from "../utils/opportunityEvents";

export function useVisibilityOpportunitySync(onRefresh) {
  useEffect(() => {
    onRefresh();

    const unsubscribe = subscribeOpportunityRemoved(() => {
      void onRefresh({ silent: true });
    });

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void onRefresh({ silent: true });
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      unsubscribe();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [onRefresh]);
}
