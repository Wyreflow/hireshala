import mongoose from "mongoose";
export const COMPANY_VERIFICATION_STATUS = {
  PENDING: "PENDING",
  VERIFIED: "VERIFIED",
  REJECTED: "REJECTED",
};
const companySchema = new mongoose.Schema(
  {
    organizationName: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    industry: {
      type: String,
      required: function () {
        return !this.isWebsiteLogo;
      },
      trim: true,
      maxlength: 100,
      default: "Technology",
    },
    officialEmail: {
      type: String,
      required: function () {
        return !this.isWebsiteLogo && this.createdByModel !== "Admin";
      },
      lowercase: true,
      trim: true,
      default: "",
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    companyDescription: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    contactNumber: {
      type: String,
      required: function () {
        return !this.isWebsiteLogo && this.createdByModel !== "Admin";
      },
      trim: true,
      default: "",
    },
    whatsappNumber: {
      type: String,
      trim: true,
      default: "",
    },
    location: {
      type: String,
      required: function () {
        return !this.isWebsiteLogo;
      },
      trim: true,
      default: "Global",
    },
    headquartersLocation: {
      type: String,
      trim: true,
      default: "",
    },
    fullAddress: {
      type: String,
      trim: true,
      default: "",
    },
    registrationNumber: {
      type: String,
      trim: true,
      default: "",
    },
    cinNumber: {
      type: String,
      trim: true,
      default: "",
    },
    yearFounded: {
      type: String,
      trim: true,
      default: "",
    },
    companySize: {
      type: String,
      trim: true,
      default: "",
    },
    companyType: {
      type: String,
      trim: true,
      default: "",
    },
    linkedin: {
      type: String,
      trim: true,
      default: "",
    },
    instagram: {
      type: String,
      trim: true,
      default: "",
    },

    twitter: {
      type: String,
      trim: true,
      default: "",
    },

    facebook: {
      type: String,
      trim: true,
      default: "",
    },
    website: {
      type: String,
      trim: true,
      default: "",
    },
    registrationDate: {
      type: Date,
      default: Date.now,
    },
    logo: {
      type: String,
      default: "",
    },
    verificationStatus: {
      type: String,
      enum: Object.values(COMPANY_VERIFICATION_STATUS),
      default: COMPANY_VERIFICATION_STATUS.PENDING,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      required: function () {
        return !this.isWebsiteLogo;
      },
      refPath: "createdByModel",
      default: null,
    },
    createdByModel: {
      type: String,
      enum: ["Recruiter", "Admin"],
      required: function () {
        return !this.isWebsiteLogo;
      },
      default: "Admin",
    },
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      index: true,
      default: null,
    },
    showOnWebsite: {
      type: Boolean,
      default: false,
    },
    showInDirectory: {
      type: Boolean,
      default: true,
      index: true,
    },
    isWebsiteLogo: {
      type: Boolean,
      default: false,
      index: true,
    },
    logoKey: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);
/* -------------------------------------------------------------------------- */
/*                                Indexes                                     */
/* -------------------------------------------------------------------------- */
companySchema.index({
  organizationName: "text",
  location: "text",
});
companySchema.index({
  organizationName: 1,
});
companySchema.index({
  verificationStatus: 1,
});
companySchema.index({
  verificationStatus: 1,
  showInDirectory: 1,
});
companySchema.index({
  showOnWebsite: 1,
});
companySchema.index({
  isWebsiteLogo: 1,
  showOnWebsite: 1,
});
const Company = mongoose.model("Company", companySchema);

export default Company;
