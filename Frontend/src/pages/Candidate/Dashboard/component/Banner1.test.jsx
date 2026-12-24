import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Banner1 from "./Banner1";
import useProgramPricing from "../../../../hooks/useProgramPricing";

vi.mock("../../../../hooks/useProgramPricing", () => ({
  default: vi.fn(),
}));

vi.mock("./BannerCTA", () => ({
  default: ({ to, onClick, label }) => (
    <button data-testid="banner-cta" data-to={to} onClick={onClick}>
      {label}
    </button>
  ),
}));

vi.mock("../../../../components/ProgramDisabledModal", () => ({
  default: ({ isOpen, onClose, programName, message }) =>
    isOpen ? (
      <div data-testid="disabled-modal">
        <span data-testid="modal-name">{programName}</span>
        <span data-testid="modal-message">{message}</span>
        <button onClick={onClose}>close-modal</button>
      </div>
    ) : null,
}));

const setProgram = (corporateLaunchpad) =>
  useProgramPricing.mockReturnValue({ corporateLaunchpad });

describe("Banner1 (Corporate Launchpad)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setProgram(undefined);
  });

  describe("static content", () => {
    it("renders the first-job message and section titles", () => {
      render(<Banner1 />);
      expect(
        screen.getByRole("heading", {
          name: "STRUGGLING TO LAND YOUR FIRST JOB?",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", {
          name: /Don't let lack of experience hold you back\./,
        }),
      ).toHaveTextContent("Don't let lack of experience hold you back.");
      expect(
        screen.getByText(
          "Get real-world corporate exposure, practical experience and the skills to take your career forward.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("Program Highlights")).toBeInTheDocument();
    });

    it("renders all four requested program highlights", () => {
      render(<Banner1 />);
      expect(screen.getByText("12-month Career Accelerator")).toBeInTheDocument();
      expect(screen.getByText("Real Corporate Exposure")).toBeInTheDocument();
      expect(screen.getByText("Hands-on Work Experience")).toBeInTheDocument();
      expect(screen.getByText("Professional Skill Development")).toBeInTheDocument();
      expect(screen.getAllByRole("listitem")).toHaveLength(4);
    });

    it("formats the configured program duration dynamically", () => {
      setProgram({ programDuration: "6 Months" });
      render(<Banner1 />);
      expect(screen.getByText("6 Months Career Accelerator")).toBeInTheDocument();
    });

    it("adds the month unit when program duration is a number", () => {
      setProgram({ programDuration: 9 });
      render(<Banner1 />);
      expect(screen.getByText("9 - Month Career Accelerator")).toBeInTheDocument();
    });

    it("renders background graphics", () => {
      render(<Banner1 />);
      expect(
        screen.getByAltText("Corporate Launchpad Background Vector")
      ).toBeInTheDocument();
      expect(
        screen.getByAltText("Dark Blue Background Accent")
      ).toBeInTheDocument();
    });

    it("renders the 42-dot decorative grid", () => {
      const { container } = render(<Banner1 />);
      const dots = container.querySelectorAll('span[class*="rounded-full"]');
      expect(dots).toHaveLength(42);
    });
  });

  describe("availability", () => {
    it("treats missing program data as available", () => {
      render(<Banner1 />);
      const cta = screen.getByTestId("banner-cta");
      expect(cta).toHaveTextContent("START YOUR CAREER JOURNEY");
      expect(cta).toHaveAttribute(
        "data-to",
        "/student/go-premium/corporate-launchpad"
      );
    });

    it("treats isActive undefined as available", () => {
      setProgram({ name: "CL" });
      render(<Banner1 />);
      expect(screen.getByTestId("banner-cta")).toHaveTextContent(
        "START YOUR CAREER JOURNEY"
      );
    });

    it("does not open the modal when available and CTA is clicked", () => {
      setProgram({ isActive: true });
      render(<Banner1 />);
      fireEvent.click(screen.getByTestId("banner-cta"));
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();
    });

    it("shows 'PROGRAM NOTICE' when program is inactive", () => {
      setProgram({ isActive: false });
      render(<Banner1 />);
      expect(screen.getByTestId("banner-cta")).toHaveTextContent(
        "PROGRAM NOTICE"
      );
    });

    it("opens the modal with program data when inactive CTA is clicked", () => {
      setProgram({
        isActive: false,
        name: "Launchpad 2027",
        disabledDescription: "Closed for maintenance.",
      });
      render(<Banner1 />);
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("banner-cta"));

      expect(screen.getByTestId("disabled-modal")).toBeInTheDocument();
      expect(screen.getByTestId("modal-name")).toHaveTextContent(
        "Launchpad 2027"
      );
      expect(screen.getByTestId("modal-message")).toHaveTextContent(
        "Closed for maintenance."
      );
    });

    it("uses default modal name and message when none are provided", () => {
      setProgram({ isActive: false });
      render(<Banner1 />);
      fireEvent.click(screen.getByTestId("banner-cta"));
      expect(screen.getByTestId("modal-name")).toHaveTextContent(
        "Corporate Launchpad"
      );
      expect(screen.getByTestId("modal-message")).toHaveTextContent(
        "Corporate Launchpad registrations are currently paused for this cohort."
      );
    });

    it("closes the modal via onClose", () => {
      setProgram({ isActive: false });
      render(<Banner1 />);
      fireEvent.click(screen.getByTestId("banner-cta"));
      expect(screen.getByTestId("disabled-modal")).toBeInTheDocument();

      fireEvent.click(screen.getByText("close-modal"));
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();
    });
  });
});