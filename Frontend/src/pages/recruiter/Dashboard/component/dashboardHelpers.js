export const parseLocationString = (loc) => {
  if (!loc) return "Remote";
  if (typeof loc === "string") return loc;
  if (typeof loc === "object") {
    const city = typeof loc.city === "string" ? loc.city.trim() : loc.city;
    const state = typeof loc.state === "string" ? loc.state.trim() : loc.state;
    const parts = [];
    if (city) parts.push(city);
    if (state && String(state).toLowerCase() !== String(city || "").toLowerCase()) {
      parts.push(state);
    }
    if (parts.length > 0) return parts.join(", ");
    if (loc.country) return loc.country;
    if (loc.name) return loc.name;
    return "Remote";
  }
  return String(loc);
};

export const parseFieldString = (field, defaultVal = "") => {
  if (!field) return defaultVal;
  if (typeof field === "string") return field;
  if (typeof field === "object") {
    return field.name || field.title || field.label || defaultVal;
  }
  return String(field);
};

export const getItemTimestamp = (item) => {
  if (!item) return 0;
  if (item.createdAt) return new Date(item.createdAt).getTime();
  if (item.datePosted) return new Date(item.datePosted).getTime();
  if (item.updatedAt) return new Date(item.updatedAt).getTime();
  const rawId = item._id || item.id;
  if (rawId && typeof rawId === "string" && rawId.length === 24) {
    const timestamp = Number.parseInt(rawId.substring(0, 8), 16) * 1000;
    if (!Number.isNaN(timestamp)) return timestamp;
  }
  return 0;
};

export const formatTimeAgo = (dateInput) => {
  if (!dateInput) return "Recently";
  const time = new Date(dateInput).getTime();
  if (Number.isNaN(time) || time <= 0) return "Recently";

  const diffMs = Date.now() - time;
  if (diffMs < 0) return "Just now";

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHour / 24);

  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
};

export const extractModerationFields = (item) => ({
  deletionReason: item?.deletionReason || item?.rawJob?.deletionReason || item?.rawItem?.deletionReason || "",
  deletedAt: item?.deletedAt || null,
  recheckReason: item?.recheckReason || item?.rawJob?.recheckReason || item?.rawItem?.recheckReason || "",
  recheckedAt: item?.recheckedAt || null,
  rejectionReason: item?.rejectionReason || item?.rawJob?.rejectionReason || item?.rawItem?.rejectionReason || "",
  rejectedAt: item?.rejectedAt || null,
});


