import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../../services/admin/corporate-launchpad-enrollments", () => ({
  getCorporateLaunchpadEnrollments: vi.fn(),
  getCorporateLaunchpadEnrollmentStats: vi.fn(),
  getCorporateLaunchpadEnrollmentProfile: vi.fn(),
  updateLaunchpadEnrollmentStatus: vi.fn(),
  recordLaunchpadOfflinePayment: vi.fn(),
  updateLaunchpadOfflinePayment: vi.fn(),
  deleteLaunchpadOfflinePayment: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

import LaunchpadEnrollmentTable, { StatusBadge } from "../components/LaunchpadEnrollmentTable";
import LaunchpadStats from "../components/LaunchpadStats";
import LaunchpadToolbar, { LaunchpadStatusTabs } from "../components/LaunchpadToolbar";
import ViewProfileModal from "../components/ViewProfileModal";
import { computeTimeCycleDisplay, formatWorkModeLocation } from "../data/launchpadHelpers";
import {
  updateLaunchpadEnrollmentStatus,
  recordLaunchpadOfflinePayment,
  updateLaunchpadOfflinePayment,
  deleteLaunchpadOfflinePayment,
} from "../../../../services/admin/corporate-launchpad-enrollments";

const sampleStudentDue = {
  id: "enr-5",
  sNo: 1,
  uniqueId: "LPE-2026-0005",
  enrollmentId: "LPE-2026-0005",
  studentId: "HS-STU-0005",
  name: "Kisan Sonawane",
  email: "kisansonawane700@gmail.com",
  phone: "9307342318",
  jobRole: "AI & Machine Learning",
  candidateType: "College Student",
  qualification: "B.Tech / B.E.",
  joiningAvailability: "Within 15 Days",
  branchQualification: "B.E. IT (2025)",
  workModeLocation: "On-site — Pune",
  registrationDate: "26 Nov 2026",
  approvedDate: "26 Nov 2026",
  paymentCompleteDate: "—",
  currentStatus: "Approved/Payment Due",
  portalTxnId: "RZP-907119482",
  totalFee: 120000,
  portalPaid: 1000,
  offlinePaid: 40000,
  totalPaid: 41000,
  remainingDue: 79000,
  lastOfflinePayment: {
    date: "2026-11-28T00:00:00.000Z",
    amount: 40000,
    mode: "Bank Transfer / NEFT / IMPS",
    reference: "NEFT-AXIS-88392011",
    remarks: "1st installment verified",
    recordedBy: "Admin",
    isOffline: true,
  },
  latestPaymentMode: "Bank Transfer / NEFT / IMPS",
  payments: [
    {
      id: "p1",
      date: "2026-11-26T00:00:00.000Z",
      amount: 1000,
      mode: "Portal Online",
      reference: "RZP-907119482",
      remarks: "Initial registration fee paid on portal",
      recordedBy: "Portal System",
      isOffline: false,
    },
    {
      id: "p2",
      date: "2026-11-28T00:00:00.000Z",
      amount: 40000,
      mode: "Bank Transfer / NEFT / IMPS",
      reference: "NEFT-AXIS-88392011",
      remarks: "1st installment verified",
      recordedBy: "Admin",
      isOffline: true,
    },
  ],
};

