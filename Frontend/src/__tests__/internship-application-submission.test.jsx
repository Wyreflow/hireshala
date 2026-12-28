import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  cleanup,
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

vi.mock("../hooks/useProgramPricing", () => ({
  default: () => ({
    internshipProgram: {
      name: "Premium Internship Program",
      price: 10000,
      selectionTimeline: 100,
      isActive: true,
    },
  }),
}));

vi.mock("../services/candidate/candidateServices", () => ({
  getCandidateProfile: vi.fn().mockResolvedValue({ success: true, data: { studentId: "STU-101" } }),
}));

vi.mock("../services/student/internshipProgramPayment.service", () => ({
  getInternshipProgramStatus: vi.fn(),
  createInternshipProgramPaymentOrder: vi.fn(),
  verifyInternshipProgramPayment: vi.fn(),
}));

import {
  getInternshipProgramStatus,
  createInternshipProgramPaymentOrder,
  verifyInternshipProgramPayment,
} from "../services/student/internshipProgramPayment.service";
import InternshipEnrollmentDashboard from "../pages/Candidate/Premium/PremiumInternshipProgram/InternshipEnrollmentDashboard";
import StudentInternshipProgram from "../pages/Candidate/Premium/PremiumInternshipProgram/StudentInternshipProgram";
import EnrollmentModal from "../pages/Candidate/Premium/PremiumInternshipProgram/components/EnrollmentModal";
import { fillAndProceedEnrollmentModal } from "./enrollmentModalTestHelper";
import PrivateApi from "../utils/privateApi";
import App from "../App";

vi.mock("../utils/helper/loadRazorpay", () => ({
  loadRazorpay: vi.fn(),
  dismissRazorpayCheckout: vi.fn(),
  shouldUseApprovalBypass: vi.fn(() => false),
}));

vi.mock("../hooks/usePurchaseProfileGate", () => ({
  usePurchaseProfileGate: () => ({
    isProfileModalOpen: false,
    closeProfileModal: vi.fn(),
    ensureProfileComplete: vi.fn().mockResolvedValue({ allowed: true }),
    handleProfileGateError: vi.fn(() => false),
    confirmGatedApproval: vi.fn(),
  }),
  usePurchaseModalLifecycle: vi.fn(),
}));

vi.mock("../routes/StudentPortalRoute", () => ({
  default: () => {
    throw new Error("Chunk load failed");
  },
}));

import { loadRazorpay } from "../utils/helper/loadRazorpay";

const ENROLLED_STATUS_FIXTURE = {
  enrolled: true,
  enrollmentId: "HS-INT-2026-0000E1",
  programName: "Premium Internship Program",
  selectedRole: "Full-Stack Developer",
  selectedCandidateType: "Student",
  status: "ONGOING",
  statusLabel: "Ongoing",
  enrollmentDate: "2026-12-01T00:00:00.000Z",
  selectionDeadline: "2027-03-11T00:00:00.000Z",
  commitmentDays: 100,
  daysPassed: 5,
  remainingDays: 95,
  currentProgramFee: 10000,
  isExpired: false,
  amount: 12000,
  currency: "INR",
  paymentStatus: "SUCCESS",
  razorpayPaymentId: "pay_123",
};

function renderEnrollmentDashboard() {
  return render(
    <MemoryRouter initialEntries={["/student/internship-program/enrolled"]}>
      <Routes>
        <Route
          path="/student/internship-program/enrolled"
          element={<InternshipEnrollmentDashboard />}
        />
        <Route
          path="/student/internship-program"
          element={<div>Program Landing Page</div>}
        />
      </Routes>
    </MemoryRouter>
  );
}

