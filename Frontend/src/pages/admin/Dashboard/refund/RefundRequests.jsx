import { useMemo, useState } from "react";
import { Download } from "lucide-react";

import CommonPagination from "../../../../components/admin/common/CommonPagination";
import refundData from "../data/refundData";
import ViewButton from "../../../../components/admin/common/ViewButton";
import StatusDropdown from "../../../../components/admin/common/StatusDropdown";
import AdminSearchBar from "../../../../components/admin/common/AdminSearchBar";

// =========================
// STATUS STYLES
// =========================

const statusStyles = {
  Pending: {
    wrapper: "border-[#FFE3C2] bg-[#FFF8EF] text-[#E76A00]",
    dot: "bg-[#FF8500]",
  },

  Approved: {
    wrapper: "border-[#C9F1D8] bg-[#F0FFF5] text-[#008A3E]",
    dot: "bg-[#16C35B]",
  },

  Rejected: {
    wrapper: "border-[#FFD5D5] bg-[#FFF5F5] text-[#E52D2D]",
    dot: "bg-[#FF4040]",
  },
};

// =========================
// TABS
// =========================

const tabs = [
  {
    label: "All Requests",
    value: "All",
  },
  {
    label: "Pending",
    value: "Pending",
  },
  {
    label: "Approved",
    value: "Approved",
  },
  {
    label: "Rejected",
    value: "Rejected",
  },
];

// =========================
// STATUS DROPDOWN OPTIONS
// =========================

const statusOptions = [
  {
    label: "All",
    value: "All",
    color: "font-semibold text-[#18253A]",
  },
  {
    label: "Pending",
    value: "Pending",
    color: "font-semibold text-[#F06418]",
  },
  {
    label: "Approved",
    value: "Approved",
    color: "font-semibold text-[#00A63C]",
  },
  {
    label: "Rejected",
    value: "Rejected",
    color: "font-semibold text-[#EF1B23]",
  },
];

// =========================
// TABLE HEADINGS
// =========================

const tableHeadings = [
  "Request ID",
  "User Details",
  "Order Details",
  "Amount",
  "Reason",
  "Requested On",
  "Status",
  "Action",
];

// =========================
// COMPONENT
// =========================

