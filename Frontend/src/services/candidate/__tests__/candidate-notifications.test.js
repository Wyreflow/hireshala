import { beforeEach, describe, expect, it, vi } from "vitest";

const privateApi = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("../../../utils/privateApi", () => ({
  default: privateApi,
}));

import { getCandidateNotifications } from "../candidateServices";

describe("getCandidateNotifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests only the five newest student notifications", async () => {
    privateApi.get.mockResolvedValue({ data: { notifications: [] } });

    await getCandidateNotifications({ filter: "all", limit: 50 });

    expect(privateApi.get).toHaveBeenCalledWith("/notifications", {
      params: { filter: "all", limit: 5 },
    });
  });
});
