import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "../stores/toast";
import { useAppLock } from "./app-lock";
import { galleryPath, parseGalleryLink } from "./gallery-link";
import { useT } from "./i18n";

/** What MainActivity.kt offers the page. Absent everywhere but in the Android app. */
interface YomiraAndroid {
  share(url: string, title: string): void;
  /** Opens a link in a browser, even one this app would otherwise claim. */
  browse(url: string): void;
  /** The link or text the app was opened with, once. */
  takeLink(): string | null;
  hideInRecents(hide: boolean): void;
}

declare global {
  interface Window {
    YomiraAndroid?: YomiraAndroid;
  }
}

export const android = () => window.YomiraAndroid;

/** Follows gallery links opened with or shared to the app, and hides a PIN-locked app in the recent-apps list. */
export function useAndroid() {
  const t = useT();
  const navigate = useNavigate();
  const hidden = useAppLock((s) => s.length > 0);

  useEffect(() => {
    android()?.hideInRecents(hidden);
  }, [hidden]);

  useEffect(() => {
    const open = () => {
      const text = android()?.takeLink();
      if (!text) return;
      const gallery = parseGalleryLink(text);
      if (!gallery) {
        toast.error(t("link.none"));
        return;
      }
      for (const dialog of document.querySelectorAll("dialog[open]")) {
        dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      }
      navigate(galleryPath(gallery));
    };
    open();
    window.addEventListener("yomira:open", open);
    return () => window.removeEventListener("yomira:open", open);
  }, [navigate, t]);
}
