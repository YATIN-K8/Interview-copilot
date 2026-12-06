/** Move pre-rebrand browser state on first access. */
export function readStoredValue(key: string): string | null {
  const current = window.localStorage.getItem(key);
  const previousKey = key.replace(/^antifirm/, "aural");
  const previous = window.localStorage.getItem(previousKey);
  if (previous !== null) {
    if (current === null) {
      try {
        window.localStorage.setItem(key, previous);
      } catch {
        return previous;
      }
    }
    try {
      window.localStorage.removeItem(previousKey);
    } catch {
      // Keep returning the readable value if cleanup is unavailable.
    }
  }
  return current ?? previous;
}

export function clearStoredValue(key: string) {
  window.localStorage.removeItem(key);
  window.localStorage.removeItem(key.replace(/^antifirm/, "aural"));
}
