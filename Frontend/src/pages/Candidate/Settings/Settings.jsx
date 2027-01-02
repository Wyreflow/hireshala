import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Mail,
  KeyRound,
  CheckCircle2,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import UpdatePassword from "../../auth/UpdatePassword/UpdatePassword";
import CandidateUpdateEmailModal from "../../auth/UpdateEmail/CandidateUpdateEmailModal";

import { getCurrentUser } from "../../../services/candidate/candidate-auth/candidate-change";

const getProviderName = (record) => {
  const provider =
    record?.authProvider ||
    record?.provider ||
    record?.loginMethod ||
    record?.type;
  return typeof provider === "string" ? provider.trim().toLowerCase() : "";
};

const detectGoogleAccount = (currentUser) => {
  if (currentUser?.hasPassword === true) {
    return false;
  }
  const provider = getProviderName(currentUser);
  if (provider) {
    return provider === "google";
  }
  if (currentUser?.isGoogleUser === true) {
    return true;
  }
  try {
    const storedType = localStorage.getItem("userType");
    if (storedType && storedType.toLowerCase() === "google") {
      return true;
    }
    const storedUser = localStorage.getItem("user");
    if (!storedUser) {
      return false;
    }
    const parsed = JSON.parse(storedUser);
    return parsed?.hasPassword !== true && getProviderName(parsed) === "google";
  } catch {
    return false;
  }
};

