import mongoose from "mongoose";
import Candidate from "../../../candidate/models/candidate.model.js";
import InternshipProgram from "../../../premium/models/premiumApplication.model.js";
import CorporateLaunchpad from "../../../premium/models/corporateLaunchpadApplication.model.js";
import CareerGuidance from "../../../career-guidance/models/career-guidance.model.js";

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
    Candidate.countDocuments(dateFilter),
    Candidate.countDocuments({
      createdAt: { $gte: todayStart, $lte: todayEnd },
    }),
    Candidate.countDocuments({
      createdAt: { $gte: monthStart, $lte: monthEnd },
    }),
    Candidate.countDocuments({
      createdAt: { $gte: yearStart, $lte: yearEnd },
    }),
    Candidate.countDocuments({
      ...dateFilter,
      profileCompleted: true,
    }),
    Candidate.countDocuments({
      ...dateFilter,
      profileCompleted: false,
    }),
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

/* STUDENT ANALYTICS (BATCH AGGREGATION FOR INTERACTIVE DASHBOARD) */
const getStudentAnalytics = async (dateFilter = {}) => {
  const safeDateFilter = buildSafeDateMatch(dateFilter);

  const pipeline = [
    ...(Object.keys(safeDateFilter).length > 0 ? [{ $match: safeDateFilter }] : []),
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
              _id: { $ifNull: ["$personal.currentAddress.state", "Other"] },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 8 },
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
              _id: { $ifNull: ["$experience.hasExperience", false] },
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
    profileCompletion: facetResult?.profileCompletion || [],
    experienceBreakdown: facetResult?.experienceBreakdown || [],
  };
};

const escapeSearchTerm = (term) =>
  String(term).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

