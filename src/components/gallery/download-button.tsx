import { AlertCircle, CheckCircle2, Clock, Download, Pause, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { addDownload } from "../../lib/api";
import { useT, type TKey } from "../../lib/i18n";
import type { DownloadState, GalleryRef } from "../../lib/types";
import { useDownloadStates } from "../../lib/use-download-states";
import { useToastedMutation } from "../../lib/use-toasted-mutation";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

const STATES: Record<DownloadState, { label: TKey; icon: LucideIcon }> = {
  none: { label: "downloads.state.none", icon: Clock },
  queued: { label: "downloads.state.queued", icon: Clock },
  downloading: { label: "downloads.state.downloading", icon: Download },
  paused: { label: "downloads.state.paused", icon: Pause },
  done: { label: "detail.downloaded", icon: CheckCircle2 },
  failed: { label: "detail.downloadFailed", icon: AlertCircle },
};

/** Adds the gallery to the downloads, then says how that is going and leads there. */
export function DownloadButton({ gallery }: { gallery: GalleryRef }) {
  const t = useT();
  const navigate = useNavigate();
  const states = useDownloadStates();
  const add = useToastedMutation({
    mutationFn: () => addDownload(gallery.gid, gallery.token),
    successMessage: t("detail.addedToDownloads"),
    errorMessage: t("detail.addToDownloadsFailed"),
    invalidateKeys: [["downloads"]],
  });

  const state = states?.[gallery.gid];
  if (state) {
    const { label, icon: Icon } = STATES[state];
    return (
      <Button
        variant="subtle"
        onClick={() => navigate("/downloads")}
        aria-label={`${t("detail.openDownloads")}: ${t(label)}`}
        className={cn(state === "done" && "text-success", state === "failed" && "text-danger")}
      >
        <Icon size={16} />
        {t(label)}
      </Button>
    );
  }
  return (
    <Button variant="subtle" onClick={() => add.mutate()} disabled={add.isPending}>
      <Download size={16} />
      {t("detail.addToDownloads")}
    </Button>
  );
}
