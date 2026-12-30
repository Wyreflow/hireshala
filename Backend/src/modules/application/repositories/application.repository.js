import mongoose from "mongoose";
import Application, { Status } from "../models/application.model.js";
import Job from "../../job/models/job.model.js";
import Internship from "../../internship/models/internship.model.js";
import { generateApplicationCode } from "../utils/applicationCode.util.js";
import Candidate from "../../candidate/models/candidate.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import ApiError from "../../../utils/apiError.util.js";
import { escapeSearchTerm } from "../../../utils/regex.util.js";
import { detectOwnershipViolation } from "../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

/**
 * Determine whether a Job or Internship document is a HireShala-managed
 * (Premium Opportunity) listing.
 */
export const isManagedOpportunityDoc = (doc) => {
  if (!doc || typeof doc !== "object") return false;
  const postedByType = String(doc.postedByType || "").trim().toUpperCase();
  if (doc.isManaged === true || postedByType.includes("MANAGED")) {
    return true;
  }
  if (postedByType === "POSTED_DIRECTLY_BY_COMPANY") {
    return false;
  }
  return String(doc.badge || "").toLowerCase().includes("managed");
};

const isManagedApplicationDoc = (app) => {
  if (!app || typeof app !== "object") return false;
  const type = String(app.applicationType || "").trim().toUpperCase();
  if (app.isManaged === true || type === "MANAGED_HIRING") return true;
  const opp =
    type === "JOB"
      ? app.job || app.jobId
      : type === "INTERNSHIP"
        ? app.internship || app.internshipId
        : app.job || app.jobId || app.internship || app.internshipId;
  return isManagedOpportunityDoc(opp);
};

// Create Application
const createApplication = async (data) => {
  const applicationCode = await generateApplicationCode(
    data.appliedAt || new Date(),
  );

  return await Application.create({
    ...data,
    applicationCode,

    statusHistory: [
      {
        status: "APPLIED",
        changedAt: new Date(),
      },
    ],
  });
};

// Check duplicate application
const findExistingApplication = async ({
  candidateId,
  applicationType,
  jobId,
  internshipId,
}) => {
  const query = {
    candidateId,
    applicationType,
  };

  if (applicationType === "JOB") {
    query.jobId = jobId;
  }

  if (applicationType === "INTERNSHIP") {
    query.internshipId = internshipId;
  }

  return await Application.findOne(query).lean();
};

const isPlaceholderCompanyName = (name) => {
  const normalized = String(name || "").trim().toLowerCase();
  return !normalized || normalized === "hireshala" || normalized === "hireshala partner";
};

const pickCompanyName = (...candidates) => {
  let fallback = null;
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (!isPlaceholderCompanyName(trimmed)) return trimmed;
    if (!fallback) fallback = trimmed;
  }
  return fallback;
};

const enrichApplicationOpportunityStatus = (app) => {
  if (!app) return app;

  const target =
    app.applicationType === "JOB"
      ? app.jobId
      : app.applicationType === "INTERNSHIP"
        ? app.internshipId
        : app.jobId || app.internshipId || null;

  const isPopulatedObject =
    Boolean(target) && typeof target === "object" && !(target instanceof mongoose.Types.ObjectId);
  const isTargetDeleted = isPopulatedObject
    ? target.status === "DELETED" || target.isDeleted === true
    : target == null;

  const opportunityStatus = isTargetDeleted
    ? "DELETED"
    : (isPopulatedObject ? target.status : null) || null;
  const jobTitle = (isPopulatedObject ? target.title : null) || app.jobTitle || null;
  const companyName = isPopulatedObject
    ? pickCompanyName(
        target.companyId?.organizationName,
        target.companyName,
        target.recruiterId?.companyName,
        target.recruiterId?.organizationName,
        app.companyName,
      )
    : pickCompanyName(app.companyName);

  return {
    ...app,
    isOpportunityDeleted: Boolean(isTargetDeleted),
    opportunityStatus,
    jobTitle,
    companyName,
  };
};

