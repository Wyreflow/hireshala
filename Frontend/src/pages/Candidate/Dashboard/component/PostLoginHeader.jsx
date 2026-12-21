import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Link,
  useLocation,
} from "react-router-dom";
import { ChevronDown, Menu, LayoutDashboard } from "lucide-react";
import { MailIcon, UserIcon, SettingsIcon, LogoutIcon } from "../../Onboarding/Components/Icons";
import profileImg from "../../../../assets/images/male avatar.svg";
import bellIcon from "../../../../assets/icons/bell.svg";
import logoImg from "../../../../assets/icons/Company/hireshala_logo.svg";
import NotificationDrawer from "../../Notifications/components/NotificationDrawer";
import ContactSupport from "./ContactSupport";
import LogoutModal from "../../../../components/Common_ui/Logout/LogoutModal";
import UserAvatar from "../../../../components/Common_ui/Avatar/UserAvatar";
import { useLogout } from "../../../../hooks/useLogout";
import { getUnreadNotificationCount } from "../../../../services/candidate/candidateServices";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";

function getHeaderTitle(isCorporateLaunchpad, isInternshipProgram, defaultTitle) {
  if (isCorporateLaunchpad) return "Corporate Launchpad";
  if (isInternshipProgram) return "Internship Program";
  return defaultTitle;
}

