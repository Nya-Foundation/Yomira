import type { CSSProperties, ReactNode } from "react";
import { Modal, ModalHeader } from "./modal";

export function Sheet({ open, onOpenChange, title, children, footer, width = 380 }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  /** Stays in view below the scrolling content: the actions that commit the sheet. */
  footer?: ReactNode;
  width?: number;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} label={typeof title === "string" ? title : undefined}
      className="app-sheet border-l border-border bg-surface">
      <div className="flex h-full w-screen flex-col sm:w-[var(--sheet-width)]" style={{ "--sheet-width": `${width}px` } as CSSProperties}>
        <ModalHeader
          title={title}
          onClose={() => onOpenChange(false)}
          className="shrink-0 border-b border-border px-5 py-3"
        />
        <div className={`min-h-0 flex-1 overflow-y-auto p-5 ${footer ? "" : "pb-[max(1.25rem,env(safe-area-inset-bottom))]"}`}>{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </Modal>
  );
}
