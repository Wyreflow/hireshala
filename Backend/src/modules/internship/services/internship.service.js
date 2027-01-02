import { sendRecruiterPostSubmittedEmail } from "../../../services/recruiter-email.service.js";
import ApiError from "../../../utils/apiError.util.js";
import { detectOwnershipViolation, detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";
import Internship, {
  INTERNSHIP_STATUS,
  INTERNSHIP_POSTED_BY_TYPES,
  INTERNSHIP_WORK_MODES,
} from "../models/internship.model.js";
import { syncWorkModeFields } from "../../../helpers/workMode.helper.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import {
  assertCanPostOpportunity,
  RECRUITER_COMPLETION_FIELDS,
} from "../../recruiter/helper/profileCompletion.helper.js";
import {
  recordDeletedOpportunity,
  getDeletedThisMonthCount,
} from "../../recruiter/services/deletedOpportunities.service.js";
import {
  isManagedHiringRecruiter,
  enforceManagedHiringHrAccess,
} from "../../recruiter/services/managedHiringLimits.service.js";
import {
  INTERNSHIP_ERROR_CODES as CODES,
  logUnexpected,
  toClientError,
  encodeCursor,
} from "../utils/internship.utils.js";
import { generateInternshipId } from "../utils/internshipId.util.js";

import {
  getAllPublicInternships,
  getPublicInternshipsCount,
  getPublicInternshipById,
  incrementInternshipViews,
  createInternship,
  getRecruiterInternships,
  countRecruiterInternships,
  getRecruiterInternshipById,
  getInternshipStats,
  findInternshipById,
  saveInternship,
  deleteInternship,
  closeExpiredInternships,
} from "../repositories/internship.repository.js";
import env from "../../../config/env.config.js";
import logger from "../../../config/logger.config.js";
import {
  isDeadlinePassed,
  attachPaidVisibilityMeta,
} from "../../../helpers/opportunityExpiry.helper.js";
import { recordUniqueOpportunityView } from "../../../helpers/opportunityView.helper.js";
import {
  cached,
  publicListCacheKey,
  publicDetailCacheKey,
  invalidatePublicListCache,
  withLock,
} from "../utils/internship.cache.js";
import {
  emitOpportunityRemoved,
  emitOpportunityStatusChanged,
  notifyManagerOpportunityPosted,
  shouldNotifyManagerOnOpportunitySubmit,
} from "../../job/events/opportunity.events.js";

// Statuses a recruiter may set. Everything else is an admin decision.
const RECRUITER_SETTABLE_STATUSES = [
  INTERNSHIP_STATUS.DRAFT,
  INTERNSHIP_STATUS.UNDER_REVIEW,
  INTERNSHIP_STATUS.PENDING_PAYMENT,
];

const RECRUITER_EDITABLE_STATUSES = [
  INTERNSHIP_STATUS.DRAFT,
  INTERNSHIP_STATUS.REJECTED,
  INTERNSHIP_STATUS.RECHECK,
  INTERNSHIP_STATUS.PENDING_PAYMENT,
];

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

// Every field the posting gate (assertCanPostOpportunity) checks must be loaded,
// otherwise a complete profile is reported as incomplete. Built from the gate's own
// field list so the two can never drift apart.
export const RECRUITER_POSTING_SELECT = [
  "_id",
  "manager",
  "isAdminManaged",
  "isManagedHiringHr",
  "managedHiringHrId",
  "companyEmail",
  "personalEmail",
  "planConfig",
  "deletedOpportunities",
  ...RECRUITER_COMPLETION_FIELDS.flatMap(({ keys }) => keys),
]
  .filter((field, index, all) => all.indexOf(field) === index)
  .join(" ");

const findRecruiterByUserId = async (userId) => {
  const recruiter = await Recruiter.findOne({ userId }).select(RECRUITER_POSTING_SELECT);

  if (!recruiter) {
    throw new ApiError(
      404,
      "Recruiter profile not found.",
      CODES.RECRUITER_NOT_FOUND,
    );
  }

  return recruiter;
};

/* -------------------------------------------------------------------------- */
/*                     Get All Public Internships                             */
/* -------------------------------------------------------------------------- */

