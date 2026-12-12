import { Link, useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../utils/helper/recruiterBasePath";
import { Menu } from "lucide-react";

import logoImg from "../../../assets/icons/Company/hireshala_logo.svg";

import NotificationBell from "./components/NotificationBell";
import RecruiterProfileDropdown from "./components/RecruiterProfileDropdown";
import ManagedRecruiterProfileDropdown from "../../recruiter-manage-hiring/Navbar/components/RecruiterProfileDropdown";
import NotificationDrawer from "../Notifications/components/NotificationDrawer";
import LogoutModal from "../../../components/Common_ui/Logout/LogoutModal";
import { useRecruiterNavbar } from "./hooks/useRecruiterNavbar";

/**
 * Main Top Navigation Bar for Recruiter Portal
 *
 * @param {Object} props
 * @param {Function} [props.toggleSidebar] - Callback to toggle the sidebar drawer on mobile
 * @param {boolean} [props.isSidebarCollapsed] - Current collapse state of sidebar
 */
export default function RecuriterNavbar({ toggleSidebar, isSidebarCollapsed = false }) {
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const ProfileDropdown = isManagedHiringPortalPath(location.pathname)
    ? ManagedRecruiterProfileDropdown
    : RecruiterProfileDropdown;
  const {
    recruiterInfo,
    unreadCount,
    isNotificationOpen,
    openNotifications,
    closeNotifications,
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleSignOut,
  } = useRecruiterNavbar();

  return (
    <header
      className="sticky top-0 z-40 w-full h-[60px] md:h-[90px] border-b border-[#002A6A] shadow-sm flex items-center justify-between px-4 lg:px-12 font-inter shrink-0 bg-[#012C95]"
    >
      {/* Left side: Mobile Sidebar Toggle */}
      {toggleSidebar && (
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Toggle navigation menu"
          className="md:hidden p-1 text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
        >
          <Menu size={28} />
        </button>
      )}

      {/* Brand Logo */}
      <Link
        to={`${basePath}/dashboard`}
        className="absolute left-1/2 -translate-x-1/2 -ml-10 md:static md:translate-x-0 shrink-0"
      >
        <img
          src={logoImg}
          alt="Hireshala Logo"
          className="w-[240px] xs:w-[260px] sm:w-[280px] h-auto max-h-[60px] md:w-[22vw] md:max-w-[260px] lg:max-w-[290px] xl:max-w-[320px] object-contain object-center md:object-left lg:-ml-14 xl:-ml-16"
        />
      </Link>

      {/* Right side: Notifications & Profile Dropdown */}
      <div className="flex items-center justify-end gap-2 md:gap-6 shrink-0">
        <NotificationBell
          unreadCount={unreadCount}
          onClick={openNotifications}
        />

        <ProfileDropdown
          recruiterInfo={recruiterInfo}
          onSignOutClick={openLogoutModal}
        />
      </div>

      {/* Modals & Overlays */}
      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={closeLogoutModal}
        onConfirm={handleSignOut}
        panelName="the Recruiter portal"
      />

      <NotificationDrawer
        isOpen={isNotificationOpen}
        onClose={closeNotifications}
        userName={recruiterInfo?.firstName || "Recruiter"}
      />
    </header>
  );
}
