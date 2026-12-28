import { useState, useEffect, useReducer } from 'react';
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  List,
  Star,
  Sparkles,
  ChevronRight,
  Check,
  CheckCircle2,
  HelpCircle,
  Tag,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Copy,
  Settings,
  X,
  Lock,
} from 'lucide-react';
import usePostingQuota from '../../../hooks/usePostingQuota';
import { tokenStorage } from '../../../utils/helper/tokenStorage';
import { isManagedHiringPortalPath } from '../../../utils/helper/recruiterBasePath';

function getNavItemClass(isCollapsed, isActive) {
  const layout = isCollapsed
    ? 'justify-center w-11 h-11 mx-auto px-0'
    : 'w-full gap-3 px-2.5 py-2 text-[14px]';
  const state = isActive
    ? isCollapsed
      ? 'bg-blue-50 text-[#003996] ring-1 ring-blue-200/80 shadow-xs font-semibold'
      : 'bg-gradient-to-r from-blue-50 via-blue-50/80 to-indigo-50/50 text-[#003996] font-semibold border-l-[3.5px] border-[#003996] ring-1 ring-blue-200/60 shadow-xs'
    : 'text-slate-600 font-medium hover:bg-slate-50/90 hover:text-[#003996]';
  return `group flex items-center rounded-xl transition-all duration-150 ${layout} ${state}`;
}

function getIconBoxClass(isActive) {
  return `w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-all ${
    isActive
      ? 'bg-gradient-to-br from-[#003996] to-[#005DF6] text-white shadow-xs'
      : 'bg-slate-100/80 text-slate-500 group-hover:bg-blue-50 group-hover:text-[#003996]'
  }`;
}