export default function PostLoginHeader({
  title = "Dashboard",
  onToggle,
}) {
  const handleToggle = () => {
    if (onToggle) {
      onToggle();
    } else {
      window.dispatchEvent(new CustomEvent("toggle-sidebar"));
    }
  };
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [dropdownCoords, setDropdownCoords] = useState({ top: 0, right: 0 });
  const buttonRef = useRef(null);
  const location = useLocation();

  const {
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleSignOut,
  } = useLogout("candidate");

  const isCorporateLaunchpad = location.pathname.includes("corporate-launchpad");
  const isInternshipProgram = location.pathname.includes("internship-program");
  const isPremiumTheme = isCorporateLaunchpad || isInternshipProgram;

  const toggleProfileDropdown = () => {
    if (!isProfileDropdownOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setDropdownCoords({
        top: rect.bottom + 12,
        right: window.innerWidth - rect.right,
      });
    }
    setIsProfileDropdownOpen(!isProfileDropdownOpen);
  };

  const headerTitle = getHeaderTitle(isCorporateLaunchpad, isInternshipProgram, title);

  const menuItems = [
    { type: "link", to: "/student/dashboard", IconComponent: LayoutDashboard, label: "Dashboard" },
    { type: "link", to: "/student/profile", IconComponent: UserIcon, label: "Your Profile" },
    { type: "link", to: "/candidate/settings", IconComponent: SettingsIcon, label: "Settings" },
    { type: "action", action: () => setIsContactOpen(true), IconComponent: MailIcon, label: "Contact Us" },
  ];
  const { profile, isLoading: isProfileLoading } = useCandidateProfile();

  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const fetchUnread = async () => {
      try {
        const res = await getUnreadNotificationCount();
        if (res?.success) {
          const count =
            res.data?.data?.count ??
            res.data?.data?.unreadCount ??
            res.data?.count ??
            res.data?.unreadCount ??
            0;
          setUnreadCount(Number(count));
        }
      } catch (err) {
        console.error("Failed to fetch unread notification count:", err);
      }
    };
    void fetchUnread();

    const handleUpdate = () => {
      void fetchUnread();
    };
    window.addEventListener("notification-updated", handleUpdate);
    return () => {
      window.removeEventListener("notification-updated", handleUpdate);
    };
  }, [isNotificationsOpen]);

  const candidateFirstName = profile.firstName;
  const candidateLastName = profile.lastName;
  const fullName = isProfileLoading
    ? "Loading profile..."
    : `${candidateFirstName || ""} ${candidateLastName || ""}`.trim() ||
      "Unavailable";
  const userEmail = profile.email;
  const studentId = isProfileLoading
    ? "Loading..."
    : profile.studentId || "Unavailable";
  const displayUnreadCount = unreadCount > 99 ? "99+" : unreadCount;

  return (
    <header
      className={`sticky top-0 z-40 flex h-[60px] w-full shrink-0 items-center justify-between border-b px-4 font-inter shadow-sm transition-all duration-200 md:h-[90px] lg:px-12 ${
        isPremiumTheme
          ? "border-[#1B3A8A] bg-[#06328A]"
          : "border-[#002A6A] bg-[#012C95]"
      }`}
    >
      <button
        type="button"
        onClick={handleToggle}
        className="shrink-0 rounded-lg p-1 text-white transition-colors hover:bg-white/10 md:hidden"
        aria-label="Toggle Navigation Menu"
      >
        <Menu size={28} />
      </button>

      <Link
        to="/student/dashboard"
        aria-label="Go to candidate dashboard"
        className="absolute left-1/2 -translate-x-1/2 -ml-10 md:static md:translate-x-0 shrink-0"
      >
        <img
          src={logoImg}
          alt="Hireshala Logo"
          className="w-[240px] xs:w-[260px] sm:w-[280px] h-auto max-h-[60px] md:w-[22vw] md:max-w-[260px] lg:max-w-[290px] xl:max-w-[320px] object-contain object-center md:object-left lg:-ml-14 xl:-ml-15" loading="lazy" decoding="async" />
      </Link>
      <h1 className="sr-only">{headerTitle}</h1>

      <div className="flex shrink-0 items-center justify-end gap-2 md:gap-6">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
              aria-label={`View notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
              className="relative flex shrink-0 cursor-pointer items-center justify-center rounded-full p-2 transition-all duration-200 hover:bg-white/10 active:scale-[0.98]"
            >
              <img
                src={bellIcon}
                alt="Notifications"
                className="h-6 w-5 shrink-0 object-contain brightness-0 invert" loading="lazy" decoding="async" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white shadow-sm">
                  {displayUnreadCount}
                </span>
              )}
            </button>

            <NotificationDrawer
              isOpen={isNotificationsOpen}
              onClose={() => setIsNotificationsOpen(false)}
            />
          </div>

          {/* User Profile Dropdown Toggle */}
          <div className="relative shrink-0">
            <button
              type="button"
              ref={buttonRef}
              onClick={toggleProfileDropdown}
              aria-expanded={isProfileDropdownOpen}
              aria-haspopup="menu"
              aria-label="User profile menu"
              className="relative z-10 flex h-[42px] shrink-0 cursor-pointer items-center justify-between gap-3 rounded-full border border-[#CBD5E1] bg-[#EEF4FF] px-3 shadow-sm transition-all duration-200 hover:bg-[#E4EDFF] active:scale-[0.98] md:h-[48px] md:min-w-[170px] md:max-w-[220px] md:rounded-[22px]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar
                  src={profileImg}
                  name={fullName}
                  className="h-8 w-8 shrink-0 rounded-full object-cover shadow-2xs ring-2 ring-white/90 md:h-[34px] md:w-[34px]"
                />
                <div className="hidden min-w-0 flex-col justify-center text-left md:flex">
                  <span className="truncate text-[13.5px] font-semibold leading-tight tracking-tight text-slate-900">
                    {fullName}
                  </span>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span className="truncate font-mono text-[10px] font-medium leading-tight text-slate-500">
                      {studentId}
                    </span>
                  </div>
                </div>
              </div>
              <ChevronDown
                size={16}
                className={`shrink-0 text-slate-600 transition-transform duration-200 ${isProfileDropdownOpen ? "rotate-180" : ""}`}
              />
            </button>

            {isProfileDropdownOpen &&
              createPortal(
                <>
                  <button
                    type="button"
                    aria-label="Close profile menu"
                    className="fixed inset-0 z-40 bg-black/25 transition-opacity duration-200 border-0 cursor-default"
                    onClick={() => setIsProfileDropdownOpen(false)}
                  />

                  <div
                    className="fixed z-50 w-[288px] bg-white rounded-[12px] border border-[#C4C6D3] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] overflow-hidden animate-in fade-in duration-150 flex flex-col"
                    style={{
                      top: `${dropdownCoords.top}px`,
                      right: `${dropdownCoords.right}px`,
                    }}
                  >
                    {/* Header — name + email + Student ID */}
                    <div className="bg-[#EEF4FF] px-5 py-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[17px] font-bold text-[#1A202C] leading-tight truncate">
                          {fullName}
                        </p>
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-[#005DF6] border border-blue-200 shrink-0 font-mono">
                          ID: {isProfileLoading
                            ? "Loading..."
                            : profile.studentId || "Unavailable"}
                        </span>
                      </div>
                      <p className="text-[14px] text-[#4A5568] mt-1 break-all truncate">
                        {userEmail}
                      </p>
                    </div>

                    {/* Menu Items */}
                    <div className="px-2 py-3 flex flex-col gap-1 border-b border-dashed border-[#E2E8F0]">
                      {menuItems.map((item) => {
                        const menuItemStyle =
                          "w-full h-[48px] flex items-center gap-4 px-4 rounded-[8px] text-[16px] text-[#2D3748] hover:bg-[#F1F5F9] transition cursor-pointer";

                        if (item.type === "link") {
                          return (
                            <Link
                              key={item.to}
                              to={item.to}
                              onClick={() => setIsProfileDropdownOpen(false)}
                              className={menuItemStyle}
                            >
                              {item.IconComponent ? (
                                <item.IconComponent className="w-[22px] h-[22px] shrink-0 text-[#2D3748]" />
                              ) : (
                                <img src={item.icon} alt={item.label} className={`${item.iconSize} object-contain shrink-0`} loading="lazy" decoding="async" />
                              )}
                              <span>{item.label}</span>
                            </Link>
                          );
                        }

                        return (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => {
                              setIsProfileDropdownOpen(false);
                              item.action();
                            }}
                            className={menuItemStyle}
                          >
                            {item.IconComponent ? (
                              <item.IconComponent className="w-[22px] h-[22px] shrink-0 text-[#2D3748]" />
                            ) : (
                              <img src={item.icon} alt={item.label} className={`${item.iconSize} object-contain shrink-0`} loading="lazy" decoding="async" />
                            )}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Sign Out */}
                    <div className="p-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          openLogoutModal();
                        }}
                        className="w-full h-[48px] flex items-center gap-4 px-4 rounded-[8px] text-[16px] font-semibold text-[#E02B2B] hover:bg-[#FDECEC] transition cursor-pointer"
                      >
                        <LogoutIcon className="w-[22px] h-[22px] shrink-0 text-[#E02B2B]" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                </>,
                document.body,
              )}
          </div>
        </div>

      <ContactSupport
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
      />

      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={closeLogoutModal}
        onConfirm={handleSignOut}
        panelName="the portal"
      />
    </header>
  );
}
