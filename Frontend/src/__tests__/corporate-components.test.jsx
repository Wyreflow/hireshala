
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/" }),
  useParams: () => ({}),
}));

vi.mock("../components/Common_ui/Select/Select", () => ({
  default: ({ label, value, onChange, options = [], error }) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Select</option>
        {options.map((option) => {
          const optionValue =
            typeof option === "string" ? option : option.value;
          const optionLabel =
            typeof option === "string" ? option : option.label;

          return (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          );
        })}
      </select>
      {error && <span>{error}</span>}
    </label>
  ),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    __esModule: true,
  },
}));

import CorporateCtaBar from "../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateCtaBar";
import CorporateFaqSection from "../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateFaqSection";
import CorporateHeroBanner from "../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateHeroBanner";
import CorporateRegistrationModal from "../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateRegistrationModal";
import ProgramInvestment from "../pages/Candidate/Premium/CorporateLaunchpad/components/ProgramInvestment";
import TwelveMonthJourney from "../pages/Candidate/Premium/CorporateLaunchpad/components/TwelveMonthJourney";
import WhatYouBuild from "../pages/Candidate/Premium/CorporateLaunchpad/components/WhatYouBuild";

const data = {
  name: "Career Launchpad",
  price: 120000,
  registrationCharge: 1000,
  programDuration: 12,
  candidateWaitlist: 500,
  deploymentCommitment: 60,
  description: "Practical career program",
  isActive: true,
};

describe("Corporate presentational components", () => {
  it("covers CTA available/disabled labels and callbacks", () => {
    const onRegister = vi.fn();
    const onTalk = vi.fn();

    const { rerender } = render(
      <CorporateCtaBar
        onRegister={onRegister}
        onTalk={onTalk}
        programData={data}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /register now/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /help & enquiry/i })
    );

    expect(onRegister).toHaveBeenCalled();
    expect(onTalk).toHaveBeenCalled();

    rerender(
      <CorporateCtaBar
        onRegister={onRegister}
        onTalk={onTalk}
        programData={{ ...data, isActive: false }}
      />
    );

    expect(
      screen.getByRole("button", { name: /view notice/i })
    ).toBeInTheDocument();
  });

  it("renders FAQ content and toggles open/closed questions", () => {
    render(<CorporateFaqSection programData={data} />);

    expect(
      screen.getByText(/you pay ₹1,000 at registration/i)
    ).toBeInTheDocument();

    const second = screen.getByRole("button", {
      name: /what does the 60-day deployment commitment mean/i,
    });

    fireEvent.click(second);

    expect(
      screen.getByText(
        /Hireshala commits to deploying eligible registered candidates/i
      )
    ).toBeInTheDocument();

    fireEvent.click(second);

    expect(
      screen.queryByText(
        /Hireshala commits to deploying eligible registered candidates/i
      )
    ).not.toBeInTheDocument();
  });

  it("uses defaults when Corporate components receive no program data", () => {
    render(
      <CorporateHeroBanner
        onExplore={vi.fn()}
        onQuestion={vi.fn()}
        onApply={vi.fn()}
      />
    );

    expect(screen.getByText("Corporate Launchpad")).toBeInTheDocument();
    expect(
      screen.getAllByText(/Pricing is not available right now/i).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();

    cleanup();

    render(<ProgramInvestment onEnroll={vi.fn()} onAsk={vi.fn()} />);

    expect(
      screen.getByText(/Pricing is not available right now/i)
    ).toBeInTheDocument();
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();

    cleanup();

    render(<TwelveMonthJourney />);

    expect(screen.getAllByText(/60 days/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/complete the registration payment once the fee is published/i)
    ).toBeInTheDocument();

    cleanup();

    render(<WhatYouBuild />);

    expect(
      screen.getByText("Partner Company Deployment")
    ).toBeInTheDocument();
  });

  it("renders custom data and fires hero/investment callbacks", () => {
    const onApply = vi.fn();
    const onQuestion = vi.fn();
    const onEnroll = vi.fn();
    const onAsk = vi.fn();

    render(
      <CorporateHeroBanner
        onExplore={vi.fn()}
        onQuestion={onQuestion}
        onApply={onApply}
        programData={{ ...data, isActive: false }}
      />
    );

    expect(screen.getByText("View Notice")).toBeInTheDocument();

    expect(
      screen.getByText((_, element) =>
        element?.textContent?.includes("₹1,19,000") &&
        element.children.length === 0
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /view notice/i })
    );

    fireEvent.click(
      screen.getByRole("button", { name: /help & enquiry/i })
    );

    expect(onApply).toHaveBeenCalled();
    expect(onQuestion).toHaveBeenCalled();

    cleanup();

    render(
      <ProgramInvestment
        onEnroll={onEnroll}
        onAsk={onAsk}
        programData={{ ...data, isActive: false }}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /view notice/i })
    );

    fireEvent.click(
      screen.getByRole("button", { name: /ask about fees/i })
    );

    expect(onEnroll).toHaveBeenCalled();
    expect(onAsk).toHaveBeenCalled();
  });
});

