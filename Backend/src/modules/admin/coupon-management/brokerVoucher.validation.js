import { createPartnerVoucherSchemas } from "./partnerVoucher.validation.js";

const brokerVoucherSchemas = createPartnerVoucherSchemas({
  partnerLabel: "Broker",
  defaultVoucherType: "Broker Voucher",
});

export const {
  createSchema: createBrokerVoucherSchema,
  updateSchema: updateBrokerVoucherSchema,
  recordTransferSchema: recordBrokerTransferSchema,
} = brokerVoucherSchemas;

export default brokerVoucherSchemas;
