import { createPartnerVoucherSchemas } from "./partnerVoucher.validation.js";

const affiliateVoucherSchemas = createPartnerVoucherSchemas({
  partnerLabel: "Affiliate",
  defaultVoucherType: "Affiliate Voucher",
});

export const {
  createSchema: createAffiliateVoucherSchema,
  updateSchema: updateAffiliateVoucherSchema,
  recordTransferSchema: recordAffiliateTransferSchema,
} = affiliateVoucherSchemas;

export default affiliateVoucherSchemas;
