
import API from "../utils/api";
import PrivateApi from "../utils/privateApi";

let inFlightPublicPricing = null;

const extractPublicPricingRecords = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.programs)) return payload.programs;
  if (Array.isArray(payload?.pricingModels)) return payload.pricingModels;
  return [];
};

// Public endpoint used by the homepage.
export const getPublicProgramPricing = async () => {
  if (inFlightPublicPricing) {
    return inFlightPublicPricing;
  }

  inFlightPublicPricing = API.get("/premium/program-pricing")
    .then((response) => extractPublicPricingRecords(response?.data?.data))
    .finally(() => {
      inFlightPublicPricing = null;
    });

  return inFlightPublicPricing;
};

// Admin-only endpoint used by Pricing Management.
export const getAdminPricingModels = async () => {
  const response = await PrivateApi.get(
    "/admin/content-management/pricing-models"
  );

  return response.data?.data || [];
};

// Update an existing pricing record.
// This updates the MongoDB document; it does not create or replace it.
export const updateAdminPricingModel = async (pricingId, payload) => {
  const response = await PrivateApi.patch(
    `/admin/content-management/pricing-models/${pricingId}`,
    payload
  );

  return response.data?.data;
};
