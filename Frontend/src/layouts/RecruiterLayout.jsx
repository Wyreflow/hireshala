import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import RecruiterNavbar from "../pages/recruiter/Navbar/RecruiterNavbar";
import RecruiterSidebar from "../components/layout/Sidebar/RecruiterSidebar";
import SuspenseOutlet from "../components/Common_ui/SuspenseOutlet";
import RouteErrorBoundary from "../components/Common_ui/RouteErrorBoundary";
import { isManagedHiringPortalPath } from "../utils/helper/recruiterBasePath";
import AccountVerificationModal from "../pages/recruiter/common/AccountVerificationModal";

export default function RecruiterLayout({ isManagedHiring } = {}) {
  const location = useLocation();
  const isManagedPortal = isManagedHiring ?? isManagedHiringPortalPath(location.pathname);
  const sidebarCollapsedKey = isManagedPortal
    ? "Hireshala_recruiter_manage_hiring_sidebar_collapsed"
    : "Hireshala_recruiter_sidebar_collapsed";
  const mainRef = useRef(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(sidebarCollapsedKey) === "true";
    }
    return false;
  });

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(sidebarCollapsedKey, String(isCollapsed));
    }
  }, [isCollapsed, sidebarCollapsedKey]);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => !prev);
  };

  const handleNavbarToggle = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setIsMobileSidebarOpen((prev) => !prev);
    } else {
      toggleCollapse();
    }
  };

  return (
    <div className="h-screen h-dvh overflow-clip overscroll-none bg-[#F8FAFC] font-inter w-full flex flex-col relative">
      <RecruiterNavbar
        toggleSidebar={handleNavbarToggle}
        isSidebarCollapsed={isCollapsed}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Desktop Sidebar */}
        <div className="hidden md:block h-full shrink-0">
          <RecruiterSidebar
            isCollapsed={isCollapsed}
            onToggleCollapse={toggleCollapse}
            isManagedHiring={isManagedPortal}
          />
        </div>

        {/* Main Content Area */}
        <main ref={mainRef} className="flex-1 min-w-0 w-full h-full p-4 md:p-6 overflow-y-auto overflow-x-hidden overscroll-none">
          <RouteErrorBoundary
            resetKey={location.pathname}
            fullScreen={false}
            scope={isManagedPortal ? "RecruiterManageHiringPortal" : "RecruiterPortal"}
          >
            <SuspenseOutlet
              context={{ isSidebarCollapsed: isCollapsed, toggleSidebar: toggleCollapse }}
            />
          </RouteErrorBoundary>
        </main>
      </div>

      {/* Mobile Sidebar Overlay (Only rendered when open) */}
      {isMobileSidebarOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            role="presentation"
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          {/* Sidebar Drawer */}
          <div className="relative z-10 w-[280px] max-w-[85vw] h-full bg-white shadow-2xl flex flex-col">
            <RecruiterSidebar
              closeSidebar={() => setIsMobileSidebarOpen(false)}
              isCollapsed={false}
              isManagedHiring={isManagedPortal}
            />
          </div>
        </div>
      )}

      {!isManagedPortal && <AccountVerificationModal />}
    </div>
  );
}
