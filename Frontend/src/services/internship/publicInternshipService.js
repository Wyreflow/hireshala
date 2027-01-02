import API from "../../utils/api";
import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Get public internships before or after login
 * @param {Object} params - { page, limit, search, department, category, workMode, status }
 */
export async function getPublicInternships(params = {}) {
  try {
    const response = await API.get("/internship", { params });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get public internship details by ID
 * @param {string} id
 */
export async function getPublicInternshipById(id, config = {}) {
  try {
    const response = await API.get(`/internship/${id}`, config);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Get interviews scheduled by the authenticated recruiter
 * @param {Object} params - { page, limit, status }
 */
export async function getRecruiterInterviews(params = {}) {
  try {
    const response = await PrivateApi.get("/interviews/recruiter/list", {
      params,
    });

    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateInterview(interviewId, payload) {
  try {
    const response = await PrivateApi.patch(
      `/interviews/${interviewId}`,
      payload
    );

    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}