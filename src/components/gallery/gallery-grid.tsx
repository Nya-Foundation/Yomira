import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useDownloadStates } from "../../lib/use-download-states";
import { useElementWidth } from "../../lib/use-element-width";
import { Inbox } from "lucide-react";
import type { GalleryInfo } from "../../lib/types";
import { GalleryCard, GalleryCardSkeleton } from "./gallery-card";
import { EmptyState } from "../ui/empty-state";
import { errorCopy, siteMessage } from "../../lib/api/errors";
import { QueryError } from "../ui/query-error";
import { Spinner } from "../ui/spinner";
import { useT } from "../../lib/i18n";
import { useSettings } from "../../lib/settings";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

const PAD_X = 16;

interface GalleryGridProps {
  galleries: GalleryInfo[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  className?: string;
  /** Scrolls away with the list. */
  header?: ReactNode;
  /**
   * When set, the scroll offset is persisted to sessionStorage under this key
   * (throttled via rAF) and restored on remount once data is present, so
   * back-navigation returns the user to where they were.
   */
  scrollKey?: string;
}

export function GalleryGrid({
  galleries,
  loading,
  error,
  onRetry,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  emptyTitle,
  emptyDescription,
  emptyAction,
  className,
  header,
  scrollKey,
}: GalleryGridProps) {
  const t = useT();
  const view = useSettings((s) => s.settings.galleryView);
  const scale = useSettings((s) => s.settings.displayScale);
  const density = useSettings((s) => s.settings.density);
  const downloads = useDownloadStates();
  const gap = density === "compact" ? 12 : 20;
  const baseCol = density === "compact" ? 150 : 180;
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);
  const width = useElementWidth(scrollRef, [loading, galleries.length === 0]);
  const restoredKeyRef = useRef<string | null>(null);
  const saveRafRef = useRef<number | null>(null);
  /** Item index at the top of the viewport, and the layout it was read under. */
  const anchorRef = useRef(0);
  const layoutRef = useRef<{ cols: number; rowH: number; top: number } | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  const storageKey = scrollKey ? `exviewer.scroll.${scrollKey}` : null;

  const saveScroll = useCallback(() => {
    if (!storageKey) return;
    const el = scrollRef.current;
    if (el) sessionStorage.setItem(storageKey, String(el.scrollTop));
  }, [storageKey]);

  // restore the saved offset before paint as soon as cached data is present
  useLayoutEffect(() => {
    if (!scrollKey || restoredKeyRef.current === scrollKey) return;
    const el = scrollRef.current;
    if (!el) return;
    // wait for rows to exist so the scrollable height covers the offset
    if (galleries.length === 0 || width === 0) return;
    restoredKeyRef.current = scrollKey;
    if (storageKey) {
      const raw = sessionStorage.getItem(storageKey);
      const top = raw == null ? 0 : Number(raw);
      el.scrollTop = Number.isFinite(top) ? Math.max(0, top) : 0;
    }
  }, [scrollKey, storageKey, galleries.length, width]);

