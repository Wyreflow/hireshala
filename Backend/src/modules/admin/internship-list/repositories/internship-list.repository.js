import Internship, {
  INTERNSHIP_STATUS,
} from "../../../internship/models/internship.model.js";

import Company from "../../../company/models/company.model.js";

import Application from "../../../application/models/application.model.js";

import User from "../../../auth/models/user.model.js";
import { buildExpiredStatusCondition } from "../../../../helpers/opportunityExpiry.helper.js";
// Registers the Recruiter model: getAdminInternships populates recruiterId.
import "../../../recruiter/models/recruiter.model.js";
import { buildSafeRegex } from "../../../../utils/regex.util.js";
import { enrichOpportunityEmails } from "../../../recruiter/helper/recruiterEmail.helper.js";
import { applyWorkModeFilter } from "../../../../helpers/workMode.helper.js";

/* -------------------------------------------------------------------------- */
/*                               Escape Regex                                 */
/* -------------------------------------------------------------------------- */

const escapeRegExp = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* -------------------------------------------------------------------------- */
/*                    Build Admin Internship Query                            */
/* -------------------------------------------------------------------------- */

/*
 * Statuses an admin can review. isActive only means "currently live to the public"
 * (false until published, and false again once closed), so it must never be used to
 * hide internships from the admin. Drafts and unpaid posts are not ready for review.
 */
export const ADMIN_REVIEWABLE_STATUSES = [
  INTERNSHIP_STATUS.UNDER_REVIEW,
  INTERNSHIP_STATUS.RECHECK,
  INTERNSHIP_STATUS.PUBLISHED,
  INTERNSHIP_STATUS.REJECTED,
  INTERNSHIP_STATUS.ON_HOLD,
  INTERNSHIP_STATUS.CLOSED,
  INTERNSHIP_STATUS.EXPIRED,
];

const buildAdminInternshipQuery = async ({ search, workMode, status } = {}) => {
  const query = {
    status: { $in: ADMIN_REVIEWABLE_STATUSES },
    // Managed (premium) internships have their own section, not this page.
    postedByType: { $ne: "MANAGED_BY_HIRESHALA" },
  };

  /* ------------------------------------------------------------------------ */
  /* Search                                                                   */
  /* ------------------------------------------------------------------------ */

  const pattern = buildSafeRegex(search);
  if (pattern) {
    /*
     * Company name ke basis par matching companies find kar rahe hain.
     */
    const matchingCompanies = await Company.find({
      organizationName: pattern,
    })
      .select("_id")
      .lean();

    const companyIds = matchingCompanies.map((company) => company._id);

    /*
     * Search:
     * - Internship title
     * - Department
     * - Category
     * - Location
     * - Company name
     */
    query.$or = [
      { internshipId: pattern },
      { title: pattern },
      { department: pattern },
      { category: pattern },
      { location: pattern },
      { companyId: { $in: companyIds } },
    ];
  }

  /* ------------------------------------------------------------------------ */
  /* Work Mode                                                                */
  /* ------------------------------------------------------------------------ */

  if (workMode) {
    applyWorkModeFilter(query, workMode);
  }

  /* ------------------------------------------------------------------------ */
  /* Status                                                                   */
  /* ------------------------------------------------------------------------ */

  if (status === INTERNSHIP_STATUS.EXPIRED) {
    const expiredFilter = buildExpiredStatusCondition("applicationDeadline");
    delete query.status;
    if (query.$or) {
      query.$and = [{ $or: query.$or }, expiredFilter];
      delete query.$or;
    } else {
      query.$or = expiredFilter.$or;
    }
  } else if (status) {
    query.status = status;
  }

  return query;
};

/* -------------------------------------------------------------------------- */
/*                         Get Admin Internships                              */
/* -------------------------------------------------------------------------- */

/**
 * Admin internship listing.
 *
 * Returns:
 * - Paginated internships
 * - Company information
 * - Actual application count
 */
