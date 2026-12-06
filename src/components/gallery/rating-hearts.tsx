import type { CSSProperties } from "react";
import { Heart } from "lucide-react";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";

export function RatingHearts({
  value,
  interactive = false,
  onRate,
  size = 12,
  className,
}: {
  value: number; // 0..5
  interactive?: boolean;
  onRate?: (rating: number) => void;
  size?: number;
  className?: string;
}) {
  const t = useT();
  // A heart counts once the rating is within a quarter of it: 3.75 shows four.
  const filled = Math.max(0, Math.min(5, Math.floor(value + 0.25)));
  if (!interactive) {
    return (
      <span
        role="img"
        aria-label={t("rating.outOf", { n: value })}
        className={cn("rating-hearts", className)}
        style={{ "--heart-size": `${size}px` } as CSSProperties}
      >
        <span style={{ "--hearts": filled } as CSSProperties} />
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          aria-label={i > 1 ? t("rating.stars", { n: i }) : t("rating.star", { n: i })}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRate?.(i);
          }}
          className="rounded p-0.5 text-faint-foreground transition-colors duration-150 hover:text-accent"
        >
          <Heart size={size} className={i <= filled ? "fill-accent text-accent" : ""} />
        </button>
      ))}
    </span>
  );
}
