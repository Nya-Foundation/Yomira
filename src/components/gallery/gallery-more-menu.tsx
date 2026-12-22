import { Ellipsis, ExternalLink, History, Link2, Share2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { android } from "../../lib/android";
import { galleryPath } from "../../lib/gallery-link";
import { useT } from "../../lib/i18n";
import { openExternal } from "../../lib/open-external";
import type { GalleryDetail } from "../../lib/types";
import { useGalleryLink } from "../../lib/use-gallery-link";
import { MenuButton, MenuItem } from "../ui/menu";

export function GalleryMoreMenu({ gallery, className }: { gallery: GalleryDetail; className?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const { urlOf, copyLink } = useGalleryLink();
  const { parent } = gallery;
  const url = urlOf(gallery);
  return (
    <MenuButton
      variant="subtle"
      label={t("menu.actions")}
      aria-label={t("menu.actions")}
      className={className}
      menu={
        <>
          {android() && (
            <MenuItem icon={<Share2 size={16} />} onSelect={() => android()?.share(url, gallery.title)}>{t("link.share")}</MenuItem>
          )}
          <MenuItem icon={<Link2 size={16} />} onSelect={() => void copyLink(gallery)}>{t("link.copy")}</MenuItem>
          <MenuItem icon={<ExternalLink size={16} />} onSelect={() => void openExternal(url)}>{t("link.browser")}</MenuItem>
          {parent && (
            <MenuItem icon={<History size={16} />} onSelect={() => navigate(galleryPath(parent))}>{t("detail.previousVersion")}</MenuItem>
          )}
        </>
      }
    >
      <Ellipsis size={16} />
    </MenuButton>
  );
}
