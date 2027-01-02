import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CouponApplyBox from "../CouponApplyBox";

const mocks = vi.hoisted(() => ({
  validateCandidateCoupon: vi.fn(),
  confetti: vi.fn(),
}));

vi.mock("../../services/student/coupon.service", () => ({
  validateCandidateCoupon: mocks.validateCandidateCoupon,
}));

vi.mock("canvas-confetti", () => ({
  default: mocks.confetti,
}));

describe("CouponApplyBox", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("validates a candidate coupon code and allows removing it", async () => {
    const onApply = vi.fn();
    const onRemove = vi.fn();
    mocks.validateCandidateCoupon.mockResolvedValue({
      data: {
        data: {
          valid: true,
          code: "SAVE20",
          name: "Student Offer",
          discountAmount: 400,
          finalAmount: 1600,
        },
      },
    });

    const { rerender } = render(
      <CouponApplyBox
        program="Internship Program"
        appliedCoupon={null}
        onApply={onApply}
        onRemove={onRemove}
      />
    );

    fireEvent.change(screen.getByLabelText("Coupon or voucher code"), {
      target: { value: "save20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(mocks.validateCandidateCoupon).toHaveBeenCalledWith({
        code: "SAVE20",
        program: "Internship Program",
      })
    );
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ code: "SAVE20", discountAmount: 400 })
    );
    expect(mocks.confetti).toHaveBeenCalledTimes(5);
    expect(mocks.confetti).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        particleCount: 50,
        spread: 26,
        startVelocity: 55,
        origin: { y: 0.7 },
      })
    );

    rerender(
      <CouponApplyBox
        program="Internship Program"
        appliedCoupon={{
          valid: true,
          code: "SAVE20",
          name: "Student Offer",
          discountAmount: 400,
          finalAmount: 1600,
        }}
        onApply={onApply}
        onRemove={onRemove}
      />
    );

    expect(screen.getByText("SAVE20")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove coupon" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("displays server error message when coupon validation fails", async () => {
    mocks.validateCandidateCoupon.mockRejectedValue({
      response: { data: { message: "This coupon or voucher has expired." } },
    });

    render(
      <CouponApplyBox
        program="Corporate Launchpad"
        appliedCoupon={null}
        onApply={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText("Coupon or voucher code"), {
      target: { value: "OLD10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(
      await screen.findByText("This coupon or voucher has expired.")
    ).toBeInTheDocument();
    expect(mocks.confetti).not.toHaveBeenCalled();
  });

  it("does not trigger confetti when disabled via Pricing Management setting", async () => {
    const onApply = vi.fn();
    mocks.validateCandidateCoupon.mockResolvedValue({
      data: {
        data: {
          valid: true,
          code: "QUIET10",
          name: "Quiet Offer",
          discountAmount: 200,
          finalAmount: 1800,
        },
      },
    });

    render(
      <CouponApplyBox
        program="Corporate Launchpad"
        appliedCoupon={null}
        onApply={onApply}
        onRemove={vi.fn()}
        enableCelebration={false}
      />
    );

    fireEvent.change(screen.getByLabelText("Coupon or voucher code"), {
      target: { value: "quiet10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith(
        expect.objectContaining({ code: "QUIET10" })
      )
    );
    expect(mocks.confetti).not.toHaveBeenCalled();
  });
});
