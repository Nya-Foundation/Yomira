import { useCallback, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { imageSrc } from "../../lib/image-source";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";

/**
 * A placeholder stays still, and an image that had to be waited for fades in
 * once. One that arrives sooner than this, such as a cache hit, just appears:
 * fading every cover costs style and paint work on each scrolled row.
 */
const FADE_AFTER_MS = 120;

/**
 * Image served through the backend's loopback image server. The `src` is
 * derived from the remote URL with no IPC, so the browser keeps its own
 * lazy-loading and request priorities and the backend fetches on first
 * request. Failures offer a retry, which remounts the element; error
 * responses are sent `no-store`, so the request actually repeats.
 *
 * `crop` shows one cell of a sheet that several thumbnails share: the image is
 * scaled until `width` of its pixels span the parent, and shifted so the cell
 * starting at `x` is the part in view. The parent supplies the box: positioned,
 * clipping, and shaped like the cell.
 */
export function CachedImage({
  url,
  alt = "",
  className,
  style,
  loading = "lazy",
  referrerPolicy,
  crop,
}: {
  url: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: "lazy" | "eager";
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>["referrerPolicy"];
  crop?: { x: number; width: number };
}) {
  const t = useT();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [sheetWidth, setSheetWidth] = useState(0);

  const pendingSince = useRef<number | null>(null);
  const fade = useRef(false);
  const trackPending = useCallback((el: HTMLImageElement | null) => {
    if (el) pendingSince.current = el.complete ? null : performance.now();
  }, []);

  const src = imageSrc(url);
  const key = `${src ?? ""}#${attempt}`;

  if (src === null || failed === key) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn("flex items-center justify-center bg-surface-2", crop ? "absolute inset-0" : className)}
        style={style}
      >
        <button
          onClick={(event) => {
            // Retrying a thumbnail inside a link should keep the current page.
            event.preventDefault();
            event.stopPropagation();
            setFailed(null);
            setAttempt((n) => n + 1);
          }}
          aria-label={t("image.retryAria", { name: alt || t("image.fallback") })}
          title={t("image.retryTitle")}
          className="rounded-full p-1.5 text-faint-foreground transition-colors hover:bg-surface hover:text-foreground"
        >
          <RotateCw size={16} />
        </button>
      </div>
    );
  }

  return (
    <img
      key={key}
      ref={trackPending}
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      draggable={false}
      referrerPolicy={referrerPolicy}
      onLoad={(e) => {
        setSheetWidth(e.currentTarget.naturalWidth);
        fade.current =
          pendingSince.current !== null && performance.now() - pendingSince.current > FADE_AFTER_MS;
        setShown(key);
      }}
      onError={() => setFailed(key)}
      className={cn(
        shown === key ? fade.current && "animate-[fade-in_160ms_ease-out]" : "bg-surface-2",
        crop && "absolute top-0 max-w-none",
        crop && !sheetWidth && "opacity-0",
        className,
      )}
      style={
        // Until the sheet's width is known the image stays inside the box,
        // unseen: shifted out of it, a lazy image never starts loading.
        crop && sheetWidth
          ? {
              left: `${(-crop.x / crop.width) * 100}%`,
              width: `${(sheetWidth / crop.width) * 100}%`,
            }
          : crop
            ? { left: 0, width: "100%" }
            : style
      }
    />
  );
}
