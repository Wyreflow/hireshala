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

const BROKER_BASE_PATH = "/admin/broker-vouchers";

export async function getAdminBrokerVouchers(params = {}) {
  try {
    const response = await PrivateApi.get(BROKER_BASE_PATH, {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function getAdminBrokerVoucherById(id) {
  try {
    const response = await PrivateApi.get(`${BROKER_BASE_PATH}/${id}`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function createAdminBrokerVoucher(payload) {
  try {
    const response = await PrivateApi.post(BROKER_BASE_PATH, payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateAdminBrokerVoucher(id, payload) {
  try {
    const response = await PrivateApi.patch(`${BROKER_BASE_PATH}/${id}`, payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function deleteAdminBrokerVoucher(id) {
  try {
    const response = await PrivateApi.delete(`${BROKER_BASE_PATH}/${id}`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function recordAdminBrokerTransfer(id, payload) {
  try {
    const response = await PrivateApi.post(
      `${BROKER_BASE_PATH}/${id}/transfers`,
      payload,
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}
