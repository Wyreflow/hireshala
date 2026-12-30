import AffiliateVoucher from "./affiliateVoucher.model.js";
import { createPartnerVoucherService } from "./partnerVoucher.service.js";

const {
  formatRecord: formatAffiliateVoucherRecord,
  listRecords: listAffiliateVouchers,
  getRecordById: getAffiliateVoucherById,
  createRecord: createAffiliateVoucher,
  updateRecord: updateAffiliateVoucher,
  deleteRecord: deleteAffiliateVoucher,
  recordTransfer: recordAffiliateTransfer,
} = createPartnerVoucherService({
  Model: AffiliateVoucher,
  partnerLabel: "Affiliate",
  defaultVoucherType: "Affiliate Voucher",
  listKey: "affiliates",
  totalKey: "totalAffiliates",
  activeKey: "activeAffiliates",
  excludeKey: "excludeAffiliateId",
});

export {
  formatAffiliateVoucherRecord,
  listAffiliateVouchers,
  getAffiliateVoucherById,
  createAffiliateVoucher,
  updateAffiliateVoucher,
  deleteAffiliateVoucher,
  recordAffiliateTransfer,
};
