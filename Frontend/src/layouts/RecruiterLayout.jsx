import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import RecruiterNavbar from "../pages/recruiter/Navbar/RecruiterNavbar";
import RecruiterSidebar from "../components/layout/Sidebar/RecruiterSidebar";
import SuspenseOutlet from "../components/Common_ui/SuspenseOutlet";
import RouteErrorBoundary from "../components/Common_ui/RouteErrorBoundary";

const SIDEBAR_COLLAPSED_KEY = "Hireshala_recruiter_sidebar_collapsed";

export default function RecruiterLayout() {
  const location = useLocation();
  const mainRef = useRef(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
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
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(isCollapsed));
    }
  }, [isCollapsed]);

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
    <div className="h-screen overflow-hidden bg-[#F8FAFC] font-inter w-full flex flex-col relative">
      <RecruiterNavbar
        toggleSidebar={handleNavbarToggle}
        isSidebarCollapsed={isCollapsed}
      />

      <div className="flex flex-1 overflow-hidden relative">
        {/* Desktop Sidebar */}
        <div className="hidden md:block h-full shrink-0">
          <RecruiterSidebar
            isCollapsed={isCollapsed}
            onToggleCollapse={toggleCollapse}
          />
        </div>

        {/* Main Content Area */}
        <main ref={mainRef} className="flex-1 w-full h-full p-4 md:p-6 overflow-y-auto">
          <RouteErrorBoundary
            resetKey={location.pathname}
            fullScreen={false}
            scope="RecruiterPortal"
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
            />
          </div>
        </div>
      )}
    </div>
  );
}
