import { useState } from "react";
import { Star, X } from "lucide-react";
import { galleryPath } from "../../lib/gallery-link";
import { useT } from "../../lib/i18n";
import { searchPath, tagSearch } from "../../lib/search-tokens";
import type { DownloadedGallery, GalleryDetail } from "../../lib/types";
import { cn } from "../../lib/utils";
import { FavoriteButton } from "../gallery/favorite-button";
import { RatingDialog } from "../gallery/rating-dialog";
import { Button, GhostLink } from "../ui/button";

/**
 * Shown when the reader runs out of pages: reaching the bottom in continuous
 * mode, or trying to advance past the last page in either. Non-modal, so it
 * never stands between the reader and the page it is sitting on.
 */
export function EndOfGalleryCard({
  gallery,
  onRestart,
  onDismiss,
}: {
  gallery: DownloadedGallery | GalleryDetail;
  onRestart: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  return (
    <div
      role="group"
      aria-label={t("reader.endTitle")}
      data-reader-end
      className="absolute bottom-4 left-1/2 z-30 w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 rounded-lg border border-border bg-elevated px-4 py-3 shadow-xl shadow-black/40"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-foreground">{t("reader.endTitle")}</p>
          <p className="mt-0.5 text-small leading-5 text-muted-foreground">
            {t("reader.endDesc", { n: gallery.pages })}
          </p>
        </div>
        <Button variant="ghost" size="icon" className="-mr-2 -mt-1" onClick={onDismiss} aria-label={t("common.close")}>
          <X size={16} />
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {"myRating" in gallery && <WhatNext gallery={gallery} />}
        <GhostLink to={galleryPath(gallery)} className="justify-center whitespace-nowrap px-1 pointer-coarse:px-1">{t("reader.endBackToGallery")}</GhostLink>
        <Button variant="outline" size="sm" onClick={onRestart}>
          {t("reader.endReadAgain")}
        </Button>
      </div>
    </div>
  );
}

function WhatNext({ gallery }: { gallery: GalleryDetail }) {
  const t = useT();
  const [rating, setRating] = useState(false);
  const by = gallery.tags.find((group) => group.namespace === "artist") ?? gallery.tags.find((group) => group.namespace === "group");
  const name = by?.tags[0];
  const rated = gallery.myRating > 0;
  return (
    <>
      <Button
        variant="subtle"
        aria-label={rated ? t("rating.yourRating", { n: gallery.myRating }) : t("rating.title")}
        onClick={() => setRating(true)}
      >
        <Star size={16} className={cn("shrink-0", rated && "fill-current text-accent")} />
        {rated ? t("rating.value", { n: gallery.myRating }) : t("rating.rate")}
      </Button>
      <FavoriteButton gallery={gallery} slot={gallery.favoriteSlot} />
      {by && name && (
        <GhostLink to={searchPath(tagSearch(by.namespace, name))} className="col-span-2 min-w-0 justify-center">
          <span className="truncate">{t("reader.endMoreBy", { name })}</span>
        </GhostLink>
      )}
      <RatingDialog open={rating} onOpenChange={setRating} gallery={gallery} />
    </>
  );
}
