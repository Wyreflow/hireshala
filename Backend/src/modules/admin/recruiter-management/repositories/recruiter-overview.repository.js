import mongoose from "mongoose";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Company, { COMPANY_VERIFICATION_STATUS } from "../../../company/models/company.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import Application from "../../../application/models/application.model.js";
import PricingModel from "../../content-management/models/pricing-model.model.js";
import { escapeRegExp } from "../../../../utils/regex.util.js";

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

/** Checks whether any verified Partner Companies directory entry matches `companyName`. */
export const findListedPartnerCompanyByName = async (companyName) => {
  const normalized = typeof companyName === "string" ? companyName.trim().replace(/\s+/g, " ") : "";
  if (!normalized) return null;

  const canQuery =
    mongoose.connection.readyState === 1 ||
    Company.findOne !== mongoose.Model.findOne;
  if (!canQuery) return null;

  const escapedWords = normalized
    .slice(0, 200)
    .split(" ")
    .map((word) => escapeRegExp(word));

  return Company.findOne({
    organizationName: { $regex: new RegExp(`^${escapedWords.join(String.raw`\s+`)}$`, "i") },
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: { $ne: false },
  })
    .select("verificationStatus showInDirectory")
    .lean();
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
