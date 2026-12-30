import mongoose from "mongoose";
import ApiError from "../../utils/apiError.util.js";
import logger from "../../config/logger.config.js";
import CareerGuidance from "./models/career-guidance.model.js";
import CareerSupportTicketCounter from "./models/career-support-ticket-counter.model.js";

const BACKFILL_KEY = "career_support_ticket_backfill_v1";
const counterKeyForYear = (year) => `career_support_ticket_${year}`;

let backfillPromise = null;

/** Formats a sequential ticket ID as HS-YYYY-XXXX (zero-padded to at least 4 digits). */
export const formatCareerSupportTicketId = (year, sequence) =>
  `HS-${year}-${String(sequence).padStart(4, "0")}`;

/** Resolves a ticket's creation Date from createdAt or its MongoDB ObjectId timestamp. */
export const resolveTicketCreatedAt = (ticket) => {
  if (ticket?.createdAt) {
    const parsed = new Date(ticket.createdAt);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }

  const hex = String(ticket?._id || "");
  if (/^[0-9a-f]{24}$/i.test(hex)) {
    return new Date(Number.parseInt(hex.slice(0, 8), 16) * 1000);
  }

  return new Date();
};

/** Resolves the year bucket for a legacy ticket (from its existing HS-YYYY-* prefix or timestamp). */
export const resolveTicketYear = (ticket) => {
  const match = /^HS-(\d{4})-/.exec(String(ticket?.ticketId || "").trim());
  if (match) return Number(match[1]);
  return resolveTicketCreatedAt(ticket).getFullYear();
};

/**
 * One-time idempotent migration that arranges all existing Career Support tickets
 * in chronological order and assigns sequential HS-YYYY-0001, HS-YYYY-0002, ... IDs,
 * syncing each year's counter so subsequent tickets continue from max + 1.
 */
export const backfillLegacyTicketIds = async () => {
  const existingMarker = await CareerSupportTicketCounter.findOne({
    key: BACKFILL_KEY,
  }).lean();
  if (existingMarker?.sequence >= 1) {
    return { skipped: true, updatedCount: 0 };
  }

  const bookings = await CareerGuidance.find({
    "tickets.0": { $exists: true },
  })
    .select("_id tickets")
    .lean();

  const entries = [];
  for (const booking of bookings) {
    for (let index = 0; index < (booking.tickets || []).length; index += 1) {
      const ticket = booking.tickets[index];
      const createdAt = resolveTicketCreatedAt(ticket);
      entries.push({
        bookingId: booking._id,
        ticketIndex: index,
        ticketObjectId: String(ticket?._id || ""),
        createdAtMs: createdAt.getTime(),
        year: resolveTicketYear(ticket),
      });
    }
  }

  entries.sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.ticketObjectId.localeCompare(b.ticketObjectId);
  });

  const sequenceByYear = new Map();
  const ticketsByBooking = new Map(
    bookings.map((booking) => [
      String(booking._id),
      (booking.tickets || []).map((ticket) => ({ ...ticket })),
    ]),
  );

  let updatedCount = 0;
  const dirtyBookingIds = new Set();
  for (const entry of entries) {
    const nextSeq = (sequenceByYear.get(entry.year) || 0) + 1;
    sequenceByYear.set(entry.year, nextSeq);
    const nextTicketId = formatCareerSupportTicketId(entry.year, nextSeq);

    const bookingTickets = ticketsByBooking.get(String(entry.bookingId));
    if (bookingTickets?.[entry.ticketIndex]) {
      if (bookingTickets[entry.ticketIndex].ticketId !== nextTicketId) {
        bookingTickets[entry.ticketIndex].ticketId = nextTicketId;
        dirtyBookingIds.add(String(entry.bookingId));
        updatedCount += 1;
      }
    }
  }

  if (mongoose.connection.readyState === 1 && typeof CareerGuidance.bulkWrite === "function") {
    const guidanceOps = [];
    for (const bookingId of dirtyBookingIds) {
      guidanceOps.push({
        updateOne: {
          filter: { _id: bookingId },
          update: { $set: { tickets: ticketsByBooking.get(bookingId) } },
        },
      });
    }
    if (guidanceOps.length > 0) {
      await CareerGuidance.bulkWrite(guidanceOps, { ordered: false });
    }

    const counterOps = [];
    for (const [year, maxSequence] of sequenceByYear.entries()) {
      counterOps.push({
        updateOne: {
          filter: { key: counterKeyForYear(year) },
          update: { $max: { sequence: maxSequence } },
          upsert: true,
        },
      });
    }
    counterOps.push({
      updateOne: {
        filter: { key: BACKFILL_KEY },
        update: { $set: { sequence: 1 } },
        upsert: true,
      },
    });
    await CareerSupportTicketCounter.bulkWrite(counterOps, { ordered: false });
  } else {
    for (const [bookingId, updatedTickets] of ticketsByBooking.entries()) {
      await CareerGuidance.updateOne(
        { _id: bookingId },
        { $set: { tickets: updatedTickets } },
      );
    }

    for (const [year, maxSequence] of sequenceByYear.entries()) {
      await CareerSupportTicketCounter.updateOne(
        { key: counterKeyForYear(year) },
        { $max: { sequence: maxSequence } },
        { upsert: true, setDefaultsOnInsert: true },
      );
    }

    await CareerSupportTicketCounter.updateOne(
      { key: BACKFILL_KEY },
      { $set: { sequence: 1 } },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }

  return { skipped: false, updatedCount };
};

/** Ensures legacy tickets are arranged sequentially once per process when DB is connected. */
export const ensureLegacyTicketsBackfilled = () => {
  if (
    process.env.SKIP_DB_CONNECTION === "true" &&
    mongoose.connection.readyState !== 1
  ) {
    return Promise.resolve();
  }

  if (!backfillPromise) {
    backfillPromise = backfillLegacyTicketIds().catch((error) => {
      backfillPromise = null;
      logger.warn("Legacy Career Support ticket ID backfill failed", {
        message: error.message,
      });
    });
  }

  return backfillPromise;
};

/** Generates the next sequential Career Support ticket ID for the given year. */
export const generateNextTicketId = async (year = new Date().getFullYear()) => {
  await ensureLegacyTicketsBackfilled();

  const counter = await CareerSupportTicketCounter.findOneAndUpdate(
    { key: counterKeyForYear(year) },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  if (!counter || !Number.isFinite(Number(counter.sequence))) {
    throw new ApiError(500, "Unable to generate Career Support ticket ID.");
  }

  return formatCareerSupportTicketId(year, counter.sequence);
};

export const resetTicketBackfillStateForTests = () => {
  backfillPromise = null;
};
