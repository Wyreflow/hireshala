import { describe, it, expect, vi, beforeEach } from "vitest";
import PrivateApi from "../../../utils/privateApi";
import { updateCompanyDirectoryVisibility } from "../admin-company";

vi.mock("../../../utils/privateApi", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("admin-company directory visibility service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("patches /:id/directory-visibility with showInDirectory=false by default", async () => {
    const payload = {
      success: true,
      data: { _id: "comp-1", showInDirectory: false },
    };
    PrivateApi.patch.mockResolvedValue({ data: payload });

    const res = await updateCompanyDirectoryVisibility("comp-1");

    expect(PrivateApi.patch).toHaveBeenCalledWith(
      "/companies/comp-1/directory-visibility",
      { showInDirectory: false },
      { skipToast: true },
    );
    expect(res.success).toBe(true);
    expect(res.data).toEqual(payload);
  });

  it("supports passing explicit boolean flag and handles errors cleanly", async () => {
    PrivateApi.patch.mockResolvedValueOnce({
      data: { success: true, data: { _id: "comp-1", showInDirectory: true } },
    });

    const showRes = await updateCompanyDirectoryVisibility("comp-1", true);
    expect(PrivateApi.patch).toHaveBeenCalledWith(
      "/companies/comp-1/directory-visibility",
      { showInDirectory: true },
      { skipToast: true },
    );
    expect(showRes.success).toBe(true);

    PrivateApi.patch.mockRejectedValueOnce(new Error("Server error"));
    const errRes = await updateCompanyDirectoryVisibility("comp-1", false);
    expect(errRes.success).toBe(false);
    expect(errRes.message).toBe("Server error");
  });
});
