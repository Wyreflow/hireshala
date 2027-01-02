import { Shield, MailCheck, History } from "lucide-react";

const IST_TIMEZONE = "Asia/Kolkata";

const formatLastLogin = (lastLogin, lastLoginIp) => {
  if (!lastLogin) return "Not recorded";
  const parsed = new Date(lastLogin);
  if (Number.isNaN(parsed.getTime())) return "Not recorded";

  const dateLabel = parsed.toLocaleDateString("en-GB", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timeLabel = parsed
    .toLocaleTimeString("en-US", {
      timeZone: IST_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();

  const cleanIp = typeof lastLoginIp === "string" ? lastLoginIp.trim() : "";
  const ipSuffix =
    cleanIp && cleanIp.toLowerCase() !== "unknown" ? ` from ${cleanIp}` : "";

  return `${dateLabel}, ${timeLabel}${ipSuffix}`;
};

const AccountSecurityCard = ({ profile }) => {
  const emailVerified = profile?.isEmailVerified;
  const lastLoginDisplay = formatLastLogin(
    profile?.lastLogin,
    profile?.lastLoginIp
  );

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#0052D4] flex items-center justify-center shrink-0">
          <Shield className="w-5 h-5 text-[#0052D4]" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Account Security</h2>
      </div>

      <div className="mt-4 space-y-3">
        <div className="border border-slate-200/80 rounded-xl p-3.5 bg-white flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-3">
            <MailCheck className="w-5 h-5 text-slate-600 shrink-0" />
            <div>
              <h4 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">Email Verification</h4>
              <p className="text-[11px] text-slate-400 font-medium">Based on your account record</p>
            </div>
          </div>
          <span className={`font-extrabold text-[11px] px-2.5 py-0.5 rounded-full shrink-0 ${emailVerified === true ? "bg-[#EEF2FF] text-[#4F46E5]" : "bg-slate-100 text-slate-600"}`}>
            {emailVerified === true ? "Verified" : emailVerified === false ? "Not verified" : "Not available"}
          </span>
        </div>

        <div className="border border-slate-200/80 rounded-xl p-3.5 bg-white flex items-center gap-3 shadow-2xs">
          <History className="w-5 h-5 text-slate-600 shrink-0" />
          <div>
            <h4 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">Last Login</h4>
            <p className="text-[11px] text-slate-400 font-medium">{lastLoginDisplay}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountSecurityCard;
