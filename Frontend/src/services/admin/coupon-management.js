import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE_PATH = "/admin/coupons";
const BROKER_BASE_PATH = "/admin/broker-vouchers";
const AFFILIATE_BASE_PATH = "/admin/affiliate-vouchers";

const runRequest = async (requestFn) => {
  try {
    const response = await requestFn();
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
};

const createPartnerVoucherApi = (basePath) => ({
  list: (params = {}) =>
    runRequest(() => PrivateApi.get(basePath, { params, skipToast: true })),
  getById: (id) =>
    runRequest(() => PrivateApi.get(`${basePath}/${id}`, { skipToast: true })),
  create: (payload) =>
    runRequest(() => PrivateApi.post(basePath, payload, { skipToast: true })),
  update: (id, payload) =>
    runRequest(() =>
      PrivateApi.patch(`${basePath}/${id}`, payload, { skipToast: true })
    ),
  remove: (id) =>
    runRequest(() => PrivateApi.delete(`${basePath}/${id}`, { skipToast: true })),
  recordTransfer: (id, payload) =>
    runRequest(() =>
      PrivateApi.post(`${basePath}/${id}/transfers`, payload, {
        skipToast: true,
      })
    ),
});

const brokerApi = createPartnerVoucherApi(BROKER_BASE_PATH);
const affiliateApi = createPartnerVoucherApi(AFFILIATE_BASE_PATH);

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

export const getAdminBrokerVouchers = brokerApi.list;
export const getAdminBrokerVoucherById = brokerApi.getById;
export const createAdminBrokerVoucher = brokerApi.create;
export const updateAdminBrokerVoucher = brokerApi.update;
export const deleteAdminBrokerVoucher = brokerApi.remove;
export const recordAdminBrokerTransfer = brokerApi.recordTransfer;

export const getAdminAffiliateVouchers = affiliateApi.list;
export const getAdminAffiliateVoucherById = affiliateApi.getById;
export const createAdminAffiliateVoucher = affiliateApi.create;
export const updateAdminAffiliateVoucher = affiliateApi.update;
export const deleteAdminAffiliateVoucher = affiliateApi.remove;
export const recordAdminAffiliateTransfer = affiliateApi.recordTransfer;