function renderInternshipProgram() {
  return render(
    <MemoryRouter initialEntries={["/student/internship-program"]}>
      <Routes>
        <Route
          path="/student/internship-program"
          element={<StudentInternshipProgram />}
        />
        <Route
          path="/student/internship-program/enrolled"
          element={<div>Enrolled Dashboard Page</div>}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("InternshipEnrollmentDashboard dynamic status & safety", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    getInternshipProgramStatus.mockResolvedValue({ data: { data: { enrolled: false } } });
    localStorage.clear();
  });

  it("waits for backend status and renders dynamic enrollment values without hardcoded defaults", async () => {
    let resolveStatus;
    getInternshipProgramStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        })
    );

    renderEnrollmentDashboard();

    expect(screen.getByText(/Verifying enrollment/i)).toBeInTheDocument();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
    expect(screen.queryByText("HS-INT-2026-0001")).not.toBeInTheDocument();
    expect(screen.queryByText("19 Nov 2026")).not.toBeInTheDocument();

    await act(async () => {
      resolveStatus({
        data: {
          data: ENROLLED_STATUS_FIXTURE,
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Enrollment Confirmed!")).toBeInTheDocument();
    });

    expect(screen.getByText("HS-INT-2026-0000E1")).toBeInTheDocument();
    expect(screen.getByText("Full-Stack Developer")).toBeInTheDocument();
    expect(screen.getByText("Ongoing")).toBeInTheDocument();
    expect(screen.getByText("1 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("11 March 2027")).toBeInTheDocument();
    expect(screen.getByText("100 Days")).toBeInTheDocument();
    expect(screen.getByText("₹12,000 · Paid")).toBeInTheDocument();
    expect(screen.getByText("100-Day Selection Assurance")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Go to Dashboard/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download Confirmation/i })).not.toBeInTheDocument();
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
  });

  it("renders Congratulations and Refer & Earn page permanently when candidate status is SELECTED", async () => {
    getInternshipProgramStatus.mockResolvedValueOnce({
      data: {
        data: {
          ...ENROLLED_STATUS_FIXTURE,
          status: "SELECTED",
          statusLabel: "Selected",
          referralCode: "HSR-REF-2026",
        },
      },
    });

    renderEnrollmentDashboard();

    expect(await screen.findByText("Congratulations!")).toBeInTheDocument();
    expect(screen.getByText("Thank You for Choosing Hireshala.")).toBeInTheDocument();
    expect(screen.getByText("Refer & Earn")).toBeInTheDocument();
    expect(screen.getByText("HS-INT-2026-0000E1")).toBeInTheDocument();
    expect(screen.getByText("1 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Full-Stack Developer")).toBeInTheDocument();
    expect(screen.getByText("HSR-REF-2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy Code/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Share on WhatsApp/i })).toBeInTheDocument();
    expect(screen.queryByText("Enrollment Confirmed!")).not.toBeInTheDocument();
  });

  it("clears stale localStorage keys and redirects to /student/internship-program when enrolled is false", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    localStorage.setItem("internshipEnrollment", JSON.stringify({ status: "Waiting List" }));

    let resolveStatus;
    getInternshipProgramStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        })
    );

    renderEnrollmentDashboard();

    expect(screen.getByText(/Verifying enrollment/i)).toBeInTheDocument();

    await act(async () => {
      resolveStatus({
        data: {
          data: {
            enrolled: false,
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

  it.each([
    [401, "Unauthorized", /session could not be verified/i],
    [403, "Forbidden", /do not have permission/i],
    [404, "Candidate profile not found", /candidate profile could not be found/i],
    [500, "Internal Server Error", /temporarily unavailable/i],
    [503, "Service unavailable", /temporarily unavailable/i],
  ])(
    "shows retryable error screen on HTTP %s without redirecting or white-screening",
    async (status, message, expectedText) => {
      getInternshipProgramStatus.mockRejectedValueOnce({
        response: { status, data: { message } },
      });

      renderEnrollmentDashboard();

      await waitFor(() => {
        expect(screen.getByText(/Unable to Verify Enrollment/i)).toBeInTheDocument();
      });
      expect(screen.getByRole("alert")).toHaveTextContent(expectedText);
      expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
      expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
    }
  );

  it("shows retryable error screen on network error without redirecting", async () => {
    getInternshipProgramStatus.mockRejectedValueOnce(new Error("Network Error"));

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/check your connection/i);
    });
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("shows retryable error screen on malformed response without an explicit enrolled boolean", async () => {
    getInternshipProgramStatus.mockResolvedValueOnce({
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
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Program Landing Page")).not.toBeInTheDocument();
  });

  it("retries via getInternshipProgramStatus after a temporary failure and prevents overlapping retry requests", async () => {
    let resolveRetry;
    getInternshipProgramStatus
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

    expect(getInternshipProgramStatus).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveRetry({
        data: {
          data: ENROLLED_STATUS_FIXTURE,
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Enrollment Confirmed!")).toBeInTheDocument();
    });

    expect(getInternshipProgramStatus).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem("internshipProgramEnrolled")).toBe("true");
  });

  it("does not update state or localStorage after component unmount", async () => {
    let resolveStatus;
    getInternshipProgramStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        })
    );

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = renderEnrollmentDashboard();

    unmount();

    await act(async () => {
      resolveStatus({
        data: {
          data: ENROLLED_STATUS_FIXTURE,
        },
      });
    });

    expect(localStorage.getItem("internshipProgramEnrolled")).toBeNull();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});

describe("StudentInternshipProgram backend status source of truth", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("does not redirect on stale localStorage when backend returns enrolled: false", async () => {
    localStorage.setItem("internshipProgramEnrolled", "true");
    getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { enrolled: false } },
    });

    renderInternshipProgram();

    await waitFor(() => {
      expect(getInternshipProgramStatus).toHaveBeenCalledTimes(1);
    });

    expect(screen.queryByText("Enrolled Dashboard Page")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(localStorage.getItem("internshipProgramEnrolled")).toBeNull();
    });
  });

  it("redirects directly to /student/internship-program/enrolled when backend returns enrolled: true", async () => {
    getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: ENROLLED_STATUS_FIXTURE },
    });

    renderInternshipProgram();

    await waitFor(() => {
      expect(screen.getByText("Enrolled Dashboard Page")).toBeInTheDocument();
    });
  });
});

