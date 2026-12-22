import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GalleryGrid } from "../components/gallery/gallery-grid";
import { GalleryViewToggle } from "../components/gallery/view-toggle";
import { PageToolbar, ScrollRow } from "../components/layout/page-chrome";
import { GhostLink } from "../components/ui/button";
import { EmptyState } from "../components/ui/empty-state";
import { FilterChip } from "../components/ui/filter-chip";
import { SearchInput } from "../components/ui/search-input";
import { SEGMENTED, segmentClass } from "../components/ui/tabs";
import { checkSignIn, getFavorites, isNotSignedIn, type FavoriteSort } from "../lib/api";
import { FAVORITE_SLOTS } from "../lib/categories";
import { useFavoriteCollections } from "../lib/favorite-collections";
import { useT } from "../lib/i18n";
import { infiniteGridProps, LIST_CACHE } from "../lib/infinite-grid";
import { nextListPage } from "../lib/pagination";
import type { ListPage } from "../lib/types";
import { useDebounced } from "../lib/use-debounced";
import { cn } from "../lib/utils";

interface FavoritesView {
  slot: number | null;
  sort: FavoriteSort;
  search: string;
}

/** Kept in the address, so going back from a gallery returns to the same collection. */
function useFavoritesView() {
  const [params, setParams] = useSearchParams();
  const slot = params.get("slot");
  const view: FavoritesView = {
    slot: slot === null ? null : Number(slot),
    sort: params.get("sort") === "p" ? "p" : "f",
    search: params.get("q") ?? "",
  };
  const update = (key: "slot" | "sort" | "q", value: string) =>
    setParams((previous) => {
      if (value) previous.set(key, value);
      else previous.delete(key);
      return previous;
    }, { replace: true });
  return [view, update] as const;
}

export function FavoritesPage() {
  const t = useT();
  const [view, update] = useFavoritesView();
  const { slot, sort } = view;
  const [searchInput, setSearchInput] = useState(view.search);
  const search = useDebounced(searchInput.trim(), 700);
  const collections = useFavoriteCollections((s) => s.collections);

  useEffect(() => {
    if (search !== view.search) update("q", search);
    // Only typing sets the search; the address follows it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  // The navigation leads back to this page without its search.
  useEffect(() => {
    setSearchInput((typed) => (typed.trim() === view.search ? typed : view.search));
  }, [view.search]);

  return (
    <div className="flex h-full flex-col">
      <PageToolbar>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            className="min-w-full flex-1 sm:min-w-40"
            label={t("favorites.search")}
            value={searchInput}
            onValueChange={setSearchInput}
            onKeyDown={(event) => event.key === "Enter" && update("q", searchInput.trim())}
          />
          <div className={cn(SEGMENTED, "shrink-0 p-0.5")}>
            {(["f", "p"] as const).map((s) => (
              <button
                key={s}
                onClick={() => update("sort", s === "f" ? "" : s)}
                aria-pressed={sort === s}
                className={cn("h-7.5 px-2.5 pointer-coarse:h-10", segmentClass(sort === s))}
              >
                {s === "f" ? t("favorites.sort.favorited") : t("favorites.sort.posted")}
              </button>
            ))}
          </div>
          <GalleryViewToggle />
        </div>
        <ScrollRow>
          <FilterChip active={slot === null} onClick={() => update("slot", "")} label={t("favorites.all")} />
          {Array.from({ length: FAVORITE_SLOTS }, (_, i) => (
            <FilterChip
              key={i}
              active={slot === i}
              onClick={() => update("slot", String(i))}
              label={collections[i]?.name || `${i + 1}`}
              count={collections[i]?.count}
            />
          ))}
        </ScrollRow>
      </PageToolbar>
      <OnlineFavorites {...view} />
    </div>
  );
}

function OnlineFavorites({ slot, sort, search }: FavoritesView) {
  const t = useT();
  const { data: signedIn } = useQuery({ queryKey: ["signin"], queryFn: checkSignIn });
  const remember = useFavoriteCollections((s) => s.remember);

  const query = useInfiniteQuery({
    queryKey: ["favorites", slot, sort, search],
    queryFn: async ({ pageParam }) => {
      const page = await getFavorites(pageParam, slot, sort, search);
      // The counts beside a search may cover only its matches.
      if (!search) remember(page.collections);
      return page;
    },
    initialPageParam: 0 as ListPage,
    getNextPageParam: (last, _pages, _param, params) => nextListPage(last.nextPage, params),
    retry: 1,
    ...LIST_CACHE,
  });

  if (query.isError && isNotSignedIn(query.error)) {
    return (
      <div className="flex flex-1 p-4">
        <EmptyState
          icon={Inbox}
          title={t("favorites.signInTitle")}
          description={t("favorites.signInDesc")}
          action={<GhostLink to="/signin">{t("common.signIn")}</GhostLink>}
        />
      </div>
    );
  }

  const [emptyTitle, emptyDescription] = search
    ? [t("favorites.noMatch"), t("favorites.noMatchDesc")]
    : signedIn === false
      ? [t("favorites.demoEmpty"), t("favorites.demoEmptyDesc")]
      : [t("favorites.empty"), t("favorites.emptyDesc")];
  return (
    <GalleryGrid
      className="flex-1"
      scrollKey={`favorites|${slot ?? "all"}|${sort}|${search}`}
      galleries={query.data?.pages.flatMap((page) => page.items) ?? []}
      {...infiniteGridProps(query)}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptyAction={search ? undefined : <GhostLink to="/">{t("favorites.browse")}</GhostLink>}
    />
  );
}