export const getAdminInternships = async ({
  page = 1,
  limit = 10,
  search,
  workMode,
  status,
} = {}) => {
  const query = await buildAdminInternshipQuery({
    search,
    workMode,
    status,
  });

  /* ------------------------------------------------------------------------ */
  /* Fetch internships                                                        */
  /* ------------------------------------------------------------------------ */

  const internships = await Internship.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate({
      path: "companyId",
      select: "organizationName logo officialEmail",
    })
    .populate({
      path: "recruiterId",
      select:
        "firstName lastName personalEmail companyEmail userId contactNumber designation +recruiterUniqueId managedHiringHrId isManagedHiringHr isAdminManaged",
      populate: { path: "userId", select: "email" },
    })
    .select(
      [
        "internshipId",
        "title",
        "companyId",
        "recruiterId",
        "postedByType",
        "internshipDuration",
        "internshipType",
        "workMode",
        "workModes",
        "numberOfOpenings",
        "location",
        "stipend",
        "aboutRole",
        "rolesAndResponsibilities",
        "requirements",
        "eligibility",
        "skills",
        "perks",
        "additionalPerks",
        "additionalInfo",
        "applicationDeadline",
        "plan",
        "isPaid",
        "views",
        "createdAt",
        "status",
        "rejectionReason",
        "rejectedAt",
        "recheckReason",
        "recheckedAt",
        "deletionReason",
        "deletedAt",
      ].join(" "),
    )
    .lean();

  /* ------------------------------------------------------------------------ */
  /* Get Internship IDs                                                       */
  /* ------------------------------------------------------------------------ */

  const internshipIds = internships.map((internship) => internship._id);

  /*
   * Agar current page par internship nahi hai,
   * to application aggregation ki zarurat nahi.
   */
  if (internshipIds.length === 0) {
    return [];
  }

  /* ------------------------------------------------------------------------ */
  /* Get Actual Application Counts                                            */
  /* ------------------------------------------------------------------------ */

  const applicationCounts = await Application.aggregate([
    {
      $match: {
        internshipId: {
          $in: internshipIds,
        },
        applicationType: "INTERNSHIP",
      },
    },

    {
      $group: {
        _id: "$internshipId",
        count: {
          $sum: 1,
        },
      },
    },
  ]);

  /* ------------------------------------------------------------------------ */
  /* Convert Counts Into Map                                                  */
  /* ------------------------------------------------------------------------ */

  const applicationCountMap = new Map(
    applicationCounts.map((item) => [String(item._id), item.count]),
  );

  /* ------------------------------------------------------------------------ */
  /* Final Response                                                           */
  /* ------------------------------------------------------------------------ */

  return internships.map((internship) =>
    enrichOpportunityEmails({
      ...internship,

      applicationCount: applicationCountMap.get(String(internship._id)) || 0,
    }),
  );
};

/* -------------------------------------------------------------------------- */
/*                       Count Admin Internships                              */
/* -------------------------------------------------------------------------- */

/**
 * Total number of internships matching current filters.
 *
 * Used for pagination.
 */
export const countAdminInternships = async ({
  search,
  workMode,
  status,
} = {}) => {
  const query = await buildAdminInternshipQuery({
    search,
    workMode,
    status,
  });

  return await Internship.countDocuments(query);
};

/* -------------------------------------------------------------------------- */
/*                    Admin Internship Dashboard Stats                        */
/* -------------------------------------------------------------------------- */

/**
 * Top cards:
 *
 * Total Internships
 * Approved
 * Pending Review
 * Rejected
 */
