import { create } from "zustand";

export type ToastKind = "success" | "error" | "info";

export interface ToastAction {
  label: string;
  onSelect: () => void;
}

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
  action?: ToastAction;
}

const LIFETIME = 4200;
/** Longer, since the action is gone with the toast. */
const LIFETIME_WITH_ACTION = 8000;

export const toastLifetime = (toast: Pick<Toast, "action">) => (toast.action ? LIFETIME_WITH_ACTION : LIFETIME);

interface ToastState {
  toasts: Toast[];
  push: (kind: ToastKind, title: string, description?: string, action?: ToastAction) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (kind, title, description, action) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, title, description, action }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, toastLifetime({ action }));
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (title: string, description?: string, action?: ToastAction) =>
    useToasts.getState().push("success", title, description, action),
  error: (title: string, description?: string) =>
    useToasts.getState().push("error", title, description),
  info: (title: string, description?: string) =>
    useToasts.getState().push("info", title, description),
};
