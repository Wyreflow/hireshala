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
  notifyRecruiterPostDeleted,
} from "../../../job/events/opportunity.events.js";

const ALLOWED_INTERNSHIP_TRANSITIONS = {
  [INTERNSHIP_STATUS.DRAFT]: [INTERNSHIP_STATUS.UNDER_REVIEW, INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED],
  [INTERNSHIP_STATUS.UNDER_REVIEW]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED, INTERNSHIP_STATUS.ON_HOLD],
  [INTERNSHIP_STATUS.ON_HOLD]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.REJECTED, INTERNSHIP_STATUS.CLOSED],
  [INTERNSHIP_STATUS.PUBLISHED]: [INTERNSHIP_STATUS.CLOSED, INTERNSHIP_STATUS.ON_HOLD],
  [INTERNSHIP_STATUS.CLOSED]: [INTERNSHIP_STATUS.PUBLISHED, INTERNSHIP_STATUS.UNDER_REVIEW],
  [INTERNSHIP_STATUS.REJECTED]: [INTERNSHIP_STATUS.UNDER_REVIEW],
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

    return {
      stats,
      internships,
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

    return internship;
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
) => {
  try {
    /* ---------------------------------------------------------------------- */
    /* Check internship exists                                                */
    /* ---------------------------------------------------------------------- */

    const existingInternship = await getAdminInternshipById(internshipId);

    if (!existingInternship) {
      throw new ApiError(404, "Internship not found.");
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

    const isFirstPublish = status === INTERNSHIP_STATUS.PUBLISHED && existingInternship.status !== INTERNSHIP_STATUS.PUBLISHED;

    /* ---------------------------------------------------------------------- */
    /* Update status                                                           */
    /* ---------------------------------------------------------------------- */

    const updatedInternship = await updateAdminInternshipStatus(
      internshipId,
      status,
    );
if (!updatedInternship) {
  throw new ApiError(500, "Failed to update internship status.");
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

  await notifyRecruiterPostDeleted({
    recruiterId: existingInternship.recruiterId?._id || existingInternship.recruiterId,
    opportunityType: "INTERNSHIP",
    opportunityId: deletedInternship._id,
    title: existingInternship.title,
    reason: trimmedReason,
  });

  return deletedInternship;
};
