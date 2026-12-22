import { useQueryClient } from "@tanstack/react-query";
import { toast } from "../stores/toast";
import { blacklistCreate, blacklistDelete } from "./api";
import { useT } from "./i18n";
import { dropLists, editLists } from "./infinite-grid";
import { useToastedMutation } from "./use-toasted-mutation";

/** Hides an uploader's or a tag's galleries, with a way back from the toast. */
export function useBlock() {
  const t = useT();
  const queryClient = useQueryClient();
  const undo = useToastedMutation({
    mutationFn: blacklistDelete,
    errorMessage: t("block.undoFailed"),
    invalidateKeys: [["blacklist"]],
    onSuccess: () => dropLists(queryClient),
  });
  return useToastedMutation({
    mutationFn: ({ type, content }: { type: "uploader" | "tag"; content: string }) => blacklistCreate(type, content),
    errorMessage: t("settings.network.addFailed"),
    invalidateKeys: [["blacklist"]],
    onSuccess: ({ id }, { type, content }) => {
      // A list row does not say which tags it has, so only a fresh list can leave them out.
      if (type === "tag") dropLists(queryClient);
      else void editLists(queryClient, (gallery) => (gallery.uploader === content ? null : gallery));
      toast.success(t("block.done", { name: content }), t("block.doneDesc"), {
        label: t("common.undo"),
        onSelect: () => undo.mutate(id),
      });
    },
  });
}
