import { Link } from "react-router-dom";
import type { TagGroup } from "../../lib/types";
import { useBadgeColors } from "../../lib/categories";
import { namespaceLabel, useT } from "../../lib/i18n";
import { searchPath, tagSearch } from "../../lib/search-tokens";
import { openContextMenu } from "../../stores/context-menu";

/**
 * Tag list grouped by namespace, one pill per tag. Pills link back to the
 * gallery list filtered by `namespace:tag`; when a translation exists (zh-CN
 * with the tag DB available) the pill shows it and keeps the raw tag as a
 * hover title.
 */
export function TagSection({
  tags,
  translated,
}: {
  tags: TagGroup[];
  translated: (namespace: string, name: string) => string | null;
}) {
  const t = useT();
  const badge = useBadgeColors();
  return (
    <section aria-label={t("detail.tags")} className="pt-4">
      <h3 className="mb-3 text-emphasis font-semibold tracking-tight">{t("detail.tags")}</h3>
      {tags.length === 0 ? (
        <p className="text-small text-faint-foreground">{t("detail.noTags")}</p>
      ) : (
        <div className="space-y-2.5 pointer-coarse:space-y-3.5">
          {tags.map((group) => (
            <div key={group.namespace} className="flex items-baseline gap-1.5">
              <span className="flex w-28 shrink-0 items-center gap-1.5 text-caption font-medium uppercase tracking-wide text-faint-foreground">
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: badge.namespace(group.namespace) }}
                />
                {namespaceLabel(group.namespace)}
              </span>
              <div className="flex min-w-0 flex-wrap gap-1.5">
              {group.tags.map((tag) => {
                const text = translated(group.namespace, tag);
                return (
                  <Link
                    key={tag}
                    to={searchPath(tagSearch(group.namespace, tag))}
                    onContextMenu={(event) => openContextMenu(event, { kind: "tag", namespace: group.namespace, name: tag })}
                    title={text ? tag : undefined}
                    className="tap-44 inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-small text-muted-foreground transition-colors duration-150 hover:border-accent/40 hover:text-accent pointer-coarse:py-1.5"
                  >
                    {text ?? tag}
                  </Link>
                );
              })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
