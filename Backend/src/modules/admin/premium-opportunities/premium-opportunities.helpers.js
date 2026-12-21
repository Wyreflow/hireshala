import { JOB_POSTED_BY_TYPES } from "../../job/models/job.model.js";
import { INTERNSHIP_POSTED_BY_TYPES } from "../../internship/models/internship.model.js";

export const isPremiumRecord = (record) => {
  const recruiter =
    record.recruiterId && typeof record.recruiterId === "object"
      ? record.recruiterId
      : {};

  return (
    record.isManaged === true ||
    recruiter.isManagedHiringHr === true ||
    recruiter.isAdminManaged === true ||
    Boolean(recruiter.managedHiringHrId) ||
    record.badge === "Managed by Hireshala" ||
    record.postedByType === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    record.postedByType === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    String(record.postingPlan || "").toUpperCase() === "PREMIUM" ||
    String(record.plan || "").toUpperCase() === "PREMIUM"
  );
};

const getTimestamp = (value) => {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const buildPremiumOpportunityIdMap = (records) =>
  new Map(
    [...records]
      .sort((a, b) => {
        const timeDiff =
          getTimestamp(a.record.createdAt || a.record.publishedAt) -
          getTimestamp(b.record.createdAt || b.record.publishedAt);
        if (timeDiff !== 0) return timeDiff;
        return String(a.record._id || "").localeCompare(
          String(b.record._id || "")
        );
      })
      .map(({ record }, index) => [String(record._id), `HSPO${index + 1}`])
  );
