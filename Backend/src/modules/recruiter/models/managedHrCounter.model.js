import mongoose from "mongoose";

const MANAGED_HR_COUNTER_KEY = "MANAGED_HR_ID";

const managedHrCounterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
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

const ManagedHrCounter = mongoose.model(
  "ManagedHrCounter",
  managedHrCounterSchema
);

export const formatManagedHrId = (sequence) =>
  `HR-${String(sequence).padStart(4, "0")}`;

/**
 * Atomically allocates the next unique sequential Managed HR ID (HR-0001, HR-0002, ...).
 * Skips any ID already present on an existing Recruiter document so legacy records never collide.
 */
export const generateNextManagedHrId = async (RecruiterModel) => {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const counter = await ManagedHrCounter.findOneAndUpdate(
      { key: MANAGED_HR_COUNTER_KEY },
      { $inc: { sequence: 1 } },
      { new: true, upsert: true }
    );
    const candidateId = formatManagedHrId(counter.sequence);
    const exists = RecruiterModel
      ? await RecruiterModel.exists({ managedHiringHrId: candidateId })
      : false;
    if (!exists) {
      return candidateId;
    }
  }
  throw new Error("Unable to allocate a unique Managed HR ID.");
};

export default ManagedHrCounter;