// Get Candidate Applications
const getCandidateApplications = async (
  candidateId,
  applicationType,
  page = 1,
  limit = 10,
) => {
  const filter = {
    candidateId,
  };

  if (applicationType) {
    filter.applicationType = applicationType.toUpperCase();
  }

  const skip = (page - 1) * limit;

  const [applications, total, candidateProfile] = await Promise.all([
    Application.find(filter)
      .sort({
        createdAt: -1,
      })
      .skip(skip)
      .limit(limit)
      .populate("candidateId", "firstName lastName email profilePicture")
      .populate({
        path: "jobId",
        select: "title companyName location package companyId recruiterId isManaged postedByType badge employmentType status applicationEndDate isDeleted deletedAt deletedByRole",
        populate: [
          {
            path: "companyId",
            select: "organizationName logo",
          },
          {
            path: "recruiterId",
            select: "firstName lastName companyName",
          },
        ],
      })
      .populate({
        path: "internshipId",
        select: "title companyName location stipend companyId recruiterId isManaged postedByType badge internshipType status applicationDeadline isActive isDeleted deletedAt deletedByRole",
        populate: [
          {
            path: "companyId",
            select: "organizationName logo",
          },
          {
            path: "recruiterId",
            select: "firstName lastName companyName",
          },
        ],
      })
      .lean(),
    Application.countDocuments(filter),
    Candidate.findOne({ userId: candidateId }).select("resume").lean(),
  ]);

  const defaultResume = candidateProfile?.resume || null;

  const formattedApplications = applications.map((app) => {
    const resumeObj = app.resume || defaultResume;
    return enrichApplicationOpportunityStatus({
      ...app,
      isManaged: isManagedApplicationDoc(app),
      resume: app.resume || resumeObj,
      resumeId: app.resumeId || resumeObj,
    });
  });

  return {
    applications: formattedApplications,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};



// Get Application Details
const getApplicationById = async (applicationId) => {
  const application = await Application.findOne({
    _id: applicationId
  })
    .populate({
      path: "jobId",
      select: "title companyName companyId recruiterId location package stipend isManaged postedByType badge employmentType aboutTheRole roleResponsibilities requirements preferredQualifications status applicationEndDate isDeleted deletedAt deletedByRole",
      populate: [
        { path: "companyId", select: "organizationName logo" },
        { path: "recruiterId", select: "firstName lastName companyName" },
      ],
    })
    .populate({
      path: "internshipId",
      select: "title companyName companyId recruiterId location stipend isManaged postedByType badge internshipType aboutRole rolesAndResponsibilities requirements preferredQualification status applicationDeadline isActive isDeleted deletedAt deletedByRole",
      populate: [
        { path: "companyId", select: "organizationName logo" },
        { path: "recruiterId", select: "firstName lastName companyName" },
      ],
    })
    .lean();

  return enrichApplicationOpportunityStatus(application);
};

export const buildApplicationSummaryPipeline = (candidateId) => [
  {
    $match: {
      candidateId: new mongoose.Types.ObjectId(candidateId),
    },
  },
  {
    $lookup: {
      from: Job.collection.name,
      let: { jobId: "$jobId" },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $ne: ["$$jobId", null] },
                { $eq: ["$_id", "$$jobId"] },
              ],
            },
          },
        },
        { $project: { isManaged: 1, postedByType: 1, badge: 1 } },
      ],
      as: "jobDoc",
    },
  },
  {
    $lookup: {
      from: Internship.collection.name,
      let: { internshipId: "$internshipId" },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $ne: ["$$internshipId", null] },
                { $eq: ["$_id", "$$internshipId"] },
              ],
            },
          },
        },
        { $project: { isManaged: 1, postedByType: 1, badge: 1 } },
      ],
      as: "internshipDoc",
    },
  },
  {
    $project: {
      applicationType: 1,
      job: { $arrayElemAt: ["$jobDoc", 0] },
      internship: { $arrayElemAt: ["$internshipDoc", 0] },
    },
  },
];

