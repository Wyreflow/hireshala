import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import { getRecruiterBasePath } from "../../../utils/helper/recruiterBasePath";
import { RecruiterPageHeader } from "../common";

const ApplicationHeader = ({
  title = "Applications",
  subtitle = "Review and manage candidates who applied to your opportunities.",
  postTitle = "",
  isPostScoped = false,
  allApplicationsPath = null,
  onBack = null,
  backLabel = "All Applications",
}) => {
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);

  const resolvedSubtitle = isPostScoped
    ? postTitle
      ? `Review and manage candidates who applied for ${postTitle}.`
      : "Review and manage candidates who applied for this opportunity."
    : subtitle;

  const action = isPostScoped ? (
    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
      {typeof onBack === "function" ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
      ) : (
        <Link
          to={allApplicationsPath || `${basePath}/applications`}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>
      )}
      <Link
        to={`${basePath}/post-job`}
        className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>Post Opportunity</span>
      </Link>
    </div>
  ) : (
    {
      to: `${basePath}/post-job`,
      label: "Post Opportunity",
      icon: Plus,
    }
  );

  return (
    <RecruiterPageHeader
      title={isPostScoped && postTitle ? `${title} — ${postTitle}` : title}
      subtitle={resolvedSubtitle}
      action={action}
    />
  );
};

export { ApplicationHeader };
export default ApplicationHeader;
