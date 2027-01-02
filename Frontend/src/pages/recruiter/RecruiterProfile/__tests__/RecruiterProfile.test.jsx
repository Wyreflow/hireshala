import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RecruiterProfile from "../RecruiterProfile";

const h = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock("react-router-dom", () => ({
  useNavigate: () => h.navigate,
  useLocation: () => ({ pathname: "/recruiter/profile" }),
}));

vi.mock("../../../../services/recruiter/recruiter-profile", () => ({
  recruiterProfile: vi.fn(),
  getMyCompany: vi.fn(),
}));

import { recruiterProfile, getMyCompany } from "../../../../services/recruiter/recruiter-profile";

const recruiter = {
  _id: "65b2a1f8c1234567890abcde",
  uniqueId: "HSR-ADMIN-042",
  firstName: "Asha",
  lastName: "Rao",
  companyName: "Acme Inc",
  personalEmail: "asha@acme.com",
  contactNumber: "9876543210",
  whatsappNumber: "9876543211",
  designation: "HR Manager",
  workLocation: "Bengaluru",
  idProofType: "Aadhaar",
  idNumber: "123456789012",
  accountType: "corporate",
  accountStatus: "under_review",
  isCompanyVerified: false,
  profileCompletion: {
    completed: false,
    percentage: 88,
    incomplete: ["Designation"],
  },
  companyCompletion: {
    completed: true,
    percentage: 100,
    incomplete: [],
  },
  canPostOpportunities: false,
};

const company = {
  organizationName: "Acme Inc",
  officialEmail: "hr@acme.com",
  contactNumber: "9876543210",
  whatsappNumber: "9876543211",
  industry: "Technology",
  companySize: "51-200",
  headquartersLocation: "Bengaluru",
  fullAddress: "MG Road, Bengaluru",
  registrationNumber: "REG-123",
  verificationStatus: "PENDING",
  logo: "https://example.com/logo.png",
  twitter: "https://x.com/acme",
  facebook: "https://facebook.com/acme",
};

