import { useState } from "react";
import { Skeleton } from "../ui/skeleton";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getPreviewSet } from "../../lib/api";
import type { PreviewPage, PreviewSet } from "../../lib/types";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "../../lib/i18n";
import { CachedImage } from "../ui/cached-image";
import { cn } from "../../lib/utils";

/**
 * One preview in a box every tile shares, so the pager below does not move
 * between preview pages. The site serves either one image per page or a sheet
 * of twenty cells; a cell is cut out of its sheet. A page wider than the box
 * is shown whole, a taller one is trimmed top and bottom.
 */
function PreviewThumb({ page, alt }: { page: PreviewPage; alt: string }) {
  if (page.width <= 0 || page.height <= 0) {
    return <CachedImage url={page.thumb} alt={alt} className="aspect-[5/7] w-full object-contain" />;
  }
  return (
    <span className="flex aspect-[5/7] w-full items-center overflow-hidden">
      <span
        className="relative block w-full shrink-0 overflow-hidden"
        style={{ aspectRatio: `${page.width}/${page.height}` }}
      >
        <CachedImage url={page.thumb} alt={alt} crop={{ x: page.offsetX, width: page.width }} />
      </span>
    </span>
  );
}

/** Preview thumbnail grid with a pager over the site's preview pages. */
export function PreviewPager({
  gid,
  token,
  initial,
  historyKey,
}: {
  gid: number;
  token: string;
  initial: PreviewSet;
  historyKey: string;
}) {
  const t = useT();
  const groups = initial.pages;
  const storageKey = `exviewer.preview.${historyKey}.${gid}`;
  const [group, updateGroup] = useState(() => restoreGroup(storageKey, groups));
  const setGroup = (next: number) => {
    updateGroup(next);
    try { sessionStorage.setItem(storageKey, String(next)); } catch { /* Best effort. */ }
  };
  const query = useQuery({
    queryKey: ["preview-set", gid, group],
    queryFn: () => getPreviewSet(gid, token, group),
    // The first page came with the gallery detail; asking again would spend
    // a request on what is already here.
    initialData: group === 0 ? initial.previews : undefined,
    // Keep the page being left in place until the next one is here, so the
    // grid and the pager under the pointer do not collapse in between.
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  return (
    <div>
      <div
        aria-busy={query.isPlaceholderData}
        className={cn(
          "grid grid-cols-4 gap-2 transition-opacity duration-150 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10",
          query.isPlaceholderData && "opacity-50",
        )}
      >
        {query.data?.map((p) => (
          <Link
            key={p.index}
            to={`/read/${gid}/${token}?p=${p.index}`}
            className="flex flex-col overflow-hidden rounded-md border border-border bg-surface-2 transition-[border-color] duration-150 hover:border-border-strong"
          >
            <PreviewThumb page={p} alt={t("detail.pageAlt", { n: p.index + 1 })} />
            <span aria-hidden className="mt-auto py-0.5 text-center text-caption tabular-nums text-faint-foreground">
              {p.index + 1}
            </span>
          </Link>
        ))}
        {query.isLoading &&
          Array.from({ length: 20 }, (_, i) => (
            <Skeleton key={i} className="aspect-[5/7]" />
          ))}
      </div>
      {groups > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1">
          <button
            onClick={() => setGroup(Math.max(0, group - 1))}
            disabled={group === 0}
            aria-label={t("detail.previewPrevGroup")}
            className="tap-44 h-6 rounded-md px-1 text-caption text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>
          {groupWindow(group, groups).map((entry, i) =>
            entry === "gap" ? (
              <span key={`gap${i}`} aria-hidden className="px-0.5 text-caption text-faint-foreground">
                &hellip;
              </span>
            ) : (
              <button
                key={entry}
                onClick={() => setGroup(entry)}
                aria-label={t("detail.previewGroup", { n: entry + 1 })}
                aria-current={entry === group}
                className={
                  entry === group
                    ? "tap-44 h-6 min-w-6 rounded-md bg-accent/20 px-1 text-caption font-medium text-accent"
                    : "tap-44 h-6 min-w-6 rounded-md px-1 text-caption text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
                }
              >
                {entry + 1}
              </button>
            ),
          )}
          <button
            onClick={() => setGroup(Math.min(groups - 1, group + 1))}
            disabled={group === groups - 1}
            aria-label={t("detail.previewNextGroup")}
            className="tap-44 h-6 rounded-md px-1 text-caption text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function restoreGroup(key: string, groups: number): number {
  try {
    const saved = sessionStorage.getItem(key);
    if (saved !== null) {
      const group = Number(saved);
      if (Number.isInteger(group) && group >= 0) return Math.min(group, Math.max(0, groups - 1));
    }
  } catch { /* Start at the first group if storage is unavailable. */ }
  return 0;
}

/**
 * Group numbers to show: always the first and last, plus a span either side of
 * the current one, with a gap marker where numbers are skipped. The pager used
 * to render the first twelve and then state how many more existed without
 * offering any way to reach them, so a 383-page gallery had no preview access
 * past page 240.
 */
function groupWindow(current: number, total: number, span = 2): (number | "gap")[] {
  const want = new Set<number>([0, total - 1]);
  for (let i = current - span; i <= current + span; i++) {
    if (i >= 0 && i < total) want.add(i);
  }
  const out: (number | "gap")[] = [];
  let previous = -1;
  for (const n of [...want].sort((a, b) => a - b)) {
    if (previous >= 0 && n - previous > 1) out.push("gap");
    out.push(n);
    previous = n;
  }
  return out;
}
