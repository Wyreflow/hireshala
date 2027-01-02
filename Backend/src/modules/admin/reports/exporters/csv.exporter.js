/**
 * Neutralize spreadsheet formula injection while preserving legitimate values,
 * Unicode characters, commas, quotes, and normal multiline text.
 */
const sanitizeCsvCell = (value) => {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const raw = String(value);
  const hasDangerousStart = /^[ \t\r\n\f\v\u00A0]*[=+\-@]|^[\t\r\n]/.test(raw);
  // Neutralize formula prefixes immediately following embedded CR/LF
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
  // Neutralize leading whitespace/control prefix before =+-@ or leading tab/CR/LF
  if (hasDangerousStart) {
    str = `'${str}`;
  }
  return str;
};

const escapeCsvValue = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  const sanitizedValue = sanitizeCsvCell(value);

  return `"${sanitizedValue.replace(/"/g, '""')}"`;
};

const convertToCsv = (data, columns) => {
  const header = columns
    .map((column) => escapeCsvValue(column.label))
    .join(",");

  const rows = data.map((item) =>
    columns
      .map((column) => escapeCsvValue(column.value(item)))
      .join(",")
  );

  return [header, ...rows].join("\n");
};

export {
  convertToCsv,
  sanitizeCsvCell,
};