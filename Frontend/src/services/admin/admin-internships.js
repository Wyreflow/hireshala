import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch one page of internships for the Admin "Posted Internships" page.
 * Endpoint: GET /api/v1/admin/internship-list
 * The backend paginates (max 50 per page) and returns { stats, internships, pagination }.
 * Errors are surfaced by the calling page, so the global error toast is skipped.
 * @param {Object} params - { page, limit (max 50), search, status, workMode }
 */
export async function getAdminInternships(params = {}) {
  try {
    const response = await PrivateApi.get("/admin/internship-list", {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch admin internships:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update the review status of an internship (admin only).
 * Endpoint: PATCH /api/v1/admin/internship-list/:id/status
 * @param {string} internshipId
 * @param {string} status - PUBLISHED | REJECTED | ON_HOLD
 */
export async function updateAdminInternshipStatus(internshipId, status, extraPayload) {
  try {
    const payload =
      extraPayload && typeof extraPayload === "object"
        ? { status, ...extraPayload }
        : { status };
    const response = await PrivateApi.patch(
      `/admin/internship-list/${internshipId}/status`,
      payload,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update internship ${internshipId} status:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch the real applicants (and status counts) of one internship for the admin.
 * Endpoint: GET /api/v1/admin/internship-list/:id/applications
 * @param {string} internshipId
 */
export async function getAdminInternshipApplicants(internshipId) {
  try {
    const response = await PrivateApi.get(
      `/admin/internship-list/${internshipId}/applications`,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to fetch applicants for internship ${internshipId}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Soft-delete a posted internship with an admin deletion reason.
 * Endpoint: PATCH /api/v1/admin/internship-list/:id/delete
 * @param {string} internshipId
 * @param {string} reason
 */
export async function deleteAdminInternship(internshipId, reason) {
  try {
    const response = await PrivateApi.patch(
      `/admin/internship-list/${internshipId}/delete`,
      { reason },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to delete internship ${internshipId}:`, error);
    return ApiResponseMessage.err(error);
  }
}