const RecruiterSidebarFooter = ({ isCollapsed, closeSidebar, isApprovalLocked = false }) => {
  const scheduleTimeout = useSafeTimeout();
  const navigate = useNavigate();
  const quota = usePostingQuota();
  const [copiedId, setCopiedId] = useState(false);
  const recruiterId = tokenStorage.getRecruiterUniqueId();

  const handleCopyId = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (recruiterId) {
      void navigator.clipboard.writeText(recruiterId);
      setCopiedId(true);
      scheduleTimeout(() => setCopiedId(false), 2000);
    }
  };

  return (
    <div className={`mt-auto flex flex-col gap-2 border-t border-slate-200/70 ${isCollapsed ? 'p-2' : 'p-3'}`}>
      {/* Monthly Plan Card (Full or Mini when collapsed) */}
      {isCollapsed ? (
        <button
          type="button"
          disabled={isApprovalLocked}
          onClick={() => {
            if (isApprovalLocked) return;
            if (closeSidebar) closeSidebar();
            navigate('/recruiter/post-job');
          }}
          className={`w-11 h-11 mx-auto rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50/70 border border-blue-200/80 flex items-center justify-center text-[#003996] transition-all relative group shadow-xs ${
            isApprovalLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-blue-100/60 cursor-pointer'
          }`}
          title={
            isApprovalLocked
              ? 'Available after admin approval'
              : `Post Opportunity (${quota.remaining} posts left this month)`
          }
        >
          <Sparkles size={18} className="text-[#005DF6] group-hover:scale-110 transition-transform" />
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-emerald-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
            {quota.remaining}
          </span>
        </button>
      ) : (
        <div className="bg-gradient-to-br from-slate-50 via-blue-50/50 to-indigo-50/40 border border-blue-200/70 rounded-xl p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#003996] to-[#005DF6] text-white flex items-center justify-center shadow-xs shrink-0">
                <Sparkles size={13} />
              </span>
              <span>
                {quota.loading
                  ? "Plan"
                  : quota.planType === "Custom"
                  ? "Custom Plan"
                  : "Free Plan"}
              </span>
            </div>
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/70">
              {quota.remaining} left
            </span>
          </div>

          <p className="text-[11px] text-slate-500 font-medium mb-2">
            {quota.used} of {quota.total} posts used this month
          </p>

          {/* Mini Progress */}
          <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden mb-3">
            <div
              className="h-full bg-gradient-to-r from-[#003996] via-[#005DF6] to-indigo-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (quota.used / quota.total) * 100)}%` }}
            />
          </div>

          <button
            type="button"
            disabled={isApprovalLocked}
            onClick={() => {
              if (isApprovalLocked) return;
              if (closeSidebar) closeSidebar();
              navigate('/recruiter/post-job');
            }}
            title={isApprovalLocked ? 'Available after admin approval' : undefined}
            className={`w-full text-center text-[12px] font-bold py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-xs ${
              isApprovalLocked
                ? 'bg-slate-100 text-slate-400 border border-slate-200 opacity-60 cursor-not-allowed'
                : 'bg-gradient-to-r from-[#003996] to-[#005DF6] text-white hover:opacity-95 cursor-pointer'
            }`}
          >
            <span>Post Opportunity</span>
            {isApprovalLocked ? <Lock size={12} /> : <ChevronRight size={14} />}
          </button>
        </div>
      )}

      {/* Pricing Link */}
      <NavLink
        to="/recruiter/pricing"
        title={isCollapsed ? 'Pricing' : undefined}
        onClick={() => { if (closeSidebar) closeSidebar(); }}
        className={({ isActive }) => getNavItemClass(isCollapsed, isActive)}
      >
        {({ isActive }) => (
          <>
            <span className={getIconBoxClass(isActive)}>
              <Tag size={17} strokeWidth={2.1} />
            </span>
            {!isCollapsed && <span className="flex-1 truncate">Pricing</span>}
          </>
        )}
      </NavLink>

      {/* Help & Support Link */}
      <NavLink
        to="/recruiter/help-support"
        title={isCollapsed ? 'Help & Support' : undefined}
        onClick={() => {
          if (closeSidebar) closeSidebar();
        }}
        className={({ isActive }) => getNavItemClass(isCollapsed, isActive)}
      >
        {({ isActive }) => (
          <>
            <span className={getIconBoxClass(isActive)}>
              <HelpCircle size={17} strokeWidth={2.1} />
            </span>
            {!isCollapsed && <span className="flex-1 truncate">Help & Support</span>}
          </>
        )}
      </NavLink>

      {/* Settings Link */}
      <NavLink
        to="/recruiter/settings"
        title={isCollapsed ? 'Settings' : undefined}
        onClick={() => { if (closeSidebar) closeSidebar(); }}
        className={({ isActive }) => getNavItemClass(isCollapsed, isActive)}
      >
        {({ isActive }) => (
          <>
            <span className={getIconBoxClass(isActive)}>
              <Settings size={17} strokeWidth={2.1} />
            </span>
            {!isCollapsed && <span className="flex-1 truncate">Settings</span>}
          </>
        )}
      </NavLink>

      {/* Recruiter Self ID Badge */}
      {!isCollapsed ? (
        <div className="mt-1 px-3 py-2.5 rounded-xl bg-gradient-to-br from-slate-50 via-blue-50/60 to-indigo-50/50 border border-blue-200/70 flex items-center justify-between text-xs transition-all hover:border-blue-300 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#003996] to-[#005DF6] text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck size={15} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider leading-none">
                Recruiter ID
              </span>
              <span className="font-mono font-bold text-xs text-[#003996] truncate mt-1">
                {recruiterId}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyId}
            className="p-1.5 rounded-lg bg-white/90 border border-slate-200/80 text-slate-400 hover:text-[#003996] hover:border-blue-200 transition-all cursor-pointer shrink-0"
            title="Copy Recruiter ID"
          >
            {copiedId ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleCopyId}
          title={`Recruiter ID: ${recruiterId} (Click to copy)`}
          className="mt-1 w-11 h-11 mx-auto rounded-xl bg-blue-50 text-[#003996] flex items-center justify-center border border-blue-200/70 hover:bg-blue-100 transition-colors cursor-pointer"
        >
          {copiedId ? <Check size={16} className="text-emerald-600" /> : <ShieldCheck size={18} />}
        </button>
      )}
    </div>
  );
};

