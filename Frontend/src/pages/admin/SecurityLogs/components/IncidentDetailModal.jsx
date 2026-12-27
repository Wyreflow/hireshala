import { useState } from "react";
import { FileText, Info, Scale, ShieldAlert, UserCheck } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import { getThreatExplanation } from "../securityThreatDescriptions";
import SeverityBadge from "./SeverityBadge";

const INCIDENT_STATUS_OPTIONS = [
  "OPEN",
  "INVESTIGATING",
  "MITIGATED",
  "RESOLVED",
  "FALSE_POSITIVE",
];

const formatDate = (val) => {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
};

export default function IncidentDetailModal({
  isOpen,
  onClose,
  detail,
  loading,
  error,
  canEdit = false,
  assignableUsers = [],
  submittingAction = false,
  onUpdateStatus,
  onAssign,
  onToggleLegalHold,
  onAddNote,
}) {
  const incident = detail?.incident || null;
  const notes = Array.isArray(detail?.notes) ? detail.notes : [];
  const relatedEvents = Array.isArray(detail?.relatedEvents) ? detail.relatedEvents : [];

  const [statusInput, setStatusInput] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [pendingStatusConfirm, setPendingStatusConfirm] = useState(false);

  const [assigneeInput, setAssigneeInput] = useState("");
  const [assignNote, setAssignNote] = useState("");

  const [legalHoldReason, setLegalHoldReason] = useState("");
  const [pendingLegalHoldConfirm, setPendingLegalHoldConfirm] = useState(false);

  const [newNoteText, setNewNoteText] = useState("");
  const [formError, setFormError] = useState("");

  const selectedStatus = statusInput || incident?.status || "INVESTIGATING";
  const selectedAssignee =
    assigneeInput !== ""
      ? assigneeInput
      : incident?.assignedTo
        ? String(incident.assignedTo)
        : "__UNASSIGNED__";

  const handleStatusConfirm = async () => {
    const trimmed = statusNote.trim();
    if (!trimmed) {
      setFormError("A status-change investigation note is required.");
      return;
    }
    setFormError("");
    const ok = await onUpdateStatus?.(incident._id, {
      status: selectedStatus,
      note: trimmed,
    });
    if (ok) {
      setPendingStatusConfirm(false);
      setStatusNote("");
      setStatusInput("");
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    const assignedTo = selectedAssignee === "__UNASSIGNED__" ? null : selectedAssignee;
    const ok = await onAssign?.(incident._id, {
      assignedTo,
      note: assignNote.trim() || undefined,
    });
    if (ok) {
      setAssignNote("");
      setAssigneeInput("");
    }
  };

  const handleLegalHoldConfirm = async () => {
    const trimmedReason = legalHoldReason.trim();
    if (!trimmedReason) {
      setFormError("A legal-hold reason is required.");
      return;
    }
    setFormError("");
    const ok = await onToggleLegalHold?.(incident._id, {
      legalHold: !incident.legalHold,
      reason: trimmedReason,
    });
    if (ok) {
      setPendingLegalHoldConfirm(false);
      setLegalHoldReason("");
    }
  };

  const handleAddNoteSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newNoteText.trim();
    if (!trimmed) {
      setFormError("Investigation note cannot be empty.");
      return;
    }
    setFormError("");
    const ok = await onAddNote?.(incident._id, { note: trimmed });
    if (ok) {
      setNewNoteText("");
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={ShieldAlert}
      title="Incident Investigation Workbench"
      subtitle="Mutable investigation tracking & append-only audit journal (no automated containment)"
      maxWidth="max-w-3xl"
    >
      {loading && (
        <div className="py-10 text-center text-sm text-slate-500" role="status">
          Loading incident investigation details...
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {!loading && !error && incident && (
        <div className="space-y-5">
          {/* Header summary */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge value={incident.severity} />
                <SeverityBadge value={incident.status} />
                {incident.riskLevel && (
                  <SeverityBadge
                    value={incident.riskLevel}
                    label={`Risk: ${incident.riskLevel} (${incident.currentRiskScore ?? 0}/100)`}
                  />
                )}
                {incident.legalHold && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-purple-50 text-purple-700 border border-purple-200 font-medium">
                    <Scale className="w-3 h-3" />
                    Legal Hold Active
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                Source: {incident.incidentSource || "EVENT_THRESHOLD"} · Events: {incident.eventCount ?? 1}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-slate-800">{incident.title}</h3>
            {incident.eventType && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-50/70 border border-blue-200/70 text-xs text-slate-700">
                <Info className="w-3.5 h-3.5 text-[#005DF6] mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-800">
                    {getThreatExplanation(incident.eventType, incident.category).title}:{" "}
                  </span>
                  <span>
                    {getThreatExplanation(incident.eventType, incident.category).meaning}
                  </span>
                </div>
              </div>
            )}
            <p className="text-xs text-slate-500">
              Portal: <strong>{incident.portal}</strong> · Category: <strong>{incident.category}</strong> ·
              First seen: {formatDate(incident.firstSeenAt)} · Last seen: {formatDate(incident.lastSeenAt)}
            </p>
            {(incident.actorProfile || incident.assignedToProfile) && (
              <p className="text-xs text-slate-600">
                {incident.actorProfile && (
                  <>
                    Account:{" "}
                    <strong>
                      {incident.actorProfile.name}
                      {incident.actorProfile.companyName
                        ? ` (${incident.actorProfile.companyName})`
                        : ""}
                    </strong>{" "}
                    <span className="font-mono text-[11px] text-slate-500">
                      ({[incident.actorProfile.accountId, incident.actorProfile.email]
                        .filter(Boolean)
                        .join(" · ")})
                    </span>
                  </>
                )}
                {incident.actorProfile && incident.assignedToProfile ? " · " : ""}
                {incident.assignedToProfile && (
                  <>
                    Assigned to: <strong>{incident.assignedToProfile.name}</strong>
                  </>
                )}
              </p>
            )}
            {incident.contributingSignals?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {incident.contributingSignals.map((sig) => (
                  <span
                    key={sig}
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono text-slate-600"
                  >
                    {sig}
                  </span>
                ))}
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs"
            >
              {formError}
            </div>
          )}

          {/* Investigation Actions (only shown when user has audit-logs:edit permission) */}
          {canEdit && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Status Update */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
                <p className="text-xs font-semibold text-slate-800">
                  Update Investigation Status
                </p>
                <select
                  aria-label="Incident status"
                  value={selectedStatus}
                  onChange={(e) => {
                    setStatusInput(e.target.value);
                    setPendingStatusConfirm(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                >
                  {INCIDENT_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
                <textarea
                  aria-label="Status change note"
                  rows={2}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Required rationale for status change..."
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                />
                {!pendingStatusConfirm ? (
                  <button
                    type="button"
                    disabled={submittingAction}
                    onClick={() => {
                      if (!statusNote.trim()) {
                        setFormError("A status-change investigation note is required.");
                        return;
                      }
                      setFormError("");
                      setPendingStatusConfirm(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#005DF6] text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    Review Status Change
                  </button>
                ) : (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                    <p className="text-[11px] text-amber-800">
                      Confirm changing status to <strong>{selectedStatus}</strong>?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={handleStatusConfirm}
                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                      >
                        {submittingAction ? "Saving..." : "Confirm Update"}
                      </button>
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => setPendingStatusConfirm(false)}
                        className="px-2.5 py-1 rounded-md text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Assignment & Legal Hold */}
              <div className="space-y-3">
                <form
                  onSubmit={handleAssignSubmit}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <UserCheck className="w-3.5 h-3.5 text-[#005DF6]" />
                    <span>Assign Analyst (Admins / Sub-Admins only)</span>
                  </div>
                  <select
                    aria-label="Assign analyst"
                    value={selectedAssignee}
                    onChange={(e) => setAssigneeInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                  >
                    <option value="__UNASSIGNED__">Unassigned</option>
                    {assignableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    aria-label="Assignment note"
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                    placeholder="Optional assignment note..."
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                  />
                  <button
                    type="submit"
                    disabled={submittingAction}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                  >
                    Save Assignment
                  </button>
                </form>

                {/* Legal Hold */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Legal Hold Evidence Lock
                    </span>
                    <SeverityBadge
                      value={incident.legalHold ? "CRITICAL" : "LOW"}
                      label={incident.legalHold ? "Enabled" : "Disabled"}
                    />
                  </div>
                  <input
                    type="text"
                    aria-label="Legal hold reason"
                    value={legalHoldReason}
                    onChange={(e) => setLegalHoldReason(e.target.value)}
                    placeholder="Required reason to enable/release hold..."
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                  />
                  {!pendingLegalHoldConfirm ? (
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={() => {
                        if (!legalHoldReason.trim()) {
                          setFormError("A legal-hold reason is required.");
                          return;
                        }
                        setFormError("");
                        setPendingLegalHoldConfirm(true);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 disabled:opacity-50 cursor-pointer"
                    >
                      {incident.legalHold ? "Release Legal Hold" : "Enable Legal Hold"}
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={handleLegalHoldConfirm}
                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-purple-700 text-white hover:bg-purple-800 disabled:opacity-50 cursor-pointer"
                      >
                        {submittingAction ? "Updating..." : "Confirm Legal Hold"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingLegalHoldConfirm(false)}
                        className="px-2.5 py-1 rounded-md text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Add Note Form */}
          {canEdit && (
            <form
              onSubmit={handleAddNoteSubmit}
              className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
            >
              <label
                htmlFor="incident-new-note"
                className="text-xs font-semibold text-slate-800 block"
              >
                Append Investigation Note (Immutable Journal)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="incident-new-note"
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Record triage findings or remediation verification..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
                />
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#005DF6] text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Add Note
                </button>
              </div>
            </form>
          )}

          {/* Investigation Notes Journal */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Investigation Journal ({notes.length})</span>
            </div>
            {notes.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">No journal entries yet.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {notes.map((n) => (
                  <div
                    key={n.noteId || n._id}
                    className="p-2.5 rounded-lg border border-slate-200/70 bg-slate-50/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">
                        {n.actionType} · {n.authorRole || "system"}
                      </span>
                      <span>{formatDate(n.createdAt)}</span>
                    </div>
                    <p className="text-slate-700">{n.note}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Linked Immutable Events */}
          {relatedEvents.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Related Immutable Security Events ({relatedEvents.length})
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {relatedEvents.map((evt) => (
                  <div
                    key={evt.eventId}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-200/60 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-slate-700 truncate block">
                        {evt.eventType}
                      </span>
                      {(evt.actorProfile?.name || evt.actor?.emailMasked) && (
                        <span className="text-[10px] text-slate-500 truncate block">
                          {evt.actorProfile
                            ? [evt.actorProfile.name, evt.actorProfile.accountId, evt.actorProfile.email]
                                .filter(Boolean)
                                .join(" · ")
                            : evt.actor.emailMasked}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <SeverityBadge value={evt.severity} />
                      <span className="text-[11px] text-slate-400">
                        {formatDate(evt.occurredAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AdminModal>
  );
}
