
import { useEffect, useState } from "react";
import LogoutModal from "../../Common_ui/Logout/LogoutModal";
import { Link, useLocation } from "react-router-dom";
import {
  ChevronDown,
  LogOut,
  Menu,
  UserCircle,
  UserRound,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import logoImg from "../../../assets/webp/hireshala_logo.webp";
import { useLogout } from "../../../hooks/useLogout";
import { ADMIN_SIDEBAR_PAGE_TITLES } from "../../../constants/adminNavigation";
import { normalizeRole } from "../../../utils/helper/roleUtils";
import PrivateApi from "../../../utils/privateApi";
import { safeSetStoredUser } from "../../../utils/helper/storageHelper";
import { listSubAdmins } from "../../../services/admin/sub-admin.service";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import {
  getGrantedFrontendModuleIds,
  getStoredAuthUser,
  isStoredSubAdmin,
} from "../../../utils/helper/subAdminAccess";
import { ADMIN_PROFILE_UPDATED_EVENT } from "../../../pages/admin/MyProfile/profileUtils";

const getStoredUser = () => getStoredAuthUser();

const getUserFullName = (user) => {
  const profiles = [
    user,
    user?.profile,
    user?.userProfile,
    user?.subAdmin,
    user?.user,
  ];

  for (const profile of profiles) {
    if (!profile || typeof profile !== "object") continue;
    const firstName = profile.firstName || profile.first_name || "";
    const lastName = profile.lastName || profile.last_name || "";
    const fullName =
      profile.fullName ||
      profile.full_name ||
      profile.name ||
      `${firstName} ${lastName}`.trim();
    if (typeof fullName === "string" && fullName.trim()) {
      return fullName.trim();
    }
  }

  // Return an empty string (not a placeholder) so callers can distinguish
  // "no name available" and fall back to the account record.
  return "";
};

const getHeaderRoleLabel = (user) => {
  const role =
    (typeof user?.role === "object" ? user.role?.name : user?.role) ||
    user?.userRole ||
    user?.roleName;
  const normalizedRole = normalizeRole(role);

  if (normalizedRole === "subadmin") return "Sub Admin";
  if (normalizedRole === "superadmin") return "Super Admin";
  return "Admin";
};

const PAGE_TITLES = {
  ...ADMIN_SIDEBAR_PAGE_TITLES,
  "/admin/industry-partners": "Industry Partners Management",
  "/admin/content-management": "Content Management",
  "/admin/recruiter-account-management": "Recruiter Account Management",
  "/admin/profile": "My Profile",
  "/admin/hr-manager": "Job Manager",
  "/admin/hr-manager-portal": "Job Manager",
  "/admin/hrmanagerportal": "Job Manager",
  "/admin/pre-job-control": "Pre-Job Control",
  "/admin/pre-job-controls": "Pre-Job Control",
  "/admin/dashboard/support-tickets": "Support Tickets",
  "/admin/dashboard/refunds": "Refund Status",
  "/admin/dashboard/add-employer": "Add Employer",
  "/admin/dashboard/announcements": "Announcements",
  "/admin/dashboard/add-job-post": "Add Job Post",
  "/admin/dashboard/add-internship-post": "Add Internship Post",
};

export default function AdminHeader({ toggleSidebar }) {
  const location = useLocation();
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [profileName, setProfileName] = useState(() =>
    getUserFullName(getStoredUser())
  );
  const [grantedModuleIds, setGrantedModuleIds] = useState(() =>
    getGrantedFrontendModuleIds(getStoredUser())
  );

  const {
    isLogoutModalOpen,
    openLogoutModal: triggerLogoutModal,
    closeLogoutModal,
    handleSignOut,
  } = useLogout("admin");

  const pageTitle = PAGE_TITLES[location.pathname] || "Admin Dashboard";
  const storedUser = getStoredUser();
  const headerRoleLabel = getHeaderRoleLabel(storedUser);
  const displayName = profileName || "—";
  const displayEmail = storedUser?.email || "";
  const isSubAdmin = isStoredSubAdmin(storedUser);
  const canSeeHeaderLink = (moduleId) =>
    Boolean(storedUser) && (!isSubAdmin || grantedModuleIds.has(moduleId));

  const storedEmail = storedUser?.email;

  useEffect(() => {
    const currentStoredUser = getStoredUser();
    const email = storedEmail || currentStoredUser?.email;
    const isSubAdmin = isStoredSubAdmin(currentStoredUser);
    if (!email || !isSubAdmin) {
      return undefined;
    }

    let isMounted = true;

    const loadProfileName = async () => {
      let fullName = "";
      let fetchedProfile = null;

      try {
        const response = await PrivateApi.get("/auth/me", {
          skipToast: true,
        });
        const profileData =
          response.data?.data?.user ||
          response.data?.data ||
          response.data?.user ||
          response.data;
        fetchedProfile =
          profileData && typeof profileData === "object" ? profileData : null;
        fullName = getUserFullName(profileData);
      } catch (error) {
        console.warn(
          "Could not load sub-admin profile name:",
          error?.message || error
        );
      }

      if (!fullName) {
        const result = await listSubAdmins({
          search: email,
          page: 1,
          limit: 100,
        });
        if (result.success) {
          const payload = result.data?.data ?? result.data ?? {};
          const account = Array.isArray(payload.subAdmins)
            ? payload.subAdmins.find(
                (subAdmin) =>
                  String(subAdmin.email || "").toLowerCase() ===
                  email.toLowerCase()
              )
            : null;
          fetchedProfile = account || fetchedProfile;
          fullName = getUserFullName(account);
        } else {
          console.warn(
            "Could not retrieve sub-admin name from its account record:",
            result.message
          );
        }
      }

      if (!isMounted) return;

      // Merge everything the profile payload carries (permissions,
      // canExportCsv, expiryDate, ...) so the sidebar and route guard can
      // scope this sub-admin without another request.
      const currentUser = getStoredUser() || {};
      const mergedUser = {
        ...currentUser,
        ...(fetchedProfile || {}),
        fullName: fullName || currentUser.fullName,
      };
      tokenStorage.setVerifiedUser(mergedUser);
      safeSetStoredUser(mergedUser);
      setGrantedModuleIds(getGrantedFrontendModuleIds(mergedUser));
      if (fullName) {
        setProfileName(fullName);
      }
    };

    void loadProfileName();
    return () => {
      isMounted = false;
    };
  }, [storedEmail]);

  useEffect(() => {
    const handleProfileUpdated = (event) => {
      const updatedName = getUserFullName(event?.detail || getStoredUser());
      if (updatedName) {
        setProfileName(updatedName);
      }
    };
    window.addEventListener(ADMIN_PROFILE_UPDATED_EVENT, handleProfileUpdated);
    return () => {
      window.removeEventListener(ADMIN_PROFILE_UPDATED_EVENT, handleProfileUpdated);
    };
  }, []);

  const closeProfileDropdown = () => {
    setIsProfileDropdownOpen(false);
  };

  const openLogoutModal = () => {
    closeProfileDropdown();
    triggerLogoutModal();
  };

  return (
    <>
      <header className="sticky top-0 z-40 flex h-[70px] w-full border-b border-[#D1D5DB] bg-[#012C95] shadow-sm md:h-[70px] md:bg-[#F8F9FC]">

        {/* Desktop Logo */}
        <div className="hidden h-full shrink-0 items-center justify-center border-r border-[#D1D5DB] bg-[#012C95] md:flex lg:w-[310px]">
          <img
            src={logoImg}
            alt="Hireshala Logo"
            width={344}
            height={40}
            className="h-auto w-[280px] object-contain lg:w-[280px] xl:w-[300px]"
          />
        </div>

        {/* Mobile Menu */}
        <div className="flex h-full w-[52px] shrink-0 items-center justify-center px-1 sm:w-[64px] sm:px-2 md:hidden">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Open sidebar"
            className="flex items-center justify-center text-white transition hover:opacity-80"
          >
            <Menu className="h-[27px] w-[27px] sm:h-[30px] sm:w-[30px]" strokeWidth={2} />
          </button>
        </div>

        {/* Main Header */}
        <div className="flex h-full min-w-0 flex-1 items-center justify-between px-2 sm:px-3 md:px-5 lg:px-6 xl:px-8">

          {/* Left Section */}
          <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-4 lg:gap-5">

            {/* Tablet Menu (sidebar is fixed open on lg+ desktop) */}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
              className="hidden shrink-0 items-center justify-center text-[#64748B] transition hover:text-[#012C95] md:flex lg:hidden"
            >
              <Menu className="h-[23px] w-[23px]" strokeWidth={2} />
            </button>

            {/* Mobile Logo */}
            <div className="flex min-w-0 flex-1 items-center justify-center md:hidden">
              <img
                src={logoImg}
                alt="Hireshala Logo"
                width={344}
                height={40}
                className="h-auto w-[150px] max-w-full object-contain min-[360px]:w-[220px] min-[400px]:w-[220px] min-[480px]:w-[260px] min-[600px]:w-[280px] min-[700px]:w-[280px]"
              />
            </div>

            {/* Desktop Page Title */}
            <h1 className="hidden min-w-0 truncate text-[#002068] md:block md:text-[20px] md:font-semibold lg:text-[22px] lg:font-bold xl:text-[24px]">
              {pageTitle}
            </h1>
          </div>

          {/* Right Section */}
          <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-3 md:gap-4 lg:gap-5 xl:gap-6">
            {/* Admin Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsProfileDropdownOpen((prev) => !prev)}
                aria-label={`${headerRoleLabel} profile menu`}
                aria-haspopup="menu"
                aria-expanded={isProfileDropdownOpen}
                className="flex h-[46px] items-center justify-center gap-1 rounded-full bg-[#FFFFFF1A] px-2 transition sm:h-[48px] sm:gap-2 sm:px-3 md:h-[44px] md:w-[164px] md:justify-between md:border md:border-[#C9D1DF] md:bg-[#F1F4F9] md:px-3 lg:h-[44px] lg:w-[164px]"
              >
                <div className="flex shrink-0 items-center justify-center">
                  <UserCircle
                    className="h-[32px] w-[32px] text-white sm:h-[34px] sm:w-[34px] md:h-[25px] md:w-[25px] md:text-[#17458D]"
                    strokeWidth={2}
                  />
                </div>

                <span className="hidden whitespace-nowrap text-[16px] font-semibold text-[#374151] md:block">
                  {headerRoleLabel}
                </span>

                <ChevronDown
                  className={`hidden h-[18px] w-[18px] shrink-0 text-[#475569] transition-transform md:block ${isProfileDropdownOpen ? "rotate-180" : ""}`}
                  strokeWidth={2}
                />
              </button>

              {/* Profile Dropdown */}
              {isProfileDropdownOpen && (
                <>
                  {/* Backdrop */}
                  <button
                    type="button"
                    aria-label="Close profile dropdown backdrop"
                    className="fixed inset-0 z-40 h-full w-full cursor-default border-0 bg-transparent"
                    onClick={closeProfileDropdown}
                  />

                  {/* Dropdown */}
                  <div className="absolute right-0 top-[54px] z-50 w-[270px] overflow-hidden rounded-[18px] border border-[#D5DCE8] bg-[#F8F9FC] shadow-[0_20px_50px_rgba(0,0,0,0.20)] sm:w-[290px] md:top-[52px] lg:rounded-[20px]">

                    {/* User Info */}
                    <div className="border-b border-[#C7D0DF] bg-[#EEF2FA] px-5 py-5">
                      <h3 className="text-[16px] font-bold leading-tight text-[#273444]">
                        {displayName}
                      </h3>

                      {Boolean(displayEmail) && (
                        <p className="mt-1 break-all text-[12px] font-normal text-[#505B6A]">
                          {displayEmail}
                        </p>
                      )}
                    </div>

                    {/* Menu Items */}
                    <div className="py-2">

                        <Link
                          to="/admin/profile"
                          onClick={closeProfileDropdown}
                          className="flex items-center gap-4 px-5 py-3 text-[15px] text-[#303C4B] transition hover:bg-[#EEF2FA]"
                        >
                          <UserRound size={21} strokeWidth={2.5} className="shrink-0 text-[#6B7480]" />
                          <span>Your Profile</span>
                        </Link>

                        {canSeeHeaderLink("sub_admin_control") && (
                        <Link
                          to="/admin/sub-admin-management"
                          onClick={closeProfileDropdown}
                          className="flex items-center gap-4 px-5 py-3 text-[15px] text-[#303C4B] transition hover:bg-[#EEF2FA]"
                        >
                          <UserRound size={21} strokeWidth={2.5} className="shrink-0 text-[#6B7480]" />
                          <span>Sub-admin Management</span>
                        </Link>
                        )}

                        {canSeeHeaderLink("pricing_control") && (
                        <Link
                          to="/admin/pricing-management"
                          onClick={closeProfileDropdown}
                          className="flex items-center gap-4 px-5 py-3 text-[15px] text-[#303C4B] transition hover:bg-[#EEF2FA]"
                        >
                          <SlidersHorizontal size={20} strokeWidth={2.2} className="shrink-0 text-[#6B7480]" />
                          <span>Pricing Management</span>
                        </Link>
                        )}

                        {canSeeHeaderLink("settings") && (
                        <Link
                          to="/admin/settings"
                          onClick={closeProfileDropdown}
                          className="flex items-center gap-4 px-5 py-3 text-[15px] text-[#303C4B] transition hover:bg-[#EEF2FA]"
                        >
                          <Settings size={21} strokeWidth={2.5} className="shrink-0 text-[#6B7480]" />
                          <span>Settings</span>
                        </Link>
                        )}
                      </div>

                    {/* Sign Out */}
                    <div className="border-t border-[#C7D0DF] px-5 py-4">
                      <button
                        type="button"
                        onClick={openLogoutModal}
                        className="flex items-center gap-4 text-[16px] font-semibold text-[#A52B26] transition hover:opacity-80"
                      >
                        <LogOut size={22} strokeWidth={2.5} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Logout Modal */}
      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={closeLogoutModal}
        onConfirm={handleSignOut}
        panelName="the admin portal"
      />
    </>
  );
}