  // The rows start below the header. One that changes size while the reader is
  // further down moves the scroll with it, before the frame is painted.
  const hasRows = !loading && galleries.length > 0;
  useLayoutEffect(() => {
    const node = headerRef.current;
    const scroll = scrollRef.current;
    if (!node || !scroll) return;
    let height = node.offsetHeight;
    setHeaderH(height);
    const observer = new ResizeObserver(() => {
      const next = node.offsetHeight;
      if (next === height) return;
      if (scroll.scrollTop > height) scroll.scrollTop += next - height;
      height = next;
      setHeaderH(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasRows]);

  // Runs after the next list is in place, so saving here would file that
  // list's offset under this one.
  useEffect(() => {
    return () => {
      if (saveRafRef.current != null) cancelAnimationFrame(saveRafRef.current);
      saveRafRef.current = null;
    };
  }, [saveScroll]);

  // A list loaded afresh starts at the top: the saved offset belonged to pages
  // that are gone.
  useLayoutEffect(() => {
    if (!loading || !scrollRef.current) return;
    scrollRef.current.scrollTop = 0;
    restoredKeyRef.current = scrollKey ?? null;
  }, [loading, scrollKey]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [view]);

  const onScroll = useCallback(() => {
    if (saveRafRef.current != null) return;
    saveRafRef.current = requestAnimationFrame(() => {
      saveRafRef.current = null;
      saveScroll();
      const el = scrollRef.current;
      const layout = layoutRef.current;
      if (el && layout) {
        // The first fully visible row, which is the one the reader perceives as
        // the top: the row above it is already cut off by the viewport edge.
        anchorRef.current = Math.ceil(Math.max(0, el.scrollTop - layout.top) / layout.rowH) * layout.cols;
      }
    });
  }, [saveScroll]);

  // The card's text block already grows with the scale because it is sized in
  // rem. Multiplying the cover minimum by it as well double-counts, and at 2x
  // left a single cover taller than the viewport with no card fully visible.
  const coverScale = Math.min(scale, 1.25);
  const minCol = (width < 480 ? 140 : baseCol) * coverScale;
  const cols = view === "detail" ? 1 : Math.max(1, Math.floor((width - PAD_X * 2 + gap) / (minCol + gap)));
  // Whatever the column count leaves over would otherwise inflate every card,
  // worst at the low column counts tablets and high scales produce. Cap the
  // overshoot and let the remainder sit in the outer margin instead.
  const fillW = width > 0 ? (width - PAD_X * 2 - gap * (cols - 1)) / cols : minCol;
  // Whole pixels, and a multiple of three in the grid so the 3:4 cover is a
  // whole number of pixels tall: a fractional box resamples the cover and
  // puts every line of text beneath it on a half pixel.
  const colW = view === "detail" ? Math.floor(fillW) : Math.floor(Math.min(fillW, minCol * 1.25) / 3) * 3;
  const rowH = view === "detail" ? 101 * scale : colW * (4 / 3) + 100 * scale + gap;
  const rows = Math.ceil(galleries.length / cols);

  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowH,
    overscan: 2,
    scrollMargin: headerH,
  });

  useLayoutEffect(() => {
    virtualizer.measure();
  }, [width, scale, density, view, virtualizer]);

  /**
   * Rotating a tablet changes the column count and the row height together, so
   * the offset that was kept pointed at an unrelated part of the list — the
   * further you had scrolled, the further off it landed. Re-anchor on the item
   * that was at the top instead. The first run only records the layout, which
   * leaves the saved-offset restore above to place the initial scroll.
   */
  useLayoutEffect(() => {
    if (width === 0 || galleries.length === 0) return;
    const prev = layoutRef.current;
    layoutRef.current = { cols, rowH, top: headerH };
    if (!prev || (prev.cols === cols && prev.rowH === rowH)) return;
    // Rows carry measured heights, so the virtualizer's own offsets place the
    // row more accurately than multiplying by the estimate.
    const row = Math.min(rows - 1, Math.floor(anchorRef.current / cols));
    if (row >= 0) virtualizer.scrollToIndex(row, { align: "start" });
  }, [cols, rowH, rows, width, headerH, galleries.length, virtualizer]);

  // load-more sentinel: created once per open/fetching state; the callback is
  // read through a ref so loaded pages don't churn the observer
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || error) return;
    const sentinel = el.querySelector("[data-load-more]");
    if (!sentinel) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMoreRef.current();
      },
      { root: el, rootMargin: "600px" },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, error, loading, galleries.length, view]);

  if (error && !loading && galleries.length === 0) {
    return (
      <div className={cn("flex overflow-y-auto p-4", className)}>
        <QueryError error={error} onRetry={onRetry} />
      </div>
    );
  }

  if (!loading && galleries.length === 0 && !hasNextPage) {
    return (
      <div className={cn("flex overflow-y-auto p-4", className)}>
        <EmptyState
          icon={Inbox}
          title={emptyTitle ?? t("list.emptyDefault")}
          description={emptyDescription}
          action={emptyAction}
        />
      </div>
    );
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
    <div ref={scrollRef} onScroll={onScroll} data-grid-scroll className="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]">
      <div ref={headerRef}>{header}</div>
      {width > 0 && (
        <div
          className="relative mt-4"
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          {virtualizer.getVirtualItems().map((row) => {
            const start = row.index * cols;
            const slice = galleries.slice(start, start + cols);
            return (
              <div
                key={row.key}
                data-index={row.index}
                ref={virtualizer.measureElement}
                className="absolute left-0 top-0 grid"
                style={{
                  // Whole pixels keep text and covers sharp. A transform, unlike
                  // `top`, keeps one row's paint apart from the others.
                  transform: `translateY(${Math.round(row.start - headerH)}px)`,
                  width,
                  padding: `0 ${PAD_X}px ${view === "detail" ? 0 : gap}px`,
                  gridTemplateColumns: `repeat(${cols}, ${colW}px)`,
                  justifyContent: "center",
                  gap,
                }}
              >
                {slice.map((g) => (
                  <div key={g.gid} className="min-w-0">
                    <GalleryCard gallery={g} download={downloads?.[g.gid]} detail={view === "detail"} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {loading && width > 0 && (
        // Laid out on the real row's template, with one pulse for the lot
        // rather than an animation per card.
        <div
          aria-hidden
          className="grid animate-pulse"
          style={{
            padding: `0 ${PAD_X}px`,
            gridTemplateColumns: `repeat(${cols}, ${colW}px)`,
            justifyContent: "center",
            columnGap: gap,
            rowGap: view === "detail" ? 0 : gap,
          }}
        >
          {Array.from({ length: view === "detail" ? 6 : cols * 2 }, (_, i) => (
            <GalleryCardSkeleton key={i} detail={view === "detail"} />
          ))}
        </div>
      )}

      {!!error && galleries.length > 0 && (
        <div className="flex flex-col items-center gap-2 p-4 text-center">
          <p role="alert" className="max-w-sm text-small leading-5 text-muted-foreground">
            {siteMessage(error) ?? t(errorCopy(error).desc)}
          </p>
          <Button variant="outline" onClick={onRetry}>{t("common.retry")}</Button>
        </div>
      )}
      <div data-load-more className="flex h-14 items-center justify-center">
        {hasNextPage && !loading && !error && (
          <Button variant="ghost" size="sm" onClick={onLoadMore} disabled={isFetchingNextPage} className="gap-2">
            {isFetchingNextPage && <Spinner size={20} />}
            {t(isFetchingNextPage ? "list.loadingMore" : "list.loadMore")}
          </Button>
        )}
        {!hasNextPage && !loading && galleries.length > 0 && (
          <span className="text-caption text-faint-foreground">{t("list.endOfResults")}</span>
        )}
      </div>
    </div>
    </div>
  );
}
