import { AVATAR_COLORS } from "./launchpadEnrollmentsData";

import { resolveStudentDisplayId } from "../../StudentAccounts/utils/studentAccountUtils";

export const DEFAULT_TOTAL_FEE = 120000;
export const DEFAULT_PORTAL_FEE = 1000;

export const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

export const formatDisplayDate = (value) => {
  if (!value || value === "—") return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

export const formatWorkModeLocation = (item) => {
  const workLoc = item.application?.careerPreferences?.preferredWorkLocation;
  const city = item.candidate?.personal?.city;
  const state = item.candidate?.personal?.state;
  const modeMap = {
    ONSITE: "On-site",
    REMOTE: "Remote",
    HYBRID: "Hybrid",
    OPEN_TO_ALL: "Open to All",
  };
  const modeLabel = modeMap[workLoc] || workLoc || "";
  const place = [city, state].filter(Boolean).join(", ");
  if (modeLabel && place) return `${modeLabel} — ${place}`;
  return modeLabel || place || "—";
};

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const LEGACY_TIME_CYCLE_DAYS = 60;

const TIME_CYCLE_MONTHS = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

const TIME_CYCLE_STYLES = {
  COMPLETED: { color: "#059669", background: "#ECFDF5", borderColor: "#A7F3D0" },
  ONBOARDED: { color: "#1D4ED8", background: "#EFF6FF", borderColor: "#BFDBFE" },
  NEUTRAL: { color: "#94A3B8", background: "#F8FAFC", borderColor: "#E2E8F0" },
  EXPIRED: { color: "#DC2626", background: "#FEF2F2", borderColor: "#FECACA" },
  WARNING: { color: "#EA580C", background: "#FFF7ED", borderColor: "#FED7AA" },
  ACTIVE: { color: "#15803D", background: "#DCFCE7", borderColor: "#86EFAC" },
};

const parsePositiveInt = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean"
  ) {
    return null;
  }
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 1 ? numeric : null;
};

const toCalendarUtcMs = (date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

const parseCalendarUtcMs = (value) => {
  if (!value || value === "—") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : toCalendarUtcMs(value);
  }
  const raw = String(value).trim();
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]) - 1;
    const day = Number(isoDateOnly[3]);
    return Date.UTC(year, month, day);
  }
  const parts = raw.split(" ");
  if (parts.length === 3 && TIME_CYCLE_MONTHS[parts[1]] !== undefined) {
    return Date.UTC(Number(parts[2]), TIME_CYCLE_MONTHS[parts[1]], Number(parts[0]));
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : toCalendarUtcMs(parsed);
};

export const isSnapshotEnrollmentRecord = (record) => {
  if (!record || typeof record !== "object" || record instanceof Date) {
    return false;
  }
  if (record.timeCycleMode === "LEGACY") {
    return false;
  }
  if (parsePositiveInt(record.deploymentCommitmentDays) === null) {
    return false;
  }
  return parseCalendarUtcMs(record.registrationStartDate) !== null;
};

const computeLegacyTimeCycleDisplay = (
  approvedDate,
  currentStatus,
  referenceDate = new Date()
) => {
  if (
    currentStatus === "Payment Completed" ||
    currentStatus === "Payment Completed / Onboarding Pending"
  ) {
    return { label: "Completed", style: TIME_CYCLE_STYLES.COMPLETED };
  }
  if (currentStatus === "Onboarded") {
    return { label: "Onboarded", style: TIME_CYCLE_STYLES.ONBOARDED };
  }
  if (currentStatus === "Closed") {
    return { label: "Closed", style: TIME_CYCLE_STYLES.NEUTRAL };
  }
  if (
    currentStatus === "Rejected" ||
    currentStatus === "Rejected / Refund Pending" ||
    currentStatus === "Refunded" ||
    (currentStatus !== "Approved/Payment Due" &&
      currentStatus !== "Approved / Payment Pending" &&
      currentStatus !== "Payment Due")
  ) {
    return { label: "—", style: TIME_CYCLE_STYLES.NEUTRAL };
  }

  const startUtcMs = parseCalendarUtcMs(approvedDate);
  if (startUtcMs === null) {
    return { label: `${LEGACY_TIME_CYCLE_DAYS} days left`, style: TIME_CYCLE_STYLES.ACTIVE };
  }

  const todayUtcMs = toCalendarUtcMs(new Date(referenceDate));
  const daysPassed = Math.floor((todayUtcMs - startUtcMs) / MS_PER_DAY);
  const remaining = LEGACY_TIME_CYCLE_DAYS - daysPassed;

  if (remaining <= 0) {
    return { label: `${remaining} days left`, style: TIME_CYCLE_STYLES.EXPIRED };
  }
  if (remaining <= 10) {
    return { label: `${remaining} days left`, style: TIME_CYCLE_STYLES.WARNING };
  }
  return { label: `${remaining} days left`, style: TIME_CYCLE_STYLES.ACTIVE };
};

