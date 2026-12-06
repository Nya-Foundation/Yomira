import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { signOut } from "./api";
import { useT } from "./i18n";
import { toast } from "../stores/toast";

/** Signs out, drops everything fetched for the account and shows the sign-in page. */
export function useSignOut() {
  const t = useT();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.clear();
      toast.info(t("settings.general.signedOut"));
      void navigate("/signin");
    },
  });
}
