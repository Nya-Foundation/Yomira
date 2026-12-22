import { useQueryClient } from "@tanstack/react-query";
import { setFavorite } from "./api";
import { collectionName, useFavoriteCollections } from "./favorite-collections";
import { useT } from "./i18n";
import { editLists } from "./infinite-grid";
import type { GalleryDetail, GalleryRef } from "./types";
import { useToastedMutation } from "./use-toasted-mutation";

/** Files a gallery in a collection, or in none with slot -1, and shows it everywhere. */
export function useSetFavorite() {
  const t = useT();
  const queryClient = useQueryClient();
  const collections = useFavoriteCollections((s) => s.collections);
  return useToastedMutation({
    mutationFn: ({ gallery, slot }: { gallery: GalleryRef; slot: number }) =>
      setFavorite(gallery.gid, gallery.token, slot),
    successMessage: (_data, { slot }) => t(slot < 0 ? "detail.removedFav" : "detail.addedFav"),
    successDescription: (_data, { slot }) => (slot < 0 ? undefined : collectionName(collections, slot)),
    errorMessage: t("detail.favUpdateFailed"),
    invalidateKeys: [["favorites"]],
    onSuccess: (_data, { gallery: { gid, token }, slot }) => {
      queryClient.setQueryData<GalleryDetail>(["gallery-detail", gid, token], (old) => old && { ...old, favoriteSlot: slot });
      if (slot < 0) queryClient.removeQueries({ queryKey: ["favorite-note", gid] });
      void editLists(queryClient, (item) => (item.gid === gid ? { ...item, favoriteSlot: slot } : item));
    },
  });
}
