import mongoose from "mongoose";
import {
  buildPrefixedId,
  generatePrefixedId,
  isDuplicateErrorForField,
} from "../../auth/utils/student-id.util.js";

import { sanitizeRecruiterGovernmentId } from "../helper/governmentId.helper.js";

const RECRUITER_UNIQUE_ID_PREFIX = "HSR";
const MAX_RECRUITER_CREATE_ATTEMPTS = 5;

const omitRecruiterUniqueId = (_document, value) => {
  delete value.recruiterUniqueId;
  delete value.idNumberHash;
  if (value.idNumber) {
    const sanitized = sanitizeRecruiterGovernmentId(value);
    value.idNumber = sanitized.idNumber;
  }
  return value;
};

export const assignRecruiterUniqueIdBeforeSave = function () {
  if (this.isNew && !this.recruiterUniqueId) {
    this.recruiterUniqueId = buildPrefixedId(
      this._id,
      RECRUITER_UNIQUE_ID_PREFIX
    );
  }
};

const withRecruiterUniqueIdRetry = async (recruiterObjectId, operation) => {
  for (
    let attempt = 0;
    attempt < MAX_RECRUITER_CREATE_ATTEMPTS;
    attempt += 1
  ) {
    const recruiterUniqueId =
      attempt === 0
        ? buildPrefixedId(recruiterObjectId, RECRUITER_UNIQUE_ID_PREFIX)
        : generatePrefixedId(RECRUITER_UNIQUE_ID_PREFIX);

    try {
      return await operation(recruiterUniqueId);
    } catch (error) {
      if (
        !isDuplicateErrorForField(error, "recruiterUniqueId") ||
        attempt === MAX_RECRUITER_CREATE_ATTEMPTS - 1
      ) {
        throw error;
      }
    }
  }
};

