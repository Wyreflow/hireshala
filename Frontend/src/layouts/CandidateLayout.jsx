import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import PostLoginHeader from "../pages/Candidate/Dashboard/component/PostLoginHeader";
import PostLoginSidebar from "../pages/Candidate/Dashboard/component/PostLoginSidebar";
import SuspenseOutlet from "../components/Common_ui/SuspenseOutlet";
import RouteErrorBoundary from "../components/Common_ui/RouteErrorBoundary";

const STORAGE_KEY = "Hireshala_student_sidebar_open";

export default function CandidateLayout() {
  const location = useLocation();
  const mainRef = useRef(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        return saved === "true";
      }
      return window.innerWidth >= 1024;
    }
    return true;
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, String(isSidebarOpen));
    }
  }, [isSidebarOpen]);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);

  const getHeaderTitle = () => {
    const p = location.pathname;
    if (p.includes("premium-opportunities")) return "Premium Opportunities";
    if (p.includes("internship-program")) return "Premium Internship Program";
    if (p.includes("corporate-launchpad")) return "Corporate Launchpad";
    if (p.includes("career-support")) return "Career Support";
    if (p.includes("applications")) return "";
    if (p.includes("internships") || p.includes("explore-opprtunity") || p.includes("opportunities/internship")) return "Internships";
    if (p.includes("job-openings") || p.includes("explore-job") || p.includes("opportunities/job")) return "Job Openings";
    if (p.includes("go-premium")) return "Go Premium";
    if (p.includes("settings")) return "Settings";
    if (p.includes("profile")) return "My Profile";
    if (p.includes("contact-us")) return "Contact Support";
    return "Dashboard";
  };

  return (
    <div className="relative flex h-screen h-dvh w-full flex-col overflow-clip overscroll-none bg-[#F3F4F6] font-inter">
      <PostLoginHeader title={getHeaderTitle()} onToggle={toggleSidebar} />

      <div className="relative flex min-h-0 w-full flex-1 overflow-hidden">
        <PostLoginSidebar isOpen={isSidebarOpen} onToggle={toggleSidebar} />
        <main ref={mainRef} className="h-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-none">
          <RouteErrorBoundary
            resetKey={location.pathname}
            fullScreen={false}
            scope="CandidatePortal"
          >
            <SuspenseOutlet
              className="flex min-h-[350px] w-full items-center justify-center"
              context={{ isSidebarOpen, setIsSidebarOpen, toggleSidebar }}
            />
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  );
}