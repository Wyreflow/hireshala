import mongoose from "mongoose";

const enquiryCounterSchema = new mongoose.Schema(
  {
    program: {
      type: String,
      enum: [
        "PREMIUM_INTERNSHIP",
        "CORPORATE_LAUNCHPAD",
        "GENERAL",
      ],
      required: true,
    },

    year: {
      type: Number,
      required: true,
    },

    sequence: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

enquiryCounterSchema.index(
  { program: 1, year: 1 },
  { unique: true }
);

const EnquiryCounter = mongoose.model(
  "EnquiryCounter",
  enquiryCounterSchema
);

export default EnquiryCounter;