import { useQuery } from "@tanstack/react-query";
import { Gauge } from "lucide-react";
import { getQuota } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { cn, formatCount } from "../../lib/utils";

function formatReset(t: ReturnType<typeof useT>, seconds: number): string {
  if (seconds < 3600) return t("quota.minutes", { n: Math.max(1, Math.ceil(seconds / 60)) });
  if (seconds < 86400) return t("quota.hours", { n: Math.ceil(seconds / 3600) });
  return t("quota.days", { n: Math.ceil(seconds / 86400) });
}

/**
 * Slim image-quota strip for the Home header area. Renders nothing without
 * a limit to measure against: guests, and accounts on the site's IP-based
 * limits, which report no figure at all. A phone shows it only once the quota
 * is running out; until then the row is worth more as covers.
 */
export function QuotaBar() {
  const t = useT();
  const { data: quota } = useQuery({
    queryKey: ["quota"],
    queryFn: getQuota,
    refetchInterval: 300_000,
  });

  if (!quota || quota.imagesUsed == null || quota.imagesUsed < 0) return null;
  const total = quota.imagesTotal;
  if (total == null || total <= 0) return null;
  const pct = Math.min(100, (quota.imagesUsed / total) * 100);

  return (
    <div className={cn("flex shrink-0 items-center gap-2.5", pct < 70 && "max-sm:hidden")}>
      <Gauge size={16} className="shrink-0 text-faint-foreground" />
      <span className="shrink-0 text-caption text-muted-foreground">
        {t("quota.images", { a: formatCount(quota.imagesUsed), b: formatCount(total) })}
      </span>
      <div className="h-1 w-28 overflow-hidden rounded-full bg-surface-2">
        <div
          className={`h-full rounded-full ${pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-accent"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {quota.imageResetSeconds != null && quota.imageResetSeconds > 0 && (
        <span className="ml-auto shrink-0 text-caption text-faint-foreground">
          {t("quota.resetsIn", { t: formatReset(t, quota.imageResetSeconds) })}
        </span>
      )}
    </div>
  );
}
