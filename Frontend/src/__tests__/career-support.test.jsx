import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

import CareerSupportDetails from "../pages/Candidate/CareerGuidance/Components/CareerSupportDetails";
import CareerSupportPlanCards from "../pages/Candidate/CareerGuidance/Components/CareerSupportPlanCards";
import CareerSupportEnrollBanner from "../pages/Candidate/CareerGuidance/Components/CareerSupportEnrollBanner";
import ConsultationForm from "../pages/Candidate/CareerGuidance/Components/ConsultationForm";
import CareerGuidancePopup from "../pages/Candidate/CareerGuidance/Components/CareerGuidancePopup";
import { buildDynamicPlans } from "../pages/Candidate/CareerGuidance/Components/careerSupportPlans";

describe("CareerGuidance components", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe("CareerSupportPlanCards", () => {
    const plans = buildDynamicPlans([
      { planId: "oneMonth", name: "1 Month Plan", durationMonths: 1, price: 349 },
      { planId: "threeMonths", name: "3 Months Plan", durationMonths: 3, price: 899 },
    ]);

    it("renders plans and allows selecting a plan", () => {
      const onSelectPlan = vi.fn();
      render(<CareerSupportPlanCards plans={plans} selectedPlan={plans[0]} onSelectPlan={onSelectPlan} />);
      expect(screen.getByText("1 Month Plan")).toBeInTheDocument();
      fireEvent.click(screen.getByText("3 Months Plan"));
      expect(onSelectPlan).toHaveBeenCalledWith(
        expect.objectContaining({ id: "threeMonths" })
      );
    });

    it("filters invalid and unavailable plans", () => {
      expect(buildDynamicPlans([
        { planId: "valid", durationMonths: 1, price: 349 },
        { planId: "unavailable", durationMonths: 3, price: 899, isAvailable: false },
        { planId: "invalid-price", durationMonths: 3, price: 0 },
      ])).toHaveLength(1);
      expect(buildDynamicPlans(null)).toEqual([]);
    });
  });

  describe("CareerSupportDetails", () => {
    it("renders details for selected plan", () => {
      render(<CareerSupportDetails selectedPlan={{ name: "One Month", journeyText: "1-month" }} />);
      expect(screen.getByText(/What's Included in One Month/i)).toBeInTheDocument();
      expect(screen.getByText(/Free vs Career Support/i)).toBeInTheDocument();
    });

    it("renders placement plan details", () => {
      render(<CareerSupportDetails selectedPlan={{
        name: "Placement Plan",
        features: ["Resume review"],
        supportDuration: "6 Months",
      }} />);
      expect(screen.getByText("Resume review")).toBeInTheDocument();
      expect(screen.getByText("6 Months")).toBeInTheDocument();
    });
  });

  describe("CareerSupportEnrollBanner", () => {
    it("renders banner and opens modal on click", () => {
      render(<CareerSupportEnrollBanner selectedPlan={{ bannerText: "Special Offer" }} />);
      expect(screen.getByText("Special Offer")).toBeInTheDocument();
      const btn = screen.getByRole("button", { name: /enroll/i });
      fireEvent.click(btn);
      expect(screen.getByText(/Proceed to Pay/i)).toBeInTheDocument();

      for (const label of [
        /full name/i,
        /mobile number/i,
        /email address/i,
        /candidate type/i,
        /qualification/i,
        /preferred career domain/i,
        /current career status/i,
        /what support do you need/i,
        /tell us about your career goals/i,
        /preferred contact method/i,
      ]) {
        const field = screen.getByLabelText(label);
        expect(field.value).toBe("");
      }

      // The backdrop and the X button are both labelled "Close modal"; use the X.
      const closeButtons = screen.getAllByRole("button", { name: /close modal/i });
      fireEvent.click(closeButtons[closeButtons.length - 1]);
      expect(screen.queryByText(/Proceed to Pay/i)).not.toBeInTheDocument();
    });
  });

  describe("ConsultationForm", () => {
    it("renders and accepts form input", () => {
      render(<ConsultationForm onClose={vi.fn()} />);
      expect(screen.getByText(/Proceed to Payment/i)).toBeInTheDocument();
    });
  });

  it("closes the confirmation dialog when its native cancel event fires", () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function () {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = vi.fn(function () {
      this.removeAttribute("open");
    });
    const onClose = vi.fn();
    render(<CareerGuidancePopup onClose={onClose} />);

    const dialog = screen.getByRole("dialog");
    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancelEvent);

    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
