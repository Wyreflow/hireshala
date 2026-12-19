import * as jobRepository from "../../../job/repositories/job.repository.js";
import ApiError from "../../../../utils/apiError.util.js";
import {
  findApplicationsByJobId,
  findCandidatesByUserIds,
} from "../repositories/job-applicants.repository.js";
import { mapJobApplicant, summariseApplicants } from "../utils/job-applicants.utils.js";

const extractApplicationUserId = (application) => {
  const ref = application?.candidateId;
  if (!ref) return null;
  if (typeof ref === "object" && !ref._bsontype) {
    return ref._id || null;
  }
  return ref;
};

/**
 * Turns raw applications into the rows and counts the admin Applications popup
 * shows. Shared by the job and internship applicants endpoints.
 */
export const buildApplicantsPayload = async (applications, opportunityTitle) => {
  const userIds = applications.map(extractApplicationUserId).filter(Boolean);
  const candidates = await findCandidatesByUserIds(userIds);
  const candidateByUserId = new Map(candidates.map((c) => [String(c.userId), c]));

  const applicants = applications.map((application) => {
    const appUserId = extractApplicationUserId(application);
    return mapJobApplicant(
      application,
      appUserId ? candidateByUserId.get(String(appUserId)) : undefined,
      opportunityTitle
    );
  });

  return { applicants, summary: summariseApplicants(applicants) };
};

export const getJobApplicantsService = async (jobId) => {
  const job = await jobRepository.findJobById(jobId);

  if (!job) {
    throw new ApiError(404, "Job not found");
  }

  const applications = await findApplicationsByJobId(jobId);

  return buildApplicantsPayload(applications, job.title);
};
