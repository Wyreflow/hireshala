import { sendRecruiterPostSubmittedEmail } from "../../../services/recruiter-email.service.js";
import {
  findPublicJobs,
  countPublicJobs,
  findPublicJobById,
  findPublicJobFilterOptions,
  findPublicJobSuggestions,
  findSimilarPublicJobs,
  createJob,
  updateJob,
  deleteJob,
  findJobById,
  findRecruiterPostedJobs,
  findRecruiterPostedJobById,
  countRecruiterPostedJobs,
  getStats,
  updateView,
  expireJobs,
} from "../repositories/job.repository.js";

import { generateJobId } from "../utils/jobId.util.js";

import ApiError from "../../../utils/apiError.util.js";

import { ROLES } from "../../../constants/roles.constant.js";
import { recordUniqueOpportunityView } from "../../../helpers/opportunityView.helper.js";

import Job, {
  JOB_POSTED_BY_TYPES,
  JOB_STATUS,
  JOB_WORK_MODES,
} from "../models/job.model.js";
import { syncWorkModeFields } from "../../../helpers/workMode.helper.js";
import {
  detectOwnershipViolation,
  detectRbacViolation,
} from "../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";
import {
  isManagedHiringRecruiter,
  enforceManagedHiringHrAccess,
} from "../../recruiter/services/managedHiringLimits.service.js";

import { findCompanyByRecruiterId } from "../../company/repositories/company.repository.js";

import Recruiter from "../../recruiter/models/recruiter.model.js";
import { assertCanPostOpportunity } from "../../recruiter/helper/profileCompletion.helper.js";
import {
  notifyManagerOpportunityPosted,
  shouldNotifyManagerOnOpportunitySubmit,
} from "../events/opportunity.events.js";
import {
  recordDeletedOpportunity,
  getDeletedThisMonthCount,
} from "../../recruiter/services/deletedOpportunities.service.js";

import logger from "../../../config/logger.config.js";
import {
  isDeadlinePassed,
  attachPaidVisibilityMeta,
} from "../../../helpers/opportunityExpiry.helper.js";
import {
  emitOpportunityRemoved,
  emitOpportunityStatusChanged,
} from "../events/opportunity.events.js";
import {
  CACHE_KEYS,
  CACHE_TTLS,
  getOrLoadCached,
  getOrLoadNamespacedCached,
  invalidateJobCaches,
} from "../../../utils/responseCache.util.js";

// ================ getPublicJobs ========== //

