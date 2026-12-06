import { ACTIVE_TINT } from "../components/ui/tabs";
import { cn } from "../lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageToolbar, ScrollRow } from "../components/layout/page-chrome";
import { Skeleton } from "../components/ui/skeleton";
import {
  AlertTriangle,
  Download,
  Filter,
  Search,
  FolderDown,
  ListChecks,
  Pause,
  Play,
  Plus,
  Trash2,
  X
} from "lucide-react";
import { useState } from "react";
import { NewLabelDialog, RootDialog } from "../components/downloads/download-dialogs";
import { DownloadRow } from "../components/downloads/download-row";
import { LabelSelect } from "../components/downloads/label-select";
import { Button } from "../components/ui/button";
import { CheckboxField } from "../components/ui/checkbox";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { EmptyState } from "../components/ui/empty-state";
import { ErrorState } from "../components/ui/error-state";
import { FilterChip } from "../components/ui/filter-chip";
import {
  addDownloadLabel,
  deleteDownloadLabel,
  downloadLabels,
  getDownloadRoot,
  listDownloads,
  pauseDownload,
  removeDownload,
  setDownloadLabel,
  setDownloadRoot,
  startDownload
} from "../lib/api";
import { useT, type TKey } from "../lib/i18n";
import type { DownloadEntry } from "../lib/types";
import {
  DEFAULT_DOWNLOAD_VIEW,
  isFiltered,
  viewDownloads,
  type DownloadSort,
  type DownloadStatusFilter,
  type DownloadView,
} from "../lib/download-view";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { useDownloadEvents } from "../lib/use-download-events";
import { useToastedMutation } from "../lib/use-toasted-mutation";
import { toast } from "../stores/toast";

const QUEUE = [["downloads"]];
/** Deleting a label also unlabels the entries that carried it. */
const QUEUE_AND_LABELS = [["downloads"], ["download-labels"]];
/** A new root changes which saved files the queue can find. */
const QUEUE_AND_ROOT = [["downloads"], ["download-root"]];

interface RemoveTarget {
  entry: DownloadEntry;
  deleteFiles: boolean;
}

