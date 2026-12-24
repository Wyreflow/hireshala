import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Create a new internship opportunity
 * @param {Object} internshipData 
 */
export async function createInternship(internshipData) {
  try {
    const response = await PrivateApi.post("/internship", internshipData, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get internships posted by the authenticated recruiter
 * @param {Object} params - { page, limit, search, status }
 */
export async function getRecruiterPostedInternships(params = {}, config = {}) {
  try {
    const response = await PrivateApi.get("/internship/recruiter", {
      params,
      ...(config?.signal ? { signal: config.signal } : {}),
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get a single internship posted by the authenticated recruiter by ID
 * @param {string} id 
 */
export async function getRecruiterPostedInternshipById(id) {
  try {
    const response = await PrivateApi.get(`/internship/recruiter/${id}`);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update an existing internship opportunity
 * @param {string} id 
 * @param {Object} updateData 
 */
export async function updateInternship(id, updateData) {
  try {
    const response = await PrivateApi.patch(`/internship/${id}`, updateData, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Delete an internship opportunity
 * @param {string} id 
 */
export async function deleteInternship(id) {
  try {
    const response = await PrivateApi.delete(`/internship/${id}`);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get internship statistics for the authenticated recruiter
 */
export async function getRecruiterInternshipStats() {
  try {
    const response = await PrivateApi.get("/internship/recruiter/stats");
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

