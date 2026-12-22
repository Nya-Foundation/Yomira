import { Ban, Download, FolderDown, Heart, Link2, Minus, Plus, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDownload } from "../../lib/api";
import { copyText } from "../../lib/clipboard";
import { useT } from "../../lib/i18n";
import { lastHomeSearch } from "../../lib/list-state";
import { searchPath, tagSearch, uploaderSearch } from "../../lib/search-tokens";
import type { GalleryInfo } from "../../lib/types";
import { useBlock } from "../../lib/use-block";
import { useDownloadStates } from "../../lib/use-download-states";
import { useGalleryLink } from "../../lib/use-gallery-link";
import { useSetFavorite } from "../../lib/use-set-favorite";
import { useToastedMutation } from "../../lib/use-toasted-mutation";
import { useContextMenu } from "../../stores/context-menu";
import { toast } from "../../stores/toast";
import { FavoriteChoices } from "../gallery/favorite-choices";
import { Menu, MenuItem, MenuTitle } from "../ui/menu";

/** The one menu behind right-click and long press, for whatever was pressed. */
export function ContextMenu() {
  const t = useT();
  const { target, anchor, close } = useContextMenu();
  return (
    <Menu anchor={anchor} onClose={close} label={t("menu.actions")}>
      {target?.kind === "gallery" && <GalleryActions gallery={target.gallery} />}
      {target?.kind === "tag" && <TagActions namespace={target.namespace} name={target.name} />}
    </Menu>
  );
}

function GalleryActions({ gallery }: { gallery: GalleryInfo }) {
  const t = useT();
  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const setFavorite = useSetFavorite();
  const block = useBlock();
  const { copyLink } = useGalleryLink();
  const downloaded = useDownloadStates()?.[gallery.gid] !== undefined;
  const download = useToastedMutation({
    mutationFn: () => addDownload(gallery.gid, gallery.token),
    successMessage: t("detail.addedToDownloads"),
    errorMessage: t("detail.addToDownloadsFailed"),
    invalidateKeys: [["downloads"]],
  });

  if (choosing) {
    return (
      <FavoriteChoices slot={gallery.favoriteSlot} onPick={(slot) => setFavorite.mutate({ gallery, slot })} />
    );
  }
  return (
    <>
      <MenuTitle>{gallery.title}</MenuTitle>
      <MenuItem keepOpen icon={<Heart size={16} />} onSelect={() => setChoosing(true)}>
        {t(gallery.favoriteSlot < 0 ? "menu.favorite" : "menu.moveFavorite")}
      </MenuItem>
      {downloaded ? (
        <MenuItem icon={<FolderDown size={16} />} onSelect={() => navigate("/downloads")}>
          {t("detail.openDownloads")}
        </MenuItem>
      ) : (
        <MenuItem icon={<Download size={16} />} onSelect={() => download.mutate()}>
          {t("detail.addToDownloads")}
        </MenuItem>
      )}
      <MenuItem icon={<Link2 size={16} />} onSelect={() => void copyLink(gallery)}>
        {t("link.copy")}
      </MenuItem>
      {uploaderSearch(gallery.uploader) && (
        <MenuItem danger icon={<Ban size={16} />} onSelect={() => block.mutate({ type: "uploader", content: gallery.uploader })}>
          {t("menu.blockUploader", { name: gallery.uploader })}
        </MenuItem>
      )}
    </>
  );
}

function TagActions({ namespace, name }: { namespace: string; name: string }) {
  const t = useT();
  const navigate = useNavigate();
  const block = useBlock();
  const term = tagSearch(namespace, name);
  const current = lastHomeSearch();
  const search = (terms: string) => navigate(searchPath(terms.trim()));
  const copy = async () => {
    if (await copyText(`${namespace}:${name}`)) toast.success(t("menu.tagCopied"));
    else toast.error(t("common.copyFailed"));
  };
  return (
    <>
      <MenuTitle>{namespace}:{name}</MenuTitle>
      <MenuItem icon={<Search size={16} />} onSelect={() => search(term)}>{t("menu.searchTag")}</MenuItem>
      {current && current !== term && (
        <MenuItem icon={<Plus size={16} />} onSelect={() => search(`${current} ${term}`)}>{t("menu.addTag")}</MenuItem>
      )}
      <MenuItem icon={<Minus size={16} />} onSelect={() => search(`${current} -${term}`)}>{t("menu.excludeTag")}</MenuItem>
      <MenuItem icon={<Link2 size={16} />} onSelect={() => void copy()}>{t("menu.copyTag")}</MenuItem>
      <MenuItem danger icon={<Ban size={16} />} onSelect={() => block.mutate({ type: "tag", content: `${namespace}:${name}` })}>
        {t("menu.blockTag")}
      </MenuItem>
    </>
  );
}
