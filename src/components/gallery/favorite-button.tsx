import { Heart } from "lucide-react";
import { collectionName, useFavoriteCollections } from "../../lib/favorite-collections";
import { useT } from "../../lib/i18n";
import type { GalleryRef } from "../../lib/types";
import { useSetFavorite } from "../../lib/use-set-favorite";
import { cn } from "../../lib/utils";
import type { ButtonProps } from "../ui/button";
import { MenuButton } from "../ui/menu";
import { FavoriteChoices } from "./favorite-choices";

export function FavoriteButton({ gallery, slot, onEditNote, className, ...button }: Omit<ButtonProps, "slot"> & {
  gallery: GalleryRef;
  slot: number;
  onEditNote?: () => void;
}) {
  const t = useT();
  const collections = useFavoriteCollections((s) => s.collections);
  const setFavorite = useSetFavorite();
  // Shown as done while the request is out; a failure flips it back.
  const shown = setFavorite.isPending ? setFavorite.variables.slot : slot;
  return (
    <MenuButton
      variant="subtle"
      label={t("detail.favorite")}
      aria-label={shown >= 0 ? t("detail.favoritedIn", { name: collectionName(collections, shown) }) : undefined}
      className={cn("min-w-0", shown >= 0 && "border-accent/40 bg-accent/15 text-accent", className)}
      menu={
        <FavoriteChoices
          slot={shown}
          onPick={(next) => setFavorite.mutate({ gallery, slot: next })}
          onEditNote={onEditNote}
        />
      }
      {...button}
    >
      <Heart size={16} className={cn("shrink-0", shown >= 0 && "fill-current")} />
      <span className="truncate">
        {shown >= 0 ? collectionName(collections, shown) : t("detail.favorite")}
      </span>
    </MenuButton>
  );
}
