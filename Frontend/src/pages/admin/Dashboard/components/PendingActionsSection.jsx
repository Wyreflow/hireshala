import { memo } from "react";
import { useInRouterContext, useNavigate } from "react-router-dom";
import { createEmptyPendingActions } from "../data/masterDashboardData";

function RouterNavigateBridge({ children }) {
  const navigate = useNavigate();
  return children(navigate);
}

function PendingActionsContent({ data, onNavigate }) {
  const alerts = Array.isArray(data) && data.length > 0 ? data : createEmptyPendingActions();

  return (
    <section id="sec-pending-actions" className="space-y-4 min-w-0">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          09. Pending Actions &amp; Admin Alerts
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Priority operational items requiring verification, payment approval, session scheduling, or assignment
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {alerts.map((alert) => {
          const isPrimary = alert.actionVariant === "primary";
          return (
            <div
              key={alert.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-start justify-between gap-4 min-w-0"
            >
              <div className="min-w-0 space-y-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${alert.badgeClassName}`}
                >
                  {alert.badge}
                </span>

                <h3 className="text-sm sm:text-[14px] font-bold text-slate-900 leading-snug">
                  {alert.title}
                </h3>

                <p className="text-xs text-slate-500 leading-relaxed">
                  {alert.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => alert.route && onNavigate?.(alert.route)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                  isPrimary
                    ? "bg-[#1D4ED8] hover:bg-[#1E40AF] text-white"
                    : "bg-white hover:bg-slate-50 text-slate-800 border border-slate-200"
                }`}
              >
                {alert.actionLabel}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PendingActionsSection({ data, onNavigate }) {
  const inRouter = useInRouterContext();

  if (onNavigate || !inRouter) {
    return <PendingActionsContent data={data} onNavigate={onNavigate} />;
  }

  return (
    <RouterNavigateBridge>
      {(navigate) => <PendingActionsContent data={data} onNavigate={navigate} />}
    </RouterNavigateBridge>
  );
}

export default memo(PendingActionsSection);
