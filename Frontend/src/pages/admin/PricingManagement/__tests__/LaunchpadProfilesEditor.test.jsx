import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import EditPricingModal from "../components/EditPricingModal";
import PricingCard from "../components/PricingCard";

const launchpad = (over = {}) => ({
  id: "corporateLaunchpad",
  title: "Corporate Launchpad",
  subtitle: "Program fee and duration.",
  iconType: "launchpad",
  section: "candidate",
  isAvailable: true,
  totalAmount: 120000,
  programDuration: 12,
  registrationCharge: 1000,
  candidateWaitlist: 500,
  deploymentCommitment: 60,
  candidateType: "Student / Fresher",
  programName: "Corporate Launchpad",
  description: "Career bootcamp.",
  ...over,
});

const renderEditor = (section = launchpad()) => {
  const onSave = vi.fn().mockResolvedValue();
  render(<EditPricingModal section={section} isOpen onClose={vi.fn()} onSave={onSave} />);
  return onSave;
};

describe("Corporate Launchpad profiles editor", () => {
  afterEach(cleanup);

  it("has no profile editor, and points to the Corporate Launchpad Profiles page", () => {
    renderEditor();

    expect(screen.queryByRole("button", { name: /add profile/i })).not.toBeInTheDocument();
    expect(screen.queryByText("PROFILE #1")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Profile Name")).not.toBeInTheDocument();
  });

  it("groups the fields into labelled cards", () => {
    renderEditor();

    for (const title of ["Program fees", "Program setup", "Who can join", "Program information"]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
  });

  it("shows what is payable now and what remains, and updates as the fees change", () => {
    renderEditor();

    expect(screen.getByText("₹1,20,000")).toBeInTheDocument();
    expect(screen.getByText("₹1,19,000")).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue("1000"), { target: { value: "5000" } });

    expect(screen.getByText("₹1,15,000")).toBeInTheDocument();
  });

  it("uses the Corporate Launchpad title and explains what can be edited", () => {
    renderEditor();

    expect(screen.getByRole("dialog", { name: "Edit Corporate Launchpad Settings" })).toBeInTheDocument();
    expect(screen.getByText(/Corporate Launchpad → Corporate Launchpad Profiles/)).toBeInTheDocument();
  });

  it("closes with the Close button, the Cancel button, Escape and a click outside", () => {
    const onClose = vi.fn();
    render(<EditPricingModal section={launchpad()} isOpen onClose={onClose} onSave={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss backdrop" }));

    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it("does not close when clicking inside the dialog", () => {
    const onClose = vi.fn();
    render(<EditPricingModal section={launchpad()} isOpen onClose={onClose} onSave={vi.fn()} />);

    fireEvent.click(screen.getByRole("dialog"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("gives the page its scroll back when it closes", () => {
    const { unmount } = render(
      <EditPricingModal section={launchpad()} isOpen onClose={vi.fn()} onSave={vi.fn()} />
    );
    expect(document.body.style.overflow).toBe("hidden");

    unmount();

    expect(document.body.style.overflow).toBe("");
  });

  it("groups the candidate type checkboxes under one labelled fieldset", () => {
    renderEditor();

    expect(screen.getByRole("group", { name: "Candidate type" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Candidate type" }).tagName).toBe("FIELDSET");
  });

  it("is a real dialog element, with a real button behind it to dismiss", () => {
    renderEditor();

    expect(screen.getByRole("dialog").tagName).toBe("DIALOG");
    expect(screen.getByRole("button", { name: "Dismiss backdrop" }).tagName).toBe("BUTTON");
  });

  it("shows candidate types as checkboxes, ticked from what the admin saved", () => {
    renderEditor(launchpad({ candidateType: "Student / Experienced" }));

    expect(screen.getByRole("checkbox", { name: "Student" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Fresher" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Experienced" })).toBeChecked();
  });

  it("saves the ticked candidate types in a fixed order", async () => {
    const onSave = renderEditor(launchpad({ candidateType: "Student" }));

    fireEvent.click(screen.getByRole("checkbox", { name: "Experienced" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Fresher" }));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].candidateType).toBe("Student / Fresher / Experienced");
  });

  it("always keeps at least one candidate type ticked", () => {
    renderEditor(launchpad({ candidateType: "Fresher" }));

    fireEvent.click(screen.getByRole("checkbox", { name: "Fresher" }));

    expect(screen.getByRole("checkbox", { name: "Fresher" })).toBeChecked();
  });

  it("understands older free-text values", () => {
    renderEditor(launchpad({ candidateType: "Student / Fresher Only" }));

    expect(screen.getByRole("checkbox", { name: "Student" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Fresher" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Experienced" })).not.toBeChecked();
  });

  it("does not list profiles on the pricing card", () => {
    render(<PricingCard data={launchpad()} onEdit={vi.fn()} onToggle={vi.fn()} />);

    expect(screen.queryByText("Profiles shown to candidates")).not.toBeInTheDocument();
  });

  it("supports discounted amount, percentage, countdown and remaining fee preview for Corporate Launchpad", async () => {
    const onSave = renderEditor();

    const spinbuttons = screen.getAllByRole("spinbutton");
    // [0]=Actual total amount, [1]=Registration charge, [2]=Discounted total amount, [3]=Discount duration
    fireEvent.change(spinbuttons[2], { target: { value: "90000" } });
    fireEvent.change(spinbuttons[3], { target: { value: "7" } });

    expect(screen.getByText("₹90,000")).toBeInTheDocument();
    expect(screen.getByText("₹1,20,000", { selector: "span.line-through" })).toBeInTheDocument();
    expect(screen.getByText("25% OFF")).toBeInTheDocument();
    expect(screen.getByText("7 days, then ₹1,20,000")).toBeInTheDocument();
    expect(screen.getByText("₹89,000")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          totalAmount: 120000,
          discountedAmount: 90000,
          discountDurationDays: 7,
        })
      )
    );
  });
});
