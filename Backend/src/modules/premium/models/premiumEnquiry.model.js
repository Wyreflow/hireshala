import mongoose from "mongoose";
import { isValidEmailSyntax } from "../../../utils/validation.util.js";

const premiumEnquirySchema = new mongoose.Schema(
  {
    ticketId: {
      type: String,
      trim: true,
      required: true,
    },

    enquiryId: {
      type: String,
      unique: true,
      index: true,
      immutable: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: [true, "Email address is required"],
      lowercase: true,
      trim: true,
      maxlength: [254, "Email address cannot exceed 254 characters"],
      validate: {
        validator: isValidEmailSyntax,
        message: "Invalid email format",
      },
    },

    whatsappNumber: {
      type: String,
      required: [true, "WhatsApp number is required"],
      trim: true,
    },

    supportSubject: {
      type: String,
      required: [true, "Support subject is required"],
      trim: true,
      maxlength: 200,
    },

    querySummary: {
      type: String,
      required: [true, "Query summary is required"],
      trim: true,
      maxlength: 1000,
    },

    messageDescription: {
      type: String,
      required: [true, "Message description is required"],
      trim: true,
      maxlength: 1000,
    },

    // interest: {
    //   type: String,
    //   required: [true, "Interest is required"],
    //   trim: true,
    //   maxlength: 1000,
    // },

    program: {
      type: String,
      enum: [
        "PREMIUM_INTERNSHIP",
        "CORPORATE_LAUNCHPAD",
        "GENERAL",
      ],
      required: [true, "Program is required"],
      index: true,
    },

    status: {
      type: String,
      enum: [
        "PENDING",
        "IN_PROGRESS",
        "RESOLVED",
        "CLOSED",
      ],
      default: "PENDING",
      index: true,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Useful for Admin filtering/searching.
premiumEnquirySchema.index({
  email: 1,
  program: 1,
  status: 1,
});

premiumEnquirySchema.index({
  whatsappNumber: 1,
  program: 1,
  status: 1,
});

premiumEnquirySchema.index({
  program: 1,
  status: 1,
  createdAt: -1,
});

premiumEnquirySchema.index(
  { ticketId: 1 },
  { unique: true, sparse: true }
);


const PremiumEnquiry = mongoose.model(
  "PremiumEnquiry",
  premiumEnquirySchema,
);  

export default PremiumEnquiry;