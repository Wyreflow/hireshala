import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import toast from "react-hot-toast";
import { AdminModal } from "../../../../components/admin/common";
import {
  extractEmailsFromCsvText,
  MAX_BULK_RECIPIENTS,
} from "../utils/emailListParser";

export default function ComposeSendTab({
  recipientText,
  onRecipientTextChange,
  parsedRecipients,
  fromEmail,
  onFromEmailChange,
  subject,
  onSubjectChange,
  editorMode,
  onEditorModeChange,
  htmlBody,
  onHtmlBodyChange,
  isSavingDraft,
  isSending,
  onSaveDraft,
  onRequestSend,
}) {
  const fileInputRef = useRef(null);
  const visualEditorRef = useRef(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (
      editorMode === "visual" &&
      visualEditorRef.current &&
      visualEditorRef.current.innerHTML !== htmlBody
    ) {
      visualEditorRef.current.innerHTML = htmlBody;
    }
  }, [editorMode, htmlBody]);

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const extracted = extractEmailsFromCsvText(text);
      if (extracted.length === 0) {
        toast.error("No email addresses found in the uploaded CSV.");
        return;
      }
      const merged = recipientText.trim()
        ? `${recipientText.trim()}\n${extracted.join("\n")}`
        : extracted.join("\n");
      onRecipientTextChange(merged);
      toast.success(`Imported ${extracted.length.toLocaleString("en-IN")} entries from CSV`);
    } catch {
      toast.error("Failed to read CSV file.");
    }
  };

  const applyFormat = (command, value = null) => {
    if (editorMode !== "visual") return;
    visualEditorRef.current?.focus();
    document.execCommand(command, false, value);
    if (visualEditorRef.current) {
      onHtmlBodyChange(visualEditorRef.current.innerHTML);
    }
  };

  const handleAddLink = () => {
    const url = window.prompt("Enter link URL (https://...)");
    if (!url) return;
    applyFormat("createLink", url.trim());
  };

  const handleModeSwitch = (nextMode) => {
    if (nextMode === editorMode) return;
    if (nextMode === "visual" && visualEditorRef.current) {
      visualEditorRef.current.innerHTML = htmlBody;
    }
    onEditorModeChange(nextMode);
  };

  const validCount = parsedRecipients.validEmails.length;
  const hasBodyText = Boolean(
    htmlBody
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ")
      .trim()
  );
  const isReady =
    validCount > 0 &&
    !parsedRecipients.exceededLimit &&
    Boolean(subject.trim()) &&
    hasBodyText;

  return (
    <div className="space-y-5">
      {/* 1. ADD RECIPIENTS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">1. Add recipients</h2>
          <p className="text-xs text-slate-500 mt-1">
            Paste email addresses separated by commas, spaces or new lines, or upload a CSV file with an email column.
          </p>
        </div>

        <div>
          <label
            htmlFor="bulk-email-recipients"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Recipient email addresses
          </label>
          <textarea
            id="bulk-email-recipients"
            rows={4}
            value={recipientText}
            onChange={(e) => onRecipientTextChange(e.target.value)}
            placeholder={"name@example.com\nanother@example.com\nthird@example.com"}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="hidden"
              onChange={handleCsvUpload}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Upload size={13} />
              <span>Upload CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onRecipientTextChange("")}
              disabled={!recipientText}
              className="text-xs font-semibold text-[#165DF5] hover:text-[#1249C7] disabled:text-slate-400 cursor-pointer disabled:cursor-default"
            >
              Clear list
            </button>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-700">
              {validCount.toLocaleString("en-IN")}
            </span>{" "}
            valid · {parsedRecipients.invalidCount.toLocaleString("en-IN")} invalid ·{" "}
            {parsedRecipients.duplicateCount.toLocaleString("en-IN")} duplicates
          </div>
        </div>

        <div className="rounded-xl border border-blue-200/80 bg-[#EFF5FF] px-3.5 py-2.5 text-xs text-[#1E40AF]">
          Only email people who have agreed to receive your messages. Unsubscribed, bounced and complaint addresses must be excluded before sending. Maximum{" "}
          {MAX_BULK_RECIPIENTS.toLocaleString("en-IN")} unique valid addresses per campaign.
        </div>
      </section>

      {/* 2. WRITE YOUR EMAIL */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">2. Write your email</h2>
          <p className="text-xs text-slate-500 mt-1">
            Add a subject and paste formatted content from Microsoft Word, or switch to HTML to paste your email code.
          </p>
        </div>

        <div>
          <label
            htmlFor="bulk-email-from"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            From email <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <input
            id="bulk-email-from"
            type="email"
            value={fromEmail}
            onChange={(e) => onFromEmailChange(e.target.value)}
            placeholder="careers@wyreflow.com"
            maxLength={150}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Leave blank to send from the default configured sender address.
          </p>
        </div>

        <div>
          <label
            htmlFor="bulk-email-subject"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Email subject <span className="text-rose-500">*</span>
          </label>
          <input
            id="bulk-email-subject"
            type="text"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            placeholder="Enter your email subject"
            maxLength={300}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
          />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700">
              Email body <span className="text-rose-500">*</span>
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleModeSwitch("visual")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  editorMode === "visual"
                    ? "bg-[#EFF5FF] text-[#165DF5] border-[#BFDBFE]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Visual editor
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("html")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  editorMode === "html"
                    ? "bg-[#EFF5FF] text-[#165DF5] border-[#BFDBFE]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                HTML code
              </button>
            </div>
          </div>

          {editorMode === "visual" ? (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => applyFormat("bold")}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => applyFormat("italic")}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs italic text-slate-700 cursor-pointer"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => applyFormat("underline")}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs underline text-slate-700 cursor-pointer"
                >
                  U
                </button>
                <button
                  type="button"
                  onClick={() => applyFormat("insertUnorderedList")}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  • List
                </button>
                <button
                  type="button"
                  onClick={() => applyFormat("insertOrderedList")}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  1. List
                </button>
                <button
                  type="button"
                  onClick={handleAddLink}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Add link
                </button>
                <button
                  type="button"
                  onClick={() => applyFormat("removeFormat")}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Clear format
                </button>
              </div>
              <div
                ref={visualEditorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => onHtmlBodyChange(e.currentTarget.innerHTML)}
                data-placeholder="Paste your email from Word or start writing here..."
                className="min-h-[190px] max-h-[420px] overflow-y-auto px-3.5 py-3 text-xs sm:text-[13px] text-slate-800 focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
              />
            </div>
          ) : (
            <textarea
              rows={9}
              value={htmlBody}
              onChange={(e) => onHtmlBodyChange(e.target.value)}
              placeholder="<h1>Hello!</h1><p>Paste your HTML email template here...</p>"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
            />
          )}
          <p className="text-[11px] text-slate-500 mt-1.5">
            Tip: Word formatting can be pasted directly into the visual editor. Use HTML mode for complete HTML email templates.
          </p>
        </div>
      </section>

      {/* 3. REVIEW & SEND */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">3. Review &amp; send</h2>
          <p className="text-xs text-slate-500 mt-1">
            Review the audience count and message before sending. Large campaigns should be confirmed by an authorized admin.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <span className="block text-[11px] text-slate-500">Ready to send</span>
            <span className="text-base font-bold text-slate-900 tabular-nums">
              {validCount.toLocaleString("en-IN")} {validCount === 1 ? "recipient" : "recipients"}
            </span>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              isReady
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-500 border-slate-200"
            }`}
          >
            {isSending ? "Sending..." : isReady ? "Ready" : "Not ready"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Preview email
          </button>
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={isSavingDraft || isSending}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-60"
          >
            {isSavingDraft ? "Saving..." : "Save draft"}
          </button>
          <button
            type="button"
            onClick={onRequestSend}
            disabled={!isReady || isSending}
            className="px-5 py-2 rounded-xl bg-[#165DF5] hover:bg-[#1249C7] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSending ? "Sending..." : "Send email"}
          </button>
        </div>
      </section>

      <AdminModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title="Email Preview"
        subtitle={subject.trim() || "No subject entered"}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
            <div>
              <span className="font-semibold text-slate-700">From:</span>{" "}
              {fromEmail.trim() || "Default configured sender"}
            </div>
            <div>
              <span className="font-semibold text-slate-700">Subject:</span>{" "}
              {subject.trim() || "—"}
            </div>
            <div>
              <span className="font-semibold text-slate-700">Recipients:</span>{" "}
              {validCount.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 min-h-[200px] text-sm text-slate-800 overflow-x-auto">
            {hasBodyText ? (
              <div dangerouslySetInnerHTML={{ __html: htmlBody }} />
            ) : (
              <p className="text-slate-400 text-xs">No email body content yet.</p>
            )}
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
