import { createPartnerVoucherSchemas } from "./partnerVoucher.validation.js";

const {
  createSchema: createAffiliateVoucherSchema,
  updateSchema: updateAffiliateVoucherSchema,
  recordTransferSchema: recordAffiliateTransferSchema,
} = createPartnerVoucherSchemas({
  partnerLabel: "Affiliate",
  defaultVoucherType: "Affiliate Voucher",
});

export {
  createAffiliateVoucherSchema,
  updateAffiliateVoucherSchema,
  recordAffiliateTransferSchema,
};
