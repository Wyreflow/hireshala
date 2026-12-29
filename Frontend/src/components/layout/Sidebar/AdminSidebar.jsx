import { memo, useRef, useEffect, useState, useCallback } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, X } from "lucide-react";
import {
  ADMIN_DASHBOARD_NAV,
  ADMIN_SETTINGS_NAV,
  ADMIN_MANAGEMENT_GROUPS,
} from "../../../constants/adminNavigation";
import PrivateApi from "../../../utils/privateApi";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import {
  getGrantedFrontendModuleIds,
  getStoredAuthUser,
  hasKnownPermissions,
  isStoredSubAdmin,
} from "../../../utils/helper/subAdminAccess";

const isItemActive = (item, pathname) => {
  const paths = item.matchPaths || [item.path];
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
};

const findGroupForPath = (pathname) => {
  const match = ADMIN_MANAGEMENT_GROUPS.find((group) =>
    group.items.some((item) => isItemActive(item, pathname))
  );
  return match ? match.id : null;
};

const AdminSidebar = ({ closeSidebar }) => {
  const { pathname } = useLocation();
  const sidebarRef = useRef(null);

  const [openGroupId, setOpenGroupId] = useState(() => findGroupForPath(pathname));
  const [prevPathname, setPrevPathname] = useState(pathname);

  // Sub-admins only see the sidebar sections they were granted access to,
  // derived exclusively from verified in-memory /auth/me state (fail-closed until verified).
  const verifiedUser = getStoredAuthUser();
  const isSubAdmin = isStoredSubAdmin(verifiedUser);
  const [grantedModuleIds, setGrantedModuleIds] = useState(() =>
    isSubAdmin && hasKnownPermissions(verifiedUser)
      ? getGrantedFrontendModuleIds(verifiedUser)
      : new Set()
  );
  const [accessKnown, setAccessKnown] = useState(
    () => Boolean(verifiedUser) && (!isSubAdmin || hasKnownPermissions(verifiedUser))
  );

  useEffect(() => {
    const syncFromMemory = () => {
      const current = getStoredAuthUser();
      const sub = isStoredSubAdmin(current);
      setGrantedModuleIds(
        sub && hasKnownPermissions(current)
          ? getGrantedFrontendModuleIds(current)
          : new Set()
      );
      setAccessKnown(Boolean(current) && (!sub || hasKnownPermissions(current)));
    };

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("hireshala:auth-verified", syncFromMemory);
      window.addEventListener("hireshala:auth-cleared", syncFromMemory);
    }

    const current = getStoredAuthUser();
    if (current && (!isStoredSubAdmin(current) || hasKnownPermissions(current))) {
      return () => {
        if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
          window.removeEventListener("hireshala:auth-verified", syncFromMemory);
          window.removeEventListener("hireshala:auth-cleared", syncFromMemory);
        }
      };
    }

    let cancelled = false;
    const loadAccess = async () => {
      try {
        const response = await PrivateApi.get("/auth/me", { skipToast: true });
        const profileData =
          response.data?.data?.user ||
          response.data?.data ||
          response.data?.user ||
          response.data;
        if (cancelled) return;
        if (profileData && typeof profileData === "object") {
          tokenStorage.setVerifiedUser(profileData);
          const sub = isStoredSubAdmin(profileData);
          setGrantedModuleIds(
            sub && hasKnownPermissions(profileData)
              ? getGrantedFrontendModuleIds(profileData)
              : new Set()
          );
          setAccessKnown(!sub || hasKnownPermissions(profileData));
        }
      } catch {
        // Fail closed: without a verified permissions payload no sections are shown.
        if (!cancelled) {
          setGrantedModuleIds(new Set());
          setAccessKnown(false);
        }
      }
    };

    void loadAccess();
    return () => {
      cancelled = true;
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("hireshala:auth-verified", syncFromMemory);
        window.removeEventListener("hireshala:auth-cleared", syncFromMemory);
      }
    };
  }, [isSubAdmin]);

  const canSeeModule = (moduleId) =>
    Boolean(verifiedUser) && (!isSubAdmin || (accessKnown && grantedModuleIds.has(moduleId)));

  const visibleGroups = ADMIN_MANAGEMENT_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canSeeModule(item.permissionId || item.id)),
  })).filter((group) => group.items.length > 0);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    const activeGroup = findGroupForPath(pathname);
    if (activeGroup) {
      setOpenGroupId(activeGroup);
    }
  }

  // Preserve and restore sidebar scroll position so clicking links never jumps or resets scroll
  useEffect(() => {
    const el = sidebarRef.current;
    if (!el) return;

    const savedScroll = sessionStorage.getItem("admin_sidebar_scroll_top");
    if (savedScroll !== null) {
      el.scrollTop = Number(savedScroll);
    }

    const onScroll = () => {
      sessionStorage.setItem("admin_sidebar_scroll_top", String(el.scrollTop));
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const handleClose = useCallback(() => {
    if (closeSidebar) {
      closeSidebar();
    }
  }, [closeSidebar]);

  const toggleGroup = useCallback((groupId) => {
    setOpenGroupId((prev) => (prev === groupId ? null : groupId));
  }, []);

  const DashboardIcon = ADMIN_DASHBOARD_NAV.icon;
  const SettingsIcon = ADMIN_SETTINGS_NAV.icon;
  const isDashboardActive = isItemActive(ADMIN_DASHBOARD_NAV, pathname);

  return (
    <aside
      ref={sidebarRef}
      className="w-full lg:w-[310px] h-full bg-white border-r border-slate-200 overflow-y-auto custom-scrollbar shrink-0 flex flex-col select-none"
    >
      {/* Mobile Drawer Header */}
      {closeSidebar && (
        <div className="px-4 py-3 flex lg:hidden items-center justify-between border-b border-slate-100">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Navigation
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Top Dashboard Link */}
      {canSeeModule(ADMIN_DASHBOARD_NAV.id) && (
      <div className="px-4 pt-4 pb-3">
        <NavLink
          to={ADMIN_DASHBOARD_NAV.path}
          onClick={handleClose}
          className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] transition-colors duration-150 ${
            isDashboardActive
              ? "bg-[#EFF5FF] text-[#012C95] font-semibold"
              : "text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <DashboardIcon
            size={18}
            strokeWidth={1.8}
            className={`shrink-0 transition-colors ${
              isDashboardActive
                ? "text-[#012C95]"
                : "text-slate-400 group-hover:text-slate-600"
            }`}
          />
          <span className="truncate">{ADMIN_DASHBOARD_NAV.name}</span>
        </NavLink>
      </div>
      )}

      {/* Divider */}
      {canSeeModule(ADMIN_DASHBOARD_NAV.id) && (
        <div className="mx-4 border-b border-slate-100" />
      )}

      {/* Management Section */}
      <nav aria-label="Admin navigation" className="flex-1 px-4 pt-4 pb-4 flex flex-col">
        <div className="px-3 pb-2 text-[11px] font-semibold tracking-[0.1em] text-slate-400 uppercase">
          Management
        </div>

        {isSubAdmin && !accessKnown && (
          <p className="px-3 py-2 text-[12px] text-slate-400">
            Loading your accessible sections…
          </p>
        )}

        <div className="flex flex-col gap-0.5">
          {visibleGroups.map((group) => {
            const Icon = group.icon;
            const isOpen = openGroupId === group.id;
            const hasActiveChild = group.items.some((item) =>
              isItemActive(item, pathname)
            );
            const isHighlighted = isOpen || hasActiveChild;

            return (
              <div key={group.id} className="flex flex-col">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  className={`group w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-left text-[14px] transition-colors duration-150 cursor-pointer ${
                    hasActiveChild
                      ? "text-[#012C95] font-semibold bg-[#F6F9FF]"
                      : isOpen
                        ? "text-slate-900 font-semibold bg-slate-50/70"
                        : "text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      size={18}
                      strokeWidth={1.8}
                      className={`shrink-0 transition-colors ${
                        isHighlighted
                          ? "text-[#012C95]"
                          : "text-slate-400 group-hover:text-slate-600"
                      }`}
                    />
                    <span className="truncate">{group.name}</span>
                  </span>

                  <ChevronDown
                    size={16}
                    strokeWidth={2}
                    className={`shrink-0 transition-transform duration-200 ${
                      isOpen
                        ? "rotate-180 text-[#012C95]"
                        : isHighlighted
                          ? "text-[#012C95]"
                          : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                </button>

                <div
                  aria-hidden={!isOpen}
                  className={`grid transition-all duration-200 ease-out ${
                    isOpen
                      ? "grid-rows-[1fr] opacity-100 mt-0.5 mb-1.5"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="flex flex-col gap-0.5 py-0.5">
                      {group.items.map((item) => {
                        const active = isItemActive(item, pathname);

                        return (
                          <NavLink
                            key={item.path}
                            to={item.path}
                            tabIndex={isOpen ? 0 : -1}
                            onClick={handleClose}
                            className={`block w-full pl-[42px] pr-3 py-2 rounded-lg text-[13.5px] leading-snug transition-colors duration-150 ${
                              active
                                ? "bg-[#EFF5FF] text-[#012C95] font-semibold"
                                : "text-slate-600 font-normal hover:bg-slate-50 hover:text-slate-900"
                            }`}
                          >
                            {item.name}
                          </NavLink>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Settings */}
      {canSeeModule(ADMIN_SETTINGS_NAV.id) && (
      <div className="mt-auto px-4 py-3 border-t border-slate-100">
        <NavLink
          to={ADMIN_SETTINGS_NAV.path}
          onClick={handleClose}
          className={({ isActive }) =>
            `group w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] transition-colors duration-150 ${
              isActive
                ? "bg-[#EFF5FF] text-[#012C95] font-semibold"
                : "text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <SettingsIcon
                size={18}
                strokeWidth={1.8}
                className={`shrink-0 transition-colors ${
                  isActive
                    ? "text-[#012C95]"
                    : "text-slate-400 group-hover:text-slate-600"
                }`}
              />
              <span>{ADMIN_SETTINGS_NAV.name}</span>
            </>
          )}
        </NavLink>
      </div>
      )}
    </aside>
  );
};

export default memo(AdminSidebar);
