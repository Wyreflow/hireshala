import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Banner2 from "./Banner2";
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

const setProgram = (internshipProgram) =>
  useProgramPricing.mockReturnValue({ internshipProgram });

describe("Banner2 (Internship Program)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setProgram(undefined);
  });

  describe("static content", () => {
    it("renders the heading, subtitle, and description", () => {
      render(<Banner2 />);
      expect(
        screen.getByRole("heading", { level: 1 })
      ).toHaveTextContent(/Struggling to Find an\s*Internship\?/i);
      expect(screen.getByText("Let Us Help You Get Started.")).toBeInTheDocument();
      expect(
        screen.getByText(/Don't let the lack of opportunities stop your career/i)
      ).toBeInTheDocument();
    });

    it("renders the program pills", () => {
      render(<Banner2 />);
      ["Learn", "Intern", "Grow"].forEach((pill) => {
        expect(screen.getByText(pill)).toBeInTheDocument();
      });
    });

    it("renders the highlights card items", () => {
      render(<Banner2 />);
      expect(screen.getByText("30-Day Internship Assurance")).toBeInTheDocument();
      expect(
        screen.getByText("Verified Internship Opportunities")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Guidance & Selection Support")
      ).toBeInTheDocument();
    });
  });

  describe("selection timeline", () => {
    it("defaults to 30 days when no program data exists", () => {
      render(<Banner2 />);
      expect(screen.getByText("30-Day Internship Assurance")).toBeInTheDocument();
    });

    it("uses configured selectionTimeline when provided", () => {
      setProgram({ selectionTimeline: 45 });
      render(<Banner2 />);
      expect(screen.getByText("45-Day Internship Assurance")).toBeInTheDocument();
    });
  });

  describe("availability", () => {
    it("treats missing program data as available", () => {
      render(<Banner2 />);
      const cta = screen.getByTestId("banner-cta");
      expect(cta).toHaveTextContent("Get Started Today");
      expect(cta).toHaveAttribute(
        "data-to",
        "/student/go-premium/internship-program"
      );
    });

    it("shows 'Program Notice' and opens modal when program is inactive", () => {
      setProgram({
        name: "Internship Program",
        isActive: false,
        disabledDescription: "Applications closed.",
      });
      render(<Banner2 />);
      const cta = screen.getByTestId("banner-cta");
      expect(cta).toHaveTextContent("Program Notice");

      fireEvent.click(cta);
      expect(screen.getByTestId("disabled-modal")).toBeInTheDocument();
      expect(screen.getByTestId("modal-name")).toHaveTextContent(
        "Internship Program"
      );
      expect(screen.getByTestId("modal-message")).toHaveTextContent(
        "Applications closed."
      );

      fireEvent.click(screen.getByText("close-modal"));
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();
    });
  });
});
