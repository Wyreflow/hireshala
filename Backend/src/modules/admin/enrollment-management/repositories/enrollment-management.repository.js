// TODO: Implement repository

import mongoose from "mongoose";
import CorporateLaunchpadApplication from "../../../premium/models/corporateLaunchpadApplication.model.js";
import LaunchpadEnrollment from "../models/launchpad-enrollment.model.js";
import InternshipEnrollment from "../models/internship-enrollment.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import User from "../../../auth/models/user.model.js";
import Company from "../../../company/models/company.model.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";



const findApplicationById = async (applicationId) => {
  return CorporateLaunchpadApplication.findById(applicationId);
};

const findEnrollmentByApplicationId = async (applicationId) => {
  return LaunchpadEnrollment.findOne({
    applicationId,
  });
};

const createLaunchpadEnrollment = async (enrollmentData) => {
  return LaunchpadEnrollment.create(enrollmentData);
};

//cards 
const getLaunchpadEnrollmentStats = async () => {
  const [stats] = await LaunchpadEnrollment.aggregate([
    {
      $group: {
        _id: null,

        totalCandidates: {
          $addToSet: "$candidateId",
        },

        totalCompanies: {
          $addToSet: "$companyId",
        },

        ongoingLaunchpad: {
          $sum: {
            $cond: [
              { $eq: ["$status", "ONGOING"] },
              1,
              0,
            ],
          },
        },

        completedLaunchpad: {
          $sum: {
            $cond: [
              { $eq: ["$status", "COMPLETED"] },
              1,
              0,
            ],
          },
        },

        pendingLaunchpad: {
          $sum: {
            $cond: [
              { $eq: ["$status", "PENDING"] },
              1,
              0,
            ],
          },
        },

        onboardedLaunchpad: {
          $sum: {
            $cond: [
              { $eq: ["$status", "ONBOARDED"] },
              1,
              0,
            ],
          },
        },

        rejectedLaunchpad: {
          $sum: {
            $cond: [
              { $eq: ["$status", "REJECTED"] },
              1,
              0,
            ],
          },
        },
      },
    },

    {
      $project: {
        _id: 0,

        totalCandidates: {
          $size: "$totalCandidates",
        },

        totalCompanies: {
          $size: {
            $filter: {
              input: "$totalCompanies",
              as: "company",
              cond: {
                $ne: ["$$company", null],
              },
            },
          },
        },

        ongoingLaunchpad: 1,
        completedLaunchpad: 1,
        pendingLaunchpad: 1,
        onboardedLaunchpad: 1,
        rejectedLaunchpad: 1,
      },
    },
  ]);

  return (
    stats || {
      totalCandidates: 0,
      totalCompanies: 0,
      ongoingLaunchpad: 0,
      completedLaunchpad: 0,
      pendingLaunchpad: 0,
      onboardedLaunchpad: 0,
      rejectedLaunchpad: 0,
    }
  );
};



const updateApplicationReviewStatus = async (
  applicationId,
  reviewStatus
) => {
  return CorporateLaunchpadApplication.findOneAndUpdate(
    {
      _id: applicationId,
      applicationStatus: "SUBMITTED",
    },
    {
      $set: {
        reviewStatus,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  );
};

const buildEnrollmentIdQuery = (enrollmentId) =>
  mongoose.Types.ObjectId.isValid(enrollmentId)
    ? {
      $or: [
        { enrollmentId },
        { _id: new mongoose.Types.ObjectId(enrollmentId) },
      ],
    }
    : { enrollmentId };

const LAUNCHPAD_LOOKUP_STAGES = [
  {
    $lookup: {
      from: "candidates",
      localField: "candidateId",
      foreignField: "_id",
      as: "candidate",
    },
  },
  {
    $unwind: {
      path: "$candidate",
      preserveNullAndEmptyArrays: false,
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "candidate.userId",
      foreignField: "_id",
      as: "user",
    },
  },
  {
    $unwind: {
      path: "$user",
      preserveNullAndEmptyArrays: false,
    },
  },
  {
    $lookup: {
      from: "corporatelaunchpadapplications",
      localField: "applicationId",
      foreignField: "_id",
      as: "application",
    },
  },
  {
    $unwind: {
      path: "$application",
      preserveNullAndEmptyArrays: true,
    },
  },
  {
    $lookup: {
      from: "payments",
      let: { candId: "$candidateId" },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $eq: ["$referenceId", "$$candId"] },
                { $eq: ["$moduleType", "CorporateLaunchpad"] },
                { $eq: ["$paymentStatus", "SUCCESS"] },
              ],
            },
          },
        },
        { $sort: { paymentDate: 1, createdAt: 1 } },
      ],
      as: "portalPayments",
    },
  },
];

