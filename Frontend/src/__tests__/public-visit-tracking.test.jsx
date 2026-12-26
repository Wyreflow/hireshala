import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockApiPost } = vi.hoisted(() => ({
  mockApiPost: vi.fn(),
}));

vi.mock("../utils/api", () => ({
  default: {
    post: mockApiPost,
  },
}));

vi.mock("../components/layout/Navbar/Navbar", () => ({
  default: () => <header data-testid="navbar" />,
}));

vi.mock("../components/layout/Footer/Footer", () => ({
  default: () => <footer data-testid="footer" />,
}));

import PublicLayout from "../layouts/PublicLayout";
import { resetPublicVisitTrackerForTests } from "../services/publicVisitTracker";
import { tokenStorage } from "../utils/helper/tokenStorage";

describe("PublicLayout pre-login visit tracking", () => {
  beforeEach(() => {
    mockApiPost.mockReset();
    mockApiPost.mockResolvedValue({ status: 204 });
    resetPublicVisitTrackerForTests();
    tokenStorage.removeToken();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    tokenStorage.removeToken();
    localStorage.clear();
  });

  it("posts pre-login visit when visitor is not authenticated", async () => {
    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/jobs" element={<div>Jobs Page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockApiPost).toHaveBeenCalledTimes(1);
    });
    expect(mockApiPost).toHaveBeenCalledWith(
      "/analytics/public-visit",
      { path: "/jobs" },
      { suppressErrorToast: true }
    );
  });

  it("skips pre-login visit tracking when a logged-in user session exists", async () => {
    localStorage.setItem("user", JSON.stringify({ id: "u1", role: "student" }));

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<div>Home</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await Promise.resolve();
    expect(mockApiPost).not.toHaveBeenCalled();
  });
});
