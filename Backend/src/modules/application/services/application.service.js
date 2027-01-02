import mongoose from "mongoose";
import applicationRepository, {
  isManagedOpportunityDoc,
} from "../repositories/application.repository.js";
import Application, { Status } from "../models/application.model.js";
import {
  evaluatePremiumReapplyState,
  formatReapplyCooldownMessage,
  REAPPLY_COOLDOWN_ERROR_CODE,
} from "../utils/reapplyCooldown.util.js";
import PricingModel from "../../admin/content-management/models/pricing-model.model.js";
import { getEffectiveRecruiterPlan } from "../../recruiter/helper/recruiterPlan.helper.js";
import ApiError from "../../../utils/apiError.util.js";
import * as JobRepository from "../../job/repositories/job.repository.js";
import * as InternshipRepository from "../../internship/repositories/internship.repository.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import { createNotification } from "../../notification/services/notification.service.js";
import { NOTIFICATION_TYPES } from "../../notification/models/notification.model.js";
import candidateService from "../../candidate/services/candidate.service.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import User from "../../auth/models/user.model.js";
import managedPaymentService from "../../managed-payment/services/managed-payment.service.js";
import logger from "../../../config/logger.config.js";
import emailService from "../../../services/email.service.js";
import Job from "../../job/models/job.model.js";
import Internship from "../../internship/models/internship.model.js";
import applicationSubmittedTemplate from "../../../templates/emails/application-submitted.template.js";
import paymentRepository from "../../payment/repositories/payment.repository.js";
import { PAYMENT_MODULES } from "../../payment/models/payment.model.js";

const formatApplicationStatus = (value) => {
  if (!value) return "N/A";
  if (value === "ONHOLD") return "On Hold";
  return value
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
};

const sendApplicationStatusUpdateEmailSafely = async ({
  application,
  previousApplication,
}) => {
  try {
    const userId = application.candidateId?._id || application.candidateId;
    const [user, candidate] = await Promise.all([
      User.findById(userId).select("email"),
      findCandidateByUserId(userId),
    ]);

    if (!user?.email) {
      logger.warn("Skipped application status email: student email not found", {
        applicationId: String(application._id),
        userId: String(userId),
      });
      return;
    }

    const opportunity =
      previousApplication.jobId || previousApplication.internshipId;
    const company = opportunity?.companyId;
    const latestStatusChange =
      application.statusHistory?.[application.statusHistory.length - 1];

    await emailService.sendApplicationStatusUpdatedEmail({
      to: user.email,
      studentName: [candidate?.firstName, candidate?.lastName]
        .filter((part) => typeof part === "string" && part.trim())
        .map((part) => part.trim())
        .join(" "),
      opportunityTitle: opportunity?.title,
      companyName:
        company?.organizationName || company?.name || opportunity?.companyName,
      applicationId: application.applicationCode || String(application._id),
      previousStatus: formatApplicationStatus(previousApplication.status),
      newStatus: formatApplicationStatus(application.status),
      updatedOn: latestStatusChange?.changedAt || application.updatedAt,
    });
  } catch (error) {
    logger.error("Failed to send application status update email", {
      applicationId: String(application?._id || ""),
      message: error instanceof Error ? error.message : String(error),
    });
  }
};


async function resolveOpenOpportunity(data) {
  if (data.applicationType === "JOB") {
    const openJob = data.jobId
      ? await JobRepository.findPublicJobById(data.jobId)
      : null;
    const deadline = openJob?.applicationEndDate;
    const isPremiumOrManagedJob =
      Boolean(openJob?.isManaged) ||
      openJob?.postedByType === "MANAGED_BY_HIRESHALA" ||
      Boolean(openJob?.isPaid) ||
      String(openJob?.postingPlan || openJob?.plan || "").toUpperCase() === "PREMIUM";

    if (!openJob || (!isPremiumOrManagedJob && deadline && new Date(deadline).getTime() <= Date.now())) {
      throw new ApiError(
        400,
        "This job is not accepting applications.",
        "JOB_NOT_OPEN"
      );
    }
    return openJob;
  }

  if (data.applicationType === "INTERNSHIP") {
    const openInternship = data.internshipId
      ? await InternshipRepository.getPublicInternshipById(data.internshipId)
      : null;

    if (!openInternship) {
      throw new ApiError(
        400,
        "This internship is not accepting applications.",
        "INTERNSHIP_NOT_OPEN"
      );
    }
    return openInternship;
  }

  return null;
}

