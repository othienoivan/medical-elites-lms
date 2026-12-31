export function safeInternalRedirect(value: string | null, fallback: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

// Earlier clients stored the last exam route on sign-out. These entries
// carry no account identity. Only follow an exam link from the current URL.
export function safeStoredRedirect(value: string | null, fallback: string) {
  const path = safeInternalRedirect(value, "");
  if (!path || /^\/(?:examinations|tutor\/(?:exams|exam-submissions))(?:[/?#]|$)/i.test(path)) return fallback;
  return path;
}