export function DownloadsPage() {
  const t = useT();
  const queryClient = useQueryClient();
  const [view, setView] = useState<DownloadView>(DEFAULT_DOWNLOAD_VIEW);
  const labelFilter = view.label;
  const setLabelFilter = (label: string | null) => setView((v) => ({ ...v, label }));
  const [newLabelOpen, setNewLabelOpen] = useState(false);
  const [rootDialogOpen, setRootDialogOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<RemoveTarget | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchRemoveOpen, setBatchRemoveOpen] = useState(false);
  const [batchDeleteFiles, setBatchDeleteFiles] = useState(false);
  const [labelToDelete, setLabelToDelete] = useState<string | null>(null);

  const downloadsQuery = useQuery({
    queryKey: ["downloads"],
    queryFn: listDownloads,
    // Fallback while anything is actively downloading; the event listener
    // below is the primary refresh path and idles to no polling otherwise.
    refetchInterval: (q) =>
      q.state.data?.some((d) => d.state === "downloading") ? 2000 : false,
  });

  const labelsQuery = useQuery({ queryKey: ["download-labels"], queryFn: downloadLabels });
  const rootQuery = useQuery({ queryKey: ["download-root"], queryFn: getDownloadRoot });

  useDownloadEvents(() => {
    void queryClient.invalidateQueries({ queryKey: ["downloads"] });
  });


  const startMutation = useToastedMutation({
    mutationFn: startDownload,
    successMessage: t("downloads.started"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: QUEUE,
  });
  const pauseMutation = useToastedMutation({
    mutationFn: pauseDownload,
    successMessage: t("downloads.paused"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: QUEUE,
  });
  const removeMutation = useToastedMutation({
    mutationFn: ({ entry, deleteFiles }: RemoveTarget) => removeDownload(entry.gid, deleteFiles),
    successMessage: t("downloads.removed"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: QUEUE,
    onSuccess: () => setRemoveTarget(null),
  });
  const assignLabelMutation = useToastedMutation({
    mutationFn: ({ gid, label }: { gid: number; label: string | null }) => setDownloadLabel(gid, label),
    successMessage: t("downloads.labelAssigned"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: QUEUE,
  });
  const newLabelMutation = useToastedMutation({
    mutationFn: addDownloadLabel,
    successMessage: t("downloads.labelCreated"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: [["download-labels"]],
    onSuccess: () => setNewLabelOpen(false),
  });
  const deleteLabelMutation = useToastedMutation({
    mutationFn: deleteDownloadLabel,
    successMessage: t("downloads.labelDeleted"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: QUEUE_AND_LABELS,
  });
  const setRootMutation = useToastedMutation({
    mutationFn: setDownloadRoot,
    successMessage: t("downloads.rootChanged"),
    errorMessage: t("downloads.actionFailed"),
    invalidateKeys: QUEUE_AND_ROOT,
    onSuccess: () => setRootDialogOpen(false),
  });

  // Only the row whose action is in flight; one global flag greyed out the
  // controls on every other download as well.
  const rowBusy = (gid: number) =>
    (startMutation.isPending && startMutation.variables === gid) ||
    (pauseMutation.isPending && pauseMutation.variables === gid) ||
    (assignLabelMutation.isPending && assignLabelMutation.variables?.gid === gid);

  const labels = labelsQuery.data ?? [];
  const all = downloadsQuery.data ?? [];
  const entries = viewDownloads(all, view);

  const toggleSelected = (gid: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(gid)) next.delete(gid);
      else next.add(gid);
      return next;
    });

  const visibleGids = entries.map((d) => d.gid);
  const allVisibleSelected =
    visibleGids.length > 0 && visibleGids.every((g) => selected.has(g));

  const toggleSelectAll = () =>
    setSelected(allVisibleSelected ? new Set() : new Set(visibleGids));

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  /** Run one API call per selected gid, then toast a single summary. */
  const runBatch = async (
    fn: (gid: number) => Promise<void>,
    successKey: TKey,
  ) => {
    const gids = [...selected];
    if (gids.length === 0 || batchBusy) return;
    setBatchBusy(true);
    let failed = 0;
    await Promise.all(
      gids.map(async (gid) => {
        try {
          await fn(gid);
        } catch {
          failed++;
        }
      }),
    );
    setBatchBusy(false);
    if (failed > 0) {
      toast.error(t("downloads.batchFailed", { n: failed, total: gids.length }));
    } else {
      toast.success(t(successKey, { n: gids.length }));
    }
    for (const key of QUEUE) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
    exitSelectMode();
  };

  return (
    <div className="flex h-full flex-col">
      {/* toolbar */}
      <PageToolbar>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-full flex-1 sm:min-w-40">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint-foreground" />
            <Input
              role="searchbox"
              value={view.search}
              onChange={(e) => setView((v) => ({ ...v, search: e.target.value }))}
              placeholder={t("downloads.search")}
              aria-label={t("downloads.search")}
              className="px-9"
            />
            {view.search && (
              <button
                onClick={() => setView((v) => ({ ...v, search: "" }))}
                aria-label={t("list.clearSearch")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-faint-foreground hover:text-foreground"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <Select
            aria-label={t("downloads.status")}
            value={view.status}
            onChange={(e) => setView((v) => ({ ...v, status: e.target.value as DownloadStatusFilter }))}
            className="flex-1 sm:w-36 sm:flex-none"
          >
            <option value="all">{t("downloads.status.all")}</option>
            <option value="active">{t("downloads.status.active")}</option>
            <option value="paused">{t("downloads.state.paused")}</option>
            <option value="done">{t("downloads.state.done")}</option>
            <option value="failed">{t("downloads.state.failed")}</option>
          </Select>
          <Select
            aria-label={t("downloads.sort")}
            value={view.sort}
            onChange={(e) => setView((v) => ({ ...v, sort: e.target.value as DownloadSort }))}
            className="flex-1 sm:w-36 sm:flex-none"
          >
            <option value="newest">{t("downloads.sort.newest")}</option>
            <option value="oldest">{t("downloads.sort.oldest")}</option>
            <option value="title">{t("downloads.sort.title")}</option>
          </Select>
        </div>
        {/* Select stays put beside the labels, which scroll when there are many. */}
        <div className="flex items-center gap-2">
        <ScrollRow label={t("downloads.labels")} className="min-w-0 flex-1">
          {labelsQuery.isError ? (
            <InlineQueryError
              description={t("downloads.labelsError")}
              onRetry={() => void labelsQuery.refetch()}
            />
          ) : (
            <>
              <span className="shrink-0">
                <FilterChip active={labelFilter === null} onClick={() => setLabelFilter(null)} label={t("common.all")} />
              </span>
              {labels.map((label) => (
                <span key={label} className="group/chip flex shrink-0 items-center">
                  <FilterChip active={labelFilter === label} onClick={() => setLabelFilter(label)} label={label} />
                  <button
                    onClick={() => setLabelToDelete(label)}
                    aria-label={t("downloads.labelDelete", { name: label })}
                    className="ml-1 flex items-center justify-center rounded-full p-0.5 text-faint-foreground opacity-0 pointer-coarse:ml-0 pointer-coarse:size-9 pointer-coarse:min-h-0 pointer-coarse:min-w-0 pointer-coarse:opacity-100 transition-opacity hover:text-danger group-hover/chip:opacity-100"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </>
          )}
          <button
            onClick={() => setNewLabelOpen(true)}
            className="tap-44 flex h-7 shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-2.5 text-small pointer-coarse:h-9 pointer-coarse:px-3.5 text-muted-foreground transition-colors duration-150 hover:border-accent hover:text-accent"
          >
            <Plus size={12} />
            {t("downloads.newLabel")}
          </button>
        </ScrollRow>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={selectMode}
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            aria-label={t("downloads.selectMode")}
            className={cn("shrink-0 gap-1.5", selectMode && ACTIVE_TINT)}
          >
            <ListChecks size={16} />
            {t("downloads.selectMode")}
          </Button>
        </div>
        {selectMode && (
          <div className="flex flex-wrap items-center gap-2">
            <CheckboxField
              className="shrink-0 gap-1.5"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              aria-label={t("downloads.selectAll")}
              label={t("downloads.selectAll")}
            />
            <span className="shrink-0 text-caption text-faint-foreground tabular-nums">
              {t("downloads.selected", { n: selected.size })}
            </span>
            {selected.size > 0 && (
              // Icons alone on a phone, so the four actions share one line.
              <div className="flex w-full items-center gap-1.5 sm:ml-auto sm:w-auto">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={batchBusy}
                  onClick={() => void runBatch(startDownload, "downloads.batchStarted")}
                  aria-label={t("downloads.batchStart")}
                  className="gap-1.5"
                >
                  <Play size={16} />
                  <span className="max-sm:hidden">{t("downloads.batchStart")}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={batchBusy}
                  onClick={() => void runBatch(pauseDownload, "downloads.batchPaused")}
                  aria-label={t("downloads.batchPause")}
                  className="gap-1.5"
                >
                  <Pause size={16} />
                  <span className="max-sm:hidden">{t("downloads.batchPause")}</span>
                </Button>
                <LabelSelect
                  labels={labels}
                  placeholder={t("downloads.assignLabel")}
                  disabled={batchBusy}
                  onChange={(label) =>
                    void runBatch((gid) => setDownloadLabel(gid, label), "downloads.batchLabeled")
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={batchBusy}
                  onClick={() => setBatchRemoveOpen(true)}
                  aria-label={t("downloads.batchRemove")}
                  className="text-muted-foreground hover:text-danger"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            )}
          </div>
        )}
        <div className="flex items-center gap-2">
          <FolderDown size={16} className="shrink-0 text-faint-foreground" />
          <span className="shrink-0 text-small text-faint-foreground">{t("downloads.root")}</span>
          {rootQuery.isError ? (
            <InlineQueryError
              description={t("downloads.rootError")}
              onRetry={() => void rootQuery.refetch()}
            />
          ) : (
            <span className="min-w-0 flex-1 truncate font-mono text-small text-muted-foreground">
              {rootQuery.data ?? ""}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={() => setRootDialogOpen(true)}>
            {t("downloads.changeRoot")}
          </Button>
        </div>
      </PageToolbar>

      {/* list */}
      {downloadsQuery.isLoading ? (
        <div className="min-h-0 flex-1 space-y-3 overflow-hidden p-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-16 w-12" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3 rounded" />
                <Skeleton className="h-2.5 w-1/2 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : downloadsQuery.isError ? (
        <ErrorState
          description={t("downloads.loadError")}
          onRetry={() => void downloadsQuery.refetch()}
        />
      ) : entries.length === 0 ? (
        isFiltered(view) && all.length > 0 ? (
          <EmptyState
            icon={Filter}
            title={t("downloads.emptyFiltered")}
            description={t("downloads.emptyFilteredDesc", { n: all.length })}
            action={
              <Button variant="outline" size="sm" onClick={() => setView((v) => ({ ...DEFAULT_DOWNLOAD_VIEW, sort: v.sort }))}>
                {t("downloads.showAll")}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Download}
            title={t("downloads.empty")}
            description={t("downloads.emptyDesc")}
          />
        )
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {entries.map((d) => (
            <DownloadRow
              key={d.gid}
              entry={d}
              labels={labels}
              busy={rowBusy(d.gid)}
              selectMode={selectMode}
              selected={selected.has(d.gid)}
              onToggleSelect={() => toggleSelected(d.gid)}
              onStart={() => startMutation.mutate(d.gid)}
              onPause={() => pauseMutation.mutate(d.gid)}
              onRemove={() => setRemoveTarget({ entry: d, deleteFiles: false })}
              onAssignLabel={(label) => assignLabelMutation.mutate({ gid: d.gid, label })}
            />
          ))}
        </div>
      )}

      {/* new label dialog */}
      <NewLabelDialog
        open={newLabelOpen}
        onOpenChange={setNewLabelOpen}
        pending={newLabelMutation.isPending}
        onSubmit={(name) => newLabelMutation.mutate(name)}
      />

      {/* download root dialog */}
      <RootDialog
        open={rootDialogOpen}
        onOpenChange={setRootDialogOpen}
        current={rootQuery.data ?? ""}
        pending={setRootMutation.isPending}
        onSubmit={(path) => setRootMutation.mutate(path)}
      />

      {/* deleting a label also strips it from every entry carrying it */}
      <ConfirmDialog
        open={labelToDelete !== null}
        onOpenChange={(next) => !next && setLabelToDelete(null)}
        title={t("downloads.labelDeleteTitle")}
        description={t("downloads.labelDeleteDesc", {
          name: labelToDelete ?? "",
          n: all.filter((d) => d.label === labelToDelete).length,
        })}
        confirmLabel={t("common.delete")}
        onConfirm={() => {
          if (labelToDelete !== null) deleteLabelMutation.mutate(labelToDelete);
          setLabelToDelete(null);
        }}
      />

      {/* batch remove confirm */}
      {batchRemoveOpen && (
        <Dialog
          open
          onOpenChange={() => setBatchRemoveOpen(false)}
          title={t("downloads.batchRemoveTitle")}
          className="max-w-sm"
        >
          <p className="mb-3 text-base leading-6 text-muted-foreground">
            {t("downloads.batchRemoveDesc", { n: selected.size })}
          </p>
          <CheckboxField
            className="mb-4"
            checked={batchDeleteFiles}
            onChange={(e) => setBatchDeleteFiles(e.target.checked)}
            label={t("downloads.deleteFiles")}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setBatchRemoveOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setBatchRemoveOpen(false);
                void runBatch(
                  (gid) => removeDownload(gid, batchDeleteFiles),
                  "downloads.batchRemoved",
                );
              }}
              disabled={batchBusy}
            >
              {t("common.confirm")}
            </Button>
          </div>
        </Dialog>
      )}

      {/* remove confirm */}
      {removeTarget && (
        <Dialog
          open
          onOpenChange={() => setRemoveTarget(null)}
          title={t("downloads.removeTitle")}
          className="max-w-sm"
        >
          <p className="mb-3 text-base leading-6 text-muted-foreground">
            {t("downloads.removeDesc", { title: removeTarget.entry.title })}
          </p>
          <CheckboxField
            className="mb-4"
            checked={removeTarget.deleteFiles}
            onChange={(e) =>
              setRemoveTarget((cur) => cur && { ...cur, deleteFiles: e.target.checked })
            }
            label={t("downloads.deleteFiles")}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setRemoveTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => removeMutation.mutate(removeTarget)}
              disabled={removeMutation.isPending}
            >
              {t("common.confirm")}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function InlineQueryError({ description, onRetry }: { description: string; onRetry: () => void }) {
  const t = useT();
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-small text-danger">
      <AlertTriangle size={12} className="shrink-0" />
      <span className="truncate">{description}</span>
      <button
        onClick={onRetry}
        className="shrink-0 rounded px-1 font-medium text-accent hover:underline"
      >
        {t("common.retry")}
      </button>
    </span>
  );
}