export default function Settings() {
  const [currentUser, setCurrentUser] = useState(null);

  // Modal states
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);

  // Fetch current user
  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const response = await getCurrentUser();
        if (response?.success) {
          setCurrentUser(response.data?.data || response.data);
        }
      } catch (error) {
        console.error("Failed to fetch current user:", error);
      }
    };

    void fetchCurrentUser();
  }, []);

  const isGoogleAccount = detectGoogleAccount(currentUser);

  const userInitial =
    currentUser?.name?.charAt(0)?.toUpperCase() ||
    currentUser?.email?.charAt(0)?.toUpperCase() ||
    "S";

  return (
    <div className="h-[calc(100vh-64px)] lg:h-[calc(100vh-80px)] overflow-x-hidden overflow-y-auto bg-[#F8FAFC] py-3 sm:py-8">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 space-y-4 sm:space-y-6">
        {/* ======================================================
            1. PAGE HEADER
        ====================================================== */}
        <div>
          <h1 className="font-hanken text-xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Settings
          </h1>
          <p className="font-hanken mt-0.5 text-sm text-slate-500 font-normal">
            Manage your personal login credentials, email address, and account security.
          </p>
        </div>

        {/* ======================================================
            2. ACCOUNT PROFILE SUMMARY CARD
        ====================================================== */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Avatar with Royal Gradient */}
            <div className="size-11 sm:size-12 rounded-xl bg-gradient-to-tr from-[#0052CC] to-[#2563EB] text-white font-bold font-hanken text-lg flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/20">
              {userInitial}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-hanken font-bold text-sm sm:text-base text-slate-900 truncate">
                  {currentUser?.name || "Student Account"}
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold font-hanken">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Active</span>
                </span>
              </div>
              <p className="font-hanken text-xs text-slate-500 truncate mt-0.5">
                {currentUser?.email || "Loading account..."}
              </p>
            </div>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 gap-1 shrink-0">
            <span className="sm:hidden inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold font-hanken">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Active</span>
            </span>
            <span className="font-hanken text-[11px] font-semibold text-slate-500 bg-slate-100/80 border border-slate-200/60 px-2.5 py-0.5 rounded-md">
              Student Account
            </span>
          </div>
        </div>

        {/* ======================================================
            3. ACCOUNT SECURITY SECTION
        ====================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-hanken text-sm sm:text-xl font-bold text-slate-900 tracking-tight">
              Account Security
            </h2>
            <span className="font-hanken text-[11px] text-slate-400 font-medium">
              2 credentials configured
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {/* Card 1: Password */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-4.5 shadow-2xs flex flex-col justify-between hover:border-slate-300 transition-all">
              <div className="space-y-2.5">
                {/* Header row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="size-9 rounded-xl bg-blue-50 border border-blue-100 text-[#0052CC] flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4 stroke-[2]" />
                    </div>
                    <div>
                      <h3 className="font-hanken font-bold text-xs sm:text-base text-slate-900">
                        Password
                      </h3>
                      <p className="font-hanken text-sm text-slate-400">
                        Login credential
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold font-hanken text-blue-700 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-full">
                    <Lock className="size-2.5 text-blue-600" />
                    <span>{isGoogleAccount ? "Google Sign-In" : "Protected"}</span>
                  </span>
                </div>

                {/* Input-style preview box */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
                  <span className="font-mono text-xs tracking-widest text-slate-500 select-none">
                    {isGoogleAccount ? "Managed via Google" : "••••••••••••••••"}
                  </span>
                  <Lock className="size-3.5 text-slate-400" />
                </div>

                <p className="font-hanken text-xs text-slate-500 leading-normal font-normal">
                  {isGoogleAccount
                    ? "Password reset is unavailable because this account uses Google Sign-In and does not have a local password. Sign in with Continue with Google or manage your password in your Google Account."
                    : "Keep your account secure with a strong password. We recommend updating it regularly."}
                </p>
              </div>

              {/* Action Button */}
              <div className="mt-3.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isGoogleAccount}
                  onClick={() => setIsPasswordModalOpen(true)}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0052CC] hover:bg-[#0041a8] active:scale-[0.99] text-white font-bold font-hanken text-sm px-4 transition-all shadow-2xs hover:shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#0052CC]"
                >
                  <KeyRound className="size-3.5" />
                  <span>
                    {isGoogleAccount ? "Managed by Google" : "Change Password"}
                  </span>
                </button>
              </div>
            </div>

            {/* Card 2: Email Address */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-4.5 shadow-2xs flex flex-col justify-between hover:border-slate-300 transition-all">
              <div className="space-y-2.5">
                {/* Header row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="size-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4 stroke-[2]" />
                    </div>
                    <div>
                      <h3 className="font-hanken font-bold text-xs sm:text-base text-slate-900">
                        Email Address
                      </h3>
                      <p className="font-hanken text-sm text-slate-400">
                        Primary communication
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold font-hanken text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="size-2.5 text-emerald-600" />
                    <span>Verified</span>
                  </span>
                </div>

                {/* Input-style preview box */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between min-w-0">
                  <span className="font-hanken font-semibold text-xs text-slate-800 truncate">
                    {currentUser?.email || "..........."}
                  </span>
                  <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0 ml-1.5" />
                </div>

                <p className="font-hanken text-xs text-slate-500 leading-normal font-normal">
                  Used for account notifications, application status updates, and account recovery.
                </p>
              </div>

              {/* Action Button */}
              <div className="mt-3.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(true)}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 hover:border-[#0052CC] hover:bg-blue-50/20 active:scale-[0.99] text-slate-800 hover:text-[#0052CC] font-bold font-hanken text-base px-4 transition-all shadow-2xs cursor-pointer"
                >
                  <Mail className="size-3.5" />
                  <span>Change Email</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================
            4. SECURITY RECOMMENDATIONS (CORPORATE TIPS)
        ====================================================== */}
        <div className="  rounded-2xl mt-5 border border-blue-100 bg-gradient-to-br from-white via-blue-50/30 to-indigo-50/20 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center gap-2 mb-2">
            <div className="size-7 rounded-lg bg-blue-100/80 text-[#0052CC] flex items-center justify-center shrink-0">
              <ShieldCheck className="size-4 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="font-hanken font-bold text-xs sm:text-xl text-slate-900 leading-tight">
                Security Recommendations
              </h3>
              <p className="font-hanken text-sm  text-slate-500">
                Protect your account by following standard security practices.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-0.5">
            <div className="rounded-xl border border-slate-200/70 bg-white/90 p-2.5 flex items-start gap-2.5 shadow-2xs hover:shadow-xs transition-shadow">
              <div className="size-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="size-3.5 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <h4 className="font-hanken font-bold text-base text-slate-900">
                  Private Credentials
                </h4>
                <p className="font-hanken text-xs text-slate-500 leading-tight mt-0.5">
                  Never share your password or OTP with anyone.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/70 bg-white/90 p-2.5 flex items-start gap-2.5 shadow-2xs hover:shadow-xs transition-shadow">
              <div className="size-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="size-3.5 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <h4 className="font-hanken font-bold text-sm text-slate-900">
                  Active Email
                </h4>
                <p className="font-hanken text-xs text-slate-500 leading-tight mt-0.5">
                  Keep your primary email active and accessible.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/70 bg-white/90 p-2.5 flex items-start gap-2.5 shadow-2xs hover:shadow-xs transition-shadow">
              <div className="size-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="size-3.5 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <h4 className="font-hanken font-bold text-sm text-slate-900">
                  Unique Password
                </h4>
                <p className="font-hanken text-xs text-slate-500 leading-tight mt-0.5">
                  Use numbers, symbols and mixed case letters.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modals remain 100% connected */}
        <UpdatePassword
          isOpen={isPasswordModalOpen}
          isGoogleAccount={isGoogleAccount}
          portal="candidate"
          onClose={() => setIsPasswordModalOpen(false)}
          onSubmit={() => {
            toast.success("Password updated successfully!");
            setIsPasswordModalOpen(false);
          }}
          onForgotPassword={() => {}}
        />
        {/* update email popup*/}
        <CandidateUpdateEmailModal
          isOpen={isEmailModalOpen}
          onClose={() => setIsEmailModalOpen(false)}
          currentUserEmail={currentUser?.email}
          onEmailUpdated={(normalizedEmail) => {
            setCurrentUser((user) => ({ ...user, email: normalizedEmail }));
          }}
        />
      </div>
    </div>
  );
}
