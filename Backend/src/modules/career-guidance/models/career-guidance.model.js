import mongoose from "mongoose";

export const BOOKING_STATUSES = Object.freeze({
  PENDING: "PENDING",
  ON_HOLD: "ON_HOLD",
  COMPLETED: "COMPLETED",
});

export const PAYMENT_STATUSES = Object.freeze({
  PENDING: "PENDING",
  SUCCESS: "SUCCESS",
  FAILED: "FAILED",
});

export const CANDIDATE_TYPES = Object.freeze([
  "College Student",
  "Recent Graduate",
  "Fresher",
  "Working Professional",
]);

export const QUALIFICATIONS = Object.freeze([
  "B.Tech / B.E.",
  "BCA / MCA",
  "BBA / MBA",
  "B.Sc. / M.Sc.",
  "B.Com. / M.Com.",
  "BA / MA",
  "Diploma",
  "Other",
]);

export const PREFERRED_DOMAINS = Object.freeze([
  "Software Development",
  "Web Development",
  "AI & Machine Learning",
  "Data Science",
  "Digital Marketing",
  "Business Development",
  "Human Resources",
  "Finance",
  "Other / Not Sure",
]);

export const CAREER_STATUSES = Object.freeze([
  "Looking for Internship",
  "Looking for Fresher Job",
  "Looking for Experienced Job",
  "Exploring Career Options",
]);

export const SUPPORT_SERVICES = Object.freeze([
  "Career Guidance",
  "Resume Building",
  "Profile Improvement",
  "Interview Preparation",
  "Mock Interviews",
  "Job & Internship Assistance",
  "Domain Selection",
  "Multiple Support Services",
]);

export const CONTACT_METHODS = Object.freeze([
  "WhatsApp",
  "Phone Call",
  "Email",
]);

const careerGuidanceSchema = new mongoose.Schema(
  {   
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      unique: true,
      index: true,
    },

    enrollmentId: {
      type: String,
      default: null,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    mobileNumber: {
      type: String,
      required: true,
      trim: true,
    },

    emailAddress: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    candidateType: {
      type: String,
      enum: CANDIDATE_TYPES,
      default: null,
    },

    qualification: {
      type: String,
      enum: QUALIFICATIONS,
      default: null,
    },

    preferredDomain: {
      type: String,
      enum: PREFERRED_DOMAINS,
      default: null,
    },

    careerStatus: {
      type: String,
      enum: CAREER_STATUSES,
      default: null,
    },

    supportNeeded: {
      type: String,
      enum: SUPPORT_SERVICES,
      default: null,
    },

    goalsAndChallenges: {
      type: String,
      required: false,
      default: "",
      trim: true,
      maxlength: 500,
    },

    preferredContactMethod: {
      type: String,
      enum: CONTACT_METHODS,
      default: null,
    },

    termsAccepted: {
      type: Boolean,
      default: false,
    },

    termsAcceptedAt: {
      type: Date,
      default: null,
    },

    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUSES),
      default: PAYMENT_STATUSES.PENDING,
    },

    // Razorpay Details
    razorpayOrderId: {
      type: String,
      default: null,
    },

    razorpayPaymentId: {
      type: String,
      default: null,
    },

    paymentDate: {
      type: Date,
      default: null,
    },

    bookingStatus: {
      type: String,
      enum: Object.values(BOOKING_STATUSES),
      default: BOOKING_STATUSES.PENDING,
    },

    bookingDate: {
      type: String,
      default: null,
    },

    scheduledTime: {
      type: String,
      default: null,
    },

    callingDate: {
      type: Date,
      default: null,
    },

    planName: {
      type: String,
      default: "3 Months",
    },

    planId: {
      type: String,
      default: null,
    },

    planPrice: {
      type: Number,
      default: 599,
    },

    planDuration: {
      type: String,
      default: "3 Months",
    },

    totalSessions: {
      type: Number,
      default: 5,
    },

    tickets: [
      {
        ticketId: { type: String, required: true },
        status: { type: String, default: "In Progress" },
        topic: { type: String, required: true },
        raisedDate: { type: String, default: null },
        availability: { type: String, default: null },
        summary: { type: String, default: "" },
        completedAt: { type: Date, default: null },
      },
    ],
  },
  {
    timestamps: true,
  }
);

careerGuidanceSchema.index({ paymentStatus: 1, createdAt: -1 });
careerGuidanceSchema.index({ bookingStatus: 1 });
careerGuidanceSchema.index({ "tickets._id": 1 });

export default mongoose.model(
  "CareerGuidance",
  careerGuidanceSchema
);