const computeSnapshotTimeCycleDisplay = (
  student,
  currentStatus,
  referenceDate = new Date()
) => {
  const status = currentStatus ?? student.currentStatus;
  if (
    status === "Rejected" ||
    status === "Rejected / Refund Pending" ||
    status === "Refunded"
  ) {
    return { label: "—", style: TIME_CYCLE_STYLES.NEUTRAL };
  }
  if (status === "Onboarded") {
    return { label: "Onboarded", style: TIME_CYCLE_STYLES.ONBOARDED };
  }
  if (status === "Closed") {
    return { label: "Closed", style: TIME_CYCLE_STYLES.NEUTRAL };
  }

  const commitmentDays = parsePositiveInt(student.deploymentCommitmentDays);
  const startUtcMs = parseCalendarUtcMs(student.registrationStartDate);
  if (commitmentDays === null || startUtcMs === null) {
    return { label: "—", style: TIME_CYCLE_STYLES.NEUTRAL };
  }

  const todayUtcMs = toCalendarUtcMs(new Date(referenceDate));
  const elapsedDays = Math.max(0, Math.floor((todayUtcMs - startUtcMs) / MS_PER_DAY));
  const remaining = commitmentDays - elapsedDays;

  if (remaining <= 0) {
    return { label: "Completed", style: TIME_CYCLE_STYLES.COMPLETED };
  }
  if (remaining <= 10) {
    return { label: `${remaining} days left`, style: TIME_CYCLE_STYLES.WARNING };
  }
  return { label: `${remaining} days left`, style: TIME_CYCLE_STYLES.ACTIVE };
};

export const computeTimeCycleDisplay = (
  studentOrApprovedDate,
  currentStatus,
  referenceDate = new Date()
) => {
  if (isSnapshotEnrollmentRecord(studentOrApprovedDate)) {
    return computeSnapshotTimeCycleDisplay(
      studentOrApprovedDate,
      currentStatus,
      referenceDate
    );
  }

  const isRecordObject =
    studentOrApprovedDate &&
    typeof studentOrApprovedDate === "object" &&
    !(studentOrApprovedDate instanceof Date);
  const approvedDate = isRecordObject
    ? studentOrApprovedDate.approvedDate
    : studentOrApprovedDate;
  const resolvedStatus = isRecordObject
    ? currentStatus ?? studentOrApprovedDate.currentStatus
    : currentStatus;

  return computeLegacyTimeCycleDisplay(approvedDate, resolvedStatus, referenceDate);
};

export const isVerifiedPayment = (payment) => {
  if (!payment) return false;
  if (payment.isOffline === false) return true;
  const v = String(payment.verification || "Verified — Receipt confirmed")
    .trim()
    .toLowerCase();
  return v.startsWith("verified");
};

