import { memo, useState, useMemo } from "react";
import { X, ChevronDown, RotateCcw } from "lucide-react";
import JobDetailsModal from "./JobDetailsModal";
import CommonPagination from "../../../../components/admin/common/CommonPagination";

const CATEGORY_OPTIONS = [
  "Internships",
  "Fresher jobs",
  "Experienced jobs",
];

const ViewHrModal = memo(function ViewHrModal({ hr, isOpen, onClose }) {
  const [selectedJob, setSelectedJob] = useState(null);
  const [isJobModalOpen, setIsJobModalOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const postedJobs = useMemo(() => hr?.postedJobs || [], [hr?.postedJobs]);
  const jobsCount = postedJobs.length;
  const totalApps = Number(hr?.allTime ?? hr?.totalApplications ?? 0);

  // Filter posted jobs by selected category (must be called unconditionally before early return)
  const filteredJobs = useMemo(() => {
    if (!postedJobs || postedJobs.length === 0) return [];
    if (categoryFilter === "All categories") return postedJobs;
    return postedJobs.filter((job) => {
      if (!job.category) return false;
      const cat = job.category.toLowerCase().trim();
      const filter = categoryFilter.toLowerCase().trim();
      if (filter.includes("intern")) return cat.includes("intern");
      if (filter.includes("fresh")) return cat.includes("fresh");
      if (filter.includes("experi")) return cat.includes("experi");
      return cat === filter;
    });
  }, [postedJobs, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / rowsPerPage));
  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredJobs.slice(start, start + rowsPerPage);
  }, [filteredJobs, currentPage, rowsPerPage]);

  if (!isOpen || !hr) return null;

  const handleOpenJob = (job) => {
    setSelectedJob(job);
    setIsJobModalOpen(true);
  };

  const handleCloseJob = () => {
    setSelectedJob(null);
    setIsJobModalOpen(false);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-xs animate-in fade-in duration-200">
        <div
          className="w-full max-w-6xl bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh] font-['Inter',sans-serif]"
          role="dialog"
          aria-modal="true"
        >
          {/* Header */}
          <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between">
            <div>
              <h3 className="text-xl font-semibold text-slate-800 tracking-tight">
                {hr.name} · {hr.hrId}
              </h3>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                {hr.email} · {hr.mobile || "No mobile"} · {hr.role || "HR"}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 overflow-y-auto space-y-5">
            {/* 5 KPI Stat Cards in a row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] text-slate-400 block font-normal mb-1">
                  Jobs Assigned / Posted
                </span>
                <span className="text-xl font-medium text-slate-700 block">
                  {jobsCount}
                </span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] text-slate-400 block font-normal mb-1">
                  Total Applications Received
                </span>
                <span className="text-xl font-medium text-slate-700 block">
                  {totalApps.toLocaleString()}
                </span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] text-slate-400 block font-normal mb-1">
                  Today
                </span>
                <span className="text-xl font-medium text-slate-700 block">
                  {hr.today}
                </span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] text-slate-400 block font-normal mb-1">
                  This Month
                </span>
                <span className="text-xl font-medium text-slate-700 block">
                  {hr.thisMonth}
                </span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs col-span-2 sm:col-span-1">
                <span className="text-[11px] text-slate-400 block font-normal mb-1">
                  This Year
                </span>
                <span className="text-xl font-medium text-slate-700 block">
                  {hr.thisYear}
                </span>
              </div>
            </div>

            {/* Blue Banner: Payment collected this month */}
            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
              <div>
                <span className="text-slate-500 block text-[11px] font-normal mb-0.5">
                  Payment collected this month
                </span>
                <span className="text-xl font-semibold text-[#005DF6] tracking-tight">
                  ₹{hr.paymentCollectedThisMonth ?? (Number(hr.thisMonth || 0) * 299).toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-slate-500 pt-3 sm:pt-0">
                <span className="text-slate-300">·</span>
                <span className="font-normal text-slate-600">Status:</span>
                <span
                  className={`font-normal ${hr.status === "Active"
                    ? "text-emerald-600"
                    : "text-slate-500"
                    }`}
                >
                  {hr.status}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-slate-500 pt-3 sm:pt-0">
                <span className="text-slate-300">·</span>
                <span className="font-normal text-slate-600">Portal expiry:</span>
                <span className="text-slate-700 font-mono">
                  {hr.portalExpiry || "No expiry"}
                </span>
              </div>
            </div>

            {/* Jobs posted by HR Section */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-800 tracking-tight">
                    Jobs posted by {hr.name}
                  </h4>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-normal">
                    {filteredJobs.length} {filteredJobs.length === 1 ? "job" : "jobs"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-normal text-slate-500">Category:</span>
                  <div className="relative">
                    <select
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="appearance-none pl-3 pr-8 py-1.5 bg-white border border-slate-200/90 rounded-lg text-xs font-normal text-slate-600 focus:outline-none focus:border-[#005DF6] cursor-pointer hover:border-slate-300 transition-colors"
                    >
                      <option value="All categories">All categories</option>
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {categoryFilter !== "All categories" && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter("All categories");
                        setCurrentPage(1);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200/90 text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                      title="Reset category filter"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] uppercase font-medium text-slate-500 tracking-wider">
                        <th className="py-3 px-3.5">JOB ID</th>
                        <th className="py-3 px-3.5">JOB TITLE</th>
                        <th className="py-3 px-3.5">COMPANY NAME</th>
                        <th className="py-3 px-3.5">CATEGORY</th>
                        <th className="py-3 px-3.5">APPLICATIONS RECEIVED</th>
                        <th className="py-3 px-3.5">INTERVIEW COMPLETED</th>
                        <th className="py-3 px-3.5">PENDING INTERVIEW</th>
                        <th className="py-3 px-3.5">JOB STATUS</th>
                        <th className="py-3 px-3.5 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs text-slate-600">
                      {filteredJobs.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="py-8 text-center text-slate-400 font-normal"
                          >
                            No jobs found matching "{categoryFilter}".
                          </td>
                        </tr>
                      ) : (
                        paginatedJobs.map((job) => (
                          <tr
                            key={job.id || job.jobId}
                            className="hover:bg-slate-50/60 transition-colors"
                          >
                            <td className="py-3.5 px-3.5 font-medium text-slate-700 whitespace-nowrap">
                              {job.jobId}
                            </td>
                            <td className="py-3.5 px-3.5 font-normal text-slate-700 whitespace-nowrap">
                              {job.jobTitle}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-500 font-normal whitespace-nowrap">
                              {job.companyName}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-500 font-normal whitespace-nowrap">
                              {job.category}
                            </td>
                            <td className="py-3.5 px-3.5 font-normal text-slate-600">
                              {job.applicationsReceived}
                            </td>
                            <td className="py-3.5 px-3.5 font-normal text-slate-600">
                              {job.interviewCompleted}
                            </td>
                            <td className="py-3.5 px-3.5 font-normal text-slate-600">
                              {job.pendingInterview}
                            </td>
                            <td className="py-3.5 px-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-normal ${job.jobStatus === "Active"
                                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200/80"
                                  : "bg-slate-100 text-slate-500 border border-slate-200"
                                  }`}
                              >
                                {job.jobStatus}
                              </span>
                            </td>
                            <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenJob(job)}
                                className="px-3 py-1 rounded-lg text-xs font-normal text-[#005DF6] hover:bg-blue-50 transition-colors cursor-pointer"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Common Pagination */}
                {filteredJobs.length > 0 && (
                  <CommonPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={filteredJobs.length}
                    rowsPerPage={rowsPerPage}
                    onPageChange={(page) => setCurrentPage(page)}
                    onRowsPerPageChange={(rows) => {
                      setRowsPerPage(rows);
                      setCurrentPage(1);
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-modal: Job Details */}
      <JobDetailsModal
        job={selectedJob}
        isOpen={isJobModalOpen}
        onClose={handleCloseJob}
      />
    </>
  );
});

export default ViewHrModal;
