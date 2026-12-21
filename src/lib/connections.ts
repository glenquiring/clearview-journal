// Path: src/lib/connections.ts   Change type: NEW
// Small helpers for the page that asks before an app connects, and for Settings → Connected apps.

/** Whether the browser is on the page Supabase sends you to when an app asks to connect. */
export function isConsentPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, "") === "/oauth/consent";
}

/** The host an app will send you back to, for showing before you decide. */
export function returnHost(redirectUri: string): string {
  try {
    return new URL(redirectUri).host || redirectUri;
  } catch {
    return redirectUri;
  }
}

/** True for an address on the computer in front of you, which any program on it can claim. */
export function isLoopbackHost(redirectUri: string): boolean {
  try {
    const { hostname } = new URL(redirectUri);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

/** True only for Claude's own return address, over https. Anything else gets a warning. */
export function isTrustedReturn(redirectUri: string): boolean {
  try {
    const url = new URL(redirectUri);
    return url.protocol === "https:" && url.hostname === "claude.ai";
  } catch {
    return false;
  }
}

/** "today", "yesterday", or a short date, for when an app last read the journal. */
export function lastUsedLabel(iso: string | null, now = new Date()): string {
  if (!iso) return "Not used yet";
  const then = new Date(iso);
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) /
      86_400_000,
  );
  const time = then.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (days <= 0) return `Last read today at ${time}`;
  if (days === 1) return `Last read yesterday at ${time}`;
  return `Last read ${then.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
}
