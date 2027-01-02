import { useState, useMemo, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { ArrowDownToLine, RefreshCw } from "lucide-react";
import { exportToCsv } from "../../../components/admin/common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import TicketStatsCards from "./components/TicketStatsCards";
import TicketFilters from "./components/TicketFilters";
import TicketTable from "./components/TicketTable";
import TicketDetailsModal from "./components/TicketDetailsModal";
import {
  getCareerSupportTickets,
  updateCareerSupportTicketStatus,
} from "../../../services/admin/career-support-tickets";

const NO_VALUE = "—";

const EMPTY_STATS = { totalTickets: 0, today: 0, thisMonth: 0, thisYear: 0, closed: 0, pending: 0 };

// The values a dropdown can offer: the ones that really appear on tickets, without blanks.
const distinct = (values) =>
  [...new Set(values.filter((value) => value && value !== NO_VALUE))].sort((a, b) =>
    String(a).localeCompare(String(b))
  );

export default function CareerSupportTickets() {
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [pendingToggleTicket, setPendingToggleTicket] = useState(null);

  // Filters State
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [availabilityFilter, setAvailabilityFilter] = useState("All");
  const [lookingForFilter, setLookingForFilter] = useState("All");
  const [passingYearFilter, setPassingYearFilter] = useState("All");
  const [stateFilter, setStateFilter] = useState("All");
  const [degreeFilter, setDegreeFilter] = useState("All");

  // Pagination & Modal State
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("career-support-tickets");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Asks the server for the tickets. Gives back the data, or the reason it failed.
  const fetchTickets = useCallback(async () => {
    const result = await getCareerSupportTickets();
    const data = result?.data?.data;

    if (result?.success && data) {
      return { ok: true, tickets: data.tickets || [], stats: data.stats || EMPTY_STATS };
    }
    return { ok: false, message: result?.message || "Could not load the tickets." };
  }, []);

  const applyResult = useCallback((result) => {
    if (result.ok) {
      setTickets(result.tickets);
      setStats(result.stats);
      setLoadError("");
    } else {
      setLoadError(result.message);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    const run = () => {
      void fetchTickets().then((result) => {
        if (active) applyResult(result);
      });
    };

    run();

    // A ticket a student raises while this tab is in the background shows up when you come back.
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchTickets, applyResult]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    applyResult(await fetchTickets());
    setIsRefreshing(false);
  }, [fetchTickets, applyResult]);

  // What each dropdown offers comes from the tickets themselves.
  const filterOptions = useMemo(
    () => ({
      availability: distinct(tickets.map((t) => t.availability)),
      lookingFor: distinct(tickets.map((t) => t.lookingFor)),
      passingYear: distinct(tickets.map((t) => t.passingYear)).reverse(),
      state: distinct(tickets.flatMap((t) => [t.currentState, t.birthplaceState, t.collegeState])),
      degree: distinct(tickets.map((t) => t.degree)),
    }),
    [tickets]
  );

  // Dynamic Filtering Logic
  const filteredTickets = useMemo(() => {
    return tickets.filter((item) => {
      // Search
      if (search.trim()) {
        const query = search.toLowerCase().trim();
        const matches = [
          item.studentName,
          item.studentId,
          item.uniqueId,
          item.ticketId,
          item.mobile,
          item.email,
          item.subject,
          item.lookingForRole,
        ].some((value) => value?.toLowerCase().includes(query));

        if (!matches) return false;
      }

      if (statusFilter !== "All" && item.status !== statusFilter) return false;
      if (availabilityFilter !== "All" && item.availability !== availabilityFilter) return false;
      if (lookingForFilter !== "All" && item.lookingFor !== lookingForFilter) return false;
      if (passingYearFilter !== "All" && item.passingYear !== passingYearFilter) return false;

      // State (checks current, birthplace or college state)
      if (
        stateFilter !== "All" &&
        item.currentState !== stateFilter &&
        item.birthplaceState !== stateFilter &&
        item.collegeState !== stateFilter
      ) {
        return false;
      }

      if (degreeFilter !== "All" && item.degree !== degreeFilter) return false;

      return true;
    });
  }, [
    tickets,
    search,
    statusFilter,
    availabilityFilter,
    lookingForFilter,
    passingYearFilter,
    stateFilter,
    degreeFilter,
  ]);

  // Paginated Data
  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredTickets.slice(start, start + rowsPerPage);
  }, [filteredTickets, currentPage, rowsPerPage]);

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setStatusFilter("All");
    setAvailabilityFilter("All");
    setLookingForFilter("All");
    setPassingYearFilter("All");
    setStateFilter("All");
    setDegreeFilter("All");
    setCurrentPage(1);
  }, []);

  const handleSelectTicket = useCallback((ticket) => {
    setSelectedTicket(ticket);
    setIsModalOpen(true);
    openRouteId(ticket?.id || ticket?.ticketId);
  }, [openRouteId]);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setSelectedTicket(null);
    closeRouteId();
  }, [closeRouteId]);

  const routeMatchedTicket = useMemo(
    () =>
      routeId
        ? tickets.find(
            (t) => String(t.id) === String(routeId) || String(t.ticketId) === String(routeId)
          ) || null
        : null,
    [routeId, tickets]
  );
  const activeTicket = selectedTicket || routeMatchedTicket;
  const effectiveModalOpen = isModalOpen || Boolean(routeMatchedTicket);

  // Closes the ticket, or puts it back to pending, then reloads so the list and totals are the server's.
  const handleToggleStatus = useCallback(
    (ticketId) => {
      const target = tickets.find((t) => t.id === ticketId);
      if (!target || updatingId) return;
      setPendingToggleTicket(target);
    },
    [tickets, updatingId]
  );

  const handleConfirmToggleStatus = useCallback(async () => {
    const target = pendingToggleTicket;
    if (!target || updatingId) return;

    const nextStatus = target.status === "Closed" ? "Pending" : "Closed";
    setUpdatingId(target.id);
    const result = await updateCareerSupportTicketStatus(target.id, nextStatus);

    if (!result?.success) {
      setUpdatingId(null);
      setPendingToggleTicket(null);
      toast.error(result?.message || "Could not update the ticket. Please try again.");
      return;
    }

    const fresh = await fetchTickets();
    setUpdatingId(null);
    setPendingToggleTicket(null);
    if (fresh.ok) {
      applyResult(fresh);
      setSelectedTicket((prev) =>
        prev ? fresh.tickets.find((t) => t.id === prev.id) || prev : prev
      );
    }
    toast.success(`Ticket ${target.ticketId} is now ${nextStatus}`);
  }, [pendingToggleTicket, updatingId, fetchTickets, applyResult]);

  const handleExportTickets = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    const headers = [
      "S.No.",
      "Ticket ID",
      "Student Name",
      "Student ID",
      "Mobile No.",
      "Email ID",
      "Availability",
      "Subject",
      "Looking For",
      "Passing Year",
      "Current State",
      "Current City",
      "Birthplace State",
      "College State",
      "Degree",
      "Status",
    ];

    const rows = filteredTickets.map((t, idx) => [
      idx + 1,
      t.ticketId,
      t.studentName,
      t.studentId || NO_VALUE,
      t.mobile,
      t.email,
      t.availability,
      t.subject,
      t.lookingFor,
      t.passingYear,
      t.currentState,
      t.currentCity,
      t.birthplaceState || NO_VALUE,
      t.collegeState || NO_VALUE,
      t.degree,
      t.status,
    ]);

    exportToCsv("career_support_tickets", headers, rows);
    toast.success("Career support tickets exported successfully");
  }, [filteredTickets]);

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-[#64748B] font-['Inter',sans-serif]">
        Loading career support tickets...
      </div>
    );
  }

  const hasNoTicketsAtAll = tickets.length === 0;

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">
      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="self-start rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* 2. Stat Cards (6 cards in 1 row) */}
      <TicketStatsCards
        stats={stats}
        activeStatus={statusFilter}
        onSelectStatus={setStatusFilter}
      />

      {/* 3. Main Student Ticket Records Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-2xs space-y-4">
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#F1F5F9] gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Student Ticket Records
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              All submitted tickets with student profile and career preferences.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]/60">
              {stats.totalTickets} Tickets
            </span>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              aria-label="Refresh tickets"
              title="Refresh tickets"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] transition hover:bg-slate-50 cursor-pointer disabled:cursor-wait"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={handleExportTickets}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#005DF6] hover:bg-[#004ECC] text-white text-xs font-semibold shadow-2xs transition active:scale-[0.98] cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Export Tickets</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <TicketFilters
          search={search}
          setSearch={setSearch}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          availabilityFilter={availabilityFilter}
          setAvailabilityFilter={setAvailabilityFilter}
          lookingForFilter={lookingForFilter}
          setLookingForFilter={setLookingForFilter}
          passingYearFilter={passingYearFilter}
          setPassingYearFilter={setPassingYearFilter}
          stateFilter={stateFilter}
          setStateFilter={setStateFilter}
          degreeFilter={degreeFilter}
          setDegreeFilter={setDegreeFilter}
          onClearFilters={handleClearFilters}
          options={filterOptions}
        />

        {/* Table */}
        <TicketTable
          tickets={paginatedTickets}
          totalItems={filteredTickets.length}
          currentPage={currentPage}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size);
            setCurrentPage(1);
          }}
          onSelectTicket={handleSelectTicket}
          onExport={handleExportTickets}
          emptyMessage={
            hasNoTicketsAtAll
              ? "No career support tickets have been raised yet."
              : "No career support tickets found matching your filters."
          }
        />
      </div>

      {/* 4. Ticket Details Modal */}
      <TicketDetailsModal
        isOpen={effectiveModalOpen}
        onClose={handleCloseModal}
        ticket={activeTicket}
        onToggleStatus={handleToggleStatus}
        isUpdating={Boolean(updatingId) && updatingId === activeTicket?.id}
      />

      <ConfirmModal
        isOpen={Boolean(pendingToggleTicket)}
        onClose={() => setPendingToggleTicket(null)}
        onConfirm={handleConfirmToggleStatus}
        isLoading={Boolean(updatingId)}
        variant={pendingToggleTicket?.status === "Closed" ? "primary" : "warning"}
        title={
          pendingToggleTicket?.status === "Closed"
            ? "Reopen Support Ticket"
            : "Close Support Ticket"
        }
        message={
          pendingToggleTicket
            ? `Are you sure you want to mark ticket ${pendingToggleTicket.ticketId} as ${
                pendingToggleTicket.status === "Closed" ? "Pending" : "Closed"
              }?`
            : ""
        }
        confirmLabel={
          pendingToggleTicket?.status === "Closed" ? "Reopen Ticket" : "Close Ticket"
        }
      />
    </div>
  );
}