vi.mock("../utils/helper/loadRazorpay", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    loadRazorpay: vi.fn(),
  };
});

vi.mock("../services/student/corporateLaunchpadPayment.service", () => ({
  getCareerLaunchpadQuote: vi.fn(),
  createCareerLaunchpadOrder: vi.fn(),
  verifyCareerLaunchpadPayment: vi.fn(),
}));

import { loadRazorpay } from "../utils/helper/loadRazorpay";
import {
  createCareerLaunchpadOrder,
} from "../services/student/corporateLaunchpadPayment.service";

describe("CorporateRegistrationModal", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <CorporateRegistrationModal
        isOpen={false}
        onClose={vi.fn()}
      />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders pricing details and handles close actions", async () => {
    const onClose = vi.fn();
    render(
      <CorporateRegistrationModal
        isOpen
        onClose={onClose}
        programData={{
          name: "Corporate Launchpad Pro",
          price: 150000,
          registrationCharge: 2000,
        }}
      />
    );

    expect(screen.getByText("Start Your Corporate Career Journey")).toBeInTheDocument();
    expect(screen.getAllByText(/₹2,000/).length).toBeGreaterThan(0);

    const closeBtn = screen.getByRole("button", { name: /close modal/i });
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /dismiss backdrop/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("handles payment initiation when clicking Proceed to Pay", async () => {
    createCareerLaunchpadOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_corp_1", amount: 1000, keyId: "rzp_test_123" } },
    });
    loadRazorpay.mockResolvedValueOnce(false);

    render(
      <CorporateRegistrationModal
        isOpen
        onClose={vi.fn()}
        programData={{
          price: 100000,
          registrationCharge: 1000,
          profiles: [{ profileName: "Software Development", locationAndWorkmode: "Hybrid | Bengaluru" }],
        }}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/enter your full name/i), {
      target: { value: "Aditi Sharma" },
    });
    fireEvent.change(screen.getByPlaceholderText(/10-digit mobile/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByPlaceholderText(/enter your email/i), {
      target: { value: "aditi@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/candidate type/i), {
      target: { value: "Fresher" },
    });
    fireEvent.change(screen.getByLabelText(/qualification \/ course/i), {
      target: { value: "B.Tech / B.E." },
    });
    fireEvent.change(screen.getByLabelText(/preferred career domain/i), {
      target: { value: "Software Development" },
    });
    fireEvent.change(screen.getByLabelText(/when can you start/i), {
      target: { value: "Immediately" },
    });
    fireEvent.click(screen.getByRole("checkbox"));

    const payBtn = screen.getByRole("button", { name: /proceed to pay/i });
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(loadRazorpay).toHaveBeenCalled();
    });
  });
});

