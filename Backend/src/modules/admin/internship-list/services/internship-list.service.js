import ApiError from "../../../../utils/apiError.util.js";
import logger from "../../../../config/logger.config.js";

import {
  getAdminInternships,
  countAdminInternships,
  getAdminInternshipStats,
  getAdminInternshipById,
  updateAdminInternshipStatus,
  softDeleteAdminInternship,
  getUsersForInternshipNotifications,
} from "../repositories/internship-list.repository.js";

import { INTERNSHIP_STATUS } from "../../../internship/models/internship.model.js";

import { EMAIL_PREFERENCE_CATEGORIES } from "../../../email-preferences/email-preference.constants.js";

import { sendPreferenceEmail } from "../../../email-preferences/services/preference-email.service.js";

import opportunityPublishedTemplate from "../../../../templates/emails/opportunity-published.template.js";
import { invalidatePublicListCache } from "../../../internship/utils/internship.cache.js";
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

const ALLOWED_INTERNSHIP_TRANSITIONS = {
  [INTERNSHIP_STATUS.DRAFT]: [INTERNSHIP_STATUS.UNDER_REVIEW, INTERNSHIP_STATUS.RECHECK, INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED, INTERNSHIP_STATUS.CLOSED],
  [INTERNSHIP_STATUS.UNDER_REVIEW]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED, INTERNSHIP_STATUS.ON_HOLD, INTERNSHIP_STATUS.RECHECK, INTERNSHIP_STATUS.CLOSED],
  [INTERNSHIP_STATUS.RECHECK]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED, INTERNSHIP_STATUS.ON_HOLD, INTERNSHIP_STATUS.CLOSED, INTERNSHIP_STATUS.UNDER_REVIEW],
  [INTERNSHIP_STATUS.ON_HOLD]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED, INTERNSHIP_STATUS.CLOSED, INTERNSHIP_STATUS.UNDER_REVIEW, INTERNSHIP_STATUS.RECHECK],
  [INTERNSHIP_STATUS.PUBLISHED]: [INTERNSHIP_STATUS.CLOSED, INTERNSHIP_STATUS.ON_HOLD, INTERNSHIP_STATUS.REJECTED],
  [INTERNSHIP_STATUS.CLOSED]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.UNDER_REVIEW, INTERNSHIP_STATUS.RECHECK, INTERNSHIP_STATUS.REJECTED],
  [INTERNSHIP_STATUS.REJECTED]: [INTERNSHIP_STATUS.UNDER_REVIEW, INTERNSHIP_STATUS.RECHECK, INTERNSHIP_STATUS.PUBLISHED],
  [INTERNSHIP_STATUS.EXPIRED]: [
    INTERNSHIP_STATUS.PUBLISHED,
    INTERNSHIP_STATUS.REJECTED,
    INTERNSHIP_STATUS.CLOSED,
  ],
};

/* -------------------------------------------------------------------------- */
/*                       Get Admin Internship List                            */
/* -------------------------------------------------------------------------- */

/**
 * Admin Internship Posted List.
 *
 * Returns:
 * - Dashboard statistics
 * - Paginated internships
 * - Pagination details
 *
 * Supported filters:
 * - search
 * - workMode
 * - status
 */
