import Application from "../../../application/models/application.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";

export const findApplicationsByJobId = async (jobId) =>
  Application.find({ jobId })
    .sort({ appliedAt: -1 })
    .populate("candidateId", "firstName lastName email studentId createdAt lastLogin")
    .lean();

export const findCandidatesByUserIds = async (userIds) => {
  if (!userIds.length) return [];
  return Candidate.find({ userId: { $in: userIds } }).lean();
};
