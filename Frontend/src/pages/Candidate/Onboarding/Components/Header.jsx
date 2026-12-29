import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, LayoutDashboard } from "lucide-react";
import logo from "../../../../assets/webp/hireshala_logo.webp";
import { MailIcon, UserIcon, SettingsIcon, LogoutIcon } from "./Icons";
import ContactSupport from "../../Dashboard/component/ContactSupport";
import { useLogout } from "../../../../hooks/useLogout";
import LogoutModal from "../../../../components/Common_ui/Logout/LogoutModal";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";

function Header() {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const { profile, isLoading: isProfileLoading } = useCandidateProfile();
  const profileRef = useRef(null);
  const navigate = useNavigate();

  const {
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleSignOut,
  } = useLogout("candidate");

  const resolvedFirstName = isProfileLoading
    ? "Loading..."
    : profile.firstName || "Unavailable";
  const resolvedFullName = isProfileLoading
    ? "Loading profile..."
    : `${profile.firstName || ""} ${profile.lastName || ""}`.trim() ||
      "Unavailable";
  const initials = isProfileLoading
    ? ".."
    : `${profile.firstName?.charAt(0) || ""}${profile.lastName?.charAt(0) || ""}`.toUpperCase() ||
      "S";

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const go = (path) => {
    setIsProfileOpen(false);
    navigate(path);
  };

  const menuItemStyle =
    "w-full h-[48px] flex items-center gap-4 px-4 rounded-[8px] text-[16px] text-[#2D3748] hover:bg-[#F1F5F9] transition cursor-pointer";

  return (
    <>
      <header className="sticky top-0 z-30 w-full h-[64px] md:h-[79px] bg-[#012C95] flex items-center justify-between pl-2 pr-3 md:pr-5">
        <div className="flex items-center min-w-0 overflow-hidden">
          <Link
            to="/student/dashboard"
            aria-label="Go to candidate dashboard"
            className="flex items-center shrink-0"
          >
            <img
              src={logo}
              alt="Hireshala Logo"
              className="w-[7cm] h-auto md:w-[11cm] object-contain object-left md:object-center shrink-0 -ml-10 md:-ml-9"
            />
          </Link>
        </div>

        <div className="flex items-center gap-2 md:gap-5 shrink-0 pr-2 md:pr-6">
          {/* Profile Dropdown */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="group flex h-[40px] max-w-[160px] shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/25 bg-white/95 pl-1.5 pr-2 shadow-[0_4px_14px_rgba(2,18,66,0.22)] transition-all duration-200 hover:border-[#93C5FD] hover:bg-white hover:shadow-[0_6px_18px_rgba(2,18,66,0.28)] active:scale-[0.98] sm:h-[44px] sm:max-w-[260px] sm:gap-2.5 sm:pl-2 sm:pr-2.5 md:h-[48px] md:min-w-[210px] md:max-w-[285px]"
            >
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#003996] to-[#005DF6] text-[11px] font-bold tracking-wide text-white shadow-xs sm:h-8 sm:w-8 sm:text-xs">
                  {initials}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-white"
                  />
                </div>

                <div className="flex min-w-0 flex-col justify-center text-left">
                  <span className="truncate text-[12px] font-semibold leading-tight tracking-[-0.01em] text-[#0F172A] sm:text-[13.5px]">
                    {resolvedFirstName}
                  </span>
                  <div className="hidden items-center gap-1.5 sm:mt-0.5 sm:flex">
                    <span className="truncate text-[10.5px] font-medium leading-tight text-slate-500">
                      Student Account
                    </span>
                    <span className="inline-flex shrink-0 items-center rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#003996] border border-blue-200/70">
                      {isProfileLoading
                        ? "Loading..."
                        : profile.studentId || "Unavailable"}
                    </span>
                  </div>
                </div>
              </div>

              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100/80 text-slate-500 transition-colors group-hover:bg-blue-50 group-hover:text-[#003996]">
                <ChevronDown
                  size={14}
                  strokeWidth={2.3}
                  className={`transition-transform duration-200 ${isProfileOpen ? "rotate-180 text-[#003996]" : ""}`}
                />
              </span>
            </button>

            {/* Dropdown Menu */}
            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-[calc(100vw-24px)] max-w-[292px] md:w-[292px] bg-white rounded-[14px] border border-[#DCE6F7] shadow-[0_18px_40px_-10px_rgba(1,44,149,0.22),0_4px_12px_rgba(15,23,42,0.08)] overflow-hidden z-20 animate-in fade-in duration-150">
                {/* Header — name + email + Student ID */}
                <div className="border-b border-[#E2ECFF] bg-gradient-to-br from-[#F8FAFF] to-[#EEF4FF] px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#1D4ED8]">
                      Student Account
                    </span>
                    <span className="inline-flex shrink-0 items-center rounded-md border border-[#BFDBFE] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#012C95] shadow-2xs">
                      ID: {isProfileLoading
                        ? "Loading..."
                        : profile.studentId || "Unavailable"}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-[15px] font-bold leading-snug text-[#0F172A]">
                    {resolvedFullName}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] text-slate-500">
                    {profile.email}
                  </p>
                </div>

                {/* Menu Items */}
                <div className="px-2 py-3 flex flex-col gap-1 border-b border-dashed border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => go("/student/dashboard")}
                    className={menuItemStyle}
                  >
                    <LayoutDashboard className="w-[22px] h-[22px] shrink-0 text-[#2D3748]" />
                    <span>Dashboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => go("/student/profile")}
                    className={menuItemStyle}
                  >
                    <UserIcon className="w-[22px] h-[22px] shrink-0 text-[#2D3748]" />
                    <span>Your Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => go("/candidate/settings")}
                    className={menuItemStyle}
                  >
                    <SettingsIcon className="w-[22px] h-[22px] shrink-0 text-[#2D3748]" />
                    <span>Settings</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      setIsContactOpen(true);
                    }}
                    className={menuItemStyle}
                  >
                    <MailIcon className="w-[22px] h-[22px] shrink-0 text-[#2D3748]" />
                    <span>Contact Us</span>
                  </button>
                </div>

                {/* Sign Out */}
                <div className="p-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      openLogoutModal();
                    }}
                    className="w-full h-[48px] flex items-center gap-4 px-4 rounded-[8px] text-[16px] font-semibold text-[#E02B2B] hover:bg-[#FDECEC] transition cursor-pointer"
                  >
                    <LogoutIcon className="w-[22px] h-[22px] shrink-0 text-[#E02B2B]" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Contact Support modal */}
      <ContactSupport
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
      />

      {/* Standard Shared Logout Confirmation Modal */}
      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={closeLogoutModal}
        onConfirm={handleSignOut}
        panelName="the portal"
      />
    </>
  );
}

export default Header;