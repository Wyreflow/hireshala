import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

let mockProgramPricing = {
  freeJobPost: { jobPostsPerMonth: 5, postLiveDuration: 30, applicationsPerJob: 50 },
  paidJobPost: { price: 2999, visibilityDuration: 30, applicationsPerJob: "Unlimited" },
};

vi.mock("../hooks/useProgramPricing", () => ({
  default: () => mockProgramPricing,
}));

vi.mock("../services/recruiter/recruiter-profile", () => ({
  getRecruiterPlans: vi.fn(),
  getRecruiterQuota: vi.fn(),
}));

import { getRecruiterPlans, getRecruiterQuota } from "../services/recruiter/recruiter-profile";
import Pricing from "../pages/recruiter/Pricing/Pricing";

describe("Recruiter Pricing Page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockProgramPricing = {
      freeJobPost: { jobPostsPerMonth: 5, postLiveDuration: 30, applicationsPerJob: 50 },
      paidJobPost: { price: 2999, visibilityDuration: 30, applicationsPerJob: "Unlimited" },
    };
    getRecruiterPlans.mockResolvedValue({
      success: true,
      data: [{ id: "starter", name: "starter", price: 2499 }],
    });
    getRecruiterQuota.mockResolvedValue({
      success: true,
      data: { total: 5, used: 1, remaining: 4, currentPlan: "starter" },
    });
  });

  it("renders plans & pricing header and handles button clicks", async () => {
    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    expect(screen.getByText("Plans & Pricing")).toBeInTheDocument();
    expect(screen.getByText("Find the right plan to connect with the talent your business needs.")).toBeInTheDocument();

    const freeBtn = screen.getByRole("button", { name: /Post Jobs Free/i });
    fireEvent.click(freeBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/recruiter/post-job", { state: { plan: "free" } });

    const starterBtn = screen.getByRole("button", { name: /Post a Job with Starter/i });
    fireEvent.click(starterBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/recruiter/post-job", { state: { plan: "starter" } });
  });

  it("falls back to server plan price when paidJobPost has no price", async () => {
    mockProgramPricing = {
      freeJobPost: null,
      paidJobPost: { price: null },
    };

    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("₹2,499")).toBeInTheDocument();
    });
  });
});
