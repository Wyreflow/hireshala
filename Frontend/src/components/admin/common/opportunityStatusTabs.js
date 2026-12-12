import { isDeadlineExpired } from "../../../utils/helper/opportunityFormatter";

/**
 * Which status filter tabs the admin job / internship tables show.
 * - Posted Jobs / Posted Internships: opportunities that already have a decision outcome.
 * - Under Review: opportunities still waiting for, or turned down by, the admin.
 */
export const DECIDED_STATUS_TABS = ["All", "Approved / Live", "Expired", "Closed"];

export const REVIEW_STATUS_TABS = ["All", "Under Review", "Rejected", "Recheck"];

/** UI statuses of opportunities that still need an admin decision or were turned down. */
export const REVIEW_QUEUE_UI_STATUSES = ["Under Review", "Rejected", "Recheck"];

/** True for items that belong on the Under Review page, not on the Posted pages. */
export const isInReviewQueue = (item) => REVIEW_QUEUE_UI_STATUSES.includes(item.status);

/**
 * Returns an expired notice when an opportunity's status is Expired so Admin
 * clearly sees the listing is already expired instead of Approve / Recheck actions.
 */
export const getExpiredDeadlineNote = (status, rawDeadline, entityLabel = "post") => {
  if (String(status || "").trim().toLowerCase() !== "expired") return "";
  if (rawDeadline && isDeadlineExpired(rawDeadline)) {
    return `This ${entityLabel} is already expired (application deadline has passed).`;
  }
  return `This ${entityLabel} is already expired.`;
};
