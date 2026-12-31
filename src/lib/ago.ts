import type { Dict } from "@/i18n";
import { fmtDate, plural, type Locale } from "./format";

/** "5 minutes ago", "3 days ago", and the date itself once it is more than a month back. */
export function ago(at: string | Date, t: Dict, locale: Locale, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  if (m < 2) return t.common.justNow;
  if (m < 60) return plural(t.common.minutesAgo, m, locale);
  if (m < 60 * 24) return plural(t.common.hoursAgo, Math.floor(m / 60), locale);
  if (m < 60 * 24 * 31) return plural(t.common.daysAgo, Math.floor(m / 1440), locale);
  return fmtDate(at, locale);
}

/** Accounts of people without an email get a made-up address that can never receive mail. It is not shown. */
export const NO_EMAIL = "@no-email.invalid";
export const shownEmail = (email: string) => (email.endsWith(NO_EMAIL) ? null : email);
