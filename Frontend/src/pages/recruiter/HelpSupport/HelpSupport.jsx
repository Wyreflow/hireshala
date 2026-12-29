import { useState, useEffect, useMemo } from "react";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import {
  Plus,
  Search,
  X,
  ChevronDown,
  ArrowRight,
  Ticket,
  Tag,
  Calendar,
  FileText,
  Copy,
  Check,
  Mail,
  MessageSquarePlus,
} from "lucide-react";
import toast from "react-hot-toast";
import { getTickets } from "../../../services/candidate/recruiter-support-tickets";
import CommonPagination from "../../../components/admin/common/CommonPagination";
import { RecruiterPageHeader } from "../common";
import RaiseNewTicket from "../Settings/components/RaiseNewTicket";
import SupportRequestSuccess from "../Settings/components/SupportRequestSuccess";

// Categories mirror the backend ticket enum (same contract used by Settings > Security & Ticket Desk)
const CATEGORIES = [
  { label: "Select category", value: "" },
  { label: "Job Posting Issue", value: "JOB_POSTING" },
  { label: "Candidate Screening Issue", value: "CANDIDATE_SCREENING" },
  { label: "Profile Verification Issue", value: "PROFILE_VERIFICATION" },
  { label: "Other", value: "OTHER" },
];

const CATEGORY_LABELS = CATEGORIES.reduce((acc, c) => {
  if (c.value) acc[c.value] = c.label;
  return acc;
}, {});

