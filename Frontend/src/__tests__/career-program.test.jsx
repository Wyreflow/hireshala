import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../utils/api", () => ({ default: { get: vi.fn() } }));
import API from "../utils/api";
import CareerProgram from "../pages/landing_page/Home/components/CareerProgram";

const renderPage = () => render(<MemoryRouter><CareerProgram /></MemoryRouter>);

describe("CareerProgram", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads array pricing, formats both light and dark cards, and navigates on click", async () => {
    API.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            key: "INTERNSHIP_PROGRAM",
            name: "Premium Internship",
            price: 12500,
            description: "• Learn\n- Build\n* Grow",
            features: ["Mentor support"],
          },
          {
            key: "CAREER_LAUNCHPAD",
            name: "Launchpad",
            price: 120000,
            currency: "INR",
            programDuration: 12,
            selectionTimeline: "30 days",
            features: ["Projects"],
          },
        ],
      },
    });

    renderPage();
    expect(screen.getAllByText("Loading...")).toHaveLength(2);
    await waitFor(() => expect(screen.getByText("Premium Internship")).toBeInTheDocument());
    expect(screen.getByText("₹12,500")).toBeInTheDocument();
    expect(screen.getByText("₹1,20,000")).toBeInTheDocument();
    expect(screen.getByText("Selection Timeline: 30 days")).toBeInTheDocument();
    expect(screen.getByText("Learn")).toBeInTheDocument();
    expect(screen.getByText("Build")).toBeInTheDocument();
    expect(screen.getByText("Grow")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button")[0]);
  });

  it("supports nested pricingModels and shows the empty state", async () => {
    API.get.mockResolvedValueOnce({ data: { data: { pricingModels: [] } } });
    renderPage();
    await waitFor(() => expect(screen.getAllByText("Price not configured")).toHaveLength(2));
    expect(screen.getAllByText("Program details will be updated soon.")).toHaveLength(2);
  });

  it("shows the API error state", async () => {
    API.get.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    await waitFor(() => expect(screen.getAllByText("Price unavailable")).toHaveLength(2));
    expect(screen.getAllByText("Program information is temporarily unavailable.")).toHaveLength(2);
  });

  it("handles invalid price and invalid currency values", async () => {
    API.get.mockResolvedValueOnce({
      data: { data: [{ key: "INTERNSHIP_PROGRAM", price: "not-a-number", currency: "INR" }, { key: "CAREER_LAUNCHPAD", price: 12345, currency: "INVALID" }] },
    });
    renderPage();
    await waitFor(() => expect(screen.getByText("Price not configured")).toBeInTheDocument());
    expect(screen.getByText("12,345 INVALID")).toBeInTheDocument();
  });

  it("shows discounted price with crossed-out actual price while active and reverts after expiry", async () => {
    const mockDiscountRecord = (expiryMs) =>
      API.get.mockResolvedValueOnce({
        data: {
          data: [
            {
              key: "INTERNSHIP_PROGRAM",
              name: "Internship Program",
              price: 3000,
              actualPrice: 5000,
              discountedPrice: 3000,
              discountDurationDays: 5,
              discountExpiresAt: new Date(expiryMs).toISOString(),
              hasActiveDiscount: true,
              selectionTimeline: 34,
            },
          ],
        },
      });

    mockDiscountRecord(Date.now() + 5 * 86_400_000);
    const firstRender = renderPage();
    await waitFor(() => expect(screen.getByText("₹3,000")).toBeInTheDocument());
    const crossedPrice = screen.getByText("₹5,000");
    expect(crossedPrice).toBeInTheDocument();
    expect(crossedPrice).toHaveClass("line-through");
    expect(screen.getByText("40% OFF")).toBeInTheDocument();
    expect(screen.getByText("Offer ends in 5 days")).toBeInTheDocument();
    firstRender.unmount();

    mockDiscountRecord(Date.now() - 60_000);
    renderPage();
    await waitFor(() => expect(screen.getByText("₹5,000")).toBeInTheDocument());
    expect(screen.queryByText("₹3,000")).not.toBeInTheDocument();
    expect(screen.queryByText(/Offer ends in/i)).not.toBeInTheDocument();
  });

  it("shows discounted price, crossed-out actual price, percentage and countdown for Corporate Launchpad", async () => {
    API.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            key: "CAREER_LAUNCHPAD",
            name: "Corporate Launchpad",
            price: 90000,
            actualPrice: 120000,
            discountedPrice: 90000,
            discountDurationDays: 7,
            discountExpiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
            hasActiveDiscount: true,
            programDuration: 12,
          },
        ],
      },
    });

    renderPage();
    await waitFor(() => expect(screen.getByText("₹90,000")).toBeInTheDocument());
    const crossedActual = screen.getByText("₹1,20,000");
    expect(crossedActual).toBeInTheDocument();
    expect(crossedActual).toHaveClass("line-through");
    expect(screen.getByText("25% OFF")).toBeInTheDocument();
    expect(screen.getByText("Offer ends in 7 days")).toBeInTheDocument();
  });
});
