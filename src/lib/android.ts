/** What MainActivity.kt offers the page. Absent everywhere but in the Android app. */
interface YomiraAndroid {
  share(url: string, title: string): void;
  /** The gallery link or text the app was opened with, once. */
  takeLink(): string | null;
  hideInRecents(hide: boolean): void;
}

declare global {
  interface Window {
    YomiraAndroid?: YomiraAndroid;
  }
}

export const android = () => window.YomiraAndroid;
