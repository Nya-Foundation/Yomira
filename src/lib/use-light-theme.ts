import { SYSTEM_LIGHT, useSettings } from "./settings";
import { useMediaQuery } from "./use-media-query";

/** Whether the light palette is showing, by choice or because the system asks for it. */
export function useLightTheme(): boolean {
  const theme = useSettings((s) => s.settings.theme);
  const systemLight = useMediaQuery(SYSTEM_LIGHT);
  return theme === "system" ? systemLight : theme === "light";
}
