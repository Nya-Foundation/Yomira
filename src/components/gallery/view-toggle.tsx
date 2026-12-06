import { LayoutGrid, List } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useSettings } from "../../lib/settings";
import { SEGMENTED, segmentClass } from "../ui/tabs";
import { cn } from "../../lib/utils";

/**
 * Thumbnail / detailed-list switch. It lives in each page's existing toolbar
 * rather than in a band of its own: a once-per-user preference was costing a
 * full-width row above the grid, which on a tablet in landscape was a
 * meaningful share of the covers visible at all.
 */
export function GalleryViewToggle() {
  const t = useT();
  const view = useSettings((s) => s.settings.galleryView);
  const update = useSettings((s) => s.update);
  return (
    <div className={cn(SEGMENTED, "shrink-0 p-0.5")} role="group" aria-label={t("list.galleryView")}>
      {(["thumbnail", "detail"] as const).map((mode) => (
        <button
          key={mode}
          aria-pressed={view === mode}
          onClick={() => update({ galleryView: mode })}
          aria-label={t(mode === "thumbnail" ? "list.thumbnailView" : "list.detailView")}
          className={cn("flex h-7.5 items-center justify-center px-2.5 pointer-coarse:h-10 pointer-coarse:px-3", segmentClass(view === mode))}
        >
          {mode === "thumbnail" ? <LayoutGrid size={16} /> : <List size={16} />}
        </button>
      ))}
    </div>
  );
}
