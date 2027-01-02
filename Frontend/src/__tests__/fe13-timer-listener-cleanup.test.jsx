import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useOtp } from "../pages/auth/hooks/useOtp";
import { useSafeTimeout } from "../hooks/useSafeTimeout";
import { subscribeSessionRevocation } from "../utils/sessionEvents";

describe("FE-13: Timer, Animation Frame & EventSource Listener Cleanup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("useOtp keeps a single interval per active countdown instead of recreating every second", () => {
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval");

    const { result, unmount } = renderHook(() =>
      useOtp({ initialExpiry: 10, initialResend: 5 })
    );

    const initialSetCalls = setIntervalSpy.mock.calls.length;
    expect(initialSetCalls).toBe(2);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.otpExpiry).toBe(7);
    expect(result.current.resendCountdown).toBe(2);
    // Must not recreate intervals on every tick
    expect(setIntervalSpy.mock.calls.length).toBe(initialSetCalls);

    unmount();
    expect(clearIntervalSpy).toHaveBeenCalled();
  });

  it("useSafeTimeout cancels pending timers on unmount", () => {
    const cb = vi.fn();
    const { result, unmount } = renderHook(() => useSafeTimeout());

    act(() => {
      result.current(cb, 2000);
    });

    unmount();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(cb).not.toHaveBeenCalled();
  });

  it("subscribeSessionRevocation removes EventSource listeners on cleanup", () => {
    const addListener = vi.fn();
    const removeListener = vi.fn();
    const close = vi.fn();

    const OriginalEventSource = globalThis.EventSource;
    globalThis.EventSource = vi.fn(function MockEventSource() {
      this.addEventListener = addListener;
      this.removeEventListener = removeListener;
      this.close = close;
      this.readyState = 1;
    });

    try {
      const unsubscribe = subscribeSessionRevocation("test-jwt-token");
      expect(addListener).toHaveBeenCalledWith("session-revoked", expect.any(Function));
      expect(addListener).toHaveBeenCalledWith("error", expect.any(Function));

      unsubscribe();

      expect(removeListener).toHaveBeenCalledWith("session-revoked", expect.any(Function));
      expect(removeListener).toHaveBeenCalledWith("error", expect.any(Function));
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.EventSource = OriginalEventSource;
    }
  });
});
