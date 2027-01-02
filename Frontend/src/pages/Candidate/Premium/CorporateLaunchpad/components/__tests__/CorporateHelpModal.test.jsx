import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import CorporateHelpModal from "../CorporateHelpModal";
import PrivateApi from "../../../../../../utils/privateApi";
import toast from "react-hot-toast";
import { tokenStorage } from "../../../../../../utils/helper/tokenStorage";

vi.mock("../../../../../../utils/privateApi", () => ({
  default: {
    post: vi.fn(),
  },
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

const fillValidForm = ({
  mobileNumber = "9876543210",
  topicLabel = "Refund Policy & Terms",
  questionText = "",
  careerDomain = "Software Development",
} = {}) => {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "John Doe" } });
  fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: mobileNumber } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "john@example.com" } });
  fireEvent.change(screen.getByLabelText(/current city/i), { target: { value: "Bengaluru" } });
  fireEvent.change(screen.getByLabelText(/college \/ university name/i), { target: { value: "RV College" } });
  fireEvent.change(screen.getByLabelText(/highest \/ current qualification/i), { target: { value: "B.Tech / B.E." } });
  fireEvent.change(screen.getByLabelText(/academic status/i), { target: { value: "Final Year Student" } });
  fireEvent.change(screen.getByLabelText(/passing year/i), { target: { value: "2026" } });
  if (careerDomain) {
    fireEvent.change(screen.getByLabelText(/preferred career domain/i), { target: { value: careerDomain } });
  }
  fireEvent.change(screen.getByLabelText(/preferred work mode/i), { target: { value: "Hybrid" } });
  fireEvent.change(screen.getByLabelText(/preferred job location/i), { target: { value: "Bengaluru" } });
  fireEvent.change(screen.getByLabelText(/current experience level/i), { target: { value: "Fresher - No Work Experience" } });
  fireEvent.change(screen.getByLabelText(/key skills/i), { target: { value: "React, Node.js" } });
  fireEvent.change(screen.getByLabelText(/when would you like to start/i), { target: { value: "Immediately" } });
  fireEvent.change(screen.getByLabelText(/are you available for a 12-month program/i), { target: { value: "Yes, I am available" } });
  fireEvent.change(screen.getByLabelText(/what would you like to know/i), { target: { value: topicLabel } });
  if (questionText) {
    fireEvent.change(screen.getByLabelText(/your question/i), { target: { value: questionText } });
  }
  fireEvent.change(screen.getByLabelText(/preferred contact method/i), { target: { value: "WhatsApp" } });
  fireEvent.change(screen.getByLabelText(/preferred callback time/i), { target: { value: "10 AM – 1 PM" } });
  fireEvent.click(screen.getByRole("checkbox"));
};

