import {
  PARTNER_STUDENT_DISCOUNT_FLAGS,
  PARTNER_TRANSFER_MODES,
  createPartnerVoucherModel,
} from "./partnerVoucher.model.js";

export const BROKER_TRANSFER_MODES = PARTNER_TRANSFER_MODES;
export const BROKER_STUDENT_DISCOUNT_FLAGS = PARTNER_STUDENT_DISCOUNT_FLAGS;

const BrokerVoucher = createPartnerVoucherModel({
  modelName: "BrokerVoucher",
  partnerLabel: "Broker",
  defaultVoucherType: "Broker Voucher",
});

export default BrokerVoucher;
