import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.config.js";
import Recruiter from "../modules/recruiter/models/recruiter.model.js";
import ManagedHrCounter, {
  formatManagedHrId,
} from "../modules/recruiter/models/managedHrCounter.model.js";

const MANAGED_HR_COUNTER_KEY = "MANAGED_HR_ID";

async function migrateManagedHrIds() {
  await connectDB();

  const recruiters = await Recruiter.find({
    $or: [
      { isManagedHiringHr: true },
      { isAdminManaged: true },
      { managedHiringHrId: { $exists: true, $nin: [null, ""] } },
    ],
  })
    .sort({ createdAt: 1, _id: 1 })
    .select("_id firstName lastName personalEmail managedHiringHrId")
    .lean();

  if (recruiters.length === 0) {
    console.log("No Managed HR accounts found to migrate.");
    await mongoose.disconnect();
    return;
  }

  // Clear existing managedHiringHrId first if a unique index already exists,
  // or update via bulkWrite after clearing to avoid transient E11000 collisions.
  const ops = [];
  for (let i = 0; i < recruiters.length; i += 1) {
    const nextId = formatManagedHrId(i + 1);
    ops.push({
      updateOne: {
        filter: { _id: recruiters[i]._id },
        update: { $set: { managedHiringHrId: nextId } },
      },
    });
    console.log(
      `${recruiters[i].personalEmail || recruiters[i]._id}: ${recruiters[i].managedHiringHrId || "(none)"} -> ${nextId}`
    );
  }

  await Recruiter.bulkWrite(ops, { ordered: true });

  await ManagedHrCounter.findOneAndUpdate(
    { key: MANAGED_HR_COUNTER_KEY },
    { $set: { sequence: recruiters.length } },
    { upsert: true, new: true }
  );

  await Recruiter.syncIndexes();

  console.log(
    `Migrated ${recruiters.length} Managed HR account(s). Next ID will be ${formatManagedHrId(
      recruiters.length + 1
    )}.`
  );
  await mongoose.disconnect();
}

migrateManagedHrIds().catch(async (err) => {
  console.error("Migration failed:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