export const getPublicJobsService = async (filters = {}) => {
  const { page = 1, limit = 10 } = filters;

  return await getOrLoadNamespacedCached(
    CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE,
    { ...filters, page, limit },
    async () => {
      const [jobs, total] = await Promise.all([
        findPublicJobs(filters),
        countPublicJobs(filters),
      ]);

      return {
        jobs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },
    { ttlSeconds: CACHE_TTLS.JOB_PUBLIC_LIST_SECONDS },
  );
};

// ========== getPublicJobById ========== //

export const getPublicJobByIdService = async (jobId, viewerReq = null) => {
  const job = await getOrLoadNamespacedCached(
    CACHE_KEYS.JOB_PUBLIC_DETAIL_NAMESPACE,
    { id: String(jobId) },
    () => findPublicJobById(jobId),
    { ttlSeconds: CACHE_TTLS.JOB_PUBLIC_DETAIL_SECONDS, cacheNullish: false },
  );

  const isPremiumOrManagedJob =
    Boolean(job?.isManaged) ||
    job?.postedByType === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    Boolean(job?.isPaid) ||
    String(job?.postingPlan || job?.plan || "").toUpperCase() === "PREMIUM";
  if (!job || (!isPremiumOrManagedJob && job.applicationEndDate && isDeadlinePassed(job.applicationEndDate))) {
    throw new ApiError(404, "Job opportunity not found.");
  }

  void recordUniqueOpportunityView({
    targetType: "JOB",
    targetId: job._id || jobId,
    req: viewerReq,
    incrementFn: updateView,
  });

  return job;
};

export const getPublicJobFiltersService = async () => {
  return await getOrLoadCached(
    CACHE_KEYS.JOB_PUBLIC_FILTERS,
    () => findPublicJobFilterOptions(),
    { ttlSeconds: CACHE_TTLS.JOB_PUBLIC_FILTERS_SECONDS },
  );
};

export const getPublicJobSuggestionsService = async (searchTerm) => {
  return await findPublicJobSuggestions(searchTerm);
};

export const getSimilarPublicJobsService = async (jobId) => {
  const sourceJob = await findPublicJobById(jobId);
  if (!sourceJob) {
    throw new ApiError(404, "Job opportunity not found.");
  }

  return await findSimilarPublicJobs(sourceJob);
};

// ========== createJob ========== //

async function enforceFreeMonthlyJobQuota(recruiter) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );
  const Internship = (await import("../../internship/models/internship.model.js"))
    .default;
  const PricingModel = (
    await import("../../admin/content-management/models/pricing-model.model.js")
  ).default;
  const { assertMonthlyFreeLimitNotReached } = await import(
    "../../recruiter/helper/recruiterPlan.helper.js"
  );

  const [freePricing, jobsThisMonth, internshipsThisMonth] = await Promise.all([
    PricingModel.findOne({ key: "FREE_JOB_POST" }),
    Job.countDocuments({
      recruiterId: recruiter._id,
      createdAt: { $gte: startOfMonth, $lte: endOfMonth },
      plan: { $ne: "PREMIUM" },
      isPaid: { $ne: true },
      status: { $nin: [JOB_STATUS.PENDING_PAYMENT, JOB_STATUS.DRAFT] },
      deletedByRole: { $ne: "RECRUITER" },
    }),
    Internship.countDocuments({
      recruiterId: recruiter._id,
      createdAt: { $gte: startOfMonth, $lte: endOfMonth },
      plan: { $ne: "PREMIUM" },
      isPaid: { $ne: true },
      status: { $nin: ["PENDING_PAYMENT", "DRAFT"] },
      deletedByRole: { $ne: "RECRUITER" },
    }),
  ]);

  await assertMonthlyFreeLimitNotReached({
    recruiter,
    freePricing,
    usedCount:
      jobsThisMonth +
      internshipsThisMonth +
      getDeletedThisMonthCount(recruiter, now),
  });
}

function assignRecruiterJobOwnership(jobData, company, recruiter, isAdminManaged) {
  jobData.companyId = company._id;
  jobData.recruiterId = recruiter._id;

  if (isAdminManaged) {
    jobData.postedByType = JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA;
    jobData.isManaged = true;
    jobData.badge = "Managed by Hireshala";
    return;
  }

  jobData.postedByType = JOB_POSTED_BY_TYPES.POSTED_DIRECTLY_BY_COMPANY;
  jobData.isManaged = false;
  jobData.badge = "Posted Directly by Company";
}

const ALLOWED_JOB_CLIENT_FIELDS = [
  "title",
  "employmentType",
  "numberOfOpenings",
  "experience",
  "category",
  "department",
  "workMode",
  "workModes",
  "location",
  "package",
  "aboutTheRole",
  "preferredQualifications",
  "roleResponsibilities",
  "eligibility",
  "requirements",
  "skills",
  "status",
  "employeeBenefits",
  "additionalEmployeeBenefits",
  "hiringHighlights",
  "applicationEndDate",
  "additionalInfo",
  "additionalCompensation",
  "contactEmail",
  "applicationInstructions",
  "postingPlan",
  "plan",
];

const pickAllowedJobFields = (source = {}) =>
  Object.fromEntries(
    Object.entries(source).filter(
      ([key, value]) => ALLOWED_JOB_CLIENT_FIELDS.includes(key) && value !== undefined,
    ),
  );

