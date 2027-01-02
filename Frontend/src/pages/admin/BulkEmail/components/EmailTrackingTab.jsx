import { AlertCircle, Download, Mail, MailOpen, RefreshCw, Trash2, Users } from "lucide-react";
import CommonPagination from "../../../../components/admin/common/CommonPagination";

const STATUS_BADGE_MAP = {
  OPENED: {
    label: "Opened",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  DELIVERED: {
    label: "Not opened",
    cls: "bg-blue-50 text-blue-700 border-blue-200",
  },
  QUEUED: {
    label: "Queued",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  BOUNCED: {
    label: "Bounced",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  FAILED: {
    label: "Failed",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  UNSUBSCRIBED: {
    label: "Unsubscribed",
    cls: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

const formatDateTime = (val) => {
  if (!val) return "—";
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
};

export default function EmailTrackingTab({
  campaigns = [],
  selectedCampaignId = "",
  onSelectCampaign,
  stats = { totalRecipients: 0, opened: 0, notOpened: 0, bounced: 0 },
  recipients = [],
  search = "",
  onSearchChange,
  statusFilter = "ALL",
  onStatusFilterChange,
  selectedIds = [],
  onToggleSelectAll,
  onToggleSelectRow,
  onRequestDeleteSelected,
  onExportCsv,
  onRefresh,
  isLoading = false,
  currentPage = 1,
  totalItems = 0,
  rowsPerPage = 20,
  onPageChange,
  onRowsPerPageChange,
}) {
  const allSelected =
    recipients.length > 0 &&
    recipients.every((r) => selectedIds.includes(String(r._id)));
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));

  const statCards = [
    {
      label: "Total recipients",
      value: stats.totalRecipients ?? 0,
      sub: "In selected campaign",
      icon: Users,
      tone: "bg-[#EFF5FF] text-[#165DF5] border-[#BFDBFE]/80",
    },
    {
      label: "Opened",
      value: stats.opened ?? 0,
      sub: "Unique recorded opens",
      icon: MailOpen,
      tone: "bg-emerald-50 text-emerald-600 border-emerald-200/80",
    },
    {
      label: "Not opened",
      value: stats.notOpened ?? 0,
      sub: "Delivered, no recorded open",
      icon: Mail,
      tone: "bg-amber-50 text-amber-600 border-amber-200/80",
    },
    {
      label: "Bounced / failed",
      value: stats.bounced ?? 0,
      sub: "Not delivered",
      icon: AlertCircle,
      tone: "bg-rose-50 text-rose-600 border-rose-200/80",
    },
  ];

  return (
    <div className="space-y-5">
      {/* 4 STAT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const IconComp = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-start justify-between gap-3"
            >
              <div>
                <span className="block text-xs font-medium text-slate-500">{card.label}</span>
                <span className="mt-1.5 block text-2xl font-bold text-slate-900 tabular-nums">
                  {Number(card.value).toLocaleString("en-IN")}
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  {card.sub}
                </span>
              </div>
              <span
                className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${card.tone}`}
              >
                <IconComp className="w-4 h-4" />
              </span>
            </div>
          );
        })}
      </div>

      {/* RECIPIENT ACTIVITY TABLE */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900">
              Recipient activity
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              See exactly which email addresses opened, did not open, bounced or unsubscribed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {campaigns.length > 0 && (
              <select
                value={selectedCampaignId}
                onChange={(e) => onSelectCampaign(e.target.value)}
                aria-label="Select campaign"
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 max-w-[240px] truncate cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15"
              >
                {campaigns.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.subject || "Untitled draft"} ({c.totalRecipients || 0})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search email address"
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5]"
          />

          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="Filter by status"
            className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15"
          >
            <option value="ALL">All statuses</option>
            <option value="OPENED">Opened</option>
            <option value="NOT_OPENED">Not opened</option>
            <option value="BOUNCED">Bounced / failed</option>
            <option value="UNSUBSCRIBED">Unsubscribed</option>
          </select>

          <button
            type="button"
            onClick={onRequestDeleteSelected}
            disabled={selectedIds.length === 0}
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <Trash2 size={13} />
            <span>
              Delete selected rows
              {selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
            </span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={onToggleSelectAll}
                    aria-label="Select all recipients"
                    className="w-4 h-4 rounded border-slate-300 accent-[#165DF5] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">Email Address</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Opened At</th>
                <th className="py-3 px-4">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Loading recipient activity...
                  </td>
                </tr>
              ) : recipients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No matching recipients.
                  </td>
                </tr>
              ) : (
                recipients.map((row) => {
                  const badge = STATUS_BADGE_MAP[row.status] || {
                    label: row.status || "—",
                    cls: "bg-slate-100 text-slate-600 border-slate-200",
                  };
                  const checked = selectedIds.includes(String(row._id));
                  return (
                    <tr key={row._id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleSelectRow(String(row._id))}
                          aria-label={`Select ${row.email}`}
                          className="w-4 h-4 rounded border-slate-300 accent-[#165DF5] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {row.email}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {row.errorMessage && (
                          <p
                            className="mt-1 text-[10px] text-rose-600 max-w-[220px] truncate"
                            title={row.errorMessage}
                          >
                            {row.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {formatDateTime(row.openedAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {formatDateTime(row.lastActivityAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={onPageChange}
          onRowsPerPageChange={onRowsPerPageChange}
        />

        <p className="text-[11px] text-slate-500">
          Open tracking is approximate: image blocking and privacy features can hide or pre-load opens. &ldquo;Not opened&rdquo; means no open event has been recorded; it does not prove the recipient did not read the email.
        </p>
      </section>
    </div>
  );
}
