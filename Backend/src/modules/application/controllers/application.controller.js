import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import applicationService from "../services/application.service.js";
import Notification from "../../notification/models/notification.model.js";
import { createNotification } from "../../notification/services/notification.service.js";
import { NOTIFICATION_TYPES } from "../../notification/models/notification.model.js";
import { detectOwnershipViolation } from "../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

/**
 * @desc    Create an application for a job or internship
 * @route   POST /api/applications
 * @access  Private (Candidate)
 */


export const createApplicationController = asyncHandler(
  async (req, res) => {
    const candidateId = req.user.id

    const application = await applicationService.applyForOpportunity(
      candidateId,
      req.body
    );

    return res.status(201).json(
      new ApiResponse(
        201,
        {
          applicationId: application._id,
          applicationCode: application.applicationCode,
          status: application.status,
        },
        `Successfully applied for ${application.applicationType.toLowerCase()}`
      )
    );
  }
);

/**
 * @desc    Get candidate's applications
 * @route   GET /api/v1/applications
 * @access  Private (Candidate)
 */
export const getCandidateApplicationsController = asyncHandler(
  async (req, res) => {
    const candidateId = req.user.id;
    const { type, page, limit } = req.validatedQuery;

    const data = await applicationService.getApplications(
      candidateId,
      type,
      page,
      limit,
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        data,
        "Applications fetched successfully."
      )
    );
  }
);

/**
 * @desc    Get application details
 * @route   GET /api/v1/applications/:id
 * @access  Private (Candidate)
 */
export const getApplicationDetailsController = asyncHandler(
  async (req, res) => {
    const candidateId = req.user.id; 
    const applicationId = req.params.applicationId || req.params.id;

    if (!applicationId || !mongoose.Types.ObjectId.isValid(applicationId)) {
      throw new ApiError(404, "Application not found.", "APPLICATION_NOT_FOUND");
    }

    const application = await applicationService.getApplicationDetails(
      applicationId
    );

    if (!application) {
      throw new ApiError(404, "Application not found.", "APPLICATION_NOT_FOUND");
    }

    const appCandidateId = application.candidateId?._id || application.candidateId;
    if (String(appCandidateId) !== String(candidateId)) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user: req.user,
            resourceType: "APPLICATION",
            resourceId: application._id || applicationId,
            ownerExists: Boolean(appCandidateId),
            isCrossTenant: false,
            decisionSource: "application.controller.getApplicationDetailsController",
            reason: "APPLICATION_NOT_CANDIDATE_OWNER",
            req,
          }),
        "application.controller.getApplicationDetails",
      );
      throw new ApiError(403, "You are not authorized to view this application.", "FORBIDDEN");
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        application,
        "Application details fetched successfully."
      )
    );
  }
);

/**
 * @desc    Get application summary for candidate
 * @route   GET /api/applications/summary
 * @access  Private (Candidate)
 */
export const getApplicationSummaryController = asyncHandler(
  async (req, res) => {
    const candidateId = req.user.id;

    const data = await applicationService.getApplicationSummary(
      candidateId
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        data,
        "Application summary fetched successfully."
      )
    );
  }
);


// ----------------------------------------------------------- //
//      Recruiter Specific Controllers                         //
// ----------------------------------------------------------- //




/**
 * @desc    Get recruiter application statistics
 * @route   GET /api/applications/recruiter/stats
 * @access  Private (Recruiter)
 */
export const getRecruiterApplicationStatsController = asyncHandler(
  async (req, res) => {

    const recruiterId = req.user.id; // Assuming recruiter ID is available in req.user
    const { jobId, internshipId, applicationType, type } = req.validatedQuery || req.query || {};

    const stats = await applicationService.getRecruiterApplicationStats(
      recruiterId,
      {
        jobId: jobId || undefined,
        internshipId: internshipId || undefined,
        applicationType: applicationType || type || undefined,
      }
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        stats,
        "Application statistics fetched successfully."
      )
    );
  }
);



/**
 * @desc    Get recruiter's job/internship applications
 * @route   GET /api/applications/recruiter/applications
 * @access  Private (Recruiter)
 */
export const getRecruiterApplicationsController = asyncHandler(
  async (req, res) => {

    const recruiterId = req.user.id;
    const query = req.validatedQuery || req.query;
    const {
      applicationType: requestedType,
      type,
      page = 1,
      limit = 10,
      status,
      search,
      jobId,
      job,
    } = query;
    const applicationType = requestedType || type;

    const result = await applicationService.getRecruiterJobApplications({
      recruiterId,
      applicationType,
      page: Number(page),
      limit: Number(limit),
      status,
      search,
      jobId: jobId || (job && job !== "All" ? job : undefined),
    });

    return res.status(200).json(
      new ApiResponse(
        200,
        result,
        "Recruiter applications fetched successfully."
      )
    );
  }
);

/**
 * @desc    Get candidate profile from application
 * @route   GET /api/applications/:id/candidate-profile
 * @access  Private (Recruiter)
 */
