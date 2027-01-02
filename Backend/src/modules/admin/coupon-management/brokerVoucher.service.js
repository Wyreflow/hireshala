import BrokerVoucher from "./brokerVoucher.model.js";
import { createPartnerVoucherService } from "./partnerVoucher.service.js";

const brokerVoucherService = createPartnerVoucherService({
  Model: BrokerVoucher,
  partnerLabel: "Broker",
  defaultVoucherType: "Broker Voucher",
  listKey: "brokers",
  totalKey: "totalBrokers",
  activeKey: "activeBrokers",
  excludeKey: "excludeBrokerId",
});

export const {
  formatRecord: formatBrokerVoucherRecord,
  listRecords: listBrokerVouchers,
  getRecordById: getBrokerVoucherById,
  createRecord: createBrokerVoucher,
  updateRecord: updateBrokerVoucher,
  deleteRecord: deleteBrokerVoucher,
  recordTransfer: recordBrokerTransfer,
} = brokerVoucherService;

export default brokerVoucherService;
