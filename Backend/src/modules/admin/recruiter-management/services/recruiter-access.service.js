import ApiError from "../../../../utils/apiError.util.js";
import logger from "../../../../config/logger.config.js";
import {
  ACCOUNT_DELETED_CODE,
  RECRUITER_DELETED_MESSAGE,
  SUPPORT_CONTACT_HINT,
} from "../../../../constants/access.constant.js";
import { deleteRefreshToken } from "../../../../utils/refreshTokenRedis.util.js";
import { emitSessionRevoked } from "../../../../utils/sessionEvents.util.js";
import { createNotification } from "../../../notification/services/notification.service.js";
import { sendRecruiterAccessEmail } from "../../../../services/recruiter-email.service.js";
import { NOTIFICATION_TYPES } from "../../../notification/models/notification.model.js";
import { JOB_STATUS } from "../../../job/models/job.model.js";
import { INTERNSHIP_STATUS } from "../../../internship/models/internship.model.js";
import { ACCESS_ACTIONS, ACCESS_STATUS } from "../models/recruiter-access-action.model.js";
import {
  findRecruiterForAccess,
  findRecruiterByUserId,
  createAccessAction,
  findLatestAccessAction,
  findLatestAccessActions,
  setUserActive,
  findPublishedPostIds,
  moveJobsAndInternships,
  closeLivePosts,
  findAccountEmails,
  releaseAccountEmails,
} from "../repositories/recruiter-access.repository.js";

const { ACTIVE, BLOCKED, BLACKLISTED, DELETED } = ACCESS_STATUS;

/** Which accounts each action may start from, and where it leaves them. */
const TRANSITIONS = {
  [ACCESS_ACTIONS.BLOCK]: { from: [ACTIVE], to: BLOCKED },
  [ACCESS_ACTIONS.UNBLOCK]: { from: [BLOCKED], to: ACTIVE },
  [ACCESS_ACTIONS.BLACKLIST]: { from: [ACTIVE, BLOCKED], to: BLACKLISTED },
  [ACCESS_ACTIONS.UNBLACKLIST]: { from: [BLACKLISTED], to: ACTIVE },
  [ACCESS_ACTIONS.DELETE]: { from: [ACTIVE, BLOCKED, BLACKLISTED], to: DELETED },
};

const REASON_REQUIRED = new Set([
  ACCESS_ACTIONS.BLOCK,
  ACCESS_ACTIONS.BLACKLIST,
  ACCESS_ACTIONS.DELETE,
]);

const HIDES_POSTS = new Set([ACCESS_ACTIONS.BLOCK, ACCESS_ACTIONS.BLACKLIST]);
const RESTORES_POSTS = new Set([ACCESS_ACTIONS.UNBLOCK, ACCESS_ACTIONS.UNBLACKLIST]);

const SUPPORT_HINT = SUPPORT_CONTACT_HINT;

const withReason = (reason) => (reason ? ` Reason: ${reason}.` : "");

/** The message a recruiter sees when they try to sign in, or keep using, a closed account. */
export const buildAccessMessage = (status, reason) => {
  if (status === BLOCKED) {
    return `Your account has been blocked by HireShala.${withReason(reason)} ${SUPPORT_HINT}`;
  }
  if (status === BLACKLISTED) {
    return `Your account has been permanently restricted by HireShala.${withReason(reason)} ${SUPPORT_HINT}`;
  }
  if (status === DELETED) {
    return RECRUITER_DELETED_MESSAGE;
  }
  return null;
};

const mergeIds = (first = [], second = []) => {
  const seen = new Map();
  [...first, ...second].forEach((id) => seen.set(String(id), id));
  return [...seen.values()];
};

const notifyRecruiter = async (userId, title, message, metadata) => {
  if (!userId) return;

  try {
    await createNotification({
      recipient: userId,
      title,
      message,
      type: NOTIFICATION_TYPES.ACCOUNT_STATUS_UPDATED,
      metadata,
    });
  } catch (error) {
    // The admin action already succeeded; a missed notification must not undo it.
    logger.warn("Recruiter notification failed", { message: error.message });
  }
};

const hiddenPosts = async (action, recruiterId, previous) => {
  const carried = {
    jobIds: previous?.hiddenJobIds || [],
    internshipIds: previous?.hiddenInternshipIds || [],
  };

  if (!HIDES_POSTS.has(action)) return carried;

  const published = await findPublishedPostIds(recruiterId);

  return {
    jobIds: mergeIds(carried.jobIds, published.jobIds),
    internshipIds: mergeIds(carried.internshipIds, published.internshipIds),
  };
};

const applyPostChanges = async (action, recruiterId, hidden) => {
  if (HIDES_POSTS.has(action)) {
    await moveJobsAndInternships(
      hidden,
      { job: JOB_STATUS.PUBLISHED, internship: INTERNSHIP_STATUS.PUBLISHED },
      { job: JOB_STATUS.ON_HOLD, internship: INTERNSHIP_STATUS.ON_HOLD }
    );
  } else if (RESTORES_POSTS.has(action)) {
    await moveJobsAndInternships(
      hidden,
      { job: JOB_STATUS.ON_HOLD, internship: INTERNSHIP_STATUS.ON_HOLD },
      { job: JOB_STATUS.PUBLISHED, internship: INTERNSHIP_STATUS.PUBLISHED }
    );
  } else if (action === ACCESS_ACTIONS.DELETE) {
    await closeLivePosts(recruiterId);
  }
};