const buildDemographicConditions = ({ gender, passingYear, currentState, birthplaceState, collegeState, degree }) => {
  const conditions = [];

  if (gender) {
    conditions.push({
      $or: [
        { "personal.gender": { $regex: `^${gender}$`, $options: "i" } },
        { gender: { $regex: `^${gender}$`, $options: "i" } },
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

  if (currentState) {
    conditions.push({
      $or: [
        { "personal.currentAddress.state": { $regex: currentState, $options: "i" } },
        { currentState: { $regex: currentState, $options: "i" } },
      ],
    });
  }

  if (birthplaceState) {
    conditions.push({
      $or: [
        { "personal.permanentAddress.address.state": { $regex: birthplaceState, $options: "i" } },
        { "personal.currentAddress.state": { $regex: birthplaceState, $options: "i" } },
        { birthplaceState: { $regex: birthplaceState, $options: "i" } },
      ],
    });
  }

  if (collegeState) {
    conditions.push({
      $or: [
        { "academics.higherEducation.collegeState": { $regex: collegeState, $options: "i" } },
        { "academics.higherEducation.collegeLocation": { $regex: collegeState, $options: "i" } },
        { collegeState: { $regex: collegeState, $options: "i" } },
      ],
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

const buildExperienceConditions = ({ internshipExp, fullTimeExp, totalExp, openToWork }) => {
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

  if (totalExp !== undefined && totalExp !== "" && totalExp !== null) {
    const expStr = String(totalExp).toLowerCase();
    const hasExp = totalExp === true || totalExp === "true" || expStr.includes("1+") || expStr.includes("1-2") || expStr.includes("2-3") || expStr.includes("3+") || expStr === "yes";
    conditions.push(
      hasExp
        ? {
            $or: [
              { "experience.hasFullTimeExperience": true },
              { "experience.hasInternshipExperience": true },
              { "experience.hasExperience": true },
            ],
          }
        : {
            $and: [
              { "experience.hasFullTimeExperience": { $ne: true } },
              { "experience.hasInternshipExperience": { $ne: true } },
              { "experience.hasExperience": { $ne: true } },
            ],
          }
    );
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

  if (lookingFor) {
    conditions.push({
      $or: [
        { "preferences.preferredJobTypes": { $regex: lookingFor, $options: "i" } },
        { opportunities: { $regex: lookingFor, $options: "i" } },
        { preferredProfile: { $regex: lookingFor, $options: "i" } },
      ],
    });
  }

  return conditions;
};

const RECENT_LOGIN_WINDOW_MS = new Map([
  ["1d", 24 * 60 * 60 * 1000],
  ["2d", 2 * 24 * 60 * 60 * 1000],
  ["3d", 3 * 24 * 60 * 60 * 1000],
  ["7d", 7 * 24 * 60 * 60 * 1000],
  ["15d", 15 * 24 * 60 * 60 * 1000],
  ["30d", 30 * 24 * 60 * 60 * 1000],
]);

const buildRecentLoginConditions = (recentLogin, now = new Date()) => {
  if (!recentLogin) return [];
  const normalized = String(recentLogin).trim().toLowerCase();

  if (normalized === "never") {
    return [
      {
        $or: [
          { "user.lastLogin": null },
          { "user.lastLogin": { $exists: false } },
        ],
      },
    ];
  }

  const windowMs = RECENT_LOGIN_WINDOW_MS.get(normalized);
  if (!windowMs) return [];

  const nowDate = now instanceof Date ? now : new Date(now);
  const cutoff = new Date(nowDate.getTime() - windowMs);
  return [
    {
      "user.lastLogin": {
        $gte: cutoff,
        $lte: nowDate,
      },
    },
  ];
};

const buildLastLoginRangeConditions = (lastLoginStartDate, lastLoginEndDate) => {
  const range = {};
  if (lastLoginStartDate instanceof Date && !Number.isNaN(lastLoginStartDate.getTime())) {
    range.$gte = lastLoginStartDate;
  }
  if (lastLoginEndDate instanceof Date && !Number.isNaN(lastLoginEndDate.getTime())) {
    range.$lte = lastLoginEndDate;
  }
  if (Object.keys(range).length === 0) return [];
  return [{ "user.lastLogin": range }];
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
  currentState: { $ifNull: ["$personal.currentAddress.state", "N/A"] },
  currentCity: { $ifNull: ["$personal.currentAddress.city", "N/A"] },
  birthplaceState: {
    $ifNull: [
      "$personal.permanentAddress.address.state",
      { $ifNull: ["$personal.currentAddress.state", "N/A"] },
    ],
  },
  birthplace: "$personal.currentAddress.city",
  collegeState: {
    $ifNull: [
      "$academics.higherEducation.collegeState",
      { $ifNull: ["$academics.higherEducation.collegeLocation", "N/A"] },
    ],
  },
  collegeLocation: "$academics.higherEducation.collegeLocation",
  course: "$academics.higherEducation.degree",
  degree: { $ifNull: ["$academics.higherEducation.degree", "N/A"] },
  college: "$academics.higherEducation.collegeName",
  collegeName: { $ifNull: ["$academics.higherEducation.collegeName", "N/A"] },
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
  totalExp: {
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
    recentLogin,
    lastLoginStartDate,
    lastLoginEndDate,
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
    }
  );

  const filterConditions = [
    ...buildSearchConditions(search),
    ...buildDemographicConditions({ gender, passingYear, currentState, birthplaceState, collegeState, degree }),
    ...buildAcademicConditions({ tenthPercentage, twelfthPercentage }),
    ...buildExperienceConditions({ internshipExp, fullTimeExp, totalExp, openToWork }),
    ...buildStatusConditions(profileStatus, lookingFor),
    ...buildRecentLoginConditions(recentLogin),
    ...buildLastLoginRangeConditions(lastLoginStartDate, lastLoginEndDate),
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
  recentLogin,
  lastLoginStartDate,
  lastLoginEndDate,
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
    recentLogin,
    lastLoginStartDate,
    lastLoginEndDate,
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
  recentLogin,
  lastLoginStartDate,
  lastLoginEndDate,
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
    recentLogin,
    lastLoginStartDate,
    lastLoginEndDate,
  });

  pipeline.push({
    $sort: {
      lastActivityAt: -1,
      createdAt: -1,
    },
  });

  return Candidate.aggregate(pipeline);
};

export default {
  getAccountStats,
  getStudentAnalytics,
  getStudents,
  getStudentsForExport,
  escapeSearchTerm,
  buildSearchConditions,
};
