import { nextListPage } from "../lib/pagination";
import { infiniteGridProps, LIST_CACHE } from "../lib/infinite-grid";
import { ScrollRow } from "../components/layout/page-chrome";
import type { ListPage } from "../lib/types";
import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getFavorites, checkSignIn, isNotSignedIn, type FavoriteSort } from "../lib/api";
import { cn } from "../lib/utils";
import { SEGMENTED, segmentClass } from "../components/ui/tabs";
import { GalleryGrid } from "../components/gallery/gallery-grid";
import { GalleryViewToggle } from "../components/gallery/view-toggle";
import { EmptyState } from "../components/ui/empty-state";
import { FilterChip } from "../components/ui/filter-chip";
import { FAVORITE_SLOTS } from "../lib/categories";
import { useFavoriteCollections } from "../lib/favorite-collections";
import { GhostLink } from "../components/ui/button";
import { Inbox } from "lucide-react";
import type { FavoriteItem } from "../lib/types";
import { useT } from "../lib/i18n";

export function FavoritesPage() {
  const t = useT();
  const [slot, setSlot] = useState<number | null>(null);
  const [sort, setSort] = useState<FavoriteSort>("f");
  const collections = useFavoriteCollections((s) => s.collections);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <GalleryViewToggle />
        <div className={cn(SEGMENTED, "shrink-0 p-0.5")}>
          {(["f", "p"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSort(s)}
              aria-pressed={sort === s}
              className={cn("h-7.5 px-2.5", segmentClass(sort === s))}
            >
              {s === "f" ? t("favorites.sort.favorited") : t("favorites.sort.posted")}
            </button>
          ))}
        </div>
        <ScrollRow>
          <FilterChip active={slot === null} onClick={() => setSlot(null)} label={t("favorites.all")} />
          {Array.from({ length: FAVORITE_SLOTS }, (_, i) => (
            <FilterChip
              key={i}
              active={slot === i}
              onClick={() => setSlot(i)}
              label={collections[i]?.name || `${i + 1}`}
              count={collections[i]?.count}
            />
          ))}
        </ScrollRow>
      </div>
      <OnlineFavorites slot={slot} sort={sort} />
    </div>
  );
}

function OnlineFavorites({ slot, sort }: { slot: number | null; sort: FavoriteSort }) {
  const t = useT();
  const { data: signedIn } = useQuery({ queryKey: ["signin"], queryFn: checkSignIn });
  const remember = useFavoriteCollections((s) => s.remember);

  const query = useInfiniteQuery({
    queryKey: ["favorites", slot, sort],
    queryFn: async ({ pageParam }) => {
      const page = await getFavorites(pageParam, slot, sort);
      remember(page.collections);
      return page;
    },
    initialPageParam: 0 as ListPage,
    getNextPageParam: (last, _pages, _param, params) => nextListPage(last.nextPage, params),
    retry: 1,
    ...LIST_CACHE,
  });

  const items = (query.data?.pages.flatMap((p) => p.items) ?? []) as FavoriteItem[];
  const needSignIn = query.isError && isNotSignedIn(query.error);

  if (needSignIn) {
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


  return (
    <GalleryGrid
      className="flex-1"
      scrollKey={`favorites|${slot ?? "all"}|${sort}`}
      galleries={items}
      {...infiniteGridProps(query)}
      emptyTitle={signedIn === false ? t("favorites.demoEmpty") : t("favorites.empty")}
      emptyDescription={
        signedIn === false
          ? t("favorites.demoEmptyDesc")
          : t("favorites.emptyDesc")
      }
      emptyAction={<GhostLink to="/">{t("favorites.browse")}</GhostLink>}
    />
  );
}
