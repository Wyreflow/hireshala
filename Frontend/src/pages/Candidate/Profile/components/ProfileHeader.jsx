import { useState } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { Copy, Check, ShieldCheck } from "lucide-react";

const ProfileHeader = ({ profileData }) => {
  const scheduleTimeout = useSafeTimeout();
  const [copied, setCopied] = useState(false);
  const studentId = profileData?.studentId || "";

  const handleCopy = () => {
    if (studentId) {
      void navigator.clipboard.writeText(studentId);
      setCopied(true);
      scheduleTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="mb-3 sm:mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-[18px] sm:text-[24px] font-bold leading-6 sm:leading-[32px] text-[#1E293B]">
            My Profile
          </h1>
          {studentId && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-blue-50 text-[#005DF6] border border-blue-200/80">
              <ShieldCheck size={13} className="text-[#005DF6]" />
              <span>Student ID: <strong className="font-mono">{studentId}</strong></span>
            </span>
          )}
        </div>

        <p className="mt-1 sm:mt-1.5 text-[12px] sm:text-[14px] text-[#64748B]">
          Manage your personal, academic, and career information in one place.
        </p>
      </div>

      {studentId && (
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            title="Copy Student ID"
          >
            {copied ? (
              <>
                <Check size={13} className="text-emerald-600" />
                <span className="text-emerald-600 font-semibold">Copied!</span>
              </>
            ) : (
              <>
                <Copy size={13} className="text-slate-500" />
                <span>Copy ID</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default ProfileHeader;
