import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowUpCircle, BookOpen } from "lucide-react";
import {
  checkSignIn,
  getFavoriteNote,
  getGalleryDetail,
  modifyFavoriteNote,
  rateGallery,
  recordHistory,
  tagDbStatus,
  translateTags,
} from "../lib/api";
import { readProgress } from "../lib/reading-progress";
import { galleryPath } from "../lib/gallery-link";
import type { GalleryInfo } from "../lib/types";
import { useToastedMutation } from "../lib/use-toasted-mutation";
import { currentLocale, useT } from "../lib/i18n";
import { Button } from "../components/ui/button";
import { QueryError } from "../components/ui/query-error";
import { RatingHearts } from "../components/gallery/rating-hearts";
import { RatingDialog } from "../components/gallery/rating-dialog";
import { GalleryHeader } from "../components/gallery/gallery-header";
import { DownloadButton } from "../components/gallery/download-button";
import { FavoriteButton } from "../components/gallery/favorite-button";
import { GalleryMoreMenu } from "../components/gallery/gallery-more-menu";
import { FavoriteNoteDialog } from "../components/gallery/favorite-note-dialog";
import { TagSection } from "../components/gallery/tag-section";
import { DownloadOptionsSection } from "../components/gallery/download-options-section";
import { CommentsSection } from "../components/gallery/comments-section";
import { PreviewPager } from "../components/gallery/preview-pager";
import { DetailBodySkeleton, DetailSkeleton } from "../components/gallery/detail-skeleton";

