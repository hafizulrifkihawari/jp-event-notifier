const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

// Today's date in Japan as YYYY-MM-DD.
export function todayJst(now: Date = new Date()): string {
  return new Date(now.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// 0 = Sunday, 1 = Monday, in Japan time.
export function weekdayJst(now: Date = new Date()): number {
  return new Date(now.getTime() + JST_OFFSET_MS).getUTCDay();
}

// "2026-12-19" -> "19/12". The year is left out to keep it short.
function dayMonth(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[2]}/${m[1]}` : iso;
}

export function formatRange(start: string | null, end: string | null): string {
  if (!start) return "Dates: see source";
  if (!end || end === start) return dayMonth(start);
  return `${dayMonth(start)}-${dayMonth(end)}`;
}

function dayNumber(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(t) ? null : t / 86_400_000;
}

interface Dated {
  event_id: number;
  start_date: string | null;
  end_date: string | null;
}

// Start date nearest to today first, then end date nearest to today.
// A missing end date counts as a one-day event. A missing start date goes last.
export function nearestFirst<T extends Dated>(rows: T[], today: string): T[] {
  const base = dayNumber(today) ?? 0;
  const gap = (iso: string | null) => {
    const n = dayNumber(iso);
    return n === null ? Number.MAX_SAFE_INTEGER : Math.abs(n - base);
  };
  return [...rows].sort(
    (a, b) =>
      gap(a.start_date) - gap(b.start_date) ||
      gap(a.end_date ?? a.start_date) - gap(b.end_date ?? b.start_date) ||
      a.event_id - b.event_id,
  );
}
