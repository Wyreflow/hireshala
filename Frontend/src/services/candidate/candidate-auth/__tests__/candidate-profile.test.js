import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGet = vi.fn();
const mockPatch = vi.fn();

vi.mock("../../../../utils/privateApi", () => ({
  default: {
    get: (...args) => mockGet(...args),
    patch: (...args) => mockPatch(...args),
  },
}));

import { getCurrentUser, updateOwnProfile } from "../candidate-change";

describe("authenticated profile services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("gets the authenticated profile from /auth/me", async () => {
    const payload = { success: true, data: { id: "user-1", fullName: "Asha Rao" } };
    mockGet.mockResolvedValue({ data: payload });

    const result = await getCurrentUser();

    expect(mockGet).toHaveBeenCalledWith("/auth/me");
    expect(result.success).toBe(true);
    expect(result.data).toEqual(payload);
  });

  it("updates only the full name through the authenticated /auth/me endpoint", async () => {
    const payload = { success: true, data: { id: "user-1", fullName: "Asha Sharma" } };
    mockPatch.mockResolvedValue({ data: payload });

    const result = await updateOwnProfile({
      fullName: "Asha Sharma",
      userId: "other-user",
    });

    expect(mockPatch).toHaveBeenCalledWith(
      "/auth/me",
      { fullName: "Asha Sharma" },
      { skipToast: true, suppressErrorToast: true },
    );
    expect(result.success).toBe(true);
    expect(result.data).toEqual(payload);
  });

  it("returns API failures without throwing", async () => {
    mockPatch.mockRejectedValue({
      response: { data: { message: "Profile not found" } },
    });

    const result = await updateOwnProfile({ fullName: "Asha Sharma" });

    expect(result.success).toBe(false);
    expect(result.message).toBe("Profile not found");
  });
});
