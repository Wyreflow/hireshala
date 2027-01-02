import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({
  getInternshipProfiles: vi.fn(),
  createInternshipProfile: vi.fn(),
  updateInternshipProfile: vi.fn(),
  deleteInternshipProfile: vi.fn(),
}));
vi.mock("../../../../services/admin/internship-profiles", () => api);
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import InternshipProfiles from "../InternshipProfiles";

const profile = (over = {}) => ({
  id: "p1",
  profileName: "Data Science",
  locationAndWorkmode: "Remote | Pan India",
  description: "Python and ML projects.",
  candidateType: "EXPERIENCED",
  isActive: true,
  createdAt: "2026-12-01T10:00:00.000Z",
  ...over,
});

const ok = (data) => ({ success: true, data: { data } });

const rows = () => screen.getAllByRole("row").slice(1);

describe("Internship Profiles page", () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.getInternshipProfiles.mockResolvedValue(
      ok([
        profile(),
        profile({ id: "p2", profileName: "Cyber Security", description: "SOC work.", candidateType: "BOTH", isActive: false, createdAt: "2026-11-20T10:00:00.000Z" }),
      ])
    );
  });
  afterEach(cleanup);

  it("lists the profiles with name, location, description, created date and status", async () => {
    render(<InternshipProfiles />);

    expect(await screen.findByText("Data Science")).toBeInTheDocument();
    for (const heading of ["Profile Name", "Location / Work mode", "For", "Description", "Created On", "Status", "Actions"]) {
      expect(screen.getByText(heading)).toBeInTheDocument();
    }
    const first = within(rows()[0]);
    expect(first.getByText("Remote | Pan India")).toBeInTheDocument();
    expect(first.getByText("Python and ML projects.")).toBeInTheDocument();
    expect(first.getByText("01 Dec 2026")).toBeInTheDocument();
    expect(first.getByText("Active")).toBeInTheDocument();
    expect(first.getByText("Experienced")).toBeInTheDocument();
    expect(within(rows()[1]).getByText("Both")).toBeInTheDocument();
    expect(within(rows()[1]).getByText("Inactive")).toBeInTheDocument();
  });

  it("shows total, active and inactive counts above the table, and a card click filters it", async () => {
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    const card = (title) => screen.getByText(title).closest("button");
    expect(within(card("Total Internship Profiles")).getByText("2")).toBeInTheDocument();
    expect(within(card("Active Profiles")).getByText("1")).toBeInTheDocument();
    expect(within(card("Inactive Profiles")).getByText("1")).toBeInTheDocument();

    fireEvent.click(card("Inactive Profiles"));
    expect(screen.queryByText("Data Science")).not.toBeInTheDocument();
    expect(screen.getByText("Cyber Security")).toBeInTheDocument();

    // The counts always describe every profile, not just the ones in view.
    expect(within(card("Total Internship Profiles")).getByText("2")).toBeInTheDocument();
  });

  it("searches by name, location and description", async () => {
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: "soc" } });
    expect(screen.queryByText("Data Science")).not.toBeInTheDocument();
    expect(screen.getByText("Cyber Security")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: "zzz" } });
    expect(screen.getByText("No profiles match your search.")).toBeInTheDocument();
  });

  it("filters by status", async () => {
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.click(screen.getByRole("button", { name: "Inactive" }));
    expect(screen.queryByText("Data Science")).not.toBeInTheDocument();
    expect(screen.getByText("Cyber Security")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Active" }));
    expect(screen.getByText("Data Science")).toBeInTheDocument();
    expect(screen.queryByText("Cyber Security")).not.toBeInTheDocument();
  });

  it("adds a profile", async () => {
    api.createInternshipProfile.mockResolvedValue(ok(profile({ id: "p3" })));
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.click(screen.getByRole("button", { name: /add profile/i }));
    const save = screen.getByRole("button", { name: "Add profile" });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Profile name"), { target: { value: " UI Design " } });
    fireEvent.change(screen.getByLabelText("Location / Work mode"), { target: { value: "Hybrid | Pune" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Figma work." } });
    fireEvent.change(screen.getByLabelText("This profile is for"), { target: { value: "FRESHER" } });
    fireEvent.click(save);

    await waitFor(() =>
      expect(api.createInternshipProfile).toHaveBeenCalledWith({
        profileName: "UI Design",
        locationAndWorkmode: "Hybrid | Pune",
        description: "Figma work.",
        candidateType: "FRESHER",
      })
    );
    await waitFor(() => expect(api.getInternshipProfiles).toHaveBeenCalledTimes(2));
  });

  it("edits a profile's description", async () => {
    api.updateInternshipProfile.mockResolvedValue(ok(profile()));
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.click(screen.getByRole("button", { name: "Edit Data Science" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));
    const description = screen.getByLabelText("Description");
    expect(description).toHaveValue("Python and ML projects.");
    expect(screen.getByLabelText("This profile is for")).toHaveValue("EXPERIENCED");
    fireEvent.change(description, { target: { value: "New text" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(api.updateInternshipProfile).toHaveBeenCalledWith("p1", {
        profileName: "Data Science",
        locationAndWorkmode: "Remote | Pan India",
        description: "New text",
        candidateType: "EXPERIENCED",
      })
    );
  });

  it("sets a profile inactive, and active again", async () => {
    api.updateInternshipProfile.mockResolvedValue(ok(profile()));
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.click(screen.getByRole("button", { name: "Set inactive: Data Science" }));
    fireEvent.click(await screen.findByRole("button", { name: "Set Inactive" }));
    await waitFor(() => expect(api.updateInternshipProfile).toHaveBeenCalledWith("p1", { isActive: false }));

    fireEvent.click(screen.getByRole("button", { name: "Set active: Cyber Security" }));
    fireEvent.click(await screen.findByRole("button", { name: "Set Active" }));
    await waitFor(() => expect(api.updateInternshipProfile).toHaveBeenCalledWith("p2", { isActive: true }));
  });

  it("asks before deleting, and deletes only after confirming", async () => {
    api.deleteInternshipProfile.mockResolvedValue({ success: true, data: {} });
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.click(screen.getByRole("button", { name: "Delete Data Science" }));
    expect(screen.getByText("Delete profile?")).toBeInTheDocument();
    expect(api.deleteInternshipProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.deleteInternshipProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete Data Science" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.deleteInternshipProfile).toHaveBeenCalledWith("p1"));
  });

  it("shows an empty state, and a retry when loading fails", async () => {
    api.getInternshipProfiles.mockResolvedValueOnce(ok([]));
    const first = render(<InternshipProfiles />);
    expect(await screen.findByText(/No profiles yet/)).toBeInTheDocument();
    first.unmount();

    api.getInternshipProfiles.mockResolvedValueOnce({ success: false, error: { message: "x" } });
    render(<InternshipProfiles />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the profiles");
    api.getInternshipProfiles.mockResolvedValueOnce(ok([profile()]));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Data Science")).toBeInTheDocument();
  });

  it("allows up to 1500 description characters and shows red warning state when exceeding 1500", async () => {
    api.createInternshipProfile.mockResolvedValue(ok(profile({ id: "p3" })));
    render(<InternshipProfiles />);
    await screen.findByText("Data Science");

    fireEvent.click(screen.getByRole("button", { name: /add profile/i }));
    fireEvent.change(screen.getByLabelText("Profile name"), { target: { value: "Cloud Engineer" } });

    const description = screen.getByLabelText("Description");
    const submitBtn = screen.getByRole("button", { name: "Add profile" });

    expect(screen.getByText("0/1500")).toBeInTheDocument();

    const maxText = "a".repeat(1500);
    fireEvent.change(description, { target: { value: maxText } });
    expect(screen.getByText("1500/1500")).not.toHaveClass("text-rose-600");
    expect(description).not.toHaveClass("border-rose-500");
    expect(description).toHaveAttribute("aria-invalid", "false");
    expect(submitBtn).toBeEnabled();

    const overLimitText = "a".repeat(1501);
    fireEvent.change(description, { target: { value: overLimitText } });
    const counter = screen.getByText("1501/1500");
    expect(counter).toHaveClass("text-rose-600");
    expect(screen.getByRole("alert")).toHaveTextContent("Description cannot exceed 1500 characters");
    expect(description).toHaveClass("border-rose-500");
    expect(description).toHaveAttribute("aria-invalid", "true");
    expect(submitBtn).toBeDisabled();

    fireEvent.submit(document.getElementById("internship-profile-form"));
    expect(api.createInternshipProfile).not.toHaveBeenCalled();

    fireEvent.change(description, { target: { value: maxText } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    await waitFor(() =>
      expect(api.createInternshipProfile).toHaveBeenCalledWith({
        profileName: "Cloud Engineer",
        locationAndWorkmode: "",
        description: maxText,
        candidateType: "BOTH",
      })
    );
  });
});
