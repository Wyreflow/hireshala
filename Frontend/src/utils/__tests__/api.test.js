import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  requestHandlers: [],
  responseHandlers: [],
  getToken: vi.fn(),
  getTokenForPrivate: vi.fn(),
  startWatcher: vi.fn(),
  stopWatcher: vi.fn(),
  clearAuth: vi.fn(),
  handleError: vi.fn(),
}));

vi.mock("../helper/tokenStorage", () => ({
  tokenStorage: {
    getToken: mocks.getToken,
  },
}));

vi.mock("../helper/getTokenForPrivateApi", () => ({
  getTokenForPrivateApi: mocks.getTokenForPrivate,
}));

vi.mock("../session/tokenExpirationHandler", () => ({
  startTokenExpirationWatcher: mocks.startWatcher,
  stopTokenExpirationWatcher: mocks.stopWatcher,
  clearAuthStorage: mocks.clearAuth,
}));

vi.mock("../error/errorHandler", () => ({
  handleApiError: mocks.handleError,
  isRequestCanceled: () => false,
}));

import API from "../api";
import PrivateApi from "../privateApi";

describe("API and PrivateApi clients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("API (public) client configuration", () => {
    it("configures default baseURL with fallback when VITE_BASE_URL is not set", () => {
      const expectedBase =
        import.meta.env.VITE_BASE_URL || "http://localhost:5000/api/v1";
      expect(API.defaults.baseURL).toBe(expectedBase);
    });

    it("enables credentials for cookie support", () => {
      expect(API.defaults.withCredentials).toBe(true);
    });
  });

  describe("PrivateApi client configuration", () => {
    it("configures default baseURL with fallback when VITE_BASE_URL is not set", () => {
      const expectedBase =
        import.meta.env.VITE_BASE_URL || "http://localhost:5000/api/v1";
      expect(PrivateApi.defaults.baseURL).toBe(expectedBase);
    });

    it("enables credentials for cookie support", () => {
      expect(PrivateApi.defaults.withCredentials).toBe(true);
    });
  });

  describe("API response error interceptor", () => {
    it("suppresses automatic toast for blob responses and shows toast for JSON responses", async () => {
      const rejectedHandler = API.interceptors.response.handlers[0].rejected;

      const blobError = { config: { responseType: "blob" } };
      await expect(rejectedHandler(blobError)).rejects.toBe(blobError);
      expect(mocks.handleError).toHaveBeenCalledWith(blobError, {
        showToast: false,
        logError: true,
      });

      const jsonError = { config: { responseType: "json" } };
      await expect(rejectedHandler(jsonError)).rejects.toBe(jsonError);
      expect(mocks.handleError).toHaveBeenCalledWith(jsonError, {
        showToast: true,
        logError: true,
      });

      const suppressedError = {
        config: { responseType: "json", suppressErrorToast: true },
      };
      await expect(rejectedHandler(suppressedError)).rejects.toBe(suppressedError);
      expect(mocks.handleError).toHaveBeenCalledWith(suppressedError, {
        showToast: false,
        logError: true,
      });
    });
  });
});
