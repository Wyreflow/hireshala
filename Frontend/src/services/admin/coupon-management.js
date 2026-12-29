import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE_PATH = "/admin/coupons";

export async function getAdminCoupons(params = {}) {
  try {
    const response = await PrivateApi.get(BASE_PATH, {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function getAdminCouponById(id) {
  try {
    const response = await PrivateApi.get(`${BASE_PATH}/${id}`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function createAdminCoupon(payload) {
  try {
    const response = await PrivateApi.post(BASE_PATH, payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminCoupon(id, payload) {
  try {
    const response = await PrivateApi.patch(`${BASE_PATH}/${id}`, payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function deleteAdminCoupon(id) {
  try {
    const response = await PrivateApi.delete(`${BASE_PATH}/${id}`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}
