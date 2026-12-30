import mongoose from "mongoose";
import Candidate from "../../../candidate/models/candidate.model.js";
import User from "../../../auth/models/user.model.js";
import InternshipProgram from "../../../premium/models/premiumApplication.model.js";
import CorporateLaunchpad from "../../../premium/models/corporateLaunchpadApplication.model.js";
import CareerGuidance from "../../../career-guidance/models/career-guidance.model.js";
import InternshipEnrollment from "../../enrollment-management/models/internship-enrollment.model.js";
import LaunchpadEnrollment from "../../enrollment-management/models/launchpad-enrollment.model.js";
import { escapeSearchTerm as escapeRegexSearchTerm } from "../../../../utils/regex.util.js";

/* ACCOUNT STATISTICS */
const getAccountStats = async (dateFilter = {}) => {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  );

  const yearStart = new Date(now.getFullYear(), 0, 1);
  const yearEnd = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);

  if (mongoose.connection?.readyState === 1) {
    const safeDateMatch = buildSafeDateMatch(dateFilter);
    const hasDateRange = Object.keys(safeDateMatch).length > 0;
    const countStage = [{ $count: "count" }];

    const [
      candidateFacets,
      internshipProgram,
      corporateLaunchpad,
      careerGuidance,
    ] = await Promise.all([
      Candidate.aggregate([
        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            pipeline: [
              { $match: { isEmailVerified: true } },
              { $project: { _id: 1 } },
            ],
            as: "verifiedUser",
          },
        },
        { $match: { "verifiedUser.0": { $exists: true } } },
        { $project: { createdAt: 1, profileCompleted: 1 } },
        {
          $facet: {
            totalAccounts: hasDateRange ? [{ $match: safeDateMatch }, ...countStage] : countStage,
            accountsCreatedToday: [
              { $match: { createdAt: { $gte: todayStart, $lte: todayEnd } } },
              ...countStage,
            ],
            accountsCreatedThisMonth: [
              { $match: { createdAt: { $gte: monthStart, $lte: monthEnd } } },
              ...countStage,
            ],
            accountsCreatedThisYear: [
              { $match: { createdAt: { $gte: yearStart, $lte: yearEnd } } },
              ...countStage,
            ],
            completeProfile: [
              { $match: { ...safeDateMatch, profileCompleted: true } },
              ...countStage,
            ],
            incompleteProfile: [
              { $match: { ...safeDateMatch, profileCompleted: false } },
              ...countStage,
            ],
          },
        },
      ]),
      InternshipProgram.countDocuments(dateFilter),
      CorporateLaunchpad.countDocuments(dateFilter),
      CareerGuidance.countDocuments(dateFilter),
    ]);

    const facetRow = candidateFacets?.[0] || {};
    const readFacetCount = (key) => facetRow[key]?.[0]?.count || 0;
    const totalAccounts = readFacetCount("totalAccounts");
    const accountsCreatedToday = readFacetCount("accountsCreatedToday");

    return {
      totalAccounts,
      accountsCreatedToday,
      accountsCreatedThisMonth: readFacetCount("accountsCreatedThisMonth"),
      accountsCreatedThisYear: readFacetCount("accountsCreatedThisYear"),
      newCandidates: accountsCreatedToday,
      completeProfile: readFacetCount("completeProfile"),
      completedProfile: readFacetCount("completeProfile"),
      incompleteProfile: readFacetCount("incompleteProfile"),
      internshipProgram,
      corporateLaunchpad,
      careerGuidance,
    };
  }

  const verifiedUsers = await User.find({ isEmailVerified: true })
    .select("_id")
    .lean();
  const verifiedUserIds = (verifiedUsers || []).map((u) => u._id);
  const hasVerifiedUsers = verifiedUserIds.length > 0;
  const verifiedCandidateScope = { userId: { $in: verifiedUserIds } };

  const [
    totalAccounts,
    accountsCreatedToday,
    accountsCreatedThisMonth,
    accountsCreatedThisYear,
    completeProfile,
    incompleteProfile,
    internshipProgram,
    corporateLaunchpad,
    careerGuidance,
  ] = await Promise.all([
    hasVerifiedUsers
      ? Candidate.countDocuments({
          ...dateFilter,
          ...verifiedCandidateScope,
        })
      : 0,
    hasVerifiedUsers
      ? Candidate.countDocuments({
          ...verifiedCandidateScope,
          createdAt: { $gte: todayStart, $lte: todayEnd },
        })
      : 0,
    hasVerifiedUsers
      ? Candidate.countDocuments({
          ...verifiedCandidateScope,
          createdAt: { $gte: monthStart, $lte: monthEnd },
        })
      : 0,
    hasVerifiedUsers
      ? Candidate.countDocuments({
          ...verifiedCandidateScope,
          createdAt: { $gte: yearStart, $lte: yearEnd },
        })
      : 0,
    hasVerifiedUsers
      ? Candidate.countDocuments({
          ...dateFilter,
          ...verifiedCandidateScope,
          profileCompleted: true,
        })
      : 0,
    hasVerifiedUsers
      ? Candidate.countDocuments({
          ...dateFilter,
          ...verifiedCandidateScope,
          profileCompleted: false,
        })
      : 0,
    InternshipProgram.countDocuments(dateFilter),
    CorporateLaunchpad.countDocuments(dateFilter),
    CareerGuidance.countDocuments(dateFilter),
  ]);

  return {
    totalAccounts,
    accountsCreatedToday,
    accountsCreatedThisMonth,
    accountsCreatedThisYear,
    newCandidates: accountsCreatedToday, // backwards compatibility
    completeProfile,
    completedProfile: completeProfile, // alias
    incompleteProfile,
    internshipProgram,
    corporateLaunchpad,
    careerGuidance,
  };
};

