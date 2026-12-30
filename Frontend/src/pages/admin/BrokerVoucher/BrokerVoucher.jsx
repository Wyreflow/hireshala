import { useMemo } from "react";
import {
  createAdminBrokerVoucher,
  deleteAdminBrokerVoucher,
  getAdminBrokerVouchers,
  recordAdminBrokerTransfer,
  updateAdminBrokerVoucher,
} from "../../../services/admin/coupon-management";
import PartnerVoucherPage from "./PartnerVoucherPage";
import { BROKER_PARTNER_CONFIG } from "./utils/brokerVoucherHelpers";

export default function BrokerVoucher() {
  const api = useMemo(
    () => ({
      list: getAdminBrokerVouchers,
      create: createAdminBrokerVoucher,
      update: updateAdminBrokerVoucher,
      remove: deleteAdminBrokerVoucher,
      recordTransfer: recordAdminBrokerTransfer,
    }),
    []
  );

  return <PartnerVoucherPage partnerConfig={BROKER_PARTNER_CONFIG} api={api} />;
}
