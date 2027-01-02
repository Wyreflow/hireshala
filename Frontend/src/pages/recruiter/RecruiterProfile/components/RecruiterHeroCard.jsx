import { ArrowUpRight, AlertCircle, ShieldCheck } from "lucide-react";

const RecruiterHeroCard = ({
  recruiterData,
  companyData,
  verificationLabel,
  isVerified,
  showVerification = true,
  onEdit,
}) => {
  const firstName = recruiterData?.firstName || "";
  const lastName = recruiterData?.lastName || "";
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || "Recruiter";
  
  const recruiterId = recruiterData?.recruiterId || "—";
  
  const companyName =
    companyData?.organizationName ||
    recruiterData?.companyName ||
    "Organization";

  const email =
    recruiterData?.loginEmail ||
    recruiterData?.companyEmailId ||
    recruiterData?.personalEmailId ||
    companyData?.officeEmail ||
    "—";

  // Initials for avatar
  const initials =
    ((firstName.charAt(0) || "") + (lastName.charAt(0) || "")).toUpperCase() ||
    (fullName.charAt(0) || "R").toUpperCase();

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 sm:p-6 shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left: Avatar + Details */}
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {/* Avatar box */}
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
            <span className="text-lg sm:text-xl font-bold text-blue-700 tracking-wide">
              {initials}
            </span>
          </div>

          {/* Details */}
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">
              {fullName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 font-medium truncate">
              {recruiterData?.designation ? `${recruiterData.designation} · ${companyName}` : `Recruiter · ${companyName}`}
            </p>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {email}
            </p>

            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-[#005DF6] border border-blue-200">
                <ShieldCheck size={12} className="shrink-0" />
                <span>Recruiter ID: <strong className="font-mono">{recruiterId}</strong></span>
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                {recruiterData?.accountType || "Recruiter"} Account
              </span>
              {showVerification && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                    isVerified
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  {isVerified ? (
                    <ShieldCheck size={11} className="shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle size={11} className="shrink-0 text-amber-600" />
                  )}
                  <span>{verificationLabel || "Verification status unavailable"}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Edit Details button */}
        {onEdit && (
          <div className="shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
            >
              <span>Edit Details</span>
              <ArrowUpRight size={13} className="text-slate-500" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default RecruiterHeroCard;
