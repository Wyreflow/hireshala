import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mockGetCurrentUser = vi.fn();
const mockUpdateOwnProfile = vi.fn();

vi.mock("../../../services/candidate/candidate-auth/candidate-change", () => ({
  getCurrentUser: (...args) => mockGetCurrentUser(...args),
  updateOwnProfile: (...args) => mockUpdateOwnProfile(...args),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

import toast from "react-hot-toast";
import MyProfile from "./MyProfile";

const apiProfile = {
  id: "user-1",
  fullName: "Asha Rao",
  email: "asha@example.com",
  role: "subadmin",
  expiryDate: "2030-05-20T00:00:00.000Z",
  isActive: true,
  isEmailVerified: true,
  canExportCsv: false,
  permissions: [{ module: "dashboard", actions: ["view", "edit"] }],
};

const apiResult = (data, message = "Success") => ({
  success: true,
  data: { success: true, message, data },
});

describe("MyProfile", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("loads and displays the authenticated profile", async () => {
    mockGetCurrentUser.mockResolvedValue(apiResult(apiProfile));
    render(<MyProfile />);

    expect(screen.getByText("Loading profile...")).toBeInTheDocument();
    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("asha@example.com")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);
  });

  it("shows an error and retries loading", async () => {
    mockGetCurrentUser
      .mockResolvedValueOnce({ success: false, message: "Network unavailable" })
      .mockResolvedValueOnce(apiResult(apiProfile));
    render(<MyProfile />);

    expect(await screen.findByText("Network unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
  });

  it("saves a name change and refreshes displayed profile data", async () => {
    mockGetCurrentUser.mockResolvedValue(apiResult(apiProfile));
    mockUpdateOwnProfile.mockResolvedValue(
      apiResult({ ...apiProfile, fullName: "Asha Sharma" }, "Profile updated successfully."),
    );
    render(<MyProfile />);
    await screen.findByText("Asha Rao");

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Asha Sharma" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mockUpdateOwnProfile).toHaveBeenCalledWith({ fullName: "Asha Sharma" }));
    expect(await screen.findByText("Asha Sharma")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Profile updated successfully.");
  });

  it("keeps the edit form open and shows an API failure", async () => {
    mockGetCurrentUser.mockResolvedValue(apiResult(apiProfile));
    mockUpdateOwnProfile.mockResolvedValue({ success: false, message: "Profile not found" });
    render(<MyProfile />);
    await screen.findByText("Asha Rao");

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Asha Sharma" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Profile not found")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Profile not found");
    expect(screen.getByLabelText("Full Name")).toBeInTheDocument();
  });
});
