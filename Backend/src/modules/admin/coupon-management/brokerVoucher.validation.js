import { createPartnerVoucherSchemas } from "./partnerVoucher.validation.js";

const {
  createSchema: createBrokerVoucherSchema,
  updateSchema: updateBrokerVoucherSchema,
  recordTransferSchema: recordBrokerTransferSchema,
} = createPartnerVoucherSchemas({
  partnerLabel: "Broker",
  defaultVoucherType: "Broker Voucher",
});

export {
  createBrokerVoucherSchema,
  updateBrokerVoucherSchema,
  recordBrokerTransferSchema,
};
