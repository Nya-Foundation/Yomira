import { expect, test } from "bun:test";
import { DEFAULT_DOWNLOAD_VIEW, isFiltered, viewDownloads } from "../src/lib/download-view";
import type { DownloadEntry } from "../src/lib/types";

const entry = (gid: number, over: Partial<DownloadEntry>): DownloadEntry => ({
  gid, token: "t", title: `Gallery ${gid}`, thumb: "", category: "Manga", pages: 10, state: "done",
  label: null, dirname: null, finishedPages: 10, dirPath: null, error: null, time: gid, ...over,
});
const entries = [
  entry(1, { title: "Quiet Canopy Final", state: "done", label: "keep" }),
  entry(2, { title: "Azure Signal", state: "downloading" }),
  entry(3, { title: "Quiet Signal", state: "none" }),
  entry(4, { title: "Burning Circuit", state: "failed", label: "keep" }),
];
const gids = (over: Partial<typeof DEFAULT_DOWNLOAD_VIEW>) =>
  viewDownloads(entries, { ...DEFAULT_DOWNLOAD_VIEW, ...over }).map((d) => d.gid);

test("search needs every word, in any order and case", () => {
  expect(gids({ search: "signal QUIET" })).toEqual([3]);
  expect(gids({ search: "  " })).toEqual([4, 3, 2, 1]);
});

test("status groups what is running and what is not", () => {
  expect(gids({ status: "active" })).toEqual([2]);
  expect(gids({ status: "paused" })).toEqual([3]);
  expect(gids({ status: "failed", label: "keep" })).toEqual([4]);
});

test("sorting does not reorder the list it was given", () => {
  expect(gids({ sort: "oldest" })).toEqual([1, 2, 3, 4]);
  expect(gids({ sort: "title" })).toEqual([2, 4, 1, 3]);
  expect(entries.map((d) => d.gid)).toEqual([1, 2, 3, 4]);
});

test("only a search, a status or a label counts as filtering", () => {
  expect(isFiltered(DEFAULT_DOWNLOAD_VIEW)).toBe(false);
  expect(isFiltered({ ...DEFAULT_DOWNLOAD_VIEW, sort: "title" })).toBe(false);
  expect(isFiltered({ ...DEFAULT_DOWNLOAD_VIEW, status: "done" })).toBe(true);
});
