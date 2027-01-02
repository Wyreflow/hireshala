import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockGetRecruiterQuota = vi.fn();
const mockGetRecruiterPlans = vi.fn();
const mockUseProgramPricing = vi.fn();
const mockNavigate = vi.fn();

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../../services/recruiter/recruiter-profile", () => ({
  getRecruiterQuota: (...args) => mockGetRecruiterQuota(...args),
  getRecruiterPlans: (...args) => mockGetRecruiterPlans(...args),
}));

vi.mock("../../../hooks/useProgramPricing", () => ({
  default: (...args) => mockUseProgramPricing(...args),
}));

import usePostingQuota from "../../../hooks/usePostingQuota";
import FreePlanUsageCard from "../Dashboard/component/FreePlanUsageCard";
import PublishingPlanModal from "../PostOpportunity/components/PublishingPlanModal";
import FormFooter from "../PostOpportunity/components/FormFooter";
import Pricing from "../Pricing/Pricing";

function QuotaHookProbe() {
  const quota = usePostingQuota();
  return (
    <div>
      <span data-testid="planType">{quota.planType}</span>
      <span data-testid="isDisabled">{String(quota.isQuotaDisabled)}</span>
      <span data-testid="disabledNote">{quota.disabledNote}</span>
      <span data-testid="appsPerPost">{String(quota.appsPerPost)}</span>
      <span data-testid="total">{quota.total}</span>
      <span data-testid="used">{quota.used}</span>
    </div>
  );
}

describe("Recruiter Plan Sync (Admin -> Recruiter UI)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseProgramPricing.mockReturnValue({
      freeJobPost: { jobPostsPerMonth: 5, postLiveDuration: 30, applicationsPerJob: 50 },
      paidJobPost: { price: 2999, visibilityDuration: 30, applicationsPerJob: "Unlimited" },
    });
    mockGetRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 10,
          used: 2,
          remaining: 8,
          appsPerPost: "unlimited",
          planType: "Custom",
          isQuotaDisabled: false,
          disabledNote: "",
          paidPrice: "₹2,999",
        },
      },
    });
    mockGetRecruiterPlans.mockResolvedValue({
      success: true,
      data: {
        data: [
          {
            id: "free",
            name: "Free",
            postsPerMonth: 10,
            visibilityDays: 30,
            applicationsPerPost: "unlimited",
          },
          {
            id: "starter",
            name: "Starter",
            price: 2999,
            visibilityDays: 30,
            applicationsPerPost: "unlimited",
          },
        ],
      },
    });
  });

  it("usePostingQuota parses planType, isQuotaDisabled, disabledNote, and unlimited appsPerPost", async () => {
    render(<QuotaHookProbe />);

    await waitFor(() => {
      expect(screen.getByTestId("planType").textContent).toBe("Custom");
    });
    expect(screen.getByTestId("isDisabled").textContent).toBe("false");
    expect(screen.getByTestId("appsPerPost").textContent).toBe("unlimited");
    expect(screen.getByTestId("total").textContent).toBe("10");
    expect(screen.getByTestId("used").textContent).toBe("2");
  });

  it("FreePlanUsageCard renders Active, Custom, Disabled, and Paused states", () => {
    const { rerender } = render(
      <MemoryRouter>
        <FreePlanUsageCard used={2} total={10} planType="Custom" isQuotaDisabled={false} />
      </MemoryRouter>
    );
    expect(screen.getByText("Custom Plan")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("2 of 10 free posts used this month")).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <FreePlanUsageCard
          used={0}
          total={0}
          planType="Disabled"
          isQuotaDisabled={true}
          disabledNote="Disabled for recruiter"
        />
      </MemoryRouter>
    );
    expect(screen.getByText("Free Plan")).toBeInTheDocument();
    expect(screen.getAllByText("Disabled").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Disabled for recruiter")).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <FreePlanUsageCard
          used={0}
          total={0}
          planType="Custom"
          isQuotaDisabled={true}
          disabledNote="Custom plan expired"
        />
      </MemoryRouter>
    );
    expect(screen.getByText("Paused")).toBeInTheDocument();
    expect(screen.getByText("Custom plan expired")).toBeInTheDocument();
  });

  it("PublishingPlanModal shows custom limits when active and blocks free option when disabled or exhausted", () => {
    const onSelectPlan = vi.fn();
    const { rerender } = render(
      <PublishingPlanModal
        isOpen={true}
        onClose={vi.fn()}
        onSelectPlan={onSelectPlan}
        opportunityType="job"
        freeLimit={15}
        usedCount={3}
        remainingCount={12}
        isQuotaDisabled={false}
        appsPerPost="unlimited"
      />
    );

    expect(screen.getByText("15 posts per month limit")).toBeInTheDocument();
    expect(screen.getByText("Unlimited applications per post")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Continue with Free (12 left)"));
    expect(onSelectPlan).toHaveBeenCalledWith("free");

    rerender(
      <PublishingPlanModal
        isOpen={true}
        onClose={vi.fn()}
        onSelectPlan={onSelectPlan}
        opportunityType="job"
        freeLimit={0}
        usedCount={0}
        remainingCount={0}
        isQuotaDisabled={true}
        disabledNote="Disabled for recruiter"
        appsPerPost={0}
      />
    );
    expect(screen.getAllByText("Disabled for recruiter").length).toBeGreaterThanOrEqual(1);

    rerender(
      <PublishingPlanModal
        isOpen={true}
        onClose={vi.fn()}
        onSelectPlan={onSelectPlan}
        opportunityType="internship"
        freeLimit={5}
        usedCount={5}
        remainingCount={0}
        isQuotaDisabled={false}
        appsPerPost={50}
      />
    );
    expect(screen.getByText("Free Limit Reached (5/5)")).toBeInTheDocument();
  });

  it("FormFooter renders dynamic application limit from quota", async () => {
    render(
      <MemoryRouter>
        <FormFooter
          opportunityType="Job"
          postingPlan="free"
          onSaveDraft={vi.fn()}
          showSummary={true}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Unlimited applications")).toBeInTheDocument();
    });
  });

  it("Pricing prioritizes per-recruiter server plans and disables Free CTA when quota is disabled", async () => {
    mockGetRecruiterQuota.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          currentPlan: "Disabled",
          total: 0,
          used: 0,
          remaining: 0,
          isQuotaDisabled: true,
          disabledNote: "Disabled by admin",
        },
      },
    });
    mockGetRecruiterPlans.mockResolvedValueOnce({
      success: true,
      data: {
        data: [
          {
            id: "free",
            name: "Free",
            postsPerMonth: 0,
            visibilityDays: 30,
            applicationsPerPost: "unlimited",
          },
          {
            id: "starter",
            name: "Starter",
            price: 2999,
            visibilityDays: 30,
            applicationsPerPost: "unlimited",
          },
        ],
      },
    });

    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Free Posting Disabled")).toBeInTheDocument();
    });
    expect(screen.getAllByText("Disabled").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Disabled by admin")).toBeInTheDocument();
    expect(screen.getByText("Free Posting Disabled")).toBeDisabled();
  });
});
