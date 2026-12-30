import {
  PARTNER_STUDENT_DISCOUNT_FLAGS,
  PARTNER_TRANSFER_MODES,
  createPartnerVoucherModel,
} from "./partnerVoucher.model.js";

export const AFFILIATE_TRANSFER_MODES = PARTNER_TRANSFER_MODES;
export const AFFILIATE_STUDENT_DISCOUNT_FLAGS = PARTNER_STUDENT_DISCOUNT_FLAGS;

const AffiliateVoucher = createPartnerVoucherModel({
  modelName: "AffiliateVoucher",
  partnerLabel: "Affiliate",
  defaultVoucherType: "Affiliate Voucher",
});

export default AffiliateVoucher;
