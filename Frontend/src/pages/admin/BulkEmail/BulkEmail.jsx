import { useState, useMemo, useCallback } from "react";
import toast from "react-hot-toast";
import { BarChart3, Mail, Send, Users } from "lucide-react";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { exportToCsv } from "../../../components/admin/common";
import { parseEmailInput } from "./utils/emailListParser";
import ComposeSendTab from "./components/ComposeSendTab";
import EmailTrackingTab from "./components/EmailTrackingTab";

const STORAGE_KEY = "hireshala_bulk_email_campaigns_v1";

const loadStoredCampaigns = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const persistCampaigns = (campaigns) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(campaigns));
  } catch {
    // Ignore storage quota errors in preview mode
  }
};

const computeStats = (recipients = []) => {
  let opened = 0;
  let notOpened = 0;
  let bounced = 0;
  for (const r of recipients) {
    if (r.status === "OPENED") opened += 1;
    else if (r.status === "BOUNCED" || r.status === "FAILED") bounced += 1;
    else if (r.status === "DELIVERED" || r.status === "QUEUED") notOpened += 1;
  }
  return {
    totalRecipients: recipients.length,
    opened,
    notOpened,
    bounced,
  };
};

export default function BulkEmail() {
  const [activeTab, setActiveTab] = useState("compose");
  const [campaigns, setCampaigns] = useState(() => loadStoredCampaigns());

  // Compose & Send state
  const [draftCampaignId, setDraftCampaignId] = useState("");
  const [recipientText, setRecipientText] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [editorMode, setEditorMode] = useState("visual");
  const [htmlBody, setHtmlBody] = useState("");
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSendConfirmOpen, setIsSendConfirmOpen] = useState(false);

  // Tracking state
  const [selectedCampaignId, setSelectedCampaignId] = useState(
    () => loadStoredCampaigns()[0]?._id || ""
  );
  const [trackingSearch, setTrackingSearch] = useState("");
  const [trackingStatus, setTrackingStatus] = useState("ALL");
  const [trackingPage, setTrackingPage] = useState(1);
  const [trackingLimit, setTrackingLimit] = useState(20);
  const [selectedRowIds, setSelectedRowIds] = useState([]);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const parsedRecipients = useMemo(
    () => parseEmailInput(recipientText),
    [recipientText]
  );

  const updateAndPersistCampaigns = useCallback((updater) => {
    setCampaigns((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      persistCampaigns(next);
      return next;
    });
  }, []);

  const handleSaveDraft = () => {
    setIsSavingDraft(true);
    const now = new Date().toISOString();
    const id = draftCampaignId || `draft-${Date.now()}`;
    const recipientRows = parsedRecipients.validEmails.map((email, idx) => ({
      _id: `${id}-r-${idx}`,
      email,
      status: "QUEUED",
      openedAt: null,
      lastActivityAt: now,
    }));

    const draftObj = {
      _id: id,
      fromEmail: fromEmail.trim(),
      subject: subject.trim() || "Untitled draft",
      htmlBody,
      status: "DRAFT",
      totalRecipients: recipientRows.length,
      recipients: recipientRows,
      createdAt: now,
      updatedAt: now,
    };

    updateAndPersistCampaigns((prev) => {
      const exists = prev.some((c) => c._id === id);
      return exists ? prev.map((c) => (c._id === id ? draftObj : c)) : [draftObj, ...prev];
    });
    setDraftCampaignId(id);
    setIsSavingDraft(false);
    toast.success("Draft saved locally");
  };

  const handleConfirmSend = () => {
    setIsSendConfirmOpen(false);
    setIsSending(true);
    const now = new Date().toISOString();
    const id = draftCampaignId || `camp-${Date.now()}`;
    const recipientRows = parsedRecipients.validEmails.map((email, idx) => ({
      _id: `${id}-r-${idx}`,
      email,
      status: "DELIVERED",
      openedAt: null,
      lastActivityAt: now,
    }));

    const campaignObj = {
      _id: id,
      fromEmail: fromEmail.trim(),
      subject: subject.trim(),
      htmlBody,
      status: "COMPLETED",
      totalRecipients: recipientRows.length,
      recipients: recipientRows,
      sentAt: now,
      createdAt: now,
      updatedAt: now,
    };

    updateAndPersistCampaigns((prev) => {
      const exists = prev.some((c) => c._id === id);
      return exists ? prev.map((c) => (c._id === id ? campaignObj : c)) : [campaignObj, ...prev];
    });
    setDraftCampaignId("");
    setSelectedCampaignId(id);
    setTrackingPage(1);
    setIsSending(false);
    setActiveTab("tracking");
    toast.success("Campaign saved to Email Tracking (frontend preview)");
  };

  const activeCampaign = useMemo(
    () =>
      campaigns.find((c) => String(c._id) === String(selectedCampaignId)) ||
      campaigns[0] ||
      null,
    [campaigns, selectedCampaignId]
  );

  const trackingStats = useMemo(
    () => computeStats(activeCampaign?.recipients || []),
    [activeCampaign]
  );

  const filteredRecipients = useMemo(() => {
    const list = activeCampaign?.recipients || [];
    const q = trackingSearch.trim().toLowerCase();
    return list.filter((row) => {
      if (q && !String(row.email || "").toLowerCase().includes(q)) return false;
      if (trackingStatus === "ALL") return true;
      if (trackingStatus === "NOT_OPENED") {
        return row.status === "DELIVERED" || row.status === "QUEUED";
      }
      if (trackingStatus === "BOUNCED") {
        return row.status === "BOUNCED" || row.status === "FAILED";
      }
      return row.status === trackingStatus;
    });
  }, [activeCampaign, trackingSearch, trackingStatus]);

  const paginatedRecipients = useMemo(() => {
    const start = (trackingPage - 1) * trackingLimit;
    return filteredRecipients.slice(start, start + trackingLimit);
  }, [filteredRecipients, trackingPage, trackingLimit]);

  const handleConfirmDeleteRows = () => {
    if (!activeCampaign || selectedRowIds.length === 0) return;
    const idSet = new Set(selectedRowIds);
    updateAndPersistCampaigns((prev) =>
      prev.map((c) => {
        if (c._id !== activeCampaign._id) return c;
        const nextRecipients = (c.recipients || []).filter((r) => !idSet.has(String(r._id)));
        return {
          ...c,
          recipients: nextRecipients,
          totalRecipients: nextRecipients.length,
        };
      })
    );
    setSelectedRowIds([]);
    setIsDeleteConfirmOpen(false);
    toast.success("Selected rows deleted");
  };

  const handleExportCsv = () => {
    if (filteredRecipients.length === 0) {
      toast.error("No recipients to export");
      return;
    }
    const headers = ["Email Address", "Status", "Opened At", "Last Activity"];
    const rows = filteredRecipients.map((r) => [
      r.email,
      r.status,
      r.openedAt || "—",
      r.lastActivityAt || "—",
    ]);
    exportToCsv(
      `bulk-email-tracking-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="w-full space-y-5 pb-10">
      {/* HERO BANNER HEADER (Admin Blue Theme with Envelope-to-Plane Illustration) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#012C95] via-[#0B47BF] to-[#165DF5] p-5 sm:p-6 text-white shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#ffffff24_1px,transparent_1px)] [background-size:18px_18px] opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-24 -bottom-16 h-40 w-40 rounded-full bg-[#60A5FA]/20 blur-2xl"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-inner">
              <Mail className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                  Bulk Emails
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10.5px] font-semibold tracking-wide text-blue-50">
                  <Users className="w-3 h-3" />
                  Up to 1,00,000 Recipients
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-blue-100/95 mt-1">
                Send one email to your selected audience and track delivery, opens, and recipient engagement.
              </p>
            </div>
          </div>

          {/* Decorative Envelope -> Dashed Path -> Paper Plane Illustration */}
          <div className="hidden md:flex items-center gap-3 shrink-0 pr-2" aria-hidden="true">
            <svg
              width="190"
              height="52"
              viewBox="0 0 190 52"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="opacity-85"
            >
              <rect
                x="4"
                y="12"
                width="36"
                height="26"
                rx="5"
                fill="rgba(255,255,255,0.14)"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="1.5"
              />
              <path
                d="M6 15L22 27L38 15"
                stroke="rgba(255,255,255,0.65)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M46 28C72 10 105 44 136 22"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <path
                d="M144 21L180 8L165 40L157 26L144 21Z"
                fill="rgba(255,255,255,0.9)"
              />
              <path
                d="M180 8L157 26"
                stroke="#0B47BF"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* SEGMENTED NAVIGATION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("compose")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-[13px] font-semibold transition cursor-pointer ${
              activeTab === "compose"
                ? "bg-[#165DF5] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Compose &amp; Send</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("tracking")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-[13px] font-semibold transition cursor-pointer ${
              activeTab === "tracking"
                ? "bg-[#165DF5] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Email Tracking</span>
            {campaigns.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  activeTab === "tracking"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {campaigns.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          {draftCampaignId ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-700 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Editing Local Draft
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200/80 text-slate-600 font-medium">
              {campaigns.length} Saved {campaigns.length === 1 ? "Campaign" : "Campaigns"}
            </span>
          )}
        </div>
      </div>

      {activeTab === "compose" ? (
        <ComposeSendTab
          recipientText={recipientText}
          onRecipientTextChange={setRecipientText}
          parsedRecipients={parsedRecipients}
          fromEmail={fromEmail}
          onFromEmailChange={setFromEmail}
          subject={subject}
          onSubjectChange={setSubject}
          editorMode={editorMode}
          onEditorModeChange={setEditorMode}
          htmlBody={htmlBody}
          onHtmlBodyChange={setHtmlBody}
          isSavingDraft={isSavingDraft}
          isSending={isSending}
          onSaveDraft={handleSaveDraft}
          onRequestSend={() => setIsSendConfirmOpen(true)}
        />
      ) : (
        <EmailTrackingTab
          campaigns={campaigns}
          selectedCampaignId={activeCampaign?._id || ""}
          onSelectCampaign={(id) => {
            setSelectedCampaignId(id);
            setSelectedRowIds([]);
            setTrackingPage(1);
          }}
          stats={trackingStats}
          recipients={paginatedRecipients}
          search={trackingSearch}
          onSearchChange={(val) => {
            setTrackingSearch(val);
            setTrackingPage(1);
          }}
          statusFilter={trackingStatus}
          onStatusFilterChange={(val) => {
            setTrackingStatus(val);
            setTrackingPage(1);
          }}
          selectedIds={selectedRowIds}
          onToggleSelectAll={() => {
            const allIds = paginatedRecipients.map((r) => String(r._id));
            const allChecked =
              allIds.length > 0 &&
              allIds.every((id) => selectedRowIds.includes(id));
            setSelectedRowIds(allChecked ? [] : allIds);
          }}
          onToggleSelectRow={(id) => {
            setSelectedRowIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            );
          }}
          onRequestDeleteSelected={() => setIsDeleteConfirmOpen(true)}
          onExportCsv={handleExportCsv}
          onRefresh={() => setCampaigns(loadStoredCampaigns())}
          isLoading={false}
          currentPage={trackingPage}
          totalItems={filteredRecipients.length}
          rowsPerPage={trackingLimit}
          onPageChange={setTrackingPage}
          onRowsPerPageChange={(size) => {
            setTrackingLimit(Number(size));
            setTrackingPage(1);
          }}
        />
      )}

      <ConfirmModal
        isOpen={isSendConfirmOpen}
        onClose={() => setIsSendConfirmOpen(false)}
        onConfirm={handleConfirmSend}
        isLoading={isSending}
        variant="primary"
        title="Send Bulk Email Campaign"
        message={`Are you sure you want to send "${subject.trim()}" to ${parsedRecipients.validEmails.length.toLocaleString("en-IN")} recipients?`}
        confirmLabel="Yes, Send Email"
      />

      <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDeleteRows}
        variant="danger"
        title="Delete Selected Recipients"
        message={`Are you sure you want to delete ${selectedRowIds.length} selected recipient row(s) from tracking?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
