import { createPartnerVoucherRouter } from "./partnerVoucher.routes.js";
import {
  createBrokerVoucherController,
  deleteBrokerVoucherController,
  getBrokerVoucherByIdController,
  listBrokerVouchersController,
  recordBrokerTransferController,
  updateBrokerVoucherController,
} from "./brokerVoucher.controller.js";
import {
  createBrokerVoucherSchema,
  recordBrokerTransferSchema,
  updateBrokerVoucherSchema,
} from "./brokerVoucher.validation.js";

export default createPartnerVoucherRouter({
  controllers: {
    listController: listBrokerVouchersController,
    getByIdController: getBrokerVoucherByIdController,
    createController: createBrokerVoucherController,
    updateController: updateBrokerVoucherController,
    deleteController: deleteBrokerVoucherController,
    recordTransferController: recordBrokerTransferController,
  },
  schemas: {
    createSchema: createBrokerVoucherSchema,
    updateSchema: updateBrokerVoucherSchema,
    recordTransferSchema: recordBrokerTransferSchema,
  },
});
