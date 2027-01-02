import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CandidateVerification from "../CandidateSignup/CandidateVerification";
import CandidateSignup from "../CandidateSignup/CandidateSignup";
import StudentEmailVerification from "../UpdateEmail/StudentEmailVerification";

const mocks = vi.hoisted(() => ({
  sendOtpHandler: vi.fn(),
  verifyOtpHandler: vi.fn(),
  candidateSignup: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});
vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@react-oauth/google", () => ({
  GoogleLogin: () => <div data-testid="google-login" />,
}));
vi.mock("../../../services/constants/constantServices", () => ({
  sendOtpHandler: mocks.sendOtpHandler,
  verifyOtpHandler: mocks.verifyOtpHandler,
}));
vi.mock("../../../services/candidate/candidate-auth/candidate-authentication", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    candidateSignup: mocks.candidateSignup,
  };
});

describe("candidate verification signup handoff", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mocks.verifyOtpHandler.mockResolvedValue({ success: true });
  });

  afterEach(cleanup);

  it("verifies OTP without reading plaintext password from sessionStorage and redirects to login", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/student-signup/verify",
            state: { email: "asha@example.com", fromSignup: true },
          },
        ]}
      >
        <CandidateVerification />
      </MemoryRouter>
    );

    screen.getAllByLabelText(/OTP digit/i).forEach((input, index) => {
      fireEvent.change(input, { target: { value: String(index + 1) } });
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify Email" }));

    await waitFor(() =>
      expect(mocks.verifyOtpHandler).toHaveBeenCalledWith(
        "asha@example.com",
        "123456",
        "REGISTER"
      )
    );
    expect(mocks.navigate).toHaveBeenCalledWith("/candidate-login", {
      state: { email: "asha@example.com", verified: true },
    });
    expect(sessionStorage.getItem("pendingCandidateSignup")).toBeNull();
  });

  it("shows the student career hero content across signup and OTP verification pages", () => {
    const pages = [
      { entry: "/student-signup", el: <CandidateSignup /> },
      {
        entry: {
          pathname: "/student-signup/verify",
          state: { email: "asha@example.com", fromSignup: true },
        },
        el: <CandidateVerification />,
      },
      {
        entry: {
          pathname: "/student-email-verification",
          state: { email: "asha@example.com" },
        },
        el: <StudentEmailVerification />,
      },
    ];

    for (const p of pages) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[p.entry]}>{p.el}</MemoryRouter>
      );

      expect(
        screen.getByText((_, node) =>
          node?.tagName === "H1" &&
          /Your next career step starts here\./i.test(node.textContent || "")
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText("Explore Exciting Career Opportunities")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Unlock Exclusive Premium Opportunities")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Get the Career Support You Need")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Jobs. Internships. Career Support.")
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/Hire the right talent/i)
      ).not.toBeInTheDocument();

      unmount();
    }
  });

  it("keeps student signup on the same page and switches only the right side to OTP verification after submitting", async () => {
    mocks.candidateSignup.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={["/student-signup"]}>
        <CandidateSignup />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("FIRST NAME"), { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText("LAST NAME"), { target: { value: "Rao" } });
    fireEvent.change(screen.getByLabelText("EMAIL ADDRESS"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("PASSWORD"), { target: { value: "Strong@123" } });
    fireEvent.change(screen.getByLabelText("CONFIRM PASSWORD"), { target: { value: "Strong@123" } });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Verify Your Email" })).toBeInTheDocument();
    });

    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(screen.getByText("asha@example.com")).toBeInTheDocument();
    expect(
      screen.getByText((_, node) =>
        node?.tagName === "H1" && /Your next career step starts here\./i.test(node.textContent || "")
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back to Sign Up" }));
    expect(screen.getByRole("heading", { name: "Create Candidate Account" })).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
