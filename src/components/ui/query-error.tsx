import type { ReactNode } from "react";
import { errorCopy, siteMessage } from "../../lib/api/errors";
import { useT } from "../../lib/i18n";
import { GhostLink } from "./button";
import { ErrorState } from "./error-state";

/** A failed request in the site's own words where it has any, and the way out of it. */
export function QueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useT();
  const { desc, action } = errorCopy(error);
  const ways: Record<"offline" | "signin", ReactNode> = {
    offline: <GhostLink to="/downloads">{t("nav.downloads")}</GhostLink>,
    signin: <GhostLink to="/signin">{t("common.signIn")}</GhostLink>,
  };
  return <ErrorState description={siteMessage(error) ?? t(desc)} onRetry={onRetry} action={action && ways[action]} />;
}
