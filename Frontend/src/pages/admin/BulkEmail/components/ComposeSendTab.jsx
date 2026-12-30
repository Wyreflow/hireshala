import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  Code2,
  Eye,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Mail,
  PenLine,
  RemoveFormatting,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Underline,
  Upload,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminModal } from "../../../../components/admin/common";
import {
  extractEmailsFromCsvText,
  MAX_BULK_RECIPIENTS,
} from "../utils/emailListParser";
import { sanitizeHtml } from "../../../../utils/helper/sanitizeHtml";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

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
    const safeBody = sanitizeHtml(htmlBody);
    if (
      editorMode === "visual" &&
      visualEditorRef.current &&
      visualEditorRef.current.innerHTML !== safeBody
    ) {
      visualEditorRef.current.innerHTML = safeBody;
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
    const trimmed = url.trim();
    const safeHref =
      safeExternalUrl(trimmed) ||
      (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed) ? trimmed : null);
    if (!safeHref) {
      toast.error("Please enter a valid http://, https://, or mailto: URL.");
      return;
    }
    applyFormat("createLink", safeHref);
  };

  const handleModeSwitch = (nextMode) => {
    if (nextMode === editorMode) return;
    if (nextMode === "visual" && visualEditorRef.current) {
      visualEditorRef.current.innerHTML = sanitizeHtml(htmlBody);
    }
    onEditorModeChange(nextMode);
  };

  const scrollToSection = (sectionId) => {
    if (typeof document === "undefined") return;
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const validCount = parsedRecipients.validEmails.length;
  const bodyPlainText = htmlBody
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
  const hasBodyText = Boolean(bodyPlainText);
  const wordCount = bodyPlainText ? bodyPlainText.split(" ").length : 0;

  const step1Done = validCount > 0 && !parsedRecipients.exceededLimit;
  const step2SubjectDone = Boolean(subject.trim());
  const step2Done = step2SubjectDone && hasBodyText;
  const isReady = step1Done && step2Done;

  const completedChecks = [step1Done, step2SubjectDone, hasBodyText].filter(Boolean).length;
  const readinessPct = Math.round((completedChecks / 3) * 100);
  const previewEmails = parsedRecipients.validEmails.slice(0, 4);
  const remainingPreviewCount = Math.max(0, validCount - previewEmails.length);

  const steps = [
    {
      num: 1,
      id: "bulk-step-recipients",
      title: "Recipients",
      subtitle: "Add recipient email addresses",
      done: step1Done,
      active: !step1Done,
    },
    {
      num: 2,
      id: "bulk-step-compose",
      title: "Compose Email",
      subtitle: "Write your email content",
      done: step2Done,
      active: step1Done && !step2Done,
    },
    {
      num: 3,
      id: "bulk-step-review",
      title: "Review & Send",
      subtitle: "Check and send your campaign",
      done: false,
      active: isReady,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* LEFT STICKY STEPPER + READINESS CARD */}
        <aside className="w-full lg:w-68 shrink-0 lg:sticky lg:top-4 space-y-3">
          <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs">
            {/* Progress Header */}
            <div className="bg-[#F8FAFF] border-b border-slate-200/80 px-4 py-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="text-slate-600 uppercase tracking-wider">
                  Campaign Setup
                </span>
                <span className="text-[#165DF5] tabular-nums">{readinessPct}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#012C95] to-[#165DF5] transition-all duration-300"
                  style={{ width: `${readinessPct}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 space-y-1">
              {steps.map((step, idx) => {
                const isLast = idx === steps.length - 1;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => scrollToSection(step.id)}
                    className={`w-full flex items-start gap-3 text-left p-2 rounded-lg transition cursor-pointer ${
                      step.active
                        ? "bg-[#EFF5FF] ring-1 ring-[#BFDBFE]/80"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-col items-center shrink-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border transition ${
                          step.done
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : step.active
                              ? "bg-[#165DF5] text-white border-[#165DF5] shadow-2xs"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                        }`}
                      >
                        {step.done ? <Check className="w-3.5 h-3.5" /> : step.num}
                      </span>
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className={`w-0.5 h-5 mt-1 rounded-full ${
                            step.done ? "bg-emerald-300" : "bg-slate-200"
                          }`}
                        />
                      )}
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <p
                        className={`text-xs font-semibold ${
                          step.active || step.done ? "text-slate-900" : "text-slate-600"
                        }`}
                      >
                        {step.title}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        {step.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Live Checklist & Quick Preview */}
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 space-y-2.5 text-[11px]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Valid Recipients</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {validCount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Subject Line</span>
                  <span
                    className={`font-semibold ${
                      step2SubjectDone ? "text-emerald-600" : "text-slate-400"
                    }`}
                  >
                    {step2SubjectDone ? "Added" : "Missing"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Email Body</span>
                  <span
                    className={`font-semibold ${
                      hasBodyText ? "text-emerald-600" : "text-slate-400"
                    }`}
                  >
                    {hasBodyText ? `${wordCount} words` : "Empty"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#165DF5]" />
                <span>Quick Preview</span>
              </button>
            </div>
          </div>
        </aside>

        {/* RIGHT WORKSPACE CARDS */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* 1. ADD RECIPIENTS */}
          <section
            id="bulk-step-recipients"
            className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden scroll-mt-4"
          >
            <div className="bg-[#F8FAFF] border-b border-slate-200/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EFF5FF] border border-[#BFDBFE]/80 text-[#165DF5] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-[14.5px] font-bold text-slate-900">
                    1. Add recipients
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Paste email addresses separated by commas, spaces or new lines, or upload a CSV file with an email column.
                  </p>
                </div>
              </div>

              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${
                  step1Done
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-white text-slate-500 border-slate-200"
                }`}
              >
                {validCount.toLocaleString("en-IN")} valid
              </span>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF5FF] text-xs font-semibold text-[#165DF5]">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Enter Emails</span>
                  </span>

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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 hover:bg-white hover:border-[#165DF5] hover:text-[#165DF5] text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <Upload size={13} />
                    <span>Upload CSV</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onRecipientTextChange("")}
                  disabled={!recipientText}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:text-slate-400 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-default"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear list</span>
                </button>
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
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/35 focus:bg-white px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
                />
              </div>

              {previewEmails.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 mr-1">
                    Detected:
                  </span>
                  {previewEmails.map((email) => (
                    <span
                      key={email}
                      className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[11px] font-mono text-slate-700"
                    >
                      {email}
                    </span>
                  ))}
                  {remainingPreviewCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#EFF5FF] border border-[#BFDBFE]/80 text-[11px] font-semibold text-[#165DF5] tabular-nums">
                      +{remainingPreviewCount.toLocaleString("en-IN")} more
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-blue-200/80 bg-[#EFF5FF]/80 px-3.5 py-2.5 text-xs text-[#1E40AF]">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#165DF5] shrink-0 mt-0.5" />
                  <span>
                    Only email people who have agreed to receive your messages. Unsubscribed, bounced and complaint addresses must be excluded before sending. Maximum{" "}
                    {MAX_BULK_RECIPIENTS.toLocaleString("en-IN")} unique valid addresses per campaign.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums shrink-0 whitespace-nowrap">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 font-semibold text-emerald-700">
                    {validCount.toLocaleString("en-IN")} valid
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border font-medium ${
                      parsedRecipients.invalidCount > 0
                        ? "bg-rose-50 border-rose-200 text-rose-700"
                        : "bg-white/90 border-slate-200 text-slate-500"
                    }`}
                  >
                    {parsedRecipients.invalidCount.toLocaleString("en-IN")} invalid
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/90 border border-slate-200 text-slate-500 font-medium">
                    {parsedRecipients.duplicateCount.toLocaleString("en-IN")} duplicates
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 2. WRITE YOUR EMAIL */}
          <section
            id="bulk-step-compose"
            className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden scroll-mt-4"
          >
            <div className="bg-[#F8FAFF] border-b border-slate-200/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EFF5FF] border border-[#BFDBFE]/80 text-[#165DF5] flex items-center justify-center shrink-0">
                  <PenLine className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-[14.5px] font-bold text-slate-900">
                    2. Write your email
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add a subject and paste formatted content from Microsoft Word, or switch to HTML to paste your email code.
                  </p>
                </div>
              </div>

              <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-600 tabular-nums">
                {wordCount} {wordCount === 1 ? "word" : "words"}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="bulk-email-from"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    From email <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bulk-email-from"
                      type="email"
                      value={fromEmail}
                      onChange={(e) => onFromEmailChange(e.target.value)}
                      placeholder="careers@wyreflow.com"
                      maxLength={150}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/35 focus:bg-white pl-9 pr-3.5 py-2 text-xs sm:text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Leave blank to send from the default configured sender address.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="bulk-email-subject"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Email subject <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      {subject.length}/300
                    </span>
                  </div>
                  <input
                    id="bulk-email-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => onSubjectChange(e.target.value)}
                    placeholder="Enter your email subject"
                    maxLength={300}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/35 focus:bg-white px-3.5 py-2 text-xs sm:text-[13px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Email body <span className="text-rose-500">*</span>
                  </span>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => handleModeSwitch("visual")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                        editorMode === "visual"
                          ? "bg-white text-[#165DF5] shadow-2xs border border-[#BFDBFE]/70"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <PenLine className="w-3 h-3" />
                      <span>Visual editor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeSwitch("html")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                        editorMode === "html"
                          ? "bg-white text-[#165DF5] shadow-2xs border border-[#BFDBFE]/70"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      <span>HTML code</span>
                    </button>
                  </div>
                </div>

                {editorMode === "visual" ? (
                  <div className="rounded-lg border border-slate-200 overflow-hidden bg-white focus-within:border-[#165DF5] focus-within:ring-2 focus-within:ring-[#165DF5]/15 transition">
                    <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-slate-200 bg-slate-50/80">
                      <button
                        type="button"
                        onClick={() => applyFormat("bold")}
                        title="Bold"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat("italic")}
                        title="Italic"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs text-slate-700 cursor-pointer"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat("underline")}
                        title="Underline"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs text-slate-700 cursor-pointer"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-px h-4 bg-slate-200 mx-0.5" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => applyFormat("insertUnorderedList")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>List</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat("insertOrderedList")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                        <span>Numbered</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddLink}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Add link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat("removeFormat")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer ml-auto"
                      >
                        <RemoveFormatting className="w-3.5 h-3.5" />
                        <span>Clear format</span>
                      </button>
                    </div>
                    <div
                      ref={visualEditorRef}
                      contentEditable
                      suppressContentEditableWarning
                      onInput={(e) => onHtmlBodyChange(e.currentTarget.innerHTML)}
                      data-placeholder="Paste your email from Word or start writing here..."
                      className="min-h-[210px] max-h-[420px] overflow-y-auto px-3.5 py-3 text-xs sm:text-[13px] text-slate-800 focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
                    />
                    <div className="flex items-center justify-between px-3.5 py-1.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-400">
                      <span>Mode: Visual Rich Text</span>
                      <span className="tabular-nums">{wordCount} words</span>
                    </div>
                  </div>
                ) : (
                  <textarea
                    rows={10}
                    value={htmlBody}
                    onChange={(e) => onHtmlBodyChange(e.target.value)}
                    placeholder="<h1>Hello!</h1><p>Paste your HTML email template here...</p>"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/35 focus:bg-white px-3.5 py-2.5 font-mono text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/15 focus:border-[#165DF5] transition"
                  />
                )}
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Tip: Word formatting can be pasted directly into the visual editor. Use HTML mode for complete HTML email templates.
                </p>
              </div>
            </div>
          </section>

          {/* 3. REVIEW & SEND */}
          <section
            id="bulk-step-review"
            className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden scroll-mt-4"
          >
            <div className="bg-[#F8FAFF] border-b border-slate-200/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EFF5FF] border border-[#BFDBFE]/80 text-[#165DF5] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-[14.5px] font-bold text-slate-900">
                    3. Review &amp; send
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review the audience count and message before sending. Large campaigns should be confirmed by an authorized admin.
                  </p>
                </div>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                  isReady
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-100 text-slate-500 border-slate-200"
                }`}
              >
                {isSending ? "Sending..." : isReady ? "Ready to Send" : "Not ready"}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    step1Done
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  <Check className="w-3 h-3" />
                  Recipients ({validCount.toLocaleString("en-IN")})
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    step2SubjectDone
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  <Check className="w-3 h-3" />
                  Subject
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    hasBodyText
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  <Check className="w-3 h-3" />
                  Email Body
                </span>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-6">
                  <div>
                    <span className="block text-[11px] text-slate-500">Ready to send</span>
                    <span className="text-base font-bold text-slate-900 tabular-nums">
                      {validCount.toLocaleString("en-IN")}{" "}
                      {validCount === 1 ? "recipient" : "recipients"}
                    </span>
                  </div>
                  <div className="hidden sm:block h-8 w-px bg-slate-200" aria-hidden="true" />
                  <div className="hidden sm:block">
                    <span className="block text-[11px] text-slate-500">Sender</span>
                    <span className="text-xs font-semibold text-slate-700">
                      {fromEmail.trim() || "Default configured sender"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={onSaveDraft}
                    disabled={isSavingDraft || isSending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5 text-slate-500" />
                    <span>{isSavingDraft ? "Saving..." : "Save draft"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#165DF5]" />
                    <span>Preview email</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRequestSend}
                    disabled={!isReady || isSending}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-gradient-to-r from-[#012C95] to-[#165DF5] hover:from-[#01247A] hover:to-[#1249C7] text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSending ? "Sending..." : "Send email"}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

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
              <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(htmlBody) }} />
            ) : (
              <p className="text-slate-400 text-xs">No email body content yet.</p>
            )}
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