const recruiterSchema = new mongoose.Schema(
  {
    recruiterUniqueId: {
      type: String,
      trim: true,
      select: false,
    },

    // ==========================================
    // AUTH USER CONNECTION
    // ==========================================
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    // ==========================================
    // RECRUITER DETAILS
    // ==========================================
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
      minlength: [2, "First name must be at least 2 characters"],
      maxlength: [50, "First name cannot exceed 50 characters"],
    },

    lastName: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
      minlength: [2, "Last name must be at least 2 characters"],
      maxlength: [50, "Last name cannot exceed 50 characters"],
    },

    companyName: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      minlength: [2, "Company name must be at least 2 characters"],
      maxlength: [100, "Company name cannot exceed 100 characters"],
    },

    // ==========================================
    // RECRUITER PROFILE DETAILS
    // ==========================================
    personalEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },

    contactNumber: {
      type: String,
      trim: true,
    },

    whatsappNumber: {
      type: String,
      trim: true,
    },

    linkedinUrl: {
      type: String,
      trim: true,
    },

    designation: {
      type: String,
      trim: true,
      maxlength: [100, "Designation cannot exceed 100 characters"],
    },

    employeeId: {
      type: String,
      trim: true,
      maxlength: [50, "Employee ID cannot exceed 50 characters"],
    },

    joiningDate: {
      type: Date,
    },

    workLocation: {
      type: String,
      trim: true,
      default: function () {
        return this.isManagedHiringHr || this.isAdminManaged ? undefined : "";
      },
    },

    governmentIdType: {
      type: String,
      trim: true,
      default: function () {
        return this.isManagedHiringHr || this.isAdminManaged ? undefined : "";
      },
    },

    idProofType: {
      type: String,
      trim: true,
      default: function () {
        return this.isManagedHiringHr || this.isAdminManaged ? undefined : "";
      },
    },

    idNumber: {
      type: String,
      trim: true,
      default: function () {
        return this.isManagedHiringHr || this.isAdminManaged ? undefined : "";
      },
    },

    idNumberHash: {
      type: String,
      trim: true,
      default: function () {
        return this.isManagedHiringHr || this.isAdminManaged ? undefined : "";
      },
      select: false,
    },

    companyEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    contactNo: {
      type: String,
      trim: true,
      default: "",
    },

    whatsappNo: {
      type: String,
      trim: true,
      default: "",
    },

    // ==========================================
    // COMPANY DETAILS
    // ==========================================
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
      index: true,
    },

    accountType: {
      type: String,
      enum: ["corporate", "individual"],
      default: "corporate",
    },

    industry: {
      type: String,
      trim: true,
      maxlength: [100, "Industry cannot exceed 100 characters"],
    },

    companySize: {
      type: String,
      trim: true,
      maxlength: [50, "Company size cannot exceed 50 characters"],
    },

    website: {
      type: String,
      trim: true,
    },

    location: {
      type: String,
      trim: true,
      maxlength: [200, "Location cannot exceed 200 characters"],
    },

    // ==========================================
    // ENQUIRY DETAILS
    // ==========================================
    enquiryDate: {
      type: Date,
    },

    // ==========================================
    // ADMIN / COMPANY VERIFICATION
    // ==========================================
    isAdminManaged: {
      type: Boolean,
      default: false,
      index: true,
    },

    isAdminCreated: {
      type: Boolean,
      default: false,
      index: true,
    },

    createdByAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    isManagedHiringHr: {
      type: Boolean,
      default: false,
      index: true,
    },

    // massigned manager id
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Manager",
      default: null,
      index: true,
    },

    managedHiringHrId: {
      type: String,
      trim: true,
    },

    jobPostingLimit: {
      type: Number,
      default: 25,
    },

    portalExpiry: {
      type: Date,
      default: null,
    },

    isCompanyVerified: {
      type: Boolean,
      default: false,
      index: true,
    },

    accountStatus: {
      type: String,
      enum: [
        "under_review",
        "approved",
        "rejected",
        "on_hold",
      ],
      default: "under_review",
      index: true,
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    // ==========================================
    // AUTOMATIC EMAILS
    // ==========================================
    // The last automatic email about this record, so a double click cannot send it twice.
    lastEmailEvent: {
      type: new mongoose.Schema({ event: String, at: Date }, { _id: false }),
      default: undefined,
      select: false,
    },
    // When the "profile under review" email was sent for the current review.
    reviewEmailSentAt: {
      type: Date,
      default: null,
      select: false,
    },
    // Applications up to this time were already included in a daily summary.
    applicationDigestSentAt: {
      type: Date,
      default: null,
      select: false,
    },

    // ==========================================
    // PROFILE COMPLETION
    // ==========================================
    profileCompleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    deletedOpportunities: {
      type: [{ deletedAt: { type: Date, default: Date.now } }],
      default: [],
    },

    // ==========================================
    // RECRUITER PLAN & QUOTA CONFIGURATION
    // ==========================================
    planConfig: {
      planType: {
        type: String,
        enum: ["Default", "Custom", "Disabled"],
        default: "Default",
      },
      customFreeLimit: {
        type: Number,
        min: 1,
        default: 10,
      },
      customAppLimitType: {
        type: String,
        enum: ["Number", "Unlimited"],
        default: "Number",
      },
      customAppLimitNumber: {
        type: Number,
        min: 1,
        default: 100,
      },
      customValidFrom: {
        type: Date,
        default: null,
      },
      customValidTo: {
        type: Date,
        default: null,
      },
      customStatus: {
        type: String,
        enum: ["Active", "Expired", "Inactive"],
        default: "Active",
      },
      customVisibilityDays: {
        type: Number,
        min: 1,
        default: null,
      },
      customPlanPrice: {
        type: Number,
        min: 0,
        default: null,
      },
      autoDowngrade: {
        type: Boolean,
        default: true,
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { transform: omitRecruiterUniqueId },
    toObject: { transform: omitRecruiterUniqueId },
  }
);

recruiterSchema.index(
  { recruiterUniqueId: 1 },
  { unique: true, sparse: true }
);

recruiterSchema.index(
  { managedHiringHrId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      managedHiringHrId: { $type: "string", $gt: "" },
    },
  }
);

recruiterSchema.pre("save", assignRecruiterUniqueIdBeforeSave);

recruiterSchema.statics.createWithRecruiterUniqueId = async function (
  data,
  options
) {
  const recruiterObjectId = data._id || new mongoose.Types.ObjectId();
  return withRecruiterUniqueIdRetry(recruiterObjectId, (recruiterUniqueId) =>
    this.create(
      {
        ...data,
        _id: recruiterObjectId,
        recruiterUniqueId,
      },
      options
    )
  );
};

recruiterSchema.statics.findOneAndUpdateWithRecruiterUniqueId = async function (
  filter,
  update,
  options
) {
  const recruiterObjectId = new mongoose.Types.ObjectId();
  return withRecruiterUniqueIdRetry(recruiterObjectId, (recruiterUniqueId) =>
    this.findOneAndUpdate(
      filter,
      {
        ...update,
        $setOnInsert: {
          ...update.$setOnInsert,
          _id: recruiterObjectId,
          recruiterUniqueId,
        },
      },
      options
    )
  );
};

const Recruiter = mongoose.model("Recruiter", recruiterSchema);

export default Recruiter;