describe("InternshipEnrollmentDashboard edge cases", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("renders REFUND status, expired styling, and null/zero optional fields safely", async () => {
    getInternshipProgramStatus.mockResolvedValueOnce({
      data: {
        data: {
          ...ENROLLED_STATUS_FIXTURE,
          status: "REFUND",
          statusLabel: "Refund Initiated",
          isExpired: true,
          selectedRole: null,
          amount: 0,
          remainingDays: 0,
          daysPassed: 45,
        },
      },
    });

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByText("Enrollment Confirmed!")).toBeInTheDocument();
    });

    expect(screen.getByText("Refund Initiated")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("Paid")).toBeInTheDocument();
  });

  it("renders ONGOING status tone", async () => {
    getInternshipProgramStatus.mockResolvedValueOnce({
      data: {
        data: {
          ...ENROLLED_STATUS_FIXTURE,
          status: "ONGOING",
          statusLabel: "Ongoing",
        },
      },
    });

    renderEnrollmentDashboard();

    await waitFor(() => {
      expect(screen.getByText("Ongoing")).toBeInTheDocument();
    });
  });
});

describe("EnrollmentModal post-payment redirect", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  const setupRazorpayModal = () => {
    let capturedOptions = null;
    loadRazorpay.mockResolvedValueOnce(true);
    window.Razorpay = vi.fn(function (options) {
      capturedOptions = options;
      this.open = vi.fn();
      this.on = vi.fn();
    });
    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: {
        success: true,
        data: { id: "order_1", amount: 10000, currency: "INR", keyId: "rzp_test" },
      },
    });

    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <EnrollmentModal
          isOpen
          onClose={onClose}
          programData={{ name: "Premium Internship Program", price: 10000 }}
        />
      </MemoryRouter>
    );

    fillAndProceedEnrollmentModal();

    return { getOptions: () => capturedOptions, onClose };
  };

  it("navigates to /student/internship-program/enrolled with replace: true after verification succeeds", async () => {
    verifyInternshipProgramPayment.mockResolvedValueOnce({
      data: { success: true },
    });

    const { getOptions, onClose } = setupRazorpayModal();

    await waitFor(() => {
      expect(getOptions()).toBeTruthy();
    });

    await act(async () => {
      await getOptions().handler({
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "sig_1",
      });
    });

    expect(onClose).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith("/student/internship-program/enrolled", {
      replace: true,
    });
  });

  it("does not redirect on payment verification failure or modal dismissal", async () => {
    verifyInternshipProgramPayment.mockResolvedValueOnce({
      data: { success: false, message: "Verification failed" },
    });

    const { getOptions } = setupRazorpayModal();

    await waitFor(() => {
      expect(getOptions()).toBeTruthy();
    });

    await act(async () => {
      getOptions().modal.ondismiss();
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    await act(async () => {
      await getOptions().handler({
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "sig_1",
      });
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe("RouteErrorBoundary fallback", () => {
  it("renders Something went wrong and Reload Page when StudentPortalRoute throws", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(
        <MemoryRouter initialEntries={["/student/internship-program/enrolled"]}>
          <App />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("Something went wrong")).toBeInTheDocument();
      });
      expect(screen.getByRole("button", { name: /Reload Page/i })).toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
      consoleErrorSpy.mockRestore();
    }
  });
});

describe("getInternshipProgramStatus service", () => {
  it("calls PrivateApi.get('/premium/internship-program/status') and returns response", async () => {
    const actualService = await vi.importActual(
      "../services/student/internshipProgramPayment.service"
    );
    const getSpy = vi
      .spyOn(PrivateApi, "get")
      .mockResolvedValueOnce({ data: { data: ENROLLED_STATUS_FIXTURE } });

    const res = await actualService.getInternshipProgramStatus();

    expect(getSpy).toHaveBeenCalledWith("/premium/internship-program/status");
    expect(res.data.data).toEqual(ENROLLED_STATUS_FIXTURE);
    getSpy.mockRestore();
  });
});
