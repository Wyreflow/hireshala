import { buildJobQuery } from "../utils/job-management.utils.js";
import * as jobRepository from "../../../job/repositories/job.repository.js";
import applicationRepository from "../../../application/repositories/application.repository.js";
import { JOB_STATUS } from "../../../job/models/job.model.js";
import ApiError from "../../../../utils/apiError.util.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";

const ALLOWED_JOB_TRANSITIONS = {
  [JOB_STATUS.DRAFT]: [JOB_STATUS.UNDER_REVIEW, JOB_STATUS.RECHECK, JOB_STATUS.PUBLISHED, JOB_STATUS.REJECTED, JOB_STATUS.CLOSED],
  [JOB_STATUS.UNDER_REVIEW]: [JOB_STATUS.PUBLISHED, JOB_STATUS.REJECTED, JOB_STATUS.ON_HOLD, JOB_STATUS.RECHECK, JOB_STATUS.CLOSED],
  [JOB_STATUS.RECHECK]: [JOB_STATUS.PUBLISHED, JOB_STATUS.REJECTED, JOB_STATUS.ON_HOLD, JOB_STATUS.CLOSED, JOB_STATUS.UNDER_REVIEW],
  [JOB_STATUS.ON_HOLD]: [JOB_STATUS.PUBLISHED, JOB_STATUS.REJECTED, JOB_STATUS.CLOSED, JOB_STATUS.UNDER_REVIEW, JOB_STATUS.RECHECK],
  [JOB_STATUS.PUBLISHED]: [JOB_STATUS.CLOSED, JOB_STATUS.ON_HOLD, JOB_STATUS.REJECTED],
  [JOB_STATUS.CLOSED]: [JOB_STATUS.PUBLISHED, JOB_STATUS.UNDER_REVIEW, JOB_STATUS.RECHECK, JOB_STATUS.REJECTED],
  [JOB_STATUS.REJECTED]: [JOB_STATUS.UNDER_REVIEW, JOB_STATUS.RECHECK, JOB_STATUS.PUBLISHED],
  [JOB_STATUS.EXPIRED]: [
    JOB_STATUS.PUBLISHED,
    JOB_STATUS.REJECTED,
    JOB_STATUS.CLOSED,
  ],
};

import { EMAIL_PREFERENCE_CATEGORIES } from "../../../email-preferences/email-preference.constants.js";

import { sendPreferenceEmail } from "../../../email-preferences/services/preference-email.service.js";

import opportunityPublishedTemplate from "../../../../templates/emails/opportunity-published.template.js";

import logger from "../../../../config/logger.config.js";
import {
  emitOpportunityRemoved,
  emitOpportunityStatusChanged,
  notifyRecruiterPostApproved,
  notifyRecruiterPostDeleted,
  notifyRecruiterPostRecheck,
  notifyRecruiterPostRejected,
} from "../../../job/events/opportunity.events.js";
import {
  isOpportunityExpired,
  normalizeExpiredOpportunity,
} from "../../../../helpers/opportunityExpiry.helper.js";
import { enrichOpportunityEmails } from "../../../recruiter/helper/recruiterEmail.helper.js";
import { invalidateJobCaches } from "../../../../utils/responseCache.util.js";

export const getAllJobsService = async (query) => {
  const jobQuery = buildJobQuery(query);

  const jobs = await jobRepository.getAllJobs(jobQuery);

  const jobIds = jobs.map((job) => job._id);

  const emptyActivity = {
    totalApplications: 0,
    selected: 0,
    rejected: 0,
    pendingInterview: 0,
  };

  let activityMap = new Map();
  if (typeof applicationRepository.getJobApplicationActivityStats === "function") {
    const stats = await applicationRepository.getJobApplicationActivityStats(jobIds);
    activityMap = new Map(
      stats.map((s) => [
        String(s._id),
        {
          totalApplications: s.totalApplications || 0,
          selected: s.selected || 0,
          rejected: s.rejected || 0,
          pendingInterview: s.pendingInterview || 0,
        },
      ])
    );
  } else {
    const counts = await applicationRepository.countApplicationPerJobId(jobIds);
    activityMap = new Map(
      counts.map((c) => [
        String(c._id),
        {
          totalApplications: c.count || 0,
          selected: 0,
          rejected: 0,
          pendingInterview: 0,
        },
      ])
    );
  }

  const PricingModel = (
    await import("../../content-management/models/pricing-model.model.js")
  ).default;
  const { loadDefaultPaidVisibilityDays } = await import(
    "../../../recruiter/helper/recruiterPlan.helper.js"
  );
  const defaultVisibilityDays = await loadDefaultPaidVisibilityDays(PricingModel);

  const result = jobs.map((job) => {
    const jobObj = enrichOpportunityEmails(
      normalizeExpiredOpportunity(job, "applicationEndDate", new Date(), defaultVisibilityDays),
    );
    const companyName =
      jobObj.companyId?.organizationName ||
      jobObj.companyId?.name ||
      jobObj.company ||
      "";
    const activity = activityMap.get(String(jobObj._id)) || { ...emptyActivity };
    return {
      ...jobObj,
      job_id: String(jobObj._id),
      jobTitle: jobObj.title,
      company: companyName,
      mode: jobObj.workMode,
      postedDate: jobObj.createdAt
        ? new Date(jobObj.createdAt).toISOString().split("T")[0]
        : "",
      application: activity.totalApplications,
      applicationCount: activity.totalApplications,
      activity,
    };
  });

  return result;
};

