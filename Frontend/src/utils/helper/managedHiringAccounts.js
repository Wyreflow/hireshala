// Local storage helpers for the Admin "Managed Hiring" module.
export const MANAGED_HIRING_ACCOUNTS_KEY = "managed_hiring_hr_accounts";

const LEGACY_MOCK_NAMES = new Set([
  "ananya mehta",
  "rahul verma",
  "priya sharma",
  "neha gupta",
  "arjun patel",
  "karan singh",
]);

/**
 * Retrieve cached Managed Hiring HR accounts from localStorage.
 * Automatically purges any legacy mock data to prevent flashing old mock records.
 */
export function getStoredHrAccounts() {
  try {
    const raw = localStorage.getItem(MANAGED_HIRING_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // If cache contains old mock accounts, purge it immediately
        const hasLegacyMock = parsed.some((h) =>
          LEGACY_MOCK_NAMES.has(String(h.name || "").toLowerCase().trim())
        );
        if (hasLegacyMock) {
          localStorage.removeItem(MANAGED_HIRING_ACCOUNTS_KEY);
          return [];
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Failed to read stored HR accounts:", err);
  }
  return [];
}

/**
 * Persist Managed Hiring HR accounts to localStorage.
 */
export function saveStoredHrAccounts(accounts) {
  try {
    if (Array.isArray(accounts)) {
      localStorage.setItem(
        MANAGED_HIRING_ACCOUNTS_KEY,
        JSON.stringify(accounts)
      );
    }
  } catch (err) {
    console.warn("Failed to persist HR accounts:", err);
  }
}

/**
 * Clear persisted Managed Hiring HR accounts cache.
 */
export function clearStoredHrAccounts() {
  try {
    localStorage.removeItem(MANAGED_HIRING_ACCOUNTS_KEY);
  } catch (err) {
    console.warn("Failed to clear stored HR accounts:", err);
  }
}
