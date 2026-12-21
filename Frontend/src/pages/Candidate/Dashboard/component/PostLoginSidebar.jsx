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
    ? "w-full gap-3 px-3.5 py-3 text-[14px] sm:text-[15px]"
    : "w-11 h-11 mx-auto justify-center px-0";
  let themeClass;

  if (isPremiumTheme) {
    themeClass = isActive
      ? "bg-white/20 text-white font-semibold"
      : "text-white font-medium hover:bg-white/10";
  } else if (isActive && open) {
    themeClass =
      "bg-gradient-to-r from-blue-50 to-indigo-50/40 text-[#003996] font-semibold border-l-[3.5px] border-[#003996] shadow-2xs";
  } else if (isActive) {
    themeClass =
      "bg-blue-50 text-[#003996] ring-1 ring-blue-200/70 shadow-2xs font-semibold";
  } else {
    themeClass = "text-slate-600 font-medium hover:bg-slate-50 hover:text-[#003996]";
  }

  return `group flex items-center rounded-xl transition-all duration-150 ${layoutClass} ${themeClass}`;
}

function getIconClass(isPremiumTheme, isActive) {
  if (isPremiumTheme) return "text-white shrink-0";
  if (isActive) return "text-[#003996] shrink-0";
  return "text-slate-400 shrink-0";
}

function getSubLinkClass(isPremiumTheme, isSubActive) {
  if (isPremiumTheme && isSubActive) return "font-semibold text-[#FACC15] bg-[#FACC15]/15 md:bg-[#FACC15]/20";
  if (isPremiumTheme) return "font-medium text-[#A87A1A] bg-transparent hover:text-[#CA8A04]";
  if (isSubActive) return "font-semibold text-[#CA8A04] bg-transparent md:bg-[#FEF7E6]";
  return "font-medium text-[#CA8A04B8] bg-transparent md:hover:bg-[#FEF7E6] hover:text-[#CA8A04]";
}

function getGoPremiumBoxClass(open, isGoPremiumOpen) {
  if (!open) return "w-[48px] h-[48px] items-center justify-center";
  if (isGoPremiumOpen) return "w-full px-4 py-3";
  return "w-full h-[48px] px-4 justify-center";
}

/* --- MODULAR SUB-COMPONENTS --- */

