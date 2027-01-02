const toDate = (value) => (value ? new Date(value) : null);

const DEFAULT_TOTAL_PROGRAM_FEE = 120000;
const DEFAULT_COMMITMENT_DAYS = 60;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const amountOf = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

const toISTDayNumber = (dateInput) => {
  if (!dateInput) return null;
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  if (!year || !month || !day) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
};

const computeCommitmentProgress = (registrationDate, commitmentDays) => {
  const totalDays =
    Number.isInteger(Number(commitmentDays)) && Number(commitmentDays) >= 1
      ? Number(commitmentDays)
      : DEFAULT_COMMITMENT_DAYS;
  const startDay = toISTDayNumber(registrationDate);
  const todayDay = toISTDayNumber(new Date());
  if (startDay === null || todayDay === null) {
    return { commitmentDays: totalDays, daysPassed: 0, remainingDays: totalDays };
  }
  const elapsed = Math.max(0, todayDay - startDay);
  const daysPassed = Math.min(totalDays, elapsed);
  const remainingDays = Math.max(0, totalDays - elapsed);
  return { commitmentDays: totalDays, daysPassed, remainingDays };
};

/**
 * How much of the program fee the student has paid and how much is left.
 * Same arithmetic the admin sees: portal payments plus verified offline entries.
 * Returns null when there is no enrollment to measure against.
 */
export const buildLaunchpadFees = ({ payment, enrollment }) => {
  if (!enrollment) return null;
  // Same fallback the admin enrollments view uses when no fee was stored.
  const total = amountOf(enrollment.totalFee) || DEFAULT_TOTAL_PROGRAM_FEE;

  const entries = Array.isArray(enrollment.payments) ? enrollment.payments : [];
  const portalEntries = entries.filter((entry) => entry?.isOffline === false);
  const offlineEntries = entries.filter(
    (entry) =>
      entry?.isOffline !== false &&
      String(entry?.verification || "verified").toLowerCase().startsWith("verified")
  );

  const sum = (list) => list.reduce((acc, entry) => acc + amountOf(entry?.amount), 0);
  const paid = (portalEntries.length ? sum(portalEntries) : amountOf(payment?.amount)) + sum(offlineEntries);
  // The registration fee is what the student actually paid on the portal, never more
  // than the total; anything beyond it was recorded by the admin as installments.
  const registrationPaid = Math.min(paid, amountOf(payment?.amount));
  const installmentsPaid = paid - registrationPaid;

  return {
    currency: "INR",
    total,
    paid,
    remaining: Math.max(0, total - paid),
    registrationPaid,
    installmentsPaid,
  };
};

/**
 * What the candidate sees on their own Corporate Launchpad page after registering:
 * the profile they chose, where they stand, and the steps so far.
 *
 * Every date comes from a real record (payment, application, enrollment). Nothing is
 * invented: a step with no record behind it has no date.
 */
export const buildLaunchpadStatus = ({
  payment,
  application,
  enrollment,
  currentProgramFee,
  publishedProgramFee,
  currentProgramCurrency = "INR",
  deploymentCommitmentDays = DEFAULT_COMMITMENT_DAYS,
}) => {
  const registered = Boolean(payment || enrollment);
  const refunded = enrollment?.status === "REFUND";
  const rejected =
    !refunded &&
    (application?.reviewStatus === "REJECTED" || enrollment?.status === "REJECTED");
  const closed = enrollment?.status === "CLOSED";
  const onboarded = enrollment?.status === "ONBOARDED" || closed;
  const completed = enrollment?.status === "COMPLETED" || onboarded;
  const approved =
    application?.reviewStatus === "ACCEPTED" ||
    enrollment?.status === "ONGOING" ||
    completed;
  const rawReason =
    rejected || refunded
      ? enrollment?.rejectionReason || application?.rejectionReason
      : "";
  const rejectionReason = typeof rawReason === "string" ? rawReason.trim() : "";

  // Same wording the admin sees in the enrollments table.
  let status = { code: "PENDING", label: "Not Approved" };
  if (refunded) status = { code: "REFUND", label: "Refunded" };
  else if (rejected) status = { code: "REJECTED", label: "Rejected" };
  else if (closed) status = { code: "CLOSED", label: "Closed" };
  else if (onboarded) status = { code: "ONBOARDED", label: "Onboarded" };
  else if (completed) status = { code: "COMPLETED", label: "Payment Completed" };
  else if (approved) status = { code: "ONGOING", label: "Approved/Payment Due" };

  const stateOf = (done, current) => (done ? "done" : current ? "current" : "upcoming");

  const registrationDate = toDate(
    enrollment?.registrationStartDate ||
      payment?.paymentDate ||
      payment?.updatedAt ||
      enrollment?.createdAt
  );

  const history = [
    {
      key: "registered",
      label: "Registered and paid the registration fee",
      date: registrationDate,
      state: stateOf(registered, !registered),
    },
    {
      key: "review",
      label: "Reviewed by the Hireshala team",
      date: rejected || approved ? toDate(application?.updatedAt) : null,
      state: stateOf(rejected || approved, registered && !rejected && !approved),
    },
    rejected
      ? {
          key: "decision",
          label: "Application not approved",
          date: toDate(application?.updatedAt),
          state: "rejected",
        }
      : {
          key: "decision",
          label: "Approved for deployment",
          date: approved ? toDate(enrollment?.startDate) : null,
          state: stateOf(approved, false),
        },
  ];

  if (!rejected) {
    history.push({
      key: "completed",
      label: "Program payment completed",
      date: completed ? toDate(enrollment?.completedAt) : null,
      state: stateOf(completed, approved && !completed),
    });
  }

  const commitment = computeCommitmentProgress(
    registrationDate,
    enrollment?.deploymentCommitmentDays ?? deploymentCommitmentDays
  );

  return {
    registered,
    enrollmentId: enrollment?.enrollmentId || null,
    selectedProfile: application?.selectedProfile || payment?.selectedProfile || null,
    selectedCandidateType:
      application?.selectedCandidateType || payment?.selectedCandidateType || null,
    registrationDate,
    couponCode: payment?.couponCode || null,
    referralCode: payment?.referralCode || null,
    discountAmount: amountOf(payment?.discountAmount),
    publishedProgramFee:
      amountOf(publishedProgramFee) ||
      amountOf(currentProgramFee) ||
      amountOf(enrollment?.totalFee) ||
      DEFAULT_TOTAL_PROGRAM_FEE,
    currentProgramFee: amountOf(currentProgramFee) || null,
    currentProgramCurrency,
    commitmentDays: commitment.commitmentDays,
    daysPassed: commitment.daysPassed,
    remainingDays: commitment.remainingDays,
    status,
    rejectionReason: rejectionReason || null,
    fees: buildLaunchpadFees({ payment, enrollment }),
    history,
  };
};
