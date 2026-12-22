import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../lib/i18n";
import { useSettings } from "../../lib/settings";
import { useElementWidth } from "../../lib/use-element-width";
import { isEditableTarget } from "../../lib/utils";
import { steppedZoom, useReaderZoom, type ZoomAction } from "../../lib/use-zoom-shortcuts";
import { Spinner } from "../ui/spinner";

import { PageErrorCard, ReaderImage } from "./page-image";
import { usePageQuery } from "./page-query";

/** Height over width of a page whose image has not loaded yet. */
const DEFAULT_RATIO = 1.41;
const PAGE_GAP = 24;

export function ContinuousReader({
  controlsVisible,
  toolbarH,
  gid,
  token,
  index,
  pageCount,
  onIndexChange,
  onReachedEnd,
  onToggleControls,
  fit,
}: {
  controlsVisible: boolean;
  toolbarH: number;
  gid: number;
  token: string;
  index: number;
  pageCount: number;
  onIndexChange: (i: number) => void;
  onReachedEnd: () => void;
  onToggleControls: () => void;
  fit: "page" | "width";
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(scrollRef);
  const preload = useSettings((s) => s.settings.readerPreloadCount);
  /**
   * A fling passes dozens of pages, and every one the virtualizer mounts would
   * claim a slot in the 500ms-spaced request queue — so the page the reader
   * actually stops on waits behind pages nobody will look at. Only pages near
   * a settled position are fetched.
   */
  const [settled, setSettled] = useState(index);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(index), 150);
    return () => window.clearTimeout(id);
  }, [index]);
  const [zoom, setZoom] = useState(1);
  useReaderZoom(useCallback((action: ZoomAction) => setZoom(value => steppedZoom(value, action, 0.5, 3)), []));
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDist = useRef<number | null>(null);

  /**
   * Vertical keys scroll the strip. Without this they reached the page-level
   * handler, which moves the page index — so Space jumped a whole page in the
   * one mode where the point is to read across the seam.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (e.key === " " && e.target instanceof Element && e.target.closest("button, a")) return;
      const el = scrollRef.current;
      if (!el) return;
      const screen = el.clientHeight * 0.9;
      const delta =
        e.key === "ArrowDown" ? 120
        : e.key === "ArrowUp" ? -120
        : e.key === "PageDown" || e.key === " " ? (e.shiftKey ? -screen : screen)
        : e.key === "PageUp" ? -screen
        : null;
      if (delta === null) return;
      e.preventDefault();
      // A screenful in one frame loses the reader's place; arrows stay
      // instant so holding one down keeps up. Script scrolling ignores the
      // reduced-motion stylesheet rule, hence the explicit check.
      const glide = Math.abs(delta) === screen && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollBy({ top: delta, behavior: glide ? "smooth" : "auto" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size !== 2 || pinchDist.current == null) return;
    const [a, b] = [...pointers.current.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist.current > 0) {
      setZoom((z) => Math.max(0.5, Math.min(3, Math.round(z * (dist / pinchDist.current!) * 100) / 100)));
    }
    pinchDist.current = dist;
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchDist.current = null;
  };

  const pageW = Math.max(0, fit === "width" ? width : Math.min(width - 24, 900)) * zoom;
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const onRatio = useCallback((page: number, ratio: number) => {
    setRatios((known) => (known[page] === ratio ? known : { ...known, [page]: ratio }));
  }, []);
  /** The top of every page, then the height of the whole strip. */
  const offsets = useMemo(() => {
    const tops = [0];
    for (let page = 0; page < pageCount; page++) {
      tops.push(tops[page] + pageW * (ratios[page] ?? DEFAULT_RATIO) + PAGE_GAP);
    }
    return tops;
  }, [pageCount, pageW, ratios]);

  const virtualizer = useVirtualizer({
    count: pageCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: (page) => offsets[page + 1] - offsets[page],
    overscan: 3,
    scrollMargin: 0,
  });

  useLayoutEffect(() => { virtualizer.measure(); }, [offsets, virtualizer]);

  const lastIndexRef = useRef(index);
  /** The last known offset. The browser clamps the live one when the strip shrinks. */
  const topRef = useRef(0);
  const leftRef = useRef(0);
  const placeAt = useCallback((top: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = top;
    topRef.current = el.scrollTop;
  }, []);

  // The canvas commits with these offsets, so placement never depends on when
  // the virtualizer refreshes its cached estimates or the next frame runs.
  const placedRef = useRef<{ offsets: number[]; pageW: number } | null>(null);
  const goingUpRef = useRef(false);
  useLayoutEffect(() => {
    if (pageW <= 0) return;
    const placed = placedRef.current;
    placedRef.current = { offsets, pageW };
    const el = scrollRef.current;
    if (el && placed && placed.pageW !== pageW) {
      // Zoom grows from the middle of the screen, not from the left edge.
      const middle = el.clientWidth / 2;
      const margin = (page: number) => Math.max(0, middle - page / 2);
      el.scrollLeft =
        (leftRef.current + middle - margin(placed.pageW)) * (pageW / placed.pageW) + margin(pageW) - middle;
      leftRef.current = el.scrollLeft;
    }
    if (!placed || index !== lastIndexRef.current) {
      lastIndexRef.current = index;
      goingUpRef.current = false;
      placeAt(offsets[index]);
      return;
    }
    // Pages take their real height as they load. Hold the edge of the current
    // one that the reader came in by, so it unfolds in the reading direction.
    const edge = goingUpRef.current ? index + 1 : index;
    const top = offsets[edge] + (topRef.current - placed.offsets[edge]) * (pageW / placed.pageW);
    // A needless write would stop a fling.
    if (Math.abs(top - topRef.current) >= 1) placeAt(top);
  }, [index, offsets, pageW, placeAt]);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !placedRef.current) return;
    leftRef.current = el.scrollLeft;
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
    // Placing a short page can leave the next one mid-screen, so only the
    // reader's own scrolling changes the page.
    if (el.scrollTop !== topRef.current) {
      goingUpRef.current = el.scrollTop < topRef.current;
      topRef.current = el.scrollTop;
      const middle = el.scrollTop + el.clientHeight / 2 - (controlsVisible ? toolbarH : 0);
      let current = atEnd ? pageCount - 1 : lastIndexRef.current;
      if (!atEnd) {
        while (current > 0 && offsets[current] > middle) current--;
        while (current < pageCount - 1 && offsets[current + 1] <= middle) current++;
      }
      if (current !== lastIndexRef.current) {
        lastIndexRef.current = current;
        onIndexChange(current);
      }
    }
    // Until the last page loads, its end is only a guess.
    if (atEnd && ratios[pageCount - 1]) onReachedEnd();
  }, [offsets, ratios, pageCount, onIndexChange, onReachedEnd, controlsVisible, toolbarH]);

  // Toggling the chrome changes the top padding, which would otherwise slide
  // the page the reader is looking at by the height of the bar.
  const padRef = useRef(controlsVisible ? toolbarH : 0);
  useLayoutEffect(() => {
    const pad = controlsVisible ? toolbarH : 0;
    const delta = pad - padRef.current;
    padRef.current = pad;
    if (delta !== 0) placeAt(topRef.current + delta);
  }, [controlsVisible, toolbarH, placeAt]);

  return (
    <div
      ref={scrollRef}
      data-reader-zoom={zoom}
      onScroll={onScroll}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={(e) => {
        if (!(e.target as Element).closest("button, a")) onToggleControls();
      }}
      style={{ paddingTop: controlsVisible ? toolbarH : 0, touchAction: pageW > width ? "pan-x pan-y" : "pan-y" }}
      className="min-h-0 flex-1 overflow-auto [overflow-anchor:none]"
    >
      <div
        className="relative mx-auto flex flex-col items-center"
        style={{ height: offsets[pageCount], width: pageW }}
      >
        {virtualizer.getVirtualItems().map((row) => (
          <div
            key={row.key}
            className="absolute left-0 top-0 w-full"
            style={{ transform: `translateY(${offsets[row.index]}px)` }}
          >
            <ContinuousPage
              gid={gid}
              token={token}
              index={row.index}
              width={pageW}
              height={offsets[row.index + 1] - offsets[row.index] - PAGE_GAP}
              onRatio={onRatio}
              enabled={Math.abs(row.index - settled) <= Math.max(1, preload)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function ContinuousPage({
  gid,
  token,
  index,
  width,
  height,
  onRatio,
  enabled,
}: {
  gid: number;
  token: string;
  index: number;
  enabled: boolean;
  width: number;
  height: number;
  onRatio: (page: number, ratio: number) => void;
}) {
  const t = useT();
  const { query: pageQuery, retry } = usePageQuery(gid, token, index, enabled);
  return (
    <div
      className="flex items-center justify-center bg-surface"
      style={{ width, height }}
    >
      {pageQuery.isPending && <Spinner size={24} />}
      {pageQuery.isError && (
        <PageErrorCard error={pageQuery.error} onRetry={() => void retry()} />
      )}
      {pageQuery.data && (
        <ReaderImage
          key={`${pageQuery.data.url}:${pageQuery.dataUpdatedAt}`}
          onRetry={() => void retry()}
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
            if (naturalWidth > 0) onRatio(index, naturalHeight / naturalWidth);
          }}
          src={pageQuery.data.url}
          alt={t("detail.pageAlt", { n: index + 1 })}
          loading="lazy"
          className="h-full w-full object-contain"
        />
      )}
    </div>
  );
}