async function applyRecruiterJobPlan(jobData, recruiter, isAdminManaged) {
  const isStarterPlan =
    String(jobData.postingPlan || "").toUpperCase() === "PREMIUM" ||
    String(jobData.plan || "").toUpperCase() === "PREMIUM";

  // Server owns payment state; a new listing always begins unpaid until payment verification succeeds.
  jobData.isPaid = false;
  jobData.paymentId = null;

  if (isStarterPlan) {
    if (!isAdminManaged && jobData.status !== JOB_STATUS.DRAFT) {
      const PricingModel = (
        await import("../../admin/content-management/models/pricing-model.model.js")
      ).default;
      const { assertStarterServiceAvailable } = await import(
        "../../recruiter/helper/recruiterPlan.helper.js"
      );
      await assertStarterServiceAvailable(PricingModel);
    }
    jobData.postingPlan = "PREMIUM";
    jobData.plan = "PREMIUM";
    jobData.status =
      jobData.status === JOB_STATUS.DRAFT
        ? JOB_STATUS.DRAFT
        : JOB_STATUS.PENDING_PAYMENT;
    jobData.publishedAt = null;
    return;
  }

  jobData.postingPlan = "FREE";
  jobData.plan = "FREE";

  if (!isAdminManaged && jobData.applicationEndDate) {
    const PricingModel = (
      await import("../../admin/content-management/models/pricing-model.model.js")
    ).default;
    const { assertFreeDeadlineWithinLimit, loadFreePricingSafely } = await import(
      "../../recruiter/helper/recruiterPlan.helper.js"
    );
    const freePricing = await loadFreePricingSafely(PricingModel);
    assertFreeDeadlineWithinLimit({
      deadline: jobData.applicationEndDate,
      freePricing,
    });
  }

  const publishedOrReview = isAdminManaged
    ? JOB_STATUS.PUBLISHED
    : JOB_STATUS.UNDER_REVIEW;
  const publishedDate = isAdminManaged ? new Date() : null;

  if (jobData.status === JOB_STATUS.DRAFT) {
    jobData.publishedAt = null;
    return;
  }

  if (!isAdminManaged) {
    await enforceFreeMonthlyJobQuota(recruiter);
  }

  jobData.status = publishedOrReview;
  jobData.publishedAt = publishedDate;
}

export const createJobService = async (jobData, user) => {
  const safeJobData = syncWorkModeFields(
    pickAllowedJobFields(jobData),
    Object.values(JOB_WORK_MODES),
  );
  safeJobData.isPaid = false;
  safeJobData.paymentId = null;

  const company = await findCompanyByRecruiterId(user.id);

  if (!company) {
    throw new ApiError(400, "Please register your company first");
  }

  let recruiter = null;

  if (user.role === ROLES.ADMIN) {
    safeJobData.companyId = company._id;
    safeJobData.postedByType = JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA;
    safeJobData.isManaged = true;
    safeJobData.badge = "Managed by Hireshala";
    safeJobData.status = JOB_STATUS.PUBLISHED;
    safeJobData.publishedAt = new Date();
  } else {
    recruiter = await Recruiter.findOne({
      userId: user.id,
    }).select(
      "_id manager isAdminManaged isManagedHiringHr managedHiringHrId jobPostingLimit portalExpiry accountStatus personalEmail companyEmail firstName lastName companyName contactNumber contactNo whatsappNumber whatsappNo designation workLocation location planConfig deletedOpportunities"
    );

    if (!recruiter) {
      throw new ApiError(404, "Recruiter profile not found.");
    }

    assertCanPostOpportunity(recruiter, company);
    await enforceManagedHiringHrAccess(recruiter, user.email);

    const isAdminManaged = isManagedHiringRecruiter(recruiter, user.email);
    assignRecruiterJobOwnership(safeJobData, company, recruiter, isAdminManaged);
    await applyRecruiterJobPlan(safeJobData, recruiter, isAdminManaged);
  }

  safeJobData.jobId = await generateJobId();

  const createdJob = await createJob(safeJobData);
  if (createdJob?.status === JOB_STATUS.PUBLISHED) {
    await invalidateJobCaches();
  }
  if (recruiter && shouldNotifyManagerOnOpportunitySubmit(null, createdJob.status)) {
    await notifyManagerOpportunityPosted({
      recruiter,
      recruiterId: recruiter._id,
      opportunityType: "JOB",
      opportunityId: createdJob._id,
      title: createdJob.title,
    });
  }

  if (recruiter) {
    void sendRecruiterPostSubmittedEmail({
      recruiterId: recruiter._id,
      opportunityType: "JOB",
      opportunityId: createdJob._id,
      title: createdJob.title,
      status: createdJob.status,
    });
  }

  return createdJob;
};