export const applyRecruiterAccessAction = async ({ recruiterId, action, reason, adminId }) => {
  const transition = TRANSITIONS[action];

  if (!transition) {
    throw new ApiError(400, "Invalid access action");
  }

  const cleanReason = String(reason || "").trim();

  if (REASON_REQUIRED.has(action) && cleanReason.length < 3) {
    throw new ApiError(400, "A reason is required for this action");
  }

  const recruiter = await findRecruiterForAccess(recruiterId);

  if (!recruiter) {
    throw new ApiError(404, "Recruiter not found");
  }

  const latest = await findLatestAccessAction(recruiterId);
  const current = latest?.resultingStatus || ACTIVE;

  if (!transition.from.includes(current)) {
    throw new ApiError(409, `This account is already ${current}, so it cannot be ${action}ed`);
  }

  const hidden = await hiddenPosts(action, recruiterId, latest);
  const restoring = RESTORES_POSTS.has(action);
  const deleting = action === ACCESS_ACTIONS.DELETE;
  const releasedEmails = deleting ? await findAccountEmails(recruiter) : undefined;

  // The log is the record of truth, so it is written before anything it describes.
  await createAccessAction({
    recruiterId,
    action,
    resultingStatus: transition.to,
    reason: cleanReason,
    performedBy: adminId || null,
    hiddenJobIds: restoring ? [] : hidden.jobIds,
    hiddenInternshipIds: restoring ? [] : hidden.internshipIds,
    releasedEmails,
  });

  await setUserActive(recruiter.userId, transition.to === ACTIVE);
  await applyPostChanges(action, recruiterId, hidden);

  // A deleted recruiter must be able to sign up again with the same email,
  // and any active session or refresh token must be terminated immediately.
  if (deleting) {
    await releaseAccountEmails({ ...recruiter, _id: recruiterId }, releasedEmails);
    if (recruiter.userId) {
      await deleteRefreshToken(String(recruiter.userId));
      emitSessionRevoked(String(recruiter.userId), ACCOUNT_DELETED_CODE);
    }
  }

  if (transition.to === ACTIVE) {
    await notifyRecruiter(
      recruiter.userId,
      "Account access restored",
      "Your HireShala account access has been restored. You can use your recruiter portal again.",
      { action }
    );
  }

  void sendRecruiterAccessEmail({
    recruiterId,
    accessStatus: transition.to,
    reason: cleanReason,
    // A deleted account no longer holds its real address, so pass the one saved earlier.
    to: releasedEmails?.user,
  });

  return { recruiterId, accessStatus: transition.to, accessReason: cleanReason };
};

/** Records a verification rejection with its reason and tells the recruiter why. */
export const recordRecruiterRejection = async ({ recruiterId, userId, reason, adminId }) => {
  const cleanReason = String(reason || "").trim();

  if (!cleanReason) return;

  try {
    await createAccessAction({
      recruiterId,
      action: ACCESS_ACTIONS.REJECT,
      resultingStatus: null,
      reason: cleanReason,
      performedBy: adminId || null,
    });
  } catch (error) {
    // The status is already saved; losing the history entry must not fail the rejection.
    logger.warn("Recruiter rejection was not recorded", { message: error.message });
  }

  await notifyRecruiter(
    userId,
    "Profile verification rejected",
    `Your recruiter profile could not be verified. Reason: ${cleanReason}. Please update your details or contact the HireShala team.`,
    { action: ACCESS_ACTIONS.REJECT }
  );
};

/** Current access state of each recruiter, keyed by recruiter id. Untouched accounts are active. */
export const getAccessSummaries = async (recruiterIds) => {
  const entries = await findLatestAccessActions(recruiterIds);
  const summaries = new Map(
    entries.map((entry) => [String(entry._id), { status: entry.status, reason: entry.reason || "" }])
  );

  return (recruiterId) => summaries.get(String(recruiterId)) || { status: ACTIVE, reason: "" };
};

/** The sign-in message for a closed recruiter account, or null when nothing was closed. */
export const getAccessBlockMessage = async (userId) => {
  const recruiter = await findRecruiterByUserId(userId);

  if (!recruiter) return null;

  const latest = await findLatestAccessAction(recruiter._id);

  return latest ? buildAccessMessage(latest.resultingStatus, latest.reason) : null;
};
/** Throws 403 if recruiter account was deleted, or 401 if Managed Hiring portal access has expired. */
export const verifyRecruiterPortalExpiry = async (userId) => {
  const recruiter = await findRecruiterByUserId(userId);

  if (recruiter) {
    const latest = await findLatestAccessAction(recruiter._id);
    if (latest?.resultingStatus === DELETED) {
      throw new ApiError(403, RECRUITER_DELETED_MESSAGE, ACCOUNT_DELETED_CODE);
    }
  }

  if (recruiter?.portalExpiry) {
    const expiryDate = new Date(recruiter.portalExpiry);
    if (!Number.isNaN(expiryDate.getTime()) && expiryDate <= new Date()) {
      throw new ApiError(
        401,
        "Managed Hiring portal access has expired. Please contact the administrator.",
        "PORTAL_ACCESS_EXPIRED"
      );
    }
  }
};