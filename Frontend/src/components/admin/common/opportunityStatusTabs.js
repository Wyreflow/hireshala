import toast from "react-hot-toast";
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

const resolveReasonField = ({ explicit, updatedStatus, targetStatus, alternateStatus, reason, currentValue, isClearing }) => {
  if (explicit !== undefined) return explicit;
  if (updatedStatus === targetStatus && reason) return reason;
  if (isClearing || updatedStatus === alternateStatus) return "";
  return currentValue;
};

/**
 * Updates one item's status (and rejectionReason) in an Admin list state array.
 */
export const applyOpportunityStatusUpdate = (
  setItems,
  id,
  updatedStatus,
  { reason = "", updatedDoc } = {}
) => {
  setItems((prev) =>
    prev.map((item) => {
      if (item.id !== id) return item;
      const isClearing = updatedStatus === "Under Review" || updatedStatus === "Live";
      const nextRejectionReason = resolveReasonField({
        explicit: updatedDoc?.rejectionReason,
        updatedStatus,
        targetStatus: "Rejected",
        alternateStatus: "Recheck",
        reason,
        currentValue: item.rejectionReason,
        isClearing,
      });
      const nextRecheckReason = resolveReasonField({
        explicit: updatedDoc?.recheckReason,
        updatedStatus,
        targetStatus: "Recheck",
        alternateStatus: "Rejected",
        reason,
        currentValue: item.recheckReason,
        isClearing,
      });

      return {
        ...item,
        status: updatedStatus,
        ...(nextRejectionReason !== undefined
          ? { rejectionReason: nextRejectionReason }
          : {}),
        ...(nextRecheckReason !== undefined
          ? { recheckReason: nextRecheckReason }
          : {}),
      };
    })
  );
};

/**
 * Shared Admin status transition handler used by PostedJobs and PostedInternships.
 */
export const performOpportunityStatusUpdate = async ({
  id,
  newStatus,
  extra = {},
  label,
  toBackendStatus,
  toUiStatus,
  updateApi,
  setItems,
}) => {
  const backendStatus = toBackendStatus(newStatus);
  if (!backendStatus) {
    toast.error("Invalid status selected.");
    return false;
  }

  const reason = typeof extra?.reason === "string" ? extra.reason.trim() : "";
  const res = reason
    ? await updateApi(id, backendStatus, { reason })
    : await updateApi(id, backendStatus);
  if (!res.success) {
    toast.error(res.message || `Failed to update ${label.toLowerCase()} status`);
    return false;
  }

  const updatedDoc = res.data?.data;
  const updatedStatus = toUiStatus(updatedDoc?.status) || newStatus;
  applyOpportunityStatusUpdate(setItems, id, updatedStatus, { reason, updatedDoc });
  toast.success(`${label} status updated to "${updatedStatus}"`);
  return true;
};
