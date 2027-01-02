import { useState, useEffect } from "react";
import { getPublicProgramPricing } from "../services/programPricing.service";

/**
 * How often an open page asks the server for the latest prices. Prices are edited
 * by an admin at any time, so a page that stays open must not keep showing an old one.
 */
export const PRICING_REFRESH_MS = 30_000;

const CHANNEL_NAME = "hireshala-program-pricing";

let cachedPrograms = null;
let fetchPromise = null;
let stopLiveRefreshFn = null;
const listeners = new Set();

const notifyListeners = () => {
  listeners.forEach((listener) => listener(cachedPrograms));
};

export const fetchProgramPricingData = async (forceRefresh = false) => {
  if (cachedPrograms && !forceRefresh) {
    return cachedPrograms;
  }

  if (fetchPromise && !forceRefresh) {
    return fetchPromise;
  }

  fetchPromise = (async () => {
    try {
      const records = await getPublicProgramPricing();
      const programMap = {};

      if (Array.isArray(records)) {
        records.forEach((rec) => {
          if (rec?.key) {
            programMap[rec.key] = rec;
          }
        });
      }

      // Only wake the pages up when something really changed.
      const changed = JSON.stringify(programMap) !== JSON.stringify(cachedPrograms);
      cachedPrograms = programMap;
      if (changed) notifyListeners();
      return programMap;
    } catch (err) {
      console.error("Failed to load program pricing:", err);
      return cachedPrograms || {};
    } finally {
      fetchPromise = null;
    }
  })();

  return fetchPromise;
};

/**
 * Calls `onUpdate` whenever fresh prices may be available: on a timer while the tab is
 * visible, when the tab is opened again, and when an admin in another tab announces a
 * change. Returns a function that stops all of it.
 */
export const subscribeToPricingUpdates = (onUpdate) => {
  const updateWhenVisible = () => {
    if (document.visibilityState === "visible") onUpdate();
  };

  const timer = setInterval(updateWhenVisible, PRICING_REFRESH_MS);
  window.addEventListener("focus", updateWhenVisible);
  document.addEventListener("visibilitychange", updateWhenVisible);

  let channel = null;
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = () => onUpdate();
  }

  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", updateWhenVisible);
    document.removeEventListener("visibilitychange", updateWhenVisible);
    channel?.close();
  };
};

// One shared subscription for every page that shows program prices.
const startLiveRefresh = () => {
  if (stopLiveRefreshFn) return;
  stopLiveRefreshFn = subscribeToPricingUpdates(() => void fetchProgramPricingData(true));
};

const stopLiveRefresh = () => {
  stopLiveRefreshFn?.();
  stopLiveRefreshFn = null;
};

/**
 * Called by the admin screen after a price is saved: refreshes this tab at once
 * and tells every other open tab of the site to do the same.
 */
export const announceProgramPricingChange = () => {
  void fetchProgramPricingData(true);

  if (typeof BroadcastChannel === "undefined") return;

  const announcer = new BroadcastChannel(CHANNEL_NAME);
  announcer.postMessage("pricing-changed");
  announcer.close();
};

export default function useProgramPricing() {
  const [programs, setPrograms] = useState(() => cachedPrograms || {});
  const [loading, setLoading] = useState(!cachedPrograms);

  useEffect(() => {
    let isMounted = true;

    const handleUpdate = (updated) => {
      if (isMounted) {
        setPrograms(updated || {});
      }
    };

    listeners.add(handleUpdate);
    if (listeners.size === 1) startLiveRefresh();

    void fetchProgramPricingData().then((data) => {
      if (isMounted) {
        setPrograms(data || {});
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      listeners.delete(handleUpdate);
      if (listeners.size === 0) stopLiveRefresh();
    };
  }, []);

  const internshipProgram = programs["INTERNSHIP_PROGRAM"] || null;
  const corporateLaunchpad = programs["CAREER_LAUNCHPAD"] || null;
  const careerSupport = programs["CAREER_GUIDANCE"] || null;
  const premiumOpportunity = programs["PREMIUM_OPPORTUNITY"] || null;
  const freeJobPost = programs["FREE_JOB_POST"] || null;
  const paidJobPost = programs["JOB_POSTING"] || programs["PAID_JOB_POST"] || null;
  const adminNoticeBoard = programs["ADMIN_NOTICE_BOARD"] || null;
  const topAnnouncementStrip = programs["TOP_ANNOUNCEMENT_STRIP"] || null;

  return {
    programs,
    internshipProgram,
    corporateLaunchpad,
    careerSupport,
    premiumOpportunity,
    freeJobPost,
    paidJobPost,
    adminNoticeBoard,
    topAnnouncementStrip,
    loading,
    refresh: () => fetchProgramPricingData(true),
  };
}
