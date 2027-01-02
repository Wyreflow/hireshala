import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate, mockRecruiterLogin, mockLocationState } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockRecruiterLogin: vi.fn(),
  mockLocationState: { current: null },
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: "/recruiter-login", state: mockLocationState.current }),
  };
});

vi.mock("../../../../services/recruiter/recruiter-auth", () => ({
  recruiterLogin: mockRecruiterLogin,
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../ForgotPassword/ForgotPassword", () => ({
  default: () => null,
}));

vi.mock("../../components/RecruiterLeftHero", () => ({
  default: () => <div data-testid="recruiter-hero" />,
}));

vi.mock("../../CandidateLogin/components/BackButton", () => ({
  default: () => <button type="button">Back</button>,
}));

import RecruiterLogin from "../RecruiterLogin";

const fillAndSubmit = (container) => {
  fireEvent.change(screen.getByPlaceholderText(/name@company\.com|email/i), {
    target: { value: "recruiter@acme.com" },
  });
  fireEvent.change(screen.getByPlaceholderText(/password/i), {
    target: { value: "Password@123" },
  });
  fireEvent.submit(container.querySelector("form"));
};

describe("RecruiterLogin first-time profile redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLocationState.current = null;
  });

  it("redirects a first-time recruiter to /recruiter/info instead of /recruiter/dashboard", async () => {
    mockLocationState.current = { from: "/recruiter/dashboard" };
    mockRecruiterLogin.mockResolvedValue({
      success: true,
      data: { isFirstLogin: true, isManagedHiring: false },
    });

    const { container } = render(
      <MemoryRouter>
        <RecruiterLogin />
      </MemoryRouter>
    );

    fillAndSubmit(container);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/recruiter/info", { replace: true });
    });
  });

  it("redirects a returning recruiter to /recruiter/dashboard", async () => {
    mockRecruiterLogin.mockResolvedValue({
      success: true,
      data: { isFirstLogin: false, isManagedHiring: false },
    });

    const { container } = render(
      <MemoryRouter>
        <RecruiterLogin />
      </MemoryRouter>
    );

    fillAndSubmit(container);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/recruiter/dashboard", { replace: true });
    });
  });
});
