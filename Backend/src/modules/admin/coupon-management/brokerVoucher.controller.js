import { createPartnerVoucherController } from "./partnerVoucher.controller.js";
import {
  createBrokerVoucher,
  deleteBrokerVoucher,
  getBrokerVoucherById,
  listBrokerVouchers,
  recordBrokerTransfer,
  updateBrokerVoucher,
} from "./brokerVoucher.service.js";

const {
  listController: listBrokerVouchersController,
  getByIdController: getBrokerVoucherByIdController,
  createController: createBrokerVoucherController,
  updateController: updateBrokerVoucherController,
  deleteController: deleteBrokerVoucherController,
  recordTransferController: recordBrokerTransferController,
} = createPartnerVoucherController({
  partnerLabel: "Broker",
  service: {
    listRecords: listBrokerVouchers,
    getRecordById: getBrokerVoucherById,
    createRecord: createBrokerVoucher,
    updateRecord: updateBrokerVoucher,
    deleteRecord: deleteBrokerVoucher,
    recordTransfer: recordBrokerTransfer,
  },
});

export {
  listBrokerVouchersController,
  getBrokerVoucherByIdController,
  createBrokerVoucherController,
  updateBrokerVoucherController,
  deleteBrokerVoucherController,
  recordBrokerTransferController,
};
