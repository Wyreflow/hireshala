import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionState = vi.hoisted(() => ({
  token: "expired-access-token",
  verifiedUser: null,
}));

describe("hydrateSessionFromCookie", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    sessionState.token = "expired-access-token";
    sessionState.verifiedUser = null;
  });

  it("refreshes an expired in-memory access token using the refresh cookie", async () => {
    localStorage.setItem("userRole", "student");
    const newToken = "fresh.access.token";
    const post = vi.fn().mockResolvedValue({
      data: { data: { accessToken: newToken } },
    });
    const get = vi.fn().mockResolvedValue({
      data: { data: { user: { role: "student" } } },
    });

    vi.doMock("../api", () => ({
      default: { get, post },
    }));
    vi.doMock("../helper/tokenStorage", () => ({
      tokenStorage: {
        hasToken: () => Boolean(sessionState.token),
        getToken: () => sessionState.token,
        getPayload: (token) => ({
          valid: true,
          expired: token === "expired-access-token",
          payload: { role: "student" },
        }),
        setToken: (token) => {
          sessionState.token = token;
        },
        getVerifiedUser: () => sessionState.verifiedUser,
        setVerifiedUser: (user) => {
          sessionState.verifiedUser = user;
        },
      },
    }));

    const { hydrateSessionFromCookie } = await import(
      "../helper/getTokenForPrivateApi"
    );
    const result = await hydrateSessionFromCookie({ retryDelaysMs: [] });

    expect(post).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(true);
    expect(sessionState.token).toBe(newToken);
    expect(sessionState.verifiedUser).toEqual({ role: "student" });
  });
});