const RefundRequests = () => {
  const [activeTab, setActiveTab] = useState("All");

  const [search, setSearch] = useState("");

  const [status, setStatus] = useState("All");

  const [currentPage, setCurrentPage] = useState(1);

  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [openDropdown, setOpenDropdown] = useState(null);

  // =========================
  // COUNTS
  // =========================

  const counts = useMemo(() => {
    return refundData.reduce(
      (acc, item) => {
        acc.All += 1;

        if (item.status === "Pending") {
          acc.Pending += 1;
        }

        if (item.status === "Approved") {
          acc.Approved += 1;
        }

        if (item.status === "Rejected") {
          acc.Rejected += 1;
        }

        return acc;
      },
      {
        All: 0,
        Pending: 0,
        Approved: 0,
        Rejected: 0,
      }
    );
  }, []);

  // =========================
  // FILTER
  // =========================

  const filteredRefunds = useMemo(() => {
    const query = search.trim().toLowerCase();

    return refundData.filter((refund) => {
      // Tab filter
      const matchesTab =
        activeTab === "All" ||
        refund.status === activeTab;

      // Status dropdown filter
      const matchesStatus =
        status === "All" ||
        refund.status === status;

      // Search filter
      const matchesSearch =
        !query ||
        refund.id?.toLowerCase().includes(query) ||
        refund.user?.toLowerCase().includes(query) ||
        refund.orderId?.toLowerCase().includes(query);

      return (
        matchesTab &&
        matchesStatus &&
        matchesSearch
      );
    });
  }, [activeTab, status, search]);

  // =========================
  // PAGINATION
  // =========================

  const totalItems = filteredRefunds.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalItems / rowsPerPage)
  );

  const safeCurrentPage = Math.min(
    currentPage,
    totalPages
  );

  const paginatedRefunds = useMemo(() => {
    const start =
      (safeCurrentPage - 1) * rowsPerPage;

    const end = start + rowsPerPage;

    return filteredRefunds.slice(start, end);
  }, [
    filteredRefunds,
    safeCurrentPage,
    rowsPerPage,
  ]);

  // =========================
  // TAB CHANGE
  // =========================

  const handleTabChange = (value) => {
    setActiveTab(value);
    setCurrentPage(1);

    // Dropdown ko reset karna optional hai
    setStatus("All");
  };

  // =========================
  // SEARCH
  // =========================

  const handleSearch = (value) => {
    setSearch(value);
    setCurrentPage(1);
  };

  // =========================
  // STATUS CHANGE
  // =========================

  const handleStatusChange = (value) => {
    setStatus(value);
    setCurrentPage(1);

    // Agar status dropdown se filter kar rahe hain,
    // tab ko All kar dena better UX hai
    setActiveTab("All");
  };

  // =========================
  // ROWS CHANGE
  // =========================

  const handleRowsChange = (value) => {
    setRowsPerPage(Number(value));
    setCurrentPage(1);
  };

  // =========================
  // RENDER
  // =========================

  return (
    <section className="mt-4 w-full overflow-hidden rounded-[14px] bg-white shadow-sm">

      {/* =========================
          TOP BAR
      ========================= */}

      <div className="flex flex-col gap-3 border-b border-[#E8EBF0] px-4 pt-3 lg:flex-row lg:items-center lg:justify-between">

        {/* =========================
            TABS
        ========================= */}

        <div className="flex w-full overflow-x-auto scrollbar-hide lg:w-auto">
          {tabs.map((tab) => {
            const isActive =
              activeTab === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() =>
                  handleTabChange(tab.value)
                }
                className={`relative flex shrink-0 items-center gap-2 px-3 py-3 cursor-pointer text-[14px] font-medium transition ${
                  isActive
                    ? "text-[#1554E8]"
                    : "text-[#687386] hover:text-[#1554E8]"
                } ${
                  isActive
                    ? "after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-[#1554E8]"
                    : ""
                }`}
              >
                {tab.label}

                {/* Count */}

                {tab.value !== "All" && (
                  <span
                    className={`rounded-full px-[8px] py-[2px] text-[11px]   font-medium ${
                      tab.value === "Pending"
                        ? "bg-[#FFEDD5] text-[#EA580C]"
                        : tab.value === "Approved"
                        ? "bg-[#DCFCE7] text-[#16A34A]"
                        : "bg-[#F3E8FF] text-[#9333EA]"
                    }`}
                  >
                    {counts[tab.value]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* =========================
            FILTERS
        ========================= */}

        <div className="flex w-full flex-wrap items-center gap-3 pb-3 lg:w-auto lg:flex-nowrap">

          {/* SEARCH */}

          <AdminSearchBar
            value={search}
            onChange={(e) => handleSearch(e.target ? e.target.value : e)}
            onClear={() => handleSearch("")}
            placeholder="Search by Req ID..."
            className="sm:w-[275px]"
          />

          {/* STATUS DROPDOWN */}

          <StatusDropdown
            label="Status"
            options={statusOptions}
            value={status}
            onChange={handleStatusChange}
            width="lg:w-[135px]"
            isOpen={openDropdown === "status"}
            onToggle={(open) =>
              setOpenDropdown(
                open ? "status" : null
              )
            }
          />

          {/* EXPORT */}

          <button
            type="button"
            className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[9px] border border-[#C9D8FF] bg-white px-5 text-[14px] font-medium text-[#1554E8] transition hover:bg-[#F5F8FF]"
          >
            <Download size={16} />
            Export
          </button>
        </div>
      </div>

      {/* =========================
          TABLE
      ========================= */}

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[1050px] border-collapse">

          {/* TABLE HEAD */}

          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
              {tableHeadings.map((heading) => (
                <th
                  key={heading}
                  className="px-3 py-3 text-left text-[11px] font-medium text-slate-400"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          {/* TABLE BODY */}

          <tbody>
            {paginatedRefunds.length > 0 ? (
              paginatedRefunds.map((refund) => {
                const style =
                  statusStyles[refund.status];

                return (
                  <tr
                    key={refund.id}
                    className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600"
                  >
                    {/* Request ID */}
                    <td className="px-3 py-2.5 text-blue-600 font-normal whitespace-nowrap">
                      {refund.id}
                    </td>

                    {/* User Details */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="font-normal text-slate-700">
                        {refund.user}
                      </p>
                      <p className="text-[10px] text-slate-400 font-normal">
                        {refund.email}
                      </p>
                    </td>

                    {/* Order Details */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="font-normal text-slate-700">
                        {refund.orderId}
                      </p>
                      <p className="text-[10px] text-slate-400 font-normal">
                        {refund.order}
                      </p>
                    </td>

                    {/* Amount */}
                    <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                      ₹{Number(refund.amount || 0).toLocaleString("en-IN")}
                    </td>

                    {/* Reason */}
                    <td className="px-3 py-2.5 font-normal text-slate-600">
                      {refund.reason}
                    </td>

                    {/* Requested On */}
                    <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">
                      <p>{refund.date}</p>
                      <p className="text-[10px] text-slate-400">{refund.time}</p>
                    </td>

                    {/* Status */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {style && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-normal ${style.wrapper}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                          />
                          {refund.status}
                        </span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                      <ViewButton label="View" />
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center text-[14px] text-[#7A8494]"
                >
                  No refund requests found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* =========================
          PAGINATION
      ========================= */}

      <CommonPagination
        currentPage={safeCurrentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={handleRowsChange}
      />
    </section>
  );
};

export default RefundRequests;