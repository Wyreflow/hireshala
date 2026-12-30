import { createPartnerVoucherController } from "./partnerVoucher.controller.js";
import affiliateVoucherService from "./affiliateVoucher.service.js";

export default createPartnerVoucherController({
  partnerLabel: "Affiliate",
  service: affiliateVoucherService,
});
