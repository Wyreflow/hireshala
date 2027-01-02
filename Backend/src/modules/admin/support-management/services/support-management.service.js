import Ticket from "../../../recruiter/models/ticket.model.js";
import ApiError from "../../../../utils/apiError.util.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  attachEnquiryResolution,
  isTerminalEnquiryStatus,
  resolveStatusTransition,
  normalizeEnquirySort,
  buildPendingDaysSortPipeline,
} from "../../../../helpers/enquiryResolution.helper.js";

const RECRUITER_POPULATE = {
  path: "recruiterId",
  select: "firstName lastName personalEmail contactNumber designation companyName userId",
  populate: { path: "userId", select: "email" },
};

export const getTicketsService = async ({
  search,
  status,
  category,
  page = 1,
  limit = 10,
  sortBy,
  sortOrder,
}) => {
  const query = {};

  const escaped = escapeSearchTerm(search);
  if (escaped) {
    query.$or = [
      { ticketNumber: { $regex: escaped, $options: "i" } },
      { subject: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
      { customCategory: { $regex: escaped, $options: "i" } },
    ];
  }

  if (status) {
    query.status = status.toUpperCase();
  }

  if (category) {
    query.category = category.toUpperCase();
  }

  const parsedPage = Number(page);
  const parsedLimit = Number(limit);
  const skip = (parsedPage - 1) * parsedLimit;

  const { isPendingDaysSort, sortOrder: normalizedSortOrder } = normalizeEnquirySort({
    sortBy,
    sortOrder,
  });

  const ticketsPromise = isPendingDaysSort
    ? Ticket.aggregate(
        buildPendingDaysSortPipeline(query, {
          sortOrder: normalizedSortOrder,
          skip,
          limit: parsedLimit,
          terminalStatuses: ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET,
        })
      ).then((rows) => (rows.length ? Ticket.populate(rows, RECRUITER_POPULATE) : rows))
    : Ticket.find(query)
        .populate(RECRUITER_POPULATE)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean();

  const [tickets, totalRecords] = await Promise.all([
    ticketsPromise,
    Ticket.countDocuments(query),
  ]);

  const totalPages = Math.ceil(totalRecords / parsedLimit) || 1;

  return {
    tickets: tickets.map((ticket) =>
      attachEnquiryResolution(ticket, ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET)
    ),
    pagination: {
      currentPage: parsedPage,
      limit: parsedLimit,
      totalRecords,
      totalPages,
    },
  };
};

export const getTicketByIdService = async (id) => {
  const ticket = await Ticket.findById(id)
    .populate(RECRUITER_POPULATE)
    .lean();

  if (!ticket) {
    throw new ApiError(404, "Ticket not found");
  }

  return attachEnquiryResolution(ticket, ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET);
};

export const replyToTicketService = async (id, { message, adminId }) => {
  if (!message || !message.trim()) {
    throw new ApiError(400, "Reply message cannot be empty");
  }

  const ticket = await Ticket.findById(id);
  if (!ticket) {
    throw new ApiError(404, "Ticket not found");
  }

  const replyEntry = {
    sender: adminId,
    senderRole: "ADMIN",
    message: message.trim(),
    createdAt: new Date(),
  };

  const activityLog = {
    action: "ADMIN_REPLIED",
    performedBy: adminId,
    performedByRole: "ADMIN",
    createdAt: new Date(),
  };

  ticket.replies = ticket.replies || [];
  ticket.replies.push(replyEntry);
  ticket.activityLogs = ticket.activityLogs || [];
  ticket.activityLogs.push(activityLog);
  ticket.lastUpdatedBy = "ADMIN";

  await ticket.save();

  return attachEnquiryResolution(ticket, ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET);
};

export const updateTicketStatusService = async (id, { status, adminId }) => {
  const normalizedStatus = status ? status.trim().toUpperCase() : null;
  const allowedStatuses = ["OPEN", "PENDING", "RESOLVED", "CLOSED"];

  if (!normalizedStatus || !allowedStatuses.includes(normalizedStatus)) {
    throw new ApiError(400, `Invalid status. Must be one of: ${allowedStatuses.join(", ")}`);
  }

  const ticket = await Ticket.findById(id);
  if (!ticket) {
    throw new ApiError(404, "Ticket not found");
  }

  const { resolvedAt } = resolveStatusTransition(
    ticket,
    normalizedStatus,
    ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET
  );
  ticket.status = normalizedStatus;
  ticket.resolvedAt = resolvedAt;
  ticket.lastUpdatedBy = "ADMIN";
  ticket.activityLogs = ticket.activityLogs || [];
  ticket.activityLogs.push({
    action: `STATUS_CHANGED_TO_${normalizedStatus}`,
    performedBy: adminId,
    performedByRole: "ADMIN",
    createdAt: new Date(),
  });

  await ticket.save();

  return attachEnquiryResolution(ticket, ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET);
};

export const getSupportStatsService = async () => {
  const breakdown = await Ticket.aggregate([
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);

  const stats = {
    total: 0,
    open: 0,
    pending: 0,
    resolved: 0,
    closed: 0,
  };

  breakdown.forEach((b) => {
    stats.total += b.count;
    const key = (b._id || "").toLowerCase();
    if (key in stats) {
      stats[key] = b.count;
    }
  });

  return stats;
};

export const deleteTicketService = async (id) => {
  const existing = await Ticket.findById(id).select("status").lean();
  if (!existing) {
    throw new ApiError(404, "Ticket not found");
  }
  if (!isTerminalEnquiryStatus(existing.status, ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET)) {
    throw new ApiError(400, "Only resolved enquiries can be deleted.");
  }
  return Ticket.findByIdAndDelete(id).lean();
};
