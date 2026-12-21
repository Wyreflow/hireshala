import {
  useMemo,
  useState,
  useCallback,
} from "react";

import {
  CalendarDays,
  Download,
  RotateCcw,
} from "lucide-react";

import CommonPagination from "../../../../components/admin/common/CommonPagination";
import StatusDropdown from "../../../../components/admin/common/StatusDropdown";
import EnquiryDetailsModal from "./EnquiryDetailsModal";
import ViewButton from "../../../../components/admin/common/ViewButton";
import AdminSearchBar from "../../../../components/admin/common/AdminSearchBar";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 500, 1000];

const RecruiterTable = ({
  recruiters = [],
  onExport,
}) => {
  // =========================
  // STATE
  // =========================

  const [selectedRecruiter, setSelectedRecruiter] = useState(null);

  const [recruiterList, setRecruiterList] = useState(recruiters);

  const [search, setSearch] = useState("");

  const [status, setStatus] = useState("All");

  const [accountType, setAccountType] = useState("All");

  const [dateRange, setDateRange] = useState("");

  const [currentPage, setCurrentPage] = useState(1);

  const [openDropdown, setOpenDropdown] = useState(null);

  const [rowsPerPage, setRowsPerPage] = useState(
    PAGE_SIZE_OPTIONS[0]
  );

  // =========================
  // SYNC DATA
  // =========================

  const [prevRecruiters, setPrevRecruiters] = useState(recruiters);
  if (recruiters !== prevRecruiters) {
    setPrevRecruiters(recruiters);
    setRecruiterList(recruiters);
  }

  // =========================
  // DROPDOWN OPTIONS
  // =========================

  const statusOptions = [
    {
      label: "ALL",
      value: "All",
      color: "font-semibold text-[#18253A]",
    },
    {
      label: "Pending",
      value: "Pending",
      color: "font-semibold text-[#F06418]",
    },
    {
      label: "Active",
      value: "Active",
      color: "font-semibold text-[#00A63C]",
    },
    {
      label: "Hold",
      value: "Hold",
      color: "font-semibold text-[#EF1B23]",
    },
    {
      label: "Inactive",
      value: "Inactive",
      color: "font-semibold text-[#EF1B23]",
    },
  ];

  const accountTypeOptions = [
    {
      label: "ALL",
      value: "All",
      color: "font-semibold text-[#18253A]",
    },
    {
      label: "Corporate",
      value: "Corporate",
      color: "font-semibold text-[#1D4ED8]",
    },
    {
      label: "Individual",
      value: "Individual",
      color: "font-semibold text-[#1D4ED8]",
    },
  ];

  // =========================
  // FILTERED DATA
  // =========================

  const filteredRecruiters = useMemo(() => {
    const query = search.trim().toLowerCase();

    return recruiterList.filter((item) => {
      // =========================
      // SEARCH
      // =========================

      const matchesSearch =
        !query ||
        [
          item.recruiter,
          item.company,
          item.email,
          item.status,
          item.accountType,
          item.createdDate,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(query)
        );

      // =========================
      // STATUS
      // =========================

      const matchesStatus =
        status === "All" ||
        String(item.status ?? "").toLowerCase() ===
        status.toLowerCase();

      // =========================
      // ACCOUNT TYPE
      // =========================

      const matchesAccountType =
        accountType === "All" ||
        String(item.accountType ?? "").toLowerCase() ===
        accountType.toLowerCase();

      // =========================
      // DATE
      // =========================

      let matchesDate = true;

      if (dateRange) {
        const createdDate = item.createdDate
          ? new Date(`${item.createdDate}T00:00:00`)
          : null;

        const selectedDate = new Date(
          `${dateRange}T00:00:00`
        );

        matchesDate =
          createdDate &&
          !Number.isNaN(createdDate.getTime()) &&
          !Number.isNaN(selectedDate.getTime()) &&
          createdDate.getTime() === selectedDate.getTime();
      }

      return (
        matchesSearch &&
        matchesStatus &&
        matchesAccountType &&
        matchesDate
      );
    });
  }, [
    recruiterList,
    search,
    status,
    accountType,
    dateRange,
  ]);

  // =========================
  // PAGINATION
  // =========================

  const totalItems = filteredRecruiters.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalItems / rowsPerPage)
  );

  const safePage = Math.min(
    currentPage,
    totalPages
  );

  const startIndex =
    (safePage - 1) * rowsPerPage;

  const currentRecruiters = useMemo(() => {
    return filteredRecruiters.slice(
      startIndex,
      startIndex + rowsPerPage
    );
  }, [
    filteredRecruiters,
    startIndex,
    rowsPerPage,
  ]);

  // =========================
  // SEARCH
  // =========================

  const handleSearch = useCallback((value) => {
    setSearch(value);
    setCurrentPage(1);
  }, []);

  // =========================
  // STATUS
  // =========================

  const handleStatusFilterChange = useCallback(
    (value) => {
      setStatus(value);
      setCurrentPage(1);
    },
    []
  );

  // =========================
  // ACCOUNT TYPE
  // =========================

  const handleAccountTypeChange = useCallback(
    (value) => {
      setAccountType(value);
      setCurrentPage(1);
    },
    []
  );

  // =========================
  // DATE
  // =========================

  const handleDateChange = useCallback((date) => {
    setDateRange(date);
    setCurrentPage(1);
  }, []);

  // =========================
  // PAGE
  // =========================

  const handlePageChange = useCallback(
    (page) => {
      if (
        page < 1 ||
        page > totalPages
      ) {
        return;
      }

      setCurrentPage(page);
    },
    [totalPages]
  );

  // =========================
  // ROWS PER PAGE
  // =========================

  const handleRowsChange = useCallback((value) => {
    const newSize = Number(value);

    setRowsPerPage(newSize);
    setCurrentPage(1);
  }, []);

  // =========================
  // MODAL STATUS CHANGE
  // =========================

  const handleRecruiterStatusChange =
    useCallback(
      (newStatus, recruiter) => {
        if (
          !recruiter?.id ||
          !newStatus
        ) {
          return;
        }

        // Update table
        setRecruiterList((prev) =>
          prev.map((item) =>
            item.id === recruiter.id
              ? {
                ...item,
                status: newStatus,
              }
              : item
          )
        );

        // Update modal
        setSelectedRecruiter((prev) =>
          prev?.id === recruiter.id
            ? {
              ...prev,
              status: newStatus,
            }
            : prev
        );

        setCurrentPage(1);

        // API call here
        // updateRecruiterStatus(
        //   recruiter.id,
        //   newStatus
        // );
      },
      []
    );

  // =========================
  // RESET
  // =========================

  const handleClearFilters =
    useCallback(() => {
      setSearch("");
      setStatus("All");
      setAccountType("All");
      setDateRange("");
      setCurrentPage(1);
    }, []);



  return (
    <div className="mt-4 w-full overflow-hidden rounded-[14px] border border-[#E5E7EB] bg-white shadow-[0_1px_3px_0px_#0000001A]">

      {/* ================= TOOLBAR ================= */}

      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">

        {/* SEARCH */}
        <AdminSearchBar
          value={search}
          onChange={(e) => handleSearch(e.target ? e.target.value : e)}
          onClear={() => handleSearch("")}
          placeholder="Search Recruiters..."
          className="lg:max-w-[487px]"
        />

        {/* FILTERS */}

        <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto sm:flex-wrap lg:flex-nowrap">

          {/* ACCOUNT TYPE */}

          <StatusDropdown
            label="Account "
            options={accountTypeOptions}
            value={accountType}
            onChange={handleAccountTypeChange}
            width="lg:w-[145px]"
            isOpen={
              openDropdown ===
              "accountType"
            }
            onToggle={(open) =>
              setOpenDropdown(
                open
                  ? "accountType"
                  : null
              )
            }
          />

          {/* STATUS */}

          <StatusDropdown
            label="Status"
            options={statusOptions}
            value={status}
            onChange={handleStatusFilterChange}
            width="lg:w-[135px]"
            isOpen={
              openDropdown === "status"
            }
            onToggle={(open) =>
              setOpenDropdown(
                open ? "status" : null
              )
            }
          />

          {/* DATE */}

          <div className="relative w-full lg:w-[175px]">
            <input
              type="date"
              value={dateRange}
              onChange={(e) =>
                handleDateChange(
                  e.target.value
                )
              }
              onClick={(e) =>
                e.currentTarget.showPicker?.()
              }
              className="h-10 w-full cursor-pointer rounded-[10px] border border-[#DCE3ED] bg-white px-4 pr-10 text-[16px] text-[#475467] outline-none transition hover:border-[#8DB4FF] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />

            <CalendarDays
              size={18}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
            />
          </div>

          {/* RESET */}

          <button
            type="button"
            onClick={handleClearFilters}
            className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-[#E5E7EB] bg-white px-3 font-inter text-[12px] text-[#374151] transition-all duration-200 hover:border-[#8DB4FF] hover:bg-[#F8FAFF] hover:text-[#1554D1] sm:px-4 sm:text-[15px]"
          >
            <RotateCcw
              size={18}
              strokeWidth={1.8}
            />
            Reset
          </button>

          {/* EXPORT */}

          <button
            type="button"
            onClick={onExport}
            className="hidden h-10 cursor-pointer items-center justify-center gap-2 rounded-[11px] border border-[#E5E7EB] bg-white px-5 font-inter text-[12px] font-medium text-[#1554D1] transition-all duration-200 hover:border-[#8DB4FF] hover:bg-[#F8FAFF] hover:shadow-[0_4px_10px_rgba(37,99,235,0.10)] sm:flex"
          >
            <Download
              size={18}
              strokeWidth={2}
            />
            Export
          </button>
        </div>
      </div>

      {/* ================= TABLE ================= */}

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse">

          {/* HEADER */}

          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 uppercase tracking-wider select-none">
              <th className="w-[60px] px-3 py-3 text-center">
                S.No
              </th>

              <th className="px-3 py-3 text-left">
                Recruiter
              </th>

              <th className="px-3 py-3 text-left">
                Company
              </th>

              <th className="px-3 py-3 text-left">
                Email
              </th>

              <th className="px-3 py-3 text-left">
                Status
              </th>

              <th className="px-3 py-3 text-left">
                Account Type
              </th>

              <th className="px-3 py-3 text-left">
                Created Date
              </th>

              <th className="px-3 py-3 text-center sticky right-0 bg-[#FAFBFD] z-10">
                Actions
              </th>
            </tr>
          </thead>

          {/* BODY */}

          <tbody className="divide-y divide-slate-100 bg-white">
            {currentRecruiters.length > 0 ? (
              currentRecruiters.map(
                (item, index) => (
                  <tr
                    key={item.id}
                    className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600"
                  >
                    <td className="px-3 py-2.5 text-center font-normal text-slate-400">
                      {startIndex + index + 1}
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 font-normal text-slate-700">
                      {item.recruiter}
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 font-normal text-slate-500">
                      {item.company}
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 font-normal text-slate-500">
                      {item.email}
                    </td>

                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal ${
                          item.status?.toLowerCase() === "active"
                            ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
                            : item.status?.toLowerCase() === "pending"
                            ? "bg-amber-50 text-amber-600 border border-amber-200/60"
                            : "bg-rose-50 text-rose-600 border border-rose-200/60"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 font-normal text-blue-600">
                      {item.accountType}
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 font-normal text-slate-500">
                      {item.createdDate}
                    </td>

                    <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                      <ViewButton
                        onClick={() =>
                          setSelectedRecruiter(
                            item
                          )
                        }
                        label="View"
                      />
                    </td>
                  </tr>
                )
              )
            ) : (
              <tr>
                <td
                  colSpan={8}
                  className="py-12 text-center font-inter text-xs text-slate-400"
                >
                  No recruiters found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ================= PAGINATION ================= */}

      <CommonPagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={totalItems}
        rowsPerPage={rowsPerPage}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleRowsChange}
      />

      {/* ================= DETAILS MODAL ================= */}

      <EnquiryDetailsModal
        isOpen={Boolean(selectedRecruiter)}
        recruiter={selectedRecruiter}
        onClose={() =>
          setSelectedRecruiter(null)
        }
        onStatusChange={
          handleRecruiterStatusChange
        }
      />
    </div>
  );
};

export default RecruiterTable;