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
import LoginEvent from "../../../analytics/models/loginEvent.model.js";
import PublicVisit from "../../../analytics/models/publicVisit.model.js";
import { loadConfirmedPaymentSummaries } from "../../payment-management/repositories/payment-management.repository.js";
import { findDeletedRecruiterIds } from "../../recruiter-management/repositories/recruiter-access.repository.js";
import {
  getIstDateKeyBounds,
  getIstYearBounds,
} from "../utils/master-dashboard.utils.js";

const findLean = (Model, select = "", filter = {}) =>
  Model.find(filter).select(select).lean();

const canUseLiveQueryOptimizations = () =>
  mongoose.connection?.readyState === 1 && !User.find?.mock;

const canQueryAnalyticsModel = (Model) =>
  mongoose.connection?.readyState === 1 ||
  Model.find !== mongoose.Model.find;

const resolveAnalyticsLookbackStart = ({
  trafficStartDate = "",
  trafficEndDate = "",
  now = new Date(),
} = {}) => {
  const yearStart = getIstYearBounds(now).start;
  const rolling31dStart = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);
  let startMs = Math.min(yearStart.getTime(), rolling31dStart.getTime());

  for (const key of [trafficStartDate, trafficEndDate]) {
    const bounds = key ? getIstDateKeyBounds(key) : null;
    if (bounds && bounds.start.getTime() < startMs) {
      startMs = bounds.start.getTime();
    }
  }

  return new Date(startMs);
};

export const fetchMasterDashboardRawData = async ({
  trafficStartDate = "",
  trafficEndDate = "",
  now = new Date(),
} = {}) => {
  const useLiveOptimizations = canUseLiveQueryOptimizations();
  const analyticsLookbackStart = resolveAnalyticsLookbackStart({
    trafficStartDate,
    trafficEndDate,
    now,
  });

  const userFilter = useLiveOptimizations
    ? {
        $or: [
          { isActive: false },
          { lastLogin: { $gte: analyticsLookbackStart } },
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
    loginEvents,
    publicVisits,
  ] = await Promise.all([
    findLean(User, "role isActive lastLogin", userFilter),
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
      "recruiterId companyId status workMode workModes numberOfOpenings experience applicationEndDate isPaid plan postingPlan isManaged postedByType createdAt"
    ),
    findLean(
      Internship,
      "recruiterId companyId status isActive workMode workModes numberOfOpenings experience applicationDeadline isPaid plan postingPlan isManaged postedByType createdAt"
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
    canQueryAnalyticsModel(LoginEvent)
      ? findLean(LoginEvent, "userId portal loggedInAt", {
          loggedInAt: { $gte: analyticsLookbackStart },
        })
      : Promise.resolve([]),
    canQueryAnalyticsModel(PublicVisit)
      ? findLean(PublicVisit, "visitorKey visitedAt", {
          visitedAt: { $gte: analyticsLookbackStart },
        })
      : Promise.resolve([]),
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
    loginEvents,
    publicVisits,
  };
};
