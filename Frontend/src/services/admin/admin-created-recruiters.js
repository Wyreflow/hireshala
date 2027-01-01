import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch admin-created recruiter accounts and KPI stats.
 * Endpoint: GET /api/v1/admin/admin-created-recruiters
 */
export async function getAdminCreatedRecruiters(params = {}) {
  try {
    const response = await PrivateApi.get("/admin/admin-created-recruiters", {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch admin-created recruiters:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Create a new pre-verified recruiter account from Admin Portal.
 * Endpoint: POST /api/v1/admin/admin-created-recruiters
 */
export async function createAdminCreatedRecruiter(payload) {
  try {
    const response = await PrivateApi.post(
      "/admin/admin-created-recruiters",
      payload,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to create verified recruiter account:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch full overview of an admin-created recruiter.
 * Endpoint: GET /api/v1/admin/admin-created-recruiters/:recruiterId/overview
 */
export async function getAdminCreatedRecruiterOverview(recruiterId) {
  try {
    const response = await PrivateApi.get(
      `/admin/admin-created-recruiters/${recruiterId}/overview`,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to fetch recruiter ${recruiterId} overview:`, error);
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminCreatedRecruiterProfile(recruiterId, payload) {
  try {
    const response = await PrivateApi.patch(
      `/admin/admin-created-recruiters/${recruiterId}/profile`,
      payload,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update recruiter ${recruiterId} profile:`, error);
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminCreatedRecruiterCompany(recruiterId, payload) {
  try {
    const response = await PrivateApi.patch(
      `/admin/admin-created-recruiters/${recruiterId}/company`,
      payload,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update recruiter ${recruiterId} company:`, error);
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminCreatedRecruiterAccess(
  recruiterId,
  action,
  reason,
) {
  try {
    const response = await PrivateApi.patch(
      `/admin/admin-created-recruiters/${recruiterId}/access`,
      { action, reason },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to ${action} recruiter ${recruiterId}:`, error);
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminCreatedRecruiterStatus(
  recruiterId,
  status,
  reason,
) {
  try {
    const response = await PrivateApi.patch(
      `/admin/admin-created-recruiters/${recruiterId}/status`,
      reason ? { status, reason } : { status },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update recruiter ${recruiterId} status:`, error);
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminCreatedRecruiterPlan(recruiterId, payload) {
  try {
    const response = await PrivateApi.patch(
      `/admin/admin-created-recruiters/${recruiterId}/plan`,
      payload,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update recruiter ${recruiterId} plan:`, error);
    return ApiResponseMessage.err(error);
  }
}