// ========== updateJob ========== //

const isPremiumPlanValue = (val) =>
  typeof val === "string" && val.toUpperCase() === "PREMIUM";

const RECRUITER_EDITABLE_JOB_STATUSES = [
  JOB_STATUS.DRAFT,
  JOB_STATUS.REJECTED,
  JOB_STATUS.RECHECK,
  JOB_STATUS.PENDING_PAYMENT,
];

async function validateJobStatusUpdate(
  job,
  updateData,
  recruiter,
  isAdminManaged,
  isExpiredForRecruiter = false,
) {
  const newStatus = updateData.status;
  if (!newStatus) return;

  const currentStatus = job.status;
  if (
    newStatus === JOB_STATUS.UNDER_REVIEW &&
    !job.isPaid &&
    (currentStatus === JOB_STATUS.PENDING_PAYMENT ||
      isPremiumPlanValue(updateData.postingPlan ?? job.postingPlan) ||
      isPremiumPlanValue(updateData.plan ?? job.plan))
  ) {
    throw new ApiError(
      403,
      "Pending payment or unpaid premium jobs cannot transition to under review without verified payment.",
    );
  }

  if (
    newStatus === JOB_STATUS.UNDER_REVIEW &&
    !isExpiredForRecruiter &&
    !RECRUITER_EDITABLE_JOB_STATUSES.includes(currentStatus)
  ) {
    throw new ApiError(
      400,
      "Only draft, rejected, recheck or pending payment jobs can be submitted for review.",
    );
  }

  const isReopeningPaidListing =
    !isAdminManaged &&
    Boolean(job.isPaid) &&
    (currentStatus === JOB_STATUS.CLOSED || isExpiredForRecruiter) &&
    newStatus === JOB_STATUS.PUBLISHED;

  if (
    !isAdminManaged &&
    !isReopeningPaidListing &&
    (newStatus === JOB_STATUS.PUBLISHED || newStatus === JOB_STATUS.REJECTED)
  ) {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: { id: recruiter?.userId, role: ROLES.RECRUITER },
          requiredRole: ROLES.ADMIN,
          requiredModule: "job-posted-list",
          requiredAction: "edit",
          decisionSource: "job.service.validateJobTransition",
          reason: "NON_ADMIN_PUBLISH_OR_REJECT",
        }),
      "job.service.validateJobTransition",
    );
    throw new ApiError(403, "Only admin can update this status.");
  }

  const isPublishingFreeDraft =
    !isAdminManaged &&
    currentStatus === JOB_STATUS.DRAFT &&
    newStatus === JOB_STATUS.UNDER_REVIEW &&
    !job.isPaid &&
    !isPremiumPlanValue(updateData.postingPlan ?? job.postingPlan) &&
    !isPremiumPlanValue(updateData.plan ?? job.plan);

  if (isPublishingFreeDraft) {
    await enforceFreeMonthlyJobQuota(recruiter);
  }
}

