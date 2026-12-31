import { describe, it, expect } from "vitest";
import { computeTimeCycleDisplay, mapBackendToStudent } from "../data/launchpadHelpers";

// A row shaped like what the backend sends now: the payment fields the enrollments screen
// was built around, plus the profile the candidate chose when registering.
const row = (over = {}) => ({
  _id: "enr-1",
  enrollmentId: "LPE-2026-0010",
  firstName: "Asha",
  lastName: "Rao",
  email: "asha@example.com",
  status: "ONGOING",
  createdAt: "2026-12-01T10:00:00.000Z",
  totalFee: 120000,
  payments: [
    { _id: "p1", amount: 5000, isOffline: false },
    { _id: "p2", amount: 20000, isOffline: true, mode: "Bank Transfer" },
  ],
  candidate: { firstName: "Asha", lastName: "Rao", personal: { contactNumber: "9876543210" } },
  application: { _id: "app-1", reviewStatus: "ACCEPTED" },
  ...over,
});

describe("job role shown for an enrollment", () => {
  it("is the profile the candidate chose when registering", () => {
    expect(mapBackendToStudent(row({ selectedProfile: "Data Science" })).jobRole).toBe("Data Science");
  });

  it("prefers the chosen profile over everything else", () => {
    const student = mapBackendToStudent(
      row({
        selectedProfile: "Data Science",
        jobRole: "Cloud Computing",
        application: { careerPreferences: { preferredJobRole: "Web Development" } },
        candidate: { preferences: { preferredJobRole: "Finance" } },
      })
    );

    expect(student.jobRole).toBe("Data Science");
  });

  it("falls back, in order, to the role from the backend, the career preference, then the profile preference", () => {
    expect(mapBackendToStudent(row({ jobRole: "Cloud Computing" })).jobRole).toBe("Cloud Computing");
    expect(
      mapBackendToStudent(row({ application: { careerPreferences: { preferredJobRole: "Web Development" } } })).jobRole
    ).toBe("Web Development");
    expect(mapBackendToStudent(row({ candidate: { preferences: { preferredJobRole: "Finance" } } })).jobRole).toBe(
      "Finance"
    );
  });

  it("is a dash, never a made-up role, when nothing was ever chosen", () => {
    const student = mapBackendToStudent(row());

    expect(student.jobRole).toBe("—");
    expect(student.jobRole).not.toBe("Software Developer");
  });

  it("maps candidateType, qualification, careerDomain into jobRole, and joiningAvailability from registration selections", () => {
    const student = mapBackendToStudent(
      row({
        selectedCandidateType: "College Student",
        selectedQualification: "B.Tech / B.E.",
        selectedCareerDomain: "AI & Machine Learning",
        selectedJoiningAvailability: "Within 15 Days",
        candidate: { preferences: { preferredJobRole: "Finance" } },
      })
    );

    expect(student.candidateType).toBe("College Student");
    expect(student.qualification).toBe("B.Tech / B.E.");
    expect(student.careerDomain).toBe("AI & Machine Learning");
    expect(student.jobRole).toBe("AI & Machine Learning");
    expect(student.joiningAvailability).toBe("Within 15 Days");
  });
});

describe("the rest of the enrollment row still works alongside it", () => {
  it("keeps the payment figures worked out from the payment list", () => {
    const student = mapBackendToStudent(row({ selectedProfile: "Data Science" }));

    expect(student.totalFee).toBe(120000);
    expect(student.portalPaid).toBe(5000);
    expect(student.offlinePaid).toBe(20000);
    expect(student.totalPaid).toBe(25000);
    expect(student.remainingDue).toBe(95000);
    expect(student.payments).toHaveLength(2);
  });

  it("keeps the identity, contact and status fields and derives studentId from candidate or user references", () => {
    const student = mapBackendToStudent(row({ selectedProfile: "Data Science", studentId: "STU-10" }));

    expect(student.name).toBe("Asha Rao");
    expect(student.uniqueId).toBe("LPE-2026-0010");
    expect(student.studentId).toBe("STU-10");

    const derived = mapBackendToStudent(
      row({ candidate: { _id: "67a1b2c3d4e5f67890abcdef", firstName: "Asha", lastName: "Rao" } })
    );
    expect(derived.studentId).toBe("HSABCDEF");
    expect(student.phone).toBe("9876543210");
    expect(student.email).toBe("asha@example.com");
    expect(student.currentStatus).toBe("Approved / Payment Pending");
    expect(student.applicationId).toBe("app-1");
  });

  it("still shows a rejected application as Rejected / Refund Pending", () => {
    const student = mapBackendToStudent(
      row({ status: "PENDING", application: { _id: "app-1", reviewStatus: "REJECTED" } })
    );

    expect(student.currentStatus).toBe("Rejected / Refund Pending");
  });

  it("maps REFUND backend status to Refunded", () => {
    const student = mapBackendToStudent(row({ status: "REFUND" }));
    expect(student.currentStatus).toBe("Refunded");
  });
});

