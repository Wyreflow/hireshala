import React from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  GraduationCap,
  Briefcase,
  Star,
  Headset,
  FileText,
  Settings,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Crown,
  ShieldCheck,
  Copy,
  Check,
  X,
} from "lucide-react";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";

/* --- PURE STYLE HELPERS --- */
function getItemClass(open, isPremiumTheme, isActive) {
  const layoutClass = open
    ? "w-full gap-3 px-2.5 py-2 text-[14px]"
    : "w-11 h-11 mx-auto justify-center px-0";
  let themeClass;

  if (isPremiumTheme) {
    themeClass = isActive
      ? "bg-white/20 text-white font-semibold shadow-xs ring-1 ring-white/20"
      : "text-white/90 font-medium hover:bg-white/10 hover:text-white";
  } else if (isActive && open) {
    themeClass =
      "bg-gradient-to-r from-blue-50 via-blue-50/80 to-indigo-50/50 text-[#003996] font-semibold border-l-[3.5px] border-[#003996] ring-1 ring-blue-200/60 shadow-xs";
  } else if (isActive) {
    themeClass =
      "bg-blue-50 text-[#003996] ring-1 ring-blue-200/80 shadow-xs font-semibold";
  } else {
    themeClass =
      "text-slate-600 font-medium hover:bg-slate-50/90 hover:text-[#003996]";
  }

  return `group flex items-center rounded-xl transition-all duration-150 ${layoutClass} ${themeClass}`;
}

function getIconBoxClass(open, isPremiumTheme, isActive, isPremiumItem = false) {
  const sizeClass = open ? "w-8 h-8 rounded-lg" : "w-8 h-8 rounded-lg";
  if (isPremiumTheme) {
    if (isActive) return `${sizeClass} flex items-center justify-center shrink-0 bg-white/20 text-white transition-colors`;
    return `${sizeClass} flex items-center justify-center shrink-0 bg-white/10 text-white/85 group-hover:bg-white/15 group-hover:text-white transition-colors`;
  }
  if (isPremiumItem) {
    return isActive
      ? `${sizeClass} flex items-center justify-center shrink-0 bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-xs transition-all`
      : `${sizeClass} flex items-center justify-center shrink-0 bg-amber-50 text-amber-600 ring-1 ring-amber-200/70 group-hover:bg-amber-100 transition-all`;
  }
  if (isActive) {
    return `${sizeClass} flex items-center justify-center shrink-0 bg-gradient-to-br from-[#003996] to-[#005DF6] text-white shadow-xs transition-all`;
  }
  return `${sizeClass} flex items-center justify-center shrink-0 bg-slate-100/80 text-slate-500 group-hover:bg-blue-50 group-hover:text-[#003996] transition-all`;
}

function getSubLinkClass(isPremiumTheme, isSubActive) {
  if (isPremiumTheme && isSubActive) return "font-semibold text-[#FACC15] bg-white/15 ring-1 ring-[#FACC15]/30";
  if (isPremiumTheme) return "font-medium text-amber-200/80 bg-transparent hover:bg-white/10 hover:text-[#FACC15]";
  if (isSubActive) return "font-semibold text-[#92400E] bg-amber-100/80 ring-1 ring-amber-300/60";
  return "font-medium text-amber-800/80 bg-transparent hover:bg-amber-100/50 hover:text-[#92400E]";
}

function getGoPremiumBoxClass(open, isGoPremiumOpen) {
  if (!open) return "w-11 h-11 mx-auto items-center justify-center p-0";
  if (isGoPremiumOpen) return "w-full p-2.5";
  return "w-full px-2.5 py-2 justify-center";
}

/* --- MODULAR SUB-COMPONENTS --- */