describe("CorporateHelpModal Component", () => {
  const mockOnClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {},
      isLoading: false,
    });
    document.body.style.overflow = "";
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    tokenStorage.clearVerifiedUser();
  });

  describe("A. Modal Visibility & Removed Fee Blocks", () => {
    it("renders nothing when isOpen is false", () => {
      const { container } = render(
        <CorporateHelpModal isOpen={false} onClose={mockOnClose} />
      );
      expect(container.firstChild).toBeNull();
    });

    it("renders all 7 sections and omits the Program Fee summary and Program Fee Information blocks", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);

      expect(screen.getByText("Start Your Corporate Journey")).toBeInTheDocument();
      expect(screen.getByText("Corporate Launchpad Enquiry")).toBeInTheDocument();
      expect(screen.getByText("01 · Personal Information")).toBeInTheDocument();
      expect(screen.getByText("02 · Education Details")).toBeInTheDocument();
      expect(screen.getByText("03 · Career Preferences")).toBeInTheDocument();
      expect(screen.getByText("04 · Skills & Experience")).toBeInTheDocument();
      expect(screen.getByText("05 · Program Availability")).toBeInTheDocument();
      expect(screen.getByText("06 · Enquiry Details")).toBeInTheDocument();
      expect(screen.getByText("07 · Contact Preferences")).toBeInTheDocument();

      expect(screen.queryByText(/CORPORATE LAUNCHPAD PROGRAM/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Program Fee Information/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Register first for ₹1,000/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/I have reviewed the program fee information/i)).not.toBeInTheDocument();
    });

    it("invokes onClose on close button, Cancel button, and Escape key", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
      fireEvent.keyDown(window, { key: "Escape" });
      expect(mockOnClose).toHaveBeenCalledTimes(3);
    });
  });

  describe("B. Auto-fill from candidate profile", () => {
    it("pre-fills name and read-only email from the profile API and prevents edits or pasting", () => {
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {
          firstName: "Jane",
          lastName: "Doe",
          email: "jane@example.com",
        },
        isLoading: false,
      });

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      const emailInput = screen.getByLabelText(/email address/i);
      expect(screen.getByLabelText(/full name/i)).toHaveValue("Jane Doe");
      expect(emailInput).toHaveValue("jane@example.com");
      expect(emailInput).toHaveAttribute("readonly");

      fireEvent.change(emailInput, { target: { value: "tampered@example.com" } });
      fireEvent.paste(emailInput, { clipboardData: { getData: () => "pasted@example.com" } });
      expect(emailInput).toHaveValue("jane@example.com");
    });

    it("populates read-only email from authenticated session before async profile completes and submits it", async () => {
      tokenStorage.setVerifiedUser({ email: "student.launchpad@example.com" });
      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: {},
        isLoading: true,
      });
      PrivateApi.post.mockResolvedValueOnce({
        data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef09" } },
      });

      const { rerender } = render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      const emailInput = screen.getByLabelText(/email address/i);
      expect(emailInput).toHaveValue("student.launchpad@example.com");
      expect(emailInput).toHaveAttribute("readonly");

      candidateProfileHookMock.useCandidateProfile.mockReturnValue({
        profile: { firstName: "Jane", lastName: "Doe", email: "jane.updated@example.com" },
        isLoading: false,
      });
      rerender(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      expect(emailInput).toHaveValue("jane.updated@example.com");

      fillValidForm();
      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({ email: "jane.updated@example.com" })
        );
      });
    });
  });

  describe("C. Form Validation", () => {
    it("shows validation errors when required fields are empty on submit, while keeping question optional", async () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      expect(await screen.findByText("Full name must be at least 2 characters")).toBeInTheDocument();
      expect(screen.getByText("Please enter a valid 10-digit Indian mobile number")).toBeInTheDocument();
      expect(screen.getByText("Please enter a valid email address")).toBeInTheDocument();
      expect(screen.getByText("Current city is required")).toBeInTheDocument();
      expect(screen.getByText("College / university name is required")).toBeInTheDocument();
      expect(screen.getByText("Please select your qualification")).toBeInTheDocument();
      expect(screen.getByText("Please select your academic status")).toBeInTheDocument();
      expect(screen.getByText("Please select your passing year")).toBeInTheDocument();
      expect(screen.getByText("Please select your preferred career domain")).toBeInTheDocument();
      expect(screen.getByText("Please select your preferred work mode")).toBeInTheDocument();
      expect(screen.getByText("Please select your experience level")).toBeInTheDocument();
      expect(screen.getByText("Please mention your key skills")).toBeInTheDocument();
      expect(screen.getByText("Please select when you can start")).toBeInTheDocument();
      expect(screen.getByText("Please select what you would like to know")).toBeInTheDocument();
      expect(screen.getByText("Please select your preferred contact method")).toBeInTheDocument();
      expect(screen.getByText("Please agree to be contacted regarding your enquiry")).toBeInTheDocument();
      expect(PrivateApi.post).not.toHaveBeenCalled();
    });

    it("accepts exactly 2,000 Key Skills characters and submits them", async () => {
      const skills = "A".repeat(2000);
      PrivateApi.post.mockResolvedValueOnce({
        data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef04" } },
      });

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();
      const skillsInput = screen.getByLabelText(/key skills/i);
      fireEvent.change(skillsInput, { target: { value: skills } });

      expect(skillsInput).toHaveAttribute("maxLength", "2000");
      expect(skillsInput).toHaveValue(skills);
      expect(screen.getByText("2000 / 2000 characters")).toBeInTheDocument();

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({ skills })
        );
      });
    });

    it("prevents Key Skills input from exceeding 2,000 characters", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      const skillsInput = screen.getByLabelText(/key skills/i);

      fireEvent.change(skillsInput, { target: { value: "A".repeat(2001) } });

      expect(skillsInput).toHaveValue("A".repeat(2000));
      expect(screen.getByText("2000 / 2000 characters")).toBeInTheDocument();
    });

    it("rejects digits-only Key Skills after trimming whitespace without submitting", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();
      fireEvent.change(screen.getByLabelText(/key skills/i), {
        target: { value: "  123456  " },
      });

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      expect(screen.getByText("Please enter a skill name, not only numbers")).toBeInTheDocument();
      expect(PrivateApi.post).not.toHaveBeenCalled();
    });

    it("accepts skill names containing digits and punctuation", async () => {
      PrivateApi.post.mockResolvedValueOnce({
        data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef05" } },
      });

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();
      fireEvent.change(screen.getByLabelText(/key skills/i), {
        target: { value: "Python 3, C++, Node.js" },
      });
      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({ skills: "Python 3, C++, Node.js" })
        );
      });
    });

    it("shows inline error and blocks submission for numeric-only Current City on typing and pasting", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();

      const cityInput = screen.getByLabelText(/current city/i);
      fireEvent.change(cityInput, { target: { value: "123456" } });

      expect(screen.getByText("Please enter a valid city name, not only numbers")).toBeInTheDocument();
      expect(cityInput).toHaveAttribute("aria-invalid", "true");

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));
      expect(PrivateApi.post).not.toHaveBeenCalled();

      // Valid text clears the error, and pasting numeric-only triggers it again
      fireEvent.change(cityInput, { target: { value: "Delhi / NCR" } });
      expect(screen.queryByText("Please enter a valid city name, not only numbers")).not.toBeInTheDocument();

      fireEvent.change(cityInput, { target: { value: "" } });
      fireEvent.paste(cityInput, {
        clipboardData: { getData: () => " 987 654 " },
      });
      expect(cityInput).toHaveValue(" 987 654 ");
      expect(screen.getByText("Please enter a valid city name, not only numbers")).toBeInTheDocument();

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));
      expect(PrivateApi.post).not.toHaveBeenCalled();
    });

    it("shows inline error and blocks submission for numeric-only College / University Name on typing and pasting", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();

      const collegeInput = screen.getByLabelText(/college \/ university name/i);
      fireEvent.change(collegeInput, { target: { value: "987654" } });

      expect(
        screen.getByText("Please enter a valid college or university name, not only numbers")
      ).toBeInTheDocument();
      expect(collegeInput).toHaveAttribute("aria-invalid", "true");

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));
      expect(PrivateApi.post).not.toHaveBeenCalled();

      fireEvent.change(collegeInput, { target: { value: "" } });
      fireEvent.paste(collegeInput, {
        clipboardData: { getData: () => "445566" },
      });
      expect(
        screen.getByText("Please enter a valid college or university name, not only numbers")
      ).toBeInTheDocument();

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));
      expect(PrivateApi.post).not.toHaveBeenCalled();
    });

    it("accepts valid Current City and College / University Name with spaces and punctuation", async () => {
      PrivateApi.post.mockResolvedValueOnce({
        data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef06" } },
      });

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();

      fireEvent.change(screen.getByLabelText(/current city/i), {
        target: { value: "Prayagraj (Allahabad)" },
      });
      fireEvent.change(screen.getByLabelText(/college \/ university name/i), {
        target: { value: "St. Xavier's College, Mumbai" },
      });

      expect(screen.queryByText(/not only numbers/i)).not.toBeInTheDocument();

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({
            city: "Prayagraj (Allahabad)",
            college: "St. Xavier's College, Mumbai",
          })
        );
      });
    });
  });

  describe("D. Submission, Ticket Confirmation & Duplicate Guard", () => {
    it("submits all new fields (even with optional question blank) and renders ticket confirmation", async () => {
      PrivateApi.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            id: "6735a1b2c3d4e5f67890abcd",
            ticketNumber: "CLP-90ABCD",
            status: "PENDING",
            createdAt: "2026-12-24T08:00:00.000Z",
          },
        },
      });

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          {
            fullName: "John Doe",
            mobileNumber: "9876543210",
            email: "john@example.com",
            city: "Bengaluru",
            college: "RV College",
            qualification: "B.Tech / B.E.",
            academicStatus: "Final Year Student",
            passingYear: "2026",
            careerDomain: "Software Development",
            workMode: "Hybrid",
            preferredLocation: "Bengaluru",
            experienceLevel: "Fresher - No Work Experience",
            skills: "React, Node.js",
            joiningAvailability: "Immediately",
            programCommitment: "Yes, I am available",
            topic: "REFUND_POLICY",
            question: "",
            contactMethod: "WhatsApp",
            callbackTime: "10 AM – 1 PM",
            consentAccepted: true,
          }
        );
      });

      expect(await screen.findByText("Enquiry Submitted Successfully!")).toBeInTheDocument();
      expect(screen.getByText("CLP-90ABCD")).toBeInTheDocument();
      expect(toast.success).toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(mockOnClose).toHaveBeenCalled();
    });

    it("shows the active enquiry notice when backend returns 409 ACTIVE_ENQUIRY_EXISTS", async () => {
      PrivateApi.post.mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            code: "ACTIVE_ENQUIRY_EXISTS",
            data: {
              ticketNumber: "CLP-112233",
              status: "PENDING",
              createdAt: "2026-12-23T08:00:00.000Z",
            },
          },
        },
      });

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm({ topicLabel: "Partner Companies" });

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      expect(await screen.findByText("You Already Have an Active Enquiry")).toBeInTheDocument();
      expect(screen.getByText("CLP-112233")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Contact Support" })).toHaveAttribute(
        "href",
        expect.stringContaining("CLP-112233")
      );
    });

    it("uses current plan registration fee and deployment commitment when programData is provided", async () => {
      PrivateApi.post.mockResolvedValueOnce({ data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef01" } } });

      render(
        <CorporateHelpModal
          isOpen={true}
          onClose={mockOnClose}
          programData={{
            price: 120000,
            registrationCharge: 2500,
            deploymentCommitment: 45,
          }}
        />
      );

      expect(screen.getByRole("option", { name: "₹2,500 Registration Process" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "45-Day Deployment Commitment" })).toBeInTheDocument();

      fillValidForm({ topicLabel: "₹2,500 Registration Process", questionText: "Fee query" });
      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({
            topic: "REGISTRATION_FEE",
            question: "Fee query",
          })
        );
      });
    });

    it("sources Preferred Career Domain options from active Corporate Launchpad Profiles", async () => {
      PrivateApi.post.mockResolvedValueOnce({ data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef02" } } });

      render(
        <CorporateHelpModal
          isOpen={true}
          onClose={mockOnClose}
          programData={{
            price: 120000,
            registrationCharge: 1000,
            profiles: [
              { profileName: "Full-Stack Software Engineer", isActive: true },
              { profileName: "Data Analytics & AI Engineer", isActive: true },
              { profileName: "Inactive Profile", isActive: false },
            ],
          }}
        />
      );

      const options = Array.from(
        screen.getByLabelText(/preferred career domain/i).querySelectorAll("option")
      ).map((o) => o.textContent);

      expect(options).toEqual([
        "Select your preferred domain",
        "Full-Stack Software Engineer",
        "Data Analytics & AI Engineer",
        "Other",
      ]);
      expect(screen.queryByRole("option", { name: "Inactive Profile" })).not.toBeInTheDocument();

      fillValidForm({ careerDomain: "Data Analytics & AI Engineer" });
      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({
            careerDomain: "Data Analytics & AI Engineer",
          })
        );
      });
    });

    it("shows an input field when Other is selected in Preferred Career Domain and submits the custom value", async () => {
      PrivateApi.post.mockResolvedValueOnce({ data: { success: true, data: { id: "6735a1b2c3d4e5f67890ef03" } } });

      render(
        <CorporateHelpModal
          isOpen={true}
          onClose={mockOnClose}
          programData={{
            profiles: [{ profileName: "Full-Stack Software Engineer", isActive: true }],
          }}
        />
      );

      expect(screen.queryByLabelText(/specify preferred career domain/i)).not.toBeInTheDocument();

      fillValidForm({ careerDomain: "Other" });

      const otherInput = screen.getByLabelText(/specify preferred career domain/i);
      expect(otherInput).toBeInTheDocument();

      // Rejects blank custom domain
      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));
      expect(await screen.findByText("Please specify your preferred career domain")).toBeInTheDocument();
      expect(PrivateApi.post).not.toHaveBeenCalled();

      // Switching away hides and clears the custom value
      fireEvent.change(otherInput, { target: { value: "Robotics" } });
      fireEvent.change(screen.getByLabelText(/^preferred career domain/i), {
        target: { value: "Full-Stack Software Engineer" },
      });
      expect(screen.queryByLabelText(/specify preferred career domain/i)).not.toBeInTheDocument();

      // Selecting Other again starts empty and submits trimmed custom value
      fireEvent.change(screen.getByLabelText(/^preferred career domain/i), {
        target: { value: "Other" },
      });
      const reopenedInput = screen.getByLabelText(/specify preferred career domain/i);
      expect(reopenedInput).toHaveValue("");
      fireEvent.change(reopenedInput, { target: { value: "  Embedded Systems  " } });

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(PrivateApi.post).toHaveBeenCalledWith(
          "/premium/corporate-launchpad/help-enquiries",
          expect.objectContaining({
            careerDomain: "Embedded Systems",
          })
        );
      });
      expect(PrivateApi.post.mock.calls[0][1]).not.toHaveProperty("otherCareerDomain");
    });
  });

  describe("E. Error & Loading Handling", () => {
    it("handles API error rejection gracefully", async () => {
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      PrivateApi.post.mockRejectedValueOnce(new Error("Network timeout"));

      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm();

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith("An error occurred. Please try again.");
      });
      expect(mockOnClose).not.toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });
  });

  describe("F. Mobile Number Restriction & Responsive Modal", () => {
    it("strips non-digits, prevents entering more than 10 digits, and enforces mobile input constraints", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);

      const mobileInput = screen.getByLabelText(/mobile number/i);
      expect(mobileInput).toHaveAttribute("maxLength", "10");
      expect(mobileInput).toHaveAttribute("inputMode", "numeric");
      expect(mobileInput).toHaveAttribute("pattern", "[0-9]{10}");

      fireEvent.change(mobileInput, { target: { value: "abc987654321099!@#" } });
      expect(mobileInput).toHaveValue("9876543210");
    });

    it("rejects fewer than 10 digits before submission", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm({ mobileNumber: "98765" });

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      expect(screen.getByText("Mobile number must be exactly 10 digits")).toBeInTheDocument();
      expect(screen.getByLabelText(/mobile number/i)).toHaveAttribute("aria-invalid", "true");
      expect(PrivateApi.post).not.toHaveBeenCalled();
    });

    it("rejects an invalid 10-digit Indian mobile number before submission", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);
      fillValidForm({ mobileNumber: "1234567890" });

      fireEvent.submit(screen.getByRole("button", { name: /submit enquiry/i }).closest("form"));

      expect(screen.getByText("Please enter a valid 10-digit Indian mobile number")).toBeInTheDocument();
      expect(PrivateApi.post).not.toHaveBeenCalled();
    });

    it("applies responsive height and flex scrolling layout to the dialog", () => {
      render(<CorporateHelpModal isOpen={true} onClose={mockOnClose} />);

      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveClass("w-full", "max-w-2xl", "flex", "flex-col", "sm:max-h-[92vh]");
    });
  });
});
