import API from "../../utils/api";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Get public jobs before or after login
 * @param {Object} params - { page, limit, search, department, category, workMode }
 */
export async function getPublicJobs(params = {}) {
  try {
    const response = await API.get("/jobs", { params });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get public job details by ID
 * @param {string} id
 */
export async function getPublicJobById(id, config = {}) {
  try {
    const response = await API.get(`/jobs/${id}`, config);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}
