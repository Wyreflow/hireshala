import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import CommonPagination from "../../../components/admin/common/CommonPagination";
import {
  getCareerDashboardData,
  createSupportTicket,
} from "../../../services/candidate/careerGuidanceApi";

const TICKET_SUBJECT_MAX_LENGTH = 120;
const TICKET_SUMMARY_MAX_LENGTH = 500;

export default function CareerSupportDashboard() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [hasActivePlan, setHasActivePlan] = useState(false);
  const [isPlanActive, setIsPlanActive] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [plan, setPlan] = useState({
    enrollmentId: "",
    type: "",
    amount: "",
    enrollmentDate: "",
    expiryDate: "",
    totalSessions: 0,
  });
  const [activeTicket, setActiveTicket] = useState(null);
  const [sessionHistory, setSessionHistory] = useState([]);

  const [historyPage, setHistoryPage] = useState(1);
  const [historyRowsPerPage, setHistoryRowsPerPage] = useState(5);
  const totalHistoryItems = sessionHistory.length;
  const totalHistoryPages = Math.ceil(totalHistoryItems / historyRowsPerPage) || 0;
  const safeHistoryPage =
    totalHistoryPages > 0 ? Math.min(historyPage, totalHistoryPages) : 1;

  const paginatedSessionHistory = useMemo(() => {
    const startIndex = (safeHistoryPage - 1) * historyRowsPerPage;
    return sessionHistory.slice(startIndex, startIndex + historyRowsPerPage);
  }, [sessionHistory, safeHistoryPage, historyRowsPerPage]);

  const [showModal, setShowModal] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    availability: "2 PM–4 PM",
    subject: "",
    summary: "",
  });

  useEffect(() => {
    let isMounted = true;
    const fetchDashboard = async () => {
      setLoading(true);
      setDashboardError("");

      try {
        const response = await getCareerDashboardData();
        if (!response.success) {
          throw new Error(
            response.message || "Could not load Career Support details.",
          );
        }

        const data = response.data?.data;
        if (!isMounted) return;
        if (!data?.plan) {
          setHasActivePlan(false);
          setIsPlanActive(false);
          setPlan({
            enrollmentId: "",
            type: "",
            amount: "",
            enrollmentDate: "",
            expiryDate: "",
            totalSessions: 0,
          });
          setActiveTicket(null);
          setSessionHistory([]);
          setHistoryPage(1);
          return;
        }

        setHasActivePlan(true);
        setIsPlanActive(data.plan.isActive === true);
        setPlan({
          enrollmentId: data.plan.enrollmentId || "",
          type: data.plan.type || "",
          amount: data.plan.amount || "",
          enrollmentDate: data.plan.enrollmentDate || "",
          expiryDate: data.plan.expiryDate || "",
          totalSessions: Number(data.plan.totalSessions) || 0,
        });
        setActiveTicket(data.activeTicket || null);
        setSessionHistory(
          Array.isArray(data.sessionHistory) ? data.sessionHistory : [],
        );
        setHistoryPage(1);
      } catch (error) {
        console.error("Failed to fetch Career Support dashboard:", error);
        if (isMounted) {
          setDashboardError(
            error.message || "Could not load Career Support details.",
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void fetchDashboard();
    return () => {
      isMounted = false;
    };
  }, [reloadCount]);

  // Dynamic calculations
  const sessionsUsed = sessionHistory.length;
  const remainingSessions = Math.max(0, plan.totalSessions - sessionsUsed);
  const usedPercentage = Math.min(
    100,
    Math.round((sessionsUsed / (plan.totalSessions || 1)) * 100)
  );
  let ticketActionContent;
  if (activeTicket) {
    ticketActionContent = (
      <button
        type="button"
        disabled
        className="inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-400 shadow-2xs cursor-not-allowed"
      >
        Ticket Already Open
      </button>
    );
  } else if (isPlanActive && remainingSessions > 0) {
    ticketActionContent = (
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#012C95] px-5 py-2.5 text-xs font-semibold text-white shadow-2xs transition-all hover:bg-[#001F6B] active:scale-95"
      >
        <Plus size={16} />
        <span>Raise a Ticket</span>
      </button>
    );
  } else {
    const message = isPlanActive ? "Plan sessions used" : "Plan expired";
    ticketActionContent = (
      <span className="text-xs font-medium text-slate-400">{message}</span>
    );
  }

  // ================= SUBMIT NEW TICKET =================
  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (activeTicket) {
      toast.error("You already have an active ticket open.");
      return;
    }

    if (!ticketForm.subject.trim() || !ticketForm.availability) {
      toast.error("Enter a subject and select your availability.");
      return;
    }

    try {
      setSubmitting(true);
      const response = await createSupportTicket({
        topic: ticketForm.subject.trim(),
        availability: ticketForm.availability,
        summary: ticketForm.summary.trim(),
      });
      if (!response.success) {
        throw new Error(response.message || "Could not create the support ticket.");
      }

      const createdTicket = response.data?.data;
      if (!createdTicket?.ticketId) {
        throw new Error("The server did not return the created support ticket.");
      }

      setActiveTicket(createdTicket);
      setTicketForm((previous) => ({
        ...previous,
        subject: "",
        summary: "",
      }));
      setShowModal(false);
      toast.success("Support ticket raised successfully!");
    } catch (error) {
      toast.error(error.message || "Could not create the support ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        Loading your Career Support plan...
      </div>
    );
  }

  if (dashboardError || !hasActivePlan) {
    return (
      <div className="mx-auto my-12 max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm text-slate-600">
          {dashboardError ||
            "There is no active Career Support plan on this account."}
        </p>
        <button
          type="button"
          onClick={() =>
            dashboardError
              ? setReloadCount((count) => count + 1)
              : navigate("/student/career-support")
          }
          className="mt-4 rounded-lg bg-[#012C95] px-4 py-2 text-sm font-semibold text-white"
        >
          {dashboardError ? "Try again" : "View plans"}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[#F4F7FB] px-3.5 py-5 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
        {/* Top Subtitle */}
        <p className="text-xs sm:text-sm text-slate-500 font-normal leading-relaxed">
          Keep track of your plan, sessions and support requests.
        </p>

        {/* ========================================================
            ROW 1: PLAN DETAILS & SESSION USAGE
        ======================================================== */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
          {/* CARD 1: PLAN DETAILS */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Plan Details
              </h2>
              <span className="rounded-full bg-blue-50 border border-blue-100 px-3 py-1 text-xs font-semibold text-[#005DF6]">
                {plan.type}
              </span>
            </div>

            <div className="mt-4 sm:mt-6 grid grid-cols-2 gap-2.5 sm:gap-y-5 sm:gap-x-4">
              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3 sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0">
                <span className="text-[11px] sm:text-xs font-medium text-slate-400">
                  Enrollment ID
                </span>
                <p className="mt-1 text-sm font-bold text-[#005DF6] break-all">
                  {plan.enrollmentId || "—"}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3 sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0">
                <span className="text-[11px] sm:text-xs font-medium text-slate-400">
                  Plan Type
                </span>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {plan.type}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3 sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0">
                <span className="text-[11px] sm:text-xs font-medium text-slate-400">
                  Amount Paid
                </span>
                <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  {plan.amount}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3 sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0">
                <span className="text-[11px] sm:text-xs font-medium text-slate-400">
                  Enrollment Date
                </span>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {plan.enrollmentDate}
                </p>
              </div>

              <div className="col-span-2 sm:col-span-1 rounded-xl bg-slate-50/80 border border-slate-100 p-3 sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0">
                <span className="text-[11px] sm:text-xs font-medium text-slate-400">
                  Expiry Date
                </span>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {plan.expiryDate}
                </p>
              </div>
            </div>
          </div>

          {/* CARD 2: SESSION USAGE */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Session Usage
              </h2>
              <span className="text-xs font-medium text-slate-400">
                Your plan allocation
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">
                  {sessionsUsed}
                </span>
                <span className="text-xs sm:text-sm font-medium text-slate-500">
                  / {plan.totalSessions} sessions used
                </span>
              </div>
              <span className="text-xs font-semibold text-[#005DF6] bg-blue-50 px-2 py-0.5 rounded-full sm:bg-transparent sm:px-0 sm:py-0 sm:text-slate-500 sm:font-medium">
                {usedPercentage}% used
              </span>
            </div>

            {/* Progress Bar */}
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#2867ED] transition-all duration-500"
                style={{ width: `${usedPercentage}%` }}
              />
            </div>

            {/* 3 Columns Stat */}
            <div className="mt-5 sm:mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-2.5 text-center sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0 sm:text-left">
                <span className="block text-[11px] sm:text-xs font-medium text-slate-400 leading-tight">
                  Total sessions
                </span>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {plan.totalSessions}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-2.5 text-center sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0 sm:text-left">
                <span className="block text-[11px] sm:text-xs font-medium text-slate-400 leading-tight">
                  Sessions used
                </span>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {sessionsUsed}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-2.5 text-center sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0 sm:text-left">
                <span className="block text-[11px] sm:text-xs font-medium text-slate-400 leading-tight">
                  Remaining
                </span>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {remainingSessions}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================
            ROW 2: RAISE A TICKET SECTION
        ======================================================== */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Raise a Ticket
            </h2>
            <span className="text-xs font-medium text-slate-400">
              Career support assistance
            </span>
          </div>

          {/* Sub-header banner */}
          <div className="mt-4 flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-[#FAFCFF] p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">
                Need help or want to discuss something?
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Send a support request and our team will get back to you during
                your selected availability.
              </p>
            </div>

            {ticketActionContent}
          </div>

          {/* ACTIVE TICKET (YELLOW / AMBER CARD) */}
          {activeTicket ? (
            <div className="mt-4 min-w-0 overflow-hidden rounded-2xl border border-[#FDE68A] bg-[#FFFDF5] p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 break-all">
                  Ticket ID: {activeTicket.ticketId}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 shrink-0">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  {activeTicket.status}
                </span>
              </div>

              <h3 className="mt-2 text-base font-bold text-slate-900 break-words [overflow-wrap:anywhere]">
                {activeTicket.topic}
              </h3>

              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Raised: {activeTicket.raisedDate}</span>
                <span>Availability: {activeTicket.availability}</span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                <strong className="font-semibold text-slate-700">
                  Summary:{" "}
                </strong>
                {activeTicket.summary}
              </p>
              <div className="mt-5 flex flex-col items-start justify-between gap-3 border-t border-[#FEEBA4] pt-4 sm:flex-row sm:items-center">
                <span className="text-xs text-slate-500">
                  You can raise another ticket once this ticket is marked
                  Completed.
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-center rounded-xl border border-dashed border-slate-200 py-8 text-center">
              <p className="text-xs text-slate-400">
                No active tickets. Click "Raise a Ticket" to book your next
                mentorship session.
              </p>
            </div>
          )}
        </div>

        {/* ========================================================
            ROW 3: SESSION HISTORY
        ======================================================== */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Session History
            </h2>
            <span className="text-xs font-medium text-slate-400">
              Completed sessions only
            </span>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {paginatedSessionHistory.length > 0 ? (
              paginatedSessionHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  {/* Left: Date & Time */}
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50/80 border border-slate-100 p-2.5 sm:rounded-none sm:bg-transparent sm:border-0 sm:p-0 sm:flex sm:items-center sm:gap-6 sm:w-48 shrink-0">
                    <div>
                      <span className="text-[11px] font-medium text-slate-400">
                        Session date
                      </span>
                      <p className="text-xs font-bold text-slate-800">
                        {item.date}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-400">
                        Session time
                      </span>
                      <p className="text-xs font-bold text-slate-800">
                        {item.time}
                      </p>
                    </div>
                  </div>

                  {/* Middle: Ticket ID & Topic */}
                  <div className="min-w-0 flex-1">
                    {item.ticketId && (
                      <span className="inline-block text-[11px] font-semibold text-[#2563EB] mb-0.5">
                        Ticket ID: {item.ticketId}
                      </span>
                    )}
                    <p className="text-sm font-semibold text-slate-800 break-words [overflow-wrap:anywhere]">
                      {item.topic}
                    </p>
                  </div>

                  {/* Right: Badge */}
                  <div className="shrink-0">
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200/80">
                      {item.status}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-xs text-slate-400">
                No completed sessions yet.
              </p>
            )}
          </div>

          {totalHistoryItems > 0 && (
            <div className="mt-4 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6">
              <CommonPagination
                currentPage={safeHistoryPage}
                totalPages={totalHistoryPages}
                totalItems={totalHistoryItems}
                rowsPerPage={historyRowsPerPage}
                onPageChange={setHistoryPage}
                onRowsPerPageChange={(newSize) => {
                  setHistoryRowsPerPage(newSize);
                  setHistoryPage(1);
                }}
                pageSizeOptions={[3, 5, 10, 20]}
              />
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          MODAL: RAISE A SUPPORT TICKET
      ======================================================== */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setShowModal(false)}
            className="fixed inset-0 bg-black/60 cursor-default border-0"
          />
          <div className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-2xl bg-white p-6 sm:p-8 shadow-2xl transition-all min-w-0 break-words [overflow-wrap:anywhere]">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 min-w-0">
              <div className="min-w-0 flex-1">
                <h3 className="text-xl font-bold text-[#0F172A]">
                  Raise a Support Ticket
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
                  Share a few details so our team can assist you.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="cursor-pointer rounded-lg bg-slate-100 p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleCreateTicket} className="mt-6 space-y-4">
              {/* Availability */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ticket-availability" className="block text-xs font-semibold text-slate-800">
                    Availability
                  </label>
                  <select
                    id="ticket-availability"
                    required
                    value={ticketForm.availability}
                    onChange={(e) =>
                      setTicketForm({
                        ...ticketForm,
                        availability: e.target.value,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-hidden"
                  >
                    <option value="">Select a time slot</option>
                    <option value="10 AM–12 PM">10 AM–12 PM</option>
                    <option value="2 PM–4 PM">2 PM–4 PM</option>
                    <option value="4 PM–6 PM">4 PM–6 PM</option>
                    <option value="6 PM–8 PM">6 PM–8 PM</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Subject */}
              <div>
                <label htmlFor="ticket-subject" className="block text-xs font-semibold text-slate-800">
                  Subject
                </label>
                <input
                  id="ticket-subject"
                  type="text"
                  required
                  maxLength={TICKET_SUBJECT_MAX_LENGTH}
                  value={ticketForm.subject}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      subject: e.target.value.slice(0, TICKET_SUBJECT_MAX_LENGTH),
                    })
                  }
                  placeholder="What do you need help with?"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-hidden"
                />
                <p className="mt-1 text-right text-xs text-slate-400" aria-live="polite">
                  {ticketForm.subject.length} / {TICKET_SUBJECT_MAX_LENGTH}
                </p>
              </div>

              {/* Row 4: Summary */}
              <div>
                <label htmlFor="ticket-summary" className="block text-xs font-semibold text-slate-800">
                  Summary
                </label>
                <textarea
                  id="ticket-summary"
                  rows={4}
                  maxLength={TICKET_SUMMARY_MAX_LENGTH}
                  value={ticketForm.summary}
                  onChange={(e) =>
                    setTicketForm({
                      ...ticketForm,
                      summary: e.target.value.slice(0, TICKET_SUMMARY_MAX_LENGTH),
                    })
                  }
                  placeholder="Briefly describe your request..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 p-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-hidden"
                />
                <p className="mt-1 text-right text-xs text-slate-400" aria-live="polite">
                  {ticketForm.summary.length} / {TICKET_SUMMARY_MAX_LENGTH}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B254E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#081C3D] transition-colors disabled:opacity-50"
                >
                  {submitting && <Loader2 size={16} className="animate-spin" />}
                  <span>Submit Ticket</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
