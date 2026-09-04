/**
 * Bucket raw daily contribution counts into a series at the requested interval.
 * Input dates are ISO "YYYY-MM-DD" strings; all math is done in UTC so results
 * are stable regardless of the server's timezone.
 */
import type { DayCount } from "./github";

export type Interval = "day" | "week" | "month";

export interface SeriesPoint {
  /** ISO date of the bucket start (YYYY-MM-DD). */
  date: string;
  /** Summed contributions in the bucket. */
  value: number;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Sunday on or before the given date (GitHub weeks start on Sunday). */
function weekStart(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return ymd(d);
}

function monthStart(dateStr: string): string {
  return dateStr.slice(0, 7) + "-01";
}

export function toSeries(days: DayCount[], interval: Interval): SeriesPoint[] {
  const sorted = [...days].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );

  if (interval === "day") {
    return sorted.map((d) => ({ date: d.date, value: d.count }));
  }

  const keyFn = interval === "week" ? weekStart : monthStart;
  // Map preserves insertion order; sorted input + monotonic key => chronological.
  const buckets = new Map<string, number>();
  for (const d of sorted) {
    const k = keyFn(d.date);
    buckets.set(k, (buckets.get(k) ?? 0) + d.count);
  }
  return [...buckets.entries()].map(([date, value]) => ({ date, value }));
}

/** Short month name for an ISO date, e.g. "2025-03-14" -> "Mar". */
export function monthLabel(dateStr: string): string {
  const idx = Number(dateStr.slice(5, 7)) - 1;
  return MONTHS[idx] ?? "";
}
