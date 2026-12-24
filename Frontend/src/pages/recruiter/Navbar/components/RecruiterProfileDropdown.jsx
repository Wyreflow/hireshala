import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, LogOut, Tag, Settings, Lock } from "lucide-react";

import profileImg from "../../../../assets/images/male avatar.svg";
import iconPeople2 from "../../../../assets/icons/Icon_people2.svg";
import UserAvatar from "./UserAvatar";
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
        className="relative z-10 flex items-center justify-between gap-3 px-3 h-[42px] md:h-[48px] md:min-w-[170px] md:max-w-[220px] border border-[#CBD5E1] rounded-full md:rounded-[22px] bg-[#EEF4FF] hover:bg-[#E4EDFF] transition-all duration-200 cursor-pointer shadow-sm active:scale-[0.98]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar
            src={profileImg}
            name={displayName}
            className="w-8 h-8 md:w-[34px] md:h-[34px] rounded-full object-cover shrink-0 ring-2 ring-white/90 shadow-2xs"
          />
          <div className="hidden md:flex flex-col text-left min-w-0 justify-center">
            <span className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight tracking-tight">
              {displayName}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              {isManagedPortal ? (
                <span className="text-[11px] font-medium text-slate-600 leading-tight">
                  Recruiter
                </span>
              ) : (
                <span className="text-[10px] font-medium text-slate-500 font-mono leading-tight">
                  {recruiterId}
                </span>
              )}
            </div>
          </div>
        </div>
        <ChevronDown
          size={16}
          className={`text-slate-600 transition-transform duration-200 shrink-0 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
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
              className="fixed z-[9999] w-72 bg-white border border-[#C4C6D3] rounded-xl shadow-lg overflow-hidden flex flex-col justify-between animate-in fade-in duration-150"
              style={{
                top: `${coords.top}px`,
                right: `${coords.right}px`,
              }}
            >
              {/* User Info Header */}
              <div className="bg-[#EEF4FF] p-4 border-b border-[#C4C6D3] flex flex-col justify-center shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-base font-bold text-[#121C28] truncate leading-tight">
                    {displayName}
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-[#012C95]">
                    Recruiter
                  </span>
                </div>
                <p className="text-sm font-normal text-[#434653] truncate mt-1">
                  {displayEmail}
                </p>
                {!isManagedPortal && (
                  <div className="mt-2.5 pt-2 border-t border-blue-200/60 flex items-center justify-between text-xs">
                    <span className="text-[#64748B] font-medium text-[11px]">Recruiter ID:</span>
                    <span className="font-semibold text-[#005DF6] font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-blue-200">
                      {recruiterId}
                    </span>
                  </div>
                )}
              </div>

              {/* Menu Items */}
              <div className="p-2 flex flex-col gap-1">
                {resolvedMenuItems.map((item) =>
                  locked ? (
                    <button
                      key={item.path}
                      type="button"
                      disabled
                      title="Complete your profile setup to unlock"
                      className="flex items-center gap-3.5 w-full px-4 py-2.5 rounded-lg bg-slate-50/70 opacity-60 cursor-not-allowed text-left"
                    >
                      {item.icon && (
                        <img
                          src={item.icon}
                          alt=""
                          className="w-4 h-4 object-contain shrink-0 grayscale" loading="lazy" decoding="async" width="16" height="16" />
                      )}
                      {item.iconLucide && (
                        <item.iconLucide size={16} className="text-slate-400 shrink-0" />
                      )}
                      <span className="text-sm text-slate-500 font-normal">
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
                      className="group flex items-center gap-3.5 w-full px-4 py-2.5 rounded-lg hover:bg-[#EEF4FF] transition-all duration-200"
                    >
                      {item.icon && (
                        <img
                          src={item.icon}
                          alt=""
                          className="w-4 h-4 object-contain shrink-0" loading="lazy" decoding="async" width="16" height="16" />
                      )}
                      {item.iconLucide && (
                        <item.iconLucide size={16} className="text-[#003996] shrink-0" />
                      )}
                      <span className="text-sm text-[#121C28] font-normal group-hover:font-semibold transition-all">
                        {item.label}
                      </span>
                    </Link>
                  )
                )}
              </div>

              {/* Logout Button */}
              <div className="p-2 border-t border-[#C4C6D3] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    if (onSignOutClick) onSignOutClick();
                  }}
                  className="flex items-center gap-3.5 w-full px-4 py-2.5 rounded-lg hover:bg-[#FDECEC] transition-all duration-200 text-[#BA1A1A] cursor-pointer"
                >
                  <LogOut size={18} className="shrink-0 text-[#BA1A1A]" />
                  <span className="text-sm font-semibold">Sign Out</span>
                </button>
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
