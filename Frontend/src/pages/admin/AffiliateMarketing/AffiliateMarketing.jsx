import { useMemo } from "react";
import {
  createAdminAffiliateVoucher,
  deleteAdminAffiliateVoucher,
  getAdminAffiliateVouchers,
  recordAdminAffiliateTransfer,
  updateAdminAffiliateVoucher,
} from "../../../services/admin/coupon-management";
import PartnerVoucherPage from "../BrokerVoucher/PartnerVoucherPage";
import { AFFILIATE_PARTNER_CONFIG } from "../BrokerVoucher/utils/brokerVoucherHelpers";

export default function AffiliateMarketing() {
  const api = useMemo(
    () => ({
      list: getAdminAffiliateVouchers,
      create: createAdminAffiliateVoucher,
      update: updateAdminAffiliateVoucher,
      remove: deleteAdminAffiliateVoucher,
      recordTransfer: recordAdminAffiliateTransfer,
    }),
    []
  );

  return (
    <PartnerVoucherPage partnerConfig={AFFILIATE_PARTNER_CONFIG} api={api} />
  );
}
