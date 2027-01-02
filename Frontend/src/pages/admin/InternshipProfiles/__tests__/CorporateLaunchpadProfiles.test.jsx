import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({
  getLaunchpadProfiles: vi.fn(),
  createLaunchpadProfile: vi.fn(),
  updateLaunchpadProfile: vi.fn(),
  deleteLaunchpadProfile: vi.fn(),
}));
vi.mock("../../../../services/admin/launchpad-profiles", () => api);
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import CorporateLaunchpadProfiles from "../../CorporateLaunchpadProfiles/CorporateLaunchpadProfiles";

const profile = {
  id: "l1",
  profileName: "Full-Stack Software Engineer",
  locationAndWorkmode: "Hybrid | Pune",
  description: "Build products.",
  isActive: true,
  createdAt: "2026-12-01T10:00:00.000Z",
};

describe("Corporate Launchpad Profiles page", () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.getLaunchpadProfiles.mockResolvedValue({ success: true, data: { data: [profile] } });
  });
  afterEach(cleanup);

  it("lists the Launchpad profiles in a table with the same columns", async () => {
    render(<CorporateLaunchpadProfiles />);

    expect(await screen.findByText("Full-Stack Software Engineer")).toBeInTheDocument();
    expect(screen.getByText("Corporate Launchpad Profiles")).toBeInTheDocument();
    for (const heading of ["Profile Name", "Location / Work mode", "For", "Description", "Created On", "Status", "Actions"]) {
      expect(screen.getByText(heading)).toBeInTheDocument();
    }
    expect(screen.getByText("01 Dec 2026")).toBeInTheDocument();
  });

  it("shows total, active and inactive counts above the table", async () => {
    render(<CorporateLaunchpadProfiles />);
    await screen.findByText("Full-Stack Software Engineer");

    const card = (title) => screen.getByText(title).closest("button");
    expect(within(card("Total Corporate Profiles")).getByText("1")).toBeInTheDocument();
    expect(within(card("Active Profiles")).getByText("1")).toBeInTheDocument();
    expect(within(card("Inactive Profiles")).getByText("0")).toBeInTheDocument();
    expect(screen.getByText("Shown to candidates")).toBeInTheDocument();
  });

  it("talks about candidates and registering, and creates through the Launchpad API", async () => {
    api.createLaunchpadProfile.mockResolvedValue({ success: true, data: {} });
    render(<CorporateLaunchpadProfiles />);
    await screen.findByText("Full-Stack Software Engineer");

    fireEvent.click(screen.getByRole("button", { name: /add profile/i }));
    expect(screen.getByText(/Candidates see exactly this text/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Profile name"), { target: { value: "Data Science" } });
    fireEvent.click(screen.getByRole("button", { name: "Add profile" }));

    await waitFor(() =>
      expect(api.createLaunchpadProfile).toHaveBeenCalledWith({
        profileName: "Data Science",
        locationAndWorkmode: "",
        description: "",
        candidateType: "BOTH",
      })
    );
  });

  it("deletes and toggles through the Launchpad API", async () => {
    api.updateLaunchpadProfile.mockResolvedValue({ success: true, data: {} });
    api.deleteLaunchpadProfile.mockResolvedValue({ success: true, data: {} });
    render(<CorporateLaunchpadProfiles />);
    await screen.findByText("Full-Stack Software Engineer");

    fireEvent.click(screen.getByRole("button", { name: /Set inactive/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Set Inactive" }));
    await waitFor(() => expect(api.updateLaunchpadProfile).toHaveBeenCalledWith("l1", { isActive: false }));

    fireEvent.click(screen.getByRole("button", { name: /Delete Full-Stack/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.deleteLaunchpadProfile).toHaveBeenCalledWith("l1"));
  });

  it("supports 1500 description characters and marks >1500 characters in red on Corporate Launchpad profiles", async () => {
    api.createLaunchpadProfile.mockResolvedValue({ success: true, data: {} });
    render(<CorporateLaunchpadProfiles />);
    await screen.findByText("Full-Stack Software Engineer");

    fireEvent.click(screen.getByRole("button", { name: /add profile/i }));
    fireEvent.change(screen.getByLabelText("Profile name"), { target: { value: "AI Engineer" } });

    const description = screen.getByLabelText("Description");
    const submitBtn = screen.getByRole("button", { name: "Add profile" });

    fireEvent.change(description, { target: { value: "b".repeat(1501) } });
    expect(screen.getByText("1501/1500")).toHaveClass("text-rose-600");
    expect(description).toHaveClass("border-rose-500");
    expect(screen.getByRole("alert")).toHaveTextContent("Description cannot exceed 1500 characters");
    expect(submitBtn).toBeDisabled();

    fireEvent.change(description, { target: { value: "b".repeat(1500) } });
    expect(screen.getByText("1500/1500")).not.toHaveClass("text-rose-600");
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    await waitFor(() =>
      expect(api.createLaunchpadProfile).toHaveBeenCalledWith({
        profileName: "AI Engineer",
        locationAndWorkmode: "",
        description: "b".repeat(1500),
        candidateType: "BOTH",
      })
    );
  });
});
