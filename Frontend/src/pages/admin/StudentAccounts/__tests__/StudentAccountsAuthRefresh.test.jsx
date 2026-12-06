import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import API from "../../../../utils/api";
import PrivateApi from "../../../../utils/privateApi";
import getTokenForPrivateApi, { clearTokenExpiredFlag } from "../../../../utils/helper/getTokenForPrivateApi";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import { getCandidatesList } from "../../../../services/admin/candidate-management";

const toBase64Url = (obj) =>
  btoa(JSON.stringify(obj)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

const makeJwt = (payload) => {
  const header = toBase64Url({ alg: "HS256", typ: "JWT" });
  const body = toBase64Url(payload);
  return `${header}.${body}.sig`;
};

describe("Admin Student Accounts Auth & Token Refresh Flow", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredToken = makeJwt({ id: "admin1", role: "admin", exp: nowSec - 60 });
  const freshToken = makeJwt({ id: "admin1", role: "admin", exp: nowSec + 900 });
  const almostExpiredClientToken = makeJwt({ id: "admin1", role: "admin", exp: nowSec + 30 });

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    clearTokenExpiredFlag();
    localStorage.setItem("userRole", "admin");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses a single refresh request when multiple concurrent calls hit an expired token", async () => {
    tokenStorage.setToken(expiredToken);

    const postSpy = vi.spyOn(API, "post").mockResolvedValue({
      data: { success: true, data: { accessToken: freshToken } },
    });

    const [r1, r2, r3] = await Promise.all([
      getTokenForPrivateApi(),
      getTokenForPrivateApi(),
      getTokenForPrivateApi(),
    ]);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      "/auth/refresh-token",
      {},
      expect.objectContaining({ withCredentials: true, suppressErrorToast: true })
    );
    expect(r1.success).toBe(true);
    expect(r1.data.token).toBe(freshToken);
    expect(r2.data.token).toBe(freshToken);
    expect(r3.data.token).toBe(freshToken);
    expect(tokenStorage.getToken()).toBe(freshToken);
  });

  it("forces refresh on 401 ACCESS_TOKEN_EXPIRED and retries getCandidatesList successfully", async () => {
    tokenStorage.setToken(almostExpiredClientToken);

    const refreshSpy = vi.spyOn(API, "post").mockResolvedValue({
      data: { success: true, data: { accessToken: freshToken } },
    });

    let attempt = 0;
    PrivateApi.defaults.adapter = async (config) => {
      attempt += 1;
      const authHeader = config.headers?.Authorization || config.headers?.get?.("Authorization");
      if (attempt === 1) {
        const err = new Error("Request failed with status code 401");
        err.config = config;
        err.response = {
          status: 401,
          data: { success: false, code: "ACCESS_TOKEN_EXPIRED", message: "Access token expired" },
        };
        throw err;
      }
      expect(authHeader).toBe(`Bearer ${freshToken}`);
      return {
        status: 200,
        data: {
          success: true,
          students: [{ _id: "1", name: "Aarav Sharma" }],
          pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
        },
        headers: {},
        config,
      };
    };

    const res = await getCandidatesList({ page: 1, limit: 10, period: "all" });
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(attempt).toBe(2);
    expect(res.success).toBe(true);
    expect(res.data.students).toHaveLength(1);
  });

  it("clears auth storage when refresh fails", async () => {
    tokenStorage.setToken(expiredToken);

    vi.spyOn(API, "post").mockRejectedValue({
      response: { status: 401, data: { code: "REFRESH_TOKEN_EXPIRED", message: "Refresh token expired" } },
    });

    const res = await getTokenForPrivateApi();
    expect(res.success).toBe(false);
    expect(tokenStorage.getToken()).toBeNull();
    expect(localStorage.getItem("userRole")).toBeNull();
  });
});
