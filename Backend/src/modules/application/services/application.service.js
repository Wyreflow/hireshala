import mongoose from "mongoose";
import applicationRepository 
from "../repositories/application.repository.js";
import Application, { Status } from "../models/application.model.js";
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
import applicationSubmittedTemplate from "../../../templates/emails/application-submitted.template.js";
import paymentRepository from "../../payment/repositories/payment.repository.js";
import { PAYMENT_MODULES } from "../../payment/models/payment.model.js";



async function resolveOpenOpportunity(data) {
  if (data.applicationType === "JOB") {
    const openJob = data.jobId
      ? await JobRepository.findPublicJobById(data.jobId)
      : null;
    const deadline = openJob?.applicationEndDate;

    if (!openJob || (deadline && new Date(deadline).getTime() <= Date.now())) {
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
      premiumPayment = await paymentRepository.findSuccessfulPayment({
        userId: candidateId,
        moduleType:
          applicationType === "JOB"
            ? PAYMENT_MODULES.JOB
            : PAYMENT_MODULES.INTERNSHIP,
        referenceId: targetOpportunity._id,
      });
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

  if (existing) {
    throw new ApiError(400, "Already applied for this opportunity");
  }

  // Managed (premium) opportunities need a verified application fee payment first
  await managedPaymentService.assertPaymentCompleted({
    userId: candidateId,
    applicationType: data.applicationType,
    jobId: data.jobId,
    internshipId: data.internshipId,
  });

  const resumeData = normalizeResumeData(data, candidateProfile);
  const jobTitle = targetOpportunity?.title || null;
  const companyName =
    targetOpportunity?.companyId?.organizationName ||
    targetOpportunity?.companyName ||
    null;

  const application = await applicationRepository.createApplication({
    candidateId,
    ...data,
    ...(jobTitle ? { jobTitle } : {}),
    ...(companyName ? { companyName } : {}),
    ...(resumeData
      ? { resume: resumeData, resumeId: resumeData.url || resumeData._id || resumeData }
      : {}),
  });

  // Keep the internship's applicant counter in step (a failed counter must not fail the apply).
  if (application.applicationType === "INTERNSHIP" && application.internshipId) {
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
  });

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

// --------------------------------------------------- //
//         Recruiter Application Stats                 //
// --------------------------------------------------- //
const getRecruiterApplicationStats = async (recruiterIdOrUserId) => {
    const recruiterDocId = await resolveRecruiterDocId(recruiterIdOrUserId);
    const recruiterJobs = await JobRepository.findRecruiterPostedJobs(recruiterDocId);
    // all of the recruiter's internships (the normal list is paged to 10)
    const recruiterInternshipIds = await InternshipRepository.getRecruiterInternshipIds(recruiterDocId);

    const jobIds = recruiterJobs.map(job => job._id);
    const internshipIds = recruiterInternshipIds;

    if(jobIds.length === 0 && internshipIds.length === 0){
        return {
            totalApplicant: 0,
            totalApplications: 0,
            total: 0,
            newApplicant : 0,
            applied: 0,
            shortlisted : 0,
            interview : 0,
            selected: 0,
            accepted: 0,
            rejected: 0,
        }
    }


    const stats =  await applicationRepository.getRecruiterApplicationStats(jobIds, internshipIds);

    const statsMap = {};

    stats.forEach((stat) => {
        statsMap[stat._id] = stat.count;
    });

    const totalApplicant = Object.values(statsMap).reduce((total, count) => total + count, 0);

    return {
        totalApplicant: totalApplicant,
        totalApplications: totalApplicant,
        total: totalApplicant,
        newApplicant : statsMap[Status.APPLIED] || 0,
        applied: statsMap[Status.APPLIED] || 0,
        shortlisted : statsMap[Status.SHORTLISTED] || 0,
        interview : statsMap[Status.INTERVIEW_SCHEDULED] || 0,
        selected:
          (statsMap[Status.SELECTED] || 0) +
          (statsMap[Status.ACCEPTED] || 0) +
          (statsMap[Status.JOINING_PENDING] || 0) +
          (statsMap[Status.OFFER_ACCEPTED] || 0) +
          (statsMap[Status.JOINED] || 0),
        accepted: (statsMap[Status.ACCEPTED] || 0) + (statsMap[Status.SELECTED] || 0),
        rejected: statsMap[Status.REJECTED] || 0,
    }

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

    const recruiterDocId = await resolveRecruiterDocId(recruiterIdOrUserId);
    const [recruiterJobs, recruiterInternshipIds] = await Promise.all([
      JobRepository.findRecruiterPostedJobs(recruiterDocId),
      InternshipRepository.getRecruiterInternshipIds(recruiterDocId),
    ]);
    return applicationRepository.getRecruiterApplications({
      jobIds: recruiterJobs.map(job => job._id),
      internshipIds: recruiterInternshipIds,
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

    const application = await applicationRepository.updateApplicationStatus(
      applicationId,
      status,
      note,
      joiningDate,
      workMode,
    );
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
