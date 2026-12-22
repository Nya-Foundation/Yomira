import { HeartOff, StickyNote } from "lucide-react";
import { FAVORITE_SLOTS, favoriteSlotColor } from "../../lib/categories";
import { collectionName, useFavoriteCollections } from "../../lib/favorite-collections";
import { useT } from "../../lib/i18n";
import { MenuItem } from "../ui/menu";

/** The menu items that file a gallery in a collection, or take it out of its own. */
export function FavoriteChoices({ slot, onPick, onEditNote }: {
  slot: number;
  onPick: (slot: number) => void;
  onEditNote?: () => void;
}) {
  const t = useT();
  const collections = useFavoriteCollections((s) => s.collections);
  return (
    <>
      {Array.from({ length: FAVORITE_SLOTS }, (_, i) => (
        <MenuItem
          key={i}
          checked={i === slot}
          autoFocus={i === Math.max(slot, 0)}
          onSelect={() => i !== slot && onPick(i)}
          icon={<span className="size-2.5 rounded-full" style={{ backgroundColor: favoriteSlotColor(i) }} />}
        >
          {collectionName(collections, i)}
        </MenuItem>
      ))}
      {slot >= 0 && onEditNote && (
        <MenuItem onSelect={onEditNote} icon={<StickyNote size={16} />}>
          {t("detail.favNote")}
        </MenuItem>
      )}
      {slot >= 0 && (
        <MenuItem danger onSelect={() => onPick(-1)} icon={<HeartOff size={16} />}>
          {t("detail.unfavorite")}
        </MenuItem>
      )}
    </>
  );
}
