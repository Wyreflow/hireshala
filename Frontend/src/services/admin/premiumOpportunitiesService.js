import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch live premium opportunities for the admin listing.
 * Endpoint: GET /api/v1/admin/premium-opportunities
 * @param {Object} params - { search, type, status, page, limit }
 */
export async function getPremiumOpportunities(params = {}) {
  try {
    const response = await PrivateApi.get("/admin/premium-opportunities", {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Soft-delete a premium opportunity (job or internship) with a mandatory reason.
 * Endpoint: DELETE /api/v1/admin/premium-opportunities/:type/:id
 */
export async function deletePremiumOpportunity(type, id, reason) {
  try {
    const normalizedType = String(type || "").trim().toLowerCase();
    const response = await PrivateApi.delete(
      `/admin/premium-opportunities/${encodeURIComponent(normalizedType)}/${encodeURIComponent(id)}`,
      {
        data: { reason },
        skipToast: true,
      }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update the status (Active / Inactive) of a premium opportunity.
 * Endpoint: PATCH /api/v1/admin/premium-opportunities/:type/:id/status
 */
export async function updatePremiumOpportunityStatus(type, id, status) {
  try {
    const normalizedType = String(type || "").trim().toLowerCase();
    const response = await PrivateApi.patch(
      `/admin/premium-opportunities/${encodeURIComponent(normalizedType)}/${encodeURIComponent(id)}/status`,
      { status },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}
