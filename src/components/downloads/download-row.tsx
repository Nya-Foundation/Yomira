import { BookOpen, Ellipsis, Images, Pause, Play, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { galleryPath } from "../../lib/gallery-link";
import { useT, type TKey } from "../../lib/i18n";
import { readProgress } from "../../lib/reading-progress";
import type { DownloadEntry, DownloadState } from "../../lib/types";
import { cn, formatBytes } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { MenuButton, MenuItem } from "../ui/menu";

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

interface DownloadRowProps {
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
}

export function DownloadRow(props: DownloadRowProps) {
  const { entry: d, busy, selectMode, selected, onToggleSelect, onStart, onPause } = props;
  const t = useT();
  const readerPath = `/read/${d.gid}/${d.token}?source=download`;
  const readable = d.finishedPages > 0;
  const archive = d.archive;
  const progress = archive
    ? archive.total > 0 ? Math.min(1, archive.received / archive.total) : 0
    : d.pages > 0 ? Math.min(1, d.finishedPages / d.pages) : 0;
  // Only the image limit pauses a download by itself, and it says so in `error`.
  const problem = d.error && (d.state === "failed" ? d.error : d.state === "paused" ? t("error.quota") : null);

  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-3">
      {selectMode && (
        <Checkbox checked={selected} onChange={onToggleSelect} aria-label={d.title} className="shrink-0" />
      )}
      <Link
        to={readable ? readerPath : galleryPath(d)}
        aria-hidden
        tabIndex={-1}
        className="block h-16 w-12 shrink-0 overflow-hidden rounded-md border border-border bg-surface-2"
      >
        {d.localThumb ? <img src={d.localThumb} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <BookOpen className="m-auto h-full text-faint-foreground" size={20} />}
      </Link>

      <div className="min-w-0 flex-1">
        <Link to={readable ? readerPath : galleryPath(d)} className="block truncate text-base font-medium hover:text-accent">
          {d.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-faint-foreground">
          <Badge variant={STATE_VARIANTS[d.state]} className="shrink-0">{t(STATE_KEYS[d.state])}</Badge>
          <span className="shrink-0 tabular-nums">
            {archive
              ? archive.total > 0
                ? t("downloads.archiveProgress", { a: formatBytes(archive.received), b: formatBytes(archive.total) })
                : t("downloads.archive")
              : t("downloads.progress", { a: d.finishedPages, b: d.pages })}
          </span>
          {d.label && (
            <span className="flex min-w-0 items-center gap-1">
              <Tag size={12} aria-hidden className="shrink-0" />
              <span className="truncate">{d.label}</span>
            </span>
          )}
        </div>
        {d.state !== "done" && (
          <div className="mt-2 h-1 max-w-96 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        {problem && (
          <p className={cn("mt-1.5 text-caption", d.state === "failed" ? "text-danger" : "text-warning")}>{problem}</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {readable && (
          // A phone has room for one control, and an unfinished download needs start or pause.
          <Link
            to={readerPath}
            aria-label={t("downloads.readOfflineTitle", { title: d.title })}
            className={cn(
              "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 text-small font-medium hover:bg-surface-2 pointer-coarse:h-11 pointer-coarse:min-w-11",
              d.state !== "done" && "max-sm:hidden",
            )}
          >
            <BookOpen size={16} />
            <span className="max-sm:hidden">{t(readProgress(d.gid) > 0 ? "downloads.resumeOffline" : "downloads.readOffline")}</span>
          </Link>
        )}
        {d.state === "downloading" || d.state === "queued" ? (
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={onPause} disabled={busy} aria-label={t("downloads.pause")}>
            <Pause size={16} />
          </Button>
        ) : d.state !== "done" && (
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={onStart} disabled={busy} aria-label={t("downloads.start")}>
            <Play size={16} />
          </Button>
        )}
        <MenuButton
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          disabled={busy}
          label={d.title}
          aria-label={t("downloads.actions", { title: d.title })}
          menu={<RowActions {...props} />}
        >
          <Ellipsis size={16} />
        </MenuButton>
      </div>
    </div>
  );
}

function RowActions({ entry, labels, onRemove, onAssignLabel }: DownloadRowProps) {
  const t = useT();
  const navigate = useNavigate();
  const [labelling, setLabelling] = useState(false);

  if (labelling) {
    return [null, ...labels].map((label) => (
      <MenuItem key={label ?? ""} checked={entry.label === label} autoFocus={entry.label === label} onSelect={() => onAssignLabel(label)}>
        {label ?? t("downloads.noLabel")}
      </MenuItem>
    ));
  }
  return (
    <>
      <MenuItem icon={<Images size={16} />} onSelect={() => navigate(galleryPath(entry))}>{t("downloads.openGallery")}</MenuItem>
      <MenuItem icon={<Tag size={16} />} keepOpen onSelect={() => setLabelling(true)}>{t("downloads.assignLabel")}</MenuItem>
      <MenuItem icon={<Trash2 size={16} />} danger onSelect={onRemove}>{t("downloads.remove")}</MenuItem>
    </>
  );
}