export const getJobByIdService = async (jobId) => {
  const job = await jobRepository.findJobById(jobId, ["recruiterId", "companyId"]);

  const PricingModel = (
    await import("../../content-management/models/pricing-model.model.js")
  ).default;
  const { loadDefaultPaidVisibilityDays } = await import(
    "../../../recruiter/helper/recruiterPlan.helper.js"
  );
  const defaultVisibilityDays = await loadDefaultPaidVisibilityDays(PricingModel);

  return job
    ? enrichOpportunityEmails(
        normalizeExpiredOpportunity(job, "applicationEndDate", new Date(), defaultVisibilityDays)
      )
    : null;
};

export const publishJobService = async (jobId) => {
  return await updateJobStatusService(jobId, JOB_STATUS.PUBLISHED);
};

export const getAdminStatsService = async () => {
  const stats = await jobRepository.getStats();

  const statsMap = {};

  stats.forEach((stat) => {
    statsMap[stat._id] = stat.count;
  });

  const totalJobs =
    (statsMap[JOB_STATUS.PUBLISHED] || 0) +
    (statsMap[JOB_STATUS.UNDER_REVIEW] || 0) +
    (statsMap[JOB_STATUS.RECHECK] || 0) +
    (statsMap[JOB_STATUS.CLOSED] || 0) +
    (statsMap[JOB_STATUS.EXPIRED] || 0);

  return {
    totalJobs,
    Approved: statsMap[JOB_STATUS.PUBLISHED] || 0,
    pending: statsMap[JOB_STATUS.UNDER_REVIEW] || 0,
    rejected: statsMap[JOB_STATUS.REJECTED] || 0,
  };
};

/* -------------------------------------------------------------------------- */
/*                         Update Job Status                                  */
/* -------------------------------------------------------------------------- */

