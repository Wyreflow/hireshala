import { useState, useMemo, useCallback } from "react";
import toast from "react-hot-toast";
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
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>

          <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
            Send one email to your selected audience and track recipient activity.
          </p>
        </div>

        <span className="px-3 py-1 rounded-full bg-[#EFF5FF] text-[#165DF5] text-[11px] font-bold tracking-wide">
          1–100,000 RECIPIENTS
        </span>
      </div>

      {/* TABS */}
      <div className="border-b border-slate-200 flex items-center gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("compose")}
          className={`pb-2.5 text-xs sm:text-[13px] font-semibold border-b-2 transition cursor-pointer ${activeTab === "compose"
            ? "border-[#165DF5] text-[#165DF5]"
            : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
        >
          Compose &amp; Send
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tracking")}
          className={`pb-2.5 text-xs sm:text-[13px] font-semibold border-b-2 transition cursor-pointer ${activeTab === "tracking"
            ? "border-[#165DF5] text-[#165DF5]"
            : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
        >
          Email Tracking
        </button>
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
