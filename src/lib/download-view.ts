import type { DownloadEntry, DownloadState } from "./types";

export type DownloadStatusFilter = "all" | "active" | "paused" | "done" | "failed";
export type DownloadSort = "newest" | "oldest" | "title";

export interface DownloadView {
  search: string;
  status: DownloadStatusFilter;
  sort: DownloadSort;
  label: string | null;
}

export const DEFAULT_DOWNLOAD_VIEW: DownloadView = { search: "", status: "all", sort: "newest", label: null };

/** A download that was added but never started reads as paused: neither is running. */
const STATES: Record<Exclude<DownloadStatusFilter, "all">, DownloadState[]> = {
  active: ["queued", "downloading"],
  paused: ["paused", "none"],
  done: ["done"],
  failed: ["failed"],
};

export function isFiltered(view: DownloadView): boolean {
  return view.search.trim() !== "" || view.status !== "all" || view.label !== null;
}

/** The downloads a view shows, in its order. Every word of the search must appear in the title. */
export function viewDownloads(entries: DownloadEntry[], view: DownloadView): DownloadEntry[] {
  const words = view.search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((d) => {
    if (view.label !== null && d.label !== view.label) return false;
    if (view.status !== "all" && !STATES[view.status].includes(d.state)) return false;
    const title = d.title.toLowerCase();
    return words.every((word) => title.includes(word));
  });
  switch (view.sort) {
    case "newest":
      return shown.sort((a, b) => b.time - a.time);
    case "oldest":
      return shown.sort((a, b) => a.time - b.time);
    case "title":
      return shown.sort((a, b) => a.title.localeCompare(b.title));
  }
}
