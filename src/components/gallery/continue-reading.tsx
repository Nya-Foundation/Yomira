import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getHistory } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { readProgress } from "../../lib/reading-progress";
import { ScrollRow } from "../layout/page-chrome";
import { CachedImage } from "../ui/cached-image";

const LIMIT = 8;

/** Recent galleries left partway through, each opening where reading stopped. */
export function ContinueReading() {
  const t = useT();
  const { data } = useQuery({
    queryKey: ["history", "recent"],
    queryFn: () => getHistory(0),
    staleTime: 0,
    // Outlives a long read, so the list below does not move on the way back.
    gcTime: Infinity,
  });
  const started = (data ?? [])
    .map((entry) => ({ ...entry, page: readProgress(entry.gid) }))
    .filter(({ page, pages }) => page > 0 && page < pages - 1)
    .slice(0, LIMIT);
  if (started.length === 0) return null;

  return (
    <section aria-label={t("list.continueReading")} className="px-4 pt-3">
      <h2 className="mb-2 text-small font-medium text-muted-foreground">{t("list.continueReading")}</h2>
      <ScrollRow className="-mx-4 gap-2 px-4 pointer-coarse:py-0">
        {started.map(({ gid, token, title, thumb, page, pages }) => (
          <Link
            key={gid}
            to={`/read/${gid}/${token}`}
            className="group flex w-56 shrink-0 items-center gap-3 rounded-lg border border-border bg-surface p-2 hover:border-border-strong"
          >
            <CachedImage url={thumb} alt="" className="h-14 w-10.5 shrink-0 rounded object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-small font-medium group-hover:text-accent">{title}</span>
              <span className="mt-0.5 block text-caption text-faint-foreground tabular-nums">
                {t("reader.pageOf", { n: page + 1, total: pages })}
              </span>
              <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(page / (pages - 1)) * 100}%` }} />
              </span>
            </span>
          </Link>
        ))}
      </ScrollRow>
    </section>
  );
}
