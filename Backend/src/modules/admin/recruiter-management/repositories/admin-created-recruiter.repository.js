import Recruiter from "../../../recruiter/models/recruiter.model.js";
import { findDeletedRecruiterIds } from "./recruiter-access.repository.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";

const buildBaseMatch = async () => {
  const deletedIds = await findDeletedRecruiterIds();
  return {
    isAdminCreated: true,
    _id: { $nin: deletedIds },
  };
};

export const findAdminCreatedRecruiterById = async (recruiterId) => {
  const deletedIds = await findDeletedRecruiterIds();
  return Recruiter.findOne({
    _id: recruiterId,
    isAdminCreated: true,
    _id: { $nin: deletedIds },
  })
    .select("+recruiterUniqueId")
    .populate({
      path: "userId",
      select: "email isActive isEmailVerified lastLogin",
    })
    .populate({
      path: "companyId",
      select:
        "organizationName officialEmail contactNumber industry companySize website registrationNumber location headquartersLocation fullAddress createdBy createdByModel verificationStatus",
    })
    .lean();
};

export const getAdminCreatedRecruiterStats = async () => {
  const baseMatch = await buildBaseMatch();
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  const [total, verified, createdToday, createdThisMonth, createdThisYear] =
    await Promise.all([
      Recruiter.countDocuments(baseMatch),
      Recruiter.countDocuments({
        ...baseMatch,
        accountStatus: "approved",
      }),
      Recruiter.countDocuments({
        ...baseMatch,
        createdAt: { $gte: startOfDay },
      }),
      Recruiter.countDocuments({
        ...baseMatch,
        createdAt: { $gte: startOfMonth },
      }),
      Recruiter.countDocuments({
        ...baseMatch,
        createdAt: { $gte: startOfYear },
      }),
    ]);

  return {
    total,
    verified,
    createdToday,
    createdThisMonth,
    createdThisYear,
  };
};

export const findAdminCreatedRecruiters = async ({
  search,
  status,
  dateRange,
  page = 1,
  limit = 10,
} = {}) => {
  const baseMatch = await buildBaseMatch();
  const query = { ...baseMatch };

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    query.$or = [
      { firstName: { $regex: escapedSearch, $options: "i" } },
      { lastName: { $regex: escapedSearch, $options: "i" } },
      { companyName: { $regex: escapedSearch, $options: "i" } },
      { personalEmail: { $regex: escapedSearch, $options: "i" } },
      { companyEmail: { $regex: escapedSearch, $options: "i" } },
      { recruiterUniqueId: { $regex: escapedSearch, $options: "i" } },
    ];
  }

  if (status) {
    query.accountStatus = status;
  }

  if (dateRange === "30") {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    query.createdAt = { $gte: thirtyDaysAgo };
  }

  const skip = (page - 1) * limit;

  const [recruiters, totalRecords] = await Promise.all([
    Recruiter.find(query)
      .select("+recruiterUniqueId")
      .populate({
        path: "userId",
        select: "email isActive isEmailVerified lastLogin",
      })
      .populate({
        path: "companyId",
        select:
          "organizationName officialEmail contactNumber industry companySize website registrationNumber location headquartersLocation fullAddress createdBy createdByModel verificationStatus",
      })
      .populate({
        path: "createdByAdminId",
        select: "email fullName",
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
