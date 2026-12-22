import { lazy, Suspense, useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Sidebar } from "./components/layout/sidebar";
import { Header } from "./components/layout/header";
import { CommandPalette } from "./components/layout/command-palette";
import { ShortcutsDialog } from "./components/layout/shortcuts-dialog";
import { ContextMenu } from "./components/layout/context-menu";
import { LockScreen } from "./components/layout/lock-screen";
import { ToastViewport } from "./components/ui/toast";
import { Spinner } from "./components/ui/spinner";
import { GalleryListPage } from "./pages/GalleryListPage";

const GalleryDetailPage = lazy(() =>
  import("./pages/GalleryDetailPage").then((m) => ({ default: m.GalleryDetailPage })),
);
const ReaderPage = lazy(() => import("./pages/ReaderPage").then((m) => ({ default: m.ReaderPage })));
const FavoritesPage = lazy(() =>
  import("./pages/FavoritesPage").then((m) => ({ default: m.FavoritesPage })),
);
const HistoryPage = lazy(() =>
  import("./pages/HistoryPage").then((m) => ({ default: m.HistoryPage })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
const SignInPage = lazy(() => import("./pages/SignInPage").then((m) => ({ default: m.SignInPage })));
const DownloadsPage = lazy(() =>
  import("./pages/DownloadsPage").then((m) => ({ default: m.DownloadsPage })),
);
const NewsPage = lazy(() => import("./pages/NewsPage").then((m) => ({ default: m.NewsPage })));
import { useSettings, applyTheme, applyDensity, applyDisplayScale } from "./lib/settings";
import { I18nProvider, useT } from "./lib/i18n";
import { imageBaseReady, initImageSource } from "./lib/image-source";
import { isEditableTarget } from "./lib/utils";
import { useLightTheme } from "./lib/use-light-theme";
import { useZoomShortcuts } from "./lib/use-zoom-shortcuts";
import { hasWindowFullscreen, toggleFullscreen } from "./lib/use-fullscreen";
import { useAndroid } from "./lib/android";
import { syncAppLock, useLockOnLeave } from "./lib/app-lock";
import { useQuery } from "@tanstack/react-query";
import { isTauri } from "./lib/api";
import { automaticUpdateStatus, firstNoticeOf, UPDATE_QUERY_KEY } from "./lib/update-check";
import { toast } from "./stores/toast";

/** Says once, per version, that a newer release exists. */
function useUpdateNotice(settingsLoaded: boolean) {
  const t = useT();
  const enabled = useSettings((s) => s.settings.checkUpdates);
  const { data } = useQuery({
    queryKey: UPDATE_QUERY_KEY,
    queryFn: () => automaticUpdateStatus(enabled),
    enabled: settingsLoaded && isTauri(),
    staleTime: Infinity,
    retry: false,
  });
  const version = data?.latest?.version;
  useEffect(() => {
    if (version && firstNoticeOf(version)) toast.info(t("update.available", { v: version }), t("update.availableDesc"));
  }, [version, t]);
}

export default function App() {
  const t = useT();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { pathname, key: locationKey } = useLocation();
  const isReader = pathname.startsWith("/read/");

  const initSettings = useSettings((s) => s.init);
  const loaded = useSettings((s) => s.loaded);
  useZoomShortcuts(loaded);
  useLockOnLeave();
  useAndroid();
  useEffect(syncAppLock, []);
  useUpdateNotice(loaded);
  const theme = useSettings((s) => s.settings.theme);
  const lightTheme = useLightTheme();
  const density = useSettings((s) => s.settings.density);
  const displayScale = useSettings((s) => s.settings.displayScale);

  // Only the setter is needed: the re-render is what lets thumbnails that
  // already mounted pick up the image base URL once it lands.
  const [, setImageBaseLanded] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    /**
     * An Android cold start drops the response to the first IPC call, and that
     * promise then never settles — no error to catch, no rejection to retry.
     * Nothing waits for these any more, because the remembered theme, density
     * and scale carry the first paint, but the stored values still have to
     * arrive: ask again until they do.
     */
    const pump = () => {
      const needSettings = !useSettings.getState().loaded;
      const needImages = !imageBaseReady();
      if ((!needSettings && !needImages) || attempts++ > 20) return;
      if (needSettings) void initSettings();
      if (needImages) void initImageSource().then(() => setImageBaseLanded(true));
      timer = setTimeout(pump, 250);
    };
    pump();
    return () => clearTimeout(timer);
  }, [initSettings]);

  useEffect(() => {
    if (loaded) {
      applyTheme(theme);
      applyDensity(density);
      applyDisplayScale(displayScale);
    }
  }, [loaded, theme, lightTheme, density, displayScale]);

  // global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The webview has no fullscreen key of its own on the desktop.
      if (e.key === "F11" && hasWindowFullscreen()) {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (document.querySelector("dialog[open]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (isEditableTarget(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("yomira:focus-search"));
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <I18nProvider>
      <a href="#main-content" className="skip-link">{t("nav.skip")}</a>
      <div className="app-shell flex h-dvh w-full overflow-hidden bg-background">
        {!isReader && <Sidebar onOpenPalette={() => setPaletteOpen(true)} />}
        <div className="flex min-w-0 flex-1 flex-col">
        {!isReader && <Header onOpenPalette={() => setPaletteOpen(true)} />}
        <main id="main-content" tabIndex={-1} className={`min-h-0 flex-1 overflow-hidden outline-none ${isReader ? "" : "app-main"}`}>
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Spinner size={24} />
              </div>
            }
          >
          <Routes>
            <Route path="/" element={<GalleryListPage key={locationKey} mode="home" />} />
            <Route path="/popular" element={<GalleryListPage key={locationKey} mode="popular" />} />
            <Route path="/watched" element={<GalleryListPage key={locationKey} mode="watched" />} />
            <Route path="/toplist" element={<GalleryListPage key={locationKey} mode="toplist" />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/downloads" element={<DownloadsPage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/gallery/:gid/:token" element={<GalleryDetailPage />} />
            <Route path="/read/:gid/:token" element={<ReaderPage />} />
            <Route path="*" element={<GalleryListPage key="home" mode="home" />} />
          </Routes>
          </Suspense>
        </main>
      </div>
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        <ContextMenu />
        <ToastViewport />
        <LockScreen />
      </div>
    </I18nProvider>
  );
}
