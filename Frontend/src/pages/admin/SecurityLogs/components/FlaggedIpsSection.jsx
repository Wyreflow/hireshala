import { Shield } from "lucide-react";
import { AdminDataTable } from "../../../../components/admin/common";
import { getCategoryLabel } from "../securityThreatDescriptions";
import SeverityBadge from "./SeverityBadge";

const formatDate = (val) => {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
};

export default function FlaggedIpsSection({
  flaggedIps = [],
  pagination,
  loading,
  error,
  onPageChange,
  onFilterByIpHash,
}) {
  const columns = [
    {
      key: "ipHash",
      label: "Visitor Network ID (Masked)",
      render: (row) => (
        <span className="font-mono text-[11px] text-slate-800" title={row.ipHash || ""}>
          {row.ipHash ? `${String(row.ipHash).slice(0, 18)}…` : "—"}
        </span>
      ),
    },
    {
      key: "risk",
      label: "Current Threat Level",
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <SeverityBadge value={row.liveRiskLevel || "LOW"} />
          <span className="text-[11px] font-medium text-slate-700">
            {row.liveRiskScore ?? 0}/100
          </span>
        </div>
      ),
    },
    {
      key: "counts",
      label: "Alerts (Crit / High)",
      render: (row) => (
        <span className="text-xs text-slate-700">
          <strong>{row.eventCount ?? 0}</strong> ({row.criticalCount ?? 0} /{" "}
          {row.highCount ?? 0})
        </span>
      ),
    },
    {
      key: "categories",
      label: "Threat Types",
      render: (row) => (
        <span className="text-[11px] text-slate-600">
          {(row.categories || []).slice(0, 3).map(getCategoryLabel).join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "portals",
      label: "Portals",
      render: (row) => (
        <span className="text-[11px] text-slate-600 capitalize">
          {(row.portals || []).join(", ").replaceAll("_", " ") || "—"}
        </span>
      ),
    },
    {
      key: "lastSeenAt",
      label: "Last Seen",
      render: (row) => (
        <span className="text-[11px] text-slate-500 whitespace-nowrap">
          {formatDate(row.lastSeenAt)}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Action",
      stickyRight: true,
      render: (row) =>
        onFilterByIpHash ? (
          <button
            type="button"
            onClick={() => onFilterByIpHash(row.ipHash)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#005DF6] text-white hover:bg-blue-700 shadow-2xs cursor-pointer"
          >
            View Events
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2 text-xs text-slate-600">
        <Shield className="w-4 h-4 text-[#005DF6] shrink-0" />
        <span>
          Shows anonymized network IDs that triggered repeated alerts. Exact IP addresses are hidden for privacy and no visitors are auto-blocked.
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      <AdminDataTable
        variant="card"
        theadRowClassName="bg-[#F8FAFC] border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider select-none"
        columns={columns}
        data={flaggedIps}
        rowKey={(row) => row.ipHash}
        isLoading={loading}
        loadingText="Loading flagged IP telemetry..."
        emptyText="No flagged IP hashes recorded in the selected window."
        paginationProps={
          pagination
            ? {
                currentPage: pagination.currentPage,
                totalPages: pagination.totalPages,
                totalItems: pagination.totalRecords,
                rowsPerPage: pagination.limit,
                showPageSize: false,
                itemLabel: "flagged IPs",
                onPageChange,
              }
            : null
        }
      />
    </div>
  );
}
