import mongoose from "mongoose";

export const OPPORTUNITY_VIEW_TYPES = Object.freeze({
  JOB: "JOB",
  INTERNSHIP: "INTERNSHIP",
});

const opportunityViewSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: Object.values(OPPORTUNITY_VIEW_TYPES),
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    viewerKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

opportunityViewSchema.index(
  { targetType: 1, targetId: 1, viewerKey: 1 },
  { unique: true }
);

const OpportunityView =
  mongoose.models.OpportunityView ||
  mongoose.model("OpportunityView", opportunityViewSchema);

export default OpportunityView;
