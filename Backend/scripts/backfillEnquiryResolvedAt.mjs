import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import connectDB from "../src/config/db.config.js";
import PremiumEnquiry from "../src/modules/premium/models/premiumEnquiry.model.js";
import LaunchpadHelpEnquiry from "../src/modules/premium/models/launchpadHelpEnquiry.model.js";
import Ticket from "../src/modules/recruiter/models/ticket.model.js";
import CollegeEnquiry from "../src/modules/college-enquiry/models/collegeEnquiry.model.js";
import ManagedHiringRequest from "../src/modules/managedHiring/models/managed-hiring.model.js";
import { ENQUIRY_TERMINAL_STATUSES } from "../src/helpers/enquiryResolution.helper.js";

const buildMissingResolvedAtFilter = (terminalStatuses) => ({
  status: { $in: [...terminalStatuses] },
  $or: [{ resolvedAt: { $exists: false } }, { resolvedAt: null }],
});

export const backfillEnquiryResolvedAt = async ({
  dryRun = !process.argv.includes("--apply"),
  connect = connectDB,
  close = () => mongoose.connection.close(),
  log = console.log,
  models = [
    {
      name: "PremiumEnquiry",
      model: PremiumEnquiry,
      terminalStatuses: ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY,
    },
    {
      name: "LaunchpadHelpEnquiry",
      model: LaunchpadHelpEnquiry,
      terminalStatuses: ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP,
    },
    {
      name: "Ticket",
      model: Ticket,
      terminalStatuses: ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET,
      resolvedAtExpr: {
        $let: {
          vars: {
            resolvedLogs: {
              $filter: {
                input: { $ifNull: ["$activityLogs", []] },
                as: "log",
                cond: {
                  $in: [
                    "$$log.action",
                    ["STATUS_CHANGED_TO_RESOLVED", "STATUS_CHANGED_TO_CLOSED"],
                  ],
                },
              },
            },
          },
          in: {
            $ifNull: [
              { $max: "$$resolvedLogs.createdAt" },
              { $ifNull: ["$updatedAt", "$createdAt"] },
            ],
          },
        },
      },
    },
    {
      name: "CollegeEnquiry",
      model: CollegeEnquiry,
      terminalStatuses: ENQUIRY_TERMINAL_STATUSES.COLLEGE_ENQUIRY,
    },
    {
      name: "ManagedHiringRequest",
      model: ManagedHiringRequest,
      terminalStatuses: ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING,
    },
  ],
} = {}) => {
  await connect();

  try {
    const summary = {};
    let totalUpdated = 0;

    for (const { name, model, terminalStatuses, resolvedAtExpr } of models) {
      const filter = buildMissingResolvedAtFilter(terminalStatuses);

      if (dryRun) {
        const count = await model.countDocuments(filter);
        summary[name] = count;
        totalUpdated += count;
      } else {
        const result = await model.updateMany(filter, [
          {
            $set: {
              resolvedAt: resolvedAtExpr || { $ifNull: ["$updatedAt", "$createdAt"] },
            },
          },
        ]);
        const modifiedCount = result?.modifiedCount ?? result?.matchedCount ?? 0;
        summary[name] = modifiedCount;
        totalUpdated += modifiedCount;
      }
    }

    log(
      dryRun
        ? `Dry run: ${totalUpdated} resolved enquiry records would be backfilled. Use --apply to persist them.`
        : `Backfilled resolvedAt on ${totalUpdated} resolved enquiry records.`
    );

    return { total: totalUpdated, summary };
  } finally {
    await close();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await backfillEnquiryResolvedAt();
  } catch (error) {
    console.error("Enquiry resolvedAt backfill failed:", error);
    process.exitCode = 1;
  }
}
