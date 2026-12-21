import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, LayoutDashboard } from "lucide-react";
import logo from "../../../../assets/icons/Company/hireshala_logo.svg";
import profileAvatar from "../../../../assets/images/avatar.webp";
import { MailIcon, UserIcon, SettingsIcon, LogoutIcon } from "./Icons";
import ContactSupport from "../../Dashboard/component/ContactSupport";
import { useLogout } from "../../../../hooks/useLogout";
import LogoutModal from "../../../../components/Common_ui/Logout/LogoutModal";
import UserAvatar from "../../../../components/Common_ui/Avatar/UserAvatar";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";

function Header({ avatar = profileAvatar }) {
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
              className="w-auto min-w-[70px] md:min-w-[120px] max-w-[240px] h-[44px] md:h-[51px] bg-white/10 md:bg-[#EEF4FF] border border-white/40 md:border-[#C3C6D5] rounded-full md:rounded-[20px] flex items-center pl-1.5 pr-2.5 md:px-3.5 gap-2 hover:shadow transition cursor-pointer shrink-0"
            >
              <UserAvatar
                src={avatar}
                name={resolvedFullName}
                className="w-9 h-9 md:w-8 md:h-8 shrink-0 rounded-full object-cover"
              />

              <span className="hidden md:inline text-[15px] md:text-[16px] font-semibold text-[#2D3748] whitespace-nowrap">
                {resolvedFirstName}
              </span>

              <ChevronDown
                size={18}
                strokeWidth={3}
                className={`text-white md:text-[#2D3748] shrink-0 transition-transform ${isProfileOpen ? "rotate-180" : ""
                  }`}
              />
            </button>

            {/* Dropdown Menu */}
            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-[calc(100vw-24px)] max-w-[288px] md:w-[288px] bg-white rounded-[12px] border border-[#C4C6D3] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] overflow-hidden z-20 animate-in fade-in duration-150">
                {/* Header — name + email + Student ID */}
                <div className="bg-[#EEF4FF] px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[17px] font-bold text-[#1A202C] leading-tight truncate">
                      {resolvedFullName}
                    </p>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-[#005DF6] border border-blue-200 shrink-0 font-mono">
                      ID: {isProfileLoading
                        ? "Loading..."
                        : profile.studentId || "Unavailable"}
                    </span>
                  </div>
                  <p className="text-[14px] text-[#2D3748] mt-1 break-all truncate">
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