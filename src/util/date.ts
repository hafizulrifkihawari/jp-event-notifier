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

export function formatRange(start: string | null, end: string | null): string {
  if (!start) return "Dates: see source";
  if (!end || end === start) return start;
  return `${start} → ${end}`;
}
