import { BookOpen, Pause, Play, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useT, type TKey } from "../../lib/i18n";
import { readProgress } from "../../lib/reading-progress";
import type { DownloadEntry, DownloadState } from "../../lib/types";
import { cn, formatBytes } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { LabelSelect } from "./label-select";

const STATE_VARIANTS: Record<DownloadState, "outline" | "accent" | "warning" | "danger" | "success"> = {
  none: "outline",
  queued: "outline",
  downloading: "accent",
  paused: "warning",
  done: "success",
  failed: "danger",
};

const STATE_KEYS: Record<DownloadState, TKey> = {
  none: "downloads.state.none",
  queued: "downloads.state.queued",
  downloading: "downloads.state.downloading",
  paused: "downloads.state.paused",
  done: "downloads.state.done",
  failed: "downloads.state.failed",
};

export function DownloadRow({
  entry: d,
  labels,
  busy,
  selectMode,
  selected,
  onToggleSelect,
  onStart,
  onPause,
  onRemove,
  onAssignLabel,
}: {
  entry: DownloadEntry;
  labels: string[];
  busy: boolean;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  onStart: () => void;
  onPause: () => void;
  onRemove: () => void;
  onAssignLabel: (label: string | null) => void;
}) {
  const t = useT();
  const readerPath = `/read/${d.gid}/${d.token}?source=download`;
  const savedPosition = readProgress(d.gid);
  const archive = d.archive;
  const progress = archive
    ? archive.total > 0 ? Math.min(1, archive.received / archive.total) : 0
    : d.pages > 0 ? Math.min(1, d.finishedPages / d.pages) : 0;

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-4">
      {selectMode && (
        <Checkbox
          checked={selected}
          onChange={onToggleSelect}
          aria-label={d.title}
          className="shrink-0"
        />
      )}
      <Link
        to={d.finishedPages > 0 ? readerPath : `/gallery/${d.gid}/${d.token}`}
        className="block h-16 w-12 shrink-0 overflow-hidden rounded-md border border-border bg-surface-2"
      >
        {d.localThumb ? <img src={d.localThumb} alt={d.title} loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <BookOpen aria-hidden className="m-auto h-full text-faint-foreground" size={20} />}
      </Link>

      <div className="min-w-0 flex-[1_1_12rem]">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={d.finishedPages > 0 ? readerPath : `/gallery/${d.gid}/${d.token}`}
            className="truncate text-base font-medium hover:text-accent"
          >
            {d.title}
          </Link>
          <Badge variant={STATE_VARIANTS[d.state]} className="shrink-0">
            {t(STATE_KEYS[d.state])}
          </Badge>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1 w-full max-w-56 overflow-hidden rounded-full bg-surface-2">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-300",
                d.state === "done" ? "bg-success" : "bg-accent",
              )}
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <span className="shrink-0 text-caption text-faint-foreground tabular-nums">
            {archive
              ? archive.total > 0
                ? t("downloads.archiveProgress", { a: formatBytes(archive.received), b: formatBytes(archive.total) })
                : t("downloads.archive")
              : t("downloads.progress", { a: d.finishedPages, b: d.pages })}
          </span>
          {d.state === "failed" && d.error && (
            <span className="truncate text-caption text-danger">{d.error}</span>
          )}
        </div>
      </div>

      {/* One line of actions: its own full-width line on a phone, at the end of the row otherwise. */}
      <div className="ml-auto flex w-full items-center gap-1.5 sm:w-auto sm:shrink-0">
      {d.finishedPages > 0 && <Link to={readerPath}
        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md border border-border px-3 text-small font-medium hover:bg-surface-2 pointer-coarse:h-11"
        aria-label={t("downloads.readOfflineTitle", { title: d.title })}>
        <BookOpen size={16} />
        {t(savedPosition > 0 ? "downloads.resumeOffline" : "downloads.readOffline")}
      </Link>}
        <LabelSelect
          labels={labels}
          value={d.label ?? ""}
          onChange={onAssignLabel}
          disabled={busy}
        />
        {d.state === "downloading" || d.state === "queued" ? (
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={onPause} disabled={busy} aria-label={t("downloads.pause")}>
            <Pause size={16} />
          </Button>
        ) : d.state !== "done" ? (
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={onStart} disabled={busy} aria-label={t("downloads.start")}>
            <Play size={16} />
          </Button>
        ) : (
          // Holds the column, so the controls beside it line up across rows.
          <span aria-hidden className="w-9 shrink-0 pointer-coarse:w-11" />
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={onRemove}
          disabled={busy}
          aria-label={t("downloads.remove")}
          className="h-9 w-9 text-muted-foreground hover:text-danger"
        >
          <Trash2 size={16} />
        </Button>
      </div>
    </div>
  );
}
