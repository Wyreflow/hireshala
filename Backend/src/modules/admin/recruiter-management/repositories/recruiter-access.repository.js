import mongoose from "mongoose";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import User from "../../../auth/models/user.model.js";
import Job, { JOB_STATUS } from "../../../job/models/job.model.js";
import Internship, { INTERNSHIP_STATUS } from "../../../internship/models/internship.model.js";
import RecruiterAccessAction, { ACCESS_STATUS } from "../models/recruiter-access-action.model.js";

const ACCESS_STATUSES = Object.values(ACCESS_STATUS);

export const findRecruiterForAccess = async (recruiterId) =>
  Recruiter.findById(recruiterId)
    .select("userId firstName lastName companyName personalEmail companyEmail")
    .lean();

export const findRecruiterByUserId = async (userId) => {
  const query = Recruiter.findOne({ userId });
  const selected = typeof query?.select === "function" ? query.select("_id portalExpiry") : query;
  return typeof selected?.lean === "function" ? selected.lean() : selected;
};

export const createAccessAction = async (data) => RecruiterAccessAction.create(data);

/** The newest entry that set an access status, or null when the account was never touched. */
export const findLatestAccessAction = async (recruiterId) =>
  RecruiterAccessAction.findOne({ recruiterId, resultingStatus: { $in: ACCESS_STATUSES } })
    .sort({ createdAt: -1 })
    .lean();

const latestPerRecruiter = (match) => [
  { $match: { resultingStatus: { $in: ACCESS_STATUSES }, ...match } },
  { $sort: { recruiterId: 1, createdAt: -1 } },
  {
    $group: {
      _id: "$recruiterId",
      status: { $first: "$resultingStatus" },
      reason: { $first: "$reason" },
      changedAt: { $first: "$createdAt" },
    },
  },
];

export const findLatestAccessActions = async (recruiterIds) => {
  if (!recruiterIds.length) return [];

  return RecruiterAccessAction.aggregate(latestPerRecruiter({ recruiterId: { $in: recruiterIds } }));
};

/** Recruiters whose newest access entry is "deleted". They are hidden from every admin list. */
export const findDeletedRecruiterIds = async () => {
  if (mongoose.connection?.readyState === 1) {
    const everDeletedIds = await RecruiterAccessAction.distinct("recruiterId", {
      resultingStatus: ACCESS_STATUS.DELETED,
    });
    if (!everDeletedIds.length) return [];

    const latest = await RecruiterAccessAction.aggregate([
      ...latestPerRecruiter({ recruiterId: { $in: everDeletedIds } }),
      { $match: { status: ACCESS_STATUS.DELETED } },
    ]);
    return latest.map((entry) => entry._id);
  }

  const latest = await RecruiterAccessAction.aggregate([
    ...latestPerRecruiter({}),
    { $match: { status: ACCESS_STATUS.DELETED } },
  ]);

  return latest.map((entry) => entry._id);
};

export const setUserActive = async (userId, isActive) =>
  User.findByIdAndUpdate(userId, { $set: { isActive } });

export const findPublishedPostIds = async (recruiterId) => {
  const [jobs, internships] = await Promise.all([
    Job.find({ recruiterId, status: JOB_STATUS.PUBLISHED }).select("_id").lean(),
    Internship.find({ recruiterId, status: INTERNSHIP_STATUS.PUBLISHED }).select("_id").lean(),
  ]);

  return {
    jobIds: jobs.map((job) => job._id),
    internshipIds: internships.map((internship) => internship._id),
  };
};

/** Moves the given posts from one status to another, leaving any other post alone. */
export const moveJobsAndInternships = async ({ jobIds, internshipIds }, from, to) => {
  await Promise.all([
    Job.updateMany({ _id: { $in: jobIds }, status: from.job }, { $set: { status: to.job } }),
    Internship.updateMany(
      { _id: { $in: internshipIds }, status: from.internship },
      { $set: { status: to.internship } }
    ),
  ]);
};

export const closeLivePosts = async (recruiterId) => {
  const live = [JOB_STATUS.PUBLISHED, JOB_STATUS.ON_HOLD];

  await Promise.all([
    Job.updateMany({ recruiterId, status: { $in: live } }, { $set: { status: JOB_STATUS.CLOSED } }),
    Internship.updateMany(
      { recruiterId, status: { $in: live } },
      { $set: { status: INTERNSHIP_STATUS.CLOSED } }
    ),
  ]);
};

/** The emails an account uses, read before they are given up. */
export const findAccountEmails = async (recruiter) => {
  const user = await User.findById(recruiter.userId).select("email").lean();

  return {
    user: user?.email || "",
    personal: recruiter.personalEmail || "",
    company: recruiter.companyEmail || "",
  };
};

/**
 * Frees the email addresses of a deleted account so the same person can sign up
 * again. The old records stay, under an address that can never receive mail.
 */
export const releaseAccountEmails = async (recruiter, emails) => {
  const placeholder = `deleted-${recruiter._id}@deleted.hireshala.invalid`;
  const recruiterUpdate = {};

  if (emails.personal) recruiterUpdate.personalEmail = placeholder;
  if (emails.company) recruiterUpdate.companyEmail = placeholder;

  await Promise.all([
    emails.user ? User.findByIdAndUpdate(recruiter.userId, { $set: { email: placeholder } }) : null,
    Object.keys(recruiterUpdate).length
      ? Recruiter.updateOne({ _id: recruiter._id }, { $set: recruiterUpdate })
      : null,
  ]);
};
