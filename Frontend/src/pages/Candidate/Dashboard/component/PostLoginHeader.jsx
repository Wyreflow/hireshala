import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Link,
  useLocation,
} from "react-router-dom";
import { ChevronDown, Menu, LayoutDashboard } from "lucide-react";
import { MailIcon, UserIcon, SettingsIcon, LogoutIcon } from "../../Onboarding/Components/Icons";
import bellIcon from "../../../../assets/icons/bell.svg";
import logoImg from "../../../../assets/webp/hireshala_logo.webp";
import NotificationDrawer from "../../Notifications/components/NotificationDrawer";
import ContactSupport from "./ContactSupport";
import LogoutModal from "../../../../components/Common_ui/Logout/LogoutModal";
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
      className={`sticky top-0 z-40 flex h-[60px] w-full shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4 font-inter shadow-sm transition-all duration-200 md:h-[90px] lg:px-12 ${
        isPremiumTheme
          ? "border-[#1B3A8A] bg-[#06328A]"
          : "border-[#002A6A] bg-[#012C95]"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3 md:flex-none">
        <button
          type="button"
          onClick={handleToggle}
          className="shrink-0 rounded-lg p-1 text-white transition-colors hover:bg-white/10 md:hidden"
          aria-label="Toggle Navigation Menu"
        >
          <Menu size={26} className="sm:h-7 sm:w-7" />
        </button>

        <Link
          to="/student/dashboard"
          aria-label="Go to candidate dashboard"
          className="flex min-w-0 shrink items-center md:shrink-0"
        >
          <img
            src={logoImg}
            alt="Hireshala Logo"
            className="h-auto max-h-[42px] w-[136px] max-w-full sm:w-[190px] md:max-h-[60px] md:w-[22vw] md:max-w-[260px] lg:max-w-[290px] xl:max-w-[320px] object-contain object-left lg:-ml-14 xl:-ml-15" loading="lazy" decoding="async" />
        </Link>
      </div>
      <h1 className="sr-only">{headerTitle}</h1>

      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-3 md:gap-4">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
              aria-label={`View notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
              className="relative flex shrink-0 cursor-pointer items-center justify-center rounded-full p-1.5 sm:p-2 transition-all duration-200 hover:bg-white/10 active:scale-[0.98]"
            >
              <img
                src={bellIcon}
                alt="Notifications"
                className="h-5 w-5 sm:h-6 sm:w-5 shrink-0 object-contain brightness-0 invert" loading="lazy" decoding="async" />
              {unreadCount > 0 && (
                <span className="absolute right-0.5 top-0.5 sm:right-1 sm:top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white shadow-sm">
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
              className="group relative z-10 flex h-[36px] max-w-[112px] shrink-0 cursor-pointer items-center justify-between gap-1.5 rounded-[10px] border border-[#DBEAFE]/90 bg-white/95 px-2 shadow-[0_2px_8px_rgba(2,18,66,0.14)] transition-all duration-200 hover:border-[#93C5FD] hover:bg-[#F5F8FF] hover:shadow-[0_4px_12px_rgba(2,18,66,0.18)] active:scale-[0.98] sm:h-[42px] sm:max-w-[232px] sm:gap-3 sm:px-3.5 md:h-[46px] md:min-w-[186px] md:max-w-[250px] md:rounded-[12px]"
            >
              <div className="flex min-w-0 flex-col justify-center text-left">
                <span className="truncate text-[12.5px] font-semibold leading-tight tracking-[-0.01em] text-[#0F172A] sm:text-[13.5px]">
                  {fullName}
                </span>
                <div className="hidden items-center gap-1.5 sm:mt-0.5 sm:flex">
                  <span className="truncate text-[11px] font-medium leading-tight text-[#1E40AF]/75">
                    Student Account
                  </span>
                  <span className="text-[10px] text-slate-300" aria-hidden="true">
                    &middot;
                  </span>
                  <span className="truncate font-mono text-[10.5px] font-medium leading-tight text-slate-500">
                    {studentId}
                  </span>
                </div>
              </div>
              <ChevronDown
                size={15}
                strokeWidth={2.2}
                className={`shrink-0 text-[#1D4ED8]/70 transition-all duration-200 group-hover:text-[#012C95] ${isProfileDropdownOpen ? "rotate-180 text-[#012C95]" : ""}`}
              />
            </button>

            {isProfileDropdownOpen &&
              createPortal(
                <>
                  <button
                    type="button"
                    aria-label="Close profile menu"
                    className="fixed inset-0 z-40 border-0 bg-black/20 transition-opacity duration-200 cursor-default"
                    onClick={() => setIsProfileDropdownOpen(false)}
                  />

                  <div
                    className="fixed z-50 flex w-[276px] sm:w-[292px] flex-col overflow-hidden rounded-[14px] border border-[#DCE6F7] bg-white shadow-[0_18px_40px_-10px_rgba(1,44,149,0.22),0_4px_12px_rgba(15,23,42,0.08)] animate-in fade-in duration-150"
                    style={{
                      top: `${dropdownCoords.top}px`,
                      right: `${dropdownCoords.right}px`,
                    }}
                  >
                    {/* Header — Student Account badge + ID + name + email */}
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
                      <p className="mt-1.5 truncate text-[15.5px] font-bold leading-snug text-[#0F172A]">
                        {fullName}
                      </p>
                      <p className="mt-0.5 truncate text-[12.5px] text-slate-500">
                        {userEmail}
                      </p>
                    </div>

                    {/* Menu Items */}
                    <div className="flex flex-col gap-0.5 border-b border-slate-100 p-2">
                      {menuItems.map((item) => {
                        const menuItemStyle =
                          "group flex h-[40px] w-full cursor-pointer items-center gap-3 rounded-[9px] px-3 text-[13.5px] font-medium text-[#1E293B] transition-colors hover:bg-[#EFF6FF] hover:text-[#012C95]";

                        if (item.type === "link") {
                          return (
                            <Link
                              key={item.to}
                              to={item.to}
                              onClick={() => setIsProfileDropdownOpen(false)}
                              className={menuItemStyle}
                            >
                              {item.IconComponent ? (
                                <item.IconComponent className="h-[18px] w-[18px] shrink-0 text-slate-500 transition-colors group-hover:text-[#012C95]" />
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
                              <item.IconComponent className="h-[18px] w-[18px] shrink-0 text-slate-500 transition-colors group-hover:text-[#012C95]" />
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
                        className="flex h-[40px] w-full cursor-pointer items-center gap-3 rounded-[9px] px-3 text-[13.5px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                      >
                        <LogoutIcon className="h-[18px] w-[18px] shrink-0 text-[#DC2626]" />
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
