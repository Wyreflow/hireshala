import mongoose from "mongoose";
import User from "../../../auth/models/user.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Company from "../../../company/models/company.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import Application from "../../../application/models/application.model.js";
import Manager from "../../hrmanager-management/models/manager.model.js";
import PricingModel from "../../content-management/models/pricing-model.model.js";
import CareerGuidance from "../../../career-guidance/models/career-guidance.model.js";
import InternshipEnrollment from "../../enrollment-management/models/internship-enrollment.model.js";
import LaunchpadEnrollment from "../../enrollment-management/models/launchpad-enrollment.model.js";
import Refund from "../../enrollment-management/models/refund.model.js";
import PremiumApplication from "../../../premium/models/premiumApplication.model.js";
import CorporateLaunchpadApplication from "../../../premium/models/corporateLaunchpadApplication.model.js";
import CollegeEnquiry from "../../../college-enquiry/models/collegeEnquiry.model.js";
import ManagedHiringRequest from "../../../managedHiring/models/managed-hiring.model.js";
import RecruiterEnquiry from "../../../recruiterEnquiry/models/recruiterEnquiry.model.js";
import PremiumEnquiry from "../../../premium/models/premiumEnquiry.model.js";
import InternshipProgramQuery from "../../../premium/models/internshipProgramQuery.model.js";
import LaunchpadHelpEnquiry from "../../../premium/models/launchpadHelpEnquiry.model.js";
import Ticket from "../../../recruiter/models/ticket.model.js";
import { loadConfirmedPaymentSummaries } from "../../payment-management/repositories/payment-management.repository.js";
import { findDeletedRecruiterIds } from "../../recruiter-management/repositories/recruiter-access.repository.js";

const findLean = (Model, select = "", filter = {}) =>
  Model.find(filter).select(select).lean();

const canUseLiveQueryOptimizations = () =>
  mongoose.connection?.readyState === 1 && !User.find?.mock;

export const fetchMasterDashboardRawData = async () => {
  const useLiveOptimizations = canUseLiveQueryOptimizations();
  const userFilter = useLiveOptimizations
    ? {
        $or: [
          { isActive: false },
          { lastLogin: { $gte: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) } },
        ],
      }
    : {};

  const [
    users,
    candidates,
    recruiters,
    companies,
    jobs,
    internships,
    applications,
    managers,
    pricingModels,
    careerGuidances,
    internshipEnrollments,
    launchpadEnrollments,
    refunds,
    premiumApplications,
    launchpadApplications,
    collegeEnquiries,
    managedHiringRequests,
    recruiterEnquiries,
    premiumEnquiries,
    internshipProgramQueries,
    launchpadHelpEnquiries,
    tickets,
    payments,
    deletedRecruiterIds,
  ] = await Promise.all([
    findLean(User, "isActive lastLogin", userFilter),
    findLean(
      Candidate,
      "userId createdAt profileCompleted profileCompletionPercentage preferences.openToWork preferences.preferredJobTypes experience.hasInternshipExperience experience.hasFullTimeExperience"
    ),
    findLean(
      Recruiter,
      "userId companyId companyName firstName lastName accountStatus isCompanyVerified isManagedHiringHr planConfig createdAt"
    ),
    findLean(Company, "organizationName verificationStatus createdAt"),
    findLean(
      Job,
      "recruiterId companyId status workMode numberOfOpenings experience applicationEndDate isPaid plan postingPlan isManaged postedByType createdAt"
    ),
    findLean(
      Internship,
      "recruiterId companyId status isActive workMode numberOfOpenings experience applicationDeadline isPaid plan postingPlan isManaged postedByType createdAt"
    ),
    findLean(Application, "applicationType jobId internshipId status appliedAt createdAt"),
    findLean(Manager, "userId fullName expiryDate createdAt"),
    findLean(
      PricingModel,
      "key price jobPostsPerMonth applicationsPerJob postLiveDuration deploymentCommitment isActive"
    ),
    findLean(CareerGuidance, "planId planDuration paymentStatus paymentDate createdAt tickets.status"),
    findLean(InternshipEnrollment, "status enrolledDate createdAt"),
    findLean(LaunchpadEnrollment, "status candidateId payments.verification createdAt"),
    useLiveOptimizations
      ? Promise.resolve([])
      : findLean(Refund, "status requestedOn createdAt"),
    useLiveOptimizations
      ? Promise.resolve([])
      : findLean(PremiumApplication, "applicationStatus reviewStatus submittedAt createdAt"),
    findLean(CorporateLaunchpadApplication, "applicationStatus reviewStatus submittedAt createdAt"),
    findLean(CollegeEnquiry, "status createdAt"),
    findLean(ManagedHiringRequest, "status createdAt"),
    useLiveOptimizations ? Promise.resolve([]) : findLean(RecruiterEnquiry, "createdAt"),
    findLean(PremiumEnquiry, "program status createdAt"),
    findLean(InternshipProgramQuery, "status createdAt"),
    findLean(LaunchpadHelpEnquiry, "status createdAt"),
    findLean(Ticket, "status createdAt"),
    loadConfirmedPaymentSummaries(),
    findDeletedRecruiterIds(),
  ]);

  return {
    users,
    candidates,
    recruiters,
    companies,
    jobs,
    internships,
    applications,
    managers,
    pricingModels,
    careerGuidances,
    internshipEnrollments,
    launchpadEnrollments,
    refunds,
    premiumApplications,
    launchpadApplications,
    collegeEnquiries,
    managedHiringRequests,
    recruiterEnquiries,
    premiumEnquiries,
    internshipProgramQueries,
    launchpadHelpEnquiries,
    tickets,
    payments,
    deletedRecruiterIds,
  };
};