export function GalleryDetailPage() {
  const { gid = "0", token = "" } = useParams();
  const gidNum = Number(gid);
  const { key: historyKey, state: locationState } = useLocation();
  // The list hands over the entry that was clicked, so the header can be
  // painted while the gallery page is still on its way.
  const listed = (locationState as { preview?: GalleryInfo } | null)?.preview;
  const preview = listed?.gid === gidNum ? listed : undefined;
  const scrollKey = `exviewer.detail-scroll.${historyKey}.${gidNum}`;
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoredScrollKey = useRef<string | null>(null);
  const navigate = useNavigate();
  const t = useT();

  const query = useQuery({
    queryKey: ["gallery-detail", gidNum, token],
    queryFn: async () => {
      const detail = await getGalleryDetail(gidNum, token);
      await recordHistory(detail);
      return detail;
    },
    staleTime: 60_000,
  });

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    // Restoring against the header alone would clamp to a shorter page.
    if (!scroll || !query.data || restoredScrollKey.current === scrollKey) return;
    try {
      const top = Number(sessionStorage.getItem(scrollKey));
      scroll.scrollTop = Number.isFinite(top) ? Math.max(0, top) : 0;
    } catch {
      scroll.scrollTop = 0;
    }
    restoredScrollKey.current = scrollKey;
  }, [query.data, scrollKey]);

  // Navigation can unmount the page before a pending scroll event is dispatched.
  const saveScroll = (top: number) => {
    try { sessionStorage.setItem(scrollKey, String(top)); } catch { /* Best effort. */ }
  };

  const rateMutation = useToastedMutation({
    mutationFn: (rating: number) => rateGallery(gidNum, token, rating),
    successMessage: t("detail.ratingSubmitted"),
    successDescription: (_result, rating) =>
      t("rating.yourRating", { n: rating }),
    errorMessage: t("detail.ratingFailed"),
    invalidateKeys: [["gallery-detail", gidNum, token]],
    onSuccess: () => setRatingOpen(false),
  });

  const isFavorited = (query.data?.favoriteSlot ?? -1) >= 0;
  const signInQuery = useQuery({ queryKey: ["signin"], queryFn: checkSignIn });
  const [ratingOpen, setRatingOpen] = useState(false);
  const favNoteQuery = useQuery({
    queryKey: ["favorite-note", gidNum],
    queryFn: () => getFavoriteNote(gidNum, token),
    enabled: isFavorited,
    // Notes change rarely and only through this screen's own mutation.
    staleTime: Infinity,
    refetchOnMount: false,
    retry: 0,
  });
  const [favNoteOpen, setFavNoteOpen] = useState(false);
  const [favNoteDraft, setFavNoteDraft] = useState("");
  const favNoteMutation = useToastedMutation({
    mutationFn: (note: string) => modifyFavoriteNote(gidNum, token, note),
    successMessage: t("detail.favNoteSaved"),
    errorMessage: t("detail.favNoteFailed"),
    invalidateKeys: [["favorite-note", gidNum]],
    onSuccess: () => setFavNoteOpen(false),
  });

  // Tag translations: one batched request covering every tag group, gated on
  // the tag DB being available and the effective UI locale being zh-CN.
  // `useT` re-renders this page on language change, so `enabled` re-evaluates.
  const tagList = (query.data?.tags ?? []).flatMap((g) =>
    g.tags.map((name) => ({ namespace: g.namespace, name })),
  );
  const tagDbQuery = useQuery({ queryKey: ["tag-db-status"], queryFn: tagDbStatus });
  const tagTranslationsQuery = useQuery({
    queryKey: ["tag-translations", gidNum],
    queryFn: () => translateTags(tagList),
    enabled: tagList.length > 0 && !!tagDbQuery.data?.available && currentLocale() === "zh-CN",
  });
  const translationByTag = useMemo(() => {
    const map = new Map<string, string | null>();
    const translations = tagTranslationsQuery.data;
    if (!translations) return map;
    tagList.forEach((tag, i) => {
      map.set(`${tag.namespace}:${tag.name}`, translations[i]);
    });
    return map;
  }, [tagList, tagTranslationsQuery.data]);
  const translatedTag = (namespace: string, name: string): string | null =>
    translationByTag.get(`${namespace}:${name}`) ?? null;

  if (query.isLoading && !preview) return <DetailSkeleton />;
  if (query.isError || (!query.data && !preview)) {
    return (
      <div className="p-6">
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const d = query.data;
  const progress = d ? Math.min(readProgress(gidNum), Math.max(0, d.pages - 1)) : 0;

  return (
    <div
      ref={scrollRef}
      onScroll={(event) => saveScroll(event.currentTarget.scrollTop)}
      onClickCapture={(event) => saveScroll(event.currentTarget.scrollTop)}
      className="h-full overflow-y-auto"
    >
      <div className="mx-auto max-w-6xl p-4 pb-8 sm:p-6">
        <GalleryHeader d={(d ?? preview)!} partial={!d}>
          {d && (<>
          {/* rating + actions */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRatingOpen(true)}
                aria-label={t("rating.title")}
                className="rounded p-0.5 transition-colors hover:text-accent"
              >
                <RatingHearts value={d.myRating || d.rating} />
              </button>
              <span className="text-caption text-faint-foreground tabular-nums">
                {d.rating.toFixed(1)} / 5
              </span>
              {d.myRating > 0 && (
                <span className="text-caption text-muted-foreground tabular-nums">
                  {t("rating.yourRating", { n: d.myRating })}
                </span>
              )}
            </div>
          </div>

          <RatingDialog
            open={ratingOpen}
            onOpenChange={setRatingOpen}
            initial={d.myRating}
            pending={rateMutation.isPending}
            onSubmit={rateMutation.mutate}
          />

          {d.newer && (
            <Link
              to={galleryPath(d.newer)}
              className="flex min-h-9 items-center gap-2 rounded-lg border border-accent/25 bg-accent/5 px-3 py-2 text-small font-medium text-accent hover:bg-accent/10 pointer-coarse:min-h-11"
            >
              <ArrowUpCircle size={16} className="shrink-0" />
              {t("detail.newerVersion")}
            </Link>
          )}

          {/* Two columns on a phone, so no action is left alone on a ragged row. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="col-span-2 flex gap-2 sm:contents">
              <Button onClick={() => navigate(`/read/${d.gid}/${d.token}`)} className="flex-1 sm:flex-none">
                <BookOpen size={16} />
                {progress > 0 ? t("detail.continue", { n: progress + 1 }) : t("detail.readNow")}
              </Button>
              <GalleryMoreMenu gallery={d} className="sm:order-last" />
            </div>
            {progress > 0 && <Button variant="ghost" className="col-span-2" onClick={() => navigate(`/read/${d.gid}/${d.token}?p=0`)}>{t("detail.startOver")}</Button>}
            <DownloadButton gallery={d} />
            <FavoriteButton
              gallery={d}
              slot={d.favoriteSlot}
              onEditNote={() => {
                setFavNoteDraft(favNoteQuery.data ?? "");
                setFavNoteOpen(true);
              }}
            />
          </div>
          <TagSection tags={d.tags} translated={translatedTag} />
          </>)}
          {/* Inside the header, where the actions and tags it stands for will be. */}
          {!d && <DetailBodySkeleton />}
        </GalleryHeader>

        {d && (<>
        <FavoriteNoteDialog
          open={favNoteOpen}
          onOpenChange={setFavNoteOpen}
          draft={favNoteDraft}
          status={favNoteQuery.isPending ? "loading" : favNoteQuery.isError ? "error" : "ready"}
          onRetry={() => void favNoteQuery.refetch()}
          onDraftChange={setFavNoteDraft}
          saving={favNoteMutation.isPending}
          onSave={() => favNoteMutation.mutate(favNoteDraft.trim())}
        />

        <DownloadOptionsSection
          gid={d.gid}
          token={d.token}
          torrentCount={d.torrentCount}
          signedIn={!!signInQuery.data}
        />

        {/* previews */}
        <section aria-label={t("detail.previews")} className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-emphasis font-semibold tracking-tight">
              {t("detail.previews")}{" "}
              <span className="font-normal text-faint-foreground">
                {t("detail.pageCount", { n: d.pages })}
              </span>
            </h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/read/${d.gid}/${d.token}`)}
            >
              {t("detail.viewAll")}
            </Button>
          </div>
          <PreviewPager
            key={`${historyKey}:${d.gid}:${d.token}`}
            historyKey={historyKey}
            gid={d.gid}
            token={d.token}
            initial={d.previewSet}
          />
        </section>

        <CommentsSection
          gid={gidNum}
          token={token}
          comments={d.comments}
          commentCount={d.commentCount}
          hasMoreComments={d.hasMoreComments}
        />
        </>)}
      </div>
    </div>
  );
}
