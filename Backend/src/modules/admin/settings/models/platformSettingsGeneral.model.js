import mongoose from "mongoose";

const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: "platform_settings", unique: true, immutable: true },

    general: {
      platformName: { type: String, required: true, trim: true, default: "HireShala" },
      platformTagline: { type: String, trim: true },
      supportEmail: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true,
        default: "support@hireshala.com",
      },
      contactNumber: {
        type: String,
        trim: true,
        match: [/^\d{10}$/, "Contact number must be exactly 10 digits"]
      },
      officialWebsite: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true,
        default: "www.hireshala.com",
      },
      defaultPaginationLimit: { type: Number, default: 25, min: 5, max: 100 },
    },

    email: {
      smtpHost: String,
      smtpPort: { type: Number, default: 587 },
      smtpSecure: { type: String, enum: ["TLS", "SSL", "NONE"], default: "TLS" },
      smtpAuthenticated: { type: Boolean, default: false },
      smtpLastCheckedAt: { type: Date },
      senderName: String,
      senderEmail: String,
      sendGridApiKeyEncrypted: { type: String, select: false },
      sendGridApiKeyLastFour: String,
      //htmlEmailTemplatesEnabled: { type: Boolean, default: true },
    },

    security: {
      requireTwoFactorAuthentication: { type: Boolean, default: false },
    },

    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "AdminProfile", default: null },
  },
  { timestamps: true, versionKey: false }
);

const PlatformSettings = mongoose.model("PlatformSettings", platformSettingsSchema);
export default PlatformSettings;