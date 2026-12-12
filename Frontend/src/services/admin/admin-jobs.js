import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch every job posted on the platform for the Admin "Posted Jobs" page.
 * Endpoint: GET /api/v1/admin/jobs
 * The backend returns the full list (no server-side pagination), so
 * filtering and pagination are handled on the client.
 * @param {Object} params - Optional { status, workMode, search }
 */
export async function getAdminJobs(params = {}) {
  try {
    const response = await PrivateApi.get("/admin/jobs", { params, skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch admin jobs:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update the review status of a job (admin only).
 * Endpoint: PATCH /api/v1/admin/jobs/:jobId
 * @param {string} jobId
 * @param {string} status - PUBLISHED | REJECTED | CLOSED | ON_HOLD
 */
export async function updateAdminJobStatus(jobId, status, extraPayload) {
  try {
    const payload =
      extraPayload && typeof extraPayload === "object"
        ? { status, ...extraPayload }
        : { status };
    const response = await PrivateApi.patch(`/admin/jobs/${jobId}`, payload, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update job ${jobId} status:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch the real applicants (and status counts) of one job for the admin.
 * Endpoint: GET /api/v1/admin/jobs/:jobId/applications
 * @param {string} jobId
 */
export async function getAdminJobApplicants(jobId) {
  try {
    const response = await PrivateApi.get(`/admin/jobs/${jobId}/applications`, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to fetch applicants for job ${jobId}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Soft-delete a posted job with an admin deletion reason.
 * Endpoint: PATCH /api/v1/admin/jobs/:jobId/delete
 * @param {string} jobId
 * @param {string} reason
 */
export async function deleteAdminJob(jobId, reason) {
  try {
    const response = await PrivateApi.patch(
      `/admin/jobs/${jobId}/delete`,
      { reason },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to delete job ${jobId}:`, error);
    return ApiResponseMessage.err(error);
  }
}
