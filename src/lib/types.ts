export const CATEGORIES = [
  "Doujinshi",
  "Manga",
  "Artist CG",
  "Game CG",
  "Western",
  "Non-H",
  "Image Set",
  "Cosplay",
  "Asian Porn",
  "Misc",
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface GalleryInfo {
  gid: number;
  token: string;
  title: string;
  titleJpn: string | null;
  category: Category;
  uploader: string;
  posted: number; // epoch seconds
  pages: number;
  rating: number; // 0..5
  ratedCount: number;
  favorited: number;
  language: string;
  thumb: string;
  size: number; // bytes
  torrentCount: number;
  fileCount: number;
  /** The collection the gallery is in, -1 when it is in none. */
  favoriteSlot: number;
}

export interface GalleryRef {
  gid: number;
  token: string;
}

export type ListPage = number | string;

export interface GalleryListResponse {
  galleries: GalleryInfo[];
  nextPage: ListPage | null;
  total: number;
  /** Total page count of this listing, 0 when unknown. */
  pages: number;
}

export interface TagGroup {
  namespace: string;
  tags: string[];
}

export interface Comment {
  id: number;
  author: string;
  score: number;
  time: number; // epoch seconds
  /** Epoch seconds of the last edit, 0 when never edited. */
  lastEdited: number;
  text: string;
}

export interface PreviewPage {
  index: number;
  thumb: string;
  /** Size of this page's cell when `thumb` is a sheet shared by several pages,
   *  and where the cell starts in it. Zero when `thumb` is the page's own image. */
  width: number;
  height: number;
  offsetX: number;
}

export interface PreviewSet {
  gid: number;
  /** The first preview page, which arrives with the gallery detail. */
  previews: PreviewPage[];
  /** Preview pages the site splits the gallery into. */
  pages: number;
}

export interface GalleryDetail extends GalleryInfo {
  tags: TagGroup[];
  comments: Comment[];
  /** Total comment count (may exceed `comments.length` when more pages exist). */
  commentCount: number;
  /** True when the comment section has more pages than the ones in `comments`. */
  hasMoreComments: boolean;
  previewSet: PreviewSet;
  myRating: number;
  /** The version this one replaced, and the latest one that replaces it. */
  parent: GalleryRef | null;
  newer: GalleryRef | null;
}

export interface PageData {
  index: number;
  url: string;
  width: number;
  height: number;
}

export interface ListParams {
  page: number;
  search: string;
  categories: Category[] | null; // null = all
  minRating: number | null;
  minPages: number | null;
  maxPages: number | null;
  /** e-hentai f_sname: include gallery names in text search. */
  enableUploader: boolean;
  /** e-hentai f_stags: include gallery tags in text search. */
  enableTags: boolean;
  /** e-hentai f_sdesc: search gallery descriptions. */
  searchDesc: boolean;
  /** e-hentai f_storr: search torrent filenames. */
  searchTorrent: boolean;
  /** e-hentai f_sdt1: search low-power tags. */
  searchLowPowerTags: boolean;
  /** e-hentai f_sdt2: search downvoted tags. */
  searchDownvotedTags: boolean;
  /** e-hentai f_sh: search expunged galleries. */
  searchExpunged: boolean;
}

export const DEFAULT_LIST_PARAMS: ListParams = {
  page: 0,
  search: "",
  categories: null,
  minRating: null,
  minPages: null,
  maxPages: null,
  enableUploader: true,
  enableTags: true,
  searchDesc: false,
  searchTorrent: false,
  searchLowPowerTags: false,
  searchDownvotedTags: false,
  searchExpunged: false,
};

export type ToplistTimespan = "yesterday" | "month" | "year" | "all";

export interface FavoriteItem extends GalleryInfo {
  favoritedTime: number;
}

/** One of the account's ten favorite collections, as the site names it. */
export interface FavoriteCollection {
  name: string;
  count: number;
}

// ---------------------------------------------------------------------------
// Downloads (`DownloadDto` in src-tauri/src/commands/downloads.rs).
// `thumb` is a regular (uncached) URL served through the image cache like
// any other gallery thumb.
// ---------------------------------------------------------------------------

export type DownloadState =
  | "none"
  | "queued"
  | "downloading"
  | "paused"
  | "done"
  | "failed";

export interface DownloadedGallery {
  gid: number;
  token: string;
  title: string;
  pages: number;
  availablePages: number[];
}

export interface DownloadEntry {
  gid: number;
  token: string;
  title: string;
  thumb: string;
  category: string;
  pages: number;
  state: DownloadState;
  label: string | null;
  dirname: string | null;
  finishedPages: number;
  localThumb?: string | null;
  dirPath: string | null;
  error: string | null;
  time: number; // epoch milliseconds
  /** Set while the gallery downloads as one archive; `total` is 0 until known. */
  archive?: { received: number; total: number } | null;
}

// ---------------------------------------------------------------------------
// Torrents and archiver (`TorrentDto` / `ArchiverInfoDto` in src-tauri).
// `TorrentInfo.size` is bytes. Archive costs and sizes are the site's own
// wording ("Free!", "390 GP", "18.56 MiB").
// ---------------------------------------------------------------------------

export interface TorrentInfo {
  name: string;
  size: number; // bytes
  seeds: number;
  peers: number;
  downloads: number;
  url: string;
}

export type ArchiveResolution = "res" | "org";

export interface ArchiveOption {
  resolution: ArchiveResolution;
  cost: string;
  size: string;
}

export interface ArchiverInfo {
  options: ArchiveOption[];
  funds: { gp: number; credits: number } | null;
}

/** GP in thousands, as the GP exchange states it, and credits. */
export interface Balance {
  kgp: number;
  credits: number;
}

// ---------------------------------------------------------------------------
// News (`NewsItemDto`), quota (`QuotaDto`) and search history.
// Quota counters are -1 (or null) when unknown; `imageResetSeconds` /
// `searchResetSeconds` count down to the next reset when known.
// ---------------------------------------------------------------------------

/** This build's version and a newer published release, if one is known. */
export interface UpdateStatus {
  current: string;
  latest: { version: string; url: string } | null;
}

export interface NewsItem {
  title: string;
  date: string;
  body: string;
  link: string;
}

export interface Quota {
  imagesUsed: number | null;
  imagesTotal: number | null;
  imageResetSeconds: number | null;
  searchesUsed: number | null;
  searchesTotal: number | null;
  searchResetSeconds: number | null;
}

// ---------------------------------------------------------------------------
// Errors — Rust rejects with a serialized `{ kind, message }` object
// (see src-tauri/src/core/error.rs).
// ---------------------------------------------------------------------------

export type ApiErrorKind =
  | "network"
  | "httpStatus"
  | "parse"
  | "notSignedIn"
  | "image509"
  | "bandwidthExceeded"
  | "cookie"
  | "db"
  | "pageUnavailable"
  | "cancelled"
  | "eh";

// ---------------------------------------------------------------------------
// History (`HistoryEntryDto` in src-tauri/src/commands/app.rs). `time` is
// epoch milliseconds (same as the mock layer's Date.now()).
// ---------------------------------------------------------------------------

export interface HistoryEntry {
  gid: number;
  token: string;
  title: string;
  thumb: string;
  category: string;
  time: number;
  pages: number;
}

// ---------------------------------------------------------------------------
// Quick searches (`QuickSearchDto`). `-1` = unset on the numeric fields.
// ---------------------------------------------------------------------------

export interface QuickSearch {
  id: number;
  name: string;
  keyword: string;
  categories: string | null;
  minRating: number;
  minPages: number;
  maxPages: number;
  time: number;
}

// ---------------------------------------------------------------------------
// Blacklist (`BlacklistDto`).
// ---------------------------------------------------------------------------

export interface BlacklistEntry {
  id: number;
  type: string; // "title" | "uploader" | "tag" | "tag_namespace" | ...
  content: string;
  time: number;
}

// ---------------------------------------------------------------------------
// Network config — verbatim mirror of `NetworkConfig` in
// src-tauri/src/app_state.rs.
// ---------------------------------------------------------------------------

export interface NetworkConfig {
  site: string; // "e" | "ex"
  proxyType: string; // "none" | "http" | "socks5"
  proxyHost: string;
  proxyPort: number;
  dohEnabled: boolean;
  hosts: Record<string, string[]>;
  imageCacheSizeMb: number;
  imageResolution: string;
  downloadConcurrency: number; // 1–8
}

// ---------------------------------------------------------------------------
// Tag dictionary (`Suggestion` in src-tauri/src/tags/db.rs, `TagDbStatusDto`
// in src-tauri/src/commands/tags.rs). An empty `name` marks a namespace
// suggestion (query was a bare prefix of a namespace).
// ---------------------------------------------------------------------------

export interface TagSuggestion {
  namespace: string;
  name: string;
  translated: string;
}

export interface TagDbStatus {
  available: boolean;
  /** Commit of the translation database; "" when unavailable. */
  version: string;
  entryCount: number;
}
