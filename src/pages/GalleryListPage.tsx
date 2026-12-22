import { nextListPage } from "../lib/pagination";
import { PageToolbar, ScrollRow } from "../components/layout/page-chrome";
import type { ListPage } from "../lib/types";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkPlus, Filter, Hash, Info, Plus, ScanSearch, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { GalleryGrid } from "../components/gallery/gallery-grid";
import { GalleryViewToggle } from "../components/gallery/view-toggle";
import { QuotaBar } from "../components/gallery/quota-bar";
import { AdvancedSearchSheet, CategorySheet } from "../components/search/filter-sheets";
import { ImageSearchDialog, type ImageSearchResult } from "../components/search/image-search-dialog";
import { SearchHistoryDropdown } from "../components/search/search-history";
import { useTagAutocomplete } from "../components/search/tag-autocomplete";
import { Button, GhostLink } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Spinner } from "../components/ui/spinner";
import { ACTIVE_TINT, Tabs, tabButtonId, tabPanelId } from "../components/ui/tabs";
import { Tooltip } from "../components/ui/tooltip";
import {
  checkSignIn,
  createQuickSearch,
  deleteQuickSearch,
  getGalleryList,
  quickSearchList,
  recordSearch,
  type ListMode,
} from "../lib/api";
import { useT } from "../lib/i18n";
import {
  DEFAULT_LIST_PARAMS,
  type GalleryInfo,
  type ListParams,
  type QuickSearch,
  type ToplistTimespan,
} from "../lib/types";
import { MODE_CAPS } from "../lib/list-modes";
import { infiniteGridProps, LIST_CACHE } from "../lib/infinite-grid";
import { useDebounced } from "../lib/use-debounced";
import { filterSummary, filtersToSave, hasFilters, isAlreadySaved, isSavedActive, savedFilters } from "../lib/saved-search";
import { useMediaQuery } from "../lib/use-media-query";
import { useToastedMutation } from "../lib/use-toasted-mutation";
import { cn } from "../lib/utils";

const TOPLIST_TIMESPANS: ToplistTimespan[] = ["yesterday", "month", "year", "all"];

interface SavedListState {
  params: ListParams;
  searchInput: string;
  startPage: number;
  timespan: ToplistTimespan;
}

const LIST_STATE = "exviewer.liststate";
const ACTIVE_FILTER = ACTIVE_TINT;

/** History entries per destination whose exact state is retained. Older ones
 * fall back to the destination's last state rather than growing without end. */
const LIST_STATE_LIMIT = 12;

/** Per-mode list state (search text, filters, jump target, toplist timespan)
 * so navigating into a gallery/reader and back restores the exact previous
 * state. */
