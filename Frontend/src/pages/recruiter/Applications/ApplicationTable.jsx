import { useState } from "react";
import {
  Inbox,
  Loader2,
  Eye,
  UserCheck,
  CheckCircle,
  XCircle,
  Clock,
} from "lucide-react";
import CommonPagination from "../../../components/admin/common/CommonPagination";
import StatusConfirmModal from "../common/StatusConfirmModal";

const ApplicationTable = ({
  candidates = [],
  loading = false,
  updatingCandidateId = null,
  pagination = null,
  onPageChange,
  onLimitChange,
  onViewProfile,
  onUpdateStatus,
  onUpdateJoining,
}) => {
  const [statusToConfirm, setStatusToConfirm] = useState(null);

  const handleConfirmStatusChange = () => {
    if (statusToConfirm) {
      onUpdateStatus?.(
        statusToConfirm.candidate,
        statusToConfirm.statusCode,
        statusToConfirm.statusLabel
      );
      setStatusToConfirm(null);
    }
  };

  // Server already applies search / type / position(status) filters and pagination,
  // so the table renders the page it receives as-is.
  const currentCandidates = candidates || [];

  const isServerPagination = Boolean(pagination);
  const currentPage = pagination?.page || 1;
  const itemsPerPage = pagination?.limit || 10;
  const totalItems = pagination?.total ?? currentCandidates.length;
  const totalPages = Math.max(1, pagination?.totalPages || 1);

  const startIndex = (currentPage - 1) * itemsPerPage;

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      if (isServerPagination) {
        onPageChange?.(page);
      }
    }
  };

  return (
    <div className="w-full bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
      {/* Table Card Header */}
      <div className="flex items-center justify-between px-4 py-3 sm:px-5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <h2 id="candidate-applications-heading" className="text-sm sm:text-base font-medium text-slate-900">Candidate Applications</h2>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/70">
            {totalItems} Applications
          </span>
        </div>
      </div>

      {/* Table Container */}
      <div
        className="w-full overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-labelledby="candidate-applications-heading"
      >
        <table className="w-full text-left border-collapse min-w-[1050px]">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 text-[11px] font-medium uppercase tracking-wider h-9">
              <th className="px-4 py-2">S.NO.</th>
              <th className="px-4 py-2">CANDIDATE</th>
              <th className="px-4 py-2">EMAIL</th>
              <th className="px-4 py-2">POSITION</th>
              <th className="px-4 py-2">TYPE</th>
              <th className="px-4 py-2">MOBILE NO.</th>
              <th className="px-4 py-2">EXPERIENCE</th>
              <th className="px-4 py-2">SKILLS</th>
              <th className="px-4 py-2">SALARY / STIPEND</th>
              <th className="px-4 py-2">STATUS</th>
              <th className="px-4 py-2 text-center">ACTION</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading ? (
              [1, 2, 3].map((i) => (
                <tr key={i} className="h-12 animate-pulse">
                  <td colSpan={11} className="px-4 py-2.5">
                    <div className="h-4 bg-slate-100 rounded w-full" />
                  </td>
                </tr>
              ))
            ) : currentCandidates.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center">
                  <div className="flex flex-col items-center justify-center">
                    <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-center text-slate-400 mb-2 shadow-2xs">
                      <Inbox className="size-5" />
                    </div>
                    <p className="text-xs font-medium text-slate-700">No applications found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Try adjusting your filters or search query</p>
                  </div>
                </td>
              </tr>
            ) : (
              currentCandidates.map((candidate, idx) => {
                const isUpdating =
                  updatingCandidateId === (candidate.applicationId || candidate.id || candidate._id);
                const currentStatus = candidate.joiningStatus || candidate.status || "Applied";
                const normalizedStatus = (currentStatus || "").toLowerCase().replace(/[\s-]+/g, "_");
                const isSelectedOrHired =
                  normalizedStatus === "selected" ||
                  normalizedStatus === "accepted" ||
                  normalizedStatus === "joining_pending" ||
                  normalizedStatus === "offer_accepted" ||
                  normalizedStatus === "joined" ||
                  normalizedStatus === "not_joined" ||
                  normalizedStatus === "offer_declined" ||
                  Boolean(candidate.joiningStatus);
                const rowId = candidate.applicationId || candidate.id || candidate._id || idx;

                const skillsList = (candidate.skills || "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                const emailDisplay =
                  typeof candidate.email === "string"
                    ? candidate.email.trim()
                    : candidate.email || "";

                return (
                  <tr
                    key={rowId}
                    className="hover:bg-slate-50/60 transition-colors"
                  >
                    {/* S.NO. */}
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-400 whitespace-nowrap">
                      {String(startIndex + idx + 1).padStart(2, "0")}
                    </td>

                    {/* CANDIDATE DETAILS */}
                    <td className="px-4 py-2.5">
                      <div className="min-w-0">
                        <p
                          onClick={() => onViewProfile?.(candidate)}
                          className="text-xs font-medium text-slate-900 hover:text-blue-600 transition-colors cursor-pointer truncate"
                        >
                          {candidate.name}
                        </p>
                      </div>
                    </td>

                    {/* EMAIL */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className="text-xs font-normal text-slate-600 max-w-[220px] block truncate"
                        title={emailDisplay || undefined}
                      >
                        {emailDisplay || "—"}
                      </span>
                    </td>

                    {/* POSITION */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p
                        title={candidate.role || undefined}
                        className="text-xs font-medium text-slate-900 max-w-[220px] truncate"
                      >
                        {candidate.role || "—"}
                      </p>
                    </td>

                    {/* TYPE */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${(candidate.type || "").toLowerCase() === "internship"
                          ? "bg-purple-50 text-purple-700 border-purple-200/60"
                          : "bg-blue-50 text-blue-700 border-blue-200/60"
                          }`}
                      >
                        {(candidate.type || "").toLowerCase() === "internship" ? "Internship" : "Full Time"}
                      </span>
                    </td>
                    {/* MOBILE NO. */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="text-xs font-medium text-slate-700">
                        {candidate.phone || candidate.mobile || "—"}
                      </p>
                    </td>

                    {/* EXPERIENCE */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200/60">
                        {candidate.experience || "Fresher"}
                      </span>
                    </td>

                    {/* SKILLS */}
                    <td className="px-4 py-2.5">
                      <span
                        className="text-xs text-slate-600 font-normal leading-relaxed max-w-[240px] block truncate"
                        title={skillsList.length > 0 ? skillsList.join(", ") : (candidate.skills || "—")}
                      >
                        {skillsList.length > 0
                          ? skillsList.join(", ")
                          : (candidate.skills || "—")}
                      </span>
                    </td>

                    {/* SALARY / STIPEND */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="text-xs font-medium text-slate-900">
                        {candidate.salary || "—"}
                      </p>
                      <p className="text-[11px] font-normal text-slate-400 mt-0.5">
                        {candidate.salarySubtext || (candidate.type === "Internship" ? "Stipend / Month" : "Per Annum")}
                      </p>
                    </td>

                    {/* STATUS */}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {isUpdating ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
                          <Loader2 className="size-3 animate-spin" /> Updating...
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${normalizedStatus === "shortlisted" || normalizedStatus === "joining_pending"
                            ? "bg-amber-50 text-amber-700 border-amber-200/60"
                            : normalizedStatus === "selected" ||
                              normalizedStatus === "accepted" ||
                              normalizedStatus === "offer_accepted" ||
                              normalizedStatus === "joined"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200/60"
                              : normalizedStatus === "rejected" ||
                                normalizedStatus === "not_shortlisted" ||
                                normalizedStatus === "not_joined" ||
                                normalizedStatus === "offer_declined"
                                ? "bg-rose-50 text-rose-700 border-rose-200/60"
                                : normalizedStatus === "under_review" ||
                                  normalizedStatus === "pending_interview" ||
                                  normalizedStatus === "pending_internview" ||
                                  normalizedStatus === "interview_scheduled" ||
                                  currentStatus === "Under Review"
                                  ? "bg-purple-50 text-purple-700 border-purple-200/60"
                                  : "bg-blue-50 text-blue-700 border-blue-200/60"
                            }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${normalizedStatus === "shortlisted" || normalizedStatus === "joining_pending"
                              ? "bg-amber-500"
                              : normalizedStatus === "selected" ||
                                normalizedStatus === "accepted" ||
                                normalizedStatus === "offer_accepted" ||
                                normalizedStatus === "joined"
                                ? "bg-emerald-500"
                                : normalizedStatus === "rejected" ||
                                  normalizedStatus === "not_shortlisted" ||
                                  normalizedStatus === "not_joined" ||
                                  normalizedStatus === "offer_declined"
                                  ? "bg-rose-500"
                                  : normalizedStatus === "under_review" ||
                                    normalizedStatus === "pending_interview" ||
                                    normalizedStatus === "pending_internview" ||
                                    normalizedStatus === "interview_scheduled" ||
                                    currentStatus === "Under Review"
                                    ? "bg-purple-500"
                                    : "bg-blue-600"
                              }`}
                          />
                          {currentStatus === "Under Review" || currentStatus === "Pending Internview"
                            ? "Pending Interview"
                            : currentStatus}
                        </span>
                      )}
                    </td>

                    {/* ACTION (SHORTLIST / SELECT / REJECT / REVIEW / VIEW) */}
                    <td className="px-4 py-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {/* 1. When status is Under Review / Pending Interview / Interview Scheduled -> Shortlist, Select, Reject */}
                        {(currentStatus === "Under Review" ||
                          currentStatus === "Pending Internview" ||
                          currentStatus === "Pending Interview" ||
                          currentStatus === "Interview Scheduled" ||
                          normalizedStatus === "under_review" ||
                          normalizedStatus === "interview_scheduled") && (
                          <>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "SHORTLISTED", statusLabel: "Shortlisted" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-blue-700 hover:bg-blue-100 bg-blue-50 rounded-md transition-all border border-blue-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Shortlist Candidate"
                            >
                              <UserCheck size={12} />
                              <span>Shortlist</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "SELECTED", statusLabel: "Selected" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 bg-emerald-50 rounded-md transition-all border border-emerald-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Select Candidate"
                            >
                              <CheckCircle size={12} />
                              <span>Select</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "REJECTED", statusLabel: "Rejected" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-rose-700 hover:bg-rose-100 bg-rose-50 rounded-md transition-all border border-rose-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Reject Candidate"
                            >
                              <XCircle size={12} />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {/* 2. When status is Applied or New -> Pending Interview, Shortlist, Reject */}
                        {(currentStatus === "Applied" || currentStatus === "New") && (
                          <>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "PENDING_INTERVIEW", statusLabel: "Pending Interview" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-purple-700 hover:bg-purple-100 bg-purple-50 rounded-md transition-all border border-purple-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Mark Pending Interview"
                            >
                              <Clock size={12} />
                              <span>Pending Interview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "SHORTLISTED", statusLabel: "Shortlisted" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-blue-700 hover:bg-blue-100 bg-blue-50 rounded-md transition-all border border-blue-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Shortlist Candidate"
                            >
                              <UserCheck size={12} />
                              <span>Shortlist</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "REJECTED", statusLabel: "Rejected" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-rose-700 hover:bg-rose-100 bg-rose-50 rounded-md transition-all border border-rose-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Reject Candidate"
                            >
                              <XCircle size={12} />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {/* 3. When status is Shortlisted -> Select, Reject */}
                        {currentStatus === "Shortlisted" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "SELECTED", statusLabel: "Selected" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 bg-emerald-50 rounded-md transition-all border border-emerald-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Select Candidate"
                            >
                              <CheckCircle size={12} />
                              <span>Select</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatusToConfirm({ candidate, statusCode: "REJECTED", statusLabel: "Rejected" })}
                              disabled={isUpdating}
                              className="h-7 px-2 text-xs font-medium text-rose-700 hover:bg-rose-100 bg-rose-50 rounded-md transition-all border border-rose-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Reject Candidate"
                            >
                              <XCircle size={12} />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {/* 4. When status is Selected / Joined / Offer Accepted etc. -> Update */}
                        {isSelectedOrHired && (
                          <button
                            type="button"
                            onClick={() => onUpdateJoining?.(candidate)}
                            disabled={isUpdating}
                            className="h-7 px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-100 bg-blue-50 rounded-md transition-all border border-blue-200/70 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Update Candidate Status"
                          >
                            <UserCheck size={12} />
                            <span>Update</span>
                          </button>
                        )}

                        {/* 4b. Direct Not Shortlisted action (only during initial screening stages) */}
                        {(normalizedStatus === "applied" ||
                          normalizedStatus === "new" ||
                          normalizedStatus === "under_review" ||
                          normalizedStatus === "onhold" ||
                          normalizedStatus === "on_hold" ||
                          normalizedStatus === "pending_interview" ||
                          normalizedStatus === "pending_internview") && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus?.(
                                candidate,
                                "NOT_SHORTLISTED",
                                "Not Shortlisted"
                              )
                            }
                            disabled={isUpdating}
                            className="h-7 px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 bg-slate-50 rounded-md transition-all border border-slate-200/80 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Mark Not Shortlisted"
                          >
                            <XCircle size={12} />
                            <span>Not Shortlisted</span>
                          </button>
                        )}

                        {/* 5. View Details */}
                        <button
                          type="button"
                          onClick={() => onViewProfile?.(candidate)}
                          className="h-7 px-2 text-xs font-medium text-slate-700 hover:text-blue-600 bg-white hover:bg-slate-50 rounded-md border border-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="View candidate details"
                        >
                          <Eye className="size-3" />
                          <span>View</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer / Common Pagination */}
      <CommonPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        rowsPerPage={itemsPerPage}
        onPageChange={handlePageChange}
        onRowsPerPageChange={(newLimit) => onLimitChange?.(newLimit)}
      />

      {/* Confirmation Modal Before Changing Status */}
      <StatusConfirmModal
        isOpen={Boolean(statusToConfirm)}
        candidate={statusToConfirm?.candidate}
        statusCode={statusToConfirm?.statusCode}
        statusLabel={statusToConfirm?.statusLabel}
        onClose={() => setStatusToConfirm(null)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
};

export default ApplicationTable;
