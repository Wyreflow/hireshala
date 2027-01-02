import mongoose from "mongoose";

const emailRegex = /^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)+$/;
const phoneRegex = /^[6-9]\d{9}$/;

const collegeEnquirySchema = new mongoose.Schema(
  {
    // College Information
    collegeName: {
      type: String,
      required: [true, "College name is required"],
      trim: true,
      maxlength: [200, "College name cannot exceed 200 characters"],
    },
    state: {
      type: String,
      required: [true, "State is required"],
      trim: true,
      maxlength: [100, "State cannot exceed 100 characters"],
    },
    city: {
      type: String,
      required: [true, "City is required"],
      trim: true,
      maxlength: [100, "City cannot exceed 100 characters"],
    },
    coursesOffered: {
      type: [String],
      required: [true, "At least one course is required"],
      validate: {
        validator: (courses) =>
          Array.isArray(courses) &&
          courses.length > 0 &&
          courses.every(
            (course) =>
              typeof course === "string" &&
              course.trim().length > 0 &&
              course.trim().length <= 100,
          ),
        message: "At least one valid course is required",
      },
    },

    // College Contact
    collegeEmail: {
      type: String,
      required: [true, "College email is required"],
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [emailRegex, "Please provide a valid college email"],
    },
    collegeContactNumber: {
      type: String,
      required: [true, "College contact number is required"],
      trim: true,
      match: [phoneRegex, "Please provide a valid 10-digit phone number"],
    },

    // TPO Information
    tpoName: {
      type: String,
      required: [true, "TPO name is required"],
      trim: true,
      maxlength: [150, "TPO name cannot exceed 150 characters"],
    },
    tpoEmail: {
      type: String,
      required: [true, "TPO email is required"],
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [emailRegex, "Please provide a valid TPO email"],
    },
    tpoContactNumber: {
      type: String,
      required: [true, "TPO contact number is required"],
      trim: true,
      match: [phoneRegex, "Please provide a valid 10-digit phone number"],
    },

    // Coordinator Information
    coordinatorName: {
      type: String,
      required: [true, "Coordinator name is required"],
      trim: true,
      maxlength: [150, "Coordinator name cannot exceed 150 characters"],
    },
    coordinatorEmail: {
      type: String,
      required: [true, "Coordinator email is required"],
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [emailRegex, "Please provide a valid coordinator email"],
    },
    coordinatorContactNumber: {
      type: String,
      required: [true, "Coordinator contact number is required"],
      trim: true,
      match: [
        phoneRegex,
        "Please provide a valid 10-digit coordinator phone number",
      ],
    },

    // Student Information
    studentsReadyForPlacement: {
      type: Number,
      required: [true, "Placement student count is required"],
      min: [0, "Student count cannot be negative"],
      max: [1000000, "Student count is too large"],
      validate: {
        validator: Number.isInteger,
        message: "Student count must be a whole number",
      },
    },
    studentsReadyForInternship: {
      type: Number,
      required: [true, "Internship student count is required"],
      min: [0, "Student count cannot be negative"],
      max: [1000000, "Student count is too large"],
      validate: {
        validator: Number.isInteger,
        message: "Student count must be a whole number",
      },
    },

    // Requirements
    requirements: {
      type: [String],
      required: [true, "Requirements are required"],
      validate: {
        validator: (requirements) =>
          Array.isArray(requirements) &&
          requirements.length > 0 &&
          requirements.every(
            (requirement) =>
              typeof requirement === "string" &&
              requirement.trim().length > 0 &&
              requirement.trim().length <= 200,
          ),
        message: "At least one valid requirement is required",
      },
    },
    additionalRequirements: {
      type: String,
      trim: true,
      maxlength: [
        500,
        "Additional requirements cannot exceed 500 characters",
      ],
    },

    // Enquiry Status
    status: {
      type: String,
      enum: {
        values: ["NEW", "CONTACTED", "IN_PROGRESS", "COMPLETED", "CLOSED"],
        message: "Invalid enquiry status",
      },
      default: "NEW",
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    //internal notes
    internalNotes: {
       type: String,
       trim: true,
       maxlength: [500, "Internal notes cannot exceed 500 characters"],
       default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Indexes
collegeEnquirySchema.index({ createdAt: -1 });
collegeEnquirySchema.index({ collegeEmail: 1 });
collegeEnquirySchema.index({ status: 1, createdAt: -1 });

export default mongoose.model("CollegeEnquiry", collegeEnquirySchema);
