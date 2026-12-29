import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE_PATH = "/admin/refer-and-earn";

export async function getAdminReferEarnOverview() {
  try {
    const response = await PrivateApi.get(`${BASE_PATH}/overview`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function saveDefaultReferralSettings(payload) {
  try {
    const response = await PrivateApi.put(`${BASE_PATH}/settings`, payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminReferralAccount(id, payload) {
  try {
    const response = await PrivateApi.patch(
      `${BASE_PATH}/accounts/${id}`,
      payload,
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminReferralBank(id, payload) {
  try {
    const response = await PrivateApi.patch(
      `${BASE_PATH}/accounts/${id}/bank`,
      payload,
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function recordAdminReferralPayout(id, payload) {
  try {
    const response = await PrivateApi.post(
      `${BASE_PATH}/accounts/${id}/payouts`,
      payload,
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}
