import apiClient from "../../utils/privateApi";

/**
 * Create Razorpay order for the Premium Internship Program.
 * The backend determines the configured program fee and stores the required
 * enrollment details with the payment record.
 */
export const createInternshipProgramPaymentOrder = async ({
  fullName,
  mobile,
  email,
  profile,
  candidateType,
  joiningAvailability,
  agreed,
  couponCode,
  referralCode,
} = {}) => {
  return apiClient.post(
    "/premium/internship-program/payment/order",
    {
      fullName,
      mobile,
      email,
      profile,
      candidateType,
      ...(joiningAvailability ? { joiningAvailability } : {}),
      agreed,
      ...(couponCode ? { couponCode } : {}),
      ...(referralCode ? { referralCode } : {}),
    }
  );
};

/**
 * Verify Razorpay payment for the Premium Internship Program.
 */
export const verifyInternshipProgramPayment = async ({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) => {
  if (
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    throw new Error("Incomplete Razorpay payment information.");
  }

  return apiClient.post(
    "/premium/internship-program/payment/verify",
    {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    }
  );
};

export const getInternshipProgramStatus = async () => {
  return apiClient.get("/premium/internship-program/status");
};