export const summarizeCandidateApplications = (rows = []) => {
  const summary = {
    totalApplications: 0,
    jobApplications: 0,
    internshipApplications: 0,
    managedHiringApplications: 0,
  };

  for (const row of rows || []) {
    if (!row || typeof row !== "object") continue;
    if ("totalApplications" in row && "managedHiringApplications" in row) {
      summary.totalApplications += Number(row.totalApplications) || 0;
      summary.jobApplications += Number(row.jobApplications) || 0;
      summary.internshipApplications += Number(row.internshipApplications) || 0;
      summary.managedHiringApplications += Number(row.managedHiringApplications) || 0;
      continue;
    }
    if ("count" in row && "_id" in row && !("applicationType" in row)) {
      const count = Number(row.count) || 0;
      const groupType = String(row._id || "").trim().toUpperCase();
      summary.totalApplications += count;
      if (groupType === "JOB") summary.jobApplications += count;
      else if (groupType === "INTERNSHIP") summary.internshipApplications += count;
      else if (groupType === "MANAGED_HIRING" || groupType === "MANAGED") {
        summary.managedHiringApplications += count;
      }
      continue;
    }

    const type = String(row.applicationType || "").trim().toUpperCase();
    summary.totalApplications += 1;

    if (isManagedApplicationDoc(row)) {
      summary.managedHiringApplications += 1;
    } else if (type === "JOB" || (!type && Boolean(row.job || row.jobId))) {
      summary.jobApplications += 1;
    } else if (type === "INTERNSHIP" || (!type && Boolean(row.internship || row.internshipId))) {
      summary.internshipApplications += 1;
    }
  }

  return summary;
};

// Application Summary
const getApplicationSummary = async (candidateId) => {
  if (!candidateId || !mongoose.Types.ObjectId.isValid(candidateId)) {
    return {
      totalApplications: 0,
      jobApplications: 0,
      internshipApplications: 0,
      managedHiringApplications: 0,
    };
  }

  const rows = await Application.aggregate(
    buildApplicationSummaryPipeline(candidateId),
  );

  return summarizeCandidateApplications(rows);
};



// --------------------------------------------------- //
//         Recruiter Application Stats                 //
// --------------------------------------------------- //
export const getRecruiterApplicationStats = async (jobIds = [], internshipIds = []) => {
    const ownership = [
      ...(jobIds.length ? [{ jobId: { $in: jobIds } }] : []),
      ...(internshipIds.length ? [{ internshipId: { $in: internshipIds } }] : []),
    ];
    if (!ownership.length) return [];

    const stats =  await Application.aggregate([
        {
            $match: {
                $or: ownership,
            },
        },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 },
            },
        },
    ]);


    return stats ;
}


