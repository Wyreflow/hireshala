import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import EditPricingModal from "../components/EditPricingModal";
import PricingCard from "../components/PricingCard";
import { initialPricingData } from "../data/pricingControlsData";

const internship = (over = {}) => ({
  id: "internshipProgram",
  title: "Internship Program",
  subtitle: "Program fee and selection timeline.",
  iconType: "internship",
  section: "candidate",
  isAvailable: true,
  programAmount: 50000,
  selectionTimeline: 100,
  programName: "Internship Program",
  description: "Eight weeks of live projects.",
  ...over,
});

const renderEditor = (section = internship()) => {
  const onSave = vi.fn().mockResolvedValue();
  render(<EditPricingModal section={section} isOpen onClose={vi.fn()} onSave={onSave} />);
  return onSave;
};

describe("Internship Program pricing no longer manages profiles", () => {
  afterEach(cleanup);

  it("has no profiles in the default section", () => {
    expect(initialPricingData.internshipProgram.profiles).toBeUndefined();
  });

  it("has no profile editor in the pricing modal, and points to the Internship Profiles page", () => {
    renderEditor();

    expect(screen.queryByRole("button", { name: /add profile/i })).not.toBeInTheDocument();
    expect(screen.queryByText("PROFILE #1")).not.toBeInTheDocument();
    expect(screen.getByText(/Internship Program → Internship Profiles/)).toBeInTheDocument();
  });

  it("does not list profiles on the pricing card", () => {
    render(<PricingCard data={internship()} onEdit={vi.fn()} onToggle={vi.fn()} />);

    expect(screen.queryByText("Profiles shown to candidates")).not.toBeInTheDocument();
  });
});

describe("Internship Program editor layout", () => {
  afterEach(cleanup);

  it("groups the fields into numbered, labelled cards", () => {
    renderEditor();

    expect(screen.getByText("Program fee & timeline")).toBeInTheDocument();
    expect(screen.getByText("Program information")).toBeInTheDocument();
    for (const number of ["1", "2"]) {
      expect(screen.getByText(number)).toBeInTheDocument();
    }
    expect(screen.queryByText("3")).not.toBeInTheDocument();
  });

  it("shows what students pay and the refund window, and follows the admin's edits", () => {
    renderEditor();

    expect(screen.getByText("Students pay")).toBeInTheDocument();
    expect(screen.getByText("₹50,000", { selector: "span.tabular-nums" })).toBeInTheDocument();
    expect(screen.getByText("100 days")).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue("50000"), { target: { value: "65000" } });
    fireEvent.change(screen.getByDisplayValue("100"), { target: { value: "120" } });

    expect(screen.getByText("₹65,000", { selector: "span.tabular-nums" })).toBeInTheDocument();
    expect(screen.getByText("120 days")).toBeInTheDocument();
  });

  it("shows a dash instead of 0 days while the timeline is empty", () => {
    renderEditor(internship({ selectionTimeline: "" }));

    expect(screen.getByText("Refundable if not selected within").nextSibling).toHaveTextContent("—");
  });

  it("does not add the fee summary to the other programs", () => {
    renderEditor(internship({ id: "corporateLaunchpad", totalAmount: 1000, registrationCharge: 100 }));

    expect(screen.queryByText("Students pay")).not.toBeInTheDocument();
  });
});
