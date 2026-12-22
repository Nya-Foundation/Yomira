import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CornerDownLeft, Images, Search, Clock, Settings, User, type LucideIcon } from "lucide-react";
import { Dialog } from "../ui/dialog";
import { Input } from "../ui/input";
import { getHistory } from "../../lib/api";
import { galleryPath, parseGalleryLink } from "../../lib/gallery-link";
import { ROUTE_META } from "./header";
import { NAV } from "./sidebar";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";

/** Destinations that are not in the sidebar's list. */
const OTHER_ICONS: Record<string, LucideIcon> = { "/settings": Settings, "/signin": User };

interface Item {
  key: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  run: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const t = useT();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
    }
  }, [open]);

  const historyQuery = useQuery({
    queryKey: ["history", "recent"],
    queryFn: () => getHistory(0),
    enabled: open,
  });

  const items = useMemo<Item[]>(() => {
    const link = parseGalleryLink(query);
    if (link) {
      return [{
        key: "link",
        label: t("palette.openGallery"),
        hint: String(link.gid),
        icon: Images,
        run: () => navigate(galleryPath(link)),
      }];
    }
    const q = query.trim().toLowerCase();
    const routes = ROUTE_META.filter((r) => r.path.split("/").length <= 2).map((r) => ({
      key: `route:${r.path}`,
      label: t(r.labelKey),
      hint: "",
      icon: NAV.find((nav) => nav.to === r.path)?.icon ?? OTHER_ICONS[r.path] ?? CornerDownLeft,
      run: () => navigate(r.path),
    }));
    const recents = (historyQuery.data ?? []).slice(0, 8).map((h) => ({
      key: `gallery:${h.gid}`,
      label: h.title,
      hint: t("palette.recent"),
      icon: Clock,
      run: () => navigate(galleryPath(h)),
    }));
    const all = [...routes, ...recents];
    if (!q) return all;
    return all.filter((i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q));
  }, [query, navigate, historyQuery.data, t]);

  useEffect(() => setIndex(0), [items.length]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const select = (item: Item) => {
    onOpenChange(false);
    item.run();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="" className="max-w-lg">
      <div className="-m-5">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search size={16} className="shrink-0 text-faint-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && items[index]) {
                e.preventDefault();
                select(items[index]);
              }
            }}
            placeholder={t("palette.placeholder")}
            className="h-11 rounded-none border-0 bg-transparent px-0 hover:border-0 focus:border-0 focus-visible:outline-none"
            autoFocus
          />
        </div>
        <div ref={listRef} className="max-h-75 overflow-y-auto p-1.5">
          {items.length === 0 && (
            <p className="px-3 py-6 text-center text-base text-muted-foreground">{t("palette.noResults")}</p>
          )}
          {items.map((item, i) => (
            <button
              key={item.key}
              data-index={i}
              onMouseEnter={() => setIndex(i)}
              onClick={() => select(item)}
              className={cn(
                "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-base",
                i === index ? "bg-surface-2 text-foreground" : "text-muted-foreground",
              )}
            >
              <item.icon size={16} className="shrink-0 text-faint-foreground" />
              <span className="flex-1 truncate">{item.label}</span>
              <span className="shrink-0 text-caption text-faint-foreground">{item.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
