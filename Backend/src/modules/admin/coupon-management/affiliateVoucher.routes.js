import { createPartnerVoucherRouter } from "./partnerVoucher.routes.js";
import affiliateVoucherControllers from "./affiliateVoucher.controller.js";
import affiliateVoucherSchemas from "./affiliateVoucher.validation.js";

export default createPartnerVoucherRouter({
  controllers: affiliateVoucherControllers,
  schemas: affiliateVoucherSchemas,
});
