import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { GalleryInfo } from "../../lib/types";
import { categoryLabel, useT } from "../../lib/i18n";
import { useBadgeColors } from "../../lib/categories";
import { uploaderSearch } from "../../lib/search-tokens";
import { formatBytes, formatCount, formatRelativeTime } from "../../lib/utils";
import { CachedImage } from "../ui/cached-image";
import { CategoryBadge } from "../ui/badge";

/**
 * Cover-led header of the gallery detail page: sticky cover, category badge,
 * title (plus Japanese title) and the meta grid. `children` continue the
 * info column (rating + action buttons).
 */
export function GalleryHeader({ d, partial = false, children }: {
  d: GalleryInfo;
  /** `d` is a list entry: the figures only the gallery page knows are still loading. */
  partial?: boolean;
  children?: ReactNode;
}) {
  const badge = useBadgeColors();
  const t = useT();
  const uploader = d.uploader.trim();
  const uploaderQuery = uploaderSearch(uploader);
  return (
    // On a phone the title sits beside the cover and everything else runs
    // full width beneath; from tablet up the cover holds the left column.
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-8 sm:gap-y-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* cover column (sticky on large screens) */}
      <div className="sm:row-span-2">
        <div className="lg:sticky lg:top-6">
          <div className="aspect-[3/4] overflow-hidden rounded-lg border border-border bg-surface-2">
            <CachedImage url={d.thumb} alt={d.title} className="h-full w-full object-cover" />
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-2 sm:space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge color={badge.category(d.category)}>{categoryLabel(d.category)}</CategoryBadge>
          <span className="text-caption text-faint-foreground">
            {formatRelativeTime(d.posted)}
          </span>
        </div>
        <div>
          <h2 className="text-title font-semibold sm:text-heading sm:leading-8">{d.title}</h2>
          {d.titleJpn && (
            // Japanese glyph forms, whatever language the interface is in.
            <p lang="ja" className="mt-1 text-small text-muted-foreground">{d.titleJpn}</p>
          )}
        </div>
      </div>

      <div className="col-span-2 min-w-0 space-y-4 sm:col-span-1 sm:col-start-2">
        {/* meta grid */}
        <dl className="grid max-w-lg grid-cols-3 gap-x-6 gap-y-2 text-base">
          <div>
            <dt className="text-caption text-faint-foreground">{t("detail.uploader")}</dt>
            <dd className="truncate font-medium">
              {uploaderQuery ? (
                <Link
                  to={`/?search=${encodeURIComponent(uploaderQuery)}`}
                  className="text-accent underline-offset-2 hover:underline focus-visible:underline"
                >
                  {uploader}
                </Link>
              ) : uploader}
            </dd>
          </div>
          {[
            [t("detail.language"), partial && !d.language ? null : d.language],
            [t("detail.pages"), `${d.pages}`],
            [t("detail.size"), partial ? null : formatBytes(d.size)],
            [t("detail.favorited"), partial ? null : formatCount(d.favorited)],
            [t("detail.rated"), partial ? null : formatCount(d.ratedCount)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-caption text-faint-foreground">{k}</dt>
              <dd className="truncate font-medium tabular-nums">
                {v ?? <span className="inline-block w-12 animate-pulse rounded bg-surface-2">&nbsp;</span>}
              </dd>
            </div>
          ))}
        </dl>

        {children}
      </div>
    </div>
  );
}