// ---------------------------------------------------- //
//         Recruiter Job Applications                   //
// ---------------------------------------------------- //
const getRecruiterApplications = async ({
  jobIds = [],
  internshipIds = [],
  applicationType,
  page = 1,
  limit = 10,
  status,
  search,
  jobId,
}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const escapeRegex = (value) => escapeSearchTerm(value);

  const ownership = [];

  if ((!applicationType || applicationType === "JOB") && jobIds.length) {
    ownership.push({
      jobId: { $in: jobIds },
      applicationType: "JOB",
    });
  }

  if (
    (!applicationType || applicationType === "INTERNSHIP") &&
    internshipIds.length
  ) {
    ownership.push({
      internshipId: { $in: internshipIds },
      applicationType: "INTERNSHIP",
    });
  }

  const queryConditions = [];
  if (ownership.length) {
    queryConditions.push({ $or: ownership });
  } else {
    queryConditions.push({ _id: null });
  }

  if (jobId) {
    if (mongoose.Types.ObjectId.isValid(jobId)) {
      const objId = new mongoose.Types.ObjectId(jobId);
      queryConditions.push({
        $or: [{ jobId: objId }, { internshipId: objId }],
      });
    } else {
      queryConditions.push({ _id: null });
    }
  }

  if (status && status !== "ALL") {
    const s = status.toUpperCase();
    if (s === "ACCEPTED" || s === "SELECTED") {
      queryConditions.push({
        status: {
          $in: [
            "ACCEPTED",
            "SELECTED",
            "JOINING_PENDING",
            "OFFER_ACCEPTED",
            "JOINED",
          ],
        },
      });
    } else if (s === "PENDING_INTERVIEW") {
      queryConditions.push({
        status: {
          $in: [
            Status.APPLIED,
            Status.UNDER_REVIEW,
            Status.INTERVIEW_SCHEDULED,
          ],
        },
      });
    } else {
      queryConditions.push({ status: s });
    }
  }

  if (search && search.trim()) {
    const s = search.trim();
    const escapedSearch = escapeRegex(s);
    const matchingCandidates = await Candidate.find({
      $or: [
        { firstName: { $regex: escapedSearch, $options: "i" } },
        { lastName: { $regex: escapedSearch, $options: "i" } },
      ],
    }).select("userId").lean();

    const candidateUserIds = matchingCandidates.map((c) => c.userId).filter(Boolean);

    let matchingUserIds = [];
    try {
      const User = mongoose.model("User");
      const users = await User.find({
           email: { $regex: escapedSearch, $options: "i" },
      }).select("_id").lean();
      matchingUserIds = users.map((u) => u._id);
    } catch {}

    const allUserIds = Array.from(new Set([
      ...candidateUserIds.map((id) => id.toString()),
      ...matchingUserIds.map((id) => id.toString()),
    ])).map((id) => new mongoose.Types.ObjectId(id));

    queryConditions.push({ candidateId: { $in: allUserIds } });
  }

  const query = queryConditions.length === 1 ? queryConditions[0] : { $and: queryConditions };
  const pageNumber = Math.max(Number(page) || 1, 1);
  const skip = (pageNumber - 1) * safeLimit;

  const [applications, total] = await Promise.all([
    Application.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("candidateId", "firstName lastName email profilePicture")
      .populate("jobId", "title department companyName location workMode package")
      .populate("internshipId", "title department companyName location workMode stipend internshipType")
      .lean(),
    Application.countDocuments(query),
  ]);

  const userIds = applications.map(a => a.candidateId?._id || a.candidateId).filter(Boolean);
  const candidateProfiles = await Candidate.find({ userId: { $in: userIds } })
    .select("userId resume firstName lastName personal academics experience preferences.skills")
    .lean();
  const candidateMap = {};
  candidateProfiles.forEach(c => {
    if (c.userId) candidateMap[c.userId.toString()] = c;
  });

  const formattedApplications = applications.map((app) => {
    const userIdStr = app.candidateId?._id ? app.candidateId._id.toString() : app.candidateId?.toString();
    const candidateProfile = userIdStr ? candidateMap[userIdStr] : null;
    const resumeObj = app.resume || (candidateProfile ? candidateProfile.resume : null);
    const candidatePhone =
      candidateProfile?.personal?.contactNumber ||
      candidateProfile?.personal?.whatsappNumber ||
      "";
    const candidateSkills = Array.isArray(candidateProfile?.preferences?.skills)
      ? candidateProfile.preferences.skills
      : Array.isArray(candidateProfile?.skills)
        ? candidateProfile.skills
        : [];

    const candidateObj = app.candidateId && typeof app.candidateId === "object" ? {
      ...app.candidateId,
      firstName: app.candidateId.firstName || candidateProfile?.firstName || "",
      lastName: app.candidateId.lastName || candidateProfile?.lastName || "",
      phone: candidatePhone,
      personal: candidateProfile?.personal || {},
      skills: candidateSkills,
      preferences: { skills: candidateSkills },
    } : {
      _id: app.candidateId,
      firstName: candidateProfile?.firstName || "",
      lastName: candidateProfile?.lastName || "",
      phone: candidatePhone,
      personal: candidateProfile?.personal || {},
      skills: candidateSkills,
      preferences: { skills: candidateSkills },
    };

    return {
      ...app,
      candidateId: candidateObj,
      resume: app.resume || resumeObj,
      resumeId: app.resumeId || resumeObj,
    };
  });

  return {
    applications: formattedApplications,
    pagination: {
      page: pageNumber,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
};

// --------------------------------------------------- //
//         Recruiter Internship Applications           //
// --------------------------------------------------- //

// --------------------------------------------------- //
//        Candidate Profile                            //
// --------------------------------------------------- //
const getCandidateProfile = async (applicationId) => {
  const data = await Application
    .findById(applicationId)
    .populate("candidateId", "firstName lastName email profilePicture")
    .populate("jobId", "title department companyName location workMode package")
    .populate("internshipId", "title department companyName location workMode stipend internshipType")
    .populate("resumeId", "url publicId")
    .lean();

  if (!data) {
    throw new ApiError(404, "Application not found");
  }

  let cand = null;
  if (data.candidateId?._id) {
    cand = await Candidate.findOne({ userId: data.candidateId._id })
      .select("userId firstName lastName personal academics experience preferences.skills resume")
      .lean();
  }

  const resObj = data.resume || data.resumeId || cand?.resume;
  const candName = cand ? `${cand.firstName || ''} ${cand.lastName || ''}`.trim() : '';
  const fallbackName = `${data.candidateId?.firstName || ''} ${data.candidateId?.lastName || ''}`.trim();
  const candidatePhone =
    cand?.personal?.contactNumber ||
    cand?.personal?.whatsappNumber ||
    cand?.personal?.phone ||
    cand?.personal?.mobile ||
    null;
  const candidateSkills = Array.isArray(cand?.preferences?.skills)
    ? cand.preferences.skills
    : Array.isArray(cand?.skills)
      ? cand.skills
      : [];

  return {
    ...data,
    candidate: {
      name: candName || fallbackName || "Candidate",
      firstName: cand?.firstName || data.candidateId?.firstName || "",
      lastName: cand?.lastName || data.candidateId?.lastName || "",
      email: data.candidateId?.email || null,
      phone: candidatePhone,
      personal: cand?.personal || null,
      academics: cand?.academics || [],
      experience: cand?.experience || [],
      skills: candidateSkills,
      preferences: { skills: candidateSkills },
    },
    resume: {
      url: typeof resObj === "object" ? resObj?.url || resObj?.secureUrl : (resObj || null),
      secureUrl: typeof resObj === "object" ? resObj?.url || resObj?.secureUrl : (resObj || null),
      publicId: typeof resObj === "object" ? resObj?.publicId : null,
      fileName: typeof resObj === "object" ? resObj?.fileName || "Resume Link" : "Resume Link",
    },
  };
};




//--------------------------------------------------- //
//        Recruiter Ownership Verification            //
//--------------------------------------------------- //
const verifyRecruiterOwnership = async (applicationId, recruiterIdOrUserId) => {
    const application = await Application.findById(applicationId)
      .populate("jobId", "recruiterId")
      .populate("internshipId", "recruiterId")
      .lean();

    if (!application) {
        throw new ApiError(404, "Application not found");
    }

    const recruiterDoc = await Recruiter.findOne({
      $or: [
        { userId: recruiterIdOrUserId },
        { _id: mongoose.Types.ObjectId.isValid(recruiterIdOrUserId) ? recruiterIdOrUserId : null },
      ],
    }).select("_id");

    const effectiveRecruiterId = recruiterDoc ? recruiterDoc._id.toString() : recruiterIdOrUserId.toString();
    const oppRecruiterId = application.jobId?.recruiterId?.toString() || application.internshipId?.recruiterId?.toString();

    if (!oppRecruiterId || oppRecruiterId !== effectiveRecruiterId) {
        dispatchPassiveTelemetry(
          () =>
            detectOwnershipViolation({
              user: { id: recruiterIdOrUserId, role: "recruiter" },
              resourceType: "APPLICATION",
              resourceId: application._id || applicationId,
              ownerExists: Boolean(oppRecruiterId),
              isCrossTenant: Boolean(oppRecruiterId),
              actorTenantId: effectiveRecruiterId,
              targetTenantId: oppRecruiterId,
              decisionSource: "application.repository.verifyRecruiterOwnership",
              reason: "APPLICATION_NOT_RECRUITER_OWNER",
            }),
          "application.repository.verifyRecruiterOwnership",
        );
        throw new ApiError(403, "Unauthorized: You do not own this application");
    }

    return true;
};


// --------------------------------------------------- //
//        Update Application Status                     //
// --------------------------------------------------- //
const updateApplicationStatus = async (
  applicationId,
  newStatus,
  note,
  joiningDate,
  workMode,
) => {
    const application = await Application.findById(applicationId);

    if (!application) {
        throw new ApiError(404, "Application not found");
    }

    // Update status and add to history

    application.status = newStatus;
    if (joiningDate) application.joiningDate = joiningDate;
    if (workMode) application.joiningWorkMode = workMode;
    application.statusHistory.push({
        status: newStatus,
        changedAt: new Date(),
        note: note || null,
    });

    await application.save();

    return application;
};

// --------------------------------------------------- //
//     Reactivate Rejected Premium Application         //
// --------------------------------------------------- //
const reactivateRejectedApplication = async (
  applicationId,
  {
    resume,
    resumeId,
    coverLetter,
    availability,
    expectedStipend,
    appliedAt,
  } = {},
) => {
  const application = await Application.findById(applicationId);

  if (!application) {
    throw new ApiError(404, "Application not found");
  }

  const now = appliedAt instanceof Date ? appliedAt : new Date();
  application.status = Status.APPLIED;
  application.appliedAt = now;
  application.joiningDate = null;
  application.joiningWorkMode = null;

  if (resume !== undefined) application.resume = resume;
  if (resumeId !== undefined) application.resumeId = resumeId;
  if (coverLetter !== undefined) application.coverLetter = coverLetter;
  if (availability !== undefined) application.availability = availability;
  if (expectedStipend !== undefined) application.expectedStipend = expectedStipend;

  application.statusHistory.push({
    status: Status.APPLIED,
    changedAt: now,
    note: "Candidate re-applied after cooldown",
  });

  await application.save();

  return application;
};


const SELECTED_STATUS_LIST = [
  Status.SELECTED,
  Status.ACCEPTED,
  Status.OFFER_ACCEPTED,
  Status.JOINING_PENDING,
  Status.JOINED,
];

const REJECTED_STATUS_LIST = [
  Status.REJECTED,
  Status.WITHDRAWN,
  Status.OFFER_DECLINED,
  Status.NOT_JOINED,
];

const getJobApplicationActivityStats = async (jobIds = []) => {
  if (!Array.isArray(jobIds) || jobIds.length === 0) return [];
  return await Application.aggregate([
    {
      $match: {
        jobId: {
          $in: jobIds,
        },
      },
    },
    {
      $group: {
        _id: "$jobId",
        totalApplications: { $sum: 1 },
        selected: {
          $sum: { $cond: [{ $in: ["$status", SELECTED_STATUS_LIST] }, 1, 0] },
        },
        rejected: {
          $sum: { $cond: [{ $in: ["$status", REJECTED_STATUS_LIST] }, 1, 0] },
        },
      },
    },
    {
      $project: {
        _id: 1,
        totalApplications: 1,
        selected: 1,
        rejected: 1,
        pendingInterview: {
          $subtract: ["$totalApplications", { $add: ["$selected", "$rejected"] }],
        },
      },
    },
  ]);
};

const countApplicationPerJobId = async (jobIds)=>{
  return await Application.aggregate([
    {
      $match : {
        jobId : {
          $in : jobIds
        }
      }
    },{
      $group : {
        _id : "$jobId",
        count : {
          $sum : 1
        }
      }
    }
  ])
}

const countApplicationPerInternshipId = async (internshipIds) => {
  return await Application.aggregate([
    {
      $match: {
        internshipId: {
          $in: internshipIds
        }
      }
    },
    {
      $group: {
        _id: "$internshipId",
        count: {
          $sum: 1
        }
      }
    }
  ])
}

export default {
  createApplication,

  findExistingApplication,

  reactivateRejectedApplication,

  getCandidateApplications,

  getApplicationSummary,

  getRecruiterApplicationStats, // done

  getCandidateProfile,

  getRecruiterApplications,

  updateApplicationStatus,

  getApplicationById,

  verifyRecruiterOwnership,

  countApplicationPerJobId,
  countApplicationPerInternshipId,
  getJobApplicationActivityStats,
};
