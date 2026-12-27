export const DEFAULT_SELECTION_TIMELINE_DAYS = 100;

/**
 * Returns the admin-configured selection timeline in days, falling back to
 * the default only when missing or non-positive.
 */
export const resolveSelectionTimelineDays = (programData) => {
  const parsed = Number(programData?.selectionTimeline);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.trunc(parsed)
    : DEFAULT_SELECTION_TIMELINE_DAYS;
};