function SidebarHeader({ open, isPremiumTheme, toggle }) {
  return (
    <div
      className={`hidden h-12 items-center border-b border-slate-100/80 md:flex ${
        open ? "justify-between px-4" : "justify-center"
      } ${isPremiumTheme ? "bg-[#06328A]" : "bg-white"}`}
    >
      {open && (
        <span
          className={`px-2 text-[11px] font-bold uppercase tracking-wider ${
            isPremiumTheme ? "text-white/70" : "text-slate-400"
          }`}
        >
          Navigation
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
          isPremiumTheme
            ? "text-white hover:bg-white/10"
            : "text-slate-400 hover:bg-blue-50 hover:text-[#003996]"
        }`}
        aria-label={open ? "Collapse Sidebar" : "Expand Sidebar"}
        title={open ? "Collapse sidebar" : "Expand sidebar"}
      >
        {open ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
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
      style={{
        border: "2px solid #FACC15",
        borderRadius: "16px",
        backgroundColor: isPremiumTheme ? "#06328A" : "#FFFFFF",
      }}
      className={`flex flex-col transition-all shrink-0 mt-2 ${getGoPremiumBoxClass(open, isGoPremiumOpen)}`}
    >
      <button
        type="button"
        onClick={handleBtnClick}
        title="Premium Program"
        className={`flex items-center bg-transparent border-0 p-0 shadow-none cursor-pointer ${open ? "justify-between w-full h-[24px]" : "justify-center"
          }`}
      >
        <div className="flex items-center gap-3">
          <Crown
            size={20}
            className="fill-[#FACC15] text-[#CA8A04] shrink-0 !w-[20px] !h-[20px]"
          />
          {open && (
            <span className="font-semibold text-[16px] leading-[24px] text-[#CA8A04]">
              Premium Program
            </span>
          )}
        </div>
        {open && (
          <ChevronDown
            size={16}
            strokeWidth={3}
            className={`text-[#CA8A04] shrink-0 !w-[16px] !h-[16px] transition-transform duration-200 ${isGoPremiumOpen ? "rotate-180" : ""
              }`}
          />
        )}
      </button>

      {open && isGoPremiumOpen && (
        <div className="flex flex-col mt-3 w-full">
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
                className={`flex items-center w-full pl-[30px] pr-2 py-1.5 rounded-full text-[14px] leading-[20px] transition-colors ${getSubLinkClass(
                  isPremiumTheme,
                  isSubActive
                )}`}
              >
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

  const [internalOpen, setInternalOpen] = React.useState(false);
  const [isGoPremiumOpen, setIsGoPremiumOpen] = React.useState(false);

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

  React.useEffect(() => {
    const isPrem =
      path.includes("/go-premium") ||
      path.includes("/internship-enrollment") ||
      path.includes("/internship-program") ||
      path.includes("/student/premium/internship-program") ||
      path.includes("/candidate/premium/internship-program");
      path.includes("/candidate/premium/internship-program") ||
      path.includes("/corporate-launchpad");
    if (isPrem) {
      setIsGoPremiumOpen(true);
    } else {
      setIsGoPremiumOpen(false);
    }
  }, [path]);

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
    if (typeof window !== "undefined" && window.innerWidth < 768 && open) {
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
              className={`px-4 py-3 flex md:hidden items-center justify-between border-b ${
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

          <nav className={`flex flex-col gap-1.5 py-4 ${open ? "w-full px-2.5" : "w-full items-center"}`}>
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={handleNavClick}
                title={item.label}
                className={getItemClass(open, isPremiumTheme, item.isActive)}
              >
                <item.Icon size={20} className={getIconClass(isPremiumTheme, item.isActive)} />
                {open && (
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <span className="h-[24px] flex items-center truncate">{item.label}</span>
                    {item.badge && (
                      <span className="ml-[1px] px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-400 to-yellow-500 text-white shadow-xs shrink-0">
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

        <div className={`mt-auto flex flex-col gap-2 border-t border-slate-100 ${open ? "p-3.5" : "p-2 items-center"}`}>
          <Link
            to="/student/settings"
            onClick={handleNavClick}
            title="Settings"
            className={`group flex items-center rounded-xl text-[14px] font-medium transition-all duration-150 ${
              open
                ? "w-full gap-3 px-3.5 py-2.5"
                : "h-11 w-11 justify-center px-0"
            } ${
              isSettingsActive
                ? open
                  ? "bg-gradient-to-r from-blue-50 to-indigo-50/40 text-[#003996] font-semibold border-l-[3.5px] border-[#003996]"
                  : "bg-blue-50 text-[#003996] ring-1 ring-blue-200/70 shadow-2xs font-semibold"
                : "text-slate-600 hover:bg-slate-50 hover:text-[#003996]"
            }`}
          >
            <Settings size={20} className={getIconClass(isPremiumTheme, isSettingsActive)} />
            {open && <span className="flex-1 truncate">Settings</span>}
          </Link>

          {open ? (
            <div className="mt-2.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50/40 border border-blue-200/70 flex items-center justify-between text-xs transition-all hover:border-blue-300 shadow-2xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck size={13} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider leading-none">
                    Student ID
                  </span>
                  <span className="font-mono font-bold text-xs text-[#003996] truncate mt-0.5">
                    {isProfileLoading ? "Loading..." : studentId || "Unavailable"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyId}
                disabled={isProfileLoading || !studentId}
                className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-white transition-all cursor-pointer shrink-0"
                title={isProfileLoading ? "Loading Student ID" : "Copy Student ID"}
              >
                {copiedId ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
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
              className="w-10 h-10 rounded-xl bg-blue-50 text-[#003996] flex items-center justify-center border border-blue-200/70 hover:bg-blue-100 transition-colors cursor-pointer"
            >
              {copiedId ? <Check size={16} className="text-emerald-600" /> : <ShieldCheck size={18} />}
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