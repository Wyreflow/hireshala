import { memo } from "react";
import {
  X,
  Phone,
  Mail,
  Award,
  MessageSquare,
  GraduationCap,
  Briefcase,
  UserCheck,
  Compass,
  LifeBuoy,
} from "lucide-react";
import { formatStudentIdValue } from "../../StudentAccounts/utils/studentAccountUtils";
import CandidateFeedbackSection from "../../../../components/admin/common/CandidateFeedbackSection";

const DetailRow = ({ icon: Icon, label, value }) => (
  <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 font-normal min-w-0">
    <Icon className="w-4 h-4 text-[#005DF6] shrink-0 mt-0.5" strokeWidth={2} />
    <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
      <span className="text-slate-500">{label}: </span>
      <strong className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere]">{value || "—"}</strong>
    </span>
  </div>
);

function ViewEnrollmentModal({
  enrollment,
  isOpen,
  onClose,
}) {
  if (!isOpen || !enrollment) return null;

  // A plan is Active until its length has passed since the payment; that is worked out by
  // the server, so it is shown here and not changed by hand.
  const isExpired = enrollment.status === "Expired";
  const hasPrice = Number.isFinite(enrollment.planPrice);
  const hasSessions = Number.isFinite(enrollment.sessionsTotal);
  const studentIdDisplay = formatStudentIdValue(enrollment.studentId || enrollment.uniqueId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto font-['Inter',sans-serif]">
      {/* Backdrop */}
      <div
        className="fixed inset-0 cursor-default"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header: Avatar, Name, UniqueId Badge & Close Button */}
        <div className="flex items-start justify-between gap-3 pb-5 border-b border-slate-100 min-w-0 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#005DF6] flex items-center justify-center font-bold text-lg shrink-0">
              {enrollment.name ? enrollment.name.charAt(0).toUpperCase() : "A"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-lg font-bold text-slate-900 leading-tight break-words [overflow-wrap:anywhere]">
                  {enrollment.name}
                </h3>
                {studentIdDisplay && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700">
                    Student ID: {studentIdDisplay}
                  </span>
                )}
                {enrollment.enrollmentId && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#EEF2F6] text-[#475569]">
                    {enrollment.enrollmentId}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8A9FB8] font-normal mt-0.5">
                Career Support Mentorship Enrollment
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 space-y-5 pt-4">
          {/* Top 4-Column Summary Card */}
        <div className="rounded-2xl border border-slate-100 bg-[#FAFCFF] p-5 mt-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
            {/* Subscription Plan */}
            <div>
              <span className="text-xs text-slate-400 font-normal block">
                Subscription Plan
              </span>
              <span className="text-base font-semibold text-slate-900 mt-1 block">
                {enrollment.subscriptionPlan}
              </span>
            </div>

            {/* Enrollment Date */}
            <div>
              <span className="text-xs text-slate-400 font-normal block">
                Enrollment Date
              </span>
              <span className="text-base font-semibold text-slate-900 mt-1 block">
                {enrollment.enrollmentDate}
              </span>
            </div>

            {/* Expiry Date */}
            <div>
              <span className="text-xs text-slate-400 font-normal block">
                Expiry Date
              </span>
              <span className="text-base font-semibold text-slate-900 mt-1 block">
                {enrollment.expiryDate}
              </span>
            </div>

            {/* Current Status */}
            <div>
              <span className="text-xs text-slate-400 font-normal block">
                Current Status
              </span>
              <div className="mt-1">
                <span
                  className={`border text-xs font-semibold px-3 py-1 rounded-full inline-flex items-center gap-1.5 ${isExpired
                    ? "border-red-200 bg-red-50 text-red-600"
                    : "border-emerald-200 bg-emerald-50 text-emerald-600"
                    }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isExpired ? "bg-red-500" : "bg-emerald-500"
                      }`}
                  />
                  <span>{enrollment.status || "—"}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Cards: Contact Information, Candidate Profile & Career Goals */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 min-w-0">
          {/* Contact Information Card */}
          <div className="rounded-2xl border border-slate-100 p-5 bg-white space-y-3 min-w-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#8A9FB8]">
              CONTACT INFORMATION
            </h4>

            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 font-normal min-w-0">
              <Mail className="w-4 h-4 text-[#005DF6] shrink-0" strokeWidth={2} />
              <span className="min-w-0 flex-1 break-all">{enrollment.email}</span>
            </div>

            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 font-normal min-w-0">
              <Phone className="w-4 h-4 text-[#005DF6] shrink-0" strokeWidth={2} />
              <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{enrollment.mobile}</span>
            </div>

            <DetailRow
              icon={MessageSquare}
              label="Preferred Contact"
              value={enrollment.preferredContactMethod}
            />

            <DetailRow
              icon={Award}
              label="Plan Value"
              value={hasPrice ? `₹${enrollment.planPrice.toLocaleString("en-IN")}` : "—"}
            />
          </div>

          {/* Candidate Profile Card */}
          <div className="rounded-2xl border border-slate-100 p-5 bg-white space-y-3 min-w-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#8A9FB8]">
              CANDIDATE PROFILE
            </h4>

            <DetailRow
              icon={UserCheck}
              label="Candidate Type"
              value={enrollment.candidateType}
            />
            <DetailRow
              icon={GraduationCap}
              label="Qualification"
              value={enrollment.qualification}
            />
            <DetailRow
              icon={Briefcase}
              label="Career Status"
              value={enrollment.careerStatus}
            />
            <DetailRow
              icon={GraduationCap}
              label="College"
              value={enrollment.college}
            />
          </div>
        </div>

        {/* Career Support Needs & Goals */}
        <div className="mt-4 p-5 rounded-2xl border border-slate-100 bg-[#FAFBFD] space-y-3 min-w-0">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Career Guidance Needs & Goals
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <DetailRow
              icon={Compass}
              label="Preferred Domain"
              value={enrollment.preferredDomain}
            />
            <DetailRow
              icon={LifeBuoy}
              label="Primary Support"
              value={enrollment.supportNeeded}
            />
          </div>

          <div className="text-xs sm:text-sm text-slate-700 pt-1 min-w-0">
            <strong className="font-semibold text-slate-900 block mb-1">
              Career Goals & Challenges:
            </strong>
            <p className="text-slate-600 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {enrollment.goalsAndChallenges || "—"}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs text-slate-600">
            {hasSessions && (
              <span>
                <strong className="font-semibold text-slate-900">Sessions used:</strong>{" "}
                {enrollment.sessionsUsed} of {enrollment.sessionsTotal}
              </span>
            )}
            <span>
              <strong className="font-semibold text-slate-900">Terms & Privacy:</strong>{" "}
              {enrollment.termsAccepted ? "Accepted" : "—"}
            </span>
          </div>

          <CandidateFeedbackSection
            candidateId={enrollment?.candidateId}
            userId={enrollment?.userId}
            email={enrollment?.email}
            initialFeedback={enrollment?.adminFeedback || enrollment?.feedbackNotes || ""}
          />
        </div>
        </div>

        {/* Footer */}
        <div className="pt-4 mt-4 border-t border-slate-100 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default memo(ViewEnrollmentModal);
