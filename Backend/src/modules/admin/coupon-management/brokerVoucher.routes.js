import { createPartnerVoucherRouter } from "./partnerVoucher.routes.js";
import brokerVoucherControllers from "./brokerVoucher.controller.js";
import brokerVoucherSchemas from "./brokerVoucher.validation.js";

export default createPartnerVoucherRouter({
  controllers: brokerVoucherControllers,
  schemas: brokerVoucherSchemas,
});