export const mapBackendToStudent = (item, idx = 0) => {
  const firstName = item.firstName || item.candidate?.firstName || "Candidate";
  const lastName = item.lastName || item.candidate?.lastName || "";
  const fullName = `${firstName} ${lastName}`.trim();
  const initials = `${firstName[0] || ""}${lastName[0] || ""}`.toUpperCase() || "C";
  const email = item.email || item.candidate?.email || item.user?.email || "—";
  const phone = item.candidate?.personal?.contactNumber || item.phone || "—";
  // The profile or career domain the candidate chose when registering. Older enrollments
  // that never saved one fall back to the career preference they filled in, else a dash.
  const careerDomain =
    item.selectedCareerDomain ||
    item.application?.selectedCareerDomain ||
    item.application?.careerPreferences?.preferredCareerDomain ||
    "—";
  const jobRole =
    item.selectedProfile ||
    item.selectedCareerDomain ||
    item.application?.selectedCareerDomain ||
    item.jobRole ||
    item.application?.careerPreferences?.preferredJobRole ||
    item.candidate?.preferences?.preferredJobRole ||
    "—";

  const rawStatus = String(item.status || "PENDING").toUpperCase();
  const reviewStatus = item.application?.reviewStatus;
  let currentStatus = "Registration Completed";
  if (rawStatus === "REFUND") {
    currentStatus = "Refunded";
  } else if (rawStatus === "CLOSED") {
    currentStatus = "Closed";
  } else if (rawStatus === "REJECTED" || (rawStatus === "PENDING" && reviewStatus === "REJECTED")) {
    currentStatus = "Rejected / Refund Pending";
  } else if (rawStatus === "ONBOARDED") {
    currentStatus = "Onboarded";
  } else if (rawStatus === "COMPLETED") {
    currentStatus = "Payment Completed / Onboarding Pending";
  } else if (rawStatus === "ONGOING" || rawStatus === "PAYMENT_DUE") {
    currentStatus = "Approved / Payment Pending";
  } else if (rawStatus === "PENDING") {
    currentStatus = "Registration Completed";
  }

  const createdAt = item.createdAt ? new Date(item.createdAt) : new Date();
  const commitmentDays = parsePositiveInt(item.deploymentCommitmentDays);
  const rawRegStartDate = item.registrationStartDate
    ? new Date(item.registrationStartDate)
    : null;
  const validRegStartDate =
    rawRegStartDate && !Number.isNaN(rawRegStartDate.getTime())
      ? rawRegStartDate
      : null;
  const isSnapshotTimeCycle = isSnapshotEnrollmentRecord({
    timeCycleMode: item.timeCycleMode,
    deploymentCommitmentDays: commitmentDays,
    registrationStartDate: validRegStartDate,
  });
  const effectiveRegistrationDate = isSnapshotTimeCycle
    ? validRegStartDate
    : createdAt;
  const registrationDate = formatDisplayDate(effectiveRegistrationDate);
  const uniqueId = item.enrollmentId || `HLCP${String(idx + 1).padStart(5, "0")}`;
  const studentId = resolveStudentDisplayId(item);

  const totalFee = Number(item.totalFee) > 0 ? Number(item.totalFee) : DEFAULT_TOTAL_FEE;
  const rawPayments = Array.isArray(item.payments) ? item.payments : [];
  const normalizedPayments = rawPayments.map((p, pIdx) => {
    const isOffline = p.isOffline !== false;
    return {
      id: p._id || p.id || `${uniqueId}-pay-${pIdx}`,
      date: p.date || p.createdAt || createdAt.toISOString(),
      amount: Number(p.amount) || 0,
      mode: p.mode || p.method || (isOffline ? "Offline" : "Portal Online"),
      account: p.account || (isOffline ? "Company Bank Account" : "Portal Gateway"),
      verification: p.verification || "Verified — Receipt confirmed",
      reference: p.reference || "—",
      remarks: p.remarks || "",
      recordedBy: p.recordedBy || "Admin",
      isOffline,
    };
  });

  const paymentsList =
    normalizedPayments.length > 0
      ? normalizedPayments
      : [
          {
            id: `${uniqueId}-portal`,
            date: createdAt.toISOString(),
            amount: DEFAULT_PORTAL_FEE,
            mode: "Portal Online",
            account: "Portal Gateway",
            verification: "Verified — Receipt confirmed",
            reference: item.portalTxnId || uniqueId,
            remarks: "Initial registration fee paid on portal",
            recordedBy: "Portal System",
            isOffline: false,
          },
        ];

  const portalPaid =
    item.portalPaid !== undefined
      ? Number(item.portalPaid)
      : paymentsList
          .filter((p) => !p.isOffline)
          .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const computedSum = paymentsList
    .filter((p) => isVerifiedPayment(p))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const totalPaid =
    item.totalPaid !== undefined
      ? Number(item.totalPaid)
      : normalizedPayments.length > 0
      ? computedSum
      : currentStatus === "Payment Completed" ||
        currentStatus === "Payment Completed / Onboarding Pending" ||
        currentStatus === "Onboarded" ||
        currentStatus === "Closed"
      ? totalFee
      : portalPaid;

  const offlinePaid =
    item.offlinePaid !== undefined
      ? Number(item.offlinePaid)
      : Math.max(0, totalPaid - portalPaid);
  const remainingDue =
    item.remainingDue !== undefined
      ? Number(item.remainingDue)
      : Math.max(0, totalFee - totalPaid);

  const offlineEntries = paymentsList.filter(
    (p) => p.isOffline && isVerifiedPayment(p)
  );
  const lastOfflinePayment =
    item.lastOfflinePayment !== undefined
      ? item.lastOfflinePayment
      : offlineEntries.length > 0
      ? offlineEntries[offlineEntries.length - 1]
      : null;

  const latestPaymentMode =
    item.latestPaymentMode ||
    (lastOfflinePayment ? lastOfflinePayment.mode : paymentsList[0]?.mode || "Portal Online");

  const highestEdu = item.candidate?.academics?.highestEducation || {};
  const branchParts = [highestEdu.course, highestEdu.specialization].filter(Boolean).join(" ");
  const fallbackQualification = branchParts
    ? `${branchParts}${highestEdu.passingYear ? ` (${highestEdu.passingYear})` : ""}`
    : highestEdu.college || "—";
  const qualification =
    item.selectedQualification ||
    item.application?.selectedQualification ||
    fallbackQualification;
  const branchQualification = qualification;

  const candidateType =
    item.selectedCandidateType ||
    item.application?.selectedCandidateType ||
    item.candidate?.personal?.candidateType ||
    item.candidateType ||
    (item.candidate?.experience?.isExperienced ? "Experienced" : "Fresher");

  const joiningAvailability =
    item.selectedJoiningAvailability ||
    item.application?.selectedJoiningAvailability ||
    item.application?.careerPreferences?.availabilityToJoin ||
    "—";

  const portalPayment = Array.isArray(item.portalPayments) ? item.portalPayments[0] : null;
  const couponCode = item.couponCode || portalPayment?.couponCode || "";
  const discountAmount = Number(item.discountAmount ?? portalPayment?.discountAmount ?? 0) || 0;

  return {
    id: item._id || item.enrollmentId || idx + 1,
    sNo: idx + 1,
    uniqueId,
    enrollmentId: item.enrollmentId || uniqueId,
    studentId,
    applicationId:
      item.application?._id?.toString?.() ||
      (typeof item.applicationId === "object"
        ? item.applicationId?.toString?.()
        : item.applicationId) ||
      null,
    name: fullName,
    fullName,
    avatar: initials,
    avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
    email,
    phone,
    jobRole,
    candidateType,
    qualification,
    careerDomain,
    joiningAvailability,
    branchQualification,
    workModeLocation: formatWorkModeLocation(item),
    registrationDate,
    registrationDateIso: new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(effectiveRegistrationDate),
    approvedDate: formatDisplayDate(item.startDate),
    paymentCompleteDate: formatDisplayDate(item.completedAt),
    onboardedDate: formatDisplayDate(item.onboardedAt),
    onboardingStartDate: formatDisplayDate(item.onboardingStartDate),
    onboardingEndDate: formatDisplayDate(item.onboardingEndDate),
    onboardingCompanyName: item.onboardingCompanyName || "",
    rejectedDate: formatDisplayDate(item.rejectedAt),
    refundedDate: formatDisplayDate(item.refundedAt),
    closedDate: formatDisplayDate(item.closedAt),
    couponCode,
    discountAmount,
    deploymentCommitmentDays: isSnapshotTimeCycle ? commitmentDays : null,
    registrationStartDate: isSnapshotTimeCycle
      ? validRegStartDate.toISOString()
      : null,
    timeCycleMode: isSnapshotTimeCycle ? "SNAPSHOT" : "LEGACY",
    isSnapshotTimeCycle,
    currentStatus,
    rejectionReason: item.rejectionReason || "",
    portalTxnId: item.portalTxnId || paymentsList.find((p) => !p.isOffline)?.reference || uniqueId,
    fee: totalFee,
    totalFee,
    portalPaid,
    offlinePaid,
    totalPaid,
    remainingDue,
    lastOfflinePayment,
    latestPaymentMode,
    paidAmount: formatINR(totalPaid),
    totalAmount: formatINR(totalFee),
    program: "Corporate Launchpad",
    college: highestEdu.college || "University",
    degree: highestEdu.course || "Degree",
    payments: paymentsList,
    candidate: item.candidate || null,
    application: item.application || null,
    rawBackendData: item,
  };
};
