import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, LogOut, Tag, Settings, Lock } from "lucide-react";

import iconPeople2 from "../../../../assets/icons/Icon_people2.svg";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../../utils/helper/recruiterBasePath";

const getDefaultMenuItems = (basePath, isManagedPortal) => {
  const items = [
    {
      label: "Your Profile",
      path: `${basePath}/profile`,
      icon: iconPeople2,
    },
  ];
  if (!isManagedPortal) {
    items.push(
      {
        label: "Plans & Pricing",
        path: `${basePath}/pricing`,
        iconLucide: Tag,
      },
      {
        label: "Settings",
        path: `${basePath}/settings`,
        iconLucide: Settings,
      },
    );
  }
  return items;
};

/**
 * Reusable profile dropdown button & portaled menu for Recruiter Portal
 */
export default function RecruiterProfileDropdown({
  recruiterInfo = {},
  onSignOutClick,
  menuItems,
  locked = false,
}) {
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);
  const resolvedMenuItems = menuItems || getDefaultMenuItems(basePath, isManagedPortal);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, right: 0 });
  const triggerRef = useRef(null);

  const firstName = recruiterInfo.firstName?.trim() || "";
  const lastName = recruiterInfo.lastName?.trim() || "";
  const displayName = firstName
    ? `${firstName} ${lastName}`.trim()
    : recruiterInfo.name?.trim() || "User";
  const displayEmail = recruiterInfo.email || "user@Hireshala.com";
  const recruiterId = isManagedPortal
    ? null
    : recruiterInfo.uniqueId ||
      recruiterInfo.recruiterId ||
      tokenStorage.getRecruiterUniqueId();
  const initials = firstName
    ? `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()
    : displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.charAt(0))
        .join("")
        .toUpperCase() || "R";

  // Calculate coordinates to align dropdown nicely under the trigger button
  const updatePosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 12,
        right: Math.max(16, window.innerWidth - rect.right),
      });
    }
  }, []);

  const handleToggle = () => {
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen((prev) => !prev);
  };

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Sync position on window resize or scroll when open; close on Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") handleClose();
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, updatePosition, handleClose]);

  return (
    <div className="relative">
      {/* Trigger Button */}
      <button
        type="button"
        ref={triggerRef}
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="User profile menu"
        className="group relative z-10 flex h-[38px] max-w-[148px] shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/25 bg-white/95 pl-1.5 pr-2 shadow-[0_4px_14px_rgba(2,18,66,0.22)] transition-all duration-200 hover:border-[#93C5FD] hover:bg-white hover:shadow-[0_6px_18px_rgba(2,18,66,0.28)] active:scale-[0.98] sm:h-[44px] sm:max-w-[260px] sm:gap-2.5 sm:pl-2 sm:pr-2.5 md:h-[48px] md:min-w-[210px] md:max-w-[285px]"
      >
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#003996] to-[#005DF6] text-[11px] font-bold tracking-wide text-white shadow-xs sm:h-8 sm:w-8 sm:text-xs">
            {initials}
          </div>

          <div className="flex min-w-0 flex-col justify-center text-left">
            <span className="truncate text-[12px] font-semibold leading-tight tracking-[-0.01em] text-[#0F172A] sm:text-[13.5px]">
              {displayName}
            </span>
            <div className="hidden items-center gap-1.5 sm:mt-0.5 sm:flex">
              <span className="truncate text-[10.5px] font-medium leading-tight text-slate-500">
                Recruiter Account
              </span>
              {!isManagedPortal && recruiterId && (
                <span className="inline-flex shrink-0 items-center rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#003996] border border-blue-200/70">
                  {recruiterId}
                </span>
              )}
            </div>
          </div>
        </div>

        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100/80 text-slate-500 transition-colors group-hover:bg-blue-50 group-hover:text-[#003996]">
          <ChevronDown
            size={14}
            strokeWidth={2.3}
            className={`transition-transform duration-200 ${
              isOpen ? "rotate-180 text-[#003996]" : ""
            }`}
          />
        </span>
      </button>

      {/* Portaled Backdrop & Dropdown Panel */}
      {isOpen &&
        createPortal(
          <>
            {/* Backdrop */}
            <button
              type="button"
              className="fixed inset-0 z-[9998] bg-black/5 md:bg-transparent transition-opacity duration-200 w-full h-full cursor-default"
              onClick={handleClose}
              aria-label="Close profile dropdown"
            />

            {/* Dropdown Menu Card */}
            <div
              role="menu"
              className="fixed z-[9999] flex w-[276px] sm:w-[292px] flex-col overflow-hidden rounded-[14px] border border-[#DCE6F7] bg-white shadow-[0_18px_40px_-10px_rgba(1,44,149,0.22),0_4px_12px_rgba(15,23,42,0.08)] animate-in fade-in duration-150"
              style={{
                top: `${coords.top}px`,
                right: `${coords.right}px`,
              }}
            >
              {/* User Info Header */}
              <div className="border-b border-[#E2ECFF] bg-gradient-to-br from-[#F8FAFF] to-[#EEF4FF] px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#1D4ED8]">
                    Recruiter Account
                  </span>
                  {!isManagedPortal && recruiterId && (
                    <span className="inline-flex shrink-0 items-center rounded-md border border-[#BFDBFE] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#012C95] shadow-2xs">
                      ID: {recruiterId}
                    </span>
                  )}
                </div>
                <div className="mt-2.5 flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#003996] to-[#005DF6] text-xs font-bold text-white shadow-xs">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-bold leading-snug text-[#0F172A]">
                      {displayName}
                    </p>
                    <p className="truncate text-[12px] text-slate-500">
                      {displayEmail}
                    </p>
                  </div>
                </div>
              </div>

              {/* Menu Items */}
              <div className="flex flex-col gap-0.5 border-b border-slate-100 p-2">
                {resolvedMenuItems.map((item) =>
                  locked ? (
                    <button
                      key={item.path}
                      type="button"
                      disabled
                      title="Complete your profile setup to unlock"
                      className="flex h-[40px] w-full items-center gap-3 rounded-[9px] bg-slate-50/70 px-3 text-left opacity-60 cursor-not-allowed"
                    >
                      {item.icon && (
                        <img
                          src={item.icon}
                          alt=""
                          className="h-[18px] w-[18px] object-contain shrink-0 grayscale" loading="lazy" decoding="async" width="18" height="18" />
                      )}
                      {item.iconLucide && (
                        <item.iconLucide size={18} className="text-slate-400 shrink-0" />
                      )}
                      <span className="text-[13.5px] text-slate-500 font-medium">
                        {item.label}
                      </span>
                      <Lock
                        size={14}
                        aria-label="Locked"
                        className="ml-auto text-slate-400 shrink-0"
                      />
                    </button>
                  ) : (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={handleClose}
                      className="group flex h-[40px] w-full cursor-pointer items-center gap-3 rounded-[9px] px-3 text-[13.5px] font-medium text-[#1E293B] transition-colors hover:bg-[#EFF6FF] hover:text-[#012C95]"
                    >
                      {item.icon && (
                        <img
                          src={item.icon}
                          alt=""
                          className="h-[18px] w-[18px] object-contain shrink-0" loading="lazy" decoding="async" width="18" height="18" />
                      )}
                      {item.iconLucide && (
                        <item.iconLucide size={18} className="text-slate-500 transition-colors group-hover:text-[#012C95] shrink-0" />
                      )}
                      <span>{item.label}</span>
                    </Link>
                  )
                )}
              </div>

              {/* Logout Button */}
              <div className="p-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    if (onSignOutClick) onSignOutClick();
                  }}
                  className="flex h-[40px] w-full cursor-pointer items-center gap-3 rounded-[9px] px-3 text-[13.5px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                >
                  <LogOut size={18} className="shrink-0 text-[#DC2626]" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
