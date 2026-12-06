import type { CSSProperties } from "react";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";

export function RatingHearts({
  value,
  size = 12,
  className,
}: {
  value: number; // 0..5
  size?: number;
  className?: string;
}) {
  const t = useT();
  // A heart counts once the rating is within a quarter of it: 3.75 shows four.
  const filled = Math.max(0, Math.min(5, Math.floor(value + 0.25)));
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
