import { expect, test } from "bun:test";
import { filtersToSave, isAlreadySaved, isSavedActive, savedFilters, type SavedFilters } from "../src/lib/saved-search";
import type { QuickSearch } from "../src/lib/types";

const none: SavedFilters = { categories: null, minRating: null, minPages: null, maxPages: null };
const entry = (over: Partial<QuickSearch>): QuickSearch => ({
  id: 1, name: "n", keyword: "", categories: null, minRating: -1, minPages: -1, maxPages: -1, time: 0, ...over,
});

test("filters survive the round trip through their stored form", () => {
  const filters: SavedFilters = { categories: ["Non-H", "Artist CG"], minRating: 3.5, minPages: 20, maxPages: null };
  const stored = filtersToSave(filters);
  expect(stored.categories).toBe("Non-H,Artist CG");
  expect(savedFilters(entry({ ...stored, minRating: 3.5, minPages: 20, maxPages: -1 }))).toEqual(filters);
});

test("an entry without usable filters is a plain keyword", () => {
  expect(savedFilters(entry({ keyword: "language:english" }))).toBeNull();
  // Earlier versions and other clients may leave values this one does not understand.
  expect(savedFilters(entry({ categories: "[]", minRating: 0 }))).toBeNull();
});

test("a keyword is active inside a longer query; a filtered search only as a whole", () => {
  const keyword = entry({ keyword: "language:english" });
  expect(isSavedActive(keyword, "language:english artist:x", none)).toBe(true);

  const filtered = entry({ keyword: "artist:x", categories: "Manga", minPages: 20 });
  const current: SavedFilters = { ...none, categories: ["Manga"], minPages: 20 };
  expect(isSavedActive(filtered, " artist:x ", current)).toBe(true);
  expect(isSavedActive(filtered, "artist:x language:english", current)).toBe(false);
  expect(isSavedActive(filtered, "artist:x", { ...current, minPages: 30 })).toBe(false);
});

test("saving is offered only for a search that is not saved yet", () => {
  const entries = [entry({ keyword: "artist:x" }), entry({ keyword: "", categories: "Manga,Non-H" })];
  expect(isAlreadySaved(entries, "artist:x", none)).toBe(true);
  expect(isAlreadySaved(entries, "artist:x", { ...none, minRating: 4 })).toBe(false);
  expect(isAlreadySaved(entries, "", { ...none, categories: ["Non-H", "Manga"] })).toBe(true);
});
