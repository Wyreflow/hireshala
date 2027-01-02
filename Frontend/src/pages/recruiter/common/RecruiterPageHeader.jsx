import { memo } from "react";
import { Link } from "react-router-dom";

/**
 * Reusable Header for recruiter portal pages
 */
const RecruiterPageHeader = ({
  title,
  subtitle,
  action,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
      <div className="flex-1 min-w-0">
        <h1
          title={typeof title === "string" ? title : undefined}
          className="text-2xl font-semibold text-slate-900 tracking-tight truncate"
        >
          {title}
        </h1>
        {subtitle && (
          <p
            title={typeof subtitle === "string" ? subtitle : undefined}
            className="mt-1 text-xs sm:text-sm text-slate-500 max-w-2xl truncate"
          >
            {subtitle}
          </p>
        )}
      </div>

      {action && (
        <div className="flex items-center gap-2.5 shrink-0">
          {action.to ? (
            <Link
              to={action.to}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
            >
              {action.icon && <action.icon className="w-4 h-4" />}
              <span>{action.label}</span>
            </Link>
          ) : action.onClick ? (
            <button
              type="button"
              onClick={action.onClick}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
            >
              {action.icon && <action.icon className="w-4 h-4" />}
              <span>{action.label}</span>
            </button>
          ) : (
            action
          )}
        </div>
      )}
    </div>
  );
};

export default memo(RecruiterPageHeader);
