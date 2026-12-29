import { useState, useCallback, Suspense } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { AdminNavigationContext } from "../components/admin/common/useRouteModalId";

import AdminHeader from "../components/layout/TopHeader/AdminHeader";
import AdminSidebar from "../components/layout/Sidebar/AdminSidebar";
import Loader from "../components/Common_ui/Loader/Loader";
import RouteErrorBoundary from "../components/Common_ui/RouteErrorBoundary";

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const toggleSidebar = useCallback(() => {
    setIsMobileSidebarOpen((prev) => !prev);
  }, []);

  const closeSidebar = useCallback(() => {
    setIsMobileSidebarOpen(false);
  }, []);

  return (
    <div className="h-screen h-dvh w-full flex flex-col relative overflow-clip overscroll-none bg-[#F3F4F6] font-inter">
      
      {/* Header */}
      <AdminHeader toggleSidebar={toggleSidebar} />

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        
        {/* Desktop Sidebar */}
        <div className="hidden lg:block h-full shrink-0">
          <AdminSidebar />
        </div>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 w-full h-full p-4 md:p-6 overflow-y-auto overflow-x-hidden overscroll-none bg-[#F5F8FD] font-['Inter',sans-serif] text-slate-800 light-scrollbar">
          <RouteErrorBoundary
            resetKey={location.pathname}
            fullScreen={false}
            scope="AdminPortal"
          >
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center min-h-[350px]">
                  <Loader />
                </div>
              }
            >
              <AdminNavigationContext.Provider value={navigate}>
                <Outlet />
              </AdminNavigationContext.Provider>
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>

      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close sidebar overlay"
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] transition-opacity border-0 cursor-default"
            onClick={closeSidebar}
          />

          {/* Sidebar Drawer */}
          <div className="relative z-10 w-[280px] max-w-[85vw] h-full bg-white shadow-2xl flex flex-col">
            <AdminSidebar closeSidebar={closeSidebar} />
          </div>
        </div>
      )}
    </div>
  );
}