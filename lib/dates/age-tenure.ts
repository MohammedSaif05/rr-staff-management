import { parseCalendarDate } from "@/lib/dates/qatar";

/**
 * Computes full years of age from a YYYY-MM-DD birth date relative to todayIso.
 */
export function computeAgeYears(
  dobIso: string | null | undefined,
  todayIso: string
): number | null {
  if (!dobIso) return null;
  const dob = parseCalendarDate(dobIso);
  const today = parseCalendarDate(todayIso);
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const mDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && today.getUTCDate() < dob.getUTCDate())) {
    age--;
  }
  return age >= 0 && age < 130 ? age : null;
}

/**
 * Formats tenure neatly (e.g. "2y 4m", "7m", "< 1m") from DOJ.
 */
export function formatTenure(
  joiningIso: string | null | undefined,
  todayIso: string
): string {
  if (!joiningIso) return "—";
  const join = parseCalendarDate(joiningIso);
  const today = parseCalendarDate(todayIso);
  if (join > today) return "Upcoming";
  let months =
    (today.getUTCFullYear() - join.getUTCFullYear()) * 12 +
    (today.getUTCMonth() - join.getUTCMonth());
  if (today.getUTCDate() < join.getUTCDate()) {
    months--;
  }
  if (months < 1) return "< 1m";
  const yrs = Math.floor(months / 12);
  const rem = months % 12;
  if (yrs === 0) return `${rem}m`;
  if (rem === 0) return `${yrs}y`;
  return `${yrs}y ${rem}m`;
}

/**
 * Calendar day difference: (expiryIso - todayIso).
 * Negative = already expired; 0 = expires today; positive = days remaining.
 */
export function daysUntilDate(expiryIso: string, todayIso: string): number {
  const exp = parseCalendarDate(expiryIso).getTime();
  const today = parseCalendarDate(todayIso).getTime();
  return Math.round((exp - today) / (24 * 60 * 60 * 1000));
}
