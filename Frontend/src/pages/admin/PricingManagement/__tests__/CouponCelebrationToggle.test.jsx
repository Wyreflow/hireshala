import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

import EditPricingModal from "../components/EditPricingModal";
import PricingCard from "../components/PricingCard";

const buildSection = (overrides = {}) => ({
  id: "internshipProgram",
  title: "Internship Program",
  subtitle: "Program fee and selection timeline.",
  iconType: "internship",
  section: "candidate",
  isAvailable: true,
  programAmount: 4999,
  selectionTimeline: 100,
  programName: "Internship Program",
  description: "Program details",
  couponCelebrationEnabled: true,
  ...overrides,
});

describe("Pricing Management coupon celebration toggle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(cleanup);

  it("displays Coupon celebration animation status on PricingCard", () => {
    const { rerender } = render(
      <PricingCard data={buildSection({ couponCelebrationEnabled: true })} onEdit={vi.fn()} />
    );

    expect(screen.getByText("Coupon celebration animation")).toBeInTheDocument();
    expect(screen.getByText("Enabled")).toBeInTheDocument();

    rerender(
      <PricingCard data={buildSection({ couponCelebrationEnabled: false })} onEdit={vi.fn()} />
    );
    expect(screen.getAllByText("Disabled").length).toBeGreaterThanOrEqual(1);
  });

  it("allows disabling coupon celebration animation in EditPricingModal and saves false", async () => {
    const onSave = vi.fn().mockResolvedValue();
    render(
      <EditPricingModal
        section={buildSection({ id: "corporateLaunchpad", title: "Corporate Launchpad", totalAmount: 120000, registrationCharge: 1000, deploymentCommitment: 60 })}
        isOpen
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    const toggle = screen.getByRole("switch", {
      name: "Coupon celebration animation",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].couponCelebrationEnabled).toBe(false);
  });
});
