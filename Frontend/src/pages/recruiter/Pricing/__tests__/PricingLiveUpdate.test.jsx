import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const {
  mockGetRecruiterPlans,
  mockGetRecruiterQuota,
  mockSubscribe,
  listeners,
} = vi.hoisted(() => {
  const listenersSet = new Set();
  return {
    mockGetRecruiterPlans: vi.fn(),
    mockGetRecruiterQuota: vi.fn(),
    listeners: listenersSet,
    mockSubscribe: vi.fn((cb) => {
      listenersSet.add(cb);
      return () => listenersSet.delete(cb);
    }),
  };
});

vi.mock("../../../../services/recruiter/recruiter-profile", () => ({
  getRecruiterPlans: mockGetRecruiterPlans,
  getRecruiterQuota: mockGetRecruiterQuota,
}));

vi.mock("../../../../hooks/useProgramPricing", () => ({
  default: () => ({
    freeJobPost: { jobPostsPerMonth: 5, postLiveDuration: 30, applicationsPerJob: 50 },
    paidJobPost: { price: 299, visibilityDuration: 30, applicationsPerJob: 5000 },
  }),
  subscribeToPricingUpdates: mockSubscribe,
}));

import Pricing from "../Pricing";

describe("Recruiter Pricing live Free & Custom plan updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    sessionStorage.clear();
  });

  it("updates Free and Custom plan limits dynamically without page refresh", async () => {
    mockGetRecruiterPlans.mockResolvedValue({
      success: true,
      data: {
        data: [
          { id: "free", name: "Free", postsPerMonth: 5, visibilityDays: 30, applicationsPerPost: 50 },
        ],
      },
    });
    mockGetRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 5,
          used: 0,
          remaining: 5,
          appsPerPost: 50,
          planType: "Default",
          currentPlan: "Free",
        },
      },
    });

    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/5 job or internship posts per month/i)).toBeInTheDocument();
      expect(screen.getByText(/Up to 50 applications per post/i)).toBeInTheDocument();
    });

    // Simulate admin switching recruiter to Custom Plan with 12 posts & 250 apps
    mockGetRecruiterPlans.mockResolvedValue({
      success: true,
      data: {
        data: [
          { id: "free", name: "Free", postsPerMonth: 12, visibilityDays: 30, applicationsPerPost: 250 },
        ],
      },
    });
    mockGetRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 12,
          used: 0,
          remaining: 12,
          appsPerPost: 250,
          planType: "Custom",
          currentPlan: "Custom Plan",
        },
      },
    });

    await act(async () => {
      listeners.forEach((cb) => cb());
    });

    await waitFor(() => {
      expect(screen.getByText(/12 job or internship posts per month/i)).toBeInTheDocument();
      expect(screen.getByText(/Up to 250 applications per post/i)).toBeInTheDocument();
      expect(screen.getByText(/12 of 12 custom credits left/i)).toBeInTheDocument();
    });
  });

  it("shows both Free and Starter as unavailable in real time when both services are disabled", async () => {
    mockGetRecruiterPlans.mockResolvedValue({
      success: true,
      data: {
        data: [
          { id: "free", name: "Free", isActive: true, postsPerMonth: 5, visibilityDays: 30, applicationsPerPost: 50 },
          { id: "starter", name: "Starter", isActive: true, price: 299, visibilityDays: 30, applicationsPerPost: 5000 },
        ],
      },
    });
    mockGetRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 5,
          used: 0,
          remaining: 5,
          appsPerPost: 50,
          planType: "Default",
          currentPlan: "Free",
        },
      },
    });

    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Post Jobs Free/i })).not.toBeDisabled();
      expect(screen.getByRole("button", { name: /Post a Job with Starter/i })).not.toBeDisabled();
    });

    mockGetRecruiterPlans.mockResolvedValue({
      success: true,
      data: {
        data: [
          { id: "free", name: "Free", isActive: false, disabledDescription: "Free paused", postsPerMonth: 0, visibilityDays: 30, applicationsPerPost: 50 },
          { id: "starter", name: "Starter", isActive: false, disabledDescription: "Starter paused", price: 299, visibilityDays: 30, applicationsPerPost: 5000 },
        ],
      },
    });
    mockGetRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 0,
          used: 0,
          remaining: 0,
          appsPerPost: 0,
          planType: "Default",
          isQuotaDisabled: true,
          disabledNote: "Free paused",
          currentPlan: "Free",
        },
      },
    });

    await act(async () => {
      listeners.forEach((cb) => cb());
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Free Posting Unavailable/i })).toBeDisabled();
      expect(screen.getByRole("button", { name: /Starter Plan Unavailable/i })).toBeDisabled();
    });
  });
});
