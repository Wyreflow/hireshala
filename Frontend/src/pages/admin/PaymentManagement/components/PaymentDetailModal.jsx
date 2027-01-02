import { useState } from "react";
import { X, Download, CheckCircle2, Clock, XCircle } from "lucide-react";
import { downloadPaymentReceipt } from "../../../../services/admin/payment-management";

const buildLocalReceiptText = (transaction) => `==================================================
              HIRESHALA PAYMENT RECEIPT
==================================================
S.No                : ${transaction.sNo || 1}
HS Unique ID        : ${transaction.uniqueId || "—"}
Transaction ID      : ${transaction.transactionId || "—"}
Transaction Mode    : ${transaction.mode || "—"}
UTR Number          : ${transaction.utrNo || "—"}
Candidate Name      : ${transaction.name || "—"}
Email Address       : ${transaction.email || "—"}
Mobile Number       : ${transaction.mobile || "—"}
Payment Date/Time   : ${transaction.date || "—"} ${transaction.time || ""}
Service Enrolled    : ${transaction.enrollment || "—"}
Service Expiry Date : ${transaction.expiryDate || "—"}
Payment Status      : ${transaction.status || "—"}
Amount Collected    : ${transaction.amount || "₹0"}${
  transaction.failureReason ? `\nFailure Reason      : ${transaction.failureReason}` : ""
}
==================================================
Thank you for choosing HireShala!
==================================================
`;

const getStatusBadge = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "success" || normalized === "payment done") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" /> Success
      </span>
    );
  }
  if (normalized === "failed") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5" /> Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      <Clock className="w-3.5 h-3.5" /> Pending
    </span>
  );
};

const PaymentDetailModal = ({ isOpen, onClose, transaction }) => {
  const [downloading, setDownloading] = useState(false);

  if (!isOpen || !transaction) return null;

  const handleDownload = async () => {
    const filename = `Receipt_${transaction.uniqueId || "HS"}_${transaction.transactionId || "TXN"}.txt`;
    if (transaction.id) {
      setDownloading(true);
      const res = await downloadPaymentReceipt(transaction.id, filename);
      setDownloading(false);
      if (res?.success) return;
    }

    const content = buildLocalReceiptText(transaction);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const detailsList = [
    { label: "S.No", value: transaction.sNo || 1 },
    { label: "HS Unique ID", value: transaction.uniqueId || "—", isBold: true },
    { label: "Transaction ID", value: transaction.transactionId || "—", isMono: true },
    { label: "Candidate Name", value: transaction.name || "—", isBold: true },
    { label: "Email Address", value: transaction.email || "—" },
    { label: "Mobile Number", value: transaction.mobile || "—" },
    { label: "Service Name", value: transaction.enrollment || "—", isBold: true },
    { label: "Amount", value: transaction.amount || "₹0", isBold: true, highlight: true },
    { label: "Payment Method", value: transaction.mode || "—" },
    { label: "UTR Number", value: transaction.utrNo || "—", isMono: true },
    {
      label: "Payment Date",
      value: `${transaction.date || "—"} ${transaction.time || ""}`.trim(),
    },
    { label: "Service Expiry", value: transaction.expiryDate || "—" },
    {
      label: "Payment Status",
      customRender: getStatusBadge(transaction.status),
    },
    ...(transaction.failureReason ||
    String(transaction.status || "").toLowerCase() === "failed"
      ? [
          {
            label: "Failure Reason",
            value:
              transaction.failureReason ||
              "Payment failed or was not completed at gateway.",
            isFailure: true,
          },
        ]
      : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 w-full h-full cursor-default bg-transparent border-0"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-[540px] bg-white rounded-2xl shadow-2xl overflow-hidden z-10 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
        {/* Header Bar */}
        <div className="w-full h-14 bg-[#1649BB] px-5 py-3 flex items-center justify-between border-b border-blue-800 shrink-0">
          <div>
            <h3 className="font-['Inter'] font-medium text-sm sm:text-base text-white">
              Transaction Details
            </h3>
            <p className="text-xs text-blue-100 font-normal">
              Reference #{transaction.transactionId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal button"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-2.5 divide-y divide-slate-100 flex-1">
          {detailsList.map((item, index) => (
            <div
              key={index}
              className="grid grid-cols-[130px_16px_1fr] items-center pt-2.5 first:pt-0 text-xs font-['Inter']"
            >
              <span className="font-medium text-slate-500">
                {item.label}
              </span>
              <span className="text-slate-400 font-normal">:</span>
              <div className="break-all">
                {item.customRender ? (
                  item.customRender
                ) : (
                  <span
                    className={`${item.highlight
                      ? "text-blue-600 font-semibold text-sm"
                      : item.isFailure
                        ? "inline-block text-rose-700 bg-rose-50 border border-rose-200/80 px-2.5 py-1 rounded-md font-medium text-xs"
                        : item.isBold
                          ? "font-semibold text-slate-800"
                          : item.isMono
                            ? "font-mono text-slate-900 font-semibold text-xs"
                            : "text-slate-700 font-normal"
                      }`}
                  >
                    {item.value}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 text-xs font-normal text-slate-600 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5 text-slate-400" />
            Close
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="flex-1 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-3 text-xs font-normal text-white flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading ? "Downloading..." : "Download Receipt"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentDetailModal;
