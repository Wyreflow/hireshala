import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE_PATH = "/admin/coupons";
const BROKER_BASE_PATH = "/admin/broker-vouchers";

const runRequest = async (requestFn) => {
  try {
    const response = await requestFn();
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
};

export const getAdminCoupons = (params = {}) =>
  runRequest(() => PrivateApi.get(BASE_PATH, { params, skipToast: true }));

export const getAdminCouponById = (id) =>
  runRequest(() => PrivateApi.get(`${BASE_PATH}/${id}`, { skipToast: true }));

export const createAdminCoupon = (payload) =>
  runRequest(() => PrivateApi.post(BASE_PATH, payload, { skipToast: true }));

export const updateAdminCoupon = (id, payload) =>
  runRequest(() =>
    PrivateApi.patch(`${BASE_PATH}/${id}`, payload, { skipToast: true })
  );

export const deleteAdminCoupon = (id) =>
  runRequest(() => PrivateApi.delete(`${BASE_PATH}/${id}`, { skipToast: true }));

export const getAdminBrokerVouchers = (params = {}) =>
  runRequest(() =>
    PrivateApi.get(BROKER_BASE_PATH, { params, skipToast: true })
  );

export const getAdminBrokerVoucherById = (id) =>
  runRequest(() =>
    PrivateApi.get(`${BROKER_BASE_PATH}/${id}`, { skipToast: true })
  );

export const createAdminBrokerVoucher = (payload) =>
  runRequest(() =>
    PrivateApi.post(BROKER_BASE_PATH, payload, { skipToast: true })
  );

export const updateAdminBrokerVoucher = (id, payload) =>
  runRequest(() =>
    PrivateApi.patch(`${BROKER_BASE_PATH}/${id}`, payload, { skipToast: true })
  );

export const deleteAdminBrokerVoucher = (id) =>
  runRequest(() =>
    PrivateApi.delete(`${BROKER_BASE_PATH}/${id}`, { skipToast: true })
  );

export const recordAdminBrokerTransfer = (id, payload) =>
  runRequest(() =>
    PrivateApi.post(`${BROKER_BASE_PATH}/${id}/transfers`, payload, {
      skipToast: true,
    })
  );