async function assertFreeApplicationLimitNotReached(
  targetOpportunity,
  applicationType
) {
  const skipCheck =
    !targetOpportunity ||
    targetOpportunity.isPaid ||
    targetOpportunity.isManaged ||
    targetOpportunity.plan === "PREMIUM" ||
    targetOpportunity.postingPlan === "PREMIUM" ||
    !targetOpportunity.recruiterId;

  if (skipCheck) return;

  const [recruiterDoc, freePricing] = await Promise.all([
    Recruiter.findById(targetOpportunity.recruiterId)
      .select("isAdminManaged planConfig")
      .lean(),
    PricingModel.findOne({ key: "FREE_JOB_POST" }).lean(),
  ]);

  if (!recruiterDoc || recruiterDoc.isAdminManaged) return;

  const eff = getEffectiveRecruiterPlan(recruiterDoc, freePricing);
  if (eff.isUnlimitedApplications) return;

  // Fall back to global default cap if plan is Disabled/Expired so 0 is not treated as unlimited
  const appLimit =
    eff.applicationLimit > 0
      ? eff.applicationLimit
      : freePricing?.applicationsPerJob ?? 50;

  if (appLimit <= 0) return;

  const filter =
    applicationType === "JOB"
      ? { applicationType: "JOB", jobId: targetOpportunity._id }
      : { applicationType: "INTERNSHIP", internshipId: targetOpportunity._id };
  const existingAppCount = await Application.countDocuments(filter);
  if (existingAppCount >= appLimit) {
    throw new ApiError(
      400,
      "Application limit reached for this opportunity.",
      "APPLICATION_LIMIT_REACHED"
    );
  }
}

function normalizeResumeData(data, candidateProfile) {
  const resumeData =
    data.resume ||
    (data.resumeUrl ? { url: data.resumeUrl } : null) ||
    candidateProfile?.resume ||
    null;

  if (typeof resumeData === "string") {
    return {
      url: resumeData.trim(),
      fileName: "Resume Link",
      fileType: "link",
    };
  }

  if (
    resumeData &&
    typeof resumeData === "object" &&
    (resumeData.url || resumeData.secureUrl)
  ) {
    const validUrl = (resumeData.url || resumeData.secureUrl).trim();
    return {
      ...resumeData,
      url: validUrl,
      fileName: resumeData.fileName || "Resume Link",
      fileType: resumeData.fileType || "link",
    };
  }

  return resumeData;
}

