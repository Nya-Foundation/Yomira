import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "./api";

/**
 * Desktop builds ask the window for fullscreen. Everywhere else the document
 * is put in fullscreen, which only some webviews allow.
 */
export const hasWindowFullscreen = () => isTauri() && !/Android/i.test(navigator.userAgent);

const CHANGED = "yomira:fullscreen";

// Async, so that a webview with no window to ask rejects instead of throwing.
const readFullscreen = async () =>
  hasWindowFullscreen() ? getCurrentWindow().isFullscreen() : document.fullscreenElement !== null;

async function writeFullscreen(on: boolean) {
  if (hasWindowFullscreen()) await getCurrentWindow().setFullscreen(on);
  else if (on) await document.documentElement.requestFullscreen();
  else if (document.fullscreenElement) await document.exitFullscreen();
  window.dispatchEvent(new Event(CHANGED));
}

/** Flip fullscreen and report the new state; unchanged when the platform refuses. */
export async function toggleFullscreen(): Promise<boolean | null> {
  try {
    const next = !(await readFullscreen());
    await writeFullscreen(next);
    return next;
  } catch {
    return null;
  }
}

/**
 * Fullscreen state, and a toggle for the calling component. Fullscreen that
 * the component turned on ends when it unmounts; fullscreen entered any other
 * way, such as F11, is left alone.
 */
export function useFullscreen() {
  const supported = hasWindowFullscreen() || document.fullscreenEnabled === true;
  const [active, setActive] = useState(false);
  const owned = useRef(false);

  useEffect(() => {
    if (!supported) return;
    // The window manager can enter or leave fullscreen without the app asking.
    const sync = () => void readFullscreen().then(setActive, () => {});
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener(CHANGED, sync);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener(CHANGED, sync);
      document.removeEventListener("fullscreenchange", sync);
      if (!owned.current) return;
      void readFullscreen()
        .then((on) => (on ? writeFullscreen(false) : undefined))
        .catch(() => {});
    };
  }, [supported]);

  const toggle = useCallback(async () => {
    const next = await toggleFullscreen();
    if (next !== null) owned.current = next;
  }, []);

  return { supported, active, toggle };
}
