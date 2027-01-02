import mongoose from "mongoose";

export const HELP_ENQUIRY_TOPICS = [
    "PROGRAM_DETAILS",
    "ELIGIBILITY_CRITERIA",
    "REGISTRATION_FEE",
    "PROGRAM_FEE_AND_PAYMENT",
    "DEPLOYMENT_COMMITMENT",
    "REFUND_POLICY",
    "PARTNER_COMPANIES",
    "PROGRAM_CURRICULUM_AND_SKILLS",
    "ELIGIBILITY_AND_PREFERRED_DOMAIN",
    "OTHER",
];

export const HELP_ENQUIRY_STATUSES = [
    "NEW",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
];

const helpEnquirySchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true,
        },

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

        city: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        college: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },

        qualification: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        academicStatus: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        passingYear: {
            type: String,
            trim: true,
            maxlength: 20,
            default: "",
        },

        careerDomain: {
            type: String,
            trim: true,
            maxlength: 150,
            default: "",
        },

        workMode: {
            type: String,
            trim: true,
            maxlength: 50,
            default: "",
        },

        preferredLocation: {
            type: String,
            trim: true,
            maxlength: 150,
            default: "",
        },

        experienceLevel: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        skills: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },

        joiningAvailability: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        programCommitment: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        topic: {
            type: String,
            required: true,
            enum: HELP_ENQUIRY_TOPICS,
        },

        question: {
            type: String,
            required: false,
            trim: true,
            maxlength: 2000,
            default: "",
        },

        contactMethod: {
            type: String,
            trim: true,
            maxlength: 50,
            default: "",
        },

        callbackTime: {
            type: String,
            trim: true,
            maxlength: 50,
            default: "",
        },

        consentAccepted: {
            type: Boolean,
            default: false,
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
helpEnquirySchema.index({ mobileNumber: 1, status: 1, createdAt: -1 });

const LaunchpadHelpEnquiry = mongoose.model(
    "LaunchpadHelpEnquiry",
    helpEnquirySchema
);

export default LaunchpadHelpEnquiry;
