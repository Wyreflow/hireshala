import { useState } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { UserCheck, Copy, Check } from "lucide-react";
import { ProfileCard, CardHeader } from "./ProfileSection";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const AccountDetailsCard = ({ data, accountStatusLabel, profileStatusLabel }) => {
  const scheduleTimeout = useSafeTimeout();
  const [copied, setCopied] = useState(false);
  const loginEmail =
    data?.loginEmail ||
    tokenStorage.getRecruiterLoginEmail() ||
    data?.companyEmailId ||
    "Not provided";

  const recruiterId = data?.recruiterId || "—";

  const handleCopy = () => {
    if (recruiterId) {
      void navigator.clipboard.writeText(recruiterId);
      setCopied(true);
      scheduleTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <ProfileCard>
      <CardHeader
        icon={UserCheck}
        title="Account Details"
        subtitle="Your Hireshala account"
      />

      <div className="flex flex-col gap-4">
        {/* Recruiter ID */}
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-400 mb-1 uppercase tracking-wider">
            Recruiter ID
          </p>
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold font-mono text-[#005DF6] bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200/80">
              {recruiterId}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded border border-slate-200 transition-colors cursor-pointer"
              title="Copy Recruiter ID"
            >
              {copied ? (
                <>
                  <Check size={12} className="text-emerald-600" />
                  <span className="text-emerald-600 font-medium">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={12} />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Account Type */}
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-400 mb-1 uppercase tracking-wider">
            Account Type
          </p>
          <p className="text-sm font-medium leading-5 text-slate-800">
            {data?.accountType || "Recruiter"}
          </p>
        </div>

        {/* Login Email */}
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-400 mb-1 uppercase tracking-wider">
            Login Email
          </p>
          <p className="text-sm font-medium leading-5 text-slate-800 break-words">
            {loginEmail}
          </p>
        </div>

        {/* Account Status */}
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-400 mb-1 uppercase tracking-wider">
            Account Status
          </p>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
            {accountStatusLabel || "Not available"}
          </span>
        </div>

        {/* Profile Status */}
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-400 mb-1 uppercase tracking-wider">
            Profile Status
          </p>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
              profileStatusLabel === "Completed"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
          >
            {profileStatusLabel || "Not available"}
          </span>
        </div>
      </div>
    </ProfileCard>
  );
};

export default AccountDetailsCard;