const buildSafeDateMatch = (dateFilter = {}) => {
  const createdAt = dateFilter?.createdAt;
  if (!createdAt || typeof createdAt !== "object") return {};
  const range = {};
  if (createdAt.$gte instanceof Date && !Number.isNaN(createdAt.$gte.getTime())) {
    range.$gte = createdAt.$gte;
  }
  if (createdAt.$lte instanceof Date && !Number.isNaN(createdAt.$lte.getTime())) {
    range.$lte = createdAt.$lte;
  }
  return Object.keys(range).length > 0 ? { createdAt: range } : {};
};

const ANALYTICS_TIMEZONE = "Asia/Kolkata";

const buildAnalyticsLookingForExpr = () => ({
  $let: {
    vars: {
      joinedTypes: {
        $trim: {
          input: {
            $reduce: {
              input: {
                $cond: [
                  { $isArray: "$preferences.preferredJobTypes" },
                  "$preferences.preferredJobTypes",
                  {
                    $cond: [
                      {
                        $in: [
                          { $type: "$preferences.preferredJobTypes" },
                          ["missing", "null"],
                        ],
                      },
                      [],
                      ["$preferences.preferredJobTypes"],
                    ],
                  },
                ],
              },
              initialValue: "",
              in: {
                $concat: [
                  "$$value",
                  " ",
                  {
                    $toLower: {
                      $trim: {
                        input: {
                          $cond: [
                            { $in: [{ $type: "$$this" }, ["missing", "null"]] },
                            "",
                            { $toString: "$$this" },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },
      fallbackText: {
        $toLower: firstNonEmptyExpr(
          ["$opportunities", "$preferredProfile", "$whichRoleLookingFor"],
          "",
        ),
      },
    },
    in: {
      $let: {
        vars: {
          combined: {
            $cond: [
              { $ne: ["$$joinedTypes", ""] },
              "$$joinedTypes",
              "$$fallbackText",
            ],
          },
        },
        in: {
          $cond: [
            { $eq: ["$$combined", ""] },
            "Not Specified",
            {
              $let: {
                vars: {
                  hasBothWord: {
                    $regexMatch: { input: "$$combined", regex: "both|\\+" },
                  },
                  hasIntern: {
                    $regexMatch: { input: "$$combined", regex: "intern" },
                  },
                  hasJob: {
                    $regexMatch: {
                      input: "$$combined",
                      regex: "(job|full[-\\s]?time|fresher|experienced)",
                    },
                  },
                },
                in: {
                  $switch: {
                    branches: [
                      {
                        case: {
                          $or: [
                            "$$hasBothWord",
                            { $and: ["$$hasIntern", "$$hasJob"] },
                          ],
                        },
                        then: "Both",
                      },
                      {
                        case: "$$hasIntern",
                        then: "Internship",
                      },
                      {
                        case: "$$hasJob",
                        then: "Job",
                      },
                    ],
                    default: "Other",
                  },
                },
              },
            },
          ],
        },
      },
    },
  },
});

/* STUDENT ANALYTICS (BATCH AGGREGATION FOR INTERACTIVE DASHBOARD) */
const getStudentAnalytics = async (dateFilter = {}) => {
  const safeDateFilter = buildSafeDateMatch(dateFilter);

  const pipeline = [
    ...(Object.keys(safeDateFilter).length > 0 ? [{ $match: safeDateFilter }] : []),
    {
      $lookup: {
        from: "users",
        localField: "userId",
        foreignField: "_id",
        as: "user",
      },
    },
    {
      $unwind: "$user",
    },
    {
      $match: {
        "user.isEmailVerified": true,
      },
    },
    {
      $addFields: {
        analyticsCurrentState: firstNonEmptyExpr(
          ["$personal.currentAddress.state", "$currentState"],
          "Not Specified",
        ),
        analyticsBirthplaceState: firstNonEmptyExpr(
          [
            "$personal.permanentAddress.address.state",
            "$birthplaceState",
            "$personal.currentAddress.state",
          ],
          "Not Specified",
        ),
        analyticsCollegeState: firstNonEmptyExpr(
          [
            "$academics.higherEducation.collegeState",
            "$collegeState",
            "$academics.higherEducation.collegeLocation",
          ],
          "Not Specified",
        ),
        analyticsAcademicYear: firstNonEmptyExpr(
          ["$academics.higherEducation.currentAcademicYear"],
          "Not Specified",
        ),
        analyticsPassingYear: firstNonEmptyExpr(
          ["$academics.higherEducation.passingYear"],
          "Not Specified",
        ),
        analyticsLookingFor: buildAnalyticsLookingForExpr(),
      },
    },
    {
      $facet: {
        registrationsByMonth: [
          { $match: { createdAt: { $type: "date" } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$createdAt",
                  timezone: ANALYTICS_TIMEZONE,
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: -1 } },
          { $limit: 12 },
          { $sort: { _id: 1 } },
        ],
        registrationsByDay: [
          { $match: { createdAt: { $type: "date" } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: ANALYTICS_TIMEZONE,
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: -1 } },
          { $limit: 31 },
          { $sort: { _id: 1 } },
        ],
        degreeDistribution: [
          {
            $group: {
              _id: { $ifNull: ["$academics.higherEducation.degree", "Other"] },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 8 },
        ],
        stateDistribution: [
          {
            $group: {
              _id: "$analyticsCurrentState",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 8 },
        ],
        birthplaceStateDistribution: [
          {
            $group: {
              _id: "$analyticsBirthplaceState",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 8 },
        ],
        collegeStateDistribution: [
          {
            $group: {
              _id: "$analyticsCollegeState",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 8 },
        ],
        academicYearDistribution: [
          {
            $group: {
              _id: "$analyticsAcademicYear",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
        ],
        passingYearDistribution: [
          {
            $group: {
              _id: "$analyticsPassingYear",
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        openToWorkBreakdown: [
          {
            $group: {
              _id: { $eq: [{ $ifNull: ["$preferences.openToWork", true] }, true] },
              count: { $sum: 1 },
            },
          },
        ],
        lookingForDistribution: [
          {
            $group: {
              _id: "$analyticsLookingFor",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
        ],
        profileCompletion: [
          {
            $group: {
              _id: { $ifNull: ["$profileCompleted", false] },
              count: { $sum: 1 },
            },
          },
        ],
        experienceBreakdown: [
          {
            $group: {
              _id: {
                $or: [
                  { $eq: ["$experience.hasExperience", true] },
                  { $eq: ["$experience.hasFullTimeExperience", true] },
                  { $eq: ["$experience.hasInternshipExperience", true] },
                  {
                    $gt: [
                      { $size: { $ifNull: ["$experience.fullTimeExperiences", []] } },
                      0,
                    ],
                  },
                  {
                    $gt: [
                      { $size: { $ifNull: ["$experience.internshipExperiences", []] } },
                      0,
                    ],
                  },
                  {
                    $let: {
                      vars: {
                        expText: {
                          $toLower: {
                            $trim: {
                              input: {
                                $toString: {
                                  $ifNull: [
                                    "$experience.workExperienceType",
                                    {
                                      $ifNull: [
                                        "$experience.candidateType",
                                        {
                                          $ifNull: [
                                            "$experience.workingExperience",
                                            {
                                              $ifNull: [
                                                "$experience.totalExperience",
                                                { $ifNull: ["$totalExp", ""] },
                                              ],
                                            },
                                          ],
                                        },
                                      ],
                                    },
                                  ],
                                },
                              },
                            },
                          },
                        },
                      },
                      in: {
                        $not: [
                          {
                            $in: [
                              "$$expText",
                              [
                                "",
                                "fresher",
                                "student",
                                "college student",
                                "0-1 yrs",
                                "0-1 yr",
                                "0 yrs",
                                "0 yr",
                                "none",
                                "no",
                              ],
                            ],
                          },
                        ],
                      },
                    },
                  },
                ],
              },
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ];

  const [facetResult] = await Candidate.aggregate(pipeline);

  return {
    registrationsByMonth: facetResult?.registrationsByMonth || [],
    registrationsByDay: facetResult?.registrationsByDay || [],
    degreeDistribution: facetResult?.degreeDistribution || [],
    stateDistribution: facetResult?.stateDistribution || [],
    birthplaceStateDistribution: facetResult?.birthplaceStateDistribution || [],
    collegeStateDistribution: facetResult?.collegeStateDistribution || [],
    academicYearDistribution: facetResult?.academicYearDistribution || [],
    passingYearDistribution: facetResult?.passingYearDistribution || [],
    openToWorkBreakdown: facetResult?.openToWorkBreakdown || [],
    lookingForDistribution: facetResult?.lookingForDistribution || [],
    profileCompletion: facetResult?.profileCompletion || [],
    experienceBreakdown: facetResult?.experienceBreakdown || [],
  };
};

const escapeSearchTerm = (term) =>
  escapeRegexSearchTerm(term);

const buildSearchConditions = (search) => {
  if (!search || String(search).trim() === "") return [];

  const rawSearch = String(search).trim();
  const escaped = escapeSearchTerm(rawSearch);
  const words = escaped.split(/\s+/).filter(Boolean);

  const getFieldConditions = (term) => [
    { fullName: { $regex: term, $options: "i" } },
    { firstName: { $regex: term, $options: "i" } },
    { lastName: { $regex: term, $options: "i" } },
    { email: { $regex: term, $options: "i" } },
    { "personal.email": { $regex: term, $options: "i" } },
    { userEmail: { $regex: term, $options: "i" } },
    { "user.email": { $regex: term, $options: "i" } },
    { uniqueId: { $regex: term, $options: "i" } },
    { computedUniqueId: { $regex: term, $options: "i" } },
    { "personal.contactNumber": { $regex: term, $options: "i" } },
    { "academics.higherEducation.collegeName": { $regex: term, $options: "i" } },
    { "personal.currentAddress.city": { $regex: term, $options: "i" } },
    { "personal.currentAddress.state": { $regex: term, $options: "i" } },
    { "academics.higherEducation.degree": { $regex: term, $options: "i" } },
  ];

  if (words.length > 1) {
    return [
      {
        $or: [
          ...getFieldConditions(escaped),
          {
            $and: words.map((w) => ({
              $or: getFieldConditions(w),
            })),
          },
        ],
      },
    ];
  }

  return [{ $or: getFieldConditions(escaped) }];
};

const trimmedStringExpr = (fieldPath) => ({
  $trim: {
    input: {
      $cond: [
        { $in: [{ $type: fieldPath }, ["missing", "null"]] },
        "",
        { $toString: fieldPath },
      ],
    },
  },
});

/**
 * Resolves the first non-empty trimmed string across ordered field paths,
 * treating missing, null, and whitespace-only strings as empty.
 */
const firstNonEmptyExpr = (fieldPaths, fallbackValue = "") =>
  fieldPaths.reduceRight(
    (fallbackExpr, path) => ({
      $let: {
        vars: { candidateVal: trimmedStringExpr(path) },
        in: {
          $cond: [
            { $ne: ["$$candidateVal", ""] },
            "$$candidateVal",
            fallbackExpr,
          ],
        },
      },
    }),
    fallbackValue,
  );

const withNaFallback = (fieldPath) => ({
  $cond: [{ $ne: [fieldPath, ""] }, fieldPath, "N/A"],
});

const exactInsensitiveRegex = (value) => ({
  $regex: `^${escapeSearchTerm(String(value).trim())}$`,
  $options: "i",
});

const parseLoginDateBoundary = (value, isEnd = false) => {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}${isEnd ? "T23:59:59.999Z" : "T00:00:00.000Z"}`);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const buildLastLoginConditions = ({
  lastLoginStartDate,
  lastLoginEndDate,
  recentLogin,
  now = new Date(),
} = {}) => {
  const conditions = [];
  const loginRange = {};

  const start = parseLoginDateBoundary(lastLoginStartDate, false);
  if (start) {
    loginRange.$gte = start;
  }

  const end = parseLoginDateBoundary(lastLoginEndDate, true);
  if (end) {
    loginRange.$lte = end;
  }

  if (recentLogin !== undefined && recentLogin !== null && recentLogin !== "") {
    const normalized = String(recentLogin).trim().toLowerCase();
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const istStartOfDayUtc = (dayOffset = 0) =>
      new Date(
        Date.UTC(
          istNow.getUTCFullYear(),
          istNow.getUTCMonth(),
          istNow.getUTCDate() + dayOffset,
          0,
          0,
          0,
          0,
        ) - IST_OFFSET_MS,
      );

    if (["never", "none", "false", "no", "unlogged"].includes(normalized)) {
      conditions.push({
        $or: [
          { "user.lastLogin": null },
          { "user.lastLogin": { $exists: false } },
        ],
      });
    } else if (["any", "logged_in", "logged-in"].includes(normalized)) {
      conditions.push({ "user.lastLogin": { $type: "date" } });
    } else if (normalized === "today") {
      const cutoff = istStartOfDayUtc(0);
      if (!loginRange.$gte || cutoff > loginRange.$gte) loginRange.$gte = cutoff;
    } else if (normalized === "yesterday") {
      const yStart = istStartOfDayUtc(-1);
      const yEnd = new Date(istStartOfDayUtc(0).getTime() - 1);
      if (!loginRange.$gte || yStart > loginRange.$gte) loginRange.$gte = yStart;
      if (!loginRange.$lte || yEnd < loginRange.$lte) loginRange.$lte = yEnd;
    } else {
      const presetDays = {
        "24h": 1,
        "1d": 1,
        "1_day": 1,
        last_24_hours: 1,
        "7d": 7,
        "7days": 7,
        last_7_days: 7,
        "7_days": 7,
        week: 7,
        this_week: 7,
        "14d": 14,
        "14days": 14,
        last_14_days: 14,
        "14_days": 14,
        "30d": 30,
        "30days": 30,
        last_30_days: 30,
        "30_days": 30,
        month: 30,
        this_month: 30,
        true: 30,
        yes: 30,
        recent: 30,
        "60d": 60,
        "90d": 90,
      };
      const days =
        presetDays[normalized] ??
        (/^\d+$/.test(normalized) ? Number(normalized) : null);

      if (days && Number.isFinite(days) && days > 0) {
        const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        if (!loginRange.$gte || cutoff > loginRange.$gte) {
          loginRange.$gte = cutoff;
        }
      }
    }
  }

  if (Object.keys(loginRange).length > 0) {
    conditions.push({ "user.lastLogin": loginRange });
  }

  return conditions;
};

const buildDemographicConditions = ({ gender, passingYear, currentState, birthplaceState, collegeState, degree }) => {
  const conditions = [];

  if (gender) {
    conditions.push({
      $or: [
        { "personal.gender": exactInsensitiveRegex(gender) },
        { gender: exactInsensitiveRegex(gender) },
      ],
    });
  }

  if (passingYear !== undefined && passingYear !== null && passingYear !== "") {
    const yr = Number(passingYear);
    const yrMatch = Number.isInteger(yr) ? [yr, String(yr)] : [passingYear];
    conditions.push({
      $or: [
        { "academics.higherEducation.passingYear": { $in: yrMatch } },
        { passingYear: { $in: yrMatch } },
      ],
    });
  }

  if (currentState && String(currentState).trim()) {
    conditions.push({
      resolvedCurrentState: exactInsensitiveRegex(currentState),
    });
  }

  if (birthplaceState && String(birthplaceState).trim()) {
    conditions.push({
      resolvedBirthplaceState: exactInsensitiveRegex(birthplaceState),
    });
  }

  if (collegeState && String(collegeState).trim()) {
    conditions.push({
      resolvedCollegeState: exactInsensitiveRegex(collegeState),
    });
  }

  if (degree) {
    let rawDegree = String(degree);
    while (rawDegree.endsWith(".")) {
      rawDegree = rawDegree.slice(0, -1);
    }
    const degreePattern = escapeSearchTerm(rawDegree);
    conditions.push({
      $or: [
        { "academics.higherEducation.degree": { $regex: degreePattern, $options: "i" } },
        { degree: { $regex: degreePattern, $options: "i" } },
        { course: { $regex: degreePattern, $options: "i" } },
      ],
    });
  }

  return conditions;
};

const buildPercentageCondition = (fieldPrefix, value) => {
  if (!value) return null;
  if (value === "Above 60%") {
    return {
      $or: [
        { [`academics.schoolEducation.${fieldPrefix}.percentageRange`]: "Above 60%" },
        { [`academics.schoolEducation.${fieldPrefix}.percentage`]: { $gte: 60 } },
        { [`${fieldPrefix}Percentage`]: "Above 60%" },
      ],
    };
  }
  if (value === "Below 60%") {
    return {
      $or: [
        { [`academics.schoolEducation.${fieldPrefix}.percentageRange`]: "Below 60%" },
        { [`academics.schoolEducation.${fieldPrefix}.percentage`]: { $lt: 60 } },
        { [`${fieldPrefix}Percentage`]: "Below 60%" },
      ],
    };
  }
  return { [`academics.schoolEducation.${fieldPrefix}.percentageRange`]: value };
};

const buildAcademicConditions = ({ tenthPercentage, twelfthPercentage }) => {
  const conditions = [];
  const tenth = buildPercentageCondition("tenth", tenthPercentage);
  if (tenth) conditions.push(tenth);
  const twelfth = buildPercentageCondition("twelfthOrDiploma", twelfthPercentage);
  if (twelfth) conditions.push(twelfth);
  return conditions;
};

const WORK_EXPERIENCE_CATEGORY_MAP = new Map([
  ["student", "Student"],
  ["college student", "Student"],
  ["fresher", "Fresher"],
  ["experienced", "Experienced"],
]);

// Literal Unicode dashes (not \uXXXX escapes) because MongoDB PCRE2 rejects \u escapes in $regex
const EXP_DASH_PATTERN = "(?:[-\u2012-\u2015\u2212]|\\bto\\b)";
const EXP_UNIT_PATTERN = "(?:yrs?|years?)";

const normalizeExpFilterKey = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*\+\s*/g, "+")
    .replace(/\s*(?:years?|yrs?)$/i, "")
    .replace(/\s+/g, " ")
    .trim();

// Matches both onboarding labels (e.g. "1–2 Years") and legacy/short labels (e.g. "1-2 yrs", "1.5 years", "2 years", "6 months")
const DURATION_BUCKET_REGEX_MAP = new Map([
  [
    "0-1",
    new RegExp(
      `^(?:0\\s*${EXP_DASH_PATTERN}\\s*1(?:\\s*${EXP_UNIT_PATTERN})?|0(?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|1(?:\\.0+)?\\s*${EXP_UNIT_PATTERN}|<\\s*1\\s*${EXP_UNIT_PATTERN}|less\\s+than\\s+1\\s*${EXP_UNIT_PATTERN}|(?:[1-9]|1[0-2])\\s*months?)$`,
      "i",
    ),
  ],
  [
    "1-2",
    new RegExp(
      `^(?:1\\s*${EXP_DASH_PATTERN}\\s*2(?:\\s*${EXP_UNIT_PATTERN})?|1(?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|2(?:\\.0+)?\\s*${EXP_UNIT_PATTERN}|(?:1[2-9]|2[0-4])\\s*months?)$`,
      "i",
    ),
  ],
  [
    "2-3",
    new RegExp(
      `^(?:2\\s*${EXP_DASH_PATTERN}\\s*3(?:\\s*${EXP_UNIT_PATTERN})?|2(?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|3(?:\\.0+)?\\s*${EXP_UNIT_PATTERN}|(?:2[4-9]|3[0-6])\\s*months?)$`,
      "i",
    ),
  ],
  [
    "3-5",
    new RegExp(
      `^(?:(?:3|4)\\s*${EXP_DASH_PATTERN}\\s*(?:4|5)(?:\\s*${EXP_UNIT_PATTERN})?|(?:3|4)(?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|5(?:\\.0+)?\\s*${EXP_UNIT_PATTERN}|(?:3[6-9]|[45]\\d|60)\\s*months?)$`,
      "i",
    ),
  ],
  [
    "5-10",
    new RegExp(
      `^(?:[5-9]\\s*${EXP_DASH_PATTERN}\\s*(?:[6-9]|10)(?:\\s*${EXP_UNIT_PATTERN})?|[5-9](?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|10(?:\\.0+)?\\s*${EXP_UNIT_PATTERN}|(?:6\\d|[7-9]\\d|1[01]\\d|120)\\s*months?)$`,
      "i",
    ),
  ],
  [
    "10+",
    new RegExp(
      `^(?:[1-9]\\d+(?:\\.\\d+)?\\+?(?:\\s*${EXP_UNIT_PATTERN})?|[1-9]\\d+\\s*${EXP_DASH_PATTERN}\\s*\\d+(?:\\s*${EXP_UNIT_PATTERN})?|(?:1[2-9]\\d|[2-9]\\d{2,}|[1-9]\\d{3,})\\+?\\s*months?)$`,
      "i",
    ),
  ],
  [
    "1+",
    new RegExp(
      `^(?:[1-9]\\d*\\+(?:\\s*${EXP_UNIT_PATTERN})?|[1-9]\\d*\\s*${EXP_DASH_PATTERN}\\s*\\d+(?:\\s*${EXP_UNIT_PATTERN})?|[1-9]\\d*(?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|(?:1[2-9]|[2-9]\\d|[1-9]\\d{2,})\\+?\\s*months?)$`,
      "i",
    ),
  ],
  [
    "3+",
    new RegExp(
      `^(?:(?:[3-9]|[1-9]\\d+)\\+(?:\\s*${EXP_UNIT_PATTERN})?|(?:[3-9]|[1-9]\\d+)\\s*${EXP_DASH_PATTERN}\\s*\\d+(?:\\s*${EXP_UNIT_PATTERN})?|(?:[3-9]|[1-9]\\d+)(?:\\.\\d+)?\\s*${EXP_UNIT_PATTERN}|(?:3[6-9]|[4-9]\\d|[1-9]\\d{2,})\\+?\\s*months?)$`,
      "i",
    ),
  ],
]);

const buildTotalExpCondition = (totalExp) => {
  if (totalExp === undefined || totalExp === "" || totalExp === null) return null;

  const rawExp = String(totalExp).trim();
  if (!rawExp) return null;
  const expStr = rawExp.toLowerCase();

  const category = WORK_EXPERIENCE_CATEGORY_MAP.get(expStr);
  if (category) {
    return { resolvedWorkExperienceType: category };
  }

  if (totalExp === true || expStr === "true" || expStr === "yes") {
    return {
      $or: [
        {
          computedTotalExp: {
            $not: {
              $regex: new RegExp(
                `^(?:0\\s*${EXP_DASH_PATTERN}\\s*1\\s*${EXP_UNIT_PATTERN}|0\\s*${EXP_UNIT_PATTERN}|fresher|college\\s*student|student|none|no)?$`,
                "i",
              ),
            },
          },
        },
        { "experience.hasFullTimeExperience": true },
        { "experience.hasInternshipExperience": true },
        { "experience.hasExperience": true },
      ],
    };
  }

  if (totalExp === false || expStr === "false" || expStr === "no") {
    return {
      computedTotalExp: {
        $regex: new RegExp(
          `^(?:0\\s*${EXP_DASH_PATTERN}\\s*1\\s*${EXP_UNIT_PATTERN}|0\\s*${EXP_UNIT_PATTERN}|fresher|none|no)?$`,
          "i",
        ),
      },
    };
  }

  const bucketKey = normalizeExpFilterKey(rawExp);
  const bucketRegex = DURATION_BUCKET_REGEX_MAP.get(bucketKey);
  if (bucketRegex) {
    return { computedTotalExp: { $regex: bucketRegex } };
  }

  const fallbackPattern = escapeSearchTerm(rawExp)
    .replace(/\s*[\u2012\u2013\u2014\u2015\u2212-]\s*/g, `\\s*${EXP_DASH_PATTERN}\\s*`)
    .replace(/\s*(?:years?|yrs?)$/i, `\\s*${EXP_UNIT_PATTERN}`)
    .replace(/\s+/g, "\\s+");

  return {
    computedTotalExp: {
      $regex: new RegExp(`^${fallbackPattern}$`, "i"),
    },
  };
};

const buildExperienceConditions = ({
  internshipExp,
  fullTimeExp,
  totalExp,
  openToWork,
}) => {
  const conditions = [];

  if (internshipExp !== undefined && internshipExp !== "" && internshipExp !== null) {
    const isYes = internshipExp === true || internshipExp === "true" || String(internshipExp).toLowerCase() === "yes";
    conditions.push(
      isYes
        ? {
            $or: [
              { "experience.hasInternshipExperience": true },
              { "experience.hasExperience": true },
              { internshipExp: "Yes" },
            ],
          }
        : {
            $and: [
              { "experience.hasInternshipExperience": { $ne: true } },
              { "experience.hasExperience": { $ne: true } },
            ],
          }
    );
  }

  if (fullTimeExp !== undefined && fullTimeExp !== "" && fullTimeExp !== null) {
    const isYes = fullTimeExp === true || fullTimeExp === "true" || String(fullTimeExp).toLowerCase() === "yes";
    conditions.push(
      isYes
        ? {
            $or: [
              { "experience.hasFullTimeExperience": true },
              { "experience.hasExperience": true },
              { fullTimeExp: "Yes" },
            ],
          }
        : {
            $and: [
              { "experience.hasFullTimeExperience": { $ne: true } },
              { "experience.hasExperience": { $ne: true } },
            ],
          }
    );
  }

  const totalExpCondition = buildTotalExpCondition(totalExp);
  if (totalExpCondition) {
    conditions.push(totalExpCondition);
  }

  if (openToWork !== undefined && openToWork !== "" && openToWork !== null) {
    const isOpen = openToWork === true || openToWork === "true" || String(openToWork).toLowerCase() === "yes";
    conditions.push(
      isOpen
        ? { $or: [{ "preferences.openToWork": true }, { "preferences.openToWork": { $exists: false } }] }
        : { "preferences.openToWork": false }
    );
  }

  return conditions;
};

const buildStatusConditions = (profileStatus, lookingFor) => {
  const conditions = [];

  if (profileStatus !== undefined && profileStatus !== null && profileStatus !== "") {
    const isComplete = profileStatus === true || profileStatus === "true" || String(profileStatus).toLowerCase() === "complete";
    conditions.push({ profileCompleted: isComplete });
  }

  const escapedLookingFor = escapeSearchTerm(lookingFor);
  if (escapedLookingFor) {
    conditions.push({
      $or: [
        { "preferences.preferredJobTypes": { $regex: escapedLookingFor, $options: "i" } },
        { opportunities: { $regex: escapedLookingFor, $options: "i" } },
        { preferredProfile: { $regex: escapedLookingFor, $options: "i" } },
      ],
    });
  }

  return conditions;
};

const STUDENT_PROJECTION = {
  _id: 0,
  candidateId: { $toString: "$_id" },
  id: { $toString: "$_id" },
  userId: { $toString: "$userId" },
  uniqueId: "$computedUniqueId",
  firstName: 1,
  lastName: 1,
  name: { $concat: ["$firstName", " ", "$lastName"] },
  email: "$user.email",
  isActive: { $ifNull: ["$user.isActive", true] },
  isBlocked: { $cond: [{ $eq: ["$user.isActive", false] }, true, false] },
  status: {
    $cond: {
      if: { $eq: ["$user.isActive", false] },
      then: "Blocked",
      else: {
        $cond: {
          if: { $eq: ["$profileCompleted", true] },
          then: "Complete Profile",
          else: "Incomplete Profile",
        },
      },
    },
  },
  gender: "$personal.gender",
  contactNumber: "$personal.contactNumber",
  mobileNo: { $ifNull: ["$personal.contactNumber", "N/A"] },
  tenthPercentage: "$academics.schoolEducation.tenth.percentageRange",
  twelfthPercentage: "$academics.schoolEducation.twelfthOrDiploma.percentageRange",
  currentState: withNaFallback("$resolvedCurrentState"),
  currentCity: { $ifNull: ["$personal.currentAddress.city", "N/A"] },
  birthplaceState: withNaFallback("$resolvedBirthplaceState"),
  birthplace: withNaFallback("$resolvedBirthplaceCity"),
  collegeState: withNaFallback("$resolvedCollegeState"),
  collegeLocation: "$academics.higherEducation.collegeLocation",
  course: "$academics.higherEducation.degree",
  degree: { $ifNull: ["$academics.higherEducation.degree", "N/A"] },
  college: "$academics.higherEducation.collegeName",
  collegeName: { $ifNull: ["$academics.higherEducation.collegeName", "N/A"] },
  currentAcademicYear: {
    $ifNull: ["$academics.higherEducation.currentAcademicYear", "N/A"],
  },
  passingYear: "$academics.higherEducation.passingYear",
  internshipExp: {
    $cond: [
      {
        $or: [
          { $eq: ["$experience.hasInternshipExperience", true] },
          { $eq: ["$experience.hasExperience", true] },
        ],
      },
      "Yes",
      "No",
    ],
  },
  fullTimeExp: {
    $cond: [
      {
        $or: [
          { $eq: ["$experience.hasFullTimeExperience", true] },
          { $eq: ["$experience.hasExperience", true] },
        ],
      },
      "Yes",
      "No",
    ],
  },
  totalExp: "$computedTotalExp",
  lookingFor: "$preferences.preferredJobTypes",
  preferredProfile: "$preferences.preferredJobTypes",
  preferredRoles: "$preferences.preferredRoles",
  preferredDomains: "$preferences.preferredDomains",
  whichRoleLookingFor: "$preferences.preferredJobTypes",
  opportunities: "$preferences.preferredJobTypes",
  workMode: "$preferences.workMode",
  branch: "$academics.higherEducation.branch",
  openToWork: { $ifNull: ["$preferences.openToWork", true] },
  profileCompleted: 1,
  profileCompletionPercentage: {
    $ifNull: [
      "$profileCompletionPercentage",
      { $cond: [{ $eq: ["$profileCompleted", true] }, 100, 0] },
    ],
  },
  lastLogin: "$user.lastLogin",
  lastActivityAt: {
    $max: ["$user.lastLogin", "$updatedAt", "$createdAt"],
  },
  createdAt: 1,
};

/* STUDENT PIPELINE */
const buildStudentPipeline = (filters = {}) => {
  const {
    dateFilter = {},
    search,
    gender,
    passingYear,
    lookingFor,
    profileStatus,
    program,
    currentState,
    birthplaceState,
    collegeState,
    degree,
    tenthPercentage,
    twelfthPercentage,
    totalExp,
    internshipExp,
    fullTimeExp,
    openToWork,
    lastLoginStartDate,
    lastLoginEndDate,
    recentLogin,
  } = filters;

  const pipeline = [];

  const safeDateMatch = buildSafeDateMatch(dateFilter);
  if (Object.keys(safeDateMatch).length > 0) {
    pipeline.push({ $match: safeDateMatch });
  }

  pipeline.push(
    {
      $lookup: {
        from: "users",
        localField: "userId",
        foreignField: "_id",
        as: "user",
      },
    },
    {
      $unwind: {
        path: "$user",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $match: {
        "user.isEmailVerified": true,
      },
    },
    {
      $addFields: {
        fullName: {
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
        userEmail: { $ifNull: ["$user.email", ""] },
        resolvedCurrentState: firstNonEmptyExpr(
          ["$personal.currentAddress.state", "$currentState"],
          "",
        ),
        resolvedBirthplaceState: firstNonEmptyExpr(
          [
            "$personal.permanentAddress.address.state",
            "$birthplaceState",
            "$personal.currentAddress.state",
          ],
          "",
        ),
        resolvedBirthplaceCity: firstNonEmptyExpr(
          ["$personal.permanentAddress.address.city", "$birthplace"],
          "",
        ),
        resolvedCollegeState: firstNonEmptyExpr(
          [
            "$academics.higherEducation.collegeState",
            "$collegeState",
            "$academics.higherEducation.collegeLocation",
          ],
          "",
        ),
        savedWorkExperienceRaw: firstNonEmptyExpr(
          [
            "$experience.workExperienceType",
            "$experience.candidateType",
            "$experience.workingExperience",
            "$experience.totalExperience",
            "$experience.experienceLevel",
            "$workingExperience",
          ],
          "",
        ),
        computedTotalExp: {
          $let: {
            vars: {
              explicitExp: firstNonEmptyExpr(
                [
                  "$experience.workingExperience",
                  "$experience.totalExperience",
                  "$experience.experienceLevel",
                  "$totalExp",
                  "$workingExperience",
                  "$totalExperience",
                ],
                "",
              ),
            },
            in: {
              $cond: [
                { $ne: ["$$explicitExp", ""] },
                "$$explicitExp",
                {
                  $cond: [
                    {
                      $or: [
                        { $eq: ["$experience.hasFullTimeExperience", true] },
                        { $eq: ["$experience.hasInternshipExperience", true] },
                        { $eq: ["$experience.hasExperience", true] },
                      ],
                    },
                    "1+ yrs",
                    "0-1 yrs",
                  ],
                },
              ],
            },
          },
        },
        computedUniqueId: {
          $cond: [
            { $ne: [{ $ifNull: ["$user.studentId", ""] }, ""] },
            "$user.studentId",
            {
              $ifNull: [
                "$uniqueId",
                {
                  $concat: [
                    "HS",
                    {
                      $toUpper: {
                        $substrCP: [
                          { $toString: { $ifNull: ["$userId", "$_id"] } },
                          18,
                          6,
                        ],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
    {
      // Separate $addFields stage because MongoDB cannot reference sibling fields
      // ($savedWorkExperienceRaw) defined in the same $addFields stage.
      $addFields: {
        resolvedWorkExperienceType: {
          $switch: {
            branches: [
              {
                case: { $eq: ["$savedWorkExperienceRaw", ""] },
                then: "",
              },
              {
                case: {
                  $in: [
                    { $toLower: "$savedWorkExperienceRaw" },
                    ["student", "college student"],
                  ],
                },
                then: "Student",
              },
              {
                case: {
                  $in: [
                    { $toLower: "$savedWorkExperienceRaw" },
                    ["fresher", "0 yrs", "0 yr", "0 years", "0 year", "none", "no"],
                  ],
                },
                then: "Fresher",
              },
            ],
            default: "Experienced",
          },
        },
      },
    }
  );

  const filterConditions = [
    ...buildSearchConditions(search),
    ...buildDemographicConditions({ gender, passingYear, currentState, birthplaceState, collegeState, degree }),
    ...buildAcademicConditions({ tenthPercentage, twelfthPercentage }),
    ...buildExperienceConditions({ internshipExp, fullTimeExp, totalExp, openToWork }),
    ...buildStatusConditions(profileStatus, lookingFor),
    ...buildLastLoginConditions({ lastLoginStartDate, lastLoginEndDate, recentLogin }),
  ];

  if (filterConditions.length > 0) {
    pipeline.push({
      $match: {
        $and: filterConditions,
      },
    });
  }

  const programCollectionMap = {
    internship: { from: InternshipProgram.collection.name, as: "internshipProgram" },
    corporate_launchpad: { from: CorporateLaunchpad.collection.name, as: "corporateLaunchpad" },
    career_guidance: { from: CareerGuidance.collection.name, as: "careerGuidance" },
  };

  const programLookup = programCollectionMap[program];

  // Join only the requested program collection to avoid 3 unused collection lookups per query.
  if (programLookup) {
    pipeline.push(
      {
        $lookup: {
          from: programLookup.from,
          localField: "_id",
          foreignField: "candidateId",
          as: programLookup.as,
        },
      },
      {
        $match: {
          $expr: {
            $gt: [{ $size: `${programLookup.as}` }, 0],
          },
        },
      }
    );
  }

  pipeline.push({ $project: STUDENT_PROJECTION });

  return pipeline;
};

/* STUDENT LIST */
const getStudents = async ({
  dateFilter,
  search,
  gender,
  passingYear,
  lookingFor,
  profileStatus,
  program,
  currentState,
  birthplaceState,
  collegeState,
  degree,
  tenthPercentage,
  twelfthPercentage,
  totalExp,
  internshipExp,
  fullTimeExp,
  openToWork,
  lastLoginStartDate,
  lastLoginEndDate,
  recentLogin,
  page = 1,
  limit = 10,
}) => {
  const skip = (page - 1) * limit;

  const pipeline = buildStudentPipeline({
    dateFilter,
    search,
    gender,
    passingYear,
    lookingFor,
    profileStatus,
    program,
    currentState,
    birthplaceState,
    collegeState,
    degree,
    tenthPercentage,
    twelfthPercentage,
    totalExp,
    internshipExp,
    fullTimeExp,
    openToWork,
    lastLoginStartDate,
    lastLoginEndDate,
    recentLogin,
  });

  pipeline.push({
    $facet: {
      students: [
        {
          $sort: {
            lastActivityAt: -1,
            createdAt: -1,
          },
        },
        {
          $skip: skip,
        },
        {
          $limit: limit,
        },
      ],

      total: [
        {
          $count: "count",
        },
      ],
    },
  });

  const [result] = await Candidate.aggregate(pipeline);

  const total = result?.total?.[0]?.count ?? 0;

  return {
    students: result?.students ?? [],
    total,
  };
};

/* STUDENT EXPORT */
const getStudentsForExport = async ({
  dateFilter,
  search,
  gender,
  passingYear,
  lookingFor,
  profileStatus,
  program,
  currentState,
  birthplaceState,
  collegeState,
  degree,
  tenthPercentage,
  twelfthPercentage,
  totalExp,
  internshipExp,
  fullTimeExp,
  openToWork,
  lastLoginStartDate,
  lastLoginEndDate,
  recentLogin,
}) => {
  const pipeline = buildStudentPipeline({
    dateFilter,
    search,
    gender,
    passingYear,
    lookingFor,
    profileStatus,
    program,
    currentState,
    birthplaceState,
    collegeState,
    degree,
    tenthPercentage,
    twelfthPercentage,
    totalExp,
    internshipExp,
    fullTimeExp,
    openToWork,
    lastLoginStartDate,
    lastLoginEndDate,
    recentLogin,
  });

  pipeline.push({
    $sort: {
      lastActivityAt: -1,
      createdAt: -1,
    },
  });

  return Candidate.aggregate(pipeline);
};

const findCareerGuidanceEnrollment = async (candidateId) => {
  return CareerGuidance.findOne({
    candidateId,
    paymentStatus: "SUCCESS",
  }).lean();
};

const findInternshipEnrollment = async (candidateId) => {
  return InternshipEnrollment.findOne({ candidateId })
    .populate({
      path: "applicationId",
      select: "internshipProgramSelection",
    })
    .lean();
};

const findLaunchpadEnrollment = async (candidateId) => {
  return LaunchpadEnrollment.findOne({ candidateId })
    .populate({
      path: "applicationId",
      select: "selectedProfile selectedCandidateType careerPreferences.preferredJobRole",
    })
    .lean();
};

export default {
  getAccountStats,
  getStudentAnalytics,
  getStudents,
  getStudentsForExport,
  escapeSearchTerm,
  buildSearchConditions,
  findCareerGuidanceEnrollment,
  findInternshipEnrollment,
  findLaunchpadEnrollment,
};
