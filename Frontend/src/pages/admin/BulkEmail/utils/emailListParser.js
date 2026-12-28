const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
export const MAX_BULK_RECIPIENTS = 100000;

export function parseEmailInput(rawText = "") {
  const tokens = String(rawText)
    .split(/[\s,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const seen = new Set();
  const validEmails = [];
  let invalidCount = 0;
  let duplicateCount = 0;

  for (const token of tokens) {
    if (!EMAIL_REGEX.test(token)) {
      invalidCount += 1;
      continue;
    }
    if (seen.has(token)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(token);
    if (validEmails.length < MAX_BULK_RECIPIENTS) {
      validEmails.push(token);
    }
  }

  return {
    validEmails,
    invalidCount,
    duplicateCount,
    exceededLimit: seen.size > MAX_BULK_RECIPIENTS,
  };
}

export function extractEmailsFromCsvText(csvText = "") {
  const lines = String(csvText)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const firstRowCols = lines[0].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
  const emailColIdx = firstRowCols.findIndex((col) =>
    /^(e-?mail|email\s*address|recipient)$/i.test(col)
  );

  if (emailColIdx !== -1 && lines.length > 1) {
    const extracted = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i].split(",");
      const cell = (cols[emailColIdx] || "").trim().replace(/^"|"$/g, "");
      if (cell) extracted.push(cell);
    }
    return extracted;
  }

  return String(csvText)
    .split(/[\s,;]+/)
    .map((c) => c.trim().replace(/^"|"$/g, ""))
    .filter(Boolean);
}
