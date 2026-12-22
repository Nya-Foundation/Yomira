import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Heart } from "lucide-react";
import { rateGallery } from "../../lib/api";
import { useT } from "../../lib/i18n";
import type { GalleryDetail } from "../../lib/types";
import { useToastedMutation } from "../../lib/use-toasted-mutation";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Spinner } from "../ui/spinner";

const HEARTS = [1, 2, 3, 4, 5];
const HEART_SIZE = 28;

/**
 * Rates a gallery from half a heart to five, the scale the site stores and the
 * one every other rating in the app is drawn in. One slider: the left half of
 * a heart picks the half step, and the arrow keys move by half.
 */
export function RatingDialog({
  open,
  onOpenChange,
  gallery,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gallery: Pick<GalleryDetail, "gid" | "token" | "myRating">;
}) {
  const t = useT();
  const { gid, token, myRating: initial } = gallery;
  const rate = useToastedMutation({
    mutationFn: (rating: number) => rateGallery(gid, token, rating),
    successMessage: t("detail.ratingSubmitted"),
    successDescription: (_result, rating) => t("rating.yourRating", { n: rating }),
    errorMessage: t("detail.ratingFailed"),
    invalidateKeys: [["gallery-detail", gid, token]],
    onSuccess: () => onOpenChange(false),
  });
  const [selected, setSelected] = useState(initial);
  const [hover, setHover] = useState<number | null>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setSelected(initial);
      setHover(null);
    }
    wasOpen.current = open;
  }, [open, initial]);

  const shown = hover ?? selected;
  const label = selected > 0 ? t("rating.value", { n: selected }) : t("rating.notRated");
  const at = (e: MouseEvent<HTMLElement>, heart: number) => {
    const box = e.currentTarget.getBoundingClientRect();
    return e.clientX - box.left < box.width / 2 ? heart - 0.5 : heart;
  };
  const step = (by: number) => {
    setHover(null);
    setSelected((v) => Math.max(0.5, Math.min(5, v + by)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("rating.title")}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("rating.title")}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={selected}
        aria-valuetext={label}
        onMouseLeave={() => setHover(null)}
        onKeyDown={(e) => {
          const by = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, Home: -5, End: 5 }[e.key];
          if (by === undefined) return;
          e.preventDefault();
          step(by);
        }}
        className="mx-auto flex w-fit cursor-pointer rounded-md py-2"
      >
        {HEARTS.map((heart) => (
          <span
            key={heart}
            className="relative p-1 text-faint-foreground"
            onMouseMove={(e) => setHover(at(e, heart))}
            onClick={(e) => setSelected(at(e, heart))}
          >
            <Heart size={HEART_SIZE} />
            <span
              className="absolute left-1 top-1 overflow-hidden text-accent"
              style={{ width: Math.max(0, Math.min(1, shown - heart + 1)) * HEART_SIZE }}
            >
              <Heart size={HEART_SIZE} className="fill-current" />
            </span>
          </span>
        ))}
      </div>
      <p className="mb-4 mt-1 text-center text-caption text-faint-foreground tabular-nums">{label}</p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button size="sm" disabled={rate.isPending || selected === 0} onClick={() => rate.mutate(selected)}>
          {rate.isPending && <Spinner size={16} />}
          {t("rating.submit")}
        </Button>
      </div>
    </Dialog>
  );
}
