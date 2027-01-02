import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import InternshipEnquiryModal from "../InternshipEnquiryModal";
import { submitNeedHelp } from "../../../../../../services/candidate/candidate-needhelp";
import toast from "react-hot-toast";

vi.mock("../../../../../../services/candidate/candidate-needhelp", () => ({
  submitNeedHelp: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const candidateProfileHookMock = vi.hoisted(() => ({
  useCandidateProfile: vi.fn(),
}));
vi.mock("../../../../../../hooks/useCandidateProfile", () => candidateProfileHookMock);

describe("InternshipEnquiryModal Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {},
      isLoading: false,
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("renders nothing when isOpen is false", () => {
    const { container } = render(
      <InternshipEnquiryModal isOpen={false} onClose={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  describe("Profile API pre-filling and email lock", () => {
    it("prefills fullName and locks email from the candidate profile", () => {
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {
          firstName: "Rahul",
          lastName: "Sharma",
          email: "rahul@example.com",
        },
        isLoading: false,
      });

      render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      const nameInput = screen.getByLabelText(/Full Name/i);
      const emailInput = screen.getByLabelText(/Email Address/i);

      expect(nameInput).toHaveValue("Rahul Sharma");
      expect(emailInput).toHaveValue("rahul@example.com");
      expect(emailInput).toHaveAttribute("readonly");
      expect(screen.getByText("Linked to your account")).toBeInTheDocument();

      // Attempting to edit or paste email should keep the locked account email
      fireEvent.change(emailInput, {
        target: { name: "email", value: "other@example.com" },
      });
      fireEvent.paste(emailInput, {
        clipboardData: { getData: () => "pasted@example.com" },
      });
      expect(emailInput).toHaveValue("rahul@example.com");
    });

    it("does not use cached candidate identity when the profile has no values", () => {
      localStorage.setItem("candidate-firstName", "Stale");
      localStorage.setItem("candidate-lastName", "Name");
      localStorage.setItem(
        "candidate-signup-info",
        JSON.stringify({ email: "stale@example.com" })
      );

      render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      const emailInput = screen.getByLabelText(/Email Address/i);
      expect(screen.getByLabelText(/Full Name/i)).toHaveValue("");
      expect(emailInput).toHaveValue("");
      expect(emailInput).not.toHaveAttribute("readonly");
    });

    it("populates and locks email asynchronously when profile email resolves after opening", () => {
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: { email: "" },
        isLoading: true,
      });

      const { rerender } = render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);
      expect(screen.getByLabelText(/Email Address/i)).toHaveValue("");

      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: { email: "async.student@example.com" },
        isLoading: false,
      });
      rerender(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      const updatedEmail = screen.getByLabelText(/Email Address/i);
      expect(updatedEmail).toHaveValue("async.student@example.com");
      expect(updatedEmail).toHaveAttribute("readonly");
    });
  });

  describe("Submission flows", () => {
    const setupSubmissionModal = ({
      email = "ananya@example.com",
      college = "NIT Trichy",
      city = "Bengaluru",
    } = {}) => {
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {
          firstName: "Ananya",
          lastName: "Verma",
          email,
        },
        isLoading: false,
      });

      render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      const fieldValues = [
        [/Mobile Number/i, "phoneNumber", "9876543210"],
        [/College \/ University Name/i, "college", college],
        [/Current Education/i, "education", "B.Tech / B.E."],
        [/Current Academic Year/i, "academicYear", "Final Year"],
        [/Current City/i, "city", city],
        [/Preferred Internship Domain/i, "domain", "Web Development"],
        [/Preferred Work Mode/i, "workMode", "Remote"],
        [/When Can You Join the Internship Program/i, "joiningAvailability", "Immediately"],
        [/What Would You Like to Know/i, "enquiryType", "Program Details"],
        [/Preferred Contact Method/i, "contactMethod", "WhatsApp"],
      ];

      fieldValues.forEach(([label, name, value]) => {
        fireEvent.change(screen.getByLabelText(label), { target: { name, value } });
      });

      fireEvent.click(screen.getByLabelText(/I agree to be contacted by Hireshala/i));
    };

    const verifyNumericOnlyValidation = async ({
      label,
      name,
      typedInvalid,
      pastedInvalid,
      intermediateValid,
      finalValid,
      errorMessage,
      ticketId,
      expectedLine,
    }) => {
      setupSubmissionModal({ [name]: typedInvalid });

      const targetInput = screen.getByLabelText(label);
      expect(screen.getByText(errorMessage)).toBeInTheDocument();
      expect(targetInput).toHaveAttribute("aria-invalid", "true");

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));
      expect(submitNeedHelp).not.toHaveBeenCalled();

      fireEvent.change(targetInput, { target: { name, value: "" } });
      fireEvent.paste(targetInput, {
        clipboardData: { getData: () => pastedInvalid },
      });
      expect(screen.getByText(errorMessage)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));
      expect(submitNeedHelp).not.toHaveBeenCalled();

      if (intermediateValid) {
        fireEvent.change(targetInput, { target: { name, value: intermediateValid } });
        expect(screen.queryByText(errorMessage)).not.toBeInTheDocument();
      }

      submitNeedHelp.mockResolvedValueOnce({
        success: true,
        data: { ticketId, status: "PENDING" },
      });
      fireEvent.change(targetInput, { target: { name, value: finalValid } });
      expect(screen.queryByText(errorMessage)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));

      await waitFor(() => {
        expect(submitNeedHelp).toHaveBeenCalledWith(
          expect.objectContaining({
            messageDescription: expect.stringContaining(expectedLine),
          }),
          true
        );
      });
    };

    it("submits with locked profile email and isLoggedIn=true even if email change is attempted", async () => {
      submitNeedHelp.mockResolvedValueOnce({
        success: true,
        data: {
          ticketId: "#TK-12345",
          status: "PENDING",
          createdAt: "2026-12-29T10:00:00.000Z",
        },
      });

      setupSubmissionModal({ email: "Ananya@Example.com" });

      fireEvent.change(screen.getByLabelText(/Email Address/i), {
        target: { name: "email", value: "hacker@example.com" },
      });

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));

      await waitFor(() => {
        expect(submitNeedHelp).toHaveBeenCalledWith(
          expect.objectContaining({
            fullName: "Ananya Verma",
            email: "ananya@example.com",
            whatsappNumber: "9876543210",
            program: "PREMIUM_INTERNSHIP",
          }),
          true
        );
      });

      expect(toast.success).toHaveBeenCalledWith(
        "Your enquiry has been submitted! Our team will contact you shortly."
      );
    });

    it("shows inline error and blocks submission for numeric-only College / University Name on typing and pasting", async () => {
      await verifyNumericOnlyValidation({
        label: /College \/ University Name/i,
        name: "college",
        typedInvalid: "123456",
        pastedInvalid: " 987 654 ",
        finalValid: "St. Xavier's College (Autonomous)",
        errorMessage: "Please enter a valid college or university name, not only numbers",
        ticketId: "#TK-54321",
        expectedLine: "College / University: St. Xavier's College (Autonomous)",
      });
    });

    it("shows inline error and blocks submission for numeric-only Current City on typing and pasting", async () => {
      await verifyNumericOnlyValidation({
        label: /Current City/i,
        name: "city",
        typedInvalid: "123225",
        pastedInvalid: " 123 225 ",
        intermediateValid: "Delhi / NCR",
        finalValid: "Prayagraj (Allahabad)",
        errorMessage: "Please enter a valid city name, not only numbers",
        ticketId: "#TK-99881",
        expectedLine: "Current City: Prayagraj (Allahabad)",
      });
    });
  });

  describe("Modal options and dismissal", () => {
    it("calls onClose when close button is clicked", () => {
      const onClose = vi.fn();
      render(<InternshipEnquiryModal isOpen={true} onClose={onClose} />);

      fireEvent.click(screen.getByRole("button", { name: /Close popup/i }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("renders selection guarantee enquiry option matching programData.selectionTimeline", () => {
      render(
        <InternshipEnquiryModal
          isOpen={true}
          onClose={vi.fn()}
          programData={{ selectionTimeline: 45 }}
        />
      );

      expect(
        screen.getByRole("option", { name: "45-Day Selection Guarantee" })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("option", { name: "100-Day Selection Guarantee" })
      ).not.toBeInTheDocument();
    });
  });
});
