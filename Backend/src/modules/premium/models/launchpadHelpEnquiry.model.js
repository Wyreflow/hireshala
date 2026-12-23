import mongoose from "mongoose";

export const HELP_ENQUIRY_TOPICS = [
    "REGISTRATION_FEE",
    "PROGRAM_FEE_AND_PAYMENT",
    "DEPLOYMENT_COMMITMENT",
    "REFUND_POLICY",
    "ELIGIBILITY_AND_PREFERRED_DOMAIN",
    "PROGRAM_DETAILS",
];

export const HELP_ENQUIRY_STATUSES = [
    "NEW",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
];

const helpEnquirySchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 100,
        },

        mobileNumber: {
            type: String,
            required: true,
            trim: true,
        },

        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            maxlength: 254,
        },

        topic: {
            type: String,
            required: true,
            enum: HELP_ENQUIRY_TOPICS,
        },

        question: {
            type: String,
            required: true,
            trim: true,
            minlength: 5,
            maxlength: 2000,
        },

        status: {
            type: String,
            enum: HELP_ENQUIRY_STATUSES,
            default: "NEW",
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

helpEnquirySchema.index({ status: 1, createdAt: -1 });
helpEnquirySchema.index({ email: 1, createdAt: -1 });

const LaunchpadHelpEnquiry = mongoose.model(
    "LaunchpadHelpEnquiry",
    helpEnquirySchema
);

export default LaunchpadHelpEnquiry;