import { useEffect, useState } from "react";
import { getTickets } from "../../../../services/candidate/recruiter-support-tickets";
import Loader from "../../../../components/Common_ui/Loader/Loader";

const STATUS_STYLES = {
  OPEN: "bg-blue-50 text-blue-700 border border-blue-200/80",
  PENDING: "bg-amber-50 text-amber-700 border border-amber-200/80",
  RESOLVED: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
};

const TicketStatus = ({ status }) => {
  const statusClass =
    STATUS_STYLES[status] ?? "bg-slate-50 text-slate-600 border border-slate-200/80";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${statusClass}`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-current"
      />
      {status}
    </span>
  );
};

const TicketCard = ({ ticket }) => {
  return (
    <article className="w-full rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs min-w-0 overflow-hidden">
      {/* Header */}
      <header className="mb-3 flex items-center justify-between gap-4">
        <h3 className="bg-slate-50 border border-slate-200/80 rounded-md py-1 px-2.5 text-xs font-medium text-slate-800 break-all">
          {ticket.ticketId}
        </h3>

        <TicketStatus
          status={ticket.status}
          className="shrink-0"
        />
      </header>

      {/* Ticket Information */}
      <div className="min-w-0 w-full">
        <h2 className="mb-1 text-sm font-medium leading-snug text-slate-900 break-words [overflow-wrap:anywhere]">
          {ticket.subject}
        </h2>

        <p className="mb-3 text-xs font-normal text-slate-500 break-words [overflow-wrap:anywhere]">
          {ticket.category}
        </p>

        <p className="rounded-lg bg-slate-50/80 border border-slate-100 p-3.5 text-xs font-normal leading-relaxed text-slate-700 break-words [overflow-wrap:anywhere]">
          {ticket.description}
        </p>
      </div>

      {/* Footer */}
      <footer className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <time className="text-xs font-normal text-slate-400">
          Raised on {ticket.submittedOn}
        </time>

            {/* Navigation to Communication Logs removed */}
      </footer>
    </article>
  );
};

const LoggedTickets = ({ refreshTrigger }) => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchTickets = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getTickets();

      if (!response.success) {
        throw new Error(
          response.message || "Failed to fetch tickets"
        );
      }


      setTickets(response.data?.data?.tickets || []);
    } catch (error) {
      console.error("Failed to fetch tickets:", error);
      setError(error.message || "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => fetchTickets());
  }, [refreshTrigger]);

  if (loading) {
    return (
      <section className="w-full mt-3">
        <h1 className="font-inter text-lg font-bold text-[#111C2D] sm:text-xl lg:text-2xl">
          Logged Tickets &amp; Telemetry Status
        </h1>

        <div className="py-12 flex justify-center items-center">
          <Loader size="large" text="Loading support tickets..." />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="w-full mt-3">
        <h1 className="font-inter text-lg font-bold text-[#111C2D] sm:text-xl lg:text-2xl">
          Logged Tickets &amp; Telemetry Status
        </h1>

        <p className="mt-6 text-sm text-red-600">
          {error}
        </p>
      </section>
    );
  }

  return (
    <section className="w-full mt-3">
      <h1 className="font-inter text-lg font-bold text-[#111C2D] sm:text-xl lg:text-2xl">
        Logged Tickets &amp; Telemetry Status
      </h1>

      <div className="mt-6 flex flex-col gap-6 lg:gap-8">
        {tickets.length > 0 ? (
          tickets.map((ticket) => (
            <TicketCard
              key={ticket._id}
              ticket={{
                ticketId: ticket.ticketNumber,
                status: ticket.status,
                subject: ticket.subject,
                category:
                  ticket.category === "OTHER" && ticket.customCategory
                    ? `Other · ${ticket.customCategory}`
                    : ticket.category,
                description: ticket.description,
                submittedOn: new Date(
                  ticket.createdAt
                ).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                }),
              }}
            />
          ))
        ) : (
          <p className="text-sm text-[#717786]">
            No support tickets found.
          </p>
        )}
      </div>
    </section>
  );
};

export default LoggedTickets;
