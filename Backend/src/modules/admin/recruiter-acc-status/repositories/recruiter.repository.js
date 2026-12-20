import Recruiter from "../../../recruiter/models/recruiter.model.js";
import User from "../../../auth/models/user.model.js";
import { ROLES } from "../../../../constants/roles.constant.js";
import { findDeletedRecruiterIds } from "../../recruiter-management/repositories/recruiter-access.repository.js";
import { KNOWN_MANAGED_HIRING_EMAILS } from "../../../recruiter/services/managedHiringLimits.service.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";

// Managed hiring HRs are listed under Premium Jobs Controls, not Recruiter Accounts.
// Mirrors isManagedHiringRecruiter(): the DB flags plus the legacy emails.
const NOT_MANAGED_HIRING = {
  $nor: [
    { isManagedHiringHr: true },
    { isAdminManaged: true },
    { managedHiringHrId: { $exists: true, $nin: [null, ""] } },
    { personalEmail: { $in: KNOWN_MANAGED_HIRING_EMAILS } },
    { companyEmail: { $in: KNOWN_MANAGED_HIRING_EMAILS } },
  ],
};

export const ensureRecruiterProfilesForUsers = async () => {
  const recruiterUsers = await User.find({
    role: ROLES.RECRUITER,
    isEmailVerified: true,
  })
    .select("_id email firstName lastName")
    .lean();
  if (!recruiterUsers.length) return [];

  const verifiedUserIds = recruiterUsers.map((u) => u._id);
  const existingUserIds = new Set(
    (await Recruiter.find({ userId: { $in: verifiedUserIds } })
      .select("userId")
      .lean()
    ).map((r) => String(r.userId))
  );

  const missingUsers = recruiterUsers.filter((u) => !existingUserIds.has(String(u._id)));
  if (!missingUsers.length) return verifiedUserIds;

  const docs = missingUsers.map((u) => {
    const emailPrefix = String(u.email || "").split("@")[0] || "Recruiter";
    const safeFirst = String(u.firstName || "").trim().length >= 2
      ? String(u.firstName).trim()
      : (emailPrefix.length >= 2 ? emailPrefix.slice(0, 30) : "Recruiter");
    const safeLast = String(u.lastName || "").trim().length >= 2
      ? String(u.lastName).trim()
      : "Account";
    return {
      userId: u._id,
      firstName: safeFirst,
      lastName: safeLast,
      companyName: "Pending Company",
      personalEmail: String(u.email || "").toLowerCase().trim(),
      accountStatus: "under_review",
      profileCompleted: false,
    };
  });

  await Recruiter.insertMany(docs, { ordered: false }).catch(() => {});
  return verifiedUserIds;
};

export const getRecruiterStats = async () => {
  const verifiedUserIds = await ensureRecruiterProfilesForUsers();
  const deletedIds = await findDeletedRecruiterIds();
  const baseMatch = {
    _id: { $nin: deletedIds },
    userId: { $in: verifiedUserIds },
    ...NOT_MANAGED_HIRING,
  };

  const stats = await Recruiter.aggregate([
    { $match: baseMatch },
    {
      $group: {
        _id: "$accountStatus",
        count: { $sum: 1 },
      },
    },
  ]);

  const result = {
    total: 0,
    underReview: 0,
    rejected: 0,
    approved: 0,
    onHold: 0,
  };

  stats.forEach((item) => {
    switch (item._id) {
      case "under_review":
        result.underReview = item.count;
        break;

      case "rejected":
        result.rejected = item.count;
        break;

      case "approved":
        result.approved = item.count;
        break;

      case "on_hold":
        result.onHold = item.count;
        break;
    }
  });

  result.total = await Recruiter.countDocuments(baseMatch);

  return result;
};

export const findRecruiters = async ({
  search,
  status,
  dateRange,
  page = 1,
  limit = 10,
}) => {
  const verifiedUserIds = await ensureRecruiterProfilesForUsers();
  const skip = (page - 1) * limit;

  const query = {
    _id: { $nin: await findDeletedRecruiterIds() },
    userId: { $in: verifiedUserIds },
    ...NOT_MANAGED_HIRING,
  };

  // Search recruiter name or company name
  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    query.$or = [
      {
        firstName: {
          $regex: escapedSearch,
          $options: "i",
        },
      },
      {
        lastName: {
          $regex: escapedSearch,
          $options: "i",
        },
      },
      {
        companyName: {
          $regex: escapedSearch,
          $options: "i",
        },
      },
    ];
  }

  // Status filter
  if (status) {
    query.accountStatus = status;
  }
  // Last 30 Days filter
if (dateRange === "30") {
  const thirtyDaysAgo = new Date();

  thirtyDaysAgo.setDate(
    thirtyDaysAgo.getDate() - 30
  );

  query.createdAt = {
    $gte: thirtyDaysAgo,
  };
}

  const recruiterFindQuery = Recruiter.find(query);
  if (typeof recruiterFindQuery.select === "function") {
    recruiterFindQuery.select("+recruiterUniqueId");
  }

  const [recruiters, totalRecords] = await Promise.all([
    recruiterFindQuery
      .populate({
        path: "userId",
        select: "email lastLogin",
      })
      .populate({
        path: "companyId",
        select:
          "organizationName officialEmail contactNumber industry companySize website location headquartersLocation fullAddress createdBy createdByModel verificationStatus",
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Recruiter.countDocuments(query),
  ]);

  return {
    recruiters,
    totalRecords,
  };
};