export const getPublicInternships = async (filters = {}) => {
  const { page = 1, limit = 10 } = filters;

  try {
    const loadPublicInternships = async () => {
      const [internships, total] = await Promise.all([
        getAllPublicInternships({ ...filters, page, limit }),
        getPublicInternshipsCount(filters),
      ]);

      const sortedNewest = !filters.sort || filters.sort === "newest";

      return {
        internships,
        pagination: {
          ...buildPagination(page, limit, total),
          // pass this as ?cursor= to get the next page without skipping rows
          nextCursor:
            sortedNewest && internships.length === limit
              ? encodeCursor(internships[internships.length - 1])
              : null,
        },
      };
    };

    // Keep test listings immediately visible while the non-production override is enabled.
    if (env.NODE_ENV !== "production" && env.AUTO_PUBLISH_INTERNSHIPS) {
      return await loadPublicInternships();
    }

    // Same list for everyone, so it can be cached for a minute.
    const key = await publicListCacheKey({ ...filters, page, limit });
    return key ? await cached(key, loadPublicInternships) : await loadPublicInternships();
  } catch (error) {
    logUnexpected("Failed to fetch public internships", error);

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                    Get Public Internship By Id                             */
/* -------------------------------------------------------------------------- */

export const getPublicInternshipByIdService = async (
  internshipId,
  viewerReq = null,
) => {
  try {
    const loadInternship = () => getPublicInternshipById(internshipId);
    let internship;

    if (env.NODE_ENV !== "production" && env.AUTO_PUBLISH_INTERNSHIPS) {
      internship = await loadInternship();
    } else {
      const key = await publicDetailCacheKey(internshipId);
      internship = key
        ? await cached(key, loadInternship, undefined, { cacheNullish: false })
        : await loadInternship();
    }

    const isPremiumOrManagedInternship =
      Boolean(internship?.isManaged) ||
      internship?.postedByType === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
      Boolean(internship?.isPaid) ||
      String(internship?.postingPlan || internship?.plan || "").toUpperCase() === "PREMIUM";
    if (!internship || (!isPremiumOrManagedInternship && internship.applicationDeadline && isDeadlinePassed(internship.applicationDeadline))) {
      throw new ApiError(404, "Internship not found.", CODES.NOT_FOUND);
    }

    void recordUniqueOpportunityView({
      targetType: "INTERNSHIP",
      targetId: internship._id || internshipId,
      req: viewerReq,
      incrementFn: incrementInternshipViews,
    });

    return internship;
  } catch (error) {
    logUnexpected("Failed to fetch internship details", error);

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                          Create Internship                                 */
/* -------------------------------------------------------------------------- */

async function enforceFreeMonthlyInternshipQuota(recruiter) {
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
  const Job = (await import("../../job/models/job.model.js")).default;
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
      status: { $nin: ["PENDING_PAYMENT", "DRAFT"] },
      deletedByRole: { $ne: "RECRUITER" },
    }),
    Internship.countDocuments({
      recruiterId: recruiter._id,
      createdAt: { $gte: startOfMonth, $lte: endOfMonth },
      plan: { $ne: "PREMIUM" },
      isPaid: { $ne: true },
      status: {
        $nin: [INTERNSHIP_STATUS.PENDING_PAYMENT, INTERNSHIP_STATUS.DRAFT],
      },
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

const ALLOWED_INTERNSHIP_CLIENT_FIELDS = [
  "title",
  "workMode",
  "workModes",
  "numberOfOpenings",
  "internshipDuration",
  "department",
  "category",
  "location",
  "applicationDeadline",
  "aboutRole",
  "rolesAndResponsibilities",
  "requirements",
  "preferredQualification",
  "eligibility",
  "additionalInfo",
  "skills",
  "internshipType",
  "stipend",
  "perks",
  "additionalPerks",
  "contactEmail",
  "applicationInstructions",
  "status",
  "postingPlan",
  "plan",
];

const pickAllowedInternshipFields = (source = {}) =>
  Object.fromEntries(
    Object.entries(source).filter(
      ([key, value]) => ALLOWED_INTERNSHIP_CLIENT_FIELDS.includes(key) && value !== undefined,
    ),
  );

const isPremiumPlanValue = (val) =>
  typeof val === "string" && val.toUpperCase() === "PREMIUM";

async function resolveInternshipStatus(
  internshipData,
  recruiter,
  isAdminManaged
) {
  const isStarterPlan =
    String(internshipData.postingPlan || "").toUpperCase() === "PREMIUM" ||
    String(internshipData.plan || "").toUpperCase() === "PREMIUM";
  const publishedOrReview = isAdminManaged
    ? INTERNSHIP_STATUS.PUBLISHED
    : INTERNSHIP_STATUS.UNDER_REVIEW;

  if (isStarterPlan) {
    if (!isAdminManaged && internshipData.status !== INTERNSHIP_STATUS.DRAFT) {
      const PricingModel = (
        await import("../../admin/content-management/models/pricing-model.model.js")
      ).default;
      const { assertStarterServiceAvailable } = await import(
        "../../recruiter/helper/recruiterPlan.helper.js"
      );
      await assertStarterServiceAvailable(PricingModel);
    }
    return internshipData.status === INTERNSHIP_STATUS.DRAFT
      ? INTERNSHIP_STATUS.DRAFT
      : INTERNSHIP_STATUS.PENDING_PAYMENT;
  }

  if (internshipData.status === INTERNSHIP_STATUS.DRAFT) {
    return INTERNSHIP_STATUS.DRAFT;
  }

  if (!isAdminManaged) {
    await enforceFreeMonthlyInternshipQuota(recruiter);
  }

  return publishedOrReview;
}

export const createInternshipService = async (
  internshipData,
  user,
  company,
) => {
  try {
    if (user.role !== "recruiter") {
      dispatchPassiveTelemetry(
        () =>
          detectRbacViolation({
            user,
            requiredRole: "recruiter",
            decisionSource: "internship.service.createInternshipService",
            reason: "NON_RECRUITER_CREATE",
          }),
        "internship.service.createInternshipService",
      );
      throw new ApiError(
        403,
        "Only recruiters can create internships.",
        CODES.FORBIDDEN,
      );
    }

    if (!company) {
      throw new ApiError(
        400,
        "Please register your company first.",
        CODES.COMPANY_REQUIRED,
      );
    }

    const recruiter = await findRecruiterByUserId(user.id);

    assertCanPostOpportunity(recruiter, company);

    // Enforce limits and expiry for managed hiring HR
    await enforceManagedHiringHrAccess(recruiter, user.email);

    // Admin-managed recruiters (HireShala-managed portal) bypass the review
    // queue — their internships go straight to PUBLISHED immediately.
    const isAdminManaged = isManagedHiringRecruiter(recruiter, user.email);

    const safeInput = syncWorkModeFields(
      pickAllowedInternshipFields(internshipData),
      Object.values(INTERNSHIP_WORK_MODES),
    );

    const isStarterPlan =
      String(safeInput.postingPlan || "").toUpperCase() === "PREMIUM" ||
      String(safeInput.plan || "").toUpperCase() === "PREMIUM";

    if (!isAdminManaged && !isStarterPlan && safeInput.applicationDeadline) {
      const PricingModel = (
        await import("../../admin/content-management/models/pricing-model.model.js")
      ).default;
      const { assertFreeDeadlineWithinLimit, loadFreePricingSafely } = await import(
        "../../recruiter/helper/recruiterPlan.helper.js"
      );
      const freePricing = await loadFreePricingSafely(PricingModel);
      assertFreeDeadlineWithinLimit({
        deadline: safeInput.applicationDeadline,
        freePricing,
      });
    }

    const resolvedStatus = await resolveInternshipStatus(
      safeInput,
      recruiter,
      isAdminManaged
    );

    const payload = {
      ...safeInput,
      companyId: company._id,
      recruiterId: recruiter._id,
      status: resolvedStatus,
      postedByType: isAdminManaged
        ? INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA
        : INTERNSHIP_POSTED_BY_TYPES.POSTED_DIRECTLY_BY_COMPANY,
      isManaged: isAdminManaged,
      badge: isAdminManaged ? "Managed by Hireshala" : "Posted Directly by Company",
      plan: isStarterPlan ? "PREMIUM" : "FREE",
      postingPlan: isStarterPlan ? "PREMIUM" : "FREE",
      isPaid: false,
      paymentId: null,
      views: 0,
      applicationCount: 0,
      isActive: resolvedStatus === INTERNSHIP_STATUS.PUBLISHED,
      publishedAt:
        resolvedStatus === INTERNSHIP_STATUS.PUBLISHED ? new Date() : null,
      internshipId: await generateInternshipId(),
    };

    const createdInternship = await createInternship(payload);
    if (resolvedStatus === INTERNSHIP_STATUS.PUBLISHED) {
      await invalidatePublicListCache();
    }
    if (shouldNotifyManagerOnOpportunitySubmit(null, createdInternship.status)) {
      await notifyManagerOpportunityPosted({
        recruiter,
        recruiterId: recruiter._id,
        opportunityType: "INTERNSHIP",
        opportunityId: createdInternship._id,
        title: createdInternship.title,
      });
    }
    void sendRecruiterPostSubmittedEmail({
      recruiterId: recruiter._id,
      opportunityType: "INTERNSHIP",
      opportunityId: createdInternship._id,
      title: createdInternship.title,
      status: createdInternship.status,
    });
    return createdInternship;
  } catch (error) {
    logUnexpected("Failed to create internship", error);

    throw toClientError(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                     Get Recruiter Internships                              */
/* -------------------------------------------------------------------------- */

export const getRecruiterInternshipsService = async (userId, filters = {}) => {
  const { page = 1, limit = 10 } = filters;

  try {
    const recruiter = await findRecruiterByUserId(userId);

    const PricingModel = (
      await import("../../admin/content-management/models/pricing-model.model.js")
    ).default;
    const { loadDefaultPaidVisibilityDays } = await import(
      "../../recruiter/helper/recruiterPlan.helper.js"
    );
    const [internships, total, defaultVisibilityDays] = await Promise.all([
      getRecruiterInternships(recruiter._id, { ...filters, page, limit }),
      countRecruiterInternships(recruiter._id, filters),
      loadDefaultPaidVisibilityDays(PricingModel),
    ]);

    return {
      internships: internships.map((i) => attachPaidVisibilityMeta(i, defaultVisibilityDays)),
      pagination: buildPagination(page, limit, total),
    };
  } catch (error) {
    logUnexpected("Failed to fetch recruiter internships", error);

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                  Get Recruiter Internship By Id                            */
/* -------------------------------------------------------------------------- */

export const getRecruiterInternshipByIdService = async (
  userId,
  internshipId,
) => {
  try {
    const recruiter = await findRecruiterByUserId(userId);

    const internship = await getRecruiterInternshipById(
      recruiter._id,
      internshipId,
    );

    if (!internship) {
      throw new ApiError(404, "Internship not found.", CODES.NOT_FOUND);
    }

    const PricingModel = (
      await import("../../admin/content-management/models/pricing-model.model.js")
    ).default;
    const { loadDefaultPaidVisibilityDays } = await import(
      "../../recruiter/helper/recruiterPlan.helper.js"
    );
    const defaultVisibilityDays = await loadDefaultPaidVisibilityDays(PricingModel);

    return attachPaidVisibilityMeta(internship, defaultVisibilityDays);
  } catch (error) {
    logUnexpected("Failed to fetch recruiter internship details", error);

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                          Update Internship                                 */
/* -------------------------------------------------------------------------- */

export const updateInternshipService = async (
  internshipId,
  rawInternshipData,
  userId,
) => {
  try {
    const internshipData = pickAllowedInternshipFields(rawInternshipData);
    const recruiter = await findRecruiterByUserId(userId);

    const internship = await findInternshipById(internshipId);

    if (!internship) {
      throw new ApiError(404, "Internship not found.", CODES.NOT_FOUND);
    }

    if (internship.recruiterId.toString() !== recruiter._id.toString()) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user: { id: userId, role: "recruiter" },
            resourceType: "INTERNSHIP",
            resourceId: internship._id || internshipId,
            ownerExists: Boolean(internship.recruiterId),
            isCrossTenant: Boolean(internship.recruiterId),
            actorTenantId: recruiter?._id,
            targetTenantId: internship.recruiterId,
            decisionSource: "internship.service.updateInternshipService",
            reason: "INTERNSHIP_NOT_OWNER",
          }),
        "internship.service.updateInternshipService",
      );
      throw new ApiError(
        403,
        "You are not authorized to update this internship.",
        CODES.NOT_OWNER,
      );
    }

    const isAdminManaged = isManagedHiringRecruiter(recruiter);

    if (internship.status === INTERNSHIP_STATUS.DELETED) {
      throw new ApiError(
        400,
        "Deleted internships cannot be modified.",
        CODES.NOT_EDITABLE,
      );
    }

    const isPremiumOrManagedInternship =
      Boolean(internship.isManaged) ||
      internship.postedByType === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
      Boolean(internship.isPaid) ||
      String(internship.postingPlan || internship.plan || "").toUpperCase() === "PREMIUM";
    const isExpiredForRecruiter =
      internship.status === INTERNSHIP_STATUS.EXPIRED ||
      (!isPremiumOrManagedInternship &&
        [
          INTERNSHIP_STATUS.PUBLISHED,
          INTERNSHIP_STATUS.UNDER_REVIEW,
          INTERNSHIP_STATUS.ON_HOLD,
          INTERNSHIP_STATUS.CLOSED,
        ].includes(internship.status) &&
        isDeadlinePassed(internship.applicationDeadline));

    if (
      !isAdminManaged &&
      !isExpiredForRecruiter &&
      !RECRUITER_EDITABLE_STATUSES.includes(internship.status) &&
      internshipData.status !== INTERNSHIP_STATUS.CLOSED
    ) {
      throw new ApiError(
        400,
        "Only draft, rejected or recheck internships can be modified.",
        CODES.NOT_EDITABLE,
      );
    }

    const safeInput = syncWorkModeFields(
      pickAllowedInternshipFields(internshipData),
      Object.values(INTERNSHIP_WORK_MODES),
    );
    const { status: newStatus, ...fields } = safeInput;

    const effectivePlan =
      fields.postingPlan ??
      fields.plan ??
      internship.postingPlan ??
      internship.plan;
    if (
      !isAdminManaged &&
      !internship.isPaid &&
      !isPremiumPlanValue(effectivePlan) &&
      fields.applicationDeadline !== undefined &&
      newStatus !== INTERNSHIP_STATUS.CLOSED
    ) {
      const PricingModel = (
        await import("../../admin/content-management/models/pricing-model.model.js")
      ).default;
      const { assertFreeDeadlineWithinLimit, loadFreePricingSafely } = await import(
        "../../recruiter/helper/recruiterPlan.helper.js"
      );
      const freePricing = await loadFreePricingSafely(PricingModel);
      assertFreeDeadlineWithinLimit({
        deadline: fields.applicationDeadline,
        freePricing,
      });
    }

    const isReopeningPaidInternship =
      !isAdminManaged &&
      Boolean(internship.isPaid) &&
      (internship.status === INTERNSHIP_STATUS.CLOSED || isExpiredForRecruiter) &&
      newStatus === INTERNSHIP_STATUS.PUBLISHED;

    // A recruiter can only keep it as a draft or send it for review.
    // PUBLISHED, REJECTED, CLOSED and ON_HOLD are admin decisions (except paid reopen).
    if (
      !isAdminManaged &&
      !isReopeningPaidInternship &&
      newStatus !== undefined &&
      !RECRUITER_SETTABLE_STATUSES.includes(newStatus)
    ) {
      throw new ApiError(
        403,
        "Only admin can set this status.",
        CODES.STATUS_NOT_ALLOWED,
      );
    }

    if (
      newStatus === INTERNSHIP_STATUS.UNDER_REVIEW &&
      !internship.isPaid &&
      (internship.status === INTERNSHIP_STATUS.PENDING_PAYMENT ||
        isPremiumPlanValue(fields.postingPlan ?? internship.postingPlan) ||
        isPremiumPlanValue(fields.plan ?? internship.plan))
    ) {
      throw new ApiError(
        403,
        "Pending payment or unpaid premium internships cannot transition to under review without verified payment.",
        CODES.STATUS_NOT_ALLOWED,
      );
    }

    if (isAdminManaged) {
      internship.isManaged = true;
      internship.badge = "Managed by Hireshala";
      internship.postedByType = INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA;
    }

    const previousStatus = internship.status;
    internship.set(fields);

    const isReopeningClosedOrExpired =
      (previousStatus === INTERNSHIP_STATUS.CLOSED || isExpiredForRecruiter) &&
      newStatus !== INTERNSHIP_STATUS.CLOSED &&
      newStatus !== INTERNSHIP_STATUS.DRAFT;

    if (newStatus === INTERNSHIP_STATUS.CLOSED && previousStatus !== INTERNSHIP_STATUS.CLOSED) {
      internship.closedAt = new Date();
    }

    if (isReopeningClosedOrExpired && internship.isPaid) {
      const now = new Date();
      const nextDeadline = internship.applicationDeadline;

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
            record: internship,
            newDeadline: nextDeadline,
            paidPricing,
            now,
          });
        internship.paidVisibilityDays = internship.paidVisibilityDays || visibilityDays;
        if (paidExpiresAt && !internship.paidExpiresAt) {
          internship.paidExpiresAt = paidExpiresAt;
        }
        internship.applicationDeadline = parsedDeadline;
        internship.reopenHistory = [
          ...(Array.isArray(internship.reopenHistory) ? internship.reopenHistory : []),
          buildReopenHistoryEntry({
            record: internship,
            newDeadline: parsedDeadline,
            deadlineField: "applicationDeadline",
            role: "RECRUITER",
            userId: user?.id || null,
            now,
          }),
        ];
      } else {
        if (
          !nextDeadline ||
          Number.isNaN(new Date(nextDeadline).getTime()) ||
          new Date(nextDeadline).getTime() <= now.getTime()
        ) {
          throw new ApiError(
            400,
            "Please provide a future application deadline to reopen this expired internship.",
            CODES.VALIDATION,
          );
        }
        const { buildReopenHistoryEntry } = await import(
          "../../recruiter/helper/recruiterPlan.helper.js"
        );
        internship.reopenHistory = [
          ...(Array.isArray(internship.reopenHistory) ? internship.reopenHistory : []),
          buildReopenHistoryEntry({
            record: internship,
            newDeadline: nextDeadline,
            deadlineField: "applicationDeadline",
            role: "RECRUITER",
            userId: user?.id || null,
            now,
          }),
        ];
      }

      internship.status = INTERNSHIP_STATUS.PUBLISHED;
      internship.isActive = true;
      internship.publishedAt = internship.publishedAt || now;
      internship.reopenedAt = now;
      internship.rejectionReason = "";
      internship.rejectedAt = null;
      internship.rejectedBy = null;
      internship.recheckReason = "";
      internship.recheckedAt = null;
      internship.recheckedBy = null;
    } else if (isExpiredForRecruiter && newStatus !== INTERNSHIP_STATUS.CLOSED) {
      if (
        !internship.applicationDeadline ||
        Number.isNaN(new Date(internship.applicationDeadline).getTime()) ||
        new Date(internship.applicationDeadline).getTime() <= Date.now()
      ) {
        throw new ApiError(
          400,
          "Please provide a future application deadline to reopen this expired internship.",
          CODES.VALIDATION,
        );
      }

      if (newStatus === INTERNSHIP_STATUS.DRAFT) {
        internship.status = INTERNSHIP_STATUS.DRAFT;
      } else if (isAdminManaged && newStatus === INTERNSHIP_STATUS.PUBLISHED) {
        internship.status = INTERNSHIP_STATUS.PUBLISHED;
      } else {
        internship.status = INTERNSHIP_STATUS.UNDER_REVIEW;
      }

      internship.isActive = internship.status === INTERNSHIP_STATUS.PUBLISHED;
      internship.publishedAt =
        internship.status === INTERNSHIP_STATUS.PUBLISHED
          ? internship.publishedAt || new Date()
          : null;
      internship.rejectionReason = "";
      internship.rejectedAt = null;
      internship.rejectedBy = null;
      internship.recheckReason = "";
      internship.recheckedAt = null;
      internship.recheckedBy = null;
    } else if (newStatus !== undefined) {
      internship.status = newStatus;
      if (newStatus === INTERNSHIP_STATUS.PUBLISHED) {
        internship.isActive = true;
        if (!internship.publishedAt) {
          internship.publishedAt = new Date();
        }
        internship.rejectionReason = "";
        internship.rejectedAt = null;
        internship.rejectedBy = null;
        internship.recheckReason = "";
        internship.recheckedAt = null;
        internship.recheckedBy = null;
      } else if (newStatus === INTERNSHIP_STATUS.UNDER_REVIEW) {
        internship.rejectionReason = "";
        internship.rejectedAt = null;
        internship.rejectedBy = null;
        internship.recheckReason = "";
        internship.recheckedAt = null;
        internship.recheckedBy = null;
      } else if (newStatus === INTERNSHIP_STATUS.CLOSED) {
        internship.isActive = false;
      }
    }

    const isPublishingFreeDraft =
      !isAdminManaged &&
      previousStatus === INTERNSHIP_STATUS.DRAFT &&
      newStatus === INTERNSHIP_STATUS.UNDER_REVIEW &&
      !internship.isPaid &&
      !isPremiumPlanValue(internship.postingPlan) &&
      !isPremiumPlanValue(internship.plan);

    if (isPublishingFreeDraft) {
      await enforceFreeMonthlyInternshipQuota(recruiter);
    }

    // Checks on the final, merged listing
    if (
      internship.stipend &&
      internship.stipend.max < internship.stipend.min
    ) {
      throw new ApiError(
        400,
        "Validation failed",
        CODES.VALIDATION,
        [
          {
            field: "stipend.max",
            message:
              "Maximum stipend must be greater than or equal to minimum stipend",
          },
        ],
      );
    }

    if (
      internship.status === INTERNSHIP_STATUS.UNDER_REVIEW &&
      internship.applicationDeadline &&
      internship.applicationDeadline.getTime() <= Date.now()
    ) {
      throw new ApiError(
        400,
        "Validation failed",
        CODES.VALIDATION,
        [
          {
            field: "applicationDeadline",
            message: "Application deadline must be in the future",
          },
        ],
      );
    }

    // save() runs the full model validation, so a listing sent for review
    // must have every required field filled in.
    const savedInternship = await saveInternship(internship);
    if (
      previousStatus === INTERNSHIP_STATUS.PUBLISHED ||
      savedInternship.status === INTERNSHIP_STATUS.PUBLISHED
    ) {
      await invalidatePublicListCache();
    }
    if (savedInternship?.status && savedInternship.status !== previousStatus) {
      if (
        previousStatus === INTERNSHIP_STATUS.PUBLISHED &&
        savedInternship.status !== INTERNSHIP_STATUS.PUBLISHED
      ) {
        emitOpportunityRemoved({
          opportunityType: "INTERNSHIP",
          id: String(savedInternship._id),
          status: savedInternship.status,
        });
      }
      emitOpportunityStatusChanged({
        opportunityType: "INTERNSHIP",
        id: String(savedInternship._id),
        status: savedInternship.status,
      });
    }
    if (shouldNotifyManagerOnOpportunitySubmit(previousStatus, savedInternship.status)) {
      await notifyManagerOpportunityPosted({
        recruiter,
        recruiterId: recruiter._id,
        opportunityType: "INTERNSHIP",
        opportunityId: savedInternship._id,
        title: savedInternship.title,
      });
    }
    void sendRecruiterPostSubmittedEmail({
      recruiterId: recruiter._id,
      opportunityType: "INTERNSHIP",
      opportunityId: savedInternship._id,
      title: savedInternship.title,
      previousStatus,
      status: savedInternship.status,
    });
    return savedInternship;
  } catch (error) {
    logUnexpected("Failed to update internship", error);

    throw toClientError(error);
  }
};

/* -------------------------------------------------------------------------- */
/*                          Delete Internship                                 */
/* -------------------------------------------------------------------------- */

export const deleteInternshipService = async (internshipId, user) => {
  try {
    const isAdmin = user.role === "admin";

    const internship = await findInternshipById(internshipId);

    if (!isAdmin) {
      const recruiter = await findRecruiterByUserId(user.id);

      if (
        internship &&
        internship.recruiterId.toString() !== recruiter._id.toString()
      ) {
        dispatchPassiveTelemetry(
          () =>
            detectOwnershipViolation({
              user,
              resourceType: "INTERNSHIP",
              resourceId: internship._id || internshipId,
              ownerExists: Boolean(internship.recruiterId),
              isCrossTenant: Boolean(internship.recruiterId),
              actorTenantId: recruiter?._id,
              targetTenantId: internship.recruiterId,
              decisionSource: "internship.service.deleteInternshipService",
              reason: "INTERNSHIP_NOT_OWNER",
            }),
          "internship.service.deleteInternshipService",
        );
        throw new ApiError(
          403,
          "You are not authorized to delete this internship.",
          CODES.NOT_OWNER,
        );
      }
    }

    if (!internship) {
      throw new ApiError(404, "Internship not found.", CODES.NOT_FOUND);
    }

    if (!isAdmin && internship.isDeleted && internship.deletedByRole === "RECRUITER") {
      throw new ApiError(404, "Internship not found.", CODES.NOT_FOUND);
    }

    const wasAlreadyDeleted =
      internship.status === INTERNSHIP_STATUS.DELETED ||
      internship.isDeleted === true;
    const wasPublished = internship.status === INTERNSHIP_STATUS.PUBLISHED;

    const deleted = await deleteInternship(internshipId, {
      deletedBy: user?.id || null,
      deletedByRole: isAdmin ? "ADMIN" : "RECRUITER",
    });

    if (!wasAlreadyDeleted) {
      await recordDeletedOpportunity(internship.recruiterId);
    }

    if (wasPublished) {
      try {
        await invalidatePublicListCache();
      } catch (cacheError) {
        logger.warn("Failed to invalidate public internship cache after delete", {
          internshipId,
          message: cacheError.message,
        });
      }
    }

    const deletedId = String(deleted?._id || internship._id || internshipId);
    emitOpportunityRemoved({
      opportunityType: "INTERNSHIP",
      id: deletedId,
      status: INTERNSHIP_STATUS.DELETED,
    });
    emitOpportunityStatusChanged({
      opportunityType: "INTERNSHIP",
      id: deletedId,
      status: INTERNSHIP_STATUS.DELETED,
    });

    return deleted;
  } catch (error) {
    logUnexpected("Failed to delete internship", error);

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                    Get Internship Dashboard Stats                         */
/* -------------------------------------------------------------------------- */

export const getInternshipDashboardStatsService = async (userId) => {
  try {
    const recruiter = await findRecruiterByUserId(userId);

    const stats = await getInternshipStats(recruiter._id);

    const statsMap = {};

    stats.forEach((stat) => {
      statsMap[stat._id] = stat.count;
    });

    const total =
      (statsMap[INTERNSHIP_STATUS.DRAFT] || 0) +
      (statsMap[INTERNSHIP_STATUS.UNDER_REVIEW] || 0) +
      (statsMap[INTERNSHIP_STATUS.PUBLISHED] || 0) +
      (statsMap[INTERNSHIP_STATUS.REJECTED] || 0) +
      (statsMap[INTERNSHIP_STATUS.CLOSED] || 0) +
      (statsMap[INTERNSHIP_STATUS.ON_HOLD] || 0);

    return {
      totalListings: total,
      activeInternships: statsMap[INTERNSHIP_STATUS.PUBLISHED] || 0,
      underReview: statsMap[INTERNSHIP_STATUS.UNDER_REVIEW] || 0,
      closedInternships: statsMap[INTERNSHIP_STATUS.CLOSED] || 0,
    };
  } catch (error) {
    logUnexpected("Failed to fetch internship dashboard statistics", error);

    throw error;
  }
};

export const closeExpiredInternshipsService = async () => {
  try {
    // With several server copies only one runs the job per round.
    const { ran, result } = await withLock("close-expired", 240, closeExpiredInternships);

    if (!ran) {
      logger.info("Expired internships job skipped: another server is running it");
      return null;
    }

    if (result?.modifiedCount > 0) {
      try {
        await invalidatePublicListCache();
      } catch (cacheError) {
        logger.warn("Failed to invalidate public internship cache after closing expired", {
          modifiedCount: result.modifiedCount,
          message: cacheError.message,
        });
      }
    }

    logger.info("Expired internships closed", {
      modifiedCount: result.modifiedCount,
    });

    return result;
  } catch (error) {
    logUnexpected("Failed to close expired internships", error);

    throw error;
  }
};
