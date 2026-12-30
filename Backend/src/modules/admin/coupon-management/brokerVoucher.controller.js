import { createPartnerVoucherController } from "./partnerVoucher.controller.js";
import brokerVoucherService from "./brokerVoucher.service.js";

export default createPartnerVoucherController({
  partnerLabel: "Broker",
  service: brokerVoucherService,
});
