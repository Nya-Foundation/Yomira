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
 */
export function CachedImage({
  url,
  alt = "",
  className,
  style,
  loading = "lazy",
  referrerPolicy,
}: {
  url: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: "lazy" | "eager";
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>["referrerPolicy"];
}) {
  const t = useT();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);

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
        className={cn("flex items-center justify-center bg-surface-2", className)}
        style={style}
      >
        <button
          onClick={() => {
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
      onLoad={() => {
        fade.current =
          pendingSince.current !== null && performance.now() - pendingSince.current > FADE_AFTER_MS;
        setShown(key);
      }}
      onError={() => setFailed(key)}
      className={cn(
        shown === key ? fade.current && "animate-[fade-in_160ms_ease-out]" : "bg-surface-2",
        className,
      )}
      style={style}
    />
  );
}
