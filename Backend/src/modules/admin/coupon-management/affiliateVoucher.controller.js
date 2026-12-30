import { createPartnerVoucherController } from "./partnerVoucher.controller.js";
import {
  createAffiliateVoucher,
  deleteAffiliateVoucher,
  getAffiliateVoucherById,
  listAffiliateVouchers,
  recordAffiliateTransfer,
  updateAffiliateVoucher,
} from "./affiliateVoucher.service.js";

const {
  listController: listAffiliateVouchersController,
  getByIdController: getAffiliateVoucherByIdController,
  createController: createAffiliateVoucherController,
  updateController: updateAffiliateVoucherController,
  deleteController: deleteAffiliateVoucherController,
  recordTransferController: recordAffiliateTransferController,
} = createPartnerVoucherController({
  partnerLabel: "Affiliate",
  service: {
    listRecords: listAffiliateVouchers,
    getRecordById: getAffiliateVoucherById,
    createRecord: createAffiliateVoucher,
    updateRecord: updateAffiliateVoucher,
    deleteRecord: deleteAffiliateVoucher,
    recordTransfer: recordAffiliateTransfer,
  },
});

export {
  listAffiliateVouchersController,
  getAffiliateVoucherByIdController,
  createAffiliateVoucherController,
  updateAffiliateVoucherController,
  deleteAffiliateVoucherController,
  recordAffiliateTransferController,
};