describe("RecruiterProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    recruiterProfile.mockResolvedValue({ success: true, data: { data: recruiter } });
    getMyCompany.mockResolvedValue({ success: true, data: { data: company } });
  });

  it("renders real profile data and real verification status", async () => {
    recruiterProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { ...recruiter, email: "24b01a4585@svecw.edu.in" } },
    });
    render(<RecruiterProfile />);

    expect((await screen.findAllByText("Asha Rao")).length).toBeGreaterThan(0);
    expect(screen.getByText(/HR Manager · Acme Inc/)).toBeDefined();
    expect(screen.getAllByText("HSR-ADMIN-042").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Under Review").length).toBeGreaterThan(0);
    expect(screen.queryByText("PENDING")).toBeNull();
    expect(screen.getByText("Under review")).toBeDefined();
    expect(screen.queryByText("Verification Under Review")).toBeNull();
    expect(screen.queryByText("Active")).toBeNull();
    expect(screen.getAllByText("Action needed").length).toBeGreaterThan(0);

    const loginEmailHeading = screen.getByText("Login Email");
    expect(loginEmailHeading.parentElement).toHaveTextContent("24b01a4585@svecw.edu.in");
    expect(loginEmailHeading.parentElement).not.toHaveTextContent("harleenk@gmail.com");
    expect(loginEmailHeading.parentElement).not.toHaveTextContent("asha@acme.com");

    const officialEmailHeading = screen.getByText("Official/Login Email");
    expect(officialEmailHeading.parentElement).toHaveTextContent("24b01a4585@svecw.edu.in");
    expect(officialEmailHeading.parentElement).not.toHaveTextContent("hr@acme.com");
  });

  it("shows Verified once the admin approved the recruiter, even if the company is still pending", async () => {
    recruiterProfile.mockResolvedValue({
      success: true,
      data: { data: { ...recruiter, accountStatus: "approved", isCompanyVerified: false } },
    });

    render(<RecruiterProfile />);

    expect((await screen.findAllByText("Verified")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Under review")).toBeNull();
    expect(screen.queryByRole("button", { name: /edit/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /complete/i })).toBeNull();
  });

  it("shows masked ID and real company address with a single CIN/REGISTRATION NUMBER field", async () => {
    render(<RecruiterProfile />);

    expect(await screen.findByText("••••••••9012")).toBeDefined();
    expect(screen.getAllByText("MG Road, Bengaluru").length).toBeGreaterThan(0);
    expect(screen.getByText("CIN/REGISTRATION NUMBER")).toBeDefined();
    expect(screen.getAllByText("REG-123")).toHaveLength(1);
    expect(screen.queryByText("CIN Number")).toBeNull();
    expect(screen.queryByText("Registration Number")).toBeNull();
    expect(screen.getAllByText("Action needed").length).toBeGreaterThan(0);
    expect(screen.getByText(/Pending: Profile: Designation/)).toBeDefined();
  });

  it("displays legacy cinNumber once under CIN/REGISTRATION NUMBER without duplicate display", async () => {
    getMyCompany.mockResolvedValue({
      success: true,
      data: {
        data: {
          ...company,
          registrationNumber: "",
          cinNumber: "U72900KA2021PTC123456",
        },
      },
    });

    render(<RecruiterProfile />);

    expect(await screen.findByText("CIN/REGISTRATION NUMBER")).toBeDefined();
    expect(screen.getAllByText("U72900KA2021PTC123456")).toHaveLength(1);
    expect(screen.queryByText("CIN Number")).toBeNull();
    expect(screen.queryByText("Registration Number")).toBeNull();
  });

  it("keeps the static help copy but navigates via real callbacks", async () => {
    render(<RecruiterProfile />);
    await screen.findAllByText("Asha Rao");

    const editButtons = screen.getAllByRole("button", { name: /edit/i });
    fireEvent.click(editButtons[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));
    expect(h.navigate).toHaveBeenCalledWith("/recruiter/info");
  });

  it("supports copying the recruiter id and opening the logo preview", async () => {
    const writeText = vi.fn();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<RecruiterProfile />);
    await screen.findAllByText("Asha Rao");

    fireEvent.click(screen.getByTitle("Copy Recruiter ID"));
    expect(writeText).toHaveBeenCalledWith("HSR-ADMIN-042");
    expect(screen.getByText("Copied")).toBeDefined();

    fireEvent.click(screen.getByTitle("View company logo"));
    expect(screen.getByText("Company Logo Preview")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Company Logo Preview")).toBeNull();
  });

  it("navigates to profile completion from the verification card", async () => {
    recruiterProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          ...recruiter,
          companyCompletion: {
            completed: false,
            percentage: 80,
            incomplete: ["Full company address"],
          },
        },
      },
    });
    render(<RecruiterProfile />);
    await screen.findAllByText("Asha Rao");

    const completeButtons = screen.getAllByRole("button", { name: /complete/i });
    expect(completeButtons.length).toBe(2);
    fireEvent.click(completeButtons[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));
    expect(h.navigate).toHaveBeenCalledWith("/recruiter/info");
    fireEvent.click(completeButtons[1]);
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));
    expect(h.navigate).toHaveBeenCalledWith("/recruiter/company-info");
  });

  it("shows an error when both APIs fail", async () => {
    recruiterProfile.mockRejectedValue(new Error("offline"));
    getMyCompany.mockRejectedValue(new Error("offline"));
    render(<RecruiterProfile />);

    expect(
      await screen.findByText(/Could not load your profile from the server/)
    ).toBeDefined();
  });

  it("hides company info, identity verification, and profile verification for admin-created managed recruiters", async () => {
    recruiterProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          ...recruiter,
          companyEmail: "managed-hr@acme.com",
          isManagedHiringHr: true,
          isAdminManaged: true,
          managedHiringHrId: "HSMR-042",
          portalMode: "managed_hiring",
        },
      },
    });

    render(<RecruiterProfile />);

    expect((await screen.findAllByText("Asha Rao")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Identity Verification/i)).toBeNull();
    expect(screen.queryByText(/Profile Verification/i)).toBeNull();
    expect(screen.queryByText(/Company Information/i)).toBeNull();
    expect(screen.queryByText("WhatsApp Number")).toBeNull();
    expect(screen.queryByText("9876543211")).toBeNull();
    expect(screen.queryByText("MG Road, Bengaluru")).toBeNull();
    expect(screen.queryByText("REG-123")).toBeNull();
    expect(screen.queryByText("Pending")).toBeNull();
    expect(screen.getAllByText("HSMR-042").length).toBeGreaterThan(0);
    expect(screen.getByText(/Recruiter Information/i)).toBeDefined();
    expect(screen.getByText("Account Details")).toBeDefined();
    expect(screen.getByText("Login Email").parentElement).toHaveTextContent(
      "managed-hr@acme.com"
    );
  });
});
