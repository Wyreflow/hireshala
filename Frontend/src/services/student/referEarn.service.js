import PrivateApi from "../../utils/privateApi";

export const validateCandidateReferralCode = async ({ code, program }) => {
  return PrivateApi.post(
    "/premium/refer-and-earn/validate",
    {
      code: String(code || "").trim().toUpperCase(),
      program,
    },
    { skipToast: true }
  );
};

export const getCandidateReferEarnOverview = async (program) => {
  return PrivateApi.get("/premium/refer-and-earn/me", {
    ...(program ? { params: { program } } : {}),
    skipToast: true,
  });
};

export const updateCandidateReferralBank = async (payload) => {
  return PrivateApi.put("/premium/refer-and-earn/me/bank", payload, {
    skipToast: true,
  });
};
