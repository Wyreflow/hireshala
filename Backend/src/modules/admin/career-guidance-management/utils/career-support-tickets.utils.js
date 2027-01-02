// Turns what is stored (a booking with tickets inside it, and the student's profile) into
// the rows the admin "Career Support Tickets" screen shows. Nothing here talks to the
// database, so it can be tested on its own.

import {
  getPlanDurationMonths,
  getPlanSessionLimit,
} from "../../../career-guidance/career-guidance-plans.util.js";
import { DASH, textOrDash, formatDisplayDate, countByPeriod, sortNewestFirst } from "./career-support-shared.utils.js";

/** What the student's ticket status is called on the admin screen. */
export const ticketStatusToUi = (status) => (status === "Completed" ? "Closed" : "Pending");

/** What the admin screen's status is stored as. */
export const ticketStatusFromUi = (uiStatus) => (uiStatus === "Closed" ? "Completed" : "In Progress");

/**
 * "Job", "Internship" or "Both", from the job types the student picked in their profile.
 * A dash when they never chose any, rather than a guess.
 */
export const deriveLookingFor = (preferredJobTypes) => {
  const types = (Array.isArray(preferredJobTypes) ? preferredJobTypes : [])
    .map((type) => String(type || "").trim())
    .filter(Boolean);

  if (types.length === 0) return DASH;

  const wantsInternship = types.some((type) => /intern/i.test(type));
  const wantsJob = types.some((type) => !/intern/i.test(type));

  if (wantsInternship && wantsJob) return "Both";
  return wantsInternship ? "Internship" : "Job";
};

/**
 * When the ticket was raised. Tickets live inside the booking and have no created-at
 * field, but their id carries the time they were made.
 */
export const ticketCreatedAt = (ticket) => {
  if (ticket?.createdAt) return new Date(ticket.createdAt);

  const hex = String(ticket?._id || "");
  if (/^[0-9a-f]{24}$/i.test(hex)) return new Date(Number.parseInt(hex.slice(0, 8), 16) * 1000);

  return null;
};

/**
 * How many sessions the student's plan gives them and how many are used. A session is used
 * when a ticket is closed, by the student or by an admin.
 */
export const buildSessionCounts = (booking) => {
  const durationMonths = getPlanDurationMonths(booking?.planId, booking?.planDuration);

  return {
    sessionsTotal: getPlanSessionLimit(durationMonths, booking?.totalSessions),
    sessionsUsed: (booking?.tickets || []).filter((ticket) => ticket.status === "Completed").length,
  };
};

/**
 * Resolves the candidate's birthplace (permanent) state.
 * Uses explicit permanent address state first, and only falls back to current address state
 * when `sameAsCurrent` is explicitly true.
 */
export const resolveBirthplaceState = (personal) => {
  const permanent = personal?.permanentAddress;
  const explicitState = permanent?.address?.state ?? permanent?.state;
  if (textOrDash(explicitState) !== DASH) {
    return textOrDash(explicitState);
  }
  if (permanent?.sameAsCurrent === true) {
    return textOrDash(personal?.currentAddress?.state);
  }
  return DASH;
};

/** One admin-screen row for one ticket. */
export const buildTicketRow = ({ booking, ticket, candidate }) => {
  const raisedAt = ticketCreatedAt(ticket);
  const higherEducation = candidate?.academics?.higherEducation || {};
  const currentAddress = candidate?.personal?.currentAddress || {};
  const roles = Array.isArray(candidate?.preferences?.preferredRoles)
    ? candidate.preferences.preferredRoles.filter(Boolean)
    : [];

  const candidateName = [candidate?.firstName, candidate?.lastName].filter(Boolean).join(" ");
  const studentId = textOrDash(candidate?.userId?.studentId ?? candidate?.studentId);

  return {
    id: String(ticket._id),
    ticketId: textOrDash(ticket.ticketId),
    studentName: textOrDash(booking.fullName || candidateName),
    studentId,
    uniqueId: studentId,
    mobile: textOrDash(booking.mobileNumber || candidate?.personal?.contactNumber),
    email: textOrDash(booking.emailAddress),
    availability: textOrDash(ticket.availability),
    subject: textOrDash(ticket.topic),
    lookingFor: deriveLookingFor(candidate?.preferences?.preferredJobTypes),
    lookingForRole: roles.length > 0 ? roles.join(", ") : DASH,
    passingYear: textOrDash(higherEducation.passingYear),
    currentState: textOrDash(currentAddress.state),
    currentCity: textOrDash(currentAddress.city),
    birthplaceState: resolveBirthplaceState(candidate?.personal),
    collegeState: textOrDash(higherEducation.collegeState ?? higherEducation.state),
    degree: textOrDash(higherEducation.degree),
    status: ticketStatusToUi(ticket.status),
    submittedOn: textOrDash(ticket.raisedDate) !== DASH ? ticket.raisedDate : formatDisplayDate(raisedAt),
    raisedAt: raisedAt ? raisedAt.toISOString() : null,
    completedAt: ticket.completedAt ? new Date(ticket.completedAt).toISOString() : null,
    description: textOrDash(ticket.summary),
    planName: textOrDash(booking.planName),
    ...buildSessionCounts(booking),
  };
};

/** The six numbers at the top of the screen, worked out from the rows. */
export const buildTicketStats = (rows, now = new Date()) => {
  const closed = rows.filter((row) => row.status === "Closed").length;

  return {
    totalTickets: rows.length,
    ...countByPeriod(rows.map((row) => row.raisedAt), now),
    closed,
    pending: rows.length - closed,
  };
};

/** Newest first. Rows with no known time go last. */
export const sortTicketRows = (rows) => sortNewestFirst(rows, "raisedAt");
