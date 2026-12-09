import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockGetCandidateProfile = vi.fn();
const mockSendEmailOtp = vi.fn();
const mockVerifyEmailOtp = vi.fn();
const mockChangeEmail = vi.fn();

vi.mock("../../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => mockGetCandidateProfile(...args),
}));

vi.mock("../../../../services/candidate/candidate-auth/candidate-change", () => ({
  sendEmailOtp: (...args) => mockSendEmailOtp(...args),
  verifyEmailOtp: (...args) => mockVerifyEmailOtp(...args),
  changeEmail: (...args) => mockChangeEmail(...args),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import MyProfile from "../MyProfile";

describe("MyProfile Change Email flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          firstName: "Asha",
          lastName: "Rao",
          email: "studentgoogle@gmail.com",
          personal: {},
        },
      },
    });
    mockSendEmailOtp.mockResolvedValue({ success: true, data: {} });
    mockVerifyEmailOtp.mockResolvedValue({ success: true, data: {} });
    mockChangeEmail.mockResolvedValue({ success: true, data: {} });
  });

  afterEach(() => {
    localStorage.clear();
    cleanup();
  });

  it("keeps missing preferences and a cached resume empty for a new profile", async () => {
    const cachedResumeUrl = "https://www.google.com/";
    localStorage.setItem("candidateResumeUrl", cachedResumeUrl);

    render(
      <MemoryRouter>
        <MyProfile />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("studentgoogle@gmail.com")).toBeInTheDocument();
    });

    expect(screen.queryByText(cachedResumeUrl)).not.toBeInTheDocument();
    expect(screen.queryByText("Yes, I'm open")).not.toBeInTheDocument();
    expect(screen.getAllByText("-").length).toBeGreaterThanOrEqual(6);
  });

  it("allows updating email directly from Student Profile via OTP modal", async () => {
    render(
      <MemoryRouter>
        <MyProfile />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("studentgoogle@gmail.com")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Change Email" }));
    expect(
      screen.getByRole("heading", { name: "UPDATE E-MAIL ID" }),
    ).toBeInTheDocument();

    // Step 1: verify current email
    const currentEmailSection = screen
      .getByLabelText("CURRENT E-MAIL ID")
      .closest("div");
    fireEvent.click(
      within(currentEmailSection).getByRole("button", { name: "Send OTP" }),
    );
    await waitFor(() => {
      expect(mockSendEmailOtp).toHaveBeenCalledWith({
        email: "studentgoogle@gmail.com",
        purpose: "CHANGE_EMAIL_CURRENT",
      });
    });

    for (let digit = 1; digit <= 6; digit += 1) {
      fireEvent.change(screen.getByLabelText(`OTP digit ${digit}`), {
        target: { value: String(digit) },
      });
    }
    fireEvent.click(screen.getByRole("button", { name: "Verify E-mail Id" }));

    await waitFor(() => {
      expect(screen.getByText("Current e-mail verified.")).toBeInTheDocument();
    });

    // Step 2: verify new email
    fireEvent.change(screen.getByLabelText("NEW E-MAIL ID"), {
      target: { value: "studentmail@gmail.com" },
    });
    const newEmailSection = screen
      .getByLabelText("NEW E-MAIL ID")
      .closest("div");
    fireEvent.click(
      within(newEmailSection).getByRole("button", { name: "Send OTP" }),
    );
    await waitFor(() => {
      expect(mockSendEmailOtp).toHaveBeenCalledWith({
        email: "studentmail@gmail.com",
        purpose: "CHANGE_EMAIL",
      });
    });

    for (let digit = 1; digit <= 6; digit += 1) {
      fireEvent.change(screen.getByLabelText(`OTP digit ${digit}`), {
        target: { value: String(digit) },
      });
    }
    fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "UPDATE E-MAIL ID" })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "UPDATE E-MAIL ID" }));

    await waitFor(() => {
      expect(mockChangeEmail).toHaveBeenCalledWith("studentmail@gmail.com");
      expect(screen.getByText("studentmail@gmail.com")).toBeInTheDocument();
    });
  });
});
