import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import axios from "axios";
import toast from "react-hot-toast";

import {
  handleApiError,
  isRequestCanceled,
} from "../utils/error/errorHandler";
import { useUnreadNotificationCount } from "../hooks/useUnreadCount";
import { usePostingQuota } from "../hooks/usePostingQuota";
import * as recruiterProfileService from "../services/recruiter/recruiter-profile";

vi.mock("react-hot-toast", () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe("FE-12: Safe Async Request Cancellation & Unmount Protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("isRequestCanceled detects Axios cancel, ERR_CANCELED, and AbortError", () => {
    expect(isRequestCanceled(new axios.Cancel("cancelled"))).toBe(true);
    expect(isRequestCanceled({ code: "ERR_CANCELED", message: "canceled" })).toBe(true);
    expect(isRequestCanceled({ name: "AbortError", message: "aborted" })).toBe(true);
    expect(isRequestCanceled(new Error("Network Error"))).toBe(false);
    expect(isRequestCanceled(null)).toBe(false);
  });

  it("handleApiError ignores canceled requests without toast or console.error", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const cancelErr = Object.assign(new Error("canceled"), { code: "ERR_CANCELED" });

    const res = handleApiError(cancelErr, { showToast: true, logError: true });

    expect(res.canceled).toBe(true);
    expect(res.message).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
    expect(consoleSpy).not.toHaveBeenCalled();
  });

  it("useUnreadNotificationCount passes AbortSignal and aborts on rapid update and unmount", async () => {
    const signals = [];
    const resolvers = [];
    const fetchUnread = vi.fn(({ signal } = {}) => {
      signals.push(signal);
      return new Promise((resolve) => {
        resolvers.push(resolve);
      });
    });

    const { result, unmount } = renderHook(() => useUnreadNotificationCount(fetchUnread));
    expect(signals).toHaveLength(1);
    expect(signals[0].aborted).toBe(false);

    // Rapid notification-updated event aborts the first in-flight request
    act(() => {
      window.dispatchEvent(new Event("notification-updated"));
    });
    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    // Resolve the second (latest) request
    await act(async () => {
      resolvers[1]({ success: true, data: { count: 7 } });
    });
    expect(result.current).toBe(7);

    // Resolve the stale first request late -> must not overwrite newer state
    await act(async () => {
      resolvers[0]({ success: true, data: { count: 99 } });
    });
    expect(result.current).toBe(7);

    // Unmount aborts any new in-flight request
    act(() => {
      window.dispatchEvent(new Event("notification-updated"));
    });
    expect(signals[2].aborted).toBe(false);
    unmount();
    expect(signals[2].aborted).toBe(true);
  });

  it("usePostingQuota aborts in-flight requests on unmount and ignores stale responses", async () => {
    const quotaSignals = [];
    const quotaResolvers = [];

    vi.spyOn(recruiterProfileService, "getRecruiterQuota").mockImplementation(({ signal } = {}) => {
      quotaSignals.push(signal);
      return new Promise((resolve) => {
        quotaResolvers.push(resolve);
      });
    });
    vi.spyOn(recruiterProfileService, "getRecruiterPlans").mockResolvedValue({
      success: true,
      data: { plans: [] },
    });

    const { result, unmount } = renderHook(() => usePostingQuota());
    expect(quotaSignals).toHaveLength(1);
    expect(quotaSignals[0].aborted).toBe(false);

    // Trigger refresh while first is still pending -> first signal aborts
    act(() => {
      void result.current.refreshQuota();
    });
    expect(quotaSignals).toHaveLength(2);
    expect(quotaSignals[0].aborted).toBe(true);
    expect(quotaSignals[1].aborted).toBe(false);

    // Resolve newer request first
    await act(async () => {
      quotaResolvers[1]({ success: true, data: { total: 10, used: 2, remaining: 8 } });
    });
    expect(result.current.remaining).toBe(8);

    // Resolve stale first request -> must not overwrite
    await act(async () => {
      quotaResolvers[0]({ success: true, data: { total: 5, used: 5, remaining: 0 } });
    });
    expect(result.current.remaining).toBe(8);

    // Trigger a third request and unmount before it resolves
    act(() => {
      void result.current.refreshQuota();
    });
    expect(quotaSignals[2].aborted).toBe(false);
    unmount();
    expect(quotaSignals[2].aborted).toBe(true);
  });
});
