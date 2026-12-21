/**
 * The name a signed-in person goes by in a house, taken from their account so
 * they are never asked for it twice: the account's name, else the part of the
 * e-mail address before the "@". Null when the account has neither.
 */
export function nameFromAccount(user: { name?: string | null; email?: string | null } | null | undefined): string | null {
  const named = user?.name?.trim();
  if (named) return named.slice(0, 60);
  const local = user?.email?.split("@")[0]?.trim();
  if (!local) return null;
  // "sara.k_99" reads better as "Sara K 99".
  const words = local.split(/[._\-+]+/).filter(Boolean).join(" ");
  const out = words.charAt(0).toUpperCase() + words.slice(1);
  return out === "" ? null : out.slice(0, 60);
}

const KEY = "hwl.name";

/** The name this browser's person used last time, or "". Never throws. */
export function rememberedName(): string {
  try {
    return window.localStorage.getItem(KEY)?.trim().slice(0, 60) ?? "";
  } catch {
    return "";
  }
}

/** Keeps a name for next time. Never throws. */
export function rememberName(name: string): void {
  try {
    const clean = name.trim().slice(0, 60);
    if (clean) window.localStorage.setItem(KEY, clean);
  } catch {
    // A browser that keeps nothing simply asks again.
  }
}
