import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

const getStatus = vi.hoisted(() => vi.fn());
const programPricing = vi.hoisted(() => ({ corporateLaunchpad: null }));

vi.mock("../../../../../../services/candidate/corporateLaunchpadServices", () => ({
  getCorporateLaunchpadStatus: getStatus,
}));

vi.mock("../../../../../../hooks/useProgramPricing", () => ({
  default: () => programPricing,
}));

import LaunchpadStatusCard from "../LaunchpadStatusCard";

const reply = (data) => ({ success: true, data: { data } });

const status = (fees) => ({
  registered: true,
  enrollmentId: "LPE-2026-0007",
  selectedProfile: "Data Science",
  selectedCandidateType: "Student",
  status: { code: "ONGOING", label: "Approved/Payment Due" },
  fees,
  history: [
    { key: "registered", label: "Registered and paid the registration fee", date: "2026-12-01T10:00:00.000Z", state: "done" },
    { key: "review", label: "Reviewed by the Hireshala team", date: "2026-12-02T10:00:00.000Z", state: "done" },
    { key: "decision", label: "Approved for deployment", date: "2026-12-03T10:00:00.000Z", state: "done" },
    { key: "completed", label: "Program payment completed", date: null, state: "current" },
  ],
});

describe("Launchpad fee breakdown", () => {
  beforeEach(() => {
    getStatus.mockReset();
    programPricing.corporateLaunchpad = null;
  });
  afterEach(cleanup);

  it("shows paid, remaining and total, and the amount on the timeline steps", async () => {
    programPricing.corporateLaunchpad = { price: 135000 };
    getStatus.mockResolvedValue(
      reply(status({ currency: "INR", total: 120000, paid: 5000, remaining: 115000, registrationPaid: 5000, installmentsPaid: 0 }))
    );
    render(<LaunchpadStatusCard />);

    expect(await screen.findByLabelText("Program fee summary")).toBeInTheDocument();
    expect(screen.getByText("Amount Paid")).toBeInTheDocument();
    expect(screen.getByText("Remaining Amount")).toBeInTheDocument();
    expect(screen.getByText("Total Program Fee")).toBeInTheDocument();
    expect(screen.getByText("Current published program fee:")).toBeInTheDocument();
    expect(screen.getByText("\u20B91,35,000")).toBeInTheDocument();
    expect(screen.getByText("\u20B91,20,000")).toBeInTheDocument();
    expect(screen.getByText("\u20B95,000 paid")).toBeInTheDocument();
    expect(screen.getByText("\u20B91,15,000 remaining")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
    expect(screen.getByText("4% paid")).toBeInTheDocument();
  });

  it("says fully paid when nothing is left", async () => {
    getStatus.mockResolvedValue(
      reply(status({ currency: "INR", total: 120000, paid: 120000, remaining: 0, registrationPaid: 5000, installmentsPaid: 115000 }))
    );
    render(<LaunchpadStatusCard />);

    expect(await screen.findByText("All dues cleared")).toBeInTheDocument();
    expect(screen.queryByText(/\u20B9[\d,]+ remaining$/)).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });

  it("shows no amounts when the status has no fees", async () => {
    programPricing.corporateLaunchpad = null;
    getStatus.mockResolvedValue(reply(status(null)));
    render(<LaunchpadStatusCard />);

    await screen.findByText("Approved/Payment Due");
    expect(screen.queryByLabelText("Program fee summary")).not.toBeInTheDocument();
    expect(screen.queryByText(/remaining/i)).not.toBeInTheDocument();
  });
});