export const getAdminInternshipListService = async (filters = {}) => {
  try {
    const { page = 1, limit = 10, search, workMode, status } = filters;

    /* ---------------------------------------------------------------------- */
    /* Run database operations in parallel                                   */
    /* ---------------------------------------------------------------------- */

    const [internships, total, stats] = await Promise.all([
      getAdminInternships({
        page,
        limit,
        search,
        workMode,
        status,
      }),

      countAdminInternships({
        search,
        workMode,
        status,
      }),

      getAdminInternshipStats(),
    ]);

    /* ---------------------------------------------------------------------- */
    /* Final Response                                                         */
    /* ---------------------------------------------------------------------- */

    const PricingModel = (
      await import("../../content-management/models/pricing-model.model.js")
    ).default;
    const { loadDefaultPaidVisibilityDays } = await import(
      "../../../recruiter/helper/recruiterPlan.helper.js"
    );
    const defaultVisibilityDays = await loadDefaultPaidVisibilityDays(PricingModel);

    return {
      stats,
      internships: internships.map((item) =>
        normalizeExpiredOpportunity(item, "applicationDeadline", new Date(), defaultVisibilityDays),
      ),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    logger.error("Failed to fetch admin internships", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                    Get Admin Internship Details                            */
/* -------------------------------------------------------------------------- */

/**
 * Admin clicks "View".
 *
 * Returns complete internship details including:
 * - Internship information
 * - Company information
 * - Recruiter information
 * - Verification status
 */
export const getAdminInternshipDetailsService = async (internshipId) => {
  try {
    const internship = await getAdminInternshipById(internshipId);

    /* ---------------------------------------------------------------------- */
    /* Internship Not Found                                                   */
    /* ---------------------------------------------------------------------- */

    if (!internship) {
      throw new ApiError(404, "Internship not found.");
    }

    const PricingModel = (
      await import("../../content-management/models/pricing-model.model.js")
    ).default;
    const { loadDefaultPaidVisibilityDays } = await import(
      "../../../recruiter/helper/recruiterPlan.helper.js"
    );
    const defaultVisibilityDays = await loadDefaultPaidVisibilityDays(PricingModel);

    return normalizeExpiredOpportunity(
      internship,
      "applicationDeadline",
      new Date(),
      defaultVisibilityDays
    );
  } catch (error) {
    logger.error("Failed to fetch admin internship details", {
      internshipId,
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                  Update Admin Internship Status                            */
/* -------------------------------------------------------------------------- */

/**
 * Admin actions:
 *
 * PUBLISHED -> Approve
 * REJECTED  -> Reject
 * ON_HOLD   -> On Hold
 */
export const updateAdminInternshipStatusService = async (
  internshipId,
  status,
  options = {},
) => {
  try {
    const { reason = "", adminUserId = null, applicationDeadline } =
      typeof options === "string" ? { adminUserId: options } : options || {};
    const trimmedReason = String(reason || "").trim();

    /* ---------------------------------------------------------------------- */
    /* Check internship exists                                                */
    /* ---------------------------------------------------------------------- */

    const existingInternship = await getAdminInternshipById(internshipId);

    if (!existingInternship) {
      throw new ApiError(404, "Internship not found.");
    }

    const isExpiredInternship = isOpportunityExpired(existingInternship, "applicationDeadline");
    const isReopeningPaidInternship =
      status === INTERNSHIP_STATUS.PUBLISHED &&
      Boolean(existingInternship.isPaid) &&
      (existingInternship.status === INTERNSHIP_STATUS.CLOSED ||
        existingInternship.status === INTERNSHIP_STATUS.EXPIRED ||
        isExpiredInternship);

    if (
      isExpiredInternship &&
      !isReopeningPaidInternship &&
      (status === INTERNSHIP_STATUS.PUBLISHED ||
        status === INTERNSHIP_STATUS.UNDER_REVIEW ||
        status === INTERNSHIP_STATUS.RECHECK)
    ) {
      throw new ApiError(
        400,
        "This internship is already expired and cannot be approved or sent for recheck.",
      );
    }

    // Validate state transitions
    if (existingInternship.status !== status) {
      const allowed = ALLOWED_INTERNSHIP_TRANSITIONS[existingInternship.status] || [];
      if (!allowed.includes(status)) {
        throw new ApiError(
          400,
          `Invalid status transition from '${existingInternship.status}' to '${status}'. Allowed: ${allowed.join(", ") || "none"}`
        );
      }
    }

    if (status === INTERNSHIP_STATUS.REJECTED && trimmedReason.length < 5) {
      throw new ApiError(400, "Rejection reason must be at least 5 characters.");
    }

    // Enforce recruiter account status check before publishing
    if (status === INTERNSHIP_STATUS.PUBLISHED) {
      if (existingInternship.recruiterId) {
        const Recruiter = (await import("../../../recruiter/models/recruiter.model.js")).default;
        const recruiter = await Recruiter.findById(existingInternship.recruiterId);
        if (recruiter && recruiter.accountStatus !== "approved") {
          throw new ApiError(
            400,
            `Cannot publish internship: Recruiter account status is '${recruiter.accountStatus}'. Recruiter must be approved first.`
          );
        }
      }
    }

    const wasPublished = existingInternship.status === INTERNSHIP_STATUS.PUBLISHED;
    const isFirstPublish = status === INTERNSHIP_STATUS.PUBLISHED && !wasPublished;

    /* ---------------------------------------------------------------------- */
    /* Update status                                                           */
    /* ---------------------------------------------------------------------- */

    const extraFields = {};
    if (status === INTERNSHIP_STATUS.PUBLISHED) {
      const now = new Date();
      extraFields.publishedAt = existingInternship.publishedAt || now;

      if (existingInternship.isPaid && !existingInternship.paidExpiresAt) {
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
        const visibilityDays = resolvePaidVisibilityDays(paidPricing, existingInternship);
        extraFields.paidVisibilityDays = visibilityDays;
        extraFields.paidExpiresAt = computePaidVisibilityExpiresAt(
          extraFields.publishedAt,
          visibilityDays
        );
      }

      if (isReopeningPaidInternship) {
        const nextDeadline = applicationDeadline || existingInternship.applicationDeadline;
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
            ...(existingInternship.toObject?.() || existingInternship),
            paidExpiresAt: extraFields.paidExpiresAt || existingInternship.paidExpiresAt,
          },
          newDeadline: nextDeadline,
          paidPricing,
          now,
        });
        extraFields.applicationDeadline = parsedDeadline;
        extraFields.reopenedAt = now;
        extraFields.reopenHistory = [
          ...(Array.isArray(existingInternship.reopenHistory) ? existingInternship.reopenHistory : []),
          buildReopenHistoryEntry({
            record: existingInternship,
            newDeadline: parsedDeadline,
            deadlineField: "applicationDeadline",
            role: "ADMIN",
            userId: adminUserId,
            now,
          }),
        ];
      }
    } else if (
      status === INTERNSHIP_STATUS.CLOSED &&
      existingInternship.status !== INTERNSHIP_STATUS.CLOSED
    ) {
      extraFields.closedAt = new Date();
    }

    const updatedInternship = await updateAdminInternshipStatus(
      internshipId,
      status,
      { reason: trimmedReason, adminUserId, extraFields },
    );
if (!updatedInternship) {
  throw new ApiError(500, "Failed to update internship status.");
}

if (
  (wasPublished && status !== INTERNSHIP_STATUS.PUBLISHED) ||
  status === INTERNSHIP_STATUS.REJECTED
) {
  emitOpportunityRemoved({
    opportunityType: "INTERNSHIP",
    id: String(updatedInternship._id),
    status,
  });
}

emitOpportunityStatusChanged({
  opportunityType: "INTERNSHIP",
  id: String(updatedInternship._id),
  status,
});

if (status === INTERNSHIP_STATUS.REJECTED) {
  await notifyRecruiterPostRejected({
    previousStatus: existingInternship.status,
    recruiterId: existingInternship.recruiterId?._id || existingInternship.recruiterId,
    opportunityType: "INTERNSHIP",
    opportunityId: updatedInternship._id,
    title: existingInternship.title,
    reason: trimmedReason,
  });
} else if (status === INTERNSHIP_STATUS.RECHECK) {
  await notifyRecruiterPostRecheck({
    previousStatus: existingInternship.status,
    recruiterId: existingInternship.recruiterId?._id || existingInternship.recruiterId,
    opportunityType: "INTERNSHIP",
    opportunityId: updatedInternship._id,
    title: existingInternship.title,
    reason: trimmedReason,
  });
}

/* ---------------------------------------------------------------------- */
/* Clear public internship cache                                          */
/* ---------------------------------------------------------------------- */
/*
 * Status update is already saved in DB.
 * Cache failure should not block admin action.
 */
try {
  await invalidatePublicListCache();

  logger.info("Public internship cache invalidated", {
    internshipId,
    status,
  });
} catch (cacheError) {
  logger.error("Failed to invalidate public internship cache", {
    internshipId,
    status,
    message: cacheError.message,
  });
}
    /* ---------------------------------------------------------------------- */
    /* Send email only when Admin publishes internship                       */
    /* ---------------------------------------------------------------------- */

    if (isFirstPublish) {
      await notifyRecruiterPostApproved({
        previousStatus: existingInternship.status,
        recruiterId: existingInternship.recruiterId?._id || existingInternship.recruiterId,
        opportunityType: "INTERNSHIP",
        opportunityId: updatedInternship._id,
        title: existingInternship.title,
      });

      try {
        /* ------------------------------------------------------------------ */
        /* Get users who enabled Jobs & Internships emails                    */
        /* ------------------------------------------------------------------ */

        const users = await getUsersForInternshipNotifications();

        /* ------------------------------------------------------------------ */
        /* Send notification emails                                           */
        /* ------------------------------------------------------------------ */

        await Promise.allSettled(
          users.map((user) => {
            const template = opportunityPublishedTemplate(
              {
                ...updatedInternship,
                opportunityType: "internship",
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

        logger.info("Internship publication emails processed", {
          internshipId,
          recipientCount: users.length,
        });
      } catch (emailError) {
        /* ------------------------------------------------------------------ */
        /* Email failure should not affect internship publication             */
        /* ------------------------------------------------------------------ */

        logger.error("Failed to send internship publication emails", {
          internshipId,
          message: emailError.message,
        });
      }
    }

    return updatedInternship;
  } catch (error) {
    logger.error("Failed to update admin internship status", {
      internshipId,
      status,
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/*                  Delete Admin Internship (Soft Delete)                     */
/* -------------------------------------------------------------------------- */

export const deleteAdminInternshipService = async (
  internshipId,
  reason,
  adminUserId = null,
) => {
  const existingInternship = await getAdminInternshipById(internshipId);

  if (!existingInternship) {
    throw new ApiError(404, "Internship not found.");
  }

  if (existingInternship.status === INTERNSHIP_STATUS.DELETED) {
    throw new ApiError(400, "Internship post is already deleted.");
  }

  const trimmedReason = String(reason || "").trim();
  const deletedInternship = await softDeleteAdminInternship(internshipId, {
    reason: trimmedReason,
    deletedBy: adminUserId,
  });

  if (!deletedInternship) {
    throw new ApiError(500, "Failed to delete internship post.");
  }

  try {
    await invalidatePublicListCache();
  } catch (cacheError) {
    logger.error("Failed to invalidate public internship cache after delete", {
      internshipId,
      message: cacheError.message,
    });
  }

  emitOpportunityRemoved({
    opportunityType: "INTERNSHIP",
    id: String(deletedInternship._id),
    status: INTERNSHIP_STATUS.DELETED,
  });

  emitOpportunityStatusChanged({
    opportunityType: "INTERNSHIP",
    id: String(deletedInternship._id),
    status: INTERNSHIP_STATUS.DELETED,
  });

  await notifyRecruiterPostDeleted({
    previousStatus: existingInternship.status,
    recruiterId: existingInternship.recruiterId?._id || existingInternship.recruiterId,
    opportunityType: "INTERNSHIP",
    opportunityId: deletedInternship._id,
    title: existingInternship.title,
    reason: trimmedReason,
  });

  return deletedInternship;
};
