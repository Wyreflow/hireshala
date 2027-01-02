import mongoose from "mongoose";

const publicVisitSchema = new mongoose.Schema(
  {
    visitorKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    path: {
      type: String,
      default: "/",
      trim: true,
      maxlength: 200,
    },
    visitedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);

publicVisitSchema.index({ visitedAt: 1, visitorKey: 1 });

const PublicVisit =
  mongoose.models.PublicVisit ||
  mongoose.model("PublicVisit", publicVisitSchema);

export default PublicVisit;
