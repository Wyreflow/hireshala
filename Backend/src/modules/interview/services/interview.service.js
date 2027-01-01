import ApiError from "../../../utils/apiError.util.js";
import applicationRepsitory from "../../application/repositories/application.repository.js";
import applicationService from "../../application/services/application.service.js";
import * as interviewRepository from "../repositories/interview.repository.js";
import { Status } from "../../application/models/application.model.js";
import { STUDENT_ROLES } from "../../../constants/roles.constant.js";

const toObjectId = (reference) => {
  if (!reference) return null;
  if (reference._id) return reference._id;
  return reference;
};

export const scheduleInterview = async (
  recruiterId,
  {
    applicationId,
    scheduledAt,
    interviewType,
    durationMinutes,
    meetingLink,
    location,
    notes,
    timezone,
  },
) => {
  await applicationRepsitory.verifyRecruiterOwnership(applicationId, recruiterId);
  const application = await applicationRepsitory.getApplicationById(applicationId);

  if (!application) {
    throw new ApiError(404, "Application not found");
  }

  // 2. Check for active existing interview
  const existingInterview = await interviewRepository.findByApplicationId(
    applicationId,
  );

  if (existingInterview) {
    throw new ApiError(
      400,
      "You already have an interview scheduled. Please complete or cancel it before scheduling a new one.",
    );
  }

  // 3. Conditionally extract job or internship ID
  const jobId =
    application.applicationType === "JOB" ? toObjectId(application.jobId) : null;
  const internshipId =
    application.applicationType === "INTERNSHIP"
      ? toObjectId(application.internshipId)
      : null;

  // 4. Create interview passing the resolved IDs
  const interview = await interviewRepository.create({
    recruiterId,
    applicationId,
    jobId,
    internshipId,
    scheduledAt,
    interviewType,
    durationMinutes,
    meetingLink,
    location,
    notes,
    timezone,
  });

  // 5. Update application status and notify candidate
  await applicationService.updateApplicationStatus(
    applicationId,
    recruiterId,
    Status.INTERVIEW_SCHEDULED,
    "Interview scheduled"
  );

  // 6. Return the created interview object
  return interview;
};

export const updateInterview = async ({
  interviewId,
  recruiterId,
  payload,
}) => {
  const interview = await interviewRepository.findById(interviewId);

  // console.log("Fetched Interview:", interview); // Log the fetched interview for debugging

  if (!interview) {
    throw new ApiError(404, "Interview not found.");
  }

  if (String(interview.recruiterId) !== String(recruiterId)) {
    throw new ApiError(403, "You are not authorized to update this interview.");
  }

  // Don't allow updates after completion/cancellation
  if (interview.status === "COMPLETED" || interview.status === "CANCELLED") {
    throw new ApiError(
      400,
      `Cannot update a ${interview.status.toLowerCase()} interview.`,
    );
  }

  // Whitelist updatable fields to prevent mass assignment even on direct service calls
  const ALLOWED_UPDATE_FIELDS = [
    "scheduledAt",
    "interviewType",
    "durationMinutes",
    "meetingLink",
    "location",
    "notes",
    "timezone",
    "status",
  ];
  const updateData = {};
  for (const field of ALLOWED_UPDATE_FIELDS) {
    if (payload[field] !== undefined) {
      updateData[field] = payload[field];
    }
  }

  if (updateData.status === "CANCELLED") {
    updateData.cancelledAt = new Date();
  } else if (updateData.status === "COMPLETED") {
    updateData.completedAt = new Date();
  } else if (updateData.status === "RESCHEDULED") {
    updateData.rescheduledAt = new Date();
  }

  return interviewRepository.update(interviewId, updateData);
};

export const getInterviewById = async (interviewId, user) => {
  const interview = await interviewRepository.findById(interviewId);

  if (!interview) {
    throw new ApiError(404, "Interview not found.");
  }

  if (user.role === "recruiter" && String(interview.recruiterId) === String(user.id)) {
    return interview;
  }

  if (STUDENT_ROLES.includes(user.role)) {
    const application = await applicationRepsitory.getApplicationById(
      interview.applicationId,
    );
    if (application && String(application.candidateId) === String(user.id)) return interview;
  }

  throw new ApiError(403, "You are not authorized to view this interview.");
};

export const getRecruiterInterviews = async (recruiterId, query) => {
  return interviewRepository.findRecruiterInterviews(
    recruiterId,
    query.status,
    query.page,
    query.limit,
  );
};
