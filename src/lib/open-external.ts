import { openUrl } from "@tauri-apps/plugin-opener";
import { android } from "./android";

/** Opens a link in the system browser. */
export async function openExternal(link: string) {
  const app = android();
  try {
    if (app) app.browse(link);
    else await openUrl(link);
  } catch {
    window.open(link, "_blank", "noopener");
  }
}
