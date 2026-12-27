import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch Internship Program enrollments with pagination and filters for Admin.
 * Endpoint: GET /api/v1/admin/enrollment-management
 *
 * @param {Object} params - { page, limit, search, status }
 */
export async function getInternshipEnrollments(params = {}) {
  try {
    const response = await PrivateApi.get(
      "/admin/enrollment-management",
      {
        params,
        skipToast: true,
      }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch Internship Program enrollment statistics for Admin.
 * Endpoint: GET /api/v1/admin/enrollment-management/stats
 */
export async function getInternshipEnrollmentStats() {
  try {
    const response = await PrivateApi.get(
      "/admin/enrollment-management/stats",
      {
        skipToast: true,
      }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch Internship Program enrollment profile/details by ID.
 * Endpoint: GET /api/v1/admin/enrollment-management/internships/:id
 *
 * @param {string} enrollmentId - MongoDB _id of the InternshipEnrollment
 */
export async function getInternshipEnrollmentProfile(enrollmentId) {
  try {
    const response = await PrivateApi.get(
      `/admin/enrollment-management/internships/${enrollmentId}`,
      {
        skipToast: true,
      }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update an internship enrollment's status.
 * Endpoint: PATCH /api/v1/admin/enrollment-management/internships/:id/status
 *
 * @param {string} enrollmentId - MongoDB _id of the InternshipEnrollment
 * @param {string} status - One of PENDING, SELECTED, REFUND, ONGOING, RUNNING, COMPLETED
 */
export async function updateInternshipEnrollmentStatus(
  enrollmentId,
  status,
  extraData = {}
) {
  try {
    const response = await PrivateApi.patch(
      `/admin/enrollment-management/internships/${enrollmentId}/status`,
      { status: String(status).toUpperCase(), ...extraData },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export default {
  getInternshipEnrollments,
  getInternshipEnrollmentStats,
  getInternshipEnrollmentProfile,
  updateInternshipEnrollmentStatus,
};
