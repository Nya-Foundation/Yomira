
/**
 * A setting. On a phone the control sits under its help text, which otherwise
 * wraps into a narrow column; `inline` keeps a small control, such as a
 * switch, beside the label.
 */
export function Row({ label, hint, inline = false, children }: {
  label: string;
  hint?: string;
  inline?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={inline
      ? "flex items-center justify-between gap-6 py-4"
      : "flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"}>
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium">{label}</p>
        {hint && <p className="mt-0.5 text-small leading-5 text-faint-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