export const updateJobStatusService = async (jobId, status, options = {}) => {
  const { reason = "", adminUserId = null, applicationEndDate } =
    typeof options === "string" ? { adminUserId: options } : options || {};
  const trimmedReason = String(reason || "").trim();

  const job = await jobRepository.findJobById(jobId);

  if (!job) {
    throw new ApiError(404, "Job not found");
  }

  const isExpiredJob = isOpportunityExpired(job, "applicationEndDate");
  const isReopeningPaidJob =
    status === JOB_STATUS.PUBLISHED &&
    Boolean(job.isPaid) &&
    (job.status === JOB_STATUS.CLOSED || job.status === JOB_STATUS.EXPIRED || isExpiredJob);

  if (
    isExpiredJob &&
    !isReopeningPaidJob &&
    (status === JOB_STATUS.PUBLISHED ||
      status === JOB_STATUS.UNDER_REVIEW ||
      status === JOB_STATUS.RECHECK)
  ) {
    throw new ApiError(
      400,
      "This job is already expired and cannot be approved or sent for recheck.",
    );
  }

  // Validate state transitions
  if (job.status !== status) {
    const allowed = ALLOWED_JOB_TRANSITIONS[job.status] || [];
    if (!allowed.includes(status)) {
      throw new ApiError(
        400,
        `Invalid status transition from '${job.status}' to '${status}'. Allowed: ${allowed.join(", ") || "none"}`
      );
    }
  }

  if (status === JOB_STATUS.REJECTED && trimmedReason.length < 5) {
    throw new ApiError(400, "Rejection reason must be at least 5 characters");
  }

  // Enforce recruiter account status check before publishing
  if (status === JOB_STATUS.PUBLISHED) {
    if (job.recruiterId) {
      const recruiter = await Recruiter.findById(job.recruiterId);
      if (recruiter && recruiter.accountStatus !== "approved") {
        throw new ApiError(
          400,
          `Cannot publish job: Recruiter account status is '${recruiter.accountStatus}'. Recruiter must be approved first.`
        );
      }
    }
  }

  const wasPublished = job.status === JOB_STATUS.PUBLISHED;
  const isFirstPublish = status === JOB_STATUS.PUBLISHED && !wasPublished;

  /* ------------------------------------------------------------------------ */
  /* Update job status & synchronize active state                             */
  /* ------------------------------------------------------------------------ */

  const updatePayload = { status };
  if (status === JOB_STATUS.PUBLISHED) {
    const now = new Date();
    updatePayload.publishedAt = job.publishedAt || now;
    updatePayload.isActive = true;
    updatePayload.rejectionReason = "";
    updatePayload.rejectedAt = null;
    updatePayload.rejectedBy = null;
    updatePayload.recheckReason = "";
    updatePayload.recheckedAt = null;
    updatePayload.recheckedBy = null;

    if (job.isPaid && !job.paidExpiresAt) {
      const PricingModel = (
        await import("../../content-management/models/pricing-model.model.js")
      ).default;
      const { loadPaidPricingSafely } = await import(
        "../../../recruiter/helper/recruiterPlan.helper.js"
      );
      const {
        resolvePaidVisibilityDays,
        computePaidVisibilityExpiresAt,
      } = await import("../../../../helpers/opportunityExpiry.helper.js");
      const paidPricing = await loadPaidPricingSafely(PricingModel);
      const visibilityDays = resolvePaidVisibilityDays(paidPricing, job);
      updatePayload.paidVisibilityDays = visibilityDays;
      updatePayload.paidExpiresAt = computePaidVisibilityExpiresAt(
        updatePayload.publishedAt,
        visibilityDays
      );
    }

    if (isReopeningPaidJob) {
      const nextDeadline = applicationEndDate || job.applicationEndDate;
      const PricingModel = (
        await import("../../content-management/models/pricing-model.model.js")
      ).default;
      const {
        loadPaidPricingSafely,
        assertPaidReopenDeadlineWithinWindow,
        buildReopenHistoryEntry,
      } = await import("../../../recruiter/helper/recruiterPlan.helper.js");
      const paidPricing = await loadPaidPricingSafely(PricingModel);
      const { parsedDeadline } = await assertPaidReopenDeadlineWithinWindow({
        record: {
          ...(job.toObject?.() || job),
          paidExpiresAt: updatePayload.paidExpiresAt || job.paidExpiresAt,
        },
        newDeadline: nextDeadline,
        paidPricing,
        now,
      });
      updatePayload.applicationEndDate = parsedDeadline;
      updatePayload.reopenedAt = now;
      updatePayload.reopenHistory = [
        ...(Array.isArray(job.reopenHistory) ? job.reopenHistory : []),
        buildReopenHistoryEntry({
          record: job,
          newDeadline: parsedDeadline,
          deadlineField: "applicationEndDate",
          role: "ADMIN",
          userId: adminUserId,
          now,
        }),
      ];
    }
  } else {
    updatePayload.publishedAt = null;
    if (status === JOB_STATUS.CLOSED && job.status !== JOB_STATUS.CLOSED) {
      updatePayload.closedAt = new Date();
    }
    if (
      status === JOB_STATUS.REJECTED ||
      status === JOB_STATUS.CLOSED ||
      status === JOB_STATUS.UNDER_REVIEW ||
      status === JOB_STATUS.RECHECK ||
      status === JOB_STATUS.ON_HOLD
    ) {
      updatePayload.isActive = false;
    }
  }

  if (status === JOB_STATUS.REJECTED) {
    updatePayload.rejectionReason = trimmedReason;
    updatePayload.rejectedAt = new Date();
    updatePayload.rejectedBy = adminUserId;
    updatePayload.recheckReason = "";
    updatePayload.recheckedAt = null;
    updatePayload.recheckedBy = null;
  } else if (status === JOB_STATUS.RECHECK) {
    updatePayload.recheckReason = trimmedReason;
    updatePayload.recheckedAt = new Date();
    updatePayload.recheckedBy = adminUserId;
    updatePayload.rejectionReason = "";
    updatePayload.rejectedAt = null;
    updatePayload.rejectedBy = null;
  } else if (status === JOB_STATUS.UNDER_REVIEW) {
    updatePayload.rejectionReason = "";
    updatePayload.rejectedAt = null;
    updatePayload.rejectedBy = null;
    updatePayload.recheckReason = "";
    updatePayload.recheckedAt = null;
    updatePayload.recheckedBy = null;
  }

  const updatedJob = await jobRepository.updateJob(jobId, updatePayload);

  if (!updatedJob) {
    throw new ApiError(500, "Failed to update job status");
  }

  if (wasPublished || status === JOB_STATUS.PUBLISHED) {
    await invalidateJobCaches();
  }

  if ((wasPublished && status !== JOB_STATUS.PUBLISHED) || status === JOB_STATUS.REJECTED) {
    emitOpportunityRemoved({
      opportunityType: "JOB",
      id: String(updatedJob._id),
      status,
    });
  }

  emitOpportunityStatusChanged({
    opportunityType: "JOB",
    id: String(updatedJob._id),
    status,
  });

  if (status === JOB_STATUS.REJECTED) {
    await notifyRecruiterPostRejected({
      previousStatus: job.status,
      recruiterId: job.recruiterId?._id || job.recruiterId,
      opportunityType: "JOB",
      opportunityId: updatedJob._id,
      title: job.title,
      reason: trimmedReason,
    });
  } else if (status === JOB_STATUS.RECHECK) {
    await notifyRecruiterPostRecheck({
      previousStatus: job.status,
      recruiterId: job.recruiterId?._id || job.recruiterId,
      opportunityType: "JOB",
      opportunityId: updatedJob._id,
      title: job.title,
      reason: trimmedReason,
    });
  }

  if (isFirstPublish) {
    await notifyRecruiterPostApproved({
      previousStatus: job.status,
      recruiterId: job.recruiterId?._id || job.recruiterId,
      opportunityType: "JOB",
      opportunityId: updatedJob._id,
      title: job.title,
    });

    try {
      const users = await jobRepository.getUsersForJobNotifications();

      await Promise.allSettled(
        users.map((user) => {
          const template = opportunityPublishedTemplate(
            {
              ...updatedJob.toObject(),
              opportunityType: "job",
            },
            user.firstName || "there",
          );

          return sendPreferenceEmail({
            userId: user._id,
            category: EMAIL_PREFERENCE_CATEGORIES.JOBS_AND_INTERNSHIPS,
            email: {
              to: user.email,
              ...template,
            },
          });
        }),
      );

      logger.info("Job publication emails processed", {
        jobId,
        recipientCount: users.length,
      });
    } catch (emailError) {
      logger.error("Failed to send job publication emails", {
        jobId,
        message: emailError.message,
      });
    }
  }

  return updatedJob;
};

