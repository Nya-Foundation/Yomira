import { DEFAULT_LIST_PARAMS, type ListParams, type ToplistTimespan } from "./types";

export const TOPLIST_TIMESPANS: ToplistTimespan[] = ["yesterday", "month", "year", "all"];

interface SavedListState {
  params: ListParams;
  searchInput: string;
  startPage: number;
  timespan: ToplistTimespan;
}

const LIST_STATE = "exviewer.liststate";

/** History entries per destination whose exact state is retained. Older ones
 * fall back to the destination's last state rather than growing without end. */
const LIST_STATE_LIMIT = 12;

/** Per-mode list state (search text, filters, jump target, toplist timespan)
 * so navigating into a gallery/reader and back restores the exact previous
 * state. */
export function loadListState(mode: string, entry: string): SavedListState | null {
  try {
    const raw = sessionStorage.getItem(`${LIST_STATE}.${mode}.${entry}`) ?? sessionStorage.getItem(`${LIST_STATE}.${mode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedListState>;
    if (typeof parsed.searchInput !== "string" || typeof parsed.params !== "object" || parsed.params === null) {
      return null;
    }
    return {
      params: { ...DEFAULT_LIST_PARAMS, ...parsed.params },
      searchInput: parsed.searchInput,
      startPage: Number(parsed.startPage) || 0,
      timespan: parsed.timespan && TOPLIST_TIMESPANS.includes(parsed.timespan) ? parsed.timespan : "month",
    };
  } catch {
    return null;
  }
}

export function saveListState(mode: string, entry: string, state: SavedListState) {
  try {
    const blob = JSON.stringify(state);
    sessionStorage.setItem(`${LIST_STATE}.${mode}`, blob);
    sessionStorage.setItem(`${LIST_STATE}.${mode}.${entry}`, blob);

    const indexKey = `${LIST_STATE}.${mode}:index`;
    let prior: string[] = [];
    try {
      const raw: unknown = JSON.parse(sessionStorage.getItem(indexKey) ?? "[]");
      if (Array.isArray(raw)) prior = raw.filter((id): id is string => typeof id === "string");
    } catch {
      /* unreadable index — rebuild it from this entry */
    }
    const kept = [entry, ...prior.filter((id) => id !== entry)];
    for (const stale of kept.splice(LIST_STATE_LIMIT)) {
      sessionStorage.removeItem(`${LIST_STATE}.${mode}.${stale}`);
    }
    sessionStorage.setItem(indexKey, JSON.stringify(kept));
  } catch {
    /* storage full or unavailable — state restore is best-effort */
  }
}

/** What the search box on Home last held. */
export function lastHomeSearch(): string {
  return loadListState("home", "")?.searchInput.trim() ?? "";
}
