export function isSafeInternalPath(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\")
  );
}

export function resolvePublicJobUrl(item) {
  if (!item || typeof item !== "object") return "";
  if (isSafeInternalPath(item.jobUrl)) {
    return item.jobUrl.trim();
  }
  const publicId = item.slug || item.id;
  if (!publicId) return "";
  if (item.isManaged) {
    return `/premium-opportunities/${
      item.opportunityKind === "INTERNSHIP" ? "internship" : "job"
    }/${publicId}`;
  }
  return item.opportunityKind === "INTERNSHIP"
    ? `/internships/${publicId}`
    : `/jobs/${publicId}`;
}
