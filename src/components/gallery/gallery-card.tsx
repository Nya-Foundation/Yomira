import { memo } from "react";
import { Link } from "react-router-dom";
import { CachedImage } from "../ui/cached-image";
import { RatingHearts } from "./rating-hearts";
import { categoryLabel, useT } from "../../lib/i18n";
import { useBadgeColors } from "../../lib/categories";
import type { GalleryInfo } from "../../lib/types";
import { formatRelativeTime } from "../../lib/utils";

export const GalleryCard = memo(function GalleryCard({ gallery, detail = false }: { gallery: GalleryInfo; detail?: boolean }) {
  const t = useT();
  const badge = useBadgeColors();
  const to = `/gallery/${gallery.gid}/${gallery.token}`;
  // The detail page paints its header from this while the rest loads.
  const state = { preview: gallery };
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
    <Link to={to} state={state} data-gallery-view="detail" className="group flex items-center gap-4 border-b border-border py-2.5">
      <div className="h-20 w-15 shrink-0 overflow-hidden rounded-md bg-surface-2">
        <CachedImage url={gallery.thumb} alt={gallery.title} className="h-full w-full object-cover" />
      </div>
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
    <Link to={to} state={state} data-density className="group flex h-full flex-col rounded-lg">
      <div className="aspect-[3/4] overflow-hidden rounded-lg bg-surface-2">
        <CachedImage url={gallery.thumb} alt={gallery.title} className="h-full w-full object-cover" />
      </div>
      <div className="flex flex-col gap-1 pb-[var(--density-pad)] pt-2.5">
        <p className="line-clamp-2 min-h-10 text-base font-medium text-foreground group-hover:text-accent">{gallery.title}</p>
        <div className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
          {category}
          <span className="ml-auto flex shrink-0">{pages}</span>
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