describe("LaunchpadEnrollmentTable & ViewProfileModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders Payment Details, Last Payment & Date, and Payment Mode columns in list", () => {
    const onView = vi.fn();
    render(
      <LaunchpadEnrollmentTable
        students={[sampleStudentDue]}
        totalCount={1}
        currentPage={1}
        pageSize={10}
        onViewStudent={onView}
      />
    );

    expect(screen.getByText("Payment Details")).toBeInTheDocument();
    expect(screen.getByText("Job Role")).toBeInTheDocument();
    expect(screen.getByText("Candidate Type")).toBeInTheDocument();
    expect(screen.getByText("Qualification / Course")).toBeInTheDocument();
    expect(screen.getByText("Joining Availability")).toBeInTheDocument();
    expect(screen.getByText("College Student")).toBeInTheDocument();
    expect(screen.getByText("B.Tech / B.E.")).toBeInTheDocument();
    expect(screen.getByText("AI & Machine Learning")).toBeInTheDocument();
    expect(screen.getByText("Within 15 Days")).toBeInTheDocument();
    expect(screen.queryByText("Preferred Career Domain")).not.toBeInTheDocument();
    expect(screen.getByText("Last Payment & Date")).toBeInTheDocument();
    expect(screen.getByText("Last Payment Transaction ID")).toBeInTheDocument();
    expect(screen.getByText("Payment Mode")).toBeInTheDocument();

    expect(screen.getByText("₹41,000")).toBeInTheDocument();
    expect(screen.getByText(/\/ ₹1,20,000/)).toBeInTheDocument();
    expect(screen.getByText("Due: ₹79,000")).toBeInTheDocument();
    expect(screen.getByText("+ ₹40,000")).toBeInTheDocument();
    expect(screen.getByText("NEFT-AXIS-88392011")).toBeInTheDocument();
    expect(screen.getByText("Bank Transfer / NEFT / IMPS")).toBeInTheDocument();
  });

  it("renders View page sections and records offline payment via backend service", async () => {
    const onUpdateStudent = vi.fn();
    const onRefresh = vi.fn();
    const onClose = vi.fn();

    recordLaunchpadOfflinePayment.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          enrollmentId: "LPE-2026-0005",
          status: "COMPLETED",
          totalFee: 120000,
          portalPaid: 1000,
          offlinePaid: 119000,
          totalPaid: 120000,
          remainingDue: 0,
          completedAt: "2026-11-30T00:00:00.000Z",
          payments: [
            ...sampleStudentDue.payments,
            {
              _id: "p3",
              date: "2026-11-30T00:00:00.000Z",
              amount: 79000,
              mode: "UPI / QR",
              reference: "UPI-FINAL-001",
              remarks: "Full balance cleared",
              recordedBy: "Admin",
              isOffline: true,
            },
          ],
          firstName: "Kisan",
          lastName: "Sonawane",
          email: "kisansonawane700@gmail.com",
        },
      },
    });

    render(
      <ViewProfileModal
        isOpen
        onClose={onClose}
        student={sampleStudentDue}
        onUpdateStudent={onUpdateStudent}
        onRefresh={onRefresh}
      />
    );

    expect(screen.getByText("Student & Enrollment Details")).toBeInTheDocument();
    expect(screen.getByText("Qualification / Course")).toBeInTheDocument();
    expect(screen.getByText("Applied Job Role")).toBeInTheDocument();
    expect(screen.getByText("Joining Availability")).toBeInTheDocument();
    expect(screen.getByText("B.Tech / B.E.")).toBeInTheDocument();
    expect(screen.getAllByText(/AI & Machine Learning/).length).toBeGreaterThan(0);
    expect(screen.getByText("Within 15 Days")).toBeInTheDocument();
    expect(screen.queryByText("Preferred Career Domain")).not.toBeInTheDocument();
    expect(screen.getByText("Fee Summary & Record Offline Payment")).toBeInTheDocument();
    expect(screen.getByText("Last Payment & Date")).toBeInTheDocument();
    expect(screen.getAllByText("Payment Mode").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("+ ₹40,000")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Fill Remaining Balance"));
    expect(screen.getByLabelText(/Amount Received/i)).toHaveValue(79000);

    fireEvent.change(screen.getByLabelText(/Payment Received In/i), {
      target: { value: "Company UPI" },
    });
    fireEvent.change(screen.getByLabelText(/Verification Status/i), {
      target: { value: "Verified — Receipt confirmed" },
    });
    fireEvent.change(screen.getByLabelText(/Transaction ID/i), {
      target: { value: "UPI-FINAL-001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));

    await waitFor(() => {
      expect(recordLaunchpadOfflinePayment).toHaveBeenCalledWith(
        "LPE-2026-0005",
        expect.objectContaining({
          amount: 79000,
          mode: "UPI / QR",
          account: "Company UPI",
          verification: "Verified — Receipt confirmed",
          reference: "UPI-FINAL-001",
        })
      );
      expect(onUpdateStudent).toHaveBeenCalled();
      expect(onRefresh).toHaveBeenCalled();
    });
  });

  it("supports Update Approval Status, Edit Payment, and Delete Payment in View page", async () => {
    const onUpdateStudent = vi.fn();
    const onRefresh = vi.fn();

    updateLaunchpadEnrollmentStatus.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          enrollmentId: "LPE-2026-0005",
          status: "ONBOARDED",
          firstName: "Kisan",
          lastName: "Sonawane",
          payments: sampleStudentDue.payments,
        },
      },
    });

    updateLaunchpadOfflinePayment.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          enrollmentId: "LPE-2026-0005",
          status: "ONGOING",
          firstName: "Kisan",
          lastName: "Sonawane",
          payments: [
            sampleStudentDue.payments[0],
            {
              ...sampleStudentDue.payments[1],
              _id: "p2",
              amount: 45000,
              account: "Company UPI",
              verification: "Pending",
            },
          ],
        },
      },
    });

    deleteLaunchpadOfflinePayment.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          enrollmentId: "LPE-2026-0005",
          status: "ONGOING",
          firstName: "Kisan",
          lastName: "Sonawane",
          payments: [sampleStudentDue.payments[0]],
        },
      },
    });

    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={sampleStudentDue}
        onUpdateStudent={onUpdateStudent}
        onRefresh={onRefresh}
      />
    );

    // Edit Payment
    fireEvent.click(screen.getByRole("button", { name: "Edit payment" }));
    expect(screen.getByText("Edit Offline Payment")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Amount Received/i), {
      target: { value: "45000" },
    });
    fireEvent.change(screen.getByLabelText(/Payment Received In/i), {
      target: { value: "Company UPI" },
    });
    fireEvent.change(screen.getByLabelText(/Verification Status/i), {
      target: { value: "Pending" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Payment" }));

    await waitFor(() => {
      expect(updateLaunchpadOfflinePayment).toHaveBeenCalledWith(
        "LPE-2026-0005",
        "p2",
        expect.objectContaining({
          amount: 45000,
          account: "Company UPI",
          verification: "Pending",
        })
      );
    });

    // 3. Delete Payment
    fireEvent.click(screen.getByRole("button", { name: "Delete payment" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(deleteLaunchpadOfflinePayment).toHaveBeenCalledWith(
        "LPE-2026-0005",
        "p2"
      );
    });
  });

  it("renders LaunchpadStats, LaunchpadToolbar, sorting, empty state, and status badges", () => {
    const onSelectStatus = vi.fn();
    const stats = {
      all: 6,
      approved: 2,
      paymentDue: 1,
      paymentCompleted: 1,
      onboarded: 1,
      rejected: 1,
    };

    render(
      <div>
        <LaunchpadStats stats={stats} activeStatus="All" onSelectStatus={onSelectStatus} />
        <LaunchpadStatusTabs stats={stats} activeStatus="Rejected" onSelectStatus={onSelectStatus} />
        <LaunchpadToolbar
          searchQuery="Aarav"
          onSearchChange={vi.fn()}
          activeStatus="All"
          onSelectStatus={onSelectStatus}
          selectedRole="All Roles"
          onRoleChange={vi.fn()}
          roles={["All Roles", "Software Developer", "Data Analyst"]}
          fromDate=""
          onFromDateChange={vi.fn()}
          toDate=""
          onToDateChange={vi.fn()}
          onClearFilters={vi.fn()}
          onExport={vi.fn()}
        />
        <StatusBadge status="Custom Status" />
      </div>
    );

    fireEvent.click(screen.getAllByText("Onboarded")[0]);
    fireEvent.click(screen.getAllByText("Rejected / Refund Pending")[1]);
    fireEvent.click(screen.getByTitle("Clear search"));
    fireEvent.click(screen.getByText("All Statuses"));
    fireEvent.click(screen.getAllByText("Payment Completed / Onboarding Pending")[1]);
    fireEvent.click(screen.getByText("All Roles"));
    fireEvent.click(screen.getByText("Data Analyst"));
    fireEvent.click(screen.getByText("Clear Filters"));
    fireEvent.click(screen.getByText("Export CSV"));
    expect(onSelectStatus).toHaveBeenCalled();

    const onSort = vi.fn();
    const onView = vi.fn();
    render(
      <LaunchpadEnrollmentTable
        students={[]}
        totalCount={0}
        currentPage={1}
        pageSize={10}
        onSort={onSort}
        onViewStudent={onView}
      />
    );
    expect(screen.getByText(/No students found matching/)).toBeInTheDocument();

    const completedStudent = {
      ...sampleStudentDue,
      id: "enr-done",
      currentStatus: "Payment Completed",
      paymentCompleteDate: "30 Nov 2026",
      totalPaid: 120000,
      remainingDue: 0,
      lastOfflinePayment: null,
      latestPaymentMode: "Portal Online",
    };
    const rejectedStudent = {
      ...sampleStudentDue,
      id: "enr-rej",
      sNo: 2,
      currentStatus: "Rejected",
      approvedDate: "—",
    };
    const onboardedStudent = {
      ...sampleStudentDue,
      id: "enr-onb",
      sNo: 3,
      currentStatus: "Onboarded",
      paymentCompleteDate: "30 Nov 2026",
    };

    render(
      <LaunchpadEnrollmentTable
        students={[completedStudent, rejectedStudent, onboardedStudent]}
        totalCount={3}
        currentPage={1}
        pageSize={10}
        onSort={onSort}
        onViewStudent={onView}
      />
    );

    ["Enrollment ID", "Name", "Student ID", "Email", "Phone", "Job Role", "Registration Date", "Approved Date", "Payment Details", "Payment Complete Date", "Current Status"].forEach((col) => {
      const headers = screen.getAllByText(col);
      fireEvent.click(headers[headers.length - 1]);
    });
    expect(onSort).toHaveBeenCalled();

    const tooltipBtns = screen.getAllByLabelText("Payment details breakdown");
    fireEvent.mouseEnter(tooltipBtns[0]);
    expect(screen.getByText("Remaining Due:")).toBeInTheDocument();
    fireEvent.mouseLeave(tooltipBtns[0]);

    const viewBtns = screen.getAllByRole("button", { name: "View" });
    fireEvent.click(viewBtns[0]);
    expect(onView).toHaveBeenCalled();
  });

  it("handles validation errors, reject box, onboard action, and API error states in ViewProfileModal", async () => {
    const toLocalIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const todayIso = toLocalIso(new Date());
    const recentIso = toLocalIso(new Date(Date.now() - 55 * 86400000));
    const expiredIso = toLocalIso(new Date(Date.now() - 65 * 86400000));

    expect(computeTimeCycleDisplay(todayIso, "Approved/Payment Due").label).toBe("60 days left");
    expect(computeTimeCycleDisplay(recentIso, "Approved/Payment Due").label).toBe("5 days left");
    expect(computeTimeCycleDisplay(expiredIso, "Approved/Payment Due").label).toContain("days left");
    expect(formatWorkModeLocation({ application: { careerPreferences: { preferredWorkLocation: "REMOTE" } }, candidate: { personal: { city: "Pune", state: "MH" } } })).toBe("Remote — Pune, MH");

    updateLaunchpadEnrollmentStatus.mockResolvedValueOnce({
      success: false,
      message: "Status update error",
    });
    recordLaunchpadOfflinePayment.mockResolvedValueOnce({
      success: false,
      message: "Payment save error",
    });

    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={sampleStudentDue}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    // Trigger form validation errors
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid payment amount/i);

    fireEvent.change(screen.getByLabelText(/Amount Received/i), { target: { value: "999999" } });
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot exceed remaining balance/i);

    // API failure handling
    fireEvent.change(screen.getByLabelText(/Amount Received/i), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    await waitFor(() => expect(recordLaunchpadOfflinePayment).toHaveBeenCalled());

    // Reject option is not available once approved
    expect(screen.queryByRole("button", { name: /^Reject/i })).not.toBeInTheDocument();

    // Reject box with empty & valid reason on Registration Completed (API returns failure)
    cleanup();
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={{
          ...sampleStudentDue,
          currentStatus: "Registration Completed",
        }}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Reject Enrollment" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Rejection" }));
    fireEvent.change(screen.getByLabelText(/Rejection Reason/i), { target: { value: "Deferred" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Rejection" }));
    await waitFor(() => expect(updateLaunchpadEnrollmentStatus).toHaveBeenCalled());

    // Render Payment Completed -> Mark as Onboarded, plus Onboarded and Rejected views
    cleanup();
    updateLaunchpadEnrollmentStatus.mockResolvedValueOnce({
      success: true,
      data: { data: { enrollmentId: "LPE-2026-0005", status: "ONBOARDED", firstName: "Kisan", lastName: "Sonawane" } },
    });
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={{
          ...sampleStudentDue,
          currentStatus: "Payment Completed",
          paymentCompleteDate: "30 Nov 2026",
          totalPaid: 120000,
          remainingDue: 0,
        }}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "Acme Corp" },
    });
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2027-11-30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save & update onboarding" }));
    await waitFor(() =>
      expect(updateLaunchpadEnrollmentStatus).toHaveBeenCalledWith("LPE-2026-0005", {
        status: "ONBOARDED",
        onboardingCompanyName: "Acme Corp",
        onboardingStartDate: "2026-12-01",
        onboardingEndDate: "2027-11-30",
      })
    );

    cleanup();
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={{ ...sampleStudentDue, currentStatus: "Rejected", rejectionReason: "No longer interested" }}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getAllByText(/No longer interested/).length).toBeGreaterThanOrEqual(1);
  });

  it("approves Not Approved enrollment via backend service", async () => {
    const notApprovedStudent = {
      ...sampleStudentDue,
      currentStatus: "Not Approved",
      approvedDate: "—",
      offlinePaid: 0,
      totalPaid: 1000,
      remainingDue: 119000,
      lastOfflinePayment: null,
      latestPaymentMode: "Portal Online",
      payments: [sampleStudentDue.payments[0]],
    };

    updateLaunchpadEnrollmentStatus.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          enrollmentId: "LPE-2026-0005",
          status: "ONGOING",
          startDate: "2026-11-30T00:00:00.000Z",
          totalFee: 120000,
          portalPaid: 1000,
          offlinePaid: 0,
          totalPaid: 1000,
          remainingDue: 119000,
          firstName: "Kisan",
          lastName: "Sonawane",
        },
      },
    });

    const onUpdateStudent = vi.fn();
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={notApprovedStudent}
        onUpdateStudent={onUpdateStudent}
        onRefresh={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Approve Enrollment" }));
    const approveBtns = await screen.findAllByRole("button", { name: "Approve Enrollment" });
    fireEvent.click(approveBtns[approveBtns.length - 1]);

    await waitFor(() => {
      expect(updateLaunchpadEnrollmentStatus).toHaveBeenCalledWith(
        "LPE-2026-0005",
        { status: "ONGOING" }
      );
      expect(onUpdateStudent).toHaveBeenCalled();
    });
  });

  it("renders snapshot Time Cycle consistently in table & ViewProfileModal, protects legacy records, and avoids hardcoded 60-day copy", () => {
    const now = new Date();
    const tenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 10);
    const snapshotStudent = {
      ...sampleStudentDue,
      id: "enr-snap-1",
      enrollmentId: "LPE-2026-0105",
      currentStatus: "Not Approved",
      approvedDate: "—",
      deploymentCommitmentDays: 30,
      registrationStartDate: tenDaysAgo.toISOString(),
      timeCycleMode: "SNAPSHOT",
      isSnapshotTimeCycle: true,
    };

    const legacyStudent = {
      ...sampleStudentDue,
      id: "enr-legacy-1",
      enrollmentId: "LPE-2026-0001",
      currentStatus: "Not Approved",
      approvedDate: "—",
      isSnapshotTimeCycle: false,
      timeCycleMode: "LEGACY",
    };

    render(
      <LaunchpadEnrollmentTable
        students={[snapshotStudent, legacyStudent]}
        totalCount={2}
        currentPage={1}
        pageSize={10}
        onViewStudent={vi.fn()}
      />
    );

    expect(screen.getByText("20 days left")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(1);

    cleanup();

    // Snapshot modal view shows registration start date explanation without 60-day wording
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={snapshotStudent}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByText("20 days left")).toBeInTheDocument();
    expect(screen.getByText(/Time Cycle continues from the saved Registration Start Date/i)).toBeInTheDocument();
    expect(screen.queryByText(/60-day/i)).not.toBeInTheDocument();

    cleanup();

    // Legacy modal view preserves legacy Time Cycle and does not claim registration-date rule applies
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={legacyStudent}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByText(/starts the legacy Time Cycle/i)).toBeInTheDocument();
    expect(screen.queryByText(/Time Cycle runs from the Registration Start Date/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/60-day/i)).not.toBeInTheDocument();

    cleanup();

    // Payment Completed snapshot enrollment continues counting down rather than resetting/completing early
    render(
      <ViewProfileModal
        isOpen
        onClose={vi.fn()}
        student={{ ...snapshotStudent, currentStatus: "Payment Completed" }}
        onUpdateStudent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByText("20 days left")).toBeInTheDocument();
  });
});
