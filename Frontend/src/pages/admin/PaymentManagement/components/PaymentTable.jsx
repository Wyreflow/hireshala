import { useState, useEffect } from "react";
import { Calendar as CalendarIcon, AlertCircle } from "lucide-react";
import PaymentDetailModal from "./PaymentDetailModal";
import { useRouteModalId } from "../../../../components/admin/common/useRouteModalId";
import {
  ViewButton,
  CommonPagination,
  AdminSearchBar,
  ExportButton,
} from "../../../../components/admin/common";
import {
  getPayments,
  exportPaymentsCsv,
} from "../../../../services/admin/payment-management";
import {
  SERVICE_FILTERS,
  PAYMENT_STATUS_FILTERS,
  getPresetDateRange,
  mapPaymentRowToModal,
} from "../data/paymentHelpers";

const getStatusBadgeClasses = (status) => {
  if (status === "Pending") {
    return "bg-amber-50 text-amber-700 border border-amber-200/60";
  }
  if (status === "Failed") {
    return "bg-rose-50 text-rose-700 border border-rose-200/60";
  }
  return "bg-emerald-50 text-emerald-600 border border-emerald-200/60";
};

const DateFilterInput = ({ id, label, value, onUpdate }) => (
  <div className="w-[138px] shrink-0">
    <div className="flex items-center justify-between mb-1">
      <label
        htmlFor={id}
        className="block text-[10px] font-normal text-slate-400"
      >
        {label}
      </label>
      {value && (
        <button
          type="button"
          onClick={() => onUpdate("")}
          className="text-[10px] text-blue-600 hover:text-red-500 font-normal transition-colors cursor-pointer"
        >
          Clear
        </button>
      )}
    </div>
    <div className="relative group">
      <input
        id={id}
        type="date"
        value={value}
        onClick={(e) => e.target.showPicker?.()}
        onChange={(e) => onUpdate(e.target.value)}
        className={`w-full h-9 bg-white border ${
          value
            ? "border-blue-500 ring-1 ring-blue-500/10 text-slate-700 font-normal"
            : "border-slate-200 text-slate-500 font-normal"
        } rounded-lg px-2.5 pr-7 text-[11px] cursor-pointer hover:border-slate-300 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-100 transition-all shadow-2xs`}
      />
      <CalendarIcon
        className={`w-3.5 h-3.5 ${
          value ? "text-blue-500" : "text-slate-400 group-hover:text-slate-500"
        } absolute right-2 top-2.5 pointer-events-none transition-colors`}
      />
    </div>
  </div>
);

