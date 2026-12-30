import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import SuspenseOutlet from '../../components/Common_ui/SuspenseOutlet';
import RouteErrorBoundary from '../../components/Common_ui/RouteErrorBoundary';
import {
  Menu,
  ChevronDown,
  LogOut,
  LayoutDashboard,
  Users2,
  Trophy,
  Target,
  UserCheck,
  X,
  Bell,
  CheckCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import ManagedHiringSidebar from '../../components/layout/Sidebar/ManagedHiringSidebar';
import {
  getManagerNotifications,
  getManagerUnreadNotificationCount,
  markManagerNotificationAsRead,
  markAllManagerNotificationsAsRead,
} from '../../services/admin/managerManagementService';
import UserAvatar from '../../components/Common_ui/Avatar/UserAvatar';
import { clearAuthStorage } from '../../utils/helper/storageHelper';
import { tokenStorage } from '../../utils/helper/tokenStorage';
import API from '../../utils/api';
import { stopTokenExpirationWatcher } from '../../utils/session/tokenExpirationHandler';
import hireshalaLogo from '../../assets/webp/hireshala_logo.webp';
import bellIcon from '../../assets/icons/bell.svg';
import profileImg from '../../assets/images/male avatar.svg';

const formatNotificationTime = (timestamp) => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return 'Just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`;

  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const mapNotificationItem = (raw) => ({
  id: raw?._id || raw?.id,
  title: raw?.title || 'Notification',
  desc: raw?.message || raw?.desc || '',
  time: formatNotificationTime(raw?.createdAt),
  unread: typeof raw?.isRead === 'boolean' ? !raw.isRead : Boolean(raw?.unread),
  type: raw?.type || '',
  metadata: raw?.metadata && typeof raw.metadata === 'object' ? raw.metadata : {},
});

const extractValidNotifications = (listData) => {
  const rawItems = Array.isArray(listData?.notifications) ? listData.notifications : [];
  return rawItems.map(mapNotificationItem).filter((item) => Boolean(item.id));
};

const resolveNotificationTargetPath = (item) => {
  const metadata = item?.metadata || {};
  const opportunityId =
    metadata.opportunityId || metadata.jobId || metadata.internshipId;
  if (!opportunityId) {
    return null;
  }

  const normalizedType = String(metadata.opportunityType || '').toUpperCase();
  const isInternship =
    normalizedType === 'INTERNSHIP' ||
    (!normalizedType && Boolean(metadata.internshipId));
  const segment = isInternship ? 'internship' : 'job';

  return `/premium-job-manager/opportunities/${segment}/${encodeURIComponent(String(opportunityId))}`;
};

const getStoredManager = () => {
  try {
    const raw = localStorage.getItem('user');
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

/**
 * Premium Job Manager Portal Layout
 */
export default function ManagedHiringPortalLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('dashboard-overview');
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);

  const mainRef = useRef(null);
  const dropdownRef = useRef(null);

  const storedUser = getStoredManager();
  const managerName =
    storedUser?.fullName ||
    storedUser?.name ||
    storedUser?.email?.split('@')[0] ||
    'Job Manager';
  const managerEmail = storedUser?.email || '';
  const managerId = storedUser?.managerID || storedUser?.id || '';

  const loadNotifications = useCallback(async () => {
    setIsLoadingNotifications(true);
    try {
      const [listData, latestUnreadCount] = await Promise.all([
        getManagerNotifications({ page: 1, limit: 20 }),
        getManagerUnreadNotificationCount(),
      ]);
      setNotifications(extractValidNotifications(listData));
      if (Number.isFinite(latestUnreadCount)) {
        setUnreadCount(Math.max(0, latestUnreadCount));
      }
    } catch {
      // Errors are logged by service helpers; keep existing UI state intact
    } finally {
      setIsLoadingNotifications(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getManagerNotifications({ page: 1, limit: 20 }),
      getManagerUnreadNotificationCount(),
    ])
      .then(([listData, latestUnreadCount]) => {
        if (!active) return;
        setNotifications(extractValidNotifications(listData));
        if (Number.isFinite(latestUnreadCount)) {
          setUnreadCount(Math.max(0, latestUnreadCount));
        }
      })
      .catch(() => {
        // Errors are logged by service helpers; keep existing UI state intact
      });
    return () => {
      active = false;
    };
  }, []);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Scroll spy inside mainRef container to highlight active section in sidebar
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;

    const sectionIds = [
      'dashboard-overview',
      'monthly-hr-performance',
      'individual-hr-performance',
      'needs-attention',
      'hr-leaderboard',
      'target-setting-history',
    ];

    const handleScroll = () => {
      // If user has scrolled near the bottom, immediately highlight the bottom section
      const isBottom =
        mainEl.scrollHeight - mainEl.scrollTop - mainEl.clientHeight <= 100;
      if (isBottom) {
        setActiveSection('target-setting-history');
        return;
      }

      const containerTop = mainEl.getBoundingClientRect().top;
      let active = sectionIds[0];

      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top - containerTop <= 160) {
            active = id;
          }
        }
      }
      setActiveSection(active);
    };

    mainEl.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      mainEl.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const handleSelectSection = (sectionId) => {
    setActiveSection(sectionId);
    const mainEl = mainRef.current;
    const el = document.getElementById(sectionId);
    if (el && mainEl) {
      const elRect = el.getBoundingClientRect();
      const mainRect = mainEl.getBoundingClientRect();
      const targetScrollTop = mainEl.scrollTop + (elRect.top - mainRect.top) - 16;
      mainEl.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: 'smooth',
      });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllManagerNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
      setUnreadCount(0);
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Unable to mark all notifications as read.');
    }
  };

  const handleNotificationClick = async (item) => {
    if (item.unread && item.id) {
      try {
        await markManagerNotificationAsRead(item.id);
        setNotifications((prev) =>
          prev.map((notification) =>
            notification.id === item.id
              ? { ...notification, unread: false }
              : notification
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        toast.error('Unable to update notification status.');
      }
    }

    const target = resolveNotificationTargetPath(item);
    if (!target) {
      if (item.type === 'OPPORTUNITY_POSTED') {
        toast.error('Job page link is unavailable.');
      }
      return;
    }

    setIsNotificationOpen(false);
    navigate(target);
  };

  const handleSignOutConfirm = () => {
    const currentToken = tokenStorage.getToken();
    setIsSignOutModalOpen(false);
    stopTokenExpirationWatcher();
    tokenStorage.removeToken();
    clearAuthStorage();
    void Promise.resolve(
      API.post('/auth/logout', null, {
        withCredentials: true,
        suppressErrorToast: true,
        ...(currentToken
          ? { headers: { Authorization: `Bearer ${currentToken}` } }
          : {}),
      })
    ).catch(() => {});
    toast.success('Signed out from Job Manager Portal');
    void navigate(
      import.meta.env.VITE_SUPER_ADMIN_ROUTE || '/hs-secure-root-9874/login',
      { replace: true }
    );
  };

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#F8FAFC] font-['Inter',sans-serif] text-slate-800 antialiased select-none">
      {/* 1. Full-Width Topbar (HireShala Deep Navy Theme) */}
      <header className="sticky top-0 z-40 w-full h-[60px] md:h-[76px] bg-[#012C95] border-b border-[#002A6A] shadow-sm flex items-center justify-between px-4 lg:px-12 shrink-0">
        {/* Left: Mobile hamburger + HireShala Brand Logo */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="md:hidden p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Open sidebar menu"
          >
            <Menu size={24} />
          </button>

          <Link to="/premium-job-manager" className="shrink-0 flex items-center">
            <img
              src={hireshalaLogo}
              alt="HireShala"
              className="w-[200px] xs:w-[240px] sm:w-[270px] md:w-[290px] h-auto max-h-[56px] object-contain object-left"
            />
          </Link>
        </div>

        {/* Right: Notifications & Logged-in Profile Pill Dropdown */}
        <div className="flex items-center justify-end gap-3 md:gap-6 shrink-0">
          {/* Notification Bell with Badge */}
          <button
            type="button"
            onClick={() => {
              setIsNotificationOpen(true);
              void loadNotifications();
            }}
            aria-label="View notifications"
            className="relative transition-all duration-200 cursor-pointer flex items-center justify-center rounded-full hover:bg-white/10 p-2 active:scale-[0.98]"
          >
            <img
              src={bellIcon}
              alt="Notifications"
              className="w-5 h-6 brightness-0 invert object-contain"
            />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 flex min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-sm leading-none">
                {unreadCount}
              </span>
            )}
          </button>

          {/* HR Manager White Pill Profile Trigger */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsProfileDropdownOpen((prev) => !prev)}
              aria-expanded={isProfileDropdownOpen}
              aria-haspopup="menu"
              aria-label="User profile menu"
              className="relative z-10 flex items-center justify-between gap-3 px-3.5 h-[42px] md:h-[48px] md:min-w-[170px] md:max-w-[250px] border border-[#CBD5E1] rounded-full bg-white hover:bg-[#F8FAFC] transition-all duration-200 cursor-pointer shadow-xs active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar
                  src={profileImg}
                  name={managerName}
                  className="w-8 h-8 md:w-[34px] md:h-[34px] rounded-full object-cover shrink-0 ring-1 ring-slate-100 shadow-2xs"
                />
                <div className="hidden sm:flex flex-col text-left min-w-0 justify-center">
                  <span className="text-[13px] md:text-[13.5px] font-semibold text-slate-900 truncate leading-tight tracking-tight">
                    {managerName}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-[10px] font-medium text-slate-500 font-mono leading-tight">
                      {managerId || 'Manager'}
                    </span>
                  </div>
                </div>
              </div>

              <ChevronDown
                size={16}
                className={`text-slate-500 transition-transform duration-200 shrink-0 ${
                  isProfileDropdownOpen ? 'rotate-180 text-blue-600' : ''
                }`}
              />
            </button>

            {/* Profile Dropdown Menu */}
            {isProfileDropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150"
              >
                {/* User Info Header */}
                <div className="p-4 bg-slate-50 border-b border-slate-100">
                  <p className="text-xs font-bold text-slate-900">{managerName}</p>
                  {Boolean(managerEmail) && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">{managerEmail}</p>
                  )}
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-[11px] font-semibold text-slate-700 font-mono">
                      {managerId ? `${managerId} · Job Manager` : 'Job Manager'}
                    </span>
                  </div>
                </div>

                {/* Quick Navigation Items */}
                <div className="p-2 space-y-0.5 border-b border-slate-100 text-xs font-medium text-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      handleSelectSection('dashboard-overview');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#003996] transition-colors cursor-pointer text-left"
                  >
                    <LayoutDashboard size={15} className="text-slate-400" />
                    <span>Dashboard Overview</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      handleSelectSection('monthly-hr-performance');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#003996] transition-colors cursor-pointer text-left"
                  >
                    <Users2 size={15} className="text-slate-400" />
                    <span>HR Team Performance</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      handleSelectSection('individual-hr-performance');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#003996] transition-colors cursor-pointer text-left"
                  >
                    <UserCheck size={15} className="text-slate-400" />
                    <span>Individual Review</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      handleSelectSection('hr-leaderboard');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#003996] transition-colors cursor-pointer text-left"
                  >
                    <Trophy size={15} className="text-slate-400" />
                    <span>Performance Board</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      handleSelectSection('target-setting-history');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#003996] transition-colors cursor-pointer text-left"
                  >
                    <Target size={15} className="text-slate-400" />
                    <span>Target Setting History</span>
                  </button>
                </div>

                {/* Sign Out Button */}
                <div className="p-2 bg-slate-50/50">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      setIsSignOutModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left"
                  >
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Main Body: Clean Sidebar + Content Area */}
      <div className="flex flex-1 overflow-hidden relative">
        <ManagedHiringSidebar
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
          isMobileOpen={isMobileOpen}
          onCloseMobile={() => setIsMobileOpen(false)}
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
        />

        {/* Scrollable Main Content Container */}
        <main
          ref={mainRef}
          className="flex-1 w-full h-full p-4 sm:p-6 lg:p-7 overflow-y-auto overflow-x-hidden"
        >
          <div className="max-w-[1400px] w-full mx-auto">
            <RouteErrorBoundary
              resetKey={location.pathname}
              fullScreen={false}
              scope="ManagerPortal"
            >
              <SuspenseOutlet className="flex min-h-[350px] w-full items-center justify-center" />
            </RouteErrorBoundary>
          </div>
        </main>
      </div>

      {/* 3. Pure Frontend Sign Out Modal (No Auth Tokens / Zero Expiration Redirects) */}
      {isSignOutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Sign Out</h3>
              <button
                type="button"
                onClick={() => setIsSignOutModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Are you sure you want to exit Job Manager Portal?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsSignOutModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSignOutConfirm}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-all active:scale-95"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Pure Frontend Notification Drawer */}
      {isNotificationOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={18} className="text-blue-600" />
                <h4 className="text-sm font-bold text-slate-900">Notifications</h4>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsNotificationOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content List */}
            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              {isLoadingNotifications && notifications.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  Loading notifications...
                </p>
              ) : notifications.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`w-full text-left cursor-pointer p-3 rounded-xl border transition-colors ${
                      item.unread
                        ? 'bg-blue-50/40 border-blue-200/70'
                        : 'bg-white border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-900">{item.title}</p>
                      <span className="text-[10px] text-slate-400">{item.time}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 leading-normal">{item.desc}</p>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between">
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck size={14} />
                <span>Mark all as read</span>
              </button>
              <button
                type="button"
                onClick={() => setIsNotificationOpen(false)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
