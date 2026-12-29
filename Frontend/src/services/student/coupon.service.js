import PrivateApi from "../../utils/privateApi";

export const validateCandidateCoupon = async ({ code, program }) => {
  return PrivateApi.post(
    "/premium/coupons/validate",
    {
      code: String(code || "").trim().toUpperCase(),
      program,
    },
    { skipToast: true }
  );
};
