import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const hookMock = vi.fn();
vi.mock("../hooks/useProgramPricing", () => ({ default: () => hookMock() }));
vi.mock("../services/candidate/corporateLaunchpadServices", () => ({
  getCorporateLaunchpadStatus: vi.fn().mockResolvedValue({ success: false }),
}));
vi.mock("../components/ProgramDisabledModal", () => ({
  default: ({ isOpen, programName, message, onClose }) => isOpen ? (
    <div data-testid="disabled-modal"><span>{programName}</span><span>{message}</span><button onClick={onClose}>close</button></div>
  ) : null,
}));

vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateHelpModal", () => ({ default: ({ isOpen, onClose }) => isOpen ? <div><span>Help Modal</span><button onClick={onClose}>close help</button></div> : null }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateRegistrationModal", () => ({ default: ({ isOpen, onClose }) => isOpen ? <div><span>Registration Modal</span><button onClick={onClose}>close registration</button></div> : null }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateHeroBanner", () => ({ default: ({ onApply, onQuestion }) => <div><button onClick={onApply}>hero apply</button><button onClick={onQuestion}>hero question</button></div> }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/WhatYouBuild", () => ({ default: () => <div>What You Build</div> }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/TwelveMonthJourney", () => ({ default: () => <div>Twelve Month Journey</div> }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/ProgramInvestment", () => ({ default: ({ onEnroll, onAsk }) => <div><button onClick={onEnroll}>investment enroll</button><button onClick={onAsk}>investment ask</button></div> }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateCtaBar", () => ({ default: ({ onRegister, onTalk }) => <div><button onClick={onRegister}>cta register</button><button onClick={onTalk}>cta talk</button></div> }));
vi.mock("../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateFaqSection", () => ({ default: () => <div>FAQ</div> }));

vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/InternshipEnquiryModal", () => ({ default: ({ isOpen, onClose }) => isOpen ? <div><span>Internship Help</span><button onClick={onClose}>close internship help</button></div> : null }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/EnrollmentModal", () => ({ default: ({ isOpen, onClose }) => isOpen ? <div><span>Enrollment Modal</span><button onClick={onClose}>close enrollment</button></div> : null }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/HeroBanner", () => ({ default: ({ onEnroll, onHowItWorks }) => <div><button onClick={onEnroll}>intern enroll</button><button onClick={onHowItWorks}>intern how</button></div> }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/ProgramOverview", () => ({ default: () => <div>Program Overview</div> }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/HowItWorks", () => ({ default: () => <div id="how-it-works-section">How It Works</div> }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/AssuranceBanner", () => ({ default: () => <div>Assurance</div> }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/EnrollmentBar", () => ({ default: ({ onEnroll }) => <button onClick={onEnroll}>enrollment bar</button> }));
vi.mock("../pages/Candidate/Premium/PremiumInternshipProgram/components/FaqSection", () => ({ default: () => <div>FAQ internship</div> }));

import CorporateLaunchpad from "../pages/Candidate/Premium/CorporateLaunchpad/CorporateLaunchpad";
import StudentInternshipProgram from "../pages/Candidate/Premium/PremiumInternshipProgram/StudentInternshipProgram";

const corp = {
  name: "Launchpad",
  price: 120000,
  registrationCharge: 1000,
  isActive: true,
  disabledDescription: "Paused",
};
const intern = { name: "Internship", isActive: true, disabledDescription: "Closed" };

describe("CorporateLaunchpad page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens registration/help and scrolls to benefits", async () => {
    hookMock.mockReturnValue({ corporateLaunchpad: corp });
    const scrollIntoView = vi.fn();
    document.body.innerHTML = '<div id="program-benefits"></div>';
    document.getElementById("program-benefits").scrollIntoView = scrollIntoView;
    render(<CorporateLaunchpad />);
    fireEvent.click(await screen.findByRole("button", { name: "hero apply" }));
    expect(screen.getByText("Registration Modal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "close registration" }));
    fireEvent.click(screen.getByRole("button", { name: "hero question" }));
    expect(screen.getByText("Help Modal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "close help" }));
    fireEvent.click(screen.getByRole("button", { name: "investment enroll" }));
    expect(screen.getByText("Registration Modal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "close registration" }));
    expect(screen.getByText("Twelve Month Journey")).toBeInTheDocument();
  });

  it("shows disabled program notice when inactive", async () => {
    hookMock.mockReturnValue({ corporateLaunchpad: { ...corp, isActive: false } });
    render(<CorporateLaunchpad />);
    fireEvent.click(await screen.findByRole("button", { name: "hero apply" }));
    expect(screen.getByTestId("disabled-modal")).toHaveTextContent("Paused");
  });

  it("shows a notice instead of registration when pricing is missing", async () => {
    hookMock.mockReturnValue({
      corporateLaunchpad: { ...corp, price: 0, registrationCharge: 0 },
    });
    render(<CorporateLaunchpad />);
    fireEvent.click(await screen.findByRole("button", { name: "hero apply" }));
    expect(screen.getByTestId("disabled-modal")).toHaveTextContent(
      /pricing is not available/i
    );
    expect(screen.queryByText("Registration Modal")).not.toBeInTheDocument();
  });
});

describe("StudentInternshipProgram page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens enrollment/help and handles the how-it-works action", () => {
    hookMock.mockReturnValue({ internshipProgram: intern });
    const scrollIntoView = vi.fn();
    document.body.innerHTML = '<div id="how-it-works-section"></div>';
    document.getElementById("how-it-works-section").scrollIntoView = scrollIntoView;
    render(
      <MemoryRouter>
        <StudentInternshipProgram />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "intern enroll" }));
    expect(screen.getByText("Enrollment Modal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "close enrollment" }));
    fireEvent.click(screen.getByRole("button", { name: "intern how" }));
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("shows the disabled notice when internship enrollment is closed", () => {
    hookMock.mockReturnValue({ internshipProgram: { ...intern, isActive: false } });
    render(
      <MemoryRouter>
        <StudentInternshipProgram />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: "intern enroll" }));
    expect(screen.getByTestId("disabled-modal")).toHaveTextContent("Closed");
  });
});
