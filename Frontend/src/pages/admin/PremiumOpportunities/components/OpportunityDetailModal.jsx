import { memo, useState } from "react";
import { Trash2, X } from "lucide-react";
import DeletePostModal from "../../../../components/admin/common/DeletePostModal";
import { resolveAdminRecruiterId } from "../../../../utils/helper/adminMapperUtils";
import { stripHtmlTags } from "../../../../utils/helper/sanitizeHtml";

const BLOCK_CLOSING_TAGS = new Set([
  "p",
  "div",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

const trimTrailingHorizontalSpace = (line) => {
  let end = line.length;
  while (end > 0 && (line[end - 1] === " " || line[end - 1] === "\t")) {
    end -= 1;
  }
  return line.slice(0, end);
};

const formatDescription = (description) => {
  if (!description) return "—";

  const plain = stripHtmlTags(description, {
    replacement: " ",
    stripScriptStyle: true,
    newlineTags: BLOCK_CLOSING_TAGS,
  })
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(x[\da-f]+|\d+);/gi, (entity, code) => {
      const codePoint = code[0].toLowerCase() === "x"
        ? Number.parseInt(code.slice(1), 16)
        : Number.parseInt(code, 10);
      return codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ? String.fromCodePoint(codePoint)
        : entity;
    });

  return plain
    .split("\n")
    .map(trimTrailingHorizontalSpace)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const OpportunityDetailModal = ({
  isOpen,
  onClose,
  opportunity,
  onDeletePost,
  onStatusChange,
}) => {
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  if (!isOpen || !opportunity) return null;

  const isDeleted = String(opportunity.status || "").toLowerCase() === "deleted";
  const isActive = opportunity.status === "Active";
  const canDelete = Boolean(onDeletePost) && !isDeleted;
  const canToggleStatus = Boolean(onStatusChange) && !isDeleted;

  const handleToggleStatus = async () => {
    if (!onStatusChange || isUpdatingStatus) return;
    const nextStatus = isActive ? "Inactive" : "Active";
    setIsUpdatingStatus(true);
    try {
      await onStatusChange(opportunity, nextStatus);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmDelete = async (reason) => {
    if (!onDeletePost || isDeleting) return;
    setIsDeleting(true);
    try {
      const ok = await onDeletePost(opportunity, reason);
      if (ok) {
        setIsDeleteModalOpen(false);
        onClose?.();
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto font-['Inter',sans-serif]">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden my-6 max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 sm:py-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-white shrink-0 min-w-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight wrap-anywhere">
              {opportunity.profile} · {opportunity.jobId}
            </h2>
            <p className="text-xs text-[#64748B] mt-1 wrap-anywhere">
              {opportunity.companyName || "—"} · {opportunity.type}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] transition cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-5 flex-1 min-w-0 bg-white">
          {/* Section 1: Overview */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white shadow-2xs min-w-0">
            <div className="bg-[#F8FAFC] px-5 py-3 border-b border-[#F1F5F9] font-bold text-xs text-[#0F172A]">
              1. Opportunity Details
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 min-w-0">
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Job ID</span>
                <p className="text-xs font-bold text-[#2563EB] wrap-anywhere">{opportunity.jobId}</p>
              </div>
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Profile</span>
                <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{opportunity.profile}</p>
              </div>
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Opportunity Type</span>
                <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{opportunity.type}</p>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Status</span>
                <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  opportunity.status === "Active"
                    ? "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]"
                    : "bg-[#FFF1F2] text-[#E11D48] border-[#FECDD3]"
                }`}>
                  {opportunity.status}
                </span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Posted Date</span>
                <p className="text-xs font-bold text-[#0F172A]">{opportunity.postedDate}</p>
              </div>
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Location</span>
                <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{opportunity.location || "—"}</p>
              </div>
              <div className="sm:col-span-3 min-w-0">
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Job Description</span>
                <div className="text-xs text-[#475569] leading-relaxed wrap-anywhere whitespace-pre-line">
                  {formatDescription(opportunity.description)}
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Recruiter Info */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white shadow-2xs">
            <div className="bg-[#F8FAFC] px-5 py-3 border-b border-[#F1F5F9] font-bold text-xs text-[#0F172A]">
              2. Recruiter Information
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Recruiter Name</span>
                <p className="text-xs font-bold text-[#0F172A]">{opportunity.recruiterName}</p>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Recruiter ID</span>
                <p className="text-xs font-bold text-[#0F172A]">
                  {resolveAdminRecruiterId(opportunity, { managed: true, fallback: "—" })}
                </p>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Mobile Number</span>
                <p className="text-xs font-bold text-[#0F172A]">{opportunity.mobile}</p>
              </div>
              <div className="sm:col-span-2">
                <span className="block text-[11px] font-medium text-[#64748B] mb-1">Email ID</span>
                <p className="text-xs font-bold text-[#0F172A] break-all">{opportunity.email}</p>
              </div>
            </div>
          </div>

          {/* Section 3: Applications & Interviews Pipeline */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white shadow-2xs">
            <div className="bg-[#F8FAFC] px-5 py-3 border-b border-[#F1F5F9] font-bold text-xs text-[#0F172A]">
              3. Applications & Interview Activity
            </div>
            <div className="p-5 grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#F1F5F9] text-center">
                <span className="block text-[10px] font-medium text-[#64748B]">Total</span>
                <p className="text-base font-bold text-[#0F172A] mt-0.5">{opportunity.totalApplications}</p>
              </div>
              <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#F1F5F9] text-center">
                <span className="block text-[10px] font-medium text-[#64748B]">Today</span>
                <p className="text-base font-bold text-[#2563EB] mt-0.5">{opportunity.today}</p>
              </div>
              <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#F1F5F9] text-center">
                <span className="block text-[10px] font-medium text-[#64748B]">This Month</span>
                <p className="text-base font-bold text-[#0F172A] mt-0.5">{opportunity.thisMonth}</p>
              </div>
              <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#F1F5F9] text-center">
                <span className="block text-[10px] font-medium text-[#64748B]">Pending</span>
                <p className="text-base font-bold text-[#D97706] mt-0.5">{opportunity.pendingInterviews}</p>
              </div>
              <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#F1F5F9] text-center">
                <span className="block text-[10px] font-medium text-[#64748B]">Completed</span>
                <p className="text-base font-bold text-[#059669] mt-0.5">{opportunity.completedInterviews}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {canToggleStatus ? (
              <button
                type="button"
                disabled={isUpdatingStatus || isDeleting}
                onClick={handleToggleStatus}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isActive
                    ? "bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                    : "bg-[#16A34A] hover:bg-[#15803D] text-white"
                }`}
              >
                <span>
                  {isUpdatingStatus
                    ? "Updating..."
                    : isActive
                      ? "Set Inactive"
                      : "Set Active"}
                </span>
              </button>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                disabled={isUpdatingStatus || isDeleting}
                onClick={() => setIsDeleteModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Post</span>
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      <DeletePostModal
        isOpen={isDeleteModalOpen}
        confirmMessage={`Are you sure you want to delete this ${String(opportunity.type || "opportunity").toLowerCase()} post?`}
        isSubmitting={isDeleting}
        onClose={() => !isDeleting && setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};

export default memo(OpportunityDetailModal);

