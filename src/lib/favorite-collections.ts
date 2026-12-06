import { create } from "zustand";
import type { FavoriteCollection } from "./types";

const KEY = "exviewer.favorite-collections";

function remembered(): FavoriteCollection[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? (stored as FavoriteCollection[]) : [];
  } catch {
    return [];
  }
}

/**
 * The account's collection names, as last seen on the favorites page. They
 * are remembered because the gallery page offers the collections too, and
 * must be able to name them before the favorites page has been opened.
 */
/** A collection's name, or the name the site gives one that was never renamed. */
export function collectionName(collections: FavoriteCollection[], slot: number): string {
  return collections[slot]?.name || `Favorites ${slot}`;
}

export const useFavoriteCollections = create<{
  collections: FavoriteCollection[];
  remember: (collections: FavoriteCollection[]) => void;
}>((set) => ({
  collections: remembered(),
  remember: (collections) => {
    if (collections.length === 0) return;
    set({ collections });
    try {
      localStorage.setItem(KEY, JSON.stringify(collections));
    } catch {
      /* storage unavailable: the names simply last until restart */
    }
  },
}));
