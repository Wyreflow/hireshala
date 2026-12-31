import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import { getAllJobsService , getJobByIdService , getAdminStatsService , updateJobStatusService, publishJobService, deleteAdminJobService  } from "../services/job-management.service.js";
import {convertToCSV} from "../utils/job-management.utils.js";

export const getAllJobsController = asyncHandler( async (req,res)=>{
    const query = req.validatedQuery;

    const jobs = await getAllJobsService(query);

    res.json(new ApiResponse(200, jobs, "Jobs fetched successfully"));
})

export const getJobByIdController = asyncHandler( async (req,res)=>{
    const jobId = req.validatedParams.jobId;

    const job = await getJobByIdService(jobId);

    res.json(new ApiResponse(200, job, "Job fetched successfully"));
})

export const getAdminStatsController = asyncHandler( async (req,res)=>{
    
    console.log("i am running ")

    const stats = await getAdminStatsService();

    res.json(new ApiResponse(200, stats, "Admin stats fetched successfully"));
})

export const updateJobStatusController = asyncHandler( async (req,res)=>{
    const jobId = req.validatedParams.jobId;

    const { status, reason, rejectionReason, comment, applicationEndDate, deadline } = req.validatedBody;
    const resolvedReason = reason || rejectionReason || comment || "";

    const updatedJob = await updateJobStatusService(jobId, status, {
        reason: resolvedReason,
        adminUserId: req.user?.id || null,
        applicationEndDate: applicationEndDate || deadline || undefined,
    });
    
    res.json(new ApiResponse(200, updatedJob, "Job status updated successfully"));
})

export const publishJobController = asyncHandler( async (req,res)=>{
    const jobId = req.validatedParams.jobId;

    const updatedJob = await publishJobService(jobId);

    res.json(new ApiResponse(200, updatedJob, "Job published successfully"));
})

export const deleteAdminJobController = asyncHandler(async (req, res) => {
    const jobId = req.validatedParams.jobId;
    const { reason } = req.validatedBody;
    const deletedJob = await deleteAdminJobService(jobId, reason, req.user?.id || null);

    res.json(new ApiResponse(200, deletedJob, "Job post deleted successfully"));
});

export const exportJobDataController = asyncHandler(async(req, res)=>{
    const query = req.query;
    console.log("query: " , query);
    
    const jobs = await getAllJobsService(query);

    const exportedData = convertToCSV(jobs);

    res.setHeader('Content-Type', 'text/csv');
    res.attachment(`jobs-${Date.now()}.csv`);
    
    return res.status(200).send(exportedData);
})

export default {
    getAllJobsController,
    getJobByIdController,
    getAdminStatsController,
    updateJobStatusController,
    publishJobController,
    deleteAdminJobController,
    exportJobDataController
}