const sendApplicationConfirmationEmail = async ({
  candidateId,
  candidateProfile,
  application,
  applicationType,
  targetOpportunity,
  afterDate = null,
}) => {
  try {
    const user = await User.findById(candidateId).select("email");
    if (!user?.email) {
      logger.warn("Skipped application confirmation email: candidate email not found", {
        candidateId: String(candidateId),
      });
      return;
    }

    const isPremiumOpportunity =
      String(targetOpportunity?.postedByType || "").toUpperCase() ===
      "MANAGED_BY_HIRESHALA";
    const opportunityType = isPremiumOpportunity
      ? "Premium Opportunity"
      : applicationType === "INTERNSHIP"
        ? "Internship"
        : "Job";
    const companyName =
      targetOpportunity?.companyId?.organizationName ||
      targetOpportunity?.companyId?.name ||
      "";
    let premiumPayment = null;
    if (isPremiumOpportunity) {
      const paymentQuery = {
        userId: candidateId,
        moduleType:
          applicationType === "JOB"
            ? PAYMENT_MODULES.JOB
            : PAYMENT_MODULES.INTERNSHIP,
        referenceId: targetOpportunity._id,
      };
      if (afterDate) {
        paymentQuery.afterDate = afterDate;
      }
      premiumPayment = await paymentRepository.findSuccessfulPayment(paymentQuery);
    }
    const template = applicationSubmittedTemplate({
      studentName: [candidateProfile.firstName, candidateProfile.lastName]
        .filter(Boolean)
        .join(" "),
      opportunityTitle: targetOpportunity?.title,
      companyName,
      opportunityType,
      applicationCode: application.applicationCode,
      isPremiumOpportunity,
      premiumPayment,
      jobId: String(targetOpportunity?._id || ""),
    });

    await emailService.sendMail({
      to: user.email,
      ...template,
    });
  } catch (error) {
    logger.error("Failed to send application confirmation email", {
      candidateId: String(candidateId),
      applicationId: String(application?._id),
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

/** Tells the recruiter in their portal that someone applied. Never fails the application. */
const notifyRecruiterOfApplication = async ({ application, targetOpportunity, data }) => {
  try {
    const isInternship = data.applicationType === "INTERNSHIP";
    const opportunityId =
      targetOpportunity?._id || (isInternship ? data.internshipId : data.jobId);

    // Public internships leave the recruiter out, so read the owner from the post itself.
    const post = targetOpportunity?.recruiterId
      ? targetOpportunity
      : await (isInternship ? Internship : Job)
          .findById(opportunityId)
          .select("recruiterId title")
          .lean();
    const recruiterId = post?.recruiterId?._id || post?.recruiterId;
    if (!recruiterId) return;

    const recruiter = await Recruiter.findById(recruiterId).select("userId").lean();
    if (!recruiter?.userId) return;

    const label = isInternship ? "internship" : "job";
    const title = String(post.title || `Untitled ${label}`).trim();
    await createNotification({
      recipient: recruiter.userId,
      title: "New candidate applied",
      message: `A new candidate applied to ${title}`.slice(0, 500),
      type: NOTIFICATION_TYPES.NEW_CANDIDATE_APPLIED,
      metadata: {
        applicationId: application._id,
        applicationType: data.applicationType,
        opportunityId: String(opportunityId),
      },
    });
  } catch (error) {
    logger.warn("Failed to notify recruiter about a new application", {
      message: error.message,
    });
  }
};

// Create Application
const applyForOpportunity = async (
  candidateId,
  data
) => {

  const candidateProfile = await findCandidateByUserId(candidateId);
  if (!candidateProfile) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const completionPercentage = candidateProfile.profileCompletionPercentage ?? 0;
  if (completionPercentage < 80) {
    throw new ApiError(
      400,
      `Your profile completion is ${completionPercentage}%. You need at least 80% profile completion to apply for jobs and internships. Please complete your profile first.`
    );
  }

  const targetOpportunity = await resolveOpenOpportunity(data);
  await assertFreeApplicationLimitNotReached(
    targetOpportunity,
    data.applicationType
  );

  const existing = await applicationRepository.findExistingApplication({
    candidateId,
    applicationType: data.applicationType,
    jobId: data.jobId,
    internshipId: data.internshipId,
  });

  const isManaged = isManagedOpportunityDoc(targetOpportunity);
  const isExistingRejected =
    isManaged &&
    Boolean(existing) &&
    String(existing.status || "").trim().toUpperCase() === "REJECTED";
  const cooldownConfig = isExistingRejected
    ? await managedPaymentService.getReapplyCooldownConfig()
    : null;
  const reapplyState =
    isManaged && existing
      ? evaluatePremiumReapplyState(existing, new Date(), cooldownConfig)
      : null;

  if (existing && (!isManaged || !reapplyState?.isRejected)) {
    throw new ApiError(400, "Already applied for this opportunity");
  }

  if (reapplyState?.isRejected && reapplyState.inCooldown) {
    throw new ApiError(
      400,
      formatReapplyCooldownMessage(reapplyState),
      REAPPLY_COOLDOWN_ERROR_CODE
    );
  }

  // Managed (premium) opportunities need a verified application fee payment first
  await managedPaymentService.assertPaymentCompleted({
    userId: candidateId,
    applicationType: data.applicationType,
    jobId: data.jobId,
    internshipId: data.internshipId,
    ...(reapplyState?.isRejected ? { afterDate: reapplyState.rejectedAt } : {}),
  });

  const resumeData = normalizeResumeData(data, candidateProfile);
  const jobTitle = targetOpportunity?.title || null;
  const companyCandidates = [
    targetOpportunity?.companyId?.organizationName,
    targetOpportunity?.companyName,
    targetOpportunity?.recruiterId?.companyName,
  ].filter((name) => typeof name === "string" && name.trim());
  const companyName =
    companyCandidates.find((name) => {
      const normalized = name.trim().toLowerCase();
      return normalized !== "hireshala" && normalized !== "hireshala partner";
    }) ||
    companyCandidates[0] ||
    null;

  const applicationPayload = {
    candidateId,
    ...data,
    ...(jobTitle ? { jobTitle } : {}),
    ...(companyName ? { companyName } : {}),
    ...(resumeData
      ? { resume: resumeData, resumeId: resumeData.url || resumeData._id || resumeData }
      : {}),
  };

  const application = reapplyState?.isRejected
    ? await applicationRepository.reactivateRejectedApplication(
        existing._id,
        applicationPayload
      )
    : await applicationRepository.createApplication(applicationPayload);

  // Keep the internship's applicant counter in step (a failed counter must not fail the apply).
  if (
    !reapplyState?.isRejected &&
    application.applicationType === "INTERNSHIP" &&
    application.internshipId
  ) {
    try {
      await InternshipRepository.incrementApplicationCount(application.internshipId);
    } catch (error) {
      logger.warn("Failed to increment internship application count", {
        message: error.message,
      });
    }
  }

  // If candidate profile does not have a resume URL yet, sync it
  if (resumeData?.url && (!candidateProfile?.resume || !candidateProfile?.resume?.url)) {
    try {
      await candidateService.updateCandidateResume(candidateId, resumeData.url);
    } catch (error) {
      logger.warn("Failed to sync candidate resume after application", {
        message: error.message,
      });
    }
  }

  try {
    await createNotification({
      recipient: candidateId,
      title: "Application Submitted",
      message: `Your ${application.applicationType.toLowerCase()} application has been submitted successfully.`,
      type: NOTIFICATION_TYPES.APPLICATION_SUBMITTED,
      metadata: { applicationId: application._id, applicationType: application.applicationType },
    });
  } catch (error) {
    logger.warn("Failed to notify candidate after application", {
      message: error.message,
    });
  }

  await sendApplicationConfirmationEmail({
    candidateId,
    candidateProfile,
    application,
    applicationType: data.applicationType,
    targetOpportunity,
    afterDate: reapplyState?.isRejected ? reapplyState.rejectedAt : null,
  });

  void notifyRecruiterOfApplication({ application, targetOpportunity, data });

  return application;

};




// Get Applications
const getApplications = async (
  candidateId,
  type,
  page,
  limit
) => {


  return await applicationRepository
    .getCandidateApplications(

      candidateId,

      type,

      page,

      limit

    );

};




// Get Details
const getApplicationDetails = async (
  applicationId
) => {


  return await applicationRepository
    .getApplicationById(

      applicationId

    );

};




// Summary
const getApplicationSummary = async (
  candidateId
) => {


  return await applicationRepository
    .getApplicationSummary(
      candidateId
    );

};

// Helper: Resolve recruiter document id from either userId or recruiterId
const resolveRecruiterDocId = async (recruiterIdOrUserId) => {
  if (!recruiterIdOrUserId) return null;
  const recruiter = await Recruiter.findOne({
    $or: [
      { userId: recruiterIdOrUserId },
      { _id: mongoose.Types.ObjectId.isValid(recruiterIdOrUserId) ? recruiterIdOrUserId : null },
    ],
  }).select("_id");
  return recruiter ? recruiter._id : recruiterIdOrUserId;
};

const resolveRecruiterOpportunityIds = async (recruiterIdOrUserId) => {
  const recruiterDocId = await resolveRecruiterDocId(recruiterIdOrUserId);
  const [jobIds, internshipIds] = await Promise.all([
    JobRepository.getRecruiterJobIds(recruiterDocId),
    InternshipRepository.getRecruiterInternshipIds(recruiterDocId),
  ]);
  return { recruiterDocId, jobIds, internshipIds };
};

const buildRecruiterStatsResponse = (statsMap = {}, opportunityTitle = null) => {
  const totalApplicant = Object.values(statsMap).reduce((total, count) => total + count, 0);
  const pendingInterview =
    (statsMap[Status.APPLIED] || 0) +
    (statsMap[Status.UNDER_REVIEW] || 0) +
    (statsMap[Status.INTERVIEW_SCHEDULED] || 0);

  return {
    totalApplicant,
    totalApplications: totalApplicant,
    total: totalApplicant,
    newApplicant: statsMap[Status.APPLIED] || 0,
    applied: statsMap[Status.APPLIED] || 0,
    pendingInterview,
    shortlisted: statsMap[Status.SHORTLISTED] || 0,
    notShortlisted: statsMap[Status.NOT_SHORTLISTED] || 0,
    interview: statsMap[Status.INTERVIEW_SCHEDULED] || 0,
    selected:
      (statsMap[Status.SELECTED] || 0) +
      (statsMap[Status.ACCEPTED] || 0) +
      (statsMap[Status.JOINING_PENDING] || 0) +
      (statsMap[Status.OFFER_ACCEPTED] || 0) +
      (statsMap[Status.JOINED] || 0),
    accepted: (statsMap[Status.ACCEPTED] || 0) + (statsMap[Status.SELECTED] || 0),
    rejected: statsMap[Status.REJECTED] || 0,
    ...(opportunityTitle ? { opportunityTitle } : {}),
  };
};

// --------------------------------------------------- //
//         Recruiter Application Stats                 //
// --------------------------------------------------- //
const getRecruiterApplicationStats = async (recruiterIdOrUserId, filters = {}) => {
  const {
    recruiterDocId,
    jobIds: allJobIds,
    internshipIds: allInternshipIds,
  } = await resolveRecruiterOpportunityIds(recruiterIdOrUserId);

  let jobIds = allJobIds;
  let internshipIds = allInternshipIds;

  const { jobId, internshipId, applicationType } = filters || {};
  const targetPostId = jobId || internshipId;
  const normalizedType = applicationType ? String(applicationType).toUpperCase() : "";

  if (normalizedType === "JOB") {
    internshipIds = [];
  } else if (normalizedType === "INTERNSHIP") {
    jobIds = [];
  }

  let opportunityTitle = null;
  if (targetPostId) {
    const targetStr = String(targetPostId);
    jobIds = jobIds.filter((id) => String(id) === targetStr);
    internshipIds = internshipIds.filter((id) => String(id) === targetStr);

    if (jobIds.length > 0 && typeof JobRepository.getRecruiterJobTitleById === "function") {
      opportunityTitle = await JobRepository.getRecruiterJobTitleById(recruiterDocId, jobIds[0]);
    } else if (
      internshipIds.length > 0 &&
      typeof InternshipRepository.getRecruiterInternshipTitleById === "function"
    ) {
      opportunityTitle = await InternshipRepository.getRecruiterInternshipTitleById(
        recruiterDocId,
        internshipIds[0]
      );
    }
  }

  if (jobIds.length === 0 && internshipIds.length === 0) {
    return buildRecruiterStatsResponse({}, opportunityTitle);
  }

  const stats = await applicationRepository.getRecruiterApplicationStats(jobIds, internshipIds);
  const statsMap = {};
  stats.forEach((stat) => {
    statsMap[stat._id] = stat.count;
  });

  return buildRecruiterStatsResponse(statsMap, opportunityTitle);
};


// --------------------------------------------------- //
//         Recruiter Applications                      //
// --------------------------------------------------- //
const getRecruiterJobApplications = async (arg1, arg2, arg3, arg4) => {
    let recruiterIdOrUserId, type, page, limit, status, search, jobId;
    if (typeof arg1 === "object" && !mongoose.Types.ObjectId.isValid(arg1)) {
      ({ recruiterId: recruiterIdOrUserId, applicationType: type, page = 1, limit = 10, status, search, jobId } = arg1);
    } else {
      recruiterIdOrUserId = arg1;
      type = arg2;
      page = arg3 || 1;
      limit = arg4 || 10;
    }

    const { jobIds, internshipIds } = await resolveRecruiterOpportunityIds(recruiterIdOrUserId);
    return applicationRepository.getRecruiterApplications({
      jobIds,
      internshipIds,
      applicationType: type?.toUpperCase(),
      page,
      limit,
      status,
      search,
      jobId,
    });
}


// --------------------------------------------------- //
//        Candidate Profile                            //
// --------------------------------------------------- //
const getCandidateProfile = async (applicationId, recruiterId) => {
    await applicationRepository.verifyRecruiterOwnership(applicationId, recruiterId);
    return await applicationRepository.getCandidateProfile(applicationId);
};


//--------------------------------------------------- //
//               update status of application         //
//--------------------------------------------------- //
const updateApplicationStatus = async (
  applicationId,
  recruiterId,
  status,
  note,
  joiningDate,
  workMode,
) => {
    const isOwner = await applicationRepository.verifyRecruiterOwnership(applicationId, recruiterId);

 
    if (!isOwner) {
        throw new ApiError(403, "You are not authorized to update this application");
    }

    const validStatuses = Object.values(Status);

    if (!validStatuses.includes(status)) {
        throw new ApiError(400, "Invalid status value");
    }

    const previousApplication =
      await applicationRepository.getApplicationById(applicationId);
    if (!previousApplication) {
        throw new ApiError(404, "Application not found");
    }

    const NOT_SHORTLISTED_ALLOWED_FROM = new Set([
      Status.APPLIED,
      Status.UNDER_REVIEW,
      Status.ONHOLD,
    ]);
    if (
      status === Status.NOT_SHORTLISTED &&
      !NOT_SHORTLISTED_ALLOWED_FROM.has(previousApplication.status)
    ) {
        throw new ApiError(
          400,
          "Cannot mark as Not Shortlisted once application has moved past screening",
          "INVALID_STATUS_TRANSITION",
        );
    }
    const application = await applicationRepository.updateApplicationStatus(
      applicationId,
      status,
      note,
      joiningDate,
      workMode,
    );
    if (previousApplication?.status !== application.status) {
      await sendApplicationStatusUpdateEmailSafely({
        application,
        previousApplication,
      });
    }

    const notification = {
      [Status.SHORTLISTED]: {
        title: "Application Shortlisted",
        message: "Congratulations! Your application has been shortlisted.",
        type: NOTIFICATION_TYPES.APPLICATION_SHORTLISTED,
      },
      [Status.INTERVIEW_SCHEDULED]: {
        title: "Interview Scheduled",
        message: "Your application has progressed to the interview stage.",
        type: NOTIFICATION_TYPES.INTERVIEW_SCHEDULED,
      },
    }[status];

    if (notification) {
      await createNotification({
        recipient: application.candidateId,
        ...notification,
        metadata: { applicationId: application._id, applicationType: application.applicationType },
      });
    }

    return application;
}

const getCandidateIdByApplicationId = async (applicationId) => {
    const application = await applicationRepository.getApplicationById(applicationId);

    if (!application) {
        throw new ApiError(404, "Application not found");
    }

    return application.candidateId;
}



export default {

  applyForOpportunity,

  getApplications,

  getApplicationDetails,

  getApplicationSummary,

  getRecruiterJobApplications,

  getRecruiterApplicationStats,

  updateApplicationStatus,

  getCandidateProfile,
};
