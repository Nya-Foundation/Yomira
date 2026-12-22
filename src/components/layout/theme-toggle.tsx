import { Moon, Sun } from "lucide-react";
import { useSettings } from "../../lib/settings";
import { useT } from "../../lib/i18n";
import { useLightTheme } from "../../lib/use-light-theme";
import { Tooltip } from "../ui/tooltip";

/** Theme switch: an icon in the rail, or a labeled row when given `rowClassName`. */
export function ThemeToggle({ rowClassName }: { rowClassName?: string }) {
  const update = useSettings((s) => s.update);
  const t = useT();
  const isDark = !useLightTheme();
  const label = isDark ? t("theme.toLight") : t("theme.toDark");
  const Icon = isDark ? Sun : Moon;
  const toggle = () => update({ theme: isDark ? "light" : "dark" });

  if (rowClassName) {
    return (
      <button onClick={toggle} className={rowClassName}>
        <Icon size={20} />
        <span className="max-w-full truncate px-1">{label}</span>
      </button>
    );
  }
  return (
    <Tooltip content={label} side="right">
      <button
        onClick={toggle}
        aria-label={t("theme.toggle")}
        className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-surface-2 hover:text-foreground"
      >
        <Icon size={20} />
      </button>
    </Tooltip>
  );
}