describe("snapshot-based vs legacy Time Cycle calculations", () => {
  it("tracks each new snapshot enrollment independently using saved registrationStartDate and deploymentCommitmentDays", () => {
    const refDate = new Date("2026-12-20T12:00:00.000Z");

    const studentA = mapBackendToStudent(
      row({
        enrollmentId: "LPE-2026-0101",
        status: "PENDING",
        createdAt: "2026-12-10T08:00:00.000Z",
        startDate: "2026-12-15T08:00:00.000Z",
        deploymentCommitmentDays: 30,
        registrationStartDate: "2026-12-10",
        timeCycleMode: "SNAPSHOT",
      })
    );
    const studentB = mapBackendToStudent(
      row({
        enrollmentId: "LPE-2026-0102",
        status: "ONGOING",
        createdAt: "2026-12-10T08:00:00.000Z",
        startDate: "2026-12-18T08:00:00.000Z",
        deploymentCommitmentDays: 60,
        registrationStartDate: "2026-12-10",
        timeCycleMode: "SNAPSHOT",
      })
    );
    const studentC = mapBackendToStudent(
      row({
        enrollmentId: "LPE-2026-0103",
        status: "COMPLETED",
        createdAt: "2026-12-10T08:00:00.000Z",
        completedAt: "2026-12-16T08:00:00.000Z",
        deploymentCommitmentDays: 120,
        registrationStartDate: "2026-12-10",
        timeCycleMode: "SNAPSHOT",
      })
    );

    expect(studentA.isSnapshotTimeCycle).toBe(true);
    expect(computeTimeCycleDisplay(studentA, studentA.currentStatus, refDate).label).toBe("20 days left");
    expect(computeTimeCycleDisplay(studentB, studentB.currentStatus, refDate).label).toBe("50 days left");
    expect(computeTimeCycleDisplay(studentC, studentC.currentStatus, refDate).label).toBe("110 days left");
  });

  it("never restarts countdown on approval, payment completion, or onboarding updates and renders Completed, Onboarded, and Rejected correctly", () => {
    const refDate = new Date("2026-12-20T12:00:00.000Z");
    const baseSnapshot = mapBackendToStudent(
      row({
        status: "PENDING",
        registrationStartDate: "2026-12-15",
        deploymentCommitmentDays: 30,
        timeCycleMode: "SNAPSHOT",
        startDate: "2026-12-19T10:00:00.000Z",
        completedAt: "2026-12-19T14:00:00.000Z",
      })
    );

    // Not Approved, Approved/Payment Due, Payment Completed all use the exact same registrationStartDate
    expect(computeTimeCycleDisplay(baseSnapshot, "Not Approved", refDate).label).toBe("25 days left");
    expect(computeTimeCycleDisplay(baseSnapshot, "Approved/Payment Due", refDate).label).toBe("25 days left");
    expect(computeTimeCycleDisplay(baseSnapshot, "Payment Completed", refDate).label).toBe("25 days left");

    // Rejected -> "—", Onboarded -> "Onboarded"
    expect(computeTimeCycleDisplay(baseSnapshot, "Rejected", refDate).label).toBe("—");
    expect(computeTimeCycleDisplay(baseSnapshot, "Onboarded", refDate).label).toBe("Onboarded");

    // Expired commitment -> "Completed"
    const expiredDate = new Date("2027-01-14T12:00:00.000Z");
    expect(computeTimeCycleDisplay(baseSnapshot, "Approved/Payment Due", expiredDate).label).toBe("Completed");
    expect(computeTimeCycleDisplay(baseSnapshot, "Payment Completed", new Date("2027-01-20T12:00:00.000Z")).label).toBe("Completed");
  });

  it("preserves legacy Time Cycle calculation and behavior without alteration", () => {
    const refDate = new Date("2026-12-20T12:00:00.000Z");
    const legacyRow = mapBackendToStudent(
      row({
        status: "ONGOING",
        createdAt: "2026-11-01T10:00:00.000Z",
        startDate: "2026-12-10T10:00:00.000Z",
      })
    );

    expect(legacyRow.isSnapshotTimeCycle).toBe(false);
    expect(legacyRow.timeCycleMode).toBe("LEGACY");
    expect(computeTimeCycleDisplay(legacyRow, "Not Approved", refDate).label).toBe("—");
    expect(computeTimeCycleDisplay(legacyRow, "Approved/Payment Due", refDate).label).toBe("50 days left");
    expect(computeTimeCycleDisplay(legacyRow, "Payment Completed", refDate).label).toBe("Completed");
    expect(computeTimeCycleDisplay(legacyRow, "Onboarded", refDate).label).toBe("Onboarded");
    expect(computeTimeCycleDisplay(legacyRow, "Rejected", refDate).label).toBe("—");
  });
});
