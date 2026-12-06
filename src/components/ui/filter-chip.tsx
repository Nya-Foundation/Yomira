import { cn } from "../../lib/utils";

/** Small rounded filter pill (favorites slots, download labels, ...). */
export function FilterChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "tap-44 h-7 shrink-0 whitespace-nowrap rounded-full border px-2.5 text-small transition-colors duration-150 pointer-coarse:h-9 pointer-coarse:px-3.5",
        active
          ? "border-accent/40 bg-accent/15 text-accent"
          : "border-border bg-surface text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
      {!!count && <span className="ml-1.5 tabular-nums opacity-70">{count}</span>}
    </button>
  );
}
