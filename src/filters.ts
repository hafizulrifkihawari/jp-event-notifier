import type { Prefs } from "./auth/db";
import type { EventRow } from "./db";

export interface Filters {
  area: string | null;
  category: string | null;
  freeOnly: boolean;
}

function areasOf(r: EventRow): string[] {
  return (r.areas_ja ?? "").split(",").filter(Boolean);
}

export function applyFilters(rows: EventRow[], f: Filters): EventRow[] {
  return rows.filter(
    (r) =>
      (!f.area || areasOf(r).includes(f.area)) &&
      (!f.category || r.category_ja === f.category) &&
      (!f.freeOnly || r.is_free === 1),
  );
}

// An empty list means "all". An event with no area matches any area choice.
export function matchesPrefs(r: EventRow, p: Prefs): boolean {
  const areas = areasOf(r);
  const areaOk = p.areas.length === 0 || areas.length === 0 ||
    areas.some((a) => p.areas.includes(a));
  const categoryOk = p.categories.length === 0 ||
    (r.category_ja !== null && p.categories.includes(r.category_ja));
  return areaOk && categoryOk && (!p.freeOnly || r.is_free === 1);
}
