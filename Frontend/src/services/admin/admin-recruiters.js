import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch one page of recruiter accounts for the Admin "Recruiter Accounts" page.
 * Endpoint: GET /api/v1/admin/recruiters
 * Errors are surfaced by the calling page, so the global error toast is skipped.
 * @param {Object} params - { page, limit (max 100), search, status, dateRange }
 */
export async function getAdminRecruiters(params = {}) {
  try {
    const response = await PrivateApi.get("/admin/recruiters", { params, skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch admin recruiters:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch full details of a single recruiter account.
 * Endpoint: GET /api/v1/admin/recruiter-management/:recruiterId
 * @param {string} recruiterId
 */
export async function getAdminRecruiterById(recruiterId) {
  try {
    const response = await PrivateApi.get(
      `/admin/recruiter-management/${recruiterId}`,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to fetch recruiter ${recruiterId}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update a recruiter's verification status (admin only).
 * Endpoint: PATCH /api/v1/admin/recruiter-management/:recruiterId/status
 * @param {string} recruiterId
 * @param {string} status - under_review | approved | rejected | on_hold
 * @param {string} [reason] - why (sent to the recruiter when rejecting)
 */
export async function updateAdminRecruiterStatus(recruiterId, status, reason) {
  try {
    const response = await PrivateApi.patch(
      `/admin/recruiter-management/${recruiterId}/status`,
      reason ? { status, reason } : { status },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update recruiter ${recruiterId} status:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch everything the Recruiter Account Details page needs beyond the list row:
 * full profile, company, post and application counts, and hired candidates.
 * Endpoint: GET /api/v1/admin/recruiter-management/:recruiterId/overview
 * @param {string} recruiterId
 */
export async function getAdminRecruiterOverview(recruiterId) {
  try {
    const response = await PrivateApi.get(
      `/admin/recruiter-management/${recruiterId}/overview`,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to fetch recruiter ${recruiterId} overview:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Block, unblock, blacklist, remove from blacklist or delete a recruiter account.
 * Endpoint: PATCH /api/v1/admin/recruiter-management/:recruiterId/access
 * @param {string} recruiterId
 * @param {"block"|"unblock"|"blacklist"|"unblacklist"|"delete"} action
 * @param {string} [reason] - required by the server for block, blacklist and delete
 */
export async function updateAdminRecruiterAccess(recruiterId, action, reason) {
  try {
    const response = await PrivateApi.patch(
      `/admin/recruiter-management/${recruiterId}/access`,
      { action, reason },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to ${action} recruiter ${recruiterId}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update a recruiter's linked company details from Admin Recruiter Details.
 * Endpoint: PATCH /api/v1/admin/recruiter-management/:recruiterId/company
 */
export async function updateAdminRecruiterCompany(recruiterId, companyData) {
  try {
    const response = await PrivateApi.patch(
      `/admin/recruiter-management/${recruiterId}/company`,
      companyData,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update company for recruiter ${recruiterId}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update a recruiter's personal/work profile details from Admin Recruiter Details.
 * Endpoint: PATCH /api/v1/admin/recruiter-management/:recruiterId/profile
 */
export async function updateAdminRecruiterProfile(recruiterId, profileData) {
  try {
    const response = await PrivateApi.patch(
      `/admin/recruiter-management/${recruiterId}/profile`,
      profileData,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update profile for recruiter ${recruiterId}:`, error);
    return ApiResponseMessage.err(error);
  }
}
