import type { MouseEvent } from "react";
import { create } from "zustand";
import type { MenuAnchor } from "../components/ui/menu";
import type { GalleryInfo } from "../lib/types";

export type ContextTarget =
  | { kind: "gallery"; gallery: GalleryInfo }
  | { kind: "tag"; namespace: string; name: string };

interface ContextMenuState {
  target: ContextTarget | null;
  anchor: MenuAnchor | null;
  close: () => void;
}

export const useContextMenu = create<ContextMenuState>((set) => ({
  target: null,
  anchor: null,
  close: () => set({ anchor: null }),
}));

/** For `onContextMenu`: a right-click, or a long press on Android. */
export function openContextMenu(event: MouseEvent, target: ContextTarget) {
  event.preventDefault();
  useContextMenu.setState({
    target,
    anchor: { left: event.clientX, top: event.clientY, bottom: event.clientY },
  });
}
