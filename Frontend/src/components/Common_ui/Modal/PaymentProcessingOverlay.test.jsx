import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import PaymentProcessingOverlay from "./PaymentProcessingOverlay";
import {
  MIN_PAYMENT_OVERLAY_MS,
  waitMinimumOverlayDuration,
} from "../../../utils/helper/paymentOverlayTiming";

describe("PaymentProcessingOverlay", () => {
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("renders nothing when closed", () => {
    const { container } = render(<PaymentProcessingOverlay isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it("advances smoothly through stages and supports interactive step & protection inspection", () => {
    vi.useFakeTimers();

    render(<PaymentProcessingOverlay isOpen />);

    expect(screen.getByText("Processing your payment")).toBeInTheDocument();
    expect(screen.getByText("36%")).toBeInTheDocument();
    expect(screen.getByText("Payment authorized")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(screen.getByText("70%")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(850);
    });
    expect(screen.getByText("94%")).toBeInTheDocument();
    expect(screen.getAllByText("Completed")).toHaveLength(2);

    // Interactive step inspection
    fireEvent.click(screen.getByRole("button", { name: /Payment authorized/i }));
    expect(
      screen.getByText(/Your payment authorization was received securely from Razorpay/i)
    ).toBeInTheDocument();

    // Interactive protection details drawer
    fireEvent.click(screen.getByRole("button", { name: /Payment protection details/i }));
    expect(
      screen.getByText(/automatically prevents duplicate charges/i)
    ).toBeInTheDocument();
  });

  it("enforces at least 2.2s minimum overlay display duration", async () => {
    vi.useFakeTimers();
    const startedAt = Date.now();
    let resolved = false;
    const waitPromise = waitMinimumOverlayDuration(startedAt, {
      minMs: MIN_PAYMENT_OVERLAY_MS,
      force: true,
    }).then(() => {
      resolved = true;
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(resolved).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    await waitPromise;
    expect(resolved).toBe(true);
  });
});
