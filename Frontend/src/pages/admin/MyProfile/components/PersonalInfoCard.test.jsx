import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PersonalInfoCard from "./PersonalInfoCard";

const baseProfile = {
  fullName: "Asha Rao",
  email: "asha@example.com",
  role: "subadmin",
  expiryDate: "2030-05-20T00:00:00.000Z",
  isActive: true,
  canExportCsv: false,
  permissions: [
    { module: "dashboard", actions: ["view", "edit"] },
    { module: "settings", actions: ["view"] },
  ],
};

describe("PersonalInfoCard", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("renders profile data from props", () => {
    render(<PersonalInfoCard profile={baseProfile} loading={false} error="" saving={false} onRetry={() => {}} onSaveName={async () => ({ ok: true })} />);

    expect(screen.getByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("asha@example.com")).toBeInTheDocument();
    expect(screen.getByText("Sub-admin")).toBeInTheDocument();
    expect(screen.getByText("20/05/2030")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Restricted")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("shows loading and error states", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<PersonalInfoCard profile={null} loading={true} error="" saving={false} onRetry={onRetry} onSaveName={async () => ({ ok: true })} />);
    expect(screen.getByText("Loading profile...")).toBeInTheDocument();

    rerender(<PersonalInfoCard profile={null} loading={false} error="Unable to load profile." saving={false} onRetry={onRetry} onSaveName={async () => ({ ok: true })} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("edits and saves full name", async () => {
    const onSaveName = vi.fn().mockResolvedValue({ ok: true });
    render(<PersonalInfoCard profile={baseProfile} loading={false} error="" saving={false} onRetry={() => {}} onSaveName={onSaveName} />);

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    const input = screen.getByLabelText("Full Name");
    fireEvent.change(input, { target: { value: "Asha R." } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSaveName).toHaveBeenCalledWith("Asha R."));
  });

  it("validates and cancels edit", async () => {
    const onSaveName = vi.fn().mockResolvedValue({ ok: true });
    render(<PersonalInfoCard profile={baseProfile} loading={false} error="" saving={false} onRetry={() => {}} onSaveName={onSaveName} />);

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    const input = screen.getByLabelText("Full Name");
    fireEvent.change(input, { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Full name must be at least 2 characters.")).toBeInTheDocument();
    expect(onSaveName).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Full Name")).not.toBeInTheDocument();
  });

  it("shows save API failure message", async () => {
    const onSaveName = vi.fn().mockResolvedValue({ ok: false, message: "Profile not found" });
    render(<PersonalInfoCard profile={baseProfile} loading={false} error="" saving={false} onRetry={() => {}} onSaveName={onSaveName} />);

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Asha Rao 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Profile not found")).toBeInTheDocument();
  });
});
