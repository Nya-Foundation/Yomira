import { useEffect, useRef } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Search } from "lucide-react";
import { cn } from "../../lib/utils";
import { useT, type TFunction, type TKey } from "../../lib/i18n";
import { hasOwnSearch, isFeed, listKey } from "../../lib/list-modes";
import { NavigationControls } from "./navigation-controls";
import { ACTIVE_TINT } from "../ui/tabs";

export interface RouteMeta {
  path: string;
  labelKey: TKey;
}

export const ROUTE_META: RouteMeta[] = [
  { path: "/", labelKey: "nav.home" },
  { path: "/popular", labelKey: "nav.popular" },
  { path: "/watched", labelKey: "nav.watched" },
  { path: "/toplist", labelKey: "nav.toplist" },
  { path: "/favorites", labelKey: "nav.favorites" },
  { path: "/downloads", labelKey: "nav.downloads" },
  { path: "/history", labelKey: "nav.history" },
  { path: "/news", labelKey: "nav.news" },
  { path: "/settings", labelKey: "nav.settings" },
  { path: "/signin", labelKey: "nav.signin" },
];

function routeLabel(pathname: string, t: TFunction): string {
  const meta = ROUTE_META.find((r) => r.path === pathname);
  if (meta) return t(meta.labelKey);
  if (pathname.startsWith("/gallery/")) return t("nav.gallery");
  if (pathname.startsWith("/read/")) return t("nav.reader");
  return t("nav.app");
}

export function Header({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const title = routeLabel(pathname, t);
  // Suppress the header search only where the page offers its own: Popular
  // and Toplist render no search field, so they need this one.
  const ownsSearch = hasOwnSearch(pathname);
  const list = listKey(pathname);
  const feed = isFeed(pathname);

  return (
    <header className="flex h-16 shrink-0 items-center gap-1.5 border-b border-border bg-background px-2 sm:gap-3 sm:px-5">
      <NavigationControls />
      <h1 className={cn("min-w-0 truncate text-emphasis font-semibold", feed && "max-md:sr-only")}>{title}</h1>
      {feed && <FeedTabs pathname={pathname} />}
      <div className="flex-1" />
      {list && <RefreshButton list={list} />}
      {!ownsSearch && (
        <button
          onClick={() => navigate("/", { state: { focusSearch: true } })}
          aria-label={t("list.searchAria")}
          className={cn(
            feed && "max-md:hidden",
            "flex h-9 w-9 sm:w-56 items-center gap-2 rounded-lg border border-border bg-surface px-2.5",
            "text-small text-faint-foreground transition-colors duration-150 hover:border-border-strong hover:text-muted-foreground",
          )}
        >
          <Search size={16} />
          <span className="hidden min-w-0 flex-1 truncate text-left sm:block">{t("header.searchPlaceholder")}</span>
          <kbd className="hidden sm:block rounded border border-border bg-surface-2 px-1 font-mono text-caption text-faint-foreground">
            /
          </kbd>
        </button>
      )}
      <button
        onClick={onOpenPalette}
        aria-label={t("header.jumpTo")}
        className={cn(
          "hidden h-9 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 md:flex",
          "text-small text-faint-foreground transition-colors duration-150 hover:border-border-strong hover:text-muted-foreground",
        )}
      >
        <span>{t("header.jumpTo")}</span>
        <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-caption text-faint-foreground">
          {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
        </kbd>
      </button>
    </header>
  );
}

/** The feeds side by side on a phone, where the rail that lists them is gone. */
function FeedTabs({ pathname }: { pathname: string }) {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [pathname]);
  return (
    <nav ref={ref} aria-label={t("nav.feeds")} className="flex min-w-0 items-center overflow-x-auto md:hidden">
      {ROUTE_META.filter(({ path }) => isFeed(path)).map(({ path, labelKey }) => (
        <NavLink
          key={path}
          to={path}
          end
          className={({ isActive }) => cn(
            "flex h-9 shrink-0 items-center rounded-full border border-transparent px-2.5 text-base font-medium text-muted-foreground pointer-coarse:h-11",
            isActive && ACTIVE_TINT,
          )}
        >
          {t(labelKey)}
        </NavLink>
      ))}
    </nav>
  );
}

function RefreshButton({ list }: { list: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const loading = useIsFetching({
    queryKey: [list],
    type: "active",
    predicate: (query) => query.state.status === "pending",
  }) > 0;
  return (
    <button
      type="button"
      onClick={() => {
        if (loading) return;
        document.querySelector("[data-grid-scroll]")?.scrollTo(0, 0);
        void queryClient.resetQueries({ queryKey: [list], type: "active" });
      }}
      aria-label={t("header.refresh")}
      aria-busy={loading}
      title={t("header.refresh")}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-2 hover:text-foreground"
    >
      <RefreshCw size={20} className={cn(loading && "animate-spin")} />
    </button>
  );
}