function loadListState(mode: string, entry: string): SavedListState | null {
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

function saveListState(mode: string, entry: string, state: SavedListState) {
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

export function GalleryListPage({ mode }: { mode: ListMode }) {
  const t = useT();
  const caps = MODE_CAPS[mode];
  const queryClient = useQueryClient();
  const location = useLocation();
  const [saved] = useState(() => loadListState(mode, location.key));
  const [timespan, setTimespan] = useState<ToplistTimespan>(saved?.timespan ?? "month");
  const [params, setParams] = useState<ListParams>(() => ({ ...(saved?.params ?? DEFAULT_LIST_PARAMS), search: new URLSearchParams(location.search).get("search") ?? saved?.searchInput ?? "" }));
  const [searchInput, setSearchInput] = useState<string>(
    () => new URLSearchParams(window.location.search).get("search") ?? saved?.searchInput ?? "",
  );
  // 300ms is shorter than an ordinary pause between words, so composing a
  // query executed a listing per pause — each taking a slot in the 500ms
  // queue ahead of the search actually meant. Trimming before the debounce
  // also stops a trailing space counting as a different query.
  const search = useDebounced(searchInput.trim(), 700);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [advSheetOpen, setAdvSheetOpen] = useState(false);
  const [newQuick, setNewQuick] = useState("");
  const [imgSearchOpen, setImgSearchOpen] = useState(false);
  const [imageResults, setImageResults] = useState<ImageSearchResult | null>(null);
  const [histFocused, setHistFocused] = useState(false);
  const [startPage, setStartPage] = useState(saved && saved.params.search === params.search ? saved.startPage : 0);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState("1");
  // The quick-search row costs a full band; with nothing saved it held only a
  // label and an empty input, so it appears once there is something in it.
  const [quickAdding, setQuickAdding] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const wide = useMediaQuery("(min-width: 640px)");
  const autocomplete = useTagAutocomplete({
    query: searchInput,
    inputRef: searchRef,
    onApply: (nextText) => setSearchInput(nextText),
  });

  useEffect(() => {
    const linkedSearch = new URLSearchParams(location.search).get("search");
    if (linkedSearch !== null) setSearchInput(linkedSearch);
    if (location.state?.focusSearch) searchRef.current?.focus();
  }, [location.search, location.key, location.state]);

  const quickQuery = useQuery({ queryKey: ["quick-searches"], queryFn: quickSearchList });
  const quickEntries = quickQuery.data ?? [];

  const addQuick = useToastedMutation({
    mutationFn: createQuickSearch,
    successMessage: (_data, entry) => t("list.quickAdded", { name: entry.name }),
    errorMessage: t("list.quickAddFailed"),
    invalidateKeys: [["quick-searches"]],
  });
  const removeQuick = useToastedMutation({
    mutationFn: ({ id }: { id: number; name: string }) => deleteQuickSearch(id),
    successMessage: (_data, vars) => t("list.quickDeleted", { name: vars.name }),
    errorMessage: t("list.quickDeleteFailed"),
    invalidateKeys: [["quick-searches"]],
  });

  useEffect(() => {
    setParams((p) => ({ ...p, search }));
  }, [search]);

  /** A keyword adds to what is typed; a search saved with filters is restored whole. */
  const applyQuick = (q: QuickSearch) => {
    const filters = savedFilters(q);
    if (!filters) {
      setSearchInput((cur) => (cur.includes(q.keyword) ? cur : `${cur} ${q.keyword}`.trim()));
      return;
    }
    setSearchInput(q.keyword);
    setParams((p) => ({ ...p, ...filters, search: q.keyword }));
  };
  const canSaveCurrent =
    (searchInput.trim() !== "" || hasFilters(params)) && !isAlreadySaved(quickEntries, searchInput, params);
  const saveCurrent = () => {
    const keyword = searchInput.trim();
    addQuick.mutate({ name: keyword || filterSummary(params, t), keyword, ...filtersToSave(params) });
  };

  /**
   * History records what was committed, not every prefix the user happened to
   * pause inside: it used to fill with fragments like "artist:" that nobody
   * searched for, which then crowded out the real terms in the dropdown.
   */
  const commitSearch = () => {
    const term = searchInput.trim();
    // Enter and leaving the field are explicit: they do not wait out the
    // typing debounce.
    setParams((p) => (p.search === term ? p : { ...p, search: term }));
    if (!term) return;
    void Promise.resolve(recordSearch(term)).then(() =>
      queryClient.invalidateQueries({ queryKey: ["search-history"] }),
    );
  };

  // any change to the search params or mode starts the listing back at page 1.
  // Identity changes don't count (the debounced search re-sets params with the
  // same values on mount) — only real content changes reset the jump target.
  const paramsContent = JSON.stringify(params);
  const prevParamsContent = useRef<string | null>(null);
  useEffect(() => {
    if (prevParamsContent.current === null) {
      prevParamsContent.current = paramsContent;
      return;
    }
    if (prevParamsContent.current !== paramsContent) {
      prevParamsContent.current = paramsContent;
      setStartPage(0);
    }
  }, [paramsContent, mode]);

  // persist the browsing state so back-navigation restores it verbatim
  useEffect(() => {
    saveListState(mode, location.key, { params, searchInput, startPage, timespan });
  }, [mode, location.key, params, searchInput, startPage, timespan]);

  useEffect(() => {
    const onFocus = () => searchRef.current?.focus();
    window.addEventListener("yomira:focus-search", onFocus);
    return () => window.removeEventListener("yomira:focus-search", onFocus);
  }, []);

  const query = useInfiniteQuery({
    queryKey: ["gallery-list", mode, params, startPage, timespan],
    queryFn: ({ pageParam }) => getGalleryList({ ...params, page: pageParam }, mode, timespan),
    initialPageParam: startPage as ListPage,
    getNextPageParam: (last, _pages, _param, params) => nextListPage(last.nextPage, params),
    retry: 1,
    ...LIST_CACHE,
  });

  const searchPending = searchInput.trim() !== params.search || (query.isFetching && !query.isFetchingNextPage);

  // e-hentai caps search browsing around page 50; fall back to an estimate
  // from the result total when the backend does not report a page count.
  const firstPage = query.data?.pages[0];
  const estimatedPages = firstPage ? Math.max(1, Math.ceil(firstPage.total / 25)) : 1;
  const maxJumpPage = Math.max(1, Math.min(firstPage?.pages || estimatedPages, 50));

  const applyJump = () => {
    const n = Math.round(Number(jumpValue));
    if (Number.isNaN(n)) return;
    setStartPage(Math.max(1, Math.min(n, maxJumpPage)) - 1);
    setJumpOpen(false);
  };

  // New uploads shift e-hentai result ordering between page fetches, so
  // consecutive pages overlap; keep the first occurrence per gid.
  const galleries = useMemo(() => {
    const seen = new Set<number>();
    const out: GalleryInfo[] = [];
    for (const page of query.data?.pages ?? []) {
      for (const g of page.galleries) {
        if (seen.has(g.gid)) continue;
        seen.add(g.gid);
        out.push(g);
      }
    }
    return out;
  }, [query.data]);
  // Distinct searches and toplist timespans restore their own scroll offset.
  const scrollKey = `${mode}|${location.pathname}${location.search}|${JSON.stringify(params)}|${startPage}${mode === "toplist" ? `|${timespan}` : ""}`;
  const activeCatCount = params.categories?.length ?? 0;
  const advActive =
    params.minRating != null ||
    params.minPages != null ||
    params.maxPages != null ||
    !params.enableUploader ||
    !params.enableTags ||
    params.searchDesc ||
    params.searchTorrent ||
    params.searchLowPowerTags ||
    params.searchDownvotedTags ||
    params.searchExpunged;

  return (
    <div className="flex h-full flex-col">
      {mode === "home" && location.pathname === "/" && <SignInBanner />}

      {/* toolbar */}
      {(caps.query || caps.jump) && (
      <PageToolbar>
        {mode === "toplist" && (
          <Tabs
            idBase="toplist-timespan"
            className="self-start"
            tabs={TOPLIST_TIMESPANS.map((value) => ({ value, label: t(`toplist.${value}`) }))}
            value={timespan}
            onValueChange={(value) => {
              const next = TOPLIST_TIMESPANS.find((span) => span === value);
              if (!next || next === timespan) return;
              setTimespan(next);
              setStartPage(0);
              setJumpValue("1");
              setImageResults(null);
            }}
          />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {caps.query && (<>
          <div className="app-search relative w-full min-w-0 sm:w-auto sm:min-w-72 sm:flex-1">
            {searchPending ? (
              <Spinner size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
            ) : (
              <Search
                size={16}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint-foreground"
              />
            )}
            <Input
              {...autocomplete.inputProps}
              ref={searchRef}
              value={searchInput}
              onChange={(e) => { setSearchInput(e.target.value); autocomplete.onSelect(e); }}
              onSelect={autocomplete.onSelect}
              onKeyDown={(e) => {
                autocomplete.onKeyDown(e);
                if (e.key === "Enter" && !e.defaultPrevented) commitSearch();
              }}
              onFocus={() => {
                autocomplete.onFocus();
                setHistFocused(true);
              }}
              onBlur={() => {
                autocomplete.onBlur();
                setHistFocused(false);
                commitSearch();
              }}
              placeholder={t(wide ? "list.searchPlaceholder" : "list.searchPlaceholderShort")}
              className="pl-8 pr-9 pointer-coarse:pr-15"
              aria-label={t("list.searchAria")}
            />
            {autocomplete.dropdown}
            <SearchHistoryDropdown open={histFocused && !searchInput} onApply={setSearchInput} />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                aria-label={t("list.clearSearch")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-faint-foreground hover:text-foreground"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <Button
            variant="outline"
            size="md"
            className={cn(activeCatCount > 0 && ACTIVE_FILTER)}
            onClick={() => setCatSheetOpen(true)}
            aria-label={t("list.categoryFilters")}
          >
            <Filter size={16} />
            <span className="hidden lg:inline">{t("list.categories")}</span>
            {activeCatCount > 0 && (
              <span className="rounded bg-accent/25 px-1 text-caption">{activeCatCount}</span>
            )}
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={() => setImgSearchOpen(true)}
            aria-label={t("imagesearch.aria")}
          >
            <ScanSearch size={16} />
          </Button>
          </>)}
          {caps.jump && !(firstPage?.pages === 0 && typeof firstPage.nextPage === "string") && <Tooltip content={t("jump.title")} side="bottom">
            <span tabIndex={0} className="inline-flex">
              <Button
                variant="outline"
                size="md"
                onClick={() => setJumpOpen(true)}
                aria-label={t("jump.title")}
              >
                <Hash size={16} />
              </Button>
            </span>
          </Tooltip>}
          {caps.query && quickEntries.length === 0 && !quickAdding && (
            <Button
              variant="outline"
              size="md"
              onClick={() => setQuickAdding(true)}
              aria-label={t("list.addQuickAria")}
            >
              <BookmarkPlus size={16} />
            </Button>
          )}
          <GalleryViewToggle />
          {caps.query && (
          <Button
            variant="outline"
            size="md"
            className={cn(advActive && ACTIVE_FILTER)}
            onClick={() => setAdvSheetOpen(true)}
            aria-label={t("list.advanced")}
          >
            <SlidersHorizontal size={16} />
            <span className="hidden lg:inline">{t("list.advanced")}</span>
          </Button>
          )}
        </div>

        {/* quick search chips */}
        {caps.query && (quickEntries.length > 0 || quickAdding) && (
        <ScrollRow label={t("list.quick")}>
          {quickEntries.map((q) => {
            const filters = savedFilters(q);
            return (
            <span
              key={q.id}
              className={cn(
                "group/chip flex shrink-0 items-center rounded-full border text-small transition-colors duration-150 pointer-coarse:h-9",
                isSavedActive(q, searchInput, params)
                  ? "border-accent/40 bg-accent/15 text-accent"
                  : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground",
              )}
            >
              <button
                onClick={() => applyQuick(q)}
                className="tap-44 flex h-full items-center gap-1 px-2 py-0.5 pointer-coarse:pl-3.5 pointer-coarse:pr-1"
                aria-label={t("list.applyQuickSearch", { name: q.name })}
                title={filters ? filterSummary(filters, t) : undefined}
              >
                {filters && <Filter size={12} aria-hidden />}
                {q.name}
              </button>
              <button
                onClick={() => removeQuick.mutate({ id: q.id, name: q.name })}
                aria-label={t("list.deleteQuickSearch", { name: q.name })}
                className="flex h-full items-center justify-center rounded-full p-0.5 pr-1.5 text-faint-foreground opacity-0 pointer-coarse:min-h-0 pointer-coarse:min-w-8 pointer-coarse:opacity-100 transition-opacity hover:text-danger focus:opacity-100 group-hover/chip:opacity-100"
              >
                <X size={12} />
              </button>
            </span>
            );
          })}
          {canSaveCurrent && (
            <button
              onClick={saveCurrent}
              className="tap-44 flex shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-small text-muted-foreground transition-colors duration-150 hover:border-border-strong hover:text-foreground pointer-coarse:h-9 pointer-coarse:px-3.5"
            >
              <BookmarkPlus size={12} aria-hidden />
              {t("list.saveCurrent")}
            </button>
          )}
          <form
            className="flex shrink-0 items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              const v = newQuick.trim();
              if (v && !quickEntries.some((q) => q.keyword === v)) addQuick.mutate({ name: v, keyword: v });
              setNewQuick("");
            }}
          >
            <input
              value={newQuick}
              onChange={(e) => setNewQuick(e.target.value)}
              placeholder={t("list.addQuickPlaceholder")}
              aria-label={t("list.addQuickFilter")}
              className="h-6 w-24 rounded-full border border-dashed border-border bg-transparent px-2 text-small pointer-coarse:h-9 pointer-coarse:min-h-0 pointer-coarse:px-3.5 text-muted-foreground placeholder:text-faint-foreground focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              aria-label={t("list.addQuickAria")}
              className="tap-44 rounded-full p-0.5 text-faint-foreground hover:text-foreground"
            >
              <Plus size={16} />
            </button>
          </form>
        </ScrollRow>
        )}
        {mode === "home" && location.pathname === "/" && <QuotaBar />}
      </PageToolbar>
      )}

      <div
        className="flex min-h-0 flex-1 flex-col"
        // Toplist's tabs own this panel; other modes have no tablist, so a
        // panel role here would be a dangling reference.
        {...(mode === "toplist"
          ? {
              role: "tabpanel",
              id: tabPanelId("toplist-timespan", timespan),
              "aria-labelledby": tabButtonId("toplist-timespan", timespan),
            }
          : {})}
      >
      {imageResults ? (
        <>
          <div className="flex shrink-0 items-center gap-2 border-b border-accent/20 bg-accent/5 px-4 py-1.5">
            <ScanSearch size={16} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate text-small text-muted-foreground">
              {t("imagesearch.resultsFor", { name: imageResults.filename })}
            </span>
            <button
              onClick={() => setImageResults(null)}
              className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-caption text-muted-foreground transition-colors hover:text-foreground"
            >
              <X size={12} />
              {t("imagesearch.clear")}
            </button>
          </div>
          <GalleryGrid
            className="flex-1"
            galleries={imageResults.response.galleries}
            loading={false}
            error={false}
            onRetry={() => {}}
            hasNextPage={false}
            isFetchingNextPage={false}
            onLoadMore={() => {}}
            emptyTitle={t("imagesearch.empty")}
            emptyDescription={t("imagesearch.emptyDesc")}
          />
        </>
      ) : (
        <GalleryGrid
          key={timespan}
          className="flex-1"
          scrollKey={scrollKey}
          galleries={galleries}
          {...infiniteGridProps(query)}
          emptyTitle={t("list.emptyTitle")}
          emptyDescription={t("list.emptyDesc")}
          emptyAction={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchInput("");
                setParams({ ...DEFAULT_LIST_PARAMS });
              }}
            >
              {t("list.resetFilters")}
            </Button>
          }
        />
      )}
      </div>

      <ImageSearchDialog
        open={imgSearchOpen}
        onOpenChange={setImgSearchOpen}
        onResults={setImageResults}
      />

      {/* jump to page dialog */}
      <Dialog open={jumpOpen} onOpenChange={setJumpOpen} title={t("jump.title")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyJump();
          }}
        >
          <label className="mb-1.5 block text-small font-medium text-muted-foreground" htmlFor="jump-page">
            {t("jump.pageLabel", {
              n: Math.max(1, Math.min(Math.round(Number(jumpValue)) || 1, maxJumpPage)),
              m: maxJumpPage,
            })}
          </label>
          <Input
            id="jump-page"
            type="number"
            min={1}
            max={maxJumpPage}
            value={jumpValue}
            onChange={(e) => setJumpValue(e.target.value)}
            onFocus={(e) => e.target.select()}
            autoFocus
          />
          <p className="mt-1.5 text-caption text-faint-foreground">
            {t("jump.rangeHint", { n: maxJumpPage })}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setJumpOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" type="submit">
              {t("jump.go")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* category sheet */}
      <CategorySheet open={catSheetOpen} onOpenChange={setCatSheetOpen} params={params} setParams={setParams} />

      {/* advanced sheet */}
      <AdvancedSearchSheet open={advSheetOpen} onOpenChange={setAdvSheetOpen} params={params} setParams={setParams} />
    </div>
  );
}

function SignInBanner() {
  const t = useT();
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem("exviewer.signin-banner") === "1",
  );
  const { data: signedIn } = useQuery({ queryKey: ["signin"], queryFn: checkSignIn });
  // Until the check answers, a member would otherwise see the guest banner.
  if (dismissed || signedIn !== false) return null;
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-4 py-2">
      <Info size={16} className="shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-small text-muted-foreground">
        {t("list.banner.guest")} <span className="hidden sm:inline">{t("list.banner.suffix")}</span>
      </p>
      <GhostLink to="/signin" className="shrink-0">
        {t("common.signIn")}
      </GhostLink>
      <button
        aria-label={t("common.dismiss")}
        onClick={() => {
          setDismissed(true);
          sessionStorage.setItem("exviewer.signin-banner", "1");
        }}
        className="rounded p-0.5 text-faint-foreground hover:text-foreground"
      >
        <X size={16} />
      </button>
    </div>
  );
}