const RecruiterSidebar = ({
  closeSidebar,
  isCollapsed = false,
  onToggleCollapse,
  isManagedHiring,
}) => {
  const location = useLocation();
  const isManagedPortal = isManagedHiring ?? isManagedHiringPortalPath(location.pathname);
  const basePath = isManagedPortal
    ? location.pathname.startsWith('/premium-hr-recruiter')
      ? '/premium-hr-recruiter'
      : '/recruiter-manage-hiring'
    : '/recruiter';
  const headerLabel = isManagedPortal ? 'Premium-HR-Recruiter' : 'Navigation';

  const [, forceAuthSync] = useReducer((count) => count + 1, 0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return undefined;
    }
    window.addEventListener('hireshala:auth-verified', forceAuthSync);
    window.addEventListener('hireshala:auth-set', forceAuthSync);
    return () => {
      window.removeEventListener('hireshala:auth-verified', forceAuthSync);
      window.removeEventListener('hireshala:auth-set', forceAuthSync);
    };
  }, []);

  const verifiedUser = isManagedPortal ? null : tokenStorage.getVerifiedUser?.();
  const rawAccountStatus = verifiedUser?.accountStatus
    ? String(verifiedUser.accountStatus).toLowerCase()
    : null;
  const isApprovalLocked = !isManagedPortal && rawAccountStatus === 'rejected';

  const menuItems = [
    { name: 'Dashboard', path: `${basePath}/dashboard`, icon: LayoutDashboard, locked: false },
    { name: 'Jobs & Internships', path: `${basePath}/jobs`, icon: Briefcase, locked: isApprovalLocked },
    ...(isManagedPortal
      ? [{ name: 'Applications', path: `${basePath}/applications`, icon: List, locked: false }]
      : []),
    { name: 'Shortlisted', path: `${basePath}/shortlisted`, icon: Star, locked: isApprovalLocked },
    { name: 'Selected', path: `${basePath}/selected`, icon: CheckCircle2, locked: isApprovalLocked },
  ];

  const checkIsActive = (itemPath) => {
    if (itemPath === `${basePath}/shortlisted`) {
      return (
        location.pathname === `${basePath}/shortlisted` ||
        location.pathname === `${basePath}/candidates`
      );
    }
    if (itemPath === `${basePath}/jobs`) {
      return (
        location.pathname === `${basePath}/jobs` ||
        location.pathname.startsWith(`${basePath}/jobs/`) ||
        location.pathname === `${basePath}/internships` ||
        location.pathname.startsWith(`${basePath}/internships/`)
      );
    }
    return location.pathname === itemPath;
  };

  return (
    <div
      className={`h-full bg-white border-r border-slate-200/80 overflow-y-auto overflow-x-hidden shrink-0 flex flex-col justify-between transition-all duration-300 ease-in-out ${
        isCollapsed ? 'w-[74px]' : 'w-full md:w-[280px] lg:w-[304px]'
      }`}
    >
      {/* Top Section */}
      <div>
        {/* Mobile Drawer Header */}
        {closeSidebar && (
          <div className="px-4 py-3 flex md:hidden items-center justify-between border-b border-slate-100">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {headerLabel}
            </span>
            <button
              type="button"
              onClick={closeSidebar}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              aria-label={isManagedPortal ? 'Close sidebar menu' : 'Close navigation menu'}
            >
              <X size={18} />
            </button>
          </div>
        )}
        {/* Toggle Collapse Button Header (Desktop only) */}
        {onToggleCollapse && (
          <div
            className={`h-12 px-3.5 hidden md:flex items-center bg-slate-50/70 border-b border-slate-200/70 ${
              isCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            {!isCollapsed && (
              <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-[0.12em] px-1">
                {headerLabel}
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg border border-slate-200/80 bg-white shadow-2xs text-slate-500 hover:text-[#003996] hover:border-blue-200 hover:bg-blue-50 transition-all cursor-pointer"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className={`py-3.5 ${isCollapsed ? 'px-1.5' : 'px-2.5'} flex flex-col gap-1.5`}>
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = checkIsActive(item.path);
            if (item.locked) {
              return (
                <div
                  key={item.name}
                  title="Available after admin approval"
                  aria-disabled="true"
                  className={`
                    group flex items-center rounded-xl font-medium opacity-55 cursor-not-allowed select-none text-slate-400
                    ${
                      isCollapsed
                        ? 'justify-center w-11 h-11 mx-auto px-0'
                        : 'w-full gap-3 px-2.5 py-2 text-[14px]'
                    }
                  `}
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                    <Icon size={17} strokeWidth={2.1} />
                  </span>
                  {!isCollapsed && (
                    <>
                      <span className="flex-1 truncate">{item.name}</span>
                      <Lock size={14} className="shrink-0 text-slate-400" />
                    </>
                  )}
                </div>
              );
            }
            return (
              <NavLink
                key={item.name}
                to={item.path}
                title={isCollapsed ? item.name : undefined}
                onClick={() => {
                  if (closeSidebar) closeSidebar();
                }}
                className={getNavItemClass(isCollapsed, isActive)}
              >
                <span className={getIconBoxClass(isActive)}>
                  <Icon size={17} strokeWidth={2.1} />
                </span>
                {!isCollapsed && <span className="flex-1 truncate">{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Section: Quota Widget + Pricing + Help & Support (Standard Recruiter Portal only) */}
      {!isManagedPortal && (
        <RecruiterSidebarFooter
          isCollapsed={isCollapsed}
          closeSidebar={closeSidebar}
          isApprovalLocked={isApprovalLocked}
        />
      )}
    </div>
  );
};

export default RecruiterSidebar;
