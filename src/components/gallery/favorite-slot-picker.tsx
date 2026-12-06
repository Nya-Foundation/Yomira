import { useEffect, useRef } from "react";
import { Heart } from "lucide-react";
import { FAVORITE_SLOTS, favoriteSlotColor } from "../../lib/categories";
import { useFavoriteCollections } from "../../lib/favorite-collections";
import { useT } from "../../lib/i18n";
import { Button } from "../ui/button";

/**
 * Favorite button and collection menu. Picking a collection favors the
 * gallery into it; clicking an already-favorited gallery unfavorites it.
 */
export function FavoriteSlotPicker({
  isFavorited,
  favoriteSlot,
  open,
  onOpenChange,
  onPick,
}: {
  isFavorited: boolean;
  favoriteSlot: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (slot: number) => void;
}) {
  const t = useT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const collections = useFavoriteCollections((s) => s.collections);
  const name = (slot: number) => collections[slot]?.name || t("detail.favoriteSlot", { n: slot + 1 });

  // This popover is not a Modal, so nothing else dismisses it: Escape and the
  // Android back handler both look for an open <dialog>. Without this it could
  // only be closed by favouriting something, and hardware back left the route.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onOpenChange(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={wrapRef} className="relative">
      <Button
        variant={isFavorited ? "default" : "subtle"}
        onClick={() =>
          isFavorited ? onPick(favoriteSlot) : onOpenChange(!open)
        }
        className="gap-1.5"
      >
        <Heart size={16} className={isFavorited ? "fill-accent" : ""} />
        {!isFavorited
          ? t("detail.favorite")
          : collections[favoriteSlot]?.name
            ? t("detail.favoritedIn", { name: collections[favoriteSlot].name })
            : t("detail.favoritedSlot", { n: favoriteSlot + 1 })}
      </Button>
      {open && !isFavorited && (
        <div className="absolute right-0 top-full z-20 mt-1 grid w-[min(20rem,calc(100vw-2rem))] grid-cols-2 gap-0.5 rounded-lg border border-border bg-elevated p-1.5 shadow-xl shadow-black/40">
          {Array.from({ length: FAVORITE_SLOTS }, (_, i) => (
            <button
              key={i}
              onClick={() => onPick(i)}
              className="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-left text-small text-muted-foreground transition-colors duration-150 hover:bg-surface-2 hover:text-foreground pointer-coarse:h-11"
            >
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: favoriteSlotColor(i) }} />
              <span className="truncate">{name(i)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
