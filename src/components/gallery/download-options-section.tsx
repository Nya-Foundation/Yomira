import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Archive, Download } from "lucide-react";
import {
  addDownload,
  downloadTorrent,
  getArchiverInfo,
  getTorrentList,
} from "../../lib/api";
import type { ArchiveOption, ArchiveResolution, ArchiverInfo } from "../../lib/types";
import { useT } from "../../lib/i18n";
import { formatBytes } from "../../lib/utils";
import { useToastedMutation } from "../../lib/use-toasted-mutation";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Spinner } from "../ui/spinner";

/**
 * Torrent / archiver download actions. Both require a signed-in session on
 * the backend; when signed out the buttons stay enabled-looking but disabled,
 * with a sign-in tooltip.
 */
export function DownloadOptionsSection({
  gid,
  token,
  torrentCount,
  signedIn,
}: {
  gid: number;
  token: string;
  torrentCount: number;
  signedIn: boolean;
}) {
  const t = useT();
  const [torrentsOpen, setTorrentsOpen] = useState(false);
  const [archiverOpen, setArchiverOpen] = useState(false);

  const torrentsQuery = useQuery({
    queryKey: ["torrents", gid],
    queryFn: () => getTorrentList(gid, token),
    enabled: torrentsOpen,
  });
  const archiverQuery = useQuery({
    queryKey: ["archiver", gid],
    queryFn: () => getArchiverInfo(gid, token),
    enabled: archiverOpen,
  });

  const torrentMutation = useToastedMutation({
    mutationFn: (url: string) => downloadTorrent(gid, token, url),
    successMessage: t("detail.torrentDownloaded"),
    successDescription: (path) => path,
    errorMessage: t("detail.torrentFailed"),
  });
  const archiveMutation = useToastedMutation({
    mutationFn: (resolution: ArchiveResolution) => addDownload(gid, token, null, resolution),
    successMessage: t("detail.addedToDownloads"),
    errorMessage: t("detail.archiveFailed"),
    invalidateKeys: [["downloads"]],
    onSuccess: () => setArchiverOpen(false),
  });

  return (
    <section className="mt-8 flex flex-wrap gap-2" aria-label={t("detail.downloadOptions")}>
      <Button variant="outline" disabled={!signedIn} onClick={() => setTorrentsOpen(true)} className="gap-1.5">
        <Download size={16} /> {t("detail.torrents", { n: torrentCount })}
      </Button>
      <Button variant="outline" disabled={!signedIn} onClick={() => setArchiverOpen(true)} className="gap-1.5">
        <Archive size={16} /> {t("detail.archiver")}
      </Button>
      {!signedIn && (
        <p className="w-full text-caption text-faint-foreground">{t("detail.downloadsGuestHint")}</p>
      )}

      <Dialog open={torrentsOpen} onOpenChange={setTorrentsOpen} title={t("detail.torrentsTitle")}>
        {torrentsQuery.isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : torrentsQuery.isError ? (
          <p className="py-2 text-small text-danger">{t("detail.torrentFailed")}</p>
        ) : (torrentsQuery.data?.length ?? 0) === 0 ? (
          <p className="py-2 text-small text-muted-foreground">{t("detail.torrentEmpty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {torrentsQuery.data!.map((tor) => (
              <li key={tor.url} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-all text-base font-medium">{tor.name}</p>
                  <p className="text-caption text-faint-foreground">
                    {t("detail.torrentMeta", {
                      size: formatBytes(tor.size),
                      seeds: tor.seeds,
                      peers: tor.peers,
                      downloads: tor.downloads,
                    })}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={torrentMutation.isPending}
                  onClick={() => torrentMutation.mutate(tor.url)}
                  aria-label={`${t("detail.torrentDownload")} ${tor.name}`}
                >
                  {torrentMutation.isPending && torrentMutation.variables === tor.url ? (
                    <Spinner size={16} />
                  ) : (
                    <Download size={16} />
                  )}
                  {t("detail.torrentDownload")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      <Dialog open={archiverOpen} onOpenChange={setArchiverOpen} title={t("detail.archiverTitle")}>
        {archiverQuery.isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : archiverQuery.isError || !archiverQuery.data ? (
          <p className="py-2 text-small text-danger">{t("detail.archiveLoadFailed")}</p>
        ) : (
          <ArchiveChoice
            info={archiverQuery.data}
            pending={archiveMutation.isPending}
            onDownload={(resolution) => archiveMutation.mutate(resolution)}
          />
        )}
      </Dialog>
    </section>
  );
}

const FREE = /^free!?$/i;

/** The archives on offer; one that costs anything asks before it is bought. */
function ArchiveChoice({
  info,
  pending,
  onDownload,
}: {
  info: ArchiverInfo;
  pending: boolean;
  onDownload: (resolution: ArchiveResolution) => void;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState<ArchiveOption | null>(null);
  const name = (resolution: ArchiveResolution) =>
    t(resolution === "org" ? "detail.archiveOriginal" : "detail.archiveResample");

  if (confirming) {
    return (
      <>
        <p className="text-base leading-6">
          {t(confirming.resolution === "org" ? "detail.archiveConfirmOrg" : "detail.archiveConfirmRes", {
            cost: confirming.cost,
          })}
        </p>
        <p className="mt-2 text-small leading-5 text-muted-foreground">{t("detail.archiveConfirmNote")}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setConfirming(null)} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" onClick={() => onDownload(confirming.resolution)} disabled={pending}>
            {pending && <Spinner size={16} />}
            {t("detail.archiveBuy", { cost: confirming.cost })}
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="text-small leading-5 text-muted-foreground">{t("detail.archiveIntro")}</p>
      <ul className="mt-3 divide-y divide-border">
        {info.options.map((option) => (
          <li key={option.resolution} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-base font-medium">{name(option.resolution)}</p>
              <p className="text-caption text-faint-foreground">
                {[option.size, option.cost].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => (FREE.test(option.cost) ? onDownload(option.resolution) : setConfirming(option))}
              aria-label={`${t("detail.archiveDownload")} ${name(option.resolution)}`}
            >
              <Download size={16} />
              {t("detail.archiveDownload")}
            </Button>
          </li>
        ))}
      </ul>
      {info.funds && (
        <p className="mt-2 text-caption text-faint-foreground tabular-nums">
          {t("detail.archiveFunds", {
            gp: info.funds.gp.toLocaleString(),
            credits: info.funds.credits.toLocaleString(),
          })}
        </p>
      )}
    </>
  );
}
