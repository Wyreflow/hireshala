import { User, Briefcase, IndianRupee, MapPin, Calendar, Building, Phone, Mail, CheckCircle2 } from "lucide-react";
import AdminModal from "../../../../components/admin/common/AdminModal";
import CandidateFeedbackSection from "../../../../components/admin/common/CandidateFeedbackSection";

export default function SelectionDetailModal({ isOpen, onClose, selection }) {
  if (!isOpen || !selection) return null;

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-2xl"
      className="border-slate-200 shadow-2xl"
      headerClassName="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60"
      bodyClassName="p-6 overflow-y-auto space-y-6"
      footerClassName="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5"
      headerSlot={
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100/80 text-[#0D6EFD] flex items-center justify-center font-bold text-sm">
            {selection.studentName
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>{selection.studentName}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                {selection.studentId}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Selected for <span className="font-semibold text-slate-700">{selection.role}</span> at{" "}
              <span className="font-semibold text-slate-700">{selection.companyName}</span>
            </p>
          </div>
        </div>
      }
      footer={
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-4 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer"
        >
          Close
        </button>
      }
    >
          {/* Quick Badges Row */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-[#0284c7] border border-sky-200/80">
              {selection.selectionType}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-[#059669] border border-emerald-200/80 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {selection.joiningStatus}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
              {selection.workMode}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
              {selection.location}
            </span>
          </div>

          {/* Student Info Card */}
          <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              <span>Student Details</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Full Name</span>
                <span className="font-semibold text-slate-800">{selection.studentName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Student ID</span>
                <span className="font-semibold text-slate-800">{selection.studentId}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-700">{selection.mobileNo}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-700 truncate">{selection.email}</span>
              </div>
            </div>
          </div>

          {/* Job & Company Info */}
          <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/70">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-blue-600" />
              <span>Placement & Selection Info</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Role / Profile</span>
                <span className="font-semibold text-slate-900">{selection.role}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Company</span>
                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  {selection.companyName}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Recruiter In-Charge</span>
                <span className="font-medium text-slate-800">{selection.recruiterName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Department</span>
                <span className="font-medium text-slate-800">{selection.department || "General"}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Selected: <strong className="text-slate-800">{selection.selectionDateDisplay}</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Location: <strong className="text-slate-800">{selection.location} ({selection.workMode})</strong></span>
              </div>
            </div>
          </div>

          {/* Compensation Info */}
          <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100">
            <h4 className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-blue-600" />
              <span>Offered Compensation</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Offered Rate</span>
                <span className="text-base font-extrabold text-slate-900">
                  {selection.offeredCompensation}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Compensation Type</span>
                <span className="font-semibold text-slate-700">{selection.compensationType}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Estimated Annual Value</span>
                <span className="font-bold text-slate-900">
                  ₹{Number(selection.annualCtc || 0).toLocaleString("en-IN")} / year
                </span>
              </div>
            </div>
          </div>

          <CandidateFeedbackSection
            candidateId={selection?.candidateId}
            userId={selection?.userId}
            email={selection?.email}
            initialFeedback={selection?.adminFeedback || selection?.feedbackNotes || ""}
          />
    </AdminModal>
  );
}
