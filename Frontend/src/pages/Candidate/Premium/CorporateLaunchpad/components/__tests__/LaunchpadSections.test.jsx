import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import WhatYouBuild from "../WhatYouBuild";
import TwelveMonthJourney from "../TwelveMonthJourney";
import ProgramInvestment from "../ProgramInvestment";
import CorporateFaqSection from "../CorporateFaqSection";

const programData = {
  price: 120000,
  registrationCharge: 5000,
  deploymentCommitment: 45,
  isActive: true,
};

describe("WhatYouBuild", () => {
  afterEach(cleanup);

  it("shows the deployment commitment from the admin's setting", () => {
    render(<WhatYouBuild programData={programData} />);

    expect(screen.getByText("45-Day Deployment Commitment")).toBeInTheDocument();
    expect(screen.getByText(/within 45 days of the defined registration start date/)).toBeInTheDocument();
  });

  it("falls back to 60 days when nothing is set", () => {
    render(<WhatYouBuild />);

    expect(screen.getByText("60-Day Deployment Commitment")).toBeInTheDocument();
  });

  it("lists the six benefits, numbered", () => {
    render(<WhatYouBuild programData={programData} />);

    for (const number of ["01", "02", "03", "04", "05", "06"]) {
      expect(screen.getByText(number)).toBeInTheDocument();
    }
    expect(screen.getByText("Practical Skill Development")).toBeInTheDocument();
    expect(screen.getByText("Partner Company Deployment")).toBeInTheDocument();
  });
});

describe("TwelveMonthJourney", () => {
  afterEach(cleanup);

  it("explains the four steps with the registration fee and the commitment days", () => {
    render(<TwelveMonthJourney programData={programData} />);

    expect(screen.getByText("STEP 01")).toBeInTheDocument();
    expect(screen.getByText("STEP 04")).toBeInTheDocument();
    expect(screen.getByText("Submit your details and pay the ₹5,000 registration fee.")).toBeInTheDocument();
    expect(screen.getByText("Within 45 days")).toBeInTheDocument();
    expect(screen.getByText("45-day commitment")).toBeInTheDocument();
  });

  it("does not invent a fee when no program data is given", () => {
    render(<TwelveMonthJourney />);

    expect(screen.getByText(/complete the registration payment once the fee is published/i)).toBeInTheDocument();
    expect(screen.queryByText(/₹1,000/)).not.toBeInTheDocument();
    expect(screen.getByText("Within 60 days")).toBeInTheDocument();
  });
});

describe("ProgramInvestment", () => {
  afterEach(cleanup);

  it("shows the fee summary worked out from the admin's prices", () => {
    render(<ProgramInvestment programData={programData} onEnroll={vi.fn()} onAsk={vi.fn()} />);

    expect(screen.getByText("Pay ₹5,000 to register")).toBeInTheDocument();
    expect(screen.getAllByText("₹1,15,000").length).toBeGreaterThan(0);
    expect(screen.getByText("− ₹5,000")).toBeInTheDocument();
    expect(screen.getByText(/within 45 days/)).toBeInTheDocument();
  });

  it("offers to register while the program is open and calls the right handlers", () => {
    const onEnroll = vi.fn();
    const onAsk = vi.fn();
    render(<ProgramInvestment programData={programData} onEnroll={onEnroll} onAsk={onAsk} />);

    fireEvent.click(screen.getByRole("button", { name: /register for ₹5,000/i }));
    fireEvent.click(screen.getByRole("button", { name: /ask about fees/i }));

    expect(onEnroll).toHaveBeenCalledTimes(1);
    expect(onAsk).toHaveBeenCalledTimes(1);
  });

  it("shows a notice button instead when the program is closed", () => {
    render(
      <ProgramInvestment programData={{ ...programData, isActive: false }} onEnroll={vi.fn()} onAsk={vi.fn()} />
    );

    expect(screen.getByRole("button", { name: /view notice/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /register for/i })).not.toBeInTheDocument();
  });

  it("treats a registration charge above the program fee as unavailable", () => {
    render(
      <ProgramInvestment
        programData={{ ...programData, price: 1000, registrationCharge: 5000 }}
        onEnroll={vi.fn()}
        onAsk={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Pricing is not available right now/i)
    ).toBeInTheDocument();
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();
  });
});

describe("Dynamic Deployment Commitment disclaimers", () => {
  afterEach(cleanup);

  it.each([30, 60, 120])(
    "renders %i-Day Deployment Commitment dynamically in disclaimer and FAQ",
    (days) => {
      const dynamicProgram = { ...programData, deploymentCommitment: days };

      render(<WhatYouBuild programData={dynamicProgram} />);
      expect(screen.getByText(`${days}-Day Deployment Commitment`)).toBeInTheDocument();
      expect(
        screen.getByText(
          new RegExp(`within ${days} days of the defined registration start date`)
        )
      ).toBeInTheDocument();

      cleanup();

      render(<CorporateFaqSection programData={dynamicProgram} />);
      fireEvent.click(
        screen.getByRole("button", {
          name: new RegExp(`what does the ${days}-day deployment commitment mean`, "i"),
        })
      );
      expect(
        screen.getByText(
          new RegExp(`within ${days} days of the defined registration start date`)
        )
      ).toBeInTheDocument();
    }
  );
});
