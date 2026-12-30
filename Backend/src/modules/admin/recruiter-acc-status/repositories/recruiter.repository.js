import mongoose from "mongoose";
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

const buildMissingRecruiterProfileDocs = (missingUsers = []) =>
  missingUsers.map((u) => {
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

const ensureMissingRecruiterProfilesOnly = async () => {
  const missingUsers = await User.aggregate([
    { $match: { role: ROLES.RECRUITER, isEmailVerified: true } },
    {
      $lookup: {
        from: "recruiters",
        localField: "_id",
        foreignField: "userId",
        pipeline: [{ $project: { _id: 1 } }],
        as: "existingRecruiter",
      },
    },
    { $match: { "existingRecruiter.0": { $exists: false } } },
    { $project: { _id: 1, email: 1, firstName: 1, lastName: 1 } },
  ]);

  if (Array.isArray(missingUsers) && missingUsers.length > 0) {
    await Recruiter.insertMany(buildMissingRecruiterProfileDocs(missingUsers), {
      ordered: false,
    }).catch(() => {});
  }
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

  await Recruiter.insertMany(buildMissingRecruiterProfileDocs(missingUsers), { ordered: false }).catch(() => {});
  return verifiedUserIds;
};

export const getRecruiterStats = async () => {
  let stats = [];

  if (mongoose.connection?.readyState === 1) {
    const [, deletedIds] = await Promise.all([
      ensureMissingRecruiterProfilesOnly(),
      findDeletedRecruiterIds(),
    ]);

    stats = await Recruiter.aggregate([
      {
        $match: {
          _id: { $nin: deletedIds },
          ...NOT_MANAGED_HIRING,
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          pipeline: [
            { $match: { role: ROLES.RECRUITER, isEmailVerified: true } },
            { $project: { _id: 1 } },
          ],
          as: "verifiedUser",
        },
      },
      { $match: { "verifiedUser.0": { $exists: true } } },
      {
        $group: {
          _id: "$accountStatus",
          count: { $sum: 1 },
        },
      },
    ]);
  } else {
    const [verifiedUserIds, deletedIds] = await Promise.all([
      ensureRecruiterProfilesForUsers(),
      findDeletedRecruiterIds(),
    ]);
    const baseMatch = {
      _id: { $nin: deletedIds },
      userId: { $in: verifiedUserIds },
      ...NOT_MANAGED_HIRING,
    };

    stats = await Recruiter.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: "$accountStatus",
          count: { $sum: 1 },
        },
      },
    ]);
  }

  const result = {
    total: 0,
    underReview: 0,
    rejected: 0,
    approved: 0,
    onHold: 0,
  };

  let total = 0;
  stats.forEach((item) => {
    const count = Number(item.count) || 0;
    total += count;
    switch (item._id) {
      case "under_review":
        result.underReview = count;
        break;

      case "rejected":
        result.rejected = count;
        break;

      case "approved":
        result.approved = count;
        break;

      case "on_hold":
        result.onHold = count;
        break;
    }
  });

  result.total = total;

  return result;
};

export const findRecruiters = async ({
  search,
  status,
  dateRange,
  page = 1,
  limit = 10,
}) => {
  const skip = (page - 1) * limit;

  if (mongoose.connection?.readyState === 1) {
    const [, deletedIds] = await Promise.all([
      ensureMissingRecruiterProfilesOnly(),
      findDeletedRecruiterIds(),
    ]);

    const matchQuery = {
      _id: { $nin: deletedIds },
      ...NOT_MANAGED_HIRING,
    };

    const escapedSearch = escapeSearchTerm(search);
    if (escapedSearch) {
      matchQuery.$or = [
        { firstName: { $regex: escapedSearch, $options: "i" } },
        { lastName: { $regex: escapedSearch, $options: "i" } },
        { companyName: { $regex: escapedSearch, $options: "i" } },
      ];
    }
    if (status) {
      matchQuery.accountStatus = status;
    }
    if (dateRange === "30") {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      matchQuery.createdAt = { $gte: thirtyDaysAgo };
    }

    const [aggregated] = await Recruiter.aggregate([
      { $match: matchQuery },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          pipeline: [
            { $match: { role: ROLES.RECRUITER, isEmailVerified: true } },
            { $project: { _id: 1, email: 1, lastLogin: 1 } },
          ],
          as: "verifiedUser",
        },
      },
      { $match: { "verifiedUser.0": { $exists: true } } },
      {
        $facet: {
          recruiters: [
            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: "companies",
                localField: "companyId",
                foreignField: "_id",
                pipeline: [
                  {
                    $project: {
                      _id: 1,
                      organizationName: 1,
                      officialEmail: 1,
                      contactNumber: 1,
                      industry: 1,
                      companySize: 1,
                      website: 1,
                      location: 1,
                      headquartersLocation: 1,
                      fullAddress: 1,
                      createdBy: 1,
                      createdByModel: 1,
                      verificationStatus: 1,
                    },
                  },
                ],
                as: "companyDoc",
              },
            },
            {
              $set: {
                userId: { $arrayElemAt: ["$verifiedUser", 0] },
                companyId: { $ifNull: [{ $arrayElemAt: ["$companyDoc", 0] }, null] },
              },
            },
            { $project: { verifiedUser: 0, companyDoc: 0, idNumberHash: 0 } },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ]);

    return {
      recruiters: aggregated?.recruiters || [],
      totalRecords: aggregated?.totalCount?.[0]?.count || 0,
    };
  }

  const [verifiedUserIds, deletedIds] = await Promise.all([
    ensureRecruiterProfilesForUsers(),
    findDeletedRecruiterIds(),
  ]);

  const query = {
    _id: { $nin: deletedIds },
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