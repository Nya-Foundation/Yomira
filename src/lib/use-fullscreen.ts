import { useCallback, useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "./api";

/**
 * Desktop builds ask the window for fullscreen. Everywhere else the document
 * is put in fullscreen, which only some webviews allow.
 */
const usesWindow = () => isTauri() && !/Android/i.test(navigator.userAgent);

// Async, so that a webview with no window to ask rejects instead of throwing.
const readFullscreen = async () =>
  usesWindow() ? getCurrentWindow().isFullscreen() : document.fullscreenElement !== null;

async function writeFullscreen(on: boolean) {
  if (usesWindow()) await getCurrentWindow().setFullscreen(on);
  else if (on) await document.documentElement.requestFullscreen();
  else if (document.fullscreenElement) await document.exitFullscreen();
}

/** Fullscreen for as long as the calling component is mounted; leaving it exits. */
export function useFullscreen() {
  const supported = usesWindow() || document.fullscreenEnabled === true;
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!supported) return;
    // The window manager can enter or leave fullscreen without the app asking.
    const sync = () => void readFullscreen().then(setActive, () => {});
    sync();
    window.addEventListener("resize", sync);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      document.removeEventListener("fullscreenchange", sync);
      void readFullscreen()
        .then((on) => (on ? writeFullscreen(false) : undefined))
        .catch(() => {});
    };
  }, [supported]);

  const toggle = useCallback(async () => {
    try {
      const next = !(await readFullscreen());
      await writeFullscreen(next);
      setActive(next);
    } catch {
      /* refused by the platform: the state simply does not change */
    }
  }, []);

  return { supported, active, toggle };
}
