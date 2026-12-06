import { useEffect, useRef } from "react";
import { Heart } from "lucide-react";
import { FAVORITE_SLOTS, favoriteSlotColor } from "../../lib/categories";
import { collectionName, useFavoriteCollections } from "../../lib/favorite-collections";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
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
    // On a phone the menu spans the action row, which is the positioned
    // ancestor there; beside a button near the edge it would open off screen.
    <div ref={wrapRef} className="sm:relative">
      <Button
        variant="subtle"
        aria-pressed={isFavorited}
        onClick={() =>
          isFavorited ? onPick(favoriteSlot) : onOpenChange(!open)
        }
        // A state, not the primary action: tinted, never solid.
        className={cn("w-full gap-1.5", isFavorited && "border-accent/40 bg-accent/15 text-accent")}
      >
        <Heart size={16} className={isFavorited ? "fill-current" : ""} />
        {isFavorited
          ? t("detail.favoritedIn", { name: collectionName(collections, favoriteSlot) })
          : t("detail.favorite")}
      </Button>
      {open && !isFavorited && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 grid grid-cols-2 gap-0.5 rounded-lg border border-border bg-elevated p-1.5 shadow-xl shadow-black/40 sm:left-auto sm:w-80">
          {Array.from({ length: FAVORITE_SLOTS }, (_, i) => (
            <button
              key={i}
              onClick={() => onPick(i)}
              className="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-left text-small text-muted-foreground transition-colors duration-150 hover:bg-surface-2 hover:text-foreground pointer-coarse:h-11"
            >
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: favoriteSlotColor(i) }} />
              <span className="truncate">{collectionName(collections, i)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
