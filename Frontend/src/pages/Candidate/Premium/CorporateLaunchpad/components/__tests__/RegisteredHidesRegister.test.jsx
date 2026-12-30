import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const getStatus = vi.hoisted(() => vi.fn());

vi.mock("../../../../../../services/candidate/corporateLaunchpadServices", () => ({
  getCorporateLaunchpadStatus: getStatus,
}));

vi.mock("../../../../../../hooks/useProgramPricing", () => ({
  default: () => ({
    corporateLaunchpad: {
      name: "Corporate Launchpad",
      price: 120000,
      registrationCharge: 5000,
      programDuration: 12,
      isActive: true,
      profiles: [],
    },
  }),
}));

import CorporateLaunchpad from "../../CorporateLaunchpad";
import CorporateHeroBanner from "../CorporateHeroBanner";
import CorporateCtaBar from "../CorporateCtaBar";
import ProgramInvestment from "../ProgramInvestment";

const reply = (data) => ({ success: true, data: { data } });

const registeredStatus = (code = "ONGOING") => ({
  registered: true,
  enrollmentId: "LPE-2026-0009",
  status: { code, label: "Approved" },
  history: [{ key: "registered", label: "Registered", date: "2026-12-01T10:00:00.000Z", state: "done" }],
});

const registerButtons = () => [
  ...screen.queryAllByRole("button", { name: /register now/i }),
  ...screen.queryAllByRole("button", { name: /begin registration/i }),
  ...screen.queryAllByRole("button", { name: /register for/i }),
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <CorporateLaunchpad />
    </MemoryRouter>
  );

describe("Corporate Launchpad page for a candidate who has registered", () => {
  beforeEach(() => getStatus.mockReset());
  afterEach(cleanup);

  it("offers every register button to someone who has not registered", async () => {
    getStatus.mockResolvedValue(reply({ registered: false }));

    renderPage();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    // Hero (Register Now + Begin Registration), the investment box and the bottom bar.
    expect(registerButtons()).toHaveLength(4);
  });

  it("shows the enrollment overview and hides every register button once registered, while keeping enquire button", async () => {
    getStatus.mockResolvedValue(reply(registeredStatus()));

    renderPage();

    expect((await screen.findAllByText("LPE-2026-0009")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Your enrollment overview")).toBeInTheDocument();
    await waitFor(() => expect(registerButtons()).toHaveLength(0));
    expect(screen.getByRole("button", { name: /enquire now/i })).toBeInTheDocument();
  });

  it("hides them for an approved, a pending and a rejected registration alike", async () => {
    for (const code of ["PENDING", "ONGOING", "COMPLETED", "REJECTED"]) {
      cleanup();
      getStatus.mockResolvedValue(reply(registeredStatus(code)));

      renderPage();

      expect((await screen.findAllByText("LPE-2026-0009")).length).toBeGreaterThanOrEqual(1);
      await waitFor(() => expect(registerButtons()).toHaveLength(0));
    }
  });

  it("keeps the register buttons when the status request fails, so nobody is locked out", async () => {
    // What the real service returns when the request fails: it never throws.
    getStatus.mockResolvedValue({ success: false, error: "offline" });

    renderPage();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    await waitFor(() => expect(registerButtons()).toHaveLength(4));
  });

  it("does not flash register buttons while initial status check is still pending", async () => {
    let resolveStatus;
    getStatus.mockReturnValue(
      new Promise((resolve) => {
        resolveStatus = resolve;
      })
    );

    renderPage();

    expect(screen.getByLabelText("Loading Corporate Launchpad")).toBeInTheDocument();
    expect(registerButtons()).toHaveLength(0);

    resolveStatus(reply(registeredStatus()));

    expect((await screen.findAllByText("LPE-2026-0009")).length).toBeGreaterThanOrEqual(1);
    expect(registerButtons()).toHaveLength(0);
  });
});

describe("the sections on their own", () => {
  afterEach(cleanup);

  const programData = { price: 120000, registrationCharge: 5000, isActive: true };

  it("show their register button by default and drop it when told the candidate has registered", () => {
    const { rerender } = render(
      <>
        <CorporateHeroBanner onApply={vi.fn()} onQuestion={vi.fn()} programData={programData} />
        <ProgramInvestment onEnroll={vi.fn()} onAsk={vi.fn()} programData={programData} />
        <CorporateCtaBar onRegister={vi.fn()} onTalk={vi.fn()} programData={programData} />
      </>
    );
    expect(registerButtons()).toHaveLength(4);

    rerender(
      <>
        <CorporateHeroBanner onApply={vi.fn()} onQuestion={vi.fn()} programData={programData} isRegistered />
        <ProgramInvestment onEnroll={vi.fn()} onAsk={vi.fn()} programData={programData} isRegistered />
        <CorporateCtaBar onRegister={vi.fn()} onTalk={vi.fn()} programData={programData} isRegistered />
      </>
    );
    expect(registerButtons()).toHaveLength(0);
  });

  it("still lets a candidate ask a question after registering", () => {
    const onQuestion = vi.fn();
    render(<CorporateHeroBanner onApply={vi.fn()} onQuestion={onQuestion} programData={programData} isRegistered />);

    fireEvent.click(screen.getByRole("button", { name: /help & enquiry/i }));

    expect(onQuestion).toHaveBeenCalled();
  });
});
