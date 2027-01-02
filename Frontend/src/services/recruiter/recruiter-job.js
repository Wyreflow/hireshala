import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Create a new job opportunity
 * @param {Object} jobData
 */
export async function createJob(jobData) {
  try {
    const response = await PrivateApi.post("/jobs", jobData, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get jobs posted by the authenticated recruiter
 * @param {Object} params - { page, limit, search, workMode, status }
 */
export async function getRecruiterPostedJobs(params = {}, config = {}) {
  try {
    const response = await PrivateApi.get("/jobs/recruiterPosted", {
      params,
      ...(config?.signal ? { signal: config.signal } : {}),
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get a single job posted by the authenticated recruiter by ID
 * @param {string} id
 */
export async function getRecruiterPostedJobById(id) {
  try {
    const response = await PrivateApi.get(`/jobs/recruiterPosted/${id}`);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update an existing job opportunity
 * @param {string} id
 * @param {Object} updateData
 */
export async function updateJob(id, updateData) {
  try {
    const response = await PrivateApi.patch(`/jobs/${id}`, updateData);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Delete a job opportunity
 * @param {string} id
 */
export async function deleteJob(id) {
  try {
    const response = await PrivateApi.delete(`/jobs/${id}`);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get dashboard statistics for the authenticated recruiter
 */
export async function getRecruiterDashboardStats() {
  try {
    const response = await PrivateApi.get("/jobs/recruiter/stats");
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function RecruiterDashboardStats(config = {}) {
  try {
    const requestConfig = config?.signal ? { signal: config.signal } : undefined;
    const response = await PrivateApi.get("/recruiter/dashboard/stats", requestConfig);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}