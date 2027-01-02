import { memo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../../utils/helper/recruiterBasePath";
import {
  Plus,
  RefreshCw,
} from "lucide-react";

const DashboardHeader = ({ onRefresh, isRefreshing = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
      {/* Title & Live Status + Date */}
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {isManagedPortal ? "Recruiter Manage Hiring Dashboard" : "Recruiter Dashboard"}
        </h1>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-500 text-xs sm:text-sm mt-1">
          <span>Manage your job and internship postings, applications, and candidates in one place.</span>
        </div>
      </div>

      {/* Right Actions: Refresh Button + Post Button */}
      <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end shrink-0 flex-wrap">
        {/* Real-time Refresh Button */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-blue-600 transition-colors cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50 shrink-0 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium"
            title="Refresh dashboard data"
          >
            <RefreshCw
              size={14}
              className={`transition-transform duration-700 ${isRefreshing ? "animate-spin text-blue-600" : ""}`}
            />
            <span className="hidden xs:inline">Refresh</span>
          </button>
        )}

        <div className="relative flex-1 sm:flex-initial">
          <button
            type="button"
            onClick={() => navigate(`${basePath}/post-job`)}
            className="w-full sm:w-auto h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs sm:text-sm shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus size={15} />
            <span>Post Opportunity</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default memo(DashboardHeader);