const getLaunchpadEnrollments = async ({
  page,
  limit,
  search,
  status,
  companyId,
  sortBy,
  sortOrder,
}) => {
  const skip = (page - 1) * limit;

  const matchStage = {};

  if (status) {
    matchStage.status = status;
  }

  if (companyId) {
    matchStage.companyId = new mongoose.Types.ObjectId(companyId);
  }

  const escapedSearch = escapeSearchTerm(search);
  const searchStage = escapedSearch
    ? {
      $or: [
        {
          enrollmentId: {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "user.studentId": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "candidate.firstName": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "candidate.lastName": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "user.email": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "application.selectedCareerDomain": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "application.selectedQualification": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
        {
          "application.selectedCandidateType": {
            $regex: escapedSearch,
            $options: "i",
          },
        },
      ],
    }
    : null;

  const pipeline = [
    {
      $match: matchStage,
    },

    ...LAUNCHPAD_LOOKUP_STAGES,

    // Search
    ...(searchStage ? [{ $match: searchStage }] : []),

    {
      $facet: {
        data: [
          {
            $sort: {
              [sortBy]: sortOrder === "asc" ? 1 : -1,
            },
          },

          {
            $skip: skip,
          },

          {
            $limit: limit,
          },

          {
            $project: {
              _id: 1,
              enrollmentId: 1,
              studentId: {
                $ifNull: [
                  "$user.studentId",
                  { $ifNull: ["$candidate.studentId", null] },
                ],
              },
              candidateId: 1,
              applicationId: 1,
              companyId: 1,
              status: 1,
              totalFee: 1,
              rejectionReason: 1,
              payments: 1,
              portalPayments: 1,
              startDate: 1,
              completedAt: 1,
              onboardedAt: 1,
              onboardingStartDate: 1,
              onboardingEndDate: 1,
              onboardingCompanyName: 1,
              rejectedAt: 1,
              refundedAt: 1,
              closedAt: 1,
              createdAt: 1,
              deploymentCommitmentDays: 1,
              registrationStartDate: 1,
              timeCycleMode: 1,

              firstName: "$candidate.firstName",
              lastName: "$candidate.lastName",
              email: "$user.email",
              phone: "$candidate.personal.contactNumber",

              // What the candidate chose in the registration form; falls back to the
              // career preference they filled in later. Never a made-up default.
              selectedProfile: "$application.selectedProfile",
              selectedCandidateType: "$application.selectedCandidateType",
              selectedQualification: "$application.selectedQualification",
              selectedCareerDomain: "$application.selectedCareerDomain",
              selectedJoiningAvailability: "$application.selectedJoiningAvailability",
              jobRole: {
                $ifNull: [
                  "$application.selectedProfile",
                  {
                    $ifNull: [
                      "$application.selectedCareerDomain",
                      "$application.careerPreferences.preferredJobRole",
                    ],
                  },
                ],
              },
              candidate: {
                _id: "$candidate._id",
                studentId: {
                  $ifNull: [
                    "$user.studentId",
                    { $ifNull: ["$candidate.studentId", null] },
                  ],
                },
                firstName: "$candidate.firstName",
                lastName: "$candidate.lastName",
                personal: "$candidate.personal",
                academics: "$candidate.academics",
                preferences: "$candidate.preferences",
              },
              application: {
                _id: "$application._id",
                applicationId: "$application.applicationId",
                reviewStatus: "$application.reviewStatus",
                careerPreferences: "$application.careerPreferences",
              },
            },
          },
        ],

        total: [
          {
            $count: "count",
          },
        ],
      },
    },
  ];

  const [result] = await LaunchpadEnrollment.aggregate(pipeline);

  const total = result?.total?.[0]?.count || 0;

  return {
    enrollments: result?.data || [],

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const findLaunchpadEnrollmentById = async (enrollmentId) => {
  const [enrollment] = await LaunchpadEnrollment.aggregate([
    {
      $match: buildEnrollmentIdQuery(enrollmentId),
    },

    ...LAUNCHPAD_LOOKUP_STAGES,

    {
      $project: {
        _id: 1,

        enrollmentId: 1,
        studentId: {
          $ifNull: [
            "$user.studentId",
            { $ifNull: ["$candidate.studentId", null] },
          ],
        },
        candidateId: 1,
        status: 1,
        totalFee: 1,
        rejectionReason: 1,
        payments: 1,
        portalPayments: 1,
        startDate: 1,
        completedAt: 1,
        onboardedAt: 1,
        onboardingStartDate: 1,
        onboardingEndDate: 1,
        onboardingCompanyName: 1,
        rejectedAt: 1,
        refundedAt: 1,
        closedAt: 1,
        createdAt: 1,
        deploymentCommitmentDays: 1,
        registrationStartDate: 1,
        timeCycleMode: 1,

        applicationId: 1,
        companyId: 1,
        selectedProfile: "$application.selectedProfile",
        selectedCandidateType: "$application.selectedCandidateType",
        selectedQualification: "$application.selectedQualification",
        selectedCareerDomain: "$application.selectedCareerDomain",
        selectedJoiningAvailability: "$application.selectedJoiningAvailability",
        jobRole: {
          $ifNull: [
            "$application.selectedProfile",
            {
              $ifNull: [
                "$application.selectedCareerDomain",
                "$application.careerPreferences.preferredJobRole",
              ],
            },
          ],
        },

        candidate: {
          _id: "$candidate._id",
          studentId: {
            $ifNull: [
              "$user.studentId",
              { $ifNull: ["$candidate.studentId", null] },
            ],
          },
          firstName: "$candidate.firstName",
          lastName: "$candidate.lastName",

          email: "$user.email",

          personal: "$candidate.personal",
          academics: "$candidate.academics",
          experience: "$candidate.experience",
          preferences: "$candidate.preferences",
          resume: "$candidate.resume",
        },

        application: 1,
      },
    },
  ]);

  return enrollment || null;
};


// intership part 
export const getEnrollmentStats = async () => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  const [
    totalCandidates,
    totalCompanies,
    pendingCount,
    selectedCount,
    rejectedCount,
    refundCount,
    ongoingCount,
    runningCount,
    completedCount,
    todayCount,
    monthCount,
    yearCount,
  ] = await Promise.all([
    InternshipEnrollment.countDocuments(),
    Company.countDocuments(),
    InternshipEnrollment.countDocuments({ status: "PENDING" }),
    InternshipEnrollment.countDocuments({ status: "SELECTED" }),
    InternshipEnrollment.countDocuments({ status: "REJECTED" }),
    InternshipEnrollment.countDocuments({ status: "REFUND" }),
    InternshipEnrollment.countDocuments({ status: "ONGOING" }),
    InternshipEnrollment.countDocuments({ status: "RUNNING" }),
    InternshipEnrollment.countDocuments({ status: "COMPLETED" }),
    InternshipEnrollment.countDocuments({ createdAt: { $gte: startOfToday } }),
    InternshipEnrollment.countDocuments({ createdAt: { $gte: startOfMonth } }),
    InternshipEnrollment.countDocuments({ createdAt: { $gte: startOfYear } }),
  ]);

  return {
    totalCandidates,
    totalCompanies,
    ongoingInternships: ongoingCount + runningCount,
    completedInternships: completedCount,
    pendingInternships: pendingCount,
    selectedInternships: selectedCount,
    rejectedInternships: rejectedCount,
    refundInternships: refundCount,
    runningInternships: runningCount,
    byStatus: {
      PENDING: pendingCount,
      SELECTED: selectedCount,
      REJECTED: rejectedCount,
      REFUND: refundCount,
      ONGOING: ongoingCount,
      RUNNING: runningCount,
      COMPLETED: completedCount,
    },
    enrolledToday: todayCount,
    enrolledThisMonth: monthCount,
    enrolledThisYear: yearCount,
  };
};

const buildIdSuffixMatchExpr = (hexPrefix) => ({
  $expr: {
    $regexMatch: {
      input: { $substrCP: [{ $toUpper: { $toString: "$_id" } }, 18, 6] },
      regex: `^${hexPrefix}`,
    },
  },
});

export const findEnrollments = async ({
  search,
  status,
  startDate,
  endDate,
  page,
  limit,
}) => {
  const query = {};

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    const trimmedUpperSearch = String(search || "").trim().toUpperCase();
    const hsHexMatch = trimmedUpperSearch.match(/^HS([0-9A-F]{2,6})$/);

    // 1. Build Candidate & User search conditions and run both queries in parallel
    const candidateOrConditions = [
      { firstName: { $regex: escapedSearch, $options: "i" } },
      { lastName: { $regex: escapedSearch, $options: "i" } },
      { email: { $regex: escapedSearch, $options: "i" } },
      { uniqueId: { $regex: escapedSearch, $options: "i" } },
      { "personal.contactNumber": { $regex: escapedSearch, $options: "i" } },
      {
        $expr: {
          $regexMatch: {
            input: {
              $trim: {
                input: {
                  $concat: [
                    { $ifNull: ["$firstName", ""] },
                    " ",
                    { $ifNull: ["$lastName", ""] },
                  ],
                },
              },
            },
            regex: escapedSearch,
            options: "i",
          },
        },
      },
    ];
    const userOrConditions = [
      { email: { $regex: escapedSearch, $options: "i" } },
      { studentId: { $regex: escapedSearch, $options: "i" } },
    ];
    if (hsHexMatch) {
      const hsExpr = buildIdSuffixMatchExpr(hsHexMatch[1]);
      candidateOrConditions.push(hsExpr);
      userOrConditions.push(hsExpr);
    }

    const [candidatesByName, users] = await Promise.all([
      Candidate.find({ $or: candidateOrConditions }).select("_id").lean(),
      User.find({ $or: userOrConditions }).select("_id").lean(),
    ]);
    let candidateIds = candidatesByName.map((c) => c._id);

    if (users.length > 0) {
      const candidatesByEmail = await Candidate.find({
        userId: { $in: users.map((u) => u._id) },
      })
        .select("_id")
        .lean();

      const emailIds = candidatesByEmail.map((c) => c._id);
      candidateIds = [...new Set([...candidateIds, ...emailIds])];
    }

    const intMatch = trimmedUpperSearch.match(/^INT-(?:\d{4}-)?([0-9A-F]{1,6})$/);
    const pureHexMatch = trimmedUpperSearch.match(/^([0-9A-F]{3,6})$/);
    const enrollmentHexPrefix = intMatch?.[1] || pureHexMatch?.[1] || "";

    if (enrollmentHexPrefix) {
      query.$or = [
        { candidateId: { $in: candidateIds } },
        buildIdSuffixMatchExpr(enrollmentHexPrefix),
      ];
    } else if (/^INT-(?:\d{1,4})?-?$/.test(trimmedUpperSearch)) {
      // Searching "INT-" or "INT-2026" matches all internship enrollments (all start with INT-YYYY-)
      query.$or = [
        { candidateId: { $in: candidateIds } },
        { _id: { $exists: true } },
      ];
    } else {
      query.candidateId = { $in: candidateIds };
    }
  }

  if (status) {
    query.status =
      status === "ONGOING" ? { $in: ["ONGOING", "RUNNING"] } : status;
  }

  if (startDate || endDate) {
    const IST_OFFSET_MS = 330 * 60 * 1000;
    query.createdAt = {};
    if (startDate) {
      if (typeof startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        const [sY, sM, sD] = startDate.split("-").map(Number);
        query.createdAt.$gte = new Date(
          Date.UTC(sY, sM - 1, sD, 0, 0, 0, 0) - IST_OFFSET_MS
        );
      } else {
        const start = new Date(startDate);
        if (!Number.isNaN(start.getTime())) {
          query.createdAt.$gte = start;
        }
      }
    }
    if (endDate) {
      if (typeof endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        const [eY, eM, eD] = endDate.split("-").map(Number);
        // Safe exclusive upper boundary: midnight at start of next IST day
        query.createdAt.$lt = new Date(
          Date.UTC(eY, eM - 1, eD + 1, 0, 0, 0, 0) - IST_OFFSET_MS
        );
      } else {
        const end = new Date(endDate);
        if (!Number.isNaN(end.getTime())) {
          query.createdAt.$lt = end;
        }
      }
    }
    if (Object.keys(query.createdAt).length === 0) {
      delete query.createdAt;
    }
  }

  let dbQuery = InternshipEnrollment.find(query)
    .populate({
      path: "candidateId",
      populate: {
        path: "userId",
        select: "email firstName lastName",
      },
    })
    .populate("applicationId")
    .populate("companyId")
    .populate("internshipId")
    .sort({ createdAt: -1 });

  if (page && limit) {
    const skip = (page - 1) * limit;
    dbQuery = dbQuery.skip(skip).limit(limit);
  }

  const [enrollments, totalRecords] = await Promise.all([
    dbQuery.lean(),
    InternshipEnrollment.countDocuments(query),
  ]);

  return {
    enrollments,
    totalRecords,
  };
};

export const updateEnrollmentStatus = async (
  enrollmentId,
  status,
  extraFields = {}
) => {
  return InternshipEnrollment.findByIdAndUpdate(
    enrollmentId,
    { $set: { status, ...extraFields } },
    { returnDocument: "after", new: true, runValidators: true }
  );
};

export const findEnrollmentByIdWithDetails = async (enrollmentId) => {
  return InternshipEnrollment.findById(enrollmentId)
    .populate({
      path: "candidateId",
      populate: {
        path: "userId",
        select: "-password",
      },
    })
    .populate("applicationId")
    .populate("companyId")
    .populate("internshipId")
    .lean();
};

const activateLaunchpadEnrollment = async (enrollmentMongoId) => {
  return LaunchpadEnrollment.findByIdAndUpdate(
    enrollmentMongoId,
    {
      $set: {
        status: "ONGOING",
        startDate: new Date(),
      },
    },
    { new: true }
  );
};

const findLaunchpadEnrollmentDocById = async (enrollmentId) =>
  LaunchpadEnrollment.findOne(buildEnrollmentIdQuery(enrollmentId));

const updateLaunchpadEnrollmentStatusByApplicationId = async (
  applicationId,
  updateSet
) => {
  return LaunchpadEnrollment.findOneAndUpdate(
    { applicationId },
    { $set: updateSet },
    { new: true }
  );
};

const updateLaunchpadEnrollmentById = async (enrollmentMongoId, updateSet) => {
  return LaunchpadEnrollment.findByIdAndUpdate(
    enrollmentMongoId,
    { $set: updateSet },
    { new: true }
  );
};

export default {
  findApplicationById,
  findEnrollmentByApplicationId,
  createLaunchpadEnrollment,
  activateLaunchpadEnrollment,
  findLaunchpadEnrollmentDocById,
  updateLaunchpadEnrollmentStatusByApplicationId,
  updateLaunchpadEnrollmentById,
  updateApplicationReviewStatus,
  getLaunchpadEnrollments,
  findLaunchpadEnrollmentById,
  getLaunchpadEnrollmentStats,
  getEnrollmentStats,
  findEnrollments,
  updateEnrollmentStatus,
  findEnrollmentByIdWithDetails,
};