export const getAdminInternshipStats = async () => {
  const result = await Internship.aggregate([
    /* ---------------------------------------------------------------------- */
    /* Only internships an admin can review                                   */
    /* ---------------------------------------------------------------------- */

    {
      $match: {
        status: { $in: ADMIN_REVIEWABLE_STATUSES },
        postedByType: { $ne: "MANAGED_BY_HIRESHALA" },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Calculate Stats                                                         */
    /* ---------------------------------------------------------------------- */

    {
      $group: {
        _id: null,

        /* ------------------------ Total Internships ----------------------- */

        totalInternships: {
          $sum: 1,
        },

        /* ----------------------------- Approved --------------------------- */

        approved: {
          $sum: {
            $cond: [
              {
                $eq: ["$status", INTERNSHIP_STATUS.PUBLISHED],
              },
              1,
              0,
            ],
          },
        },

        /* -------------------------- Pending Review ------------------------ */

        pendingReview: {
          $sum: {
            $cond: [
              {
                $eq: ["$status", INTERNSHIP_STATUS.UNDER_REVIEW],
              },
              1,
              0,
            ],
          },
        },

        /* ------------------------------ Rejected -------------------------- */

        rejected: {
          $sum: {
            $cond: [
              {
                $eq: ["$status", INTERNSHIP_STATUS.REJECTED],
              },
              1,
              0,
            ],
          },
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Final Projection                                                       */
    /* ---------------------------------------------------------------------- */

    {
      $project: {
        _id: 0,
        totalInternships: 1,
        approved: 1,
        pendingReview: 1,
        rejected: 1,
      },
    },
  ]);

  /* ------------------------------------------------------------------------ */
  /* Default Stats                                                            */
  /* ------------------------------------------------------------------------ */

  return (
    result[0] || {
      totalInternships: 0,
      approved: 0,
      pendingReview: 0,
      rejected: 0,
    }
  );
};

/* -------------------------------------------------------------------------- */
/*                     Get Admin Internship By ID                             */
/* -------------------------------------------------------------------------- */

/**
 * Complete internship details for Admin View page.
 *
 * Used when admin clicks "View".
 */
export const getAdminInternshipById = async (internshipId) => {
  const internship = await Internship.findOne({
    _id: internshipId,
  })
    .populate({
      path: "companyId",
      select:
        "organizationName logo industry officialEmail contactNumber location website linkedin instagram twitter facebook verificationStatus",
    })
    .populate({
      path: "recruiterId",
      select:
        "firstName lastName companyName personalEmail companyEmail userId contactNumber whatsappNumber designation employeeId joiningDate",
      populate: { path: "userId", select: "email" },
    })
    .select(
      [
        "internshipId",
        "title",
        "companyId",
        "recruiterId",
        "postedByType",
        "workMode",
        "numberOfOpenings",
        "internshipDuration",
        "department",
        "category",
        "location",
        "applicationDeadline",
        "aboutRole",
        "rolesAndResponsibilities",
        "requirements",
        "preferredQualification",
        "eligibility",
        "additionalInfo",
        "skills",
        "internshipType",
        "stipend",
        "perks",
        "additionalPerks",
        "status",
        "rejectionReason",
        "rejectedAt",
        "recheckReason",
        "recheckedAt",
        "deletionReason",
        "deletedAt",
        "isActive",
        "views",
        "createdAt",
        "updatedAt",
      ].join(" "),
    )
    .lean();

  return internship ? enrichOpportunityEmails(internship) : null;
};

/* -------------------------------------------------------------------------- */
/*                  Update Admin Internship Status                            */
/* -------------------------------------------------------------------------- */

/**
 * Admin actions:
 *
 * PUBLISHED -> Approve
 * REJECTED  -> Reject
 * ON_HOLD   -> On Hold
 */
export const updateAdminInternshipStatus = async (
  internshipId,
  status,
  { reason = "", adminUserId = null, extraFields = {} } = {},
) => {
  const updateData = {
    status,
    ...extraFields,
  };

  // Admin publishes internship
  if (status === INTERNSHIP_STATUS.PUBLISHED) {
    updateData.publishedAt = extraFields.publishedAt || new Date();
    updateData.isActive = true;
    updateData.rejectionReason = "";
    updateData.rejectedAt = null;
    updateData.rejectedBy = null;
    updateData.recheckReason = "";
    updateData.recheckedAt = null;
    updateData.recheckedBy = null;
  } else {
    updateData.publishedAt = null;
    if (
      status === INTERNSHIP_STATUS.REJECTED ||
      status === INTERNSHIP_STATUS.CLOSED ||
      status === INTERNSHIP_STATUS.UNDER_REVIEW ||
      status === INTERNSHIP_STATUS.RECHECK ||
      status === INTERNSHIP_STATUS.ON_HOLD
    ) {
      updateData.isActive = false;
    }
  }

  if (status === INTERNSHIP_STATUS.REJECTED) {
    updateData.rejectionReason = String(reason || "").trim();
    updateData.rejectedAt = new Date();
    updateData.rejectedBy = adminUserId;
    updateData.recheckReason = "";
    updateData.recheckedAt = null;
    updateData.recheckedBy = null;
  } else if (status === INTERNSHIP_STATUS.RECHECK) {
    updateData.recheckReason = String(reason || "").trim();
    updateData.recheckedAt = new Date();
    updateData.recheckedBy = adminUserId;
    updateData.rejectionReason = "";
    updateData.rejectedAt = null;
    updateData.rejectedBy = null;
  } else if (status === INTERNSHIP_STATUS.UNDER_REVIEW) {
    updateData.rejectionReason = "";
    updateData.rejectedAt = null;
    updateData.rejectedBy = null;
    updateData.recheckReason = "";
    updateData.recheckedAt = null;
    updateData.recheckedBy = null;
  }

  return await Internship.findOneAndUpdate(
    {
      _id: internshipId,
    },
    {
      $set: updateData,
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .populate({
      path: "companyId",
      select: "organizationName logo verificationStatus",
    })
    .populate({
      path: "recruiterId",
      select: "firstName lastName companyName designation",
    })
    .lean();
};

/**
 * Admin soft-deletes an internship with a required deletion reason so it stays
 * visible to the recruiter with context while leaving student listings immediately.
 */
export const softDeleteAdminInternship = async (
  internshipId,
  { reason, deletedBy = null },
) => {
  return await Internship.findOneAndUpdate(
    { _id: internshipId },
    {
      $set: {
        status: INTERNSHIP_STATUS.DELETED,
        isDeleted: true,
        isActive: false,
        publishedAt: null,
        deletionReason: reason,
        deletedAt: new Date(),
        deletedBy,
        deletedByRole: "ADMIN",
      },
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .populate({
      path: "companyId",
      select: "organizationName logo verificationStatus",
    })
    .populate({
      path: "recruiterId",
      select: "firstName lastName companyName designation",
    })
    .lean();
};

/* -------------------------------------------------------------------------- */
/*              Get Users For New Internship Notifications                   */
/* -------------------------------------------------------------------------- */

/**
 * Finds active users who have enabled the
 * "Jobs & Internships" email preference.
 *
 * These users are eligible to receive an email when
 * an internship is published by Admin.
 *
 * User model provides:
 * - _id
 * - email
 * - emailPreferences
 *
 * Candidate model provides:
 * - firstName
 * - lastName
 *
 * User and Candidate are connected through:
 * User._id -> Candidate.userId
 */
export const getUsersForInternshipNotifications = async () => {
  return await User.aggregate([
    /* ---------------------------------------------------------------------- */
    /* Find active users who enabled Jobs & Internships emails               */
    /* ---------------------------------------------------------------------- */

    {
      $match: {
        isActive: true,
        "emailPreferences.jobsAndInternships": true,
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Get Candidate profile for the user                                    */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "candidates",
        localField: "_id",
        foreignField: "userId",
        as: "candidate",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Convert candidate array into object                                   */
    /* ---------------------------------------------------------------------- */

    {
      $unwind: {
        path: "$candidate",
        preserveNullAndEmptyArrays: true,
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Select only required fields                                           */
    /* ---------------------------------------------------------------------- */

    {
      $project: {
        _id: 1,
        email: 1,
        firstName: "$candidate.firstName",
        lastName: "$candidate.lastName",
      },
    },
  ]);
};
