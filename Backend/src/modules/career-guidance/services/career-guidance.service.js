import careerGuidanceRepository from "../repositories/career-guidance.repository.js";
import { BOOKING_STATUSES, PAYMENT_STATUSES } from "../models/career-guidance.model.js";
import paymentService from "../../payment/services/payment.service.js";
import paymentRepository from "../../payment/repositories/payment.repository.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  addCalendarMonths,
  buildCareerGuidancePlans,
  getPlanDurationMonths,
  getPlanSessionLimit,
} from "../career-guidance-plans.util.js";
import {
  ensureLegacyTicketsBackfilled,
  generateNextTicketId,
} from "../career-support-ticket-id.util.js";
import enrollmentEmailService from "../../../services/enrollment-email.service.js";

const getCandidateProfile = async (userId) => {
  const candidate = await findCandidateByUserId(userId);
  if (!candidate) throw new ApiError(404, "Candidate profile not found.");
  return candidate;
};

const createConsultationDetails = async (userId, payload) => {
  const candidate = await getCandidateProfile(userId);
  return await careerGuidanceRepository.createConsultationDetails({
    ...payload,
    termsAcceptedAt: payload.termsAccepted ? new Date() : null,
    candidateId: candidate._id,
  });
};

const getConsultationDetailsById = async (id, userId) => {
  const candidate = await getCandidateProfile(userId);
  const consultation = await careerGuidanceRepository.getConsultationDetailsById(
    id,
    candidate._id,
  );
  if (!consultation) throw new ApiError(404, "Consultation details not found.");
  return consultation;
};

const getCareerGuidancePlans = async () => {
  const pricing = await careerGuidanceRepository.getCareerGuidancePricing();
  return buildCareerGuidancePlans(pricing);
};

const createPaymentOrder = async (consultationId, planId, userId, expectedAmount) => {
  const candidate = await getCandidateProfile(userId);
  const consultation = await careerGuidanceRepository.getConsultationDetailsById(
    consultationId,
    candidate._id,
  );
  if (!consultation) {
    throw new ApiError(404, "Consultation details not found.");
  }

  const pricing = await careerGuidanceRepository.getCareerGuidancePricing();
  const selectedPlan = buildCareerGuidancePlans(pricing).find(
    (plan) => plan.planId === planId,
  );

  if (!selectedPlan) {
    throw new ApiError(404, "Selected Career Support plan is unavailable.");
  }

  // The admin may have changed the price after the candidate opened the page. Never
  // charge a different amount than the one they agreed to: stop and show the new price.
  if (
    expectedAmount !== undefined &&
    expectedAmount !== null &&
    Number(expectedAmount) !== Number(selectedPlan.price)
  ) {
    throw new ApiError(
      409,
      `The price of this plan has changed to ₹${Number(selectedPlan.price).toLocaleString("en-IN")}. Please review the new price and try again.`,
      "PRICE_CHANGED",
    );
  }

  const order = await paymentService.createPaymentOrder({
    userId,
    amount: selectedPlan.price,
    currency: "INR",
    moduleType: "CareerGuidance",
    referenceId: consultationId,
  });

  const updatedConsultation =
    await careerGuidanceRepository.updateConsultationPlan(
      consultation._id,
      candidate._id,
      {
        planId: selectedPlan.planId,
        planName: selectedPlan.planName,
        planPrice: selectedPlan.price,
        planDuration: selectedPlan.duration,
        totalSessions: selectedPlan.totalSessions,
        razorpayOrderId: order.id,
      },
    );

  if (!updatedConsultation) {
    throw new ApiError(404, "Consultation details not found.");
  }

  return order;
};

const getBookingStatus = async (consultationId, userId) => {
  const candidate = await getCandidateProfile(userId);
  const booking =
    await careerGuidanceRepository.getBookingStatus(
      consultationId,
      candidate._id,
    );

  if (!booking) {
    throw new ApiError(404, "Booking not found.");
  }

  return booking;
};

const getMyBooking = async (userId) => {
  const candidate = await findCandidateByUserId(userId);
  if (!candidate) {
    return null;
  }
  return await careerGuidanceRepository.getMyBooking(candidate._id);
};