export const updateJobService = async (jobId, rawUpdateData, user) => {
  try {
    const updateData = pickAllowedJobFields(rawUpdateData);
    const recruiter = await Recruiter.findOne({
      userId: user.id,
    }).select(
      "_id manager firstName lastName isAdminManaged isManagedHiringHr managedHiringHrId personalEmail companyEmail planConfig deletedOpportunities"
    );

    if (!recruiter) {
      throw new ApiError(404, "Recruiter profile not found.");
    }

    const recruiterId = recruiter._id;

    const job = await findJobById(jobId);

    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    // Check recruiter owns the job
    if (job.recruiterId.toString() !== recruiterId.toString()) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user,
            resourceType: "JOB",
            resourceId: job._id || jobId,
            ownerExists: Boolean(job.recruiterId),
            isCrossTenant: Boolean(job.recruiterId),
            actorTenantId: recruiterId,
            targetTenantId: job.recruiterId,
            decisionSource: "job.service.updateJobService",
            reason: "JOB_NOT_OWNER",
          }),
        "job.service.updateJobService",
      );
      throw new ApiError(403, "You are not authorized to update this job.");
    }

    const isAdminManaged = isManagedHiringRecruiter(recruiter, user.email);

    const currentStatus = job.status;

    if (currentStatus === JOB_STATUS.DELETED) {
      throw new ApiError(400, "Deleted jobs cannot be modified.");
    }

    const isPremiumOrManagedJob =
      Boolean(job.isManaged) ||
      job.postedByType === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
      Boolean(job.isPaid) ||
      String(job.postingPlan || job.plan || "").toUpperCase() === "PREMIUM";
    const isExpiredForRecruiter =
      currentStatus === JOB_STATUS.EXPIRED ||
      (!isPremiumOrManagedJob &&
        ![
          JOB_STATUS.DELETED,
          JOB_STATUS.REJECTED,
          JOB_STATUS.DRAFT,
          JOB_STATUS.PENDING_PAYMENT,
        ].includes(currentStatus) &&
        isDeadlinePassed(job.applicationEndDate));

    if (
      !isAdminManaged &&
      !isExpiredForRecruiter &&
      !RECRUITER_EDITABLE_JOB_STATUSES.includes(currentStatus) &&
      updateData.status !== JOB_STATUS.CLOSED
    ) {
      throw new ApiError(400, "Only draft, rejected or recheck jobs can be modified.");
    }

    const safeUpdateData = syncWorkModeFields(
      pickAllowedJobFields(updateData),
      Object.values(JOB_WORK_MODES),
    );

    const effectivePlan =
      safeUpdateData.postingPlan ??
      safeUpdateData.plan ??
      job.postingPlan ??
      job.plan;
    if (
      !isAdminManaged &&
      !job.isPaid &&
      !isPremiumPlanValue(effectivePlan) &&
      safeUpdateData.applicationEndDate !== undefined &&
      safeUpdateData.status !== JOB_STATUS.CLOSED
    ) {
      const PricingModel = (
        await import("../../admin/content-management/models/pricing-model.model.js")
      ).default;
      const { assertFreeDeadlineWithinLimit, loadFreePricingSafely } = await import(
        "../../recruiter/helper/recruiterPlan.helper.js"
      );
      const freePricing = await loadFreePricingSafely(PricingModel);
      assertFreeDeadlineWithinLimit({
        deadline: safeUpdateData.applicationEndDate,
        freePricing,
      });
    }

    await validateJobStatusUpdate(
      job,
      safeUpdateData,
      recruiter,
      isAdminManaged,
      isExpiredForRecruiter,
    );

    if (
      !isAdminManaged &&
      currentStatus === JOB_STATUS.RECHECK &&
      safeUpdateData.status !== JOB_STATUS.DRAFT
    ) {
      safeUpdateData.status = JOB_STATUS.UNDER_REVIEW;
    }

    const isReopeningClosedOrExpired =
      (currentStatus === JOB_STATUS.CLOSED || isExpiredForRecruiter) &&
      safeUpdateData.status !== JOB_STATUS.CLOSED &&
      safeUpdateData.status !== JOB_STATUS.DRAFT;

    if (safeUpdateData.status === JOB_STATUS.CLOSED && currentStatus !== JOB_STATUS.CLOSED) {
      safeUpdateData.closedAt = new Date();
    }

    if (isReopeningClosedOrExpired && job.isPaid) {
      const nextDeadline =
        safeUpdateData.applicationEndDate !== undefined
          ? safeUpdateData.applicationEndDate
          : job.applicationEndDate;
      const now = new Date();

      if (!isAdminManaged) {
        const PricingModel = (
          await import("../../admin/content-management/models/pricing-model.model.js")
        ).default;
        const {
          loadPaidPricingSafely,
          assertPaidReopenDeadlineWithinWindow,
          buildReopenHistoryEntry,
        } = await import("../../recruiter/helper/recruiterPlan.helper.js");
        const paidPricing = await loadPaidPricingSafely(PricingModel);
        const { visibilityDays, paidExpiresAt, parsedDeadline } =
          await assertPaidReopenDeadlineWithinWindow({
            record: job,
            newDeadline: nextDeadline,
            paidPricing,
            now,
          });
        safeUpdateData.paidVisibilityDays = job.paidVisibilityDays || visibilityDays;
        if (paidExpiresAt && !job.paidExpiresAt) {
          safeUpdateData.paidExpiresAt = paidExpiresAt;
        }
        safeUpdateData.applicationEndDate = parsedDeadline;
        safeUpdateData.reopenHistory = [
          ...(Array.isArray(job.reopenHistory) ? job.reopenHistory : []),
          buildReopenHistoryEntry({
            record: job,
            newDeadline: parsedDeadline,
            deadlineField: "applicationEndDate",
            role: "RECRUITER",
            userId: user?.id || null,
            now,
          }),
        ];
      } else {
        const parsedDeadline = nextDeadline ? new Date(nextDeadline) : null;
        if (
          !parsedDeadline ||
          Number.isNaN(parsedDeadline.getTime()) ||
          parsedDeadline.getTime() <= now.getTime()
        ) {
          throw new ApiError(
            400,
            "Please provide a future application deadline to reopen this expired job.",
          );
        }
        const { buildReopenHistoryEntry } = await import(
          "../../recruiter/helper/recruiterPlan.helper.js"
        );
        safeUpdateData.reopenHistory = [
          ...(Array.isArray(job.reopenHistory) ? job.reopenHistory : []),
          buildReopenHistoryEntry({
            record: job,
            newDeadline: parsedDeadline,
            deadlineField: "applicationEndDate",
            role: "RECRUITER",
            userId: user?.id || null,
            now,
          }),
        ];
      }

      safeUpdateData.status = JOB_STATUS.PUBLISHED;
      safeUpdateData.publishedAt = job.publishedAt || now;
      safeUpdateData.reopenedAt = now;
      safeUpdateData.rejectionReason = "";
      safeUpdateData.rejectedAt = null;
      safeUpdateData.rejectedBy = null;
      safeUpdateData.recheckReason = "";
      safeUpdateData.recheckedAt = null;
      safeUpdateData.recheckedBy = null;
    } else if (isExpiredForRecruiter && safeUpdateData.status !== JOB_STATUS.CLOSED) {
      const nextDeadline =
        safeUpdateData.applicationEndDate !== undefined
          ? safeUpdateData.applicationEndDate
          : job.applicationEndDate;
      const parsedDeadline = nextDeadline ? new Date(nextDeadline) : null;

      if (
        !parsedDeadline ||
        Number.isNaN(parsedDeadline.getTime()) ||
        parsedDeadline.getTime() <= Date.now()
      ) {
        throw new ApiError(
          400,
          "Please provide a future application deadline to reopen this expired job.",
        );
      }

      if (safeUpdateData.status === JOB_STATUS.DRAFT) {
        safeUpdateData.status = JOB_STATUS.DRAFT;
      } else if (isAdminManaged && safeUpdateData.status === JOB_STATUS.PUBLISHED) {
        safeUpdateData.status = JOB_STATUS.PUBLISHED;
        safeUpdateData.publishedAt = job.publishedAt || new Date();
      } else {
        safeUpdateData.status = JOB_STATUS.UNDER_REVIEW;
        safeUpdateData.publishedAt = null;
      }

      safeUpdateData.rejectionReason = "";
      safeUpdateData.rejectedAt = null;
      safeUpdateData.rejectedBy = null;
      safeUpdateData.recheckReason = "";
      safeUpdateData.recheckedAt = null;
      safeUpdateData.recheckedBy = null;
    } else if (
      safeUpdateData.status === JOB_STATUS.UNDER_REVIEW ||
      safeUpdateData.status === JOB_STATUS.PUBLISHED
    ) {
      if (safeUpdateData.status === JOB_STATUS.PUBLISHED) {
        safeUpdateData.publishedAt = job.publishedAt || new Date();
      }
      safeUpdateData.rejectionReason = "";
      safeUpdateData.rejectedAt = null;
      safeUpdateData.rejectedBy = null;
      safeUpdateData.recheckReason = "";
      safeUpdateData.recheckedAt = null;
      safeUpdateData.recheckedBy = null;
    }

    if (isAdminManaged) {
      safeUpdateData.isManaged = true;
      safeUpdateData.badge = "Managed by Hireshala";
      safeUpdateData.postedByType = JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA;
    }

    const updatedJob = await updateJob(jobId, safeUpdateData);
    if (
      currentStatus === JOB_STATUS.PUBLISHED ||
      updatedJob?.status === JOB_STATUS.PUBLISHED
    ) {
      await invalidateJobCaches();
    }
    if (updatedJob?.status && updatedJob.status !== currentStatus) {
      if (currentStatus === JOB_STATUS.PUBLISHED && updatedJob.status !== JOB_STATUS.PUBLISHED) {
        emitOpportunityRemoved({
          opportunityType: "JOB",
          id: String(updatedJob._id),
          status: updatedJob.status,
        });
      }
      emitOpportunityStatusChanged({
        opportunityType: "JOB",
        id: String(updatedJob._id),
        status: updatedJob.status,
      });
    }
    if (shouldNotifyManagerOnOpportunitySubmit(currentStatus, updatedJob?.status)) {
      await notifyManagerOpportunityPosted({
        recruiter,
        recruiterId: recruiter._id,
        opportunityType: "JOB",
        opportunityId: updatedJob._id,
        title: updatedJob.title,
      });
    }

    void sendRecruiterPostSubmittedEmail({
      recruiterId: recruiter._id,
      opportunityType: "JOB",
      opportunityId: updatedJob?._id,
      title: updatedJob?.title,
      previousStatus: currentStatus,
      status: updatedJob?.status,
    });

    return updatedJob;
  } catch (error) {
    logger.error("Failed to update job", {
      message: error.message,
    });

    throw error;
  }
};

