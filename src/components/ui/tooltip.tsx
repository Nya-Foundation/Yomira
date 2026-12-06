import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

/**
 * Pure-CSS tooltip. Wrap the trigger; the content shows on hover and on keyboard
 * focus. It is not laid out until then: an invisible tooltip still widens the
 * page it overflows.
 */
export function Tooltip({
  content,
  children,
  side = "right",
  className,
}: {
  content: ReactNode;
  children: ReactNode;
  side?: "right" | "top" | "bottom" | "left";
  className?: string;
}) {
  const sideClass = {
    right: "left-full top-1/2 -translate-y-1/2 ml-2",
    left: "right-full top-1/2 -translate-y-1/2 mr-2",
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  }[side];
  return (
    <span className={cn("group/tt relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-50 whitespace-nowrap rounded-md border border-border",
          "hidden bg-overlay px-2 py-1 text-caption text-foreground",
          "group-hover/tt:block group-has-[:focus-visible]/tt:block",
          sideClass,
        )}
      >
        {content}
      </span>
    </span>
  );
}