/* -------------------------------------------------------------------------- */
/*                         Delete Job Post (Soft Delete)                      */
/* -------------------------------------------------------------------------- */

export const deleteAdminJobService = async (jobId, reason, adminUserId = null) => {
  const job = await jobRepository.findJobById(jobId);

  if (!job) {
    throw new ApiError(404, "Job not found");
  }

  if (job.status === JOB_STATUS.DELETED) {
    throw new ApiError(400, "Job post is already deleted");
  }

  const trimmedReason = String(reason || "").trim();
  const wasPublished = job.status === JOB_STATUS.PUBLISHED;
  const updatedJob = await jobRepository.updateJob(jobId, {
    status: JOB_STATUS.DELETED,
    isDeleted: true,
    publishedAt: null,
    deletionReason: trimmedReason,
    deletedAt: new Date(),
    deletedBy: adminUserId,
    deletedByRole: "ADMIN",
  });

  if (!updatedJob) {
    throw new ApiError(500, "Failed to delete job post");
  }

  if (wasPublished) {
    await invalidateJobCaches();
  }

  emitOpportunityRemoved({
    opportunityType: "JOB",
    id: String(updatedJob._id),
    status: JOB_STATUS.DELETED,
  });

  emitOpportunityStatusChanged({
    opportunityType: "JOB",
    id: String(updatedJob._id),
    status: JOB_STATUS.DELETED,
  });

  await notifyRecruiterPostDeleted({
    previousStatus: job.status,
    recruiterId: job.recruiterId?._id || job.recruiterId,
    opportunityType: "JOB",
    opportunityId: updatedJob._id,
    title: job.title,
    reason: trimmedReason,
  });

  return updatedJob;
};