const PaymentTable = ({
  selectedService: propService = "All",
  onServiceChange,
  hidePills = false,
  refreshKey = 0,
}) => {
  const [localService, setLocalService] = useState("All");
  const selectedService = onServiceChange ? propService : localService;
  const setSelectedService = onServiceChange || setLocalService;

  const [dateRangePreset, setDateRangePreset] = useState("All Time");
  const [paymentStatus, setPaymentStatus] = useState("All Payments");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pageState, setPageState] = useState({ service: selectedService, page: 1 });
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [manualReload, setManualReload] = useState(0);

  const currentPage = pageState.service === selectedService ? pageState.page : 1;
  const setCurrentPage = (page) => setPageState({ service: selectedService, page });

  const requestKey = `${currentPage}|${rowsPerPage}|${debouncedSearch}|${selectedService}|${paymentStatus}|${fromDate}|${toDate}|${manualReload}`;
  const [tableState, setTableState] = useState({
    key: "",
    transactions: [],
    totalEntries: 0,
    totalPages: 1,
    error: "",
  });
  const [isExporting, setIsExporting] = useState(false);

  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("payment-management");
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPageState({ service: selectedService, page: 1 });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedService]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      const params = {
        page: currentPage,
        limit: rowsPerPage,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (selectedService && selectedService !== "All") params.service = selectedService;
      if (paymentStatus && paymentStatus !== "All Payments") params.status = paymentStatus;
      if (fromDate) params.startDate = fromDate;
      if (toDate) params.endDate = toDate;

      const res = await getPayments(params);
      if (!active) return;
      const data = res?.data?.data;
      if (res?.success && data) {
        const pg = data.pagination || {};
        setTableState({
          key: requestKey,
          transactions: Array.isArray(data.payments) ? data.payments : [],
          totalEntries: Number(pg.totalRecords || 0),
          totalPages: Math.max(1, Number(pg.totalPages || 1)),
          error: "",
        });
      } else {
        setTableState({
          key: requestKey,
          transactions: [],
          totalEntries: 0,
          totalPages: 1,
          error: res?.message || "Could not load transactions.",
        });
      }
    };

    void run();

    return () => {
      active = false;
    };
  }, [
    currentPage,
    rowsPerPage,
    debouncedSearch,
    selectedService,
    paymentStatus,
    fromDate,
    toDate,
    refreshKey,
    manualReload,
    requestKey,
  ]);

  const isLoading = tableState.key !== requestKey;
  const { transactions, totalEntries, totalPages, error: loadError } = tableState;

  const handleDatePreset = (preset) => {
    setDateRangePreset(preset);
    const range = getPresetDateRange(preset);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
    setCurrentPage(1);
  };

  const handleExport = async () => {
    if (!totalEntries || isExporting) return;
    setIsExporting(true);
    const params = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (selectedService && selectedService !== "All") params.service = selectedService;
    if (paymentStatus && paymentStatus !== "All Payments") params.status = paymentStatus;
    if (fromDate) params.startDate = fromDate;
    if (toDate) params.endDate = toDate;

    await exportPaymentsCsv(params);
    setIsExporting(false);
  };

  const handleRowClick = (item, idx) => {
    const serialNo = (currentPage - 1) * rowsPerPage + idx + 1;
    setSelectedTransaction(mapPaymentRowToModal(item, item.sNo || serialNo));
    setIsModalOpen(true);
    openRouteId(item?.id || item?._id || item?.transactionId);
  };

  const renderTableBody = () => {
    if (isLoading) {
      return (
        <tr>
          <td colSpan={17} className="py-10 text-center text-slate-400 font-normal">
            Loading payment transactions...
          </td>
        </tr>
      );
    }

    if (loadError) {
      return (
        <tr>
          <td colSpan={17} className="py-10 text-center text-rose-600 font-normal">
            <div className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => setManualReload((n) => n + 1)}
                className="ml-2 text-blue-600 underline hover:text-blue-700 cursor-pointer"
              >
                Retry
              </button>
            </div>
          </td>
        </tr>
      );
    }

    if (transactions.length === 0) {
      return (
        <tr>
          <td colSpan={17} className="py-10 text-center text-slate-400 font-normal">
            No transactions found matching your filters.
          </td>
        </tr>
      );
    }

    return transactions.map((item, index) => (
      <tr
        key={item.id || `${item.hsUniqueId}-${index}`}
        className="hover:bg-blue-50/30 transition-colors group"
      >
        <td className="py-2.5 px-3 text-slate-600 font-medium text-center">
          {item.sNo || (currentPage - 1) * rowsPerPage + index + 1}
        </td>
        <td className="py-2.5 px-3 font-medium text-blue-600 whitespace-nowrap">
          {item.hsUniqueId || item.uniqueId || "—"}
        </td>
        <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">
          {item.name || "—"}
        </td>
        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap font-normal">
          {item.email || "—"}
        </td>
        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap font-medium">
          {item.mobile || "—"}
        </td>
        <td className="py-2.5 px-3 font-mono text-slate-800 text-xs font-medium whitespace-nowrap">
          {item.transactionId || "—"}
        </td>
        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap font-normal">
          {item.serviceName || item.enrollmentType || "—"}
        </td>
        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap font-normal">
          {item.jobRole || "—"}
        </td>
        <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
          {item.formattedAmount || `₹${Number(item.amount || 0).toLocaleString("en-IN")}`}
        </td>
        <td className="py-2.5 px-3 whitespace-nowrap">
          {Number(item.discountAmount) > 0 ? (
            <span className="font-medium text-emerald-600">
              {item.formattedDiscountAmount ||
                `₹${Number(item.discountAmount).toLocaleString("en-IN")}`}
            </span>
          ) : (
            <span className="text-slate-400">
              {item.formattedDiscountAmount && item.formattedDiscountAmount !== "NA"
                ? item.formattedDiscountAmount
                : "NA"}
            </span>
          )}
        </td>
        <td className="py-2.5 px-3 whitespace-nowrap">
          {item.discountVoucherName && item.discountVoucherName !== "NA" ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-[#0052CC] border border-blue-200/70 font-mono text-[10px] font-medium">
              {item.discountVoucherName}
            </span>
          ) : item.couponCode ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-[#0052CC] border border-blue-200/70 font-mono text-[10px] font-medium">
              {item.couponCode}
            </span>
          ) : (
            <span className="text-slate-400">NA</span>
          )}
        </td>
        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap font-medium">
          {item.paymentMethod || item.transactionMode || "—"}
        </td>
        <td
          className={`py-2.5 px-3 font-mono text-xs whitespace-nowrap ${
            item.utrNo && item.utrNo !== "—"
              ? "text-slate-900 font-semibold"
              : "text-slate-400 font-normal"
          }`}
        >
          {item.utrNo || "—"}
        </td>
        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap font-normal">
          {item.paymentDate || "—"}
        </td>
        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap font-normal">
          {item.serviceExpiryDate || "—"}
        </td>
        <td className="py-2.5 px-3 text-center whitespace-nowrap">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal ${getStatusBadgeClasses(
              item.paymentStatus || item.status
            )}`}
          >
            {item.paymentStatus || item.status || "Pending"}
          </span>
        </td>
        <td className="py-2 px-3 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.05)] z-10 transition-colors">
          <ViewButton onClick={() => handleRowClick(item, index)} label="View" />
        </td>
      </tr>
    ));
  };

  return (
    <div className="space-y-4">
      {!hidePills && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {SERVICE_FILTERS.map((service) => {
            const isActive = selectedService === service;
            return (
              <button
                key={service}
                type="button"
                onClick={() => {
                  setSelectedService(service);
                  setPageState({ service, page: 1 });
                }}
                className={`px-3 py-1 rounded-lg text-xs font-normal whitespace-nowrap transition-all duration-150 cursor-pointer ${
                  isActive
                    ? "bg-[#005DF6] text-white shadow-2xs font-medium"
                    : "bg-white text-slate-500 border border-slate-200/80 hover:bg-slate-50 hover:text-slate-700 shadow-2xs"
                }`}
              >
                {service}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Payment Tracker Card */}
      <div className="bg-white rounded-xl border border-slate-200/70 shadow-2xs overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-medium text-slate-700">
              Payment Tracker
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5 font-normal">
              Only successful payments count toward collected revenue.
            </p>
          </div>

          <span className="self-start sm:self-auto px-2.5 py-0.5 bg-slate-50 text-slate-400 rounded-full text-[11px] font-normal border border-slate-100">
            {totalEntries} records
          </span>
        </div>

        {/* Filters Toolbar */}
        <div className="p-3 sm:p-4 bg-slate-50/50 border-b border-slate-100">
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <span className="block text-[10px] font-normal text-slate-400 mb-1">
                Search Transactions
              </span>
              <AdminSearchBar
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => {
                  setSearchQuery("");
                  setDebouncedSearch("");
                  setCurrentPage(1);
                }}
                placeholder="Search by ID, name, email, mobile, UTR, amount..."
                className="rounded-lg h-9"
              />
            </div>

            <div className="w-[130px] shrink-0">
              <label
                htmlFor="payment-status-filter"
                className="block text-[10px] font-normal text-slate-400 mb-1"
              >
                Payment Status
              </label>
              <select
                id="payment-status-filter"
                value={paymentStatus}
                onChange={(e) => {
                  setPaymentStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-9 bg-white border border-slate-200 rounded-lg px-2.5 text-[11px] text-slate-600 focus:outline-none focus:border-blue-500 cursor-pointer shadow-2xs"
              >
                {PAYMENT_STATUS_FILTERS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="w-full sm:w-auto shrink-0">
              <span className="block text-[10px] font-normal text-slate-400 mb-1">
                Date Range
              </span>
              <div className="inline-flex bg-white rounded-lg border border-slate-200 p-0.5 shadow-2xs h-9 items-center">
                {["All Time", "Today", "This Month", "This Year"].map((preset) => {
                  const isPresetActive = dateRangePreset === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleDatePreset(preset)}
                      className={`h-full px-2.5 rounded-md text-[11px] font-normal transition-all whitespace-nowrap cursor-pointer ${
                        isPresetActive
                          ? "bg-blue-600 text-white font-medium shadow-2xs"
                          : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <DateFilterInput
              id="payment-from-date"
              label="From Date"
              value={fromDate}
              onUpdate={(val) => {
                setFromDate(val);
                setDateRangePreset("Custom");
                setCurrentPage(1);
              }}
            />

            <DateFilterInput
              id="payment-to-date"
              label="To Date"
              value={toDate}
              onUpdate={(val) => {
                setToDate(val);
                setDateRangePreset("Custom");
                setCurrentPage(1);
              }}
            />

            <div className="shrink-0 ml-auto">
              <ExportButton
                onClick={handleExport}
                label={isExporting ? "Exporting..." : "Export CSV"}
                variant="primary"
                disabled={!totalEntries || isExporting}
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px] font-['Inter',sans-serif]">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
                <th className="py-3 px-3 whitespace-nowrap text-center w-12">S.No</th>
                <th className="py-3 px-3 whitespace-nowrap">HS Unique ID</th>
                <th className="py-3 px-3 whitespace-nowrap">Name</th>
                <th className="py-3 px-3 whitespace-nowrap">Email ID</th>
                <th className="py-3 px-3 whitespace-nowrap">Mobile No</th>
                <th className="py-3 px-3 whitespace-nowrap">Transaction ID</th>
                <th className="py-3 px-3 whitespace-nowrap">Service Name</th>
                <th className="py-3 px-3 whitespace-nowrap">Role / Job Role</th>
                <th className="py-3 px-3 whitespace-nowrap">Amount</th>
                <th className="py-3 px-3 whitespace-nowrap">Discount Amount</th>
                <th className="py-3 px-3 whitespace-nowrap">Discount Voucher Name</th>
                <th className="py-3 px-3 whitespace-nowrap">Payment Method</th>
                <th className="py-3 px-3 whitespace-nowrap">UTR No</th>
                <th className="py-3 px-3 whitespace-nowrap">Payment Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Service Expiry Date</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Payment Status</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky right-0 bg-[#FAFBFD] border-l border-slate-200/70 text-slate-400 font-medium z-20">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-normal text-slate-600">
              {renderTableBody()}
            </tbody>
          </table>
        </div>

        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalEntries}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size);
            setCurrentPage(1);
          }}
        />
      </div>

      {selectedTransaction && (
        <PaymentDetailModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedTransaction(null);
            closeRouteId();
          }}
          transaction={selectedTransaction}
        />
      )}
    </div>
  );
};

export default PaymentTable;
