import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({
  getInternshipProgramStatus: vi.fn(),
  getCandidateReferEarnOverview: vi.fn(),
}));

vi.mock("../../../../../../services/student/internshipProgramPayment.service", () => ({
  getInternshipProgramStatus: (...args) => h.getInternshipProgramStatus(...args),
}));

vi.mock("../../../../../../services/student/referEarn.service", () => ({
  getCandidateReferEarnOverview: (...args) => h.getCandidateReferEarnOverview(...args),
  updateCandidateReferralBank: vi.fn(),
}));

import InternshipEnrollmentDashboard from "../../InternshipEnrollmentDashboard";

const baseStatus = {
  enrolled: true,
  enrollmentId: "INT-2026-C1C7A5",
  programName: "Internship Program",
  selectedRole: "Digital Marketing & Growth",
  selectedCandidateType: "Fresher",
  enrollmentDate: "2026-12-29T00:00:00.000Z",
  selectionDeadline: "2027-04-09T00:00:00.000Z",
  commitmentDays: 100,
  daysPassed: 1,
  remainingDays: 99,
  isExpired: false,
  amount: 10000,
  currency: "INR",
  paymentStatus: "SUCCESS",
  referralCode: "HSAYUSH678",
};

const overviewResponse = {
  data: {
    data: {
      eligible: true,
      account: {
        id: "acc-int-1",
        hireshalaId: "HS0A6678",
        program: "Internship Program",
        code: "HSAYUSH678",
        type: "Fixed",
        value: 1003,
        status: "Active",
        referrals: [],
        payouts: [],
        bank: { status: "Not Submitted" },
      },
      joinedReferrals: {
        "Internship Program": {
          code: "HSHARLEE675",
          referrerName: "Harleen Keswani",
        },
      },
    },
  },
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/student/internship-program/enrolled"]}>
      <Routes>
        <Route
          path="/student/internship-program/enrolled"
          element={<InternshipEnrollmentDashboard />}
        />
        <Route
          path="/student/internship-program"
          element={<div>Program Landing</div>}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("InternshipEnrollmentDashboard Refer & Earn persistence", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    h.getCandidateReferEarnOverview.mockResolvedValue(overviewResponse);
  });

  it("renders unified curved-split Refer & Earn card for SELECTED enrollments", async () => {
    h.getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { ...baseStatus, status: "SELECTED", statusLabel: "Selected" } },
    });

    renderPage();

    expect(await screen.findByText("Congratulations!")).toBeInTheDocument();
    expect(screen.getByText("Verified & Active")).toBeInTheDocument();
    expect(screen.getByText("Refer & Earn")).toBeInTheDocument();
    expect(await screen.findByText("₹1,003")).toBeInTheDocument();
    expect(screen.getByText("HSHARLEE675 (Harleen Keswani)")).toBeInTheDocument();
    expect(screen.getByText("HSAYUSH678")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Manage Earnings & Bank Details/i })).toBeInTheDocument();
  });

  it("keeps Refer & Earn visible across ONGOING enrollments", async () => {
    h.getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { ...baseStatus, status: "ONGOING", statusLabel: "Ongoing" } },
    });

    renderPage();

    expect(await screen.findByText("Enrollment Confirmed!")).toBeInTheDocument();
    expect(screen.getByText("Ongoing")).toBeInTheDocument();
    expect(screen.getByText("Refer & Earn")).toBeInTheDocument();
    expect(await screen.findByText("₹1,003")).toBeInTheDocument();
    expect(screen.getByText("HSHARLEE675 (Harleen Keswani)")).toBeInTheDocument();
  });

  it("keeps Refer & Earn visible on COMPLETED (closed) enrollments", async () => {
    h.getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { ...baseStatus, status: "COMPLETED", statusLabel: "Completed", isExpired: true } },
    });

    renderPage();

    expect(await screen.findByText("Enrollment Confirmed!")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Refer & Earn")).toBeInTheDocument();
    expect(await screen.findByText("HSAYUSH678")).toBeInTheDocument();
  });

  it("hides Refer & Earn when enrollment status is REJECTED or REFUND", async () => {
    h.getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { ...baseStatus, status: "REJECTED", statusLabel: "Rejected" } },
    });

    renderPage();

    expect(await screen.findByText("Enrollment Confirmed!")).toBeInTheDocument();
    await waitFor(() => {
      expect(h.getCandidateReferEarnOverview).toHaveBeenCalled();
    });
    expect(screen.queryByText("Refer & Earn")).not.toBeInTheDocument();
  });

  it("hides Refer & Earn box when application review is PENDING from admin side", async () => {
    h.getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { ...baseStatus, status: "PENDING", statusLabel: "Waiting List" } },
    });
    h.getCandidateReferEarnOverview.mockResolvedValueOnce({
      data: {
        data: {
          eligible: false,
          account: null,
          joinedReferrals: overviewResponse.data.data.joinedReferrals,
        },
      },
    });

    renderPage();

    expect(await screen.findByText("Congratulations!")).toBeInTheDocument();
    expect(screen.getByText("Waiting List")).toBeInTheDocument();
    expect(screen.getByText("Pending review")).toBeInTheDocument();
    await waitFor(() => {
      expect(h.getCandidateReferEarnOverview).toHaveBeenCalled();
    });
    expect(screen.getByText("HSHARLEE675 (Harleen Keswani)")).toBeInTheDocument();
    expect(screen.queryByText("Refer & Earn")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Copy Code/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Share on WhatsApp/i })).not.toBeInTheDocument();
  });

  it("hides Refer & Earn box on PENDING internship review even if another program referral account exists", async () => {
    h.getInternshipProgramStatus.mockResolvedValueOnce({
      data: { data: { ...baseStatus, status: "PENDING", statusLabel: "Waiting List" } },
    });

    renderPage();

    expect(await screen.findByText("Congratulations!")).toBeInTheDocument();
    expect(screen.getByText("Pending review")).toBeInTheDocument();
    await waitFor(() => {
      expect(h.getCandidateReferEarnOverview).toHaveBeenCalled();
    });
    expect(screen.queryByText("Refer & Earn")).not.toBeInTheDocument();
  });
});
