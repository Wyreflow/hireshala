import AffiliateVoucher from "./affiliateVoucher.model.js";
import { createPartnerVoucherService } from "./partnerVoucher.service.js";

const affiliateVoucherService = createPartnerVoucherService({
  Model: AffiliateVoucher,
  partnerLabel: "Affiliate",
  defaultVoucherType: "Affiliate Voucher",
  listKey: "affiliates",
  totalKey: "totalAffiliates",
  activeKey: "activeAffiliates",
  excludeKey: "excludeAffiliateId",
});

export const {
  formatRecord: formatAffiliateVoucherRecord,
  listRecords: listAffiliateVouchers,
  getRecordById: getAffiliateVoucherById,
  createRecord: createAffiliateVoucher,
  updateRecord: updateAffiliateVoucher,
  deleteRecord: deleteAffiliateVoucher,
  recordTransfer: recordAffiliateTransfer,
} = affiliateVoucherService;

export default affiliateVoucherService;
