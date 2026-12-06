import { categoryLabel, type TFunction } from "./i18n";
import { CATEGORIES, type Category, type ListParams, type QuickSearch } from "./types";

/** What a saved search can carry besides its keyword. */
export type SavedFilters = Pick<ListParams, "categories" | "minRating" | "minPages" | "maxPages">;

const KNOWN = new Set<string>(CATEGORIES);

export function hasFilters(f: SavedFilters): boolean {
  return f.categories !== null || f.minRating !== null || f.minPages !== null || f.maxPages !== null;
}

/** The filters stored with a saved search, or null when it is only a keyword. */
export function savedFilters(q: QuickSearch): SavedFilters | null {
  const categories = (q.categories ?? "").split(",").filter((c): c is Category => KNOWN.has(c));
  const limit = (n: number) => (n > 0 ? n : null);
  const filters: SavedFilters = {
    categories: categories.length ? categories : null,
    minRating: limit(q.minRating),
    minPages: limit(q.minPages),
    maxPages: limit(q.maxPages),
  };
  return hasFilters(filters) ? filters : null;
}

/** The stored form of the current filters, for `createQuickSearch`. */
export function filtersToSave(f: SavedFilters) {
  return {
    categories: f.categories?.length ? f.categories.join(",") : null,
    minRating: f.minRating,
    minPages: f.minPages,
    maxPages: f.maxPages,
  };
}

function sameCategories(a: Category[] | null, b: Category[] | null): boolean {
  if (a === null || b === null) return a === b;
  return a.length === b.length && a.every((c) => b.includes(c));
}

function sameFilters(a: SavedFilters, b: SavedFilters): boolean {
  return (
    sameCategories(a.categories, b.categories) &&
    a.minRating === b.minRating &&
    a.minPages === b.minPages &&
    a.maxPages === b.maxPages
  );
}

/**
 * Whether the listing shows this saved search. A keyword-only entry counts as
 * active while its keyword is part of the query, since applying one adds to
 * what is typed; an entry with filters has to match the whole search.
 */
export function isSavedActive(q: QuickSearch, search: string, current: SavedFilters): boolean {
  const filters = savedFilters(q);
  if (!filters) return search.includes(q.keyword);
  return search.trim() === q.keyword && sameFilters(filters, current);
}

/** Whether saving the current search would duplicate an entry. */
export function isAlreadySaved(entries: QuickSearch[], search: string, current: SavedFilters): boolean {
  const keyword = search.trim();
  return entries.some((q) => {
    const filters = savedFilters(q);
    if (q.keyword !== keyword) return false;
    return filters ? sameFilters(filters, current) : !hasFilters(current);
  });
}

/** A short description of the filters, used as a tooltip and as the name of a search with no keyword. */
export function filterSummary(f: SavedFilters, t: TFunction): string {
  const parts: string[] = [];
  if (f.categories) {
    parts.push(
      f.categories.length <= 2
        ? f.categories.map(categoryLabel).join(", ")
        : t("saved.categories", { n: f.categories.length }),
    );
  }
  if (f.minRating !== null) parts.push(t("saved.rating", { n: f.minRating }));
  if (f.minPages !== null && f.maxPages !== null) parts.push(t("saved.pagesRange", { a: f.minPages, b: f.maxPages }));
  else if (f.minPages !== null) parts.push(t("saved.pagesMin", { n: f.minPages }));
  else if (f.maxPages !== null) parts.push(t("saved.pagesMax", { n: f.maxPages }));
  return parts.join(" · ");
}