export default function HelpSupport() {
  const scheduleTimeout = useSafeTimeout();
  const [tickets, setTickets] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  // Modal States
  const [isRaiseModalOpen, setIsRaiseModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [copiedTicketId, setCopiedTicketId] = useState(false);

  const handleCopyTicketId = (ticketId) => {
    if (!ticketId) return;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(ticketId);
    }
    setCopiedTicketId(true);
    toast.success(`Copied ${ticketId}`);
    scheduleTimeout(() => setCopiedTicketId(false), 1800);
  };

  // Scroll to top on page mount
  useEffect(() => {
    window.scrollTo(0, 0);
    const mainEl = document.querySelector("main");
    if (mainEl) {
      mainEl.scrollTop = 0;
    }
  }, []);

  // Fetch real tickets from the backend
  useEffect(() => {
    const fetchBackendTickets = async () => {
      try {
        const res = await getTickets(1, 20);
        if (!res?.success) {
          setTickets([]);
          toast.error(res?.message || "Could not load your support tickets from the server.");
          return;
        }
        const rawList = Array.isArray(res?.data)
          ? res.data
          : (Array.isArray(res?.data?.data)
              ? res.data.data
              : (Array.isArray(res?.data?.data?.tickets)
                  ? res.data.data.tickets
                  : (Array.isArray(res?.data?.tickets) ? res.data.tickets : [])));

        const formatted = rawList.map((t) => ({
          id: t.ticketNumber || t.id || t._id || "HS-N/A",
          subject: t.subject || "Support Ticket",
          category:
            t.category === "OTHER" && t.customCategory
              ? t.customCategory
              : CATEGORY_LABELS[t.category] || t.category || "General",
          status: (t.status === "RESOLVED" || t.status === "resolved" || t.status === "CLOSED" || t.status === "closed") ? "Closed" : "Open",
          message: t.message || t.description || "",
          createdAt: t.createdAt ? new Date(t.createdAt).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "Recently",
        }));
        setTickets(formatted);
      } catch {
        setTickets([]);
        toast.error("Could not load your support tickets from the server.");
      }
    };
    void fetchBackendTickets();
  }, []);

  // Stats calculation
  const totalTicketsCount = tickets.length;
  const openTicketsCount = tickets.filter((t) => t.status === "Open" || t.status === "In Progress").length;
  const closedTicketsCount = tickets.filter((t) => t.status === "Closed" || t.status === "Resolved").length;

  // Search & Filter
  const filteredTickets = tickets.filter((ticket) => {
    const matchesSearch =
      ticket.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.category.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "All"
        ? true
        : statusFilter === "Open"
          ? ticket.status === "Open" || ticket.status === "In Progress"
          : statusFilter === "Closed"
            ? ticket.status === "Closed" || ticket.status === "Resolved"
            : true;

    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedTickets = useMemo(() => {
    const start = (safeCurrentPage - 1) * itemsPerPage;
    return filteredTickets.slice(start, start + itemsPerPage);
  }, [filteredTickets, safeCurrentPage, itemsPerPage]);

  const handleTicketCreated = (ticket, formData, ticketSummary) => {
    const category = ticket?.category || formData.category;
    const customCategory =
      ticket?.customCategory ||
      (category === "OTHER" ? formData.customCategory?.trim() : "");
    const createdAt = ticket?.createdAt ? new Date(ticket.createdAt) : new Date();

    setTickets((prev) => [
      {
        id: ticket?.ticketNumber || ticket?.ticketId || ticket?._id || "HS-N/A",
        subject: ticket?.subject || formData.subject,
        category:
          category === "OTHER" && customCategory
            ? customCategory
            : CATEGORY_LABELS[category] || category,
        status: "Open",
        message: ticket?.description || formData.description,
        createdAt: createdAt.toLocaleDateString("en-US", {
          month: "short",
          day: "2-digit",
          year: "numeric",
        }),
      },
      ...prev,
    ]);
    setSubmittedTicket(ticketSummary);
    setIsRaiseModalOpen(false);
    setIsSuccessModalOpen(true);
  };

  const handleEmailSupportClick = (e) => {
    e.preventDefault();
    const mailtoUrl = "mailto:support@Hireshala.com?subject=Recruiter%20Support%20Request";
    const gmailUrl = "https://mail.google.com/mail/?view=cm&fs=1&to=support@Hireshala.com&su=Recruiter%20Support%20Request";

    // Copy email to clipboard & show toast confirmation
    if (navigator.clipboard) {
      void navigator.clipboard.writeText("support@Hireshala.com");
    }
    toast.success("Opening Email support (support@Hireshala.com)...");

    // Open Gmail web compose in a new tab
    window.open(gmailUrl, "_blank", "noopener,noreferrer");

    // Fallback: Trigger native desktop mail app as well
    scheduleTimeout(() => {
      window.location.href = mailtoUrl;
    }, 100);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 sm:p-6 lg:p-8 font-inter">
      {/* Top Header */}
      <div className="mb-6">
        <RecruiterPageHeader
          title="Help & Support"
          subtitle="Get help with your recruiter account, jobs, applications and verification."
          action={{
            onClick: () => setIsRaiseModalOpen(true),
            label: "Raise New Ticket",
            icon: Plus,
          }}
        />
      </div>

      {/* Top Cards Section (Grid 2 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Card 1: Hireshala Support */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 mb-1">Hireshala Support</h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              Need help with your recruiter account? Raise a support ticket and our team will review your request.
            </p>
          </div>

          <div className="bg-[#EEF4FF]/70 border border-[#D0E2FF] rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mt-5">
            <div>
              <p className="text-xs font-medium text-slate-500">Support Email</p>
              <a
                href="mailto:support@Hireshala.com?subject=Recruiter%20Support%20Request"
                onClick={handleEmailSupportClick}
                className="text-sm font-semibold text-[#1D61E7] mt-0.5 hover:underline block cursor-pointer"
              >
                support@Hireshala.com
              </a>
            </div>
            <a
              href="mailto:support@Hireshala.com?subject=Recruiter%20Support%20Request"
              onClick={handleEmailSupportClick}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D61E7] hover:underline cursor-pointer"
            >
              <span>Email Support</span>
              <ArrowRight size={16} />
            </a>
          </div>
        </div>

        {/* Card 2: Ticket Overview */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 mb-1">Ticket Overview</h2>
            <p className="text-sm text-slate-500">Track your support requests.</p>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-5">
            {/* Stat 1: Total */}
            <div className="border border-slate-200/80 rounded-xl p-3.5 bg-slate-50/50">
              <p className="text-xs text-slate-500 font-medium">Total Tickets</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{totalTicketsCount}</p>

            </div>
            {/* Stat 2: Open */}
            <div className="border border-slate-200/80 rounded-xl p-3.5 bg-slate-50/50">
              <p className="text-xs text-slate-500 font-medium">Open</p>
              <p className="text-2xl font-bold text-[#1D61E7] mt-1">{openTicketsCount}</p>

            </div>
            {/* Stat 3: Closed */}
            <div className="border border-slate-200/80 rounded-xl p-3.5 bg-slate-50/50">
              <p className="text-xs text-slate-500 font-medium">Closed</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{closedTicketsCount}</p>

            </div>
          </div>
        </div>
      </div>

      {/* Main Card: My Support Tickets */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
        {/* Card Header + Controls */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">My Support Tickets</h2>
            <p className="text-sm text-slate-500 mt-0.5">View and track all your requests submitted to Hireshala.</p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 sm:w-64">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search tickets..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1D61E7] transition-all"
              />
            </div>

            {/* Filter Dropdown */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="appearance-none bg-white border border-slate-200 rounded-xl px-4 py-2 pr-9 text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1D61E7] cursor-pointer"
              >
                <option value="All">All</option>
                <option value="Open">Open</option>
                <option value="Closed">Closed</option>
              </select>
              <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Tickets Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 text-[11px] font-medium uppercase tracking-wider h-9">
                <th className="py-2 px-4 text-left whitespace-nowrap">TICKET ID</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">SUBJECT</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">CATEGORY</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">STATUS</th>
                <th className="py-2 px-4 text-center whitespace-nowrap">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedTickets.length > 0 ? (
                paginatedTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* Ticket ID */}
                    <td className="py-2.5 px-4 text-xs font-medium text-[#1D61E7] whitespace-nowrap text-left">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(t)}
                        className="hover:underline cursor-pointer"
                      >
                        {t.id}
                      </button>
                    </td>

                    {/* Subject */}
                    <td className="py-2.5 px-4 text-left max-w-[260px]">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedTicket(t)}
                          title={t.subject}
                          className="block max-w-full truncate font-medium text-slate-900 text-xs hover:text-blue-600 transition-colors cursor-pointer text-left"
                        >
                          {t.subject}
                        </button>
                        <div className="text-[11px] text-slate-400 font-normal mt-0.5 truncate">
                          {t.category}
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-2.5 px-4 text-xs text-slate-600 font-normal whitespace-nowrap text-left">
                      {t.category}
                    </td>

                    {/* Status */}
                    <td className="py-2.5 px-4 whitespace-nowrap text-left">
                      {t.status === "Closed" || t.status === "Resolved" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200/60">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                          Closed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200/60">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                          Open
                        </span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-2.5 px-4 whitespace-nowrap text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(t)}
                        className="px-3 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-slate-400 text-sm">
                    No support tickets found matching your criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer / Common Pagination */}
        <CommonPagination
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalItems={filteredTickets.length}
          rowsPerPage={itemsPerPage}
          onPageChange={(page) => setCurrentPage(page)}
          onRowsPerPageChange={(limit) => {
            setItemsPerPage(limit);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* ========================================================= */}
      {/* RAISE NEW TICKET MODAL                                    */}
      {/* ========================================================= */}
      {isRaiseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="raise-ticket-modal-title"
            className="bg-white rounded-xl border border-slate-200 w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] relative"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3.5 px-5 sm:px-6 py-4 bg-gradient-to-b from-slate-50 to-white border-b border-slate-200/80 shrink-0">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#003996] to-[#1D61E7] text-white shadow-xs flex items-center justify-center shrink-0">
                  <MessageSquarePlus size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2
                    id="raise-ticket-modal-title"
                    className="text-base sm:text-[17px] font-bold text-slate-900 leading-snug"
                  >
                    Raise New Ticket
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Describe your issue and our support team will respond promptly.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsRaiseModalOpen(false)}
                aria-label="Close raise ticket form"
                className="w-8 h-8 shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shadow-2xs"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto bg-slate-50/35">
              <RaiseNewTicket
                embedded
                onCancel={() => setIsRaiseModalOpen(false)}
                onTicketCreated={handleTicketCreated}
                showSuccessModal={false}
              />
            </div>
          </div>
        </div>
      )}

      {isSuccessModalOpen && (
        <SupportRequestSuccess
          ticket={submittedTicket}
          onClose={() => setIsSuccessModalOpen(false)}
        />
      )}

      {/* ========================================================= */}
      {/* TICKET DETAILS MODAL                                      */}
      {/* ========================================================= */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ticket-detail-modal-title"
            className="bg-white rounded-xl border border-slate-200 max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] relative"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3.5 px-5 sm:px-6 py-4 bg-gradient-to-b from-slate-50 to-white border-b border-slate-200/80 shrink-0">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#003996] to-[#1D61E7] text-white shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                  <Ticket size={18} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyTicketId(selectedTicket.id)}
                      title="Copy Ticket ID"
                      className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#003996] bg-blue-50/90 hover:bg-blue-100/80 border border-blue-200/80 px-2.5 py-0.5 rounded-md transition-colors cursor-pointer"
                    >
                      <span>{selectedTicket.id}</span>
                      {copiedTicketId ? (
                        <Check size={11} className="text-emerald-600 shrink-0" />
                      ) : (
                        <Copy size={11} className="text-blue-500 shrink-0" />
                      )}
                    </button>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                        selectedTicket.status === "Closed" || selectedTicket.status === "Resolved"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200/90"
                          : "bg-amber-50 text-amber-700 border-amber-200/90"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          selectedTicket.status === "Closed" || selectedTicket.status === "Resolved"
                            ? "bg-emerald-500"
                            : "bg-amber-500"
                        }`}
                      />
                      {selectedTicket.status}
                    </span>
                  </div>

                  <h3
                    id="ticket-detail-modal-title"
                    className="text-base sm:text-[17px] font-bold text-slate-900 mt-2 leading-snug break-words [overflow-wrap:anywhere]"
                  >
                    {selectedTicket.subject}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close ticket details"
                onClick={() => setSelectedTicket(null)}
                className="w-8 h-8 shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shadow-2xs"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto min-w-0 bg-slate-50/40">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200/90 bg-white p-3.5 flex items-start gap-3 shadow-2xs min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#1D61E7] flex items-center justify-center shrink-0">
                    <Tag size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider">
                      Category
                    </p>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-800 break-words [overflow-wrap:anywhere]">
                      {selectedTicket.category}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200/90 bg-white p-3.5 flex items-start gap-3 shadow-2xs min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                    <Calendar size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider">
                      Date Raised
                    </p>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-800">
                      {selectedTicket.createdAt}
                    </p>
                  </div>
                </div>
              </div>

              {/* Framed Issue Description Card */}
              <div className="rounded-lg border border-slate-200/90 bg-white shadow-2xs overflow-hidden min-w-0">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-50/90 border-b border-slate-200/75">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-blue-50 border border-blue-100 text-[#1D61E7] flex items-center justify-center shrink-0">
                      <FileText size={12} />
                    </span>
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      Issue Description
                    </span>
                  </div>
                  <span className="text-[10.5px] font-medium text-slate-400 tabular-nums">
                    {(selectedTicket.message || "").length} chars
                  </span>
                </div>

                <div className="border-l-3 border-l-[#1D61E7] p-4 text-[13.5px] text-slate-700 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-h-60 overflow-y-auto bg-white">
                  {selectedTicket.message || "No description provided."}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleEmailSupportClick}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-[#003996] transition-colors cursor-pointer"
              >
                <Mail size={14} className="text-[#1D61E7]" />
                <span>Follow up via Email</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="px-5 py-2 rounded-lg bg-[#003996] hover:bg-[#002D78] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