export const getCandidateProfileController = asyncHandler(
  async (req, res) => {
    const applicationId = req.params.applicationId || req.params.id;

    const candidateProfile = await applicationService.getCandidateProfile(
      applicationId,
      req.user.id,
    );

    if (!candidateProfile) {
      return res.status(404).json(
        new ApiResponse(
          404,
          null,
          "Candidate profile not found."
        )
      );
    }

    const application = await applicationService.getApplicationDetails(applicationId);
    const recentlyNotified = await Notification.exists({
      recipient: application.candidateId,
      type: NOTIFICATION_TYPES.PROFILE_VIEWED,
      "metadata.applicationId": String(applicationId),
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });

    if (!recentlyNotified) {
      await createNotification({
        recipient: application.candidateId,
        title: "Profile Viewed",
        message: "A recruiter viewed your profile and resume.",
        type: NOTIFICATION_TYPES.PROFILE_VIEWED,
        metadata: { applicationId, recruiterId: req.user.id, action: "VIEW_PROFILE" },
      });
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        candidateProfile,
        "Candidate profile fetched successfully."
      )
    );
  }
);

/**
 * @desc    Update application status
 * @route   PATCH /api/applications/:id/status
 * @access  Private (Recruiter)
 */
export const updateApplicationStatusController = asyncHandler(
  async (req, res) => {
    const recruiterId = req.user.id;
    const applicationId = req.params.applicationId || req.params.id;
    const { status, note, joiningDate, workMode, joiningWorkMode } = req.body;

    const updatedApplication = await applicationService.updateApplicationStatus(
      applicationId,
      recruiterId,
      status,
      note,
      joiningDate,
      joiningWorkMode || workMode,
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          applicationId: updatedApplication._id,
          status: updatedApplication.status,
          statusHistory: updatedApplication.statusHistory,
          joiningDate: updatedApplication.joiningDate,
          joiningWorkMode: updatedApplication.joiningWorkMode,
        },
        `Application status updated to ${status} successfully.`
      )
    );
  }
);

/**
 * @desc    Get shortlisted candidates for recruiter
 * @route   GET /api/v1/applications/recruiter/shortlisted
 * @access  Private (Recruiter)
 */
export const getShortlistedCandidatesController = asyncHandler(
  async (req, res) => {
    const recruiterId = req.user.id;
    const query = req.validatedQuery || req.query || {};
    const {
      applicationType,
      type,
      page = 1,
      limit = 100,
      search,
      jobId,
      job,
    } = query;

    const result = await applicationService.getRecruiterJobApplications({
      recruiterId,
      applicationType: applicationType || type,
      page: Number(page),
      limit: Number(limit),
      status: "SHORTLISTED",
      search,
      jobId: jobId || (job && job !== "All" ? job : undefined),
    });

    const applications = result.applications || [];
    const total = result.pagination?.total ?? applications.length;
    const jobs = applications.filter((a) => {
      const isJobType = a.applicationType === "JOB";
      const hasJobId = !!a.jobId;
      return isJobType || hasJobId;
    }).length;
    const internships = applications.filter((a) => {
      const isInternType = a.applicationType === "INTERNSHIP";
      const hasInternId = !!a.internshipId;
      return isInternType || hasInternId;
    }).length;

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          ...result,
          shortlistedCandidates: applications,
          candidates: applications,
          stats: {
            total,
            jobs,
            internships,
          },
        },
        "Shortlisted candidates fetched successfully."
      )
    );
  }
);

/**
 * @desc    Mark candidate as Shortlisted
 * @route   PATCH /api/v1/applications/recruiter/applications/:id/shortlist
 * @access  Private (Recruiter)
 */
export const shortlistCandidateController = asyncHandler(
  async (req, res) => {
    const recruiterId = req.user.id;
    const applicationId = req.params.applicationId || req.params.id;

    const updatedApplication = await applicationService.updateApplicationStatus(
      applicationId,
      recruiterId,
      "SHORTLISTED"
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          applicationId: updatedApplication._id,
          status: updatedApplication.status,
          statusHistory: updatedApplication.statusHistory,
        },
        "Candidate shortlisted successfully."
      )
    );
  }
);

/**
 * @desc    Get selected candidates for recruiter
 * @route   GET /api/v1/applications/recruiter/selected
 * @access  Private (Recruiter)
 */
export const getSelectedCandidatesController = asyncHandler(
  async (req, res) => {
    const recruiterId = req.user.id;
    const query = req.validatedQuery || req.query || {};
    const {
      applicationType,
      type,
      page = 1,
      limit = 100,
      search,
      jobId,
      job,
    } = query;

    const result = await applicationService.getRecruiterJobApplications({
      recruiterId,
      applicationType: applicationType || type,
      page: Number(page),
      limit: Number(limit),
      status: "ACCEPTED",
      search,
      jobId: jobId || (job && job !== "All" ? job : undefined),
    });

    const applications = result.applications || [];
    const total = result.pagination?.total ?? applications.length;
    const jobs = applications.filter((a) => {
      const isJobType = a.applicationType === "JOB";
      const hasJobId = !!a.jobId;
      return isJobType || hasJobId;
    }).length;
    const internships = applications.filter((a) => {
      const isInternType = a.applicationType === "INTERNSHIP";
      const hasInternId = !!a.internshipId;
      return isInternType || hasInternId;
    }).length;

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          ...result,
          selectedCandidates: applications,
          candidates: applications,
          stats: {
            total,
            jobs,
            internships,
          },
        },
        "Selected candidates fetched successfully."
      )
    );
  }
);

export default {
  createApplicationController,
  getCandidateApplicationsController,
  getApplicationDetailsController,
  getApplicationSummaryController,
  getRecruiterApplicationStatsController,
  getRecruiterApplicationsController,
  getCandidateProfileController,
  updateApplicationStatusController,
  getShortlistedCandidatesController,
  shortlistCandidateController,
  getSelectedCandidatesController,
};
