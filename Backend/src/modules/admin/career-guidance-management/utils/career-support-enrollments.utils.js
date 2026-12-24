// Turns a paid Career Support booking (and the student's profile) into the rows the admin
// "Career Support Enrollments" screen shows. Nothing here talks to the database.

import {
  addCalendarMonths,
  getPlanDurationMonths,
} from "../../../career-guidance/career-guidance-plans.util.js";
import { buildSessionCounts } from "./career-support-tickets.utils.js";
import { textOrDash, formatDisplayDate, countByPeriod, sortNewestFirst } from "./career-support-shared.utils.js";

const PLAN_LABELS = { 1: "1 Month", 3: "3 Months", 6: "6 Months", 12: "1 Year" };

/** "1 Month", "3 Months", "6 Months", "1 Year", or "N Months" for any other length. */
export const planLabelFor = (durationMonths) => PLAN_LABELS[durationMonths] || `${durationMonths} Months`;

const validDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

/**
 * One row per paid plan. The enrollment date is when the student paid, and the plan runs
 * for its length from then, the same rule the student side uses to decide a plan has
 * expired.
 */
export const buildEnrollmentRow = ({ booking, candidate, now = new Date() }) => {
  const durationMonths = getPlanDurationMonths(booking.planId, booking.planDuration);
  const enrolledAt = validDate(booking.paymentDate) || validDate(booking.createdAt);
  const expiresAt = enrolledAt ? addCalendarMonths(enrolledAt, durationMonths) : null;
  const candidateName = [candidate?.firstName, candidate?.lastName].filter(Boolean).join(" ");
  const price = Number(booking.planPrice);

  return {
    id: String(booking._id),
    ...(booking.enrollmentId ? { enrollmentId: booking.enrollmentId } : {}),
    // The same id the student sees as their Student ID.
    uniqueId: textOrDash(candidate?.userId || booking.candidateId),
    name: textOrDash(booking.fullName || candidateName),
    email: textOrDash(booking.emailAddress),
    mobile: textOrDash(booking.mobileNumber || candidate?.personal?.contactNumber),
    subscriptionPlan: planLabelFor(durationMonths),
    planName: textOrDash(booking.planName),
    planPrice: Number.isFinite(price) ? price : null,
    enrollmentDate: formatDisplayDate(enrolledAt),
    enrolledAt: enrolledAt ? enrolledAt.toISOString() : null,
    expiryDate: formatDisplayDate(expiresAt),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    status: expiresAt && expiresAt > now ? "Active" : "Expired",
    college: textOrDash(candidate?.academics?.higherEducation?.collegeName),
    candidateType: textOrDash(booking.candidateType),
    qualification: textOrDash(booking.qualification),
    preferredDomain: textOrDash(booking.preferredDomain),
    careerStatus: textOrDash(booking.careerStatus),
    supportNeeded: textOrDash(booking.supportNeeded),
    preferredContactMethod: textOrDash(booking.preferredContactMethod),
    goalsAndChallenges: textOrDash(booking.goalsAndChallenges),
    termsAccepted: Boolean(booking.termsAccepted),
    ...buildSessionCounts(booking),
  };
};

/** The four numbers at the top of the screen, worked out from the rows. */
export const buildEnrollmentStats = (rows, now = new Date()) => ({
  totalEnrollments: rows.length,
  ...countByPeriod(rows.map((row) => row.enrolledAt), now),
});

/** Newest enrollment first. Rows with no known date go last. */
export const sortEnrollmentRows = (rows) => sortNewestFirst(rows, "enrolledAt");
