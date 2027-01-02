export const SERVICE_FILTERS = [
  "All",
  "Corporate Launchpad",
  "Internship Program",
  "Premium Opportunities",
  "Recruiter Job Post",
  "Career Support",
];

export const PAYMENT_STATUS_FILTERS = [
  "All Payments",
  "Success",
  "Pending",
  "Failed",
];

export const EMPTY_KPI_STATS = {
  totalCollected: "₹0",
  successfulPayments: "0",
  todaysCollection: "₹0",
  thisMonth: "₹0",
};

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const formatCurrency = (amount) => {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `₹${safe.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};

export const formatDayMonth = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  return `${day} ${SHORT_MONTHS[d.getMonth()]}`;
};

export const toIsoDateString = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export const getPresetDateRange = (preset, now = new Date()) => {
  const y = now.getFullYear();
  const m = now.getMonth();
  const todayStr = toIsoDateString(now);

  if (preset === "Today") {
    return { fromDate: todayStr, toDate: todayStr };
  }
  if (preset === "This Month") {
    const startOfMonth = new Date(y, m, 1);
    const endOfMonth = new Date(y, m + 1, 0);
    return {
      fromDate: toIsoDateString(startOfMonth),
      toDate: toIsoDateString(endOfMonth),
    };
  }
  if (preset === "This Year") {
    return {
      fromDate: `${y}-01-01`,
      toDate: `${y}-12-31`,
    };
  }
  return { fromDate: "", toDate: "" };
};

export const splitPaymentDateTime = (displayDate) => {
  if (!displayDate || displayDate === "—") return { date: "—", time: "" };
  const parts = String(displayDate).trim().split(/\s+/);
  return {
    date: parts.slice(0, 3).join(" ") || displayDate,
    time: parts.slice(3).join(" "),
  };
};

export const mapPaymentRowToModal = (item, fallbackSNo = 1) => {
  const { date, time } = splitPaymentDateTime(item.paymentDate);
  const amountVal =
    item.formattedAmount ||
    (item.amount !== undefined && item.amount !== null ? formatCurrency(item.amount) : "₹0");

  return {
    id: item.id || item._id,
    sNo: item.sNo || fallbackSNo,
    uniqueId: item.hsUniqueId || item.uniqueId || "—",
    transactionId: item.transactionId || "—",
    mode: item.paymentMethod || item.transactionMode || "—",
    utrNo: item.utrNo || "—",
    name: item.name || "—",
    email: item.email || "—",
    mobile: item.mobile || "—",
    date,
    time,
    enrollment: item.serviceName || item.enrollmentType || "—",
    expiryDate: item.serviceExpiryDate || "—",
    status: item.paymentStatus || item.status || "Pending",
    failureReason: item.failureReason || null,
    amount: amountVal,
  };
};
