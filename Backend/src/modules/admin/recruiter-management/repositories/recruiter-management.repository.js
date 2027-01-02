 import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import { findDeletedRecruiterIds } from "./recruiter-access.repository.js";
import { buildSafeRegex } from "../../../../utils/regex.util.js";

// ==========================================
// UPDATE RECRUITER STATUS
// ==========================================

export const updateRecruiterStatus = async (
  recruiterId,
  status,
  reason = ""
) => {
  const cleanReason = status === "rejected" ? String(reason || "").trim() : "";
  return await Recruiter.findByIdAndUpdate(
    recruiterId,
    {
      $set: {
        accountStatus: status,
        rejectionReason: cleanReason,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  ).lean();
};

// ==========================================
// GET RECRUITER DETAILS
// ==========================================

export const findRecruiterById = async (
  recruiterId
) => {
  return await Recruiter.findById(recruiterId)
    .populate({
      path: "userId",
      select: "email lastLogin",
    })
    .lean();
};

// ==========================================
// RECRUITER MANAGEMENT STATISTICS
// ==========================================

export const getRecruiterManagementStats = async () => {
  const [
    totalRecruiters,
    underReview,
    approved,
    rejected,
    onHold,
    managedJobs,
    directJobs,
    managedInternships,
    directInternships,
  ] = await Promise.all([
    // Total number of recruiters
    Recruiter.countDocuments(),
    Recruiter.countDocuments({ accountStatus: "under_review" }),
    Recruiter.countDocuments({ accountStatus: "approved" }),
    Recruiter.countDocuments({ accountStatus: "rejected" }),
    Recruiter.countDocuments({ accountStatus: "on_hold" }),
    Job.countDocuments({
      postedByType: "MANAGED_BY_HIRESHALA",
    }),

    // Jobs posted directly by company
    Job.countDocuments({
      postedByType: "POSTED_DIRECTLY_BY_COMPANY",
    }),

    // Internships managed by HireShala
    Internship.countDocuments({
      postedByType: "MANAGED_BY_HIRESHALA",
    }),

    // Internships posted directly by company
    Internship.countDocuments({
      postedByType: "POSTED_DIRECTLY_BY_COMPANY",
    }),
  ]);

  return {
    total: totalRecruiters,
    underReview,
    approved,
    rejected,
    onHold,
    // Keep these existing fields so current API consumers still work.
    totalRecruiters,
    managedHiring: managedJobs + managedInternships,
    directPosting: directJobs + directInternships,
  };
};


export const exportRecruiters = async ({
  search,
  status,
  dateRange,
}) => {
  const filter = { _id: { $nin: await findDeletedRecruiterIds() } };

  // Status filter
  if (status) {
    filter.accountStatus = status;
  }

  // Last 30 days filter
  if (dateRange === "30") {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    filter.createdAt = {
      $gte: thirtyDaysAgo,
    };
  }

  const recruiters = await Recruiter.find(filter)
    .populate({
      path: "userId",
      select: "email",
    })
    .lean();

  // Search recruiter/company
  let filteredRecruiters = recruiters;

  const searchRegex = buildSafeRegex(search);
  if (searchRegex) {
    filteredRecruiters = recruiters.filter((recruiter) => {
      const recruiterName =
        `${recruiter.firstName || ""} ${recruiter.lastName || ""}`;

      return (
        searchRegex.test(recruiterName) ||
        searchRegex.test(recruiter.companyName || "")
      );
    });
  }

  return filteredRecruiters;
};