// ========== deleteJob ========== //

export const deleteJobService = async (jobId, userId) => {
  const recruiter = await Recruiter.findOne({
    userId,
  }).select("_id");

  if (!recruiter) {
    throw new ApiError(404, "Recruiter profile not found.");
  }

  const job = await findJobById(jobId);

  if (!job) {
    throw new ApiError(404, "Job not found");
  }

  if (job.isDeleted && job.deletedByRole === "RECRUITER") {
    throw new ApiError(404, "Job not found");
  }

  // Check recruiter owns the job
  const jobRecruiterId = job.recruiterId ? job.recruiterId.toString() : null;
  const isOwner = jobRecruiterId && jobRecruiterId === recruiter._id.toString();

  if (!isOwner) {
    dispatchPassiveTelemetry(
      () =>
        detectOwnershipViolation({
          user: { id: userId, role: ROLES.RECRUITER },
          resourceType: "JOB",
          resourceId: job._id || jobId,
          ownerExists: Boolean(jobRecruiterId),
          isCrossTenant: Boolean(jobRecruiterId),
          actorTenantId: recruiter._id,
          targetTenantId: jobRecruiterId,
          decisionSource: "job.service.deleteJobService",
          reason: "JOB_NOT_OWNER",
        }),
      "job.service.deleteJobService",
    );
    throw new ApiError(403, "You are not the owner of this job");
  }

  const wasAlreadyDeleted =
    job.status === JOB_STATUS.DELETED || job.isDeleted === true;
  const wasPublished = job.status === JOB_STATUS.PUBLISHED;

  const deleted = await deleteJob(jobId, {
    deletedBy: userId,
    deletedByRole: "RECRUITER",
  });

  if (wasPublished) {
    await invalidateJobCaches();
  }

  if (!wasAlreadyDeleted) {
    await recordDeletedOpportunity(recruiter._id);
  }

  const deletedId = String(deleted?._id || job._id || jobId);
  emitOpportunityRemoved({
    opportunityType: "JOB",
    id: deletedId,
    status: JOB_STATUS.DELETED,
  });
  emitOpportunityStatusChanged({
    opportunityType: "JOB",
    id: deletedId,
    status: JOB_STATUS.DELETED,
  });

  return deleted;
};

