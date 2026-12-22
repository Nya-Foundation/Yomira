import { CheckCircle2, Download, Heart } from "lucide-react";
import { memo, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { CachedImage } from "../ui/cached-image";
import { RatingHearts } from "./rating-hearts";
import { categoryLabel, useT } from "../../lib/i18n";
import { favoriteSlotColor, useBadgeColors } from "../../lib/categories";
import { collectionName, useFavoriteCollections } from "../../lib/favorite-collections";
import { galleryPath } from "../../lib/gallery-link";
import { languageCode } from "../../lib/languages";
import { readProgress } from "../../lib/reading-progress";
import type { DownloadState, GalleryInfo } from "../../lib/types";
import { formatRelativeTime } from "../../lib/utils";
import { openContextMenu } from "../../stores/context-menu";

/** What the reader already did with a gallery, over its cover. */
function CoverMarks({ gallery, download }: { gallery: GalleryInfo; download?: DownloadState }) {
  const t = useT();
  const collections = useFavoriteCollections((s) => s.collections);
  const { favoriteSlot, pages } = gallery;
  const page = readProgress(gallery.gid);
  const DownloadIcon = download === "done" ? CheckCircle2 : Download;
  return (
    <>
      {(favoriteSlot >= 0 || download) && (
        <div className="absolute right-1.5 top-1.5 flex gap-1.5 rounded-full bg-black/70 px-1.5 py-1 text-white">
          {favoriteSlot >= 0 && (
            <span role="img" aria-label={t("detail.favoritedIn", { name: collectionName(collections, favoriteSlot) })}>
              <Heart size={12} className="fill-current" style={{ color: favoriteSlotColor(favoriteSlot) }} />
            </span>
          )}
          {download && (
            <span role="img" aria-label={t(download === "done" ? "detail.downloaded" : "nav.downloads")}>
              <DownloadIcon size={12} className={download === "done" ? "text-emerald-400" : undefined} />
            </span>
          )}
        </div>
      )}
      {page > 0 && pages > 1 && (
        <div role="img" aria-label={t("reader.pageOf", { n: page + 1, total: pages })} className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
          <div className="h-full bg-accent" style={{ width: `${Math.min(1, page / (pages - 1)) * 100}%` }} />
        </div>
      )}
    </>
  );
}

export const GalleryCard = memo(function GalleryCard({ gallery, download, detail = false }: {
  gallery: GalleryInfo;
  download?: DownloadState;
  detail?: boolean;
}) {
  const t = useT();
  const badge = useBadgeColors();
  const link = {
    to: galleryPath(gallery),
    // The detail page paints its header from this while the rest loads.
    state: { preview: gallery },
    onContextMenu: (event: MouseEvent) => openContextMenu(event, { kind: "gallery", gallery }),
  };
  const cover = (
    <>
      <CachedImage url={gallery.thumb} alt={gallery.title} className="h-full w-full object-cover" />
      <CoverMarks gallery={gallery} download={download} />
    </>
  );
  const category = (
    <>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: badge.category(gallery.category) }} />
      <span className="truncate">{categoryLabel(gallery.category)}</span>
    </>
  );
  const pages = <span className="shrink-0 tabular-nums">{t("list.pagesShort", { n: gallery.pages })}</span>;
  const rated = (
    <>
      <RatingHearts value={gallery.rating} />
      <span className="truncate">{formatRelativeTime(gallery.posted)}</span>
    </>
  );

  if (detail) return (
    <Link {...link} data-gallery-view="detail" className="group flex items-center gap-4 border-b border-border py-2.5">
      <div className="relative h-20 w-15 shrink-0 overflow-hidden rounded-md bg-surface-2">{cover}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="line-clamp-2 text-base font-medium group-hover:text-accent sm:line-clamp-1">{gallery.title}</p>
        <div className="flex min-w-0 items-center gap-3 text-caption text-muted-foreground">
          <span className="flex min-w-0 shrink-0 items-center gap-1.5">{category}</span>
          {pages}
          {gallery.language && <span className="shrink-0">{gallery.language}</span>}
          <span className="truncate">{gallery.uploader}</span>
        </div>
        <div className="flex items-center gap-3 text-caption text-faint-foreground sm:hidden">{rated}</div>
      </div>
      <div className="hidden shrink-0 flex-col items-end gap-1.5 text-caption text-faint-foreground sm:flex">{rated}</div>
    </Link>
  );
  return (
    <Link {...link} data-density className="group flex h-full flex-col rounded-lg">
      <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-surface-2">{cover}</div>
      <div className="flex flex-col gap-1 pb-[var(--density-pad)] pt-2.5">
        <p className="line-clamp-2 min-h-10 text-base font-medium text-foreground group-hover:text-accent">{gallery.title}</p>
        <div className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
          {category}
          <span className="ml-auto flex shrink-0 gap-1.5">
            {gallery.language && (
              <abbr title={gallery.language} className="max-w-16 truncate no-underline">{languageCode(gallery.language)}</abbr>
            )}
            {pages}
          </span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 text-caption text-faint-foreground">{rated}</div>
      </div>
    </Link>
  );
});

/** The same boxes a card occupies, so nothing moves when the real one lands. */
export function GalleryCardSkeleton({ detail = false }: { detail?: boolean }) {
  const bar = "inline-block rounded bg-surface-2";
  if (detail) return (
    <div className="flex items-center gap-4 border-b border-border py-2.5">
      <div className="h-20 w-15 shrink-0 rounded-md bg-surface-2" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-base"><span className={`${bar} w-3/5`}>&nbsp;</span></p>
        <p className="text-caption"><span className={`${bar} w-2/5`}>&nbsp;</span></p>
      </div>
    </div>
  );
  return (
    <div data-density className="flex flex-col">
      <div className="aspect-[3/4] rounded-lg bg-surface-2" />
      <div className="flex flex-col gap-1 pb-[var(--density-pad)] pt-2.5">
        <p className="min-h-10 text-base"><span className={`${bar} w-4/5`}>&nbsp;</span></p>
        <p className="text-caption"><span className={`${bar} w-2/5`}>&nbsp;</span></p>
        <p className="text-caption"><span className={`${bar} w-3/5`}>&nbsp;</span></p>
      </div>
    </div>
  );
}
