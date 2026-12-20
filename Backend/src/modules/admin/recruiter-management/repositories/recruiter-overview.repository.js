import mongoose from "mongoose";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Company from "../../../company/models/company.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import Application from "../../../application/models/application.model.js";
import PricingModel from "../../content-management/models/pricing-model.model.js";

export const findRecruiterWithLogin = async (recruiterId) =>
  Recruiter.findById(recruiterId)
    .select("+recruiterUniqueId")
    .populate({ path: "userId", select: "email" })
    .lean();

/** The recruiter's company: the linked one, otherwise the one that points back at them. */
export const findRecruiterCompany = async (recruiter) => {
  if (recruiter.companyId) {
    const linked = await Company.findById(recruiter.companyId).lean();
    if (linked) return linked;
  }

  return Company.findOne({ recruiterId: recruiter._id }).lean();
};

export const findRecruiterJobs = async (recruiterId) =>
  Job.find({ recruiterId })
    .select("title status plan postingPlan isPaid employmentType createdAt")
    .lean();

export const findRecruiterInternships = async (recruiterId) =>
  Internship.find({ recruiterId })
    .select("title status plan postingPlan isPaid createdAt")
    .lean();

export const findFreeJobPricing = async () => {
  const canQuery =
    mongoose.connection.readyState === 1 ||
    PricingModel.findOne !== mongoose.Model.findOne;
  if (!canQuery) return null;
  return PricingModel.findOne({ key: "FREE_JOB_POST" }).lean();
};

const forPosts = ({ jobIds, internshipIds }) => ({
  $or: [{ jobId: { $in: jobIds } }, { internshipId: { $in: internshipIds } }],
});

export const countApplicationsForPosts = async (postIds) =>
  Application.countDocuments(forPosts(postIds));

export const findApplicationsWithStatus = async (postIds, statuses) =>
  Application.find({ status: { $in: statuses }, ...forPosts(postIds) })
    .sort({ updatedAt: -1 })
    .populate("candidateId", "firstName lastName email studentId")
    .lean();
