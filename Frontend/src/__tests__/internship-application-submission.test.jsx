import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock("../services/candidate/candidateServices", () => ({
  getCandidateEmail: vi.fn(),
  getCandidateProfile: vi.fn(),
  updateCandidateEmail: vi.fn(),
  updateCandidatePersonal: vi.fn(),
  addPremiumApplication: vi.fn(),
  uploadCandidateResume: vi.fn(),
}));

vi.mock("../utils/api", () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock("../hooks/useProgramPricing", () => ({
  default: () => ({
    internshipProgram: {
      name: "Premium Internship Program",
      price: 10000,
      isActive: true,
    },
  }),
}));

vi.mock("../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getCandidateUniqueId: vi.fn(() => "HRS12345"),
  },
}));

import apiClient from "../utils/api";
import InternshipEnrollmentDashboard from "../pages/Candidate/Premium/PremiumInternshipProgram/InternshipEnrollmentDashboard";

function renderEnrollmentDashboard() {
  return render(
    <MemoryRouter initialEntries={["/student/internship-program/enrolled"]}>
      <Routes>
        <Route
          path="/student/internship-program/enrolled"
          element={<InternshipEnrollmentDashboard />}
        />
        <Route
          path="/student/go-premium/internship-program"
          element={<div>Program Landing Page</div>}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("InternshipEnrollmentDashboard live verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("renders enrollment dashboard when localStorage is initially empty and payment quote confirms alreadyPaid: true", async () => {
    let resolveQuote;
    apiClient.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveQuote = resolve;
        })
    );

    renderEnrollmentDashboard();

    // Should wait for API verification instead of redirecting immediately
    expect(screen.getByText(/Verifying enrollment/i)).toBeInTheDocument();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();

    await act(async () => {
      resolveQuote({
        data: {
          data: {
            alreadyPaid: true,
            amount: 10000,
          },
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();
    });
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("clears enrollment localStorage keys and redirects only when API returns alreadyPaid: false", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    localStorage.setItem("internshipEnrollment", JSON.stringify({ status: "Waiting List" }));

    let resolveQuote;
    apiClient.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveQuote = resolve;
        })
    );

    renderEnrollmentDashboard();

    expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();

    await act(async () => {
      resolveQuote({
        data: {
          data: {
            alreadyPaid: false,
            amount: 10000,
          },
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Program Landing Page")).toBeInTheDocument();
    });
    expect(localStorage.getItem("internshipProgramEnrolled")).toBeNull();
    expect(localStorage.getItem("internshipEnrollment")).toBeNull();
  });

  it("preserves cached enrollment state and shows non-blocking Retry banner on 401", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    localStorage.setItem("internshipEnrollment", JSON.stringify({ enrollmentId: "HS-1" }));
    apiClient.get.mockRejectedValueOnce({
      response: { status: 401, data: { message: "Unauthorized" } },
    });

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/session could not be verified/i);
    });
    expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
    expect(localStorage.getItem("internshipEnrollment")).toBeTruthy();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("preserves uncached state and shows error screen with Retry on 404 without redirecting", async () => {
    apiClient.get.mockRejectedValueOnce({
      response: { status: 404, data: { message: "Candidate profile not found" } },
    });

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByText(/Unable to Verify Enrollment/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/candidate profile could not be found/i);
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("preserves cached enrollment state and shows Retry on 503 without clearing localStorage", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    localStorage.setItem("internshipEnrollment", JSON.stringify({ enrollmentId: "HS-1" }));
    apiClient.get.mockRejectedValueOnce({
      response: { status: 503, data: { message: "Pricing unavailable" } },
    });

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
    });
    expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
    expect(localStorage.getItem("internshipEnrollment")).toBeTruthy();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("does not redirect on network error and preserves enrollment state with Retry", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    localStorage.setItem("internshipEnrollment", JSON.stringify({ enrollmentId: "HS-1" }));
    apiClient.get.mockRejectedValueOnce(new Error("Network Error"));

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/check your connection/i);
    });
    expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
    expect(localStorage.getItem("internshipEnrollment")).toBeTruthy();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("preserves enrollment state on malformed response without an explicit alreadyPaid boolean", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    localStorage.setItem("internshipEnrollment", JSON.stringify({ enrollmentId: "HS-1" }));
    apiClient.get.mockResolvedValueOnce({
      data: {
        data: {
          amount: 10000,
        },
      },
    });

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Unable to verify your enrollment status/i);
    });
    expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
    expect(localStorage.getItem("internshipEnrollment")).toBeTruthy();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("retries verification using the payment quote endpoint after a temporary failure and prevents overlapping retry requests", async () => {
    let resolveRetry;
    apiClient.get
      .mockRejectedValueOnce({
        response: { status: 503, data: { message: "Service unavailable" } },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRetry = resolve;
          })
      );

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    });

    const retryButton = screen.getByRole("button", { name: /Retry/i });
    fireEvent.click(retryButton);
    fireEvent.click(retryButton);

    expect(apiClient.get).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveRetry({
        data: {
          data: {
            alreadyPaid: true,
            amount: 10000,
          },
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Internship Enrollment")).toBeInTheDocument();
    });

    expect(apiClient.get).toHaveBeenCalledTimes(2);
    expect(apiClient.get).toHaveBeenNthCalledWith(
      1,
      "/premium/internship-program/payment/quote"
    );
    expect(apiClient.get).toHaveBeenNthCalledWith(
      2,
      "/premium/internship-program/payment/quote"
    );
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
  });

  it("does not update state or localStorage after component unmount", async () => {
    let resolveQuote;
    apiClient.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveQuote = resolve;
        })
    );

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = render(
      <MemoryRouter initialEntries={["/student/internship-program/enrolled"]}>
        <Routes>
          <Route
            path="/student/internship-program/enrolled"
            element={<InternshipEnrollmentDashboard />}
          />
          <Route
            path="/student/go-premium/internship-program"
            element={<div>Program Landing Page</div>}
          />
        </Routes>
      </MemoryRouter>
    );

    unmount();

    await act(async () => {
      resolveQuote({
        data: {
          data: {
            alreadyPaid: true,
            amount: 10000,
          },
        },
      });
    });

    expect(localStorage.getItem("internshipProgramEnrolled")).toBeNull();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