const getCandidateDashboardData = async (userId) => {
  const candidate = await findCandidateByUserId(userId);
  if (!candidate) {
    return null;
  }
  await ensureLegacyTicketsBackfilled();
  const booking = await careerGuidanceRepository.getMyBooking(candidate._id);

  if (booking?.paymentStatus !== PAYMENT_STATUSES.SUCCESS) {
    return null;
  }

  const enrollmentDateObj = booking.paymentDate || booking.createdAt || new Date();
  const enrollmentDateStr = new Date(enrollmentDateObj).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const durationMonths = getPlanDurationMonths(
    booking.planId,
    booking.planDuration,
  );
  const expiryDateObj = addCalendarMonths(enrollmentDateObj, durationMonths);
  const expiryDateStr = expiryDateObj.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const totalSessions = getPlanSessionLimit(
    durationMonths,
    booking.totalSessions,
  );

  const resolvedEnrollmentId =
    String(booking.enrollmentId || "").trim() ||
    (await careerGuidanceRepository.ensureEnrollmentId?.(booking)) ||
    null;

  const allTickets = booking.tickets || [];
  const activeTicket = allTickets.find((t) => t.status === "In Progress") || null;
  const completedTickets = allTickets
    .filter((t) => t.status === "Completed")
    .map((t) => ({
      id: t._id ? String(t._id) : t.ticketId,
      ticketId: t.ticketId || null,
      date:
        t.raisedDate ||
        (t.completedAt
          ? new Date(t.completedAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
          : "Today"),
      time: t.availability || "11:00 AM",
      topic: t.topic,
      summary: t.summary || "",
      status: "Completed",
    }))
    .reverse();

  const sessionHistory = completedTickets;
  const sessionsUsed = sessionHistory.length;
  const remaining = Math.max(0, totalSessions - sessionsUsed);

  return {
    plan: {
      enrollmentId: resolvedEnrollmentId,
      type: booking.planName || "3 Months",
      amount: `₹${booking.planPrice || 599}`,
      enrollmentDate: enrollmentDateStr,
      expiryDate: expiryDateStr,
      totalSessions,
      isActive: expiryDateObj > new Date(),
    },
    sessionUsage: {
      totalSessions,
      sessionsUsed,
      remaining,
      usedPercentage: Math.round((sessionsUsed / totalSessions) * 100),
    },
    activeTicket: activeTicket
      ? {
          ticketId: activeTicket.ticketId,
          status: activeTicket.status,
          topic: activeTicket.topic,
          raisedDate: activeTicket.raisedDate,
          availability: activeTicket.availability,
          summary: activeTicket.summary,
        }
      : null,
    sessionHistory,
  };
};

const createTicket = async (userId, { topic, availability, summary }) => {
  const candidate = await getCandidateProfile(userId);
  const booking = await careerGuidanceRepository.getMyBooking(candidate._id);
  if (booking?.paymentStatus !== PAYMENT_STATUSES.SUCCESS) {
    throw new ApiError(403, "An active Career Support plan is required.");
  }

  const durationMonths = getPlanDurationMonths(
    booking.planId,
    booking.planDuration,
  );
  const expiresAt = addCalendarMonths(
    booking.paymentDate || booking.createdAt,
    durationMonths,
  );
  if (expiresAt <= new Date()) {
    throw new ApiError(403, "Your Career Support plan has expired.");
  }

  const hasActive = (booking.tickets || []).some((t) => t.status === "In Progress");
  if (hasActive) throw new ApiError(400, "A ticket is already open.");

  const totalSessions = getPlanSessionLimit(
    durationMonths,
    booking.totalSessions,
  );

  const resolvedEnrollmentId =
    String(booking.enrollmentId || "").trim() ||
    (await careerGuidanceRepository.ensureEnrollmentId?.(booking)) ||
    null;
  const completedSessions = (booking.tickets || []).filter(
    (ticket) => ticket.status === "Completed",
  ).length;
  if (completedSessions >= totalSessions) {
    throw new ApiError(403, "You have used all sessions in your plan.");
  }

  const ticketId = await generateNextTicketId();
  const raisedDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const newTicket = {
    ticketId,
    status: "In Progress",
    topic,
    raisedDate,
    availability,
    summary,
  };

  const updatedBooking = await careerGuidanceRepository.addTicket(
    booking._id,
    newTicket,
  );
  if (!updatedBooking) {
    throw new ApiError(409, "A ticket is already open. Refresh and try again.");
  }
  return newTicket;
};


const TIMELINE_STEPS = [
  {
    step: 1,
    title: "Submit Request",
    description: "Your application and preferences have been submitted successfully.",
  },
  {
    step: 2,
    title: "Expert Review",
    description: "Our industry experts are reviewing your profile.",
  },
  {
    step: 3,
    title: "Callback & Matching",
    description: "A counselor will contact you for your 1-on-1 session.",
  },
];

const TIMELINE_STATUS_MAP = {
  [BOOKING_STATUSES.PENDING]: ["COMPLETED", "IN_PROGRESS", "PENDING"],
  [BOOKING_STATUSES.ON_HOLD]: ["COMPLETED", "ON_HOLD", "PENDING"],
  [BOOKING_STATUSES.COMPLETED]: ["COMPLETED", "COMPLETED", "COMPLETED"],
};

const getBookingTimeline = async (consultationId, userId) => {
  const candidate = await getCandidateProfile(userId);
  const booking =
    await careerGuidanceRepository.getBookingTimeline(
      consultationId,
      candidate._id,
    );

  if (!booking) {
    throw new ApiError(404, "Booking not found.");
  }

  const { bookingStatus } = booking;
  const stepStatuses = TIMELINE_STATUS_MAP[bookingStatus] || ["PENDING", "PENDING", "PENDING"];

  const timeline = TIMELINE_STEPS.map((stepConfig, index) => {
    const timelineStep = {
      ...stepConfig,
      status: stepStatuses[index],
    };

    if (stepConfig.step === 1) {
      timelineStep.completedOn = booking.createdAt;
    }

    return timelineStep;
  });

  return {
    orderId: booking.razorpayOrderId,
    bookedOn: booking.createdAt,
    paymentStatus: booking.paymentStatus,
    bookingStatus,
    timeline,
  };
};


const updateBookingStatus = async (
  consultationId,
  bookingStatus
) => {
  const booking =
    await careerGuidanceRepository.updateBookingStatus(
      consultationId,
      bookingStatus
    );

  if (!booking) {
    throw new Error("Booking not found.");
  }

  return booking;
};

const verifyPayment = async (payload, userId) => {
  const candidate = await getCandidateProfile(userId);
  const paymentRecord = await paymentRepository.findPaymentByOrderId(
    payload.razorpay_order_id,
  );
  const paymentWasAlreadySuccessful =
    paymentRecord?.paymentStatus === PAYMENT_STATUSES.SUCCESS;

  if (
    !paymentRecord ||
    String(paymentRecord.userId) !== String(userId) ||
    paymentRecord.moduleType !== "CareerGuidance"
  ) {
    throw new ApiError(404, "Payment not found.");
  }

  const consultation = await careerGuidanceRepository.getConsultationDetailsById(
    paymentRecord.referenceId,
    candidate._id,
  );
  if (!consultation) throw new ApiError(404, "Consultation details not found.");

  const payment = await paymentService.verifyPayment(payload);
  const paymentDateObj = payment.paymentDate ? new Date(payment.paymentDate) : new Date();
  const enrollmentYear = paymentDateObj.getFullYear();
  let nextEnrollmentId = consultation.enrollmentId;
  if (!nextEnrollmentId) {
    const existingCount = await (
      careerGuidanceRepository.countPaidEnrollmentsInYear?.(enrollmentYear) ??
      Promise.resolve(0)
    ).catch(() => 0);
    nextEnrollmentId = `SE-${enrollmentYear}-${String(existingCount + 1).padStart(2, "0")}`;
  }

  const booking = await careerGuidanceRepository.updatePaymentStatus(payment.referenceId, {
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    razorpayOrderId: payment.razorpayOrderId,
    razorpayPaymentId: payment.razorpayPaymentId,
    paymentDate: payment.paymentDate,
    enrollmentId: nextEnrollmentId,
  });

  if (
    !paymentWasAlreadySuccessful &&
    booking?.paymentStatus === PAYMENT_STATUSES.SUCCESS
  ) {
    const enrollmentDate = booking.paymentDate || payment.paymentDate || new Date();
    const planDuration = booking.planDuration || "Plan";
    const durationMatch = String(planDuration).match(/(\d+)/);
    const expiryDate = new Date(enrollmentDate);
    expiryDate.setMonth(expiryDate.getMonth() + (Number(durationMatch?.[1]) || 0));

    await enrollmentEmailService.sendEnrollmentConfirmationSafely({
      userId,
      candidate,
      programName: "Career Support",
      enrollmentId: String(booking._id),
      enrollmentDate,
      planName: booking.planName || planDuration,
      planDuration,
      amountPaid: booking.planPrice || paymentRecord.amount,
      expiryDate,
    });
  }

  return booking;
};

const getDashboardStatistics = async () => {
  return await careerGuidanceRepository.getDashboardStatistics();
};

export default {
  createConsultationDetails,
  getConsultationDetailsById,
  getCareerGuidancePlans,
  createPaymentOrder,
  verifyPayment,
  getBookingStatus,
  getBookingTimeline,
  getMyBooking,
  getCandidateDashboardData,
  createTicket,
  updateBookingStatus,
  getDashboardStatistics,
};
