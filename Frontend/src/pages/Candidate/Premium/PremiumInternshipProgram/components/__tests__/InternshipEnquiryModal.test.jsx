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
      expect(emailInput).toBeDisabled();
      expect(screen.getByText("Linked to your account")).toBeInTheDocument();

      // Attempting to edit email should keep the locked account email
      fireEvent.change(emailInput, {
        target: { name: "email", value: "other@example.com" },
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
      expect(emailInput).not.toBeDisabled();
    });
  });

  describe("Submission flows", () => {
    it("submits with locked profile email and isLoggedIn=true even if email change is attempted", async () => {
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {
          firstName: "Ananya",
          lastName: "Verma",
          email: "Ananya@Example.com",
        },
        isLoading: false,
      });

      submitNeedHelp.mockResolvedValueOnce({
        success: true,
        data: {
          ticketId: "#TK-12345",
          status: "PENDING",
          createdAt: "2026-12-29T10:00:00.000Z",
        },
      });

      render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      const emailInput = screen.getByLabelText(/Email Address/i);
      fireEvent.change(emailInput, {
        target: { name: "email", value: "hacker@example.com" },
      });

      fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
        target: { name: "phoneNumber", value: "9876543210" },
      });
      fireEvent.change(screen.getByLabelText(/College \/ University Name/i), {
        target: { name: "college", value: "NIT Trichy" },
      });
      fireEvent.change(screen.getByLabelText(/Current Education/i), {
        target: { name: "education", value: "B.Tech / B.E." },
      });
      fireEvent.change(screen.getByLabelText(/Current Academic Year/i), {
        target: { name: "academicYear", value: "Final Year" },
      });
      fireEvent.change(screen.getByLabelText(/Current City/i), {
        target: { name: "city", value: "Bengaluru" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Internship Domain/i), {
        target: { name: "domain", value: "Web Development" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Work Mode/i), {
        target: { name: "workMode", value: "Remote" },
      });
      fireEvent.change(
        screen.getByLabelText(/When Can You Join the Internship Program/i),
        {
          target: { name: "joiningAvailability", value: "Immediately" },
        }
      );
      fireEvent.change(screen.getByLabelText(/What Would You Like to Know/i), {
        target: { name: "enquiryType", value: "Program Details" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Contact Method/i), {
        target: { name: "contactMethod", value: "WhatsApp" },
      });
      fireEvent.click(
        screen.getByLabelText(/I agree to be contacted by Hireshala/i)
      );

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
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {
          firstName: "Ananya",
          lastName: "Verma",
          email: "ananya@example.com",
        },
        isLoading: false,
      });

      render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
        target: { name: "phoneNumber", value: "9876543210" },
      });
      const collegeInput = screen.getByLabelText(/College \/ University Name/i);
      fireEvent.change(collegeInput, {
        target: { name: "college", value: "123456" },
      });
      fireEvent.change(screen.getByLabelText(/Current Education/i), {
        target: { name: "education", value: "B.Tech / B.E." },
      });
      fireEvent.change(screen.getByLabelText(/Current Academic Year/i), {
        target: { name: "academicYear", value: "Final Year" },
      });
      fireEvent.change(screen.getByLabelText(/Current City/i), {
        target: { name: "city", value: "Bengaluru" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Internship Domain/i), {
        target: { name: "domain", value: "Web Development" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Work Mode/i), {
        target: { name: "workMode", value: "Remote" },
      });
      fireEvent.change(
        screen.getByLabelText(/When Can You Join the Internship Program/i),
        { target: { name: "joiningAvailability", value: "Immediately" } }
      );
      fireEvent.change(screen.getByLabelText(/What Would You Like to Know/i), {
        target: { name: "enquiryType", value: "Program Details" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Contact Method/i), {
        target: { name: "contactMethod", value: "WhatsApp" },
      });
      fireEvent.click(
        screen.getByLabelText(/I agree to be contacted by Hireshala/i)
      );

      expect(
        screen.getByText("Please enter a valid college or university name, not only numbers")
      ).toBeInTheDocument();
      expect(collegeInput).toHaveAttribute("aria-invalid", "true");

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));
      expect(submitNeedHelp).not.toHaveBeenCalled();

      // Pasting numeric-only input preserves the inline error and keeps submission blocked
      fireEvent.change(collegeInput, { target: { name: "college", value: "" } });
      fireEvent.paste(collegeInput, {
        clipboardData: { getData: () => " 987 654 " },
      });
      expect(
        screen.getByText("Please enter a valid college or university name, not only numbers")
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));
      expect(submitNeedHelp).not.toHaveBeenCalled();

      // Replacing with valid institution text clears the error and allows submission
      submitNeedHelp.mockResolvedValueOnce({
        success: true,
        data: { ticketId: "#TK-54321", status: "PENDING" },
      });
      fireEvent.change(collegeInput, {
        target: { name: "college", value: "St. Xavier's College (Autonomous)" },
      });
      expect(
        screen.queryByText("Please enter a valid college or university name, not only numbers")
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));

      await waitFor(() => {
        expect(submitNeedHelp).toHaveBeenCalledWith(
          expect.objectContaining({
            messageDescription: expect.stringContaining(
              "College / University: St. Xavier's College (Autonomous)"
            ),
          }),
          true
        );
      });
    });

    it("shows inline error and blocks submission for numeric-only Current City on typing and pasting", async () => {
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {
          firstName: "Ananya",
          lastName: "Verma",
          email: "ananya@example.com",
        },
        isLoading: false,
      });

      render(<InternshipEnquiryModal isOpen={true} onClose={vi.fn()} />);

      fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
        target: { name: "phoneNumber", value: "9876543210" },
      });
      fireEvent.change(screen.getByLabelText(/College \/ University Name/i), {
        target: { name: "college", value: "NIT Trichy" },
      });
      fireEvent.change(screen.getByLabelText(/Current Education/i), {
        target: { name: "education", value: "B.Tech / B.E." },
      });
      fireEvent.change(screen.getByLabelText(/Current Academic Year/i), {
        target: { name: "academicYear", value: "Final Year" },
      });
      const cityInput = screen.getByLabelText(/Current City/i);
      fireEvent.change(cityInput, {
        target: { name: "city", value: "123225" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Internship Domain/i), {
        target: { name: "domain", value: "Web Development" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Work Mode/i), {
        target: { name: "workMode", value: "Remote" },
      });
      fireEvent.change(
        screen.getByLabelText(/When Can You Join the Internship Program/i),
        { target: { name: "joiningAvailability", value: "Immediately" } }
      );
      fireEvent.change(screen.getByLabelText(/What Would You Like to Know/i), {
        target: { name: "enquiryType", value: "Program Details" },
      });
      fireEvent.change(screen.getByLabelText(/Preferred Contact Method/i), {
        target: { name: "contactMethod", value: "WhatsApp" },
      });
      fireEvent.click(
        screen.getByLabelText(/I agree to be contacted by Hireshala/i)
      );

      expect(
        screen.getByText("Please enter a valid city name, not only numbers")
      ).toBeInTheDocument();
      expect(cityInput).toHaveAttribute("aria-invalid", "true");

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));
      expect(submitNeedHelp).not.toHaveBeenCalled();

      // Pasting numeric-only input keeps inline error and blocks submission
      fireEvent.change(cityInput, { target: { name: "city", value: "" } });
      fireEvent.paste(cityInput, {
        clipboardData: { getData: () => " 123 225 " },
      });
      expect(
        screen.getByText("Please enter a valid city name, not only numbers")
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));
      expect(submitNeedHelp).not.toHaveBeenCalled();

      // Valid city formats with spaces/punctuation clear the error and allow submission
      fireEvent.change(cityInput, {
        target: { name: "city", value: "Delhi / NCR" },
      });
      expect(
        screen.queryByText("Please enter a valid city name, not only numbers")
      ).not.toBeInTheDocument();

      submitNeedHelp.mockResolvedValueOnce({
        success: true,
        data: { ticketId: "#TK-99881", status: "PENDING" },
      });
      fireEvent.change(cityInput, {
        target: { name: "city", value: "Prayagraj (Allahabad)" },
      });
      expect(
        screen.queryByText("Please enter a valid city name, not only numbers")
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Submit Enquiry/i }));

      await waitFor(() => {
        expect(submitNeedHelp).toHaveBeenCalledWith(
          expect.objectContaining({
            messageDescription: expect.stringContaining(
              "Current City: Prayagraj (Allahabad)"
            ),
          }),
          true
        );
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
