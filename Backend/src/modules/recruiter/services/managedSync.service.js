import bcrypt from "bcrypt";
import Job from "../../job/models/job.model.js";
import Internship from "../../internship/models/internship.model.js";
import Recruiter from "../models/recruiter.model.js";
import User from "../../auth/models/user.model.js";
import logger from "../../../config/logger.config.js";
import ROLES from "../../../constants/roles.constant.js";
import { invalidateJobCaches } from "../../../utils/responseCache.util.js";
import { invalidatePublicListCache } from "../../internship/utils/internship.cache.js";

const DEFAULT_MANAGED_HR_SEEDS = [
  {
    email: "recruiter@hireshala.com",
    password: process.env.MANAGED_HR_SEED_PASSWORD,
    firstName: "Managed Hiring",
    lastName: "Recruiter",
    companyName: "HireShala Managed Hiring",
    mobile: "98765 43200",
    hrId: "HSMR-100",
    role: "Talent Acquisition HR",
    jobPostingLimit: 50,
    portalExpiry: new Date("2027-12-31"),
    status: "Active",
  }
];

/**
 * Seeds and synchronizes Managed Hiring HR accounts in MongoDB.
 */
export const seedManagedHrAccounts = async () => {
  try {
    for (const seed of DEFAULT_MANAGED_HR_SEEDS) {
      const normalizedEmail = seed.email.toLowerCase().trim();
      const isActive = seed.status !== "Inactive";

      let user = await User.findOne({ email: normalizedEmail }).select("+password");

      if (!user) {
        if (!seed.password) {
          logger.warn(`Skipping creation of Managed HR seed user ${normalizedEmail}: MANAGED_HR_SEED_PASSWORD is not set.`);
          continue;
        }
        user = await User.create({
          email: normalizedEmail,
          password: seed.password,
          role: ROLES.RECRUITER,
          provider: "LOCAL",
          isEmailVerified: true,
          isActive,
        });
      } else {
        let changed = false;
        if (!user.isEmailVerified) {
          user.isEmailVerified = true;
          changed = true;
        }
        if (user.role !== ROLES.RECRUITER) {
          user.role = ROLES.RECRUITER;
          changed = true;
        }
        if (user.isActive !== isActive && seed.status === "Inactive") {
          user.isActive = false;
          changed = true;
        }

        // Verify password hash if seed password is provided
        if (seed.password) {
          const isMatch = await bcrypt.compare(seed.password, user.password || "");
          if (!isMatch) {
            user.password = seed.password;
            changed = true;
          }
        }

        if (changed) {
          await user.save();
        }
      }

      let recruiter = await Recruiter.findOne({
        $or: [{ userId: user._id }, { personalEmail: normalizedEmail }],
      });

      if (!recruiter) {
        await Recruiter.createWithRecruiterUniqueId({
          userId: user._id,
          firstName: seed.firstName,
          lastName: seed.lastName,
          companyName: seed.companyName,
          personalEmail: normalizedEmail,
          contactNumber: seed.mobile,
          contactNo: seed.mobile,
          designation: seed.role,
          isAdminManaged: true,
          isManagedHiringHr: true,
          managedHiringHrId: seed.hrId,
          jobPostingLimit: seed.jobPostingLimit,
          portalExpiry: seed.portalExpiry,
          accountStatus: isActive ? "approved" : "rejected",
          isCompanyVerified: true,
          profileCompleted: true,
        });
      } else {
        let recChanged = false;
        if (!recruiter.isManagedHiringHr) {
          recruiter.isManagedHiringHr = true;
          recChanged = true;
        }
        if (!recruiter.isAdminManaged) {
          recruiter.isAdminManaged = true;
          recChanged = true;
        }
        if (!recruiter.managedHiringHrId) {
          recruiter.managedHiringHrId = seed.hrId;
          recChanged = true;
        }
        if (recruiter.jobPostingLimit === undefined || recruiter.jobPostingLimit === null) {
          recruiter.jobPostingLimit = seed.jobPostingLimit;
          recChanged = true;
        }
        if (seed.status === "Inactive" && recruiter.accountStatus !== "rejected") {
          recruiter.accountStatus = "rejected";
          recChanged = true;
        }
        if (recChanged) {
          await recruiter.save();
        }
      }
    }
  } catch (err) {
    logger.warn("Seeding Managed HR accounts skipped or failed:", err.message);
  }
};

/**
 * Synchronizes existing opportunities posted by admin-managed recruiters
 * so that their postedByType, isManaged, and badge flags correctly route them
 * to the /premium-opportunities view.
 */
export const syncManagedOpportunities = async () => {
  try {
    await seedManagedHrAccounts();

    const managedRecruiters = await Recruiter.find({
      $or: [
        { isManagedHiringHr: true },
        { isAdminManaged: true },
        { personalEmail: { $in: DEFAULT_MANAGED_HR_SEEDS.map((s) => s.email) } },
      ],
    }).select("_id");

    const recruiterIds = managedRecruiters.map((r) => r._id);

    if (recruiterIds.length === 0) {
      return;
    }

    const jobResult = await Job.updateMany(
      {
        recruiterId: { $in: recruiterIds },
        $or: [
          { postedByType: { $ne: "MANAGED_BY_HIRESHALA" } },
          { isManaged: { $ne: true } },
          { badge: { $ne: "Managed by Hireshala" } },
        ],
      },
      {
        $set: {
          postedByType: "MANAGED_BY_HIRESHALA",
          isManaged: true,
          badge: "Managed by Hireshala",
        },
      }
    );

    const intResult = await Internship.updateMany(
      {
        recruiterId: { $in: recruiterIds },
        $or: [
          { postedByType: { $ne: "MANAGED_BY_HIRESHALA" } },
          { isManaged: { $ne: true } },
          { badge: { $ne: "Managed by Hireshala" } },
        ],
      },
      {
        $set: {
          postedByType: "MANAGED_BY_HIRESHALA",
          isManaged: true,
          badge: "Managed by Hireshala",
        },
      }
    );

    if (jobResult.modifiedCount > 0 || intResult.modifiedCount > 0) {
      if (jobResult.modifiedCount > 0) {
        await invalidateJobCaches();
      }
      if (intResult.modifiedCount > 0) {
        await invalidatePublicListCache();
      }
      logger.info(
        `Synchronized managed opportunities: ${jobResult.modifiedCount} jobs, ${intResult.modifiedCount} internships updated to MANAGED_BY_HIRESHALA.`
      );
    }
  } catch (err) {
    logger.warn("Sync managed opportunities skipped or failed:", err.message);
  }
};

export default {
  seedManagedHrAccounts,
  syncManagedOpportunities,
};
