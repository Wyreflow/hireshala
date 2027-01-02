/**
 * Neutralize spreadsheet formula injection while preserving legitimate values,
 * Unicode characters, commas, quotes, and normal multiline text.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const raw = String(value);
  const hasDangerousStart = /^[ \t\r\n\f\v\u00A0]*[=+\-@]|^[\t\r\n]/.test(raw);
  let str = raw
    .split(/(\r|\n)/)
    .map((part, idx, arr) => {
      if (idx > 0 && (arr[idx - 1] === "\r" || arr[idx - 1] === "\n")) {
        if (/^[ \t]*[=+\-@]/.test(part)) {
          return `'${part}`;
        }
      }
      return part;
    })
    .join("");
  if (hasDangerousStart) {
    str = `'${str}`;
  }
  return str;
}

/**
 * Escape a single CSV cell per RFC 4180 and sanitize formula prefixes.
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  const sanitized = sanitizeCsvCell(value);
  const escaped = sanitized.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Download an array of rows as a UTF-8 CSV file.
 *
 * @param {string} filename - Output filename (with or without .csv extension)
 * @param {string[]} headers - Column headers
 * @param {Array<Array<unknown>>} rows - Row values matching headers
 */
export function exportToCsv(filename, headers = [], rows = []) {
  const safeName = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  const csvLines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];

  const blob = new Blob([csvLines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", safeName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default exportToCsv;

