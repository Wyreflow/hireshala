import PrivateApi from "../../utils/privateApi";

/**
 * Get payment quote for Corporate Launchpad.
 */
export const getCareerLaunchpadQuote = async () =>
  PrivateApi.get("/premium/corporate-launchpad/payment/quote");

/**
 * Create Razorpay order for Corporate Launchpad.
 */
export const createCareerLaunchpadOrder = async ({
  profile,
  candidateType,
  qualification,
  careerDomain,
  joiningAvailability,
  couponCode,
  referralCode,
} = {}) =>
  PrivateApi.post("/premium/corporate-launchpad/payment/order", {
    profile: profile || undefined,
    candidateType: candidateType || undefined,
    qualification: qualification || undefined,
    careerDomain: careerDomain || undefined,
    joiningAvailability: joiningAvailability || undefined,
    ...(couponCode ? { couponCode } : {}),
    ...(referralCode ? { referralCode } : {}),
  });

/**
 * Verify Razorpay payment for Corporate Launchpad.
 */
export const verifyCareerLaunchpadPayment = async ({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) => {
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new Error("Incomplete Razorpay payment information.");
  }
  return PrivateApi.post("/premium/corporate-launchpad/payment/verify", {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  });
};
