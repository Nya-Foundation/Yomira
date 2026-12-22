import { openUrl } from "@tauri-apps/plugin-opener";

/** Opens a link in the system browser. */
export async function openExternal(link: string) {
  try {
    await openUrl(link);
  } catch {
    window.open(link, "_blank", "noopener");
  }
}
