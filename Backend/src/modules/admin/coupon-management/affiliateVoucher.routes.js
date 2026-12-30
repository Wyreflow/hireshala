import { createPartnerVoucherRouter } from "./partnerVoucher.routes.js";
import {
  createAffiliateVoucherController,
  deleteAffiliateVoucherController,
  getAffiliateVoucherByIdController,
  listAffiliateVouchersController,
  recordAffiliateTransferController,
  updateAffiliateVoucherController,
} from "./affiliateVoucher.controller.js";
import {
  createAffiliateVoucherSchema,
  recordAffiliateTransferSchema,
  updateAffiliateVoucherSchema,
} from "./affiliateVoucher.validation.js";

export default createPartnerVoucherRouter({
  controllers: {
    listController: listAffiliateVouchersController,
    getByIdController: getAffiliateVoucherByIdController,
    createController: createAffiliateVoucherController,
    updateController: updateAffiliateVoucherController,
    deleteController: deleteAffiliateVoucherController,
    recordTransferController: recordAffiliateTransferController,
  },
  schemas: {
    createSchema: createAffiliateVoucherSchema,
    updateSchema: updateAffiliateVoucherSchema,
    recordTransferSchema: recordAffiliateTransferSchema,
  },
});
