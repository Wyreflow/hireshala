import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";

import {
  getPublicJobsService,
  getPublicJobByIdService,
  getPublicJobFiltersService,
  getPublicJobSuggestionsService,
  getSimilarPublicJobsService,


  createJobService,
  updateJobService,
  deleteJobService,
  getRecruiterPostedJobsService,
  getRecruiterPostedJobByIdService,

  getDashboardStatsService


} from "../services/job.service.js";

export const getPublicJobsController = asyncHandler(async (req, res) => {
  const result = await getPublicJobsService(req.validatedQuery);

  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      "Job opportunities fetched successfully."
    )
  );
});

export const getPublicJobByIdController = asyncHandler(async (req, res) => {
  const job = await getPublicJobByIdService(req.validatedParams.id, req);

  return res.status(200).json(
    new ApiResponse(
      200,
      job,
      "Job opportunity fetched successfully."
    )
  );
});

export const getPublicJobFiltersController = asyncHandler(async (_req, res) => {
  const filters = await getPublicJobFiltersService();

  return res.status(200).json(
    new ApiResponse(200, filters, "Job filter options fetched successfully."),
  );
});

export const getPublicJobSuggestionsController = asyncHandler(async (req, res) => {
  const suggestions = await getPublicJobSuggestionsService(req.validatedQuery.q);

  return res.status(200).json(
    new ApiResponse(200, { suggestions }, "Job suggestions fetched successfully."),
  );
});

export const getSimilarPublicJobsController = asyncHandler(async (req, res) => {
  const jobs = await getSimilarPublicJobsService(req.validatedParams.id);

  return res.status(200).json(
    new ApiResponse(200, jobs, "Similar job opportunities fetched successfully."),
  );
});

export const createJobController = asyncHandler(async (req, res) => {

  const newJob = await createJobService(req.validatedBody, req.user);

  const data = {
    jobId: newJob.jobId,
    jobObjectId: newJob._id,
    status: newJob.status,
  };

  switch(newJob.status){
    case "UNDER_REVIEW":
      data.message =  "Job opportunity created and sent for review successfully.";
      break;
    case "DRAFT":
      data.message =  "Job opportunity created and saved as draft successfully.";
      break;
    default:
      data.message =  "Job opportunity created successfully.";
  }
  return res.status(201).json(
    new ApiResponse(
      201,
      data,
      "Job opportunity created successfully."
    )
  );
});

export const updateJobController = asyncHandler(async (req, res) => {

  
  const updatedJob = await updateJobService(req.validatedParams.id, req.validatedBody, req.user);

  const data = {
    jobId: updatedJob.jobId,
    jobObjectId: updatedJob._id,
    status: updatedJob.status,
  };

  switch(updatedJob.status){
    case "PUBLISHED":
      data.message =  "Job opportunity updated and published successfully.";
      break;
    case "UNDER_REVIEW":
      data.message =  "Job opportunity updated and sent for review successfully.";
      break;
    case "DRAFT":
      data.message =  "Job opportunity updated and saved as draft successfully.";
      break;
    case "REJECTED":
      data.message =  "Job opportunity updated and rejected successfully.";
      break;
    case "CLOSED":
      data.message =  "Job opportunity updated and closed successfully.";
      break;
    default:
      data.message =  "Job opportunity updated successfully.";
  }

  if(updatedJob.status === "PUBLISHED" ){
    data.message =  "Job opportunity updated and published successfully.";
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      data,
      "Job opportunity updated successfully."
    )
  );
});

export const deleteJobController = asyncHandler(async (req, res) => {

  
  await deleteJobService(req.validatedParams.id , req.user.id);

  return res.status(200).json(
    new ApiResponse(
      200,
      null,
      "Job opportunity deleted successfully."
    )
  );
});

export const getRecruiterPostedJobsController = asyncHandler(async (req, res) => {



  const jobs = await getRecruiterPostedJobsService(req.user.id,req.validatedQuery);

  return res.status(200).json(
    new ApiResponse(
      200,
      jobs,
      "Recruiter posted jobs fetched successfully."
    )
  );
});

export const getRecruiterPostedJobsByIdController = asyncHandler(async (req, res) => {


  const job = await getRecruiterPostedJobByIdService(req.user.id, req.validatedParams.id);

  return res.status(200).json(
    new ApiResponse(
      200,
      job,
      "Recruiter posted job detail fetched successfully."
    )
  );
});

export const getDashboardStatsController = asyncHandler(async (req, res) => {


  const stats = await getDashboardStatsService(req.user.id);

  return res.status(200).json(
    new ApiResponse(
      200,
      stats,
      "Dashboard statistics fetched successfully."
    )
  );
});
