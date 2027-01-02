import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Get payment quote for publishing an opportunity with Starter plan
 * @param {Object} params - { opportunityType: 'job'|'internship', opportunityId: string }
 */
export async function getRecruiterPaymentQuote(params = {}) {
  try {
    const response = await PrivateApi.get("/recruiter/payment/quote", { params });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Create a Razorpay payment order for recruiter opportunity post
 * @param {Object} payload - { opportunityType: 'job'|'internship', opportunityId: string }
 */
export async function createRecruiterPaymentOrder(payload = {}) {
  try {
    const response = await PrivateApi.post("/recruiter/payment/order", payload);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Verify Razorpay payment and publish the recruiter opportunity
 * @param {Object} payload - { opportunityType, opportunityId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
 */
export async function verifyRecruiterPayment(payload = {}) {
  try {
    const response = await PrivateApi.post("/recruiter/payment/verify", payload);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export default {
  getRecruiterPaymentQuote,
  createRecruiterPaymentOrder,
  verifyRecruiterPayment,
};
