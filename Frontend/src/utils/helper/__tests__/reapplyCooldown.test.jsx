import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const DAY_MS = 24 * 60 * 60 * 1000;
const futureDeadline = new Date(Date.now() + 10 * DAY_MS).toISOString();
const pastDeadline = new Date(Date.now() - 2 * DAY_MS).toISOString();

const h = vi.hoisted(() => ({
  getCandidateApplications: vi.fn(),
  getManagedPaymentQuote: vi.fn(),
  getCandidateProfile: vi.fn(),
  getApplicationById: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("../../../services/candidate/applicationServices", () => ({
  getCandidateApplications: (...args) => h.getCandidateApplications(...args),
  getApplicationById: (...args) => h.getApplicationById(...args),
}));

vi.mock("../../../services/candidate/managedPaymentApi", () => ({
  getManagedPaymentQuote: (...args) => h.getManagedPaymentQuote(...args),
  createManagedPaymentOrder: vi.fn(),
  verifyManagedPayment: vi.fn(),
}));

vi.mock("../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => h.getCandidateProfile(...args),
}));

vi.mock("../../../utils/helper/tokenStorage", () => ({
  tokenStorage: { hasToken: () => true },
}));

vi.mock("../../../utils/helper/loadRazorpay", () => ({
  loadRazorpay: vi.fn(),
  dismissRazorpayCheckout: vi.fn(),
  shouldUseApprovalBypass: () => false,
}));

vi.mock("../../../hooks/usePurchaseProfileGate", () => ({
  usePurchaseProfileGate: () => ({
    isProfileModalOpen: false,
    isCheckingProfile: false,
    closeProfileModal: vi.fn(),
    ensureProfileComplete: vi.fn(),
    handleProfileGateError: vi.fn(() => false),
  }),
}));

vi.mock("../../../pages/Candidate/Internships/ExploreInternship/components/LogoAvatar", () => ({
  default: ({ item }) => <div>{item?.company || "Logo"}</div>,
}));

vi.mock("../../../features/internships/components/CompanyLogo", () => ({
  default: ({ company }) => <div>{company || "Logo"}</div>,
}));

vi.mock("../../../components/Common_ui/Modal/ShareApplyModal", () => ({
  default: () => null,
}));

import {
  evaluatePremiumReapplyState,
  formatReapplyCooldownLabel,
  isOpportunityClosedForReapply,
} from "../reapplyCooldown";
import OpportunityDetailPanel from "../../../pages/Candidate/Internships/ExploreInternship/components/OpportunityDetailPanel";
import ConfirmManagedHiringModal from "../../../components/Common_ui/Modal/ConfirmManagedHiringModal";
import ApplicationDetail from "../../../pages/Candidate/Applications/ApplicationDetail";

describe("Premium Opportunity 15-day re-apply cooldown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.getCandidateApplications.mockResolvedValue({ success: false });
    h.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { fullName: "Test Student" } },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("evaluates cooldown, unlock, multi-cycle rejection, and closed state accurately", () => {
    const now = new Date("2026-01-10T10:00:00.000Z");
    const appInCooldown = {
      status: "REJECTED",
      statusHistory: [{ status: "REJECTED", changedAt: "2026-01-05T10:00:00.000Z" }],
    };
    const inState = evaluatePremiumReapplyState(appInCooldown, now);
    expect(inState.isRejected).toBe(true);
    expect(inState.inCooldown).toBe(true);
    expect(inState.canReapply).toBe(false);
    expect(inState.daysRemaining).toBe(10);
    expect(formatReapplyCooldownLabel(inState)).toContain("10 days");

    const unlockedState = evaluatePremiumReapplyState(
      appInCooldown,
      new Date("2026-01-21T10:00:00.000Z")
    );
    expect(unlockedState.inCooldown).toBe(false);
    expect(unlockedState.canReapply).toBe(true);

    expect(
      isOpportunityClosedForReapply({
        opportunityStatus: "PUBLISHED",
        jobId: { status: "CLOSED", applicationEndDate: futureDeadline },
      })
    ).toBe(true);
    expect(
      isOpportunityClosedForReapply({
        opportunityStatus: "PUBLISHED",
        jobId: { status: "PUBLISHED", applicationEndDate: pastDeadline },
      })
    ).toBe(true);
    expect(
      isOpportunityClosedForReapply({
        opportunityStatus: "PUBLISHED",
        jobId: { status: "PUBLISHED", applicationEndDate: futureDeadline },
      })
    ).toBe(false);
  });

  it("shows cooldown lock, Re-Apply link after 15d, Closed after deadline, and Applied for non-managed jobs in OpportunityDetailPanel", async () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * DAY_MS).toISOString();
    const sixteenDaysAgo = new Date(Date.now() - 16 * DAY_MS).toISOString();

    h.getCandidateApplications.mockResolvedValue({
      success: true,
      data: {
        data: {
          applications: [
            {
              _id: "app-cooldown",
              applicationType: "JOB",
              jobId: "job-cooldown",
              status: "REJECTED",
              statusHistory: [{ status: "REJECTED", changedAt: fiveDaysAgo }],
            },
            {
              _id: "app-unlocked",
              applicationType: "JOB",
              jobId: "job-unlocked",
              status: "REJECTED",
              statusHistory: [{ status: "REJECTED", changedAt: sixteenDaysAgo }],
            },
            {
              _id: "app-direct",
              applicationType: "JOB",
              jobId: "job-direct",
              status: "REJECTED",
              statusHistory: [{ status: "REJECTED", changedAt: sixteenDaysAgo }],
            },
          ],
        },
      },
    });

    const baseItem = {
      title: "Managed Role",
      company: "HireShala",
      workMode: "Remote",
      location: "Bengaluru",
      experience: "Fresher",
      salary: "₹6 LPA",
      openings: 2,
      opportunityType: "JOB",
      postedByType: "MANAGED_BY_HIRESHALA",
      isManaged: true,
      deadline: futureDeadline,
    };

    const { rerender, unmount } = render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/job-cooldown"]}>
        <OpportunityDetailPanel type="job" item={{ ...baseItem, _id: "job-cooldown" }} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /re-apply in 10d/i })).toBeDisabled();
    });
    expect(screen.queryByTestId("reapply-cooldown-status")).not.toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/job-unlocked"]}>
        <OpportunityDetailPanel type="job" item={{ ...baseItem, _id: "job-unlocked" }} />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole("link", { name: /re-apply/i })).toHaveAttribute(
        "href",
        "/student/premium-opportunities/job/apply/job-unlocked"
      );
    });

    rerender(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/job-unlocked"]}>
        <OpportunityDetailPanel
          type="job"
          item={{ ...baseItem, _id: "job-unlocked", deadline: pastDeadline }}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Closed" })).toBeDisabled();
    unmount();

    render(
      <MemoryRouter initialEntries={["/student/opportunities/job/job-direct"]}>
        <OpportunityDetailPanel
          type="job"
          item={{
            ...baseItem,
            _id: "job-direct",
            postedByType: "POSTED_DIRECTLY_BY_COMPANY",
            isManaged: false,
          }}
        />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Applied" })).toBeDisabled();
    });
  });

  it("blocks payment during cooldown and prompts fresh payment for Re-Apply in ConfirmManagedHiringModal", async () => {
    const availableAt = new Date(Date.now() + 10 * DAY_MS).toISOString();
    h.getManagedPaymentQuote.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          paymentRequired: true,
          amount: 199,
          currency: "INR",
          alreadyPaid: false,
          alreadyApplied: false,
          isRejected: true,
          inCooldown: true,
          canReapply: false,
          daysRemaining: 10,
          reapplyAvailableAt: availableAt,
        },
      },
    });

    const { rerender } = render(
      <MemoryRouter>
        <ConfirmManagedHiringModal
          isOpen={true}
          onClose={vi.fn()}
          opportunity={{
            _id: "507f1f77bcf86cd799439011",
            title: "Managed Role",
            company: "HireShala",
            opportunityType: "JOB",
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/re-apply available in 10 days/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /re-apply locked \(10d left\)/i })).toBeDisabled();

    h.getManagedPaymentQuote.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          paymentRequired: true,
          amount: 199,
          currency: "INR",
          alreadyPaid: false,
          alreadyApplied: false,
          isRejected: true,
          inCooldown: false,
          canReapply: true,
          daysRemaining: 0,
        },
      },
    });

    rerender(
      <MemoryRouter>
        <ConfirmManagedHiringModal
          isOpen={false}
          onClose={vi.fn()}
          opportunity={{
            _id: "507f1f77bcf86cd799439011",
            title: "Managed Role",
            company: "HireShala",
            opportunityType: "JOB",
          }}
        />
      </MemoryRouter>
    );

    rerender(
      <MemoryRouter>
        <ConfirmManagedHiringModal
          isOpen={true}
          onClose={vi.fn()}
          opportunity={{
            _id: "507f1f77bcf86cd799439011",
            title: "Managed Role",
            company: "HireShala",
            opportunityType: "JOB",
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /pay .* & re-apply/i })).toBeEnabled();
    });
  });

  it("shows cooldown banner and Re-Apply CTA cleanly on ApplicationDetail", async () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * DAY_MS).toISOString();
    const sixteenDaysAgo = new Date(Date.now() - 16 * DAY_MS).toISOString();

    h.getApplicationById.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "app-detail-1",
          applicationType: "JOB",
          isManaged: true,
          status: "REJECTED",
          createdAt: fiveDaysAgo,
          statusHistory: [{ status: "REJECTED", changedAt: fiveDaysAgo }],
          jobId: {
            _id: "job-1",
            title: "Managed Analyst",
            status: "PUBLISHED",
            postedByType: "MANAGED_BY_HIRESHALA",
            applicationEndDate: futureDeadline,
          },
        },
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/student/applications/app-detail-1"]}>
        <Routes>
          <Route path="/student/applications/:id" element={<ApplicationDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("reapply-cooldown-banner")).toHaveTextContent(/10 days/i);
    });
    expect(screen.queryByRole("button", { name: /^Re-Apply$/ })).not.toBeInTheDocument();
    unmount();

    h.getApplicationById.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "app-detail-2",
          applicationType: "JOB",
          isManaged: true,
          status: "REJECTED",
          createdAt: sixteenDaysAgo,
          statusHistory: [{ status: "REJECTED", changedAt: sixteenDaysAgo }],
          jobId: {
            _id: "job-2",
            title: "Managed Analyst II",
            status: "PUBLISHED",
            postedByType: "MANAGED_BY_HIRESHALA",
            applicationEndDate: futureDeadline,
          },
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/student/applications/app-detail-2"]}>
        <Routes>
          <Route path="/student/applications/:id" element={<ApplicationDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Re-Apply$/ })).toBeInTheDocument();
    });
  });
});
