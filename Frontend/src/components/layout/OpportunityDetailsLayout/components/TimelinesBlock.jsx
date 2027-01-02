function formatDate(dateStr) {
  if (!dateStr) return "";
  const cleanDate = dateStr.split("T")[0];
  let separator = null;
  if (cleanDate.includes("-")) {
    separator = "-";
  } else if (cleanDate.includes("/")) {
    separator = "/";
  }
  if (!separator) return cleanDate;

  const parts = cleanDate.split(separator);
  if (parts.length !== 3) return cleanDate;

  // If YYYY-MM-DD format (first part is 4 digits), convert to DD-MM-YYYY
  if (parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  // If DD-MM-YYYY format (last part is 4 digits), keep as DD-MM-YYYY
  if (parts[2].length === 4) {
    return `${parts[0]}-${parts[1]}-${parts[2]}`;
  }

  return cleanDate;
}

export default function TimelinesBlock({ datePosted, applicationDeadline }) {
  const formattedDeadline =
    applicationDeadline && applicationDeadline !== "N/A"
      ? formatDate(applicationDeadline)
      : "";

  return (
    <div className="flex justify-between items-center text-[11px] sm:text-[13px] px-1 font-semibold">
      <span className="text-[#434654]">
        Date Posted: <span className="font-bold text-[#0D1B3E]">{formatDate(datePosted)}</span>
      </span>
      {formattedDeadline && (
        <span className="text-[#434654]">
          <span className="sm:hidden">Ends: </span>
          <span className="hidden sm:inline">Application ends: </span>
          <span className="font-bold text-[#0D1B3E]">{formattedDeadline}</span>
        </span>
      )}
    </div>
  );
}