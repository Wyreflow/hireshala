import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Application fee payment (Razorpay) for Managed / Premium opportunities.
 *
 * Backend routes: /api/v1/managed-opportunities/payment/{quote,order,verify}
 * Every response is wrapped as { success, data: <backend body>, message }, so the
 * backend payload is at `result.data.data`.
 */
const BASE_PATH = "/managed-opportunities/payment";

/** Fee and state for one opportunity: { paymentRequired, amount, currency, alreadyPaid, alreadyApplied } */
async function getManagedPaymentQuote({ opportunityType, opportunityId }) {
  try {
    const response = await PrivateApi.get(`${BASE_PATH}/quote`, {
      params: { opportunityType, opportunityId },
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

/** Creates the Razorpay order. The amount is decided by the backend, never sent from here. */
async function createManagedPaymentOrder({ opportunityType, opportunityId }) {
  try {
    const response = await PrivateApi.post(
      `${BASE_PATH}/order`,
      {
        opportunityType,
        opportunityId,
      },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

/** Sends the Razorpay checkout result to the backend for signature verification. */
async function verifyManagedPayment({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) {
  try {
    const response = await PrivateApi.post(
      `${BASE_PATH}/verify`,
      {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

export {
  getManagedPaymentQuote,
  createManagedPaymentOrder,
  verifyManagedPayment,
};