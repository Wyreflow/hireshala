import toast from "react-hot-toast";
import { getAdminJobs } from "../../../../services/admin/admin-jobs";
import { getAdminInternships } from "../../../../services/admin/admin-internships";
import { mapBackendJobs } from "../../PostedJobs/utils/jobMapper";
import { mapBackendInternships } from "../../PostedInternships/utils/internshipMapper";

export {
  REVIEW_QUEUE_UI_STATUSES,
  isInReviewQueue,
} from "../../../../components/admin/common/opportunityStatusTabs";

/**
 * Backend statuses of opportunities that are waiting on, or were turned down
 * by, the admin. Approved, closed, expired and on-hold items are not included.
 */
export const REVIEW_QUEUE_STATUSES = ["UNDER_REVIEW", "REJECTED", "RECHECK"];

export const REVIEW_JOB_QUEUE_STATUSES = ["UNDER_REVIEW", "REJECTED", "RECHECK"];

const PAGE_SIZE = 50; // backend maximum per request

const isUnsupportedRecheckError = (status, result) =>
  status === "RECHECK" &&
  (result?.error?.status === 400 ||
    String(result?.message || "").toLowerCase().includes("validation failed"));

const dedupeById = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = item?.id;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** All jobs in the review queue, or an error message. */
export const loadReviewJobs = async () => {
  const results = await Promise.all(
    REVIEW_JOB_QUEUE_STATUSES.map(async (status) => ({
      status,
      result: await getAdminJobs({ status }),
    }))
  );

  const failed = results.find(
    ({ status, result }) => !result.success && !isUnsupportedRecheckError(status, result)
  );
  if (failed) {
    return { items: [], error: failed.result.message || "Failed to load jobs" };
  }

  return {
    items: dedupeById(
      mapBackendJobs(
        results.flatMap(({ result }) => (result.success ? result.data?.data || [] : []))
      )
    ),
    error: "",
  };
};

const loadInternshipPages = async (status) => {
  const items = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const result = await getAdminInternships({ page, limit: PAGE_SIZE, status });
    if (!result.success) {
      if (isUnsupportedRecheckError(status, result)) {
        return { items: [], error: "" };
      }
      return { items: [], error: result.message || "Failed to load internships" };
    }
    const payload = result.data?.data;
    items.push(...(payload?.internships || []));
    totalPages = payload?.pagination?.totalPages || 1;
    page += 1;
  }

  return { items, error: "" };
};

/** All internships in the review queue, or an error message. */
export const loadReviewInternships = async () => {
  const results = await Promise.all(REVIEW_QUEUE_STATUSES.map(loadInternshipPages));

  const failed = results.find((result) => result.error);
  if (failed) {
    return { items: [], error: failed.error };
  }

  return {
    items: dedupeById(mapBackendInternships(results.flatMap((result) => result.items))),
    error: "",
  };
};

/**
 * Saves a status chosen in the UI. Resolves to the new UI status label, or
 * null when it was not saved (the reason is shown as a toast).
 */
export const saveStatusChange = async ({
  id,
  newStatus,
  reason,
  label,
  toBackendStatus,
  toUiStatus,
  update,
}) => {
  const backendStatus = toBackendStatus(newStatus);
  if (!backendStatus) {
    toast.error("Invalid status selected.");
    return null;
  }

  const trimmedReason = typeof reason === "string" ? reason.trim() : "";
  const result = trimmedReason
    ? await update(id, backendStatus, { reason: trimmedReason })
    : await update(id, backendStatus);
  if (!result.success) {
    toast.error(result.message || `Failed to update ${label.toLowerCase()} status`);
    return null;
  }

  const updatedStatus = toUiStatus(result.data?.data?.status) || newStatus;
  toast.success(`${label} status updated to "${updatedStatus}"`);
  return updatedStatus;
};
