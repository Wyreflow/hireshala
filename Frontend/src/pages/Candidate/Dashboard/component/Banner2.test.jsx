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
    it("renders the heading and subtitle", () => {
      render(<Banner2 />);
      expect(
        screen.getByRole("heading", { level: 1 })
      ).toHaveTextContent("INTERNSHIP PROGRAM");
      expect(
        screen.getByText(/Kickstart your career with verified internships/)
      ).toBeInTheDocument();
    });

    it("renders feature highlights", () => {
      render(<Banner2 />);
      expect(screen.getByText("100% Refund Assurance *")).toBeInTheDocument();
      expect(screen.getByText("Verified opportunities")).toBeInTheDocument();
      expect(screen.getByText("from Trusted Companies")).toBeInTheDocument();
    });

    it("renders the program pills", () => {
      render(<Banner2 />);
      ["Learn", "Intern", "Grow"].forEach((pill) => {
        expect(screen.getByText(pill)).toBeInTheDocument();
      });
    });

    it("renders the highlights card sections", () => {
      render(<Banner2 />);
      expect(screen.getByText("Industry Exposure")).toBeInTheDocument();
      expect(screen.getByText("Real Project Experience")).toBeInTheDocument();
      expect(screen.getByText("Professional Work Culture")).toBeInTheDocument();
      expect(
        screen.getByText("Meaningful Learning Duration")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Practical Skill Development")
      ).toBeInTheDocument();
    });
  });

  describe("selection timeline", () => {
    it("defaults to 100 days when no program data exists", () => {
      render(<Banner2 />);
      expect(
        screen.getByText(/100-Day Internship Assurance/i)
      ).toBeInTheDocument();
    });

    it.each([30, 40, 45])(
      "preserves configured selectionTimeline %s without clamping to 100",
      (days) => {
        setProgram({ selectionTimeline: days });
        render(<Banner2 />);
        expect(
          screen.getByText(new RegExp(`${days}-Day Internship Assurance`, "i"))
        ).toBeInTheDocument();
      }
    );

    it.each([-5, "invalid"])(
      "falls back to 100 when selectionTimeline is %s",
      (selectionTimeline) => {
        setProgram({ selectionTimeline });
        render(<Banner2 />);
        expect(
          screen.getByText(/100-Day Internship Assurance/i)
        ).toBeInTheDocument();
      }
    );

    it("falls back to 100 when selectionTimeline is falsy", () => {
      setProgram({ selectionTimeline: 0 });
      render(<Banner2 />);
      expect(
        screen.getByText(/100-Day Internship Assurance/i)
      ).toBeInTheDocument();
    });

    it("uses a configured timeline above 100 days", () => {
      setProgram({ selectionTimeline: 120 });
      render(<Banner2 />);
      expect(
        screen.getByText(/120-Day Internship Assurance/i)
      ).toBeInTheDocument();
    });
  });

  describe("duration title", () => {
    it("uses the default '3 - Month' duration", () => {
      render(<Banner2 />);
      expect(
        screen.getByText("Minimum 3 - Month Internship")
      ).toBeInTheDocument();
    });

    it("uses duration as-is when it contains 'month'", () => {
      setProgram({ programDuration: "6 Months" });
      render(<Banner2 />);
      expect(
        screen.getByText("Minimum 6 Months Internship")
      ).toBeInTheDocument();
    });

    it("appends '- Month' when duration is a bare number", () => {
      setProgram({ programDuration: 4 });
      render(<Banner2 />);
      expect(
        screen.getByText("Minimum 4 - Month Internship")
      ).toBeInTheDocument();
    });
  });

  describe("availability", () => {
    it("treats missing program data as available", () => {
      render(<Banner2 />);
      const cta = screen.getByTestId("banner-cta");
      expect(cta).toHaveTextContent("Explore Program");
      expect(cta).toHaveAttribute(
        "data-to",
        "/student/go-premium/internship-program"
      );
    });

    it("treats isActive undefined as available", () => {
      setProgram({ name: "Internship" });
      render(<Banner2 />);
      expect(screen.getByTestId("banner-cta")).toHaveTextContent(
        "Explore Program"
      );
    });

    it("does not open the modal when available and CTA is clicked", () => {
      setProgram({ isActive: true });
      render(<Banner2 />);
      fireEvent.click(screen.getByTestId("banner-cta"));
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();
    });

    it("shows 'Program Notice' when program is inactive", () => {
      setProgram({ isActive: false });
      render(<Banner2 />);
      expect(screen.getByTestId("banner-cta")).toHaveTextContent(
        "Program Notice"
      );
    });

    it("opens the modal with program data when inactive CTA is clicked", () => {
      setProgram({
        isActive: false,
        name: "Summer Internship",
        disabledDescription: "Applications closed.",
      });
      render(<Banner2 />);
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("banner-cta"));

      expect(screen.getByTestId("disabled-modal")).toBeInTheDocument();
      expect(screen.getByTestId("modal-name")).toHaveTextContent(
        "Summer Internship"
      );
      expect(screen.getByTestId("modal-message")).toHaveTextContent(
        "Applications closed."
      );
    });

    it("uses default modal name and message when none are provided", () => {
      setProgram({ isActive: false });
      render(<Banner2 />);
      fireEvent.click(screen.getByTestId("banner-cta"));
      expect(screen.getByTestId("modal-name")).toHaveTextContent(
        "Internship Program"
      );
      expect(screen.getByTestId("modal-message")).toHaveTextContent(
        "Internship program applications are currently closed. New batches will open soon."
      );
    });

    it("closes the modal via onClose", () => {
      setProgram({ isActive: false });
      render(<Banner2 />);
      fireEvent.click(screen.getByTestId("banner-cta"));
      expect(screen.getByTestId("disabled-modal")).toBeInTheDocument();

      fireEvent.click(screen.getByText("close-modal"));
      expect(screen.queryByTestId("disabled-modal")).not.toBeInTheDocument();
    });
  });
});