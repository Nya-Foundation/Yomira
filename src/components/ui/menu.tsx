import { Check } from "lucide-react";
import { createContext, useContext, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button, type ButtonProps } from "./button";
import { Modal } from "./modal";

export type MenuAnchor = Pick<DOMRect, "left" | "top" | "bottom">;

const CloseMenu = createContext<() => void>(() => {});

/** Opens on whichever side of the anchor has more room. */
function placement({ left, top, bottom }: MenuAnchor): CSSProperties {
  const below = top + bottom < window.innerHeight;
  return {
    "--menu-left": `${left}px`,
    [below ? "--menu-top" : "--menu-bottom"]: `${below ? bottom + 4 : window.innerHeight - top + 4}px`,
  } as CSSProperties;
}

function onArrowKey(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role^=menuitem]:not(:disabled)")];
  const step = event.key === "ArrowDown" ? 1 : -1;
  items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
}

/** Open while it has an anchor. */
export function Menu({ anchor, onClose, label, children }: {
  anchor: MenuAnchor | null;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <Modal
      open={anchor !== null}
      onOpenChange={onClose}
      label={label}
      className="app-menu rounded-t-xl border border-border bg-elevated shadow-xl shadow-black/40 sm:rounded-lg"
      style={anchor ? placement(anchor) : undefined}
    >
      <CloseMenu.Provider value={onClose}>
        <div role="menu" aria-label={label} onKeyDown={onArrowKey}>{children}</div>
      </CloseMenu.Provider>
    </Modal>
  );
}

/** Names what the menu acts on, since the thing itself may be covered. */
export function MenuTitle({ children }: { children: ReactNode }) {
  return <p className="truncate px-3 pb-1.5 pt-1 text-caption text-faint-foreground">{children}</p>;
}

export function MenuItem({ icon, checked, danger, keepOpen, autoFocus, onSelect, children }: {
  icon?: ReactNode;
  /** Set on every item of a one-of-many choice. */
  checked?: boolean;
  danger?: boolean;
  keepOpen?: boolean;
  /** For the first item of a menu that replaces another, which took the focus with it. */
  autoFocus?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  const close = useContext(CloseMenu);
  return (
    <button
      type="button"
      autoFocus={autoFocus}
      role={checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={checked}
      onClick={() => {
        if (!keepOpen) close();
        onSelect();
      }}
      className={cn(
        "flex min-h-9 w-full pointer-coarse:min-h-11 items-center gap-3 rounded-md px-3 text-left text-base transition-colors duration-150 hover:bg-surface-2",
        danger ? "text-danger" : checked ? "text-accent" : "text-foreground",
      )}
    >
      {icon && <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {checked && <Check size={16} aria-hidden className="shrink-0" />}
    </button>
  );
}

/** A button and the menu it opens. */
export function MenuButton({ label, menu, ...button }: ButtonProps & { label: string; menu: ReactNode }) {
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  return (
    <>
      <Button
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
        {...button}
      />
      <Menu anchor={anchor} onClose={() => setAnchor(null)} label={label}>{menu}</Menu>
    </>
  );
}
