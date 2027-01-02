import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getExpirationHandlerState,
  startTokenExpirationWatcher,
  stopTokenExpirationWatcher,
} from "../session/tokenExpirationHandler";

const makeJwt = (payloadObj) => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const payload = btoa(JSON.stringify(payloadObj))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${header}.${payload}.sig`;
};

describe("tokenExpirationHandler persistent student sessions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    stopTokenExpirationWatcher();
  });

  afterEach(() => {
    stopTokenExpirationWatcher();
    vi.useRealTimers();
  });

  it("does not schedule expiration warnings or set tokenExpiredFlag for student tokens", () => {
    const studentToken = makeJwt({
      id: "student-1",
      role: "student",
      exp: Math.floor(Date.now() / 1000) + 400 * 24 * 60 * 60,
    });

    sessionStorage.setItem("tokenExpiredFlag", "true");
    startTokenExpirationWatcher(studentToken);
    vi.advanceTimersByTime(60_000);

    expect(sessionStorage.getItem("tokenExpiredFlag")).toBeNull();
    expect(getExpirationHandlerState().timerActive).toBe(false);
  });

  it("does not overflow setTimeout for long-lived non-student tokens beyond 24.8 days", () => {
    const longLivedToken = makeJwt({
      id: "user-1",
      role: "recruiter",
      exp: Math.floor(Date.now() / 1000) + 60 * 24 * 60 * 60,
    });

    startTokenExpirationWatcher(longLivedToken);
    vi.advanceTimersByTime(5_000);

    expect(sessionStorage.getItem("tokenExpiredFlag")).toBeNull();
    expect(getExpirationHandlerState().timerActive).toBe(false);
  });
});
