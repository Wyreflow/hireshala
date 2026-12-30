import "@testing-library/jest-dom/vitest";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import LaunchpadEnrollmentOverview from "../LaunchpadEnrollmentOverview";

const pendingEnrollment = {
  registered: true,
  enrollmentId: "LPE-2026-0009",
  selectedProfile: "Product & Business Analyst",
  registrationDate: "2026-12-29T10:00:00.000Z",
  couponCode: "WELCOME2000",
  discountAmount: 2000,
  publishedProgramFee: 120000,
  commitmentDays: 60,
  daysPassed: 21,
  remainingDays: 39,
  status: { code: "PENDING", label: "Not Approved" },
  fees: {
    currency: "INR",
    total: 118000,
    paid: 1000,
    remaining: 117000,
    registrationPaid: 1000,
    installmentsPaid: 0,
  },
  history: [
    {
      key: "registered",
      label: "Registered and paid the registration fee",
      date: "2026-12-29T10:00:00.000Z",
      state: "done",
    },
    {
      key: "review",
      label: "Reviewed by the Hireshala team",
      date: null,
      state: "current",
    },
    {
      key: "decision",
      label: "Approved for deployment",
      date: null,
      state: "upcoming",
    },
    {
      key: "completed",
      label: "Program payment completed",
      date: null,
      state: "upcoming",
    },
  ],
};

describe("LaunchpadEnrollmentOverview", () => {
  afterEach(cleanup);

  it("renders enrollment details, fee summary, commitment progress, and 4-step tracker", () => {
    render(<LaunchpadEnrollmentOverview info={pendingEnrollment} />);

    expect(screen.getByText("Your enrollment overview")).toBeInTheDocument();
    expect(screen.getAllByText("LPE-2026-0009").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Product & Business Analyst").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Approval Pending").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("WELCOME2000")).toBeInTheDocument();
    expect(screen.getAllByText("₹1,18,000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("₹1,17,000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("60-Day Deployment Commitment")).toBeInTheDocument();
    expect(screen.getByText("39")).toBeInTheDocument();
    expect(screen.getByText("days left out of 60")).toBeInTheDocument();
    expect(screen.getByText("Enrollment progress tracker")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 steps done")).toBeInTheDocument();
  });

  it("renders nothing when candidate is not registered", () => {
    const { container } = render(
      <LaunchpadEnrollmentOverview info={{ registered: false }} />
    );
    expect(container.firstChild).toBeNull();
  });
});