// ========== getRecruiterPostedJobs ========== //

export const getRecruiterPostedJobsService = async (userId, filters = {}) => {
  const { page = 1, limit = 10 } = filters;

  const recruiter = await Recruiter.findOne({
    userId,
  }).select("_id");

  if (!recruiter) {
    throw new ApiError(404, "Recruiter profile not found.");
  }

  const recruiterId = recruiter._id;

  const PricingModel = (
    await import("../../admin/content-management/models/pricing-model.model.js")
  ).default;
  const { loadDefaultPaidVisibilityDays } = await import(
    "../../recruiter/helper/recruiterPlan.helper.js"
  );
  const [jobs, total, defaultVisibilityDays] = await Promise.all([
    findRecruiterPostedJobs(recruiterId, {
      ...filters,
      page,
      limit,
    }),

    countRecruiterPostedJobs(recruiterId, filters),
    loadDefaultPaidVisibilityDays(PricingModel),
  ]);

  return {
    jobs: jobs.map((j) => attachPaidVisibilityMeta(j, defaultVisibilityDays)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ========== getRecruiterPostedJobById ========== //

export const getRecruiterPostedJobByIdService = async (userId, jobId) => {
  const recruiter = await Recruiter.findOne({
    userId,
  }).select("_id");

  if (!recruiter) {
    throw new ApiError(404, "Recruiter profile not found.");
  }

  const job = await findRecruiterPostedJobById(recruiter._id, jobId);

  if (!job) {
    throw new ApiError(404, "Job not found");
  }

  const PricingModel = (
    await import("../../admin/content-management/models/pricing-model.model.js")
  ).default;
  const { loadDefaultPaidVisibilityDays } = await import(
    "../../recruiter/helper/recruiterPlan.helper.js"
  );
  const defaultVisibilityDays = await loadDefaultPaidVisibilityDays(PricingModel);

  return attachPaidVisibilityMeta(job, defaultVisibilityDays);
};

// ========== getDashboardStats ========== //

export const getDashboardStatsService = async (userId) => {
  const recruiter = await Recruiter.findOne({
    userId,
  }).select("_id");

  if (!recruiter) {
    throw new ApiError(404, "Recruiter profile not found.");
  }

  const stats = await getStats(recruiter._id);

  const statsMap = {};

  stats.forEach((stat) => {
    statsMap[stat._id] = stat.count;
  });

  const total =
    (statsMap[JOB_STATUS.DRAFT] || 0) +
    (statsMap[JOB_STATUS.PUBLISHED] || 0) +
    (statsMap[JOB_STATUS.UNDER_REVIEW] || 0) +
    (statsMap[JOB_STATUS.REJECTED] || 0) +
    (statsMap[JOB_STATUS.CLOSED] || 0) +
    (statsMap[JOB_STATUS.EXPIRED] || 0) +
    (statsMap[JOB_STATUS.ON_HOLD] || 0);

  return {
    totalListings: total,
    activeJobs: statsMap[JOB_STATUS.PUBLISHED] || 0,
    underReview: statsMap[JOB_STATUS.UNDER_REVIEW] || 0,
    closedJobs:
      (statsMap[JOB_STATUS.CLOSED] || 0) + (statsMap[JOB_STATUS.EXPIRED] || 0),
  };
};

export const expireJobsService = async () => {
  try {
    const result = await expireJobs();

    if (result?.modifiedCount > 0) {
      await invalidateJobCaches();
    }

    logger.info("Expired jobs updated", {
      modifiedCount: result.modifiedCount,
    });

    return result;
  } catch (error) {
    logger.error("Failed to expire jobs", {
      message: error.message,
    });

    throw error;
  }
};