function SidebarHeader({ open, isPremiumTheme, toggle }) {
  return (
    <div
      className={`hidden h-12 items-center border-b lg:flex ${
        open ? "justify-between px-3.5" : "justify-center"
      } ${isPremiumTheme ? "bg-[#052973] border-[#1B3A8A]" : "bg-slate-50/70 border-slate-200/70"}`}
    >
      {open && (
        <span
          className={`px-1 text-[10.5px] font-bold uppercase tracking-[0.12em] ${
            isPremiumTheme ? "text-white/70" : "text-slate-400"
          }`}
        >
          Navigation
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        className={`cursor-pointer rounded-lg p-1.5 border transition-all ${
          isPremiumTheme
            ? "text-white border-white/15 bg-white/10 hover:bg-white/20"
            : "text-slate-500 border-slate-200/80 bg-white shadow-2xs hover:border-blue-200 hover:bg-blue-50 hover:text-[#003996]"
        }`}
        aria-label={open ? "Collapse Sidebar" : "Expand Sidebar"}
        title={open ? "Collapse sidebar" : "Expand sidebar"}
      >
        {open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
      </button>
    </div>
  );
}

function PremiumProgramSection({
  open,
  isGoPremiumOpen,
  setIsGoPremiumOpen,
  toggle,
  isPremiumTheme,
  handleNavClick,
  pathname,
}) {
  const isInternshipEnrolled = (() => {
    try {
      const isEnrolledFlag = localStorage.getItem("internshipProgramEnrolled") === "true";
      const hasEnrollmentData = Boolean(localStorage.getItem("internshipEnrollment"));
      return isEnrolledFlag || hasEnrollmentData;
    } catch {
      return false;
    }
  })();

  const subLinks = [
    {
      to: isInternshipEnrolled
        ? "/student/go-premium/internship-program/enrolled"
        : "/student/go-premium/internship-program",
      label: "Internship Program",
    },
    { to: "/student/go-premium/corporate-launchpad", label: "Corporate Launchpad" },
  ];

  const handleBtnClick = () => {
    if (open) {
      setIsGoPremiumOpen(!isGoPremiumOpen);
    } else {
      toggle();
    }
  };

  return (
    <div
      className={`flex flex-col rounded-xl border transition-all duration-150 shrink-0 mt-2 ${
        isPremiumTheme
          ? "bg-[#052973] border-[#FACC15]/75 shadow-sm"
          : "bg-gradient-to-br from-amber-50/90 via-yellow-50/50 to-white border-amber-300/80 shadow-xs hover:border-amber-400"
      } ${getGoPremiumBoxClass(open, isGoPremiumOpen)}`}
    >
      <button
        type="button"
        onClick={handleBtnClick}
        title="Premium Program"
        className={`flex items-center bg-transparent border-0 p-0 shadow-none cursor-pointer ${
          open ? "justify-between w-full" : "justify-center w-full h-full"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-yellow-500 text-white shadow-xs flex items-center justify-center shrink-0">
            <Crown size={16} className="fill-white/25" />
          </div>
          {open && (
            <span
              className={`font-bold text-[14px] leading-5 ${
                isPremiumTheme ? "text-[#FACC15]" : "text-[#92400E]"
              }`}
            >
              Premium Program
            </span>
          )}
        </div>
        {open && (
          <ChevronDown
            size={16}
            strokeWidth={2.5}
            className={`shrink-0 transition-transform duration-200 ${
              isPremiumTheme ? "text-[#FACC15]" : "text-amber-700"
            } ${isGoPremiumOpen ? "rotate-180" : ""}`}
          />
        )}
      </button>

      {open && isGoPremiumOpen && (
        <div className="flex flex-col gap-1 mt-2.5 pt-2 border-t border-amber-200/50 w-full">
          {subLinks.map((subLink) => {
            const isSubActive =
              pathname.includes(subLink.to) ||
              (subLink.to.includes("internship-program") &&
                (pathname.includes("internship-program") ||
                pathname.includes(subLink.to) ||
              (subLink.to.includes("corporate-launchpad") &&
                pathname.includes("corporate-launchpad")) ||
                  pathname.includes("/student/internship-enrollment")));

            return (
              <Link
                key={subLink.to}
                to={subLink.to}
                onClick={handleNavClick}
                className={`flex items-center gap-2 w-full px-3 py-1.5 rounded-lg text-[13px] leading-5 transition-all ${getSubLinkClass(
                  isPremiumTheme,
                  isSubActive
                )}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSubActive
                      ? isPremiumTheme
                        ? "bg-[#FACC15]"
                        : "bg-amber-600"
                      : isPremiumTheme
                        ? "bg-amber-200/50"
                        : "bg-amber-400/70"
                  }`}
                />
                {subLink.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* --- MAIN COMPONENT --- */

export default function PostLoginSidebar({ isOpen, onToggle }) {
  const scheduleTimeout = useSafeTimeout();
  const location = useLocation();
  const path = location.pathname;

  const isPremiumProgram =
    path.includes("/go-premium") ||
    path.includes("/internship-enrollment") ||
    path.includes("/internship-program") ||
    path.includes("/student/premium/internship-program") ||
    path.includes("/candidate/premium/internship-program");
    path.includes("/candidate/premium/internship-program") ||
    path.includes("/corporate-launchpad");

  const isPremiumTheme =
    path.includes("/internship-program") ||
    path.includes("/student/premium/internship-program/apply") ||
    path.includes("/candidate/premium/internship-program/apply") ||
    path.includes("corporate-launchpad") ||
    path.includes("/student/internship-enrollment");

  const [disabledModalState, setDisabledModalState] = React.useState({
    isOpen: false,
    programName: '',
    message: ''
  });

  const isPremiumNavPath = (p) =>
    p.includes("/go-premium") ||
    p.includes("/internship-enrollment") ||
    p.includes("/internship-program") ||
    p.includes("/student/premium/internship-program") ||
    p.includes("/candidate/premium/internship-program") ||
    p.includes("/corporate-launchpad");

  const [internalOpen, setInternalOpen] = React.useState(false);
  const [isGoPremiumOpen, setIsGoPremiumOpen] = React.useState(() =>
    isPremiumNavPath(path)
  );

  const toggle = React.useCallback(() => {
    if (onToggle) {
      onToggle();
    } else {
      setInternalOpen((prev) => !prev);
    }
  }, [onToggle]);

  const open = isOpen === undefined ? internalOpen : isOpen;

  React.useEffect(() => {
    const handleCustomToggle = () => toggle();
    window.addEventListener("toggle-sidebar", handleCustomToggle);
    return () => window.removeEventListener("toggle-sidebar", handleCustomToggle);
  }, [toggle]);

  const [prevPath, setPrevPath] = React.useState(path);
  if (path !== prevPath) {
    setPrevPath(path);
    setIsGoPremiumOpen(isPremiumNavPath(path));
  }

  const isDashboardActive = path === "/student/dashboard" || path === "/student" || path === "/student/";
  const isManagedHiring = path.includes("/premium-opportunities");
  const isInternshipsActive =
    !isManagedHiring &&
    !isPremiumProgram &&
    (path.includes("/internships") ||
      (path.includes("/internship") && !path.includes("/internship-program")));
  const isJobsActive = !isManagedHiring && (path.includes("/job-openings") || (path.includes("/job") && !path.includes("/internship")));
  const isCareerGuidanceActive = path.includes("/career-support") || path.includes("/career-guidance");
  const isApplicationsActive = path.includes("/applications");
  const isSettingsActive = path.includes("/settings");
  const [copiedId, setCopiedId] = React.useState(false);
  const { profile, isLoading: isProfileLoading } = useCandidateProfile();
  const studentId = profile.studentId;

  const handleCopyId = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (studentId) {
      void navigator.clipboard.writeText(studentId);
      setCopiedId(true);
      scheduleTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleNavClick = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024 && open) {
      toggle();
    }
  };

  const navItems = [
    {
      to: "/student/dashboard",
      label: "Dashboard",
      Icon: LayoutDashboard,
      isActive: isDashboardActive,
    },
    {
      to: "/student/opportunities/internships",
      label: "Internships",
      Icon: GraduationCap,
      isActive: isInternshipsActive,
    },
    {
      to: "/student/opportunities/job-openings",
      label: "Job Openings",
      Icon: Briefcase,
      isActive: isJobsActive,
    },
    {
      to: "/student/premium-opportunities",
      label: "Premium Opportunities",
      Icon: Star,
      isActive: isManagedHiring,
      isPremium: true,
      badge: "PRO",
    },
    {
      to: "/student/career-support",
      label: "Career Support",
      Icon: Headset,
      isActive: isCareerGuidanceActive,
    },
    {
      to: "/student/applications",
      label: "Applications",
      Icon: FileText,
      isActive: isApplicationsActive,
    },
  ];

  const asideClass = `fixed lg:static top-0 left-0 h-screen lg:h-full overflow-y-auto no-scrollbar ${isPremiumTheme ? "bg-[#06328A] border-[#1B3A8A]" : "bg-white border-slate-200/80"
    } flex flex-col justify-between z-50 lg:z-40 shrink-0 border-r transition-all duration-300 ${open
      ? "translate-x-0 w-[280px] max-w-[85vw] sm:w-[304px] shadow-2xl"
      : "-translate-x-full lg:translate-x-0 w-0 lg:w-[80px] opacity-0 lg:opacity-100 pointer-events-none lg:pointer-events-auto"
    }`;

  return (
    <>
      {open && (
        <div
          role="presentation"
          onClick={toggle}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] z-40 lg:hidden transition-opacity duration-300"
          aria-hidden="true"
        />
      )}

      <aside className={asideClass}>
        <div className="w-full">
          {open && (
            <div
              className={`px-4 py-3 flex lg:hidden items-center justify-between border-b ${
                isPremiumTheme ? "border-[#1B3A8A] bg-[#06328A]" : "border-slate-100 bg-white"
              }`}
            >
              <span
                className={`text-xs font-bold uppercase tracking-wider ${
                  isPremiumTheme ? "text-white/75" : "text-slate-500"
                }`}
              >
                Menu
              </span>
              <button
                type="button"
                onClick={toggle}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  isPremiumTheme
                    ? "text-white/80 hover:text-white hover:bg-white/10"
                    : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                }`}
                aria-label="Close navigation menu"
              >
                <X size={18} />
              </button>
            </div>
          )}
          <SidebarHeader open={open} isPremiumTheme={isPremiumTheme} toggle={toggle} />

          <nav className={`flex flex-col gap-1.5 py-3.5 ${open ? "w-full px-2.5" : "w-full items-center px-1.5"}`}>
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={handleNavClick}
                title={item.label}
                className={getItemClass(open, isPremiumTheme, item.isActive)}
              >
                <span className={getIconBoxClass(open, isPremiumTheme, item.isActive, item.isPremium)}>
                  <item.Icon size={17} strokeWidth={2.1} />
                </span>
                {open && (
                  <div className="flex items-center justify-between flex-1 min-w-0 gap-2">
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-amber-500 to-yellow-500 text-white shadow-xs shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            ))}

            <PremiumProgramSection
              open={open}
              isGoPremiumOpen={isGoPremiumOpen}
              setIsGoPremiumOpen={setIsGoPremiumOpen}
              toggle={toggle}
              isPremiumTheme={isPremiumTheme}
              handleNavClick={handleNavClick}
              pathname={path}
            />
          </nav>
        </div>

        <div
          className={`mt-auto flex flex-col gap-2 border-t ${
            isPremiumTheme ? "border-[#1B3A8A]" : "border-slate-200/70"
          } ${open ? "p-3" : "p-2 items-center"}`}
        >
          <Link
            to="/student/settings"
            onClick={handleNavClick}
            title="Settings"
            className={getItemClass(open, isPremiumTheme, isSettingsActive)}
          >
            <span className={getIconBoxClass(open, isPremiumTheme, isSettingsActive)}>
              <Settings size={17} strokeWidth={2.1} />
            </span>
            {open && <span className="flex-1 truncate">Settings</span>}
          </Link>

          {open ? (
            <div
              className={`mt-1 px-3 py-2.5 rounded-xl border flex items-center justify-between text-xs transition-all shadow-2xs ${
                isPremiumTheme
                  ? "bg-white/10 border-white/15 text-white hover:border-white/30"
                  : "bg-gradient-to-br from-slate-50 via-blue-50/60 to-indigo-50/50 border-blue-200/70 hover:border-blue-300"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${
                    isPremiumTheme
                      ? "bg-white/20 text-white"
                      : "bg-gradient-to-br from-[#003996] to-[#005DF6] text-white"
                  }`}
                >
                  <ShieldCheck size={15} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span
                    className={`text-[9.5px] font-bold uppercase tracking-wider leading-none ${
                      isPremiumTheme ? "text-white/70" : "text-slate-400"
                    }`}
                  >
                    Student ID
                  </span>
                  <span
                    className={`font-mono font-bold text-xs truncate mt-1 ${
                      isPremiumTheme ? "text-white" : "text-[#003996]"
                    }`}
                  >
                    {isProfileLoading ? "Loading..." : studentId || "Unavailable"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyId}
                disabled={isProfileLoading || !studentId}
                className={`p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 ${
                  isPremiumTheme
                    ? "bg-white/10 border-white/15 text-white/80 hover:text-white hover:bg-white/20"
                    : "bg-white/90 border-slate-200/80 text-slate-400 hover:text-[#003996] hover:border-blue-200"
                }`}
                title={isProfileLoading ? "Loading Student ID" : "Copy Student ID"}
              >
                {copiedId ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleCopyId}
              disabled={isProfileLoading || !studentId}
              title={
                isProfileLoading
                  ? "Loading Student ID"
                  : `Student ID: ${studentId || "Unavailable"}`
              }
              className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                isPremiumTheme
                  ? "bg-white/10 text-white border-white/20 hover:bg-white/20"
                  : "bg-blue-50 text-[#003996] border-blue-200/70 hover:bg-blue-100"
              }`}
            >
              {copiedId ? <Check size={16} className="text-emerald-500" /> : <ShieldCheck size={18} />}
            </button>
          )}
        </div>
      </aside>

      <ProgramDisabledModal
        isOpen={disabledModalState.isOpen}
        onClose={() =>
          setDisabledModalState((prev) => ({ ...prev, isOpen: false }))
        }
        programName={disabledModalState.programName}
        message={disabledModalState.message}
      />
    </>
  );
}