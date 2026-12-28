import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  Info,
  Lock,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  formatMetadataRows,
  getCategoryLabel,
  getThreatExplanation,
} from "../securityThreatDescriptions";
import SeverityBadge from "./SeverityBadge";

const formatTimestamp = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
};

const getStatusPillClass = (code) => {
  if (typeof code !== "number") return "bg-slate-100 text-slate-600 border-slate-200";
  if (code >= 500) return "bg-rose-50 text-rose-700 border-rose-200";
  if (code >= 400) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
};

export default function EventDetailModal({
  isOpen,
  onClose,
  detail,
  loading,
  error,
  notFound,
  onOpenIncident,
}) {
  const event = detail?.event || null;
  const incident = detail?.incident || null;
  const notes = Array.isArray(detail?.investigationNotes)
    ? detail.investigationNotes
    : [];
  const [showRawMetadata, setShowRawMetadata] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const threatInfo = event
    ? getThreatExplanation(event.eventType, event.category)
    : null;
  const metadataRows = event?.evidence?.metadata
    ? formatMetadataRows(event.evidence.metadata)
    : [];

  const resolvedHttpStatus =
    event?.request?.statusCode ??
    event?.evidence?.metadata?.httpStatus ??
    event?.evidence?.metadata?.responseStatus ??
    null;

  const accountDisplayName = event?.actorProfile?.name
    ? event.actorProfile.companyName
      ? `${event.actorProfile.name} (${event.actorProfile.companyName})`
      : event.actorProfile.name
    : event?.actor?.emailMasked || "Unauthenticated Visitor";

  const accountEmail =
    event?.actorProfile?.email || event?.actor?.emailMasked || "—";

  const accountIdText =
    event?.actorProfile?.accountId || event?.actor?.accountRef || "—";

  const requestLine =
    [event?.request?.method, event?.request?.path].filter(Boolean).join(" ") || "—";

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={ShieldCheck}
      title="Immutable Security Event Detail"
      subtitle="Clear summary of what happened, who triggered it, and how HireShala responded"
      maxWidth="max-w-3xl"
    >
      {loading && (
        <div className="py-10 text-center text-sm text-slate-500" role="status">
          Loading security event details...
        </div>
      )}

      {!loading && notFound && (
        <div className="py-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700">Security event not found</p>
          <p className="text-xs text-slate-500">
            The requested event ID does not exist or may have expired past retention.
          </p>
        </div>
      )}

      {!loading && !notFound && error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {!loading && !notFound && !error && event && (
        <div className="space-y-4">
          {/* Top Hero Threat Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-blue-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge value={event.severity} />
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white border border-slate-200 text-slate-700">
                  Risk Score: <strong>{event.riskScore ?? 0}/100</strong>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-white border border-slate-200 text-slate-600">
                  {getCategoryLabel(event.category)}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Lock className="w-3 h-3" />
                Tamper-Proof · #{event.sequence ?? "—"} ({event.partitionKey || "—"})
              </span>
            </div>

            {threatInfo && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Info className="w-4 h-4 text-[#005DF6] shrink-0" />
                  <span>{threatInfo.title}</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{threatInfo.meaning}</p>
                {threatInfo.whatToCheck && (
                  <div className="p-2.5 rounded-xl bg-white/80 border border-blue-200/70 text-[11px] text-blue-900 leading-relaxed">
                    <strong>Recommended Check:</strong> {threatInfo.whatToCheck}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {formatTimestamp(event.occurredAt)}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {event.eventType}
              </span>
            </div>
          </div>

          {/* 2-Column Account & Request Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Who Performed This */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 border-b border-slate-100 pb-2">
                <User className="w-3.5 h-3.5 text-[#005DF6]" />
                <span>Who Triggered This</span>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Account Name</dt>
                  <dd className="font-medium text-slate-800 text-right">{accountDisplayName}</dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Account ID</dt>
                  <dd className="font-mono text-[11px] text-slate-700 text-right">{accountIdText}</dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Account Email</dt>
                  <dd className="text-slate-700 text-right break-all">{accountEmail}</dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Portal / Role</dt>
                  <dd className="text-slate-700 text-right capitalize">
                    {[event.actor?.portal?.replaceAll("_", " "), event.actor?.role]
                      .filter(Boolean)
                      .join(" · ") || "Public"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Activity & Request Details */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 border-b border-slate-100 pb-2">
                <Globe className="w-3.5 h-3.5 text-[#005DF6]" />
                <span>Where &amp; How It Happened</span>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Request</dt>
                  <dd className="font-mono text-[11px] text-slate-800 text-right break-all">
                    {requestLine}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Server Response</dt>
                  <dd>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getStatusPillClass(
                        resolvedHttpStatus,
                      )}`}
                    >
                      {resolvedHttpStatus !== null ? `HTTP ${resolvedHttpStatus}` : "Pre-response"}
                    </span>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Network ID</dt>
                  <dd className="font-mono text-[11px] text-slate-600 text-right">
                    {event.request?.ipHash ? `${String(event.request.ipHash).slice(0, 14)}…` : "—"}
                  </dd>
                </div>
                {event.resource?.summary && (
                  <div className="flex items-start justify-between gap-2">
                    <dt className="text-slate-500 shrink-0">Target</dt>
                    <dd className="text-slate-700 text-right break-words">
                      {event.resource.summary}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* Linked Incident Investigation CTA */}
          {incident && (
            <div className="p-3.5 rounded-xl border border-blue-200/80 bg-blue-50/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#005DF6] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Linked Incident Investigation
                    </span>
                    <SeverityBadge value={incident.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {incident.title} ({notes.length} journal{" "}
                    {notes.length === 1 ? "entry" : "entries"})
                  </p>
                </div>
              </div>
              {onOpenIncident && (
                <button
                  type="button"
                  onClick={() => onOpenIncident(incident._id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#005DF6] text-white hover:bg-blue-700 cursor-pointer shrink-0"
                >
                  Open Investigation
                </button>
              )}
            </div>
          )}

          {/* Evidence Summary */}
          {metadataRows.length > 0 && (
            <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <p className="text-xs font-semibold text-slate-800">
                  Evidence Summary (Why This Triggered)
                </p>
                <button
                  type="button"
                  onClick={() => setShowRawMetadata((prev) => !prev)}
                  className="text-[11px] font-medium text-[#005DF6] hover:underline cursor-pointer"
                >
                  {showRawMetadata ? "Show Readable Summary" : "Show Raw JSON"}
                </button>
              </div>
              {showRawMetadata ? (
                <pre className="text-[11px] text-slate-700 font-mono whitespace-pre-wrap break-all bg-slate-50 p-2.5 rounded-lg">
                  {JSON.stringify(event.evidence.metadata, null, 2)}
                </pre>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {metadataRows.map((row) => (
                    <div
                      key={row.key}
                      className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/60 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-500">{row.label}</span>
                      <span className="font-medium text-slate-800 text-right break-all">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Collapsible Technical Record & Integrity Hashes */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70">
            <button
              type="button"
              aria-expanded={showTechnicalDetails}
              onClick={() => setShowTechnicalDetails((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
            >
              <span>Technical IDs &amp; Tamper-Proof Hashes</span>
              {showTechnicalDetails ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
            {showTechnicalDetails && (
              <dl className="px-3.5 pb-3 pt-1 border-t border-slate-200/70 space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">Event ID</dt>
                  <dd className="font-mono text-slate-700 text-right break-all">{event.eventId}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">User Object ID</dt>
                  <dd className="font-mono text-slate-700 text-right break-all">
                    {event.actorProfile?.userId || event.actor?.accountRef || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">Rule ID</dt>
                  <dd className="font-mono text-slate-700 text-right break-all">
                    {event.evidence?.ruleId || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">Full IP Hash</dt>
                  <dd className="font-mono text-slate-700 text-right break-all">
                    {event.request?.ipHash || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">Event SHA-256</dt>
                  <dd className="font-mono text-slate-700 text-right break-all">
                    {event.integrity?.eventHash || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 shrink-0">Previous SHA-256</dt>
                  <dd className="font-mono text-slate-700 text-right break-all">
                    {event.integrity?.prevHash || "—"}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      )}
    </AdminModal>
  );
}
