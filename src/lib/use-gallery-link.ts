import { useQuery } from "@tanstack/react-query";
import { toast } from "../stores/toast";
import { getNetworkConfig } from "./api";
import { copyText } from "./clipboard";
import { galleryUrl } from "./gallery-link";
import { useT } from "./i18n";
import type { GalleryRef } from "./types";

/** A gallery's address on the site the app is set to, and copying it. */
export function useGalleryLink() {
  const t = useT();
  const site = useQuery({ queryKey: ["network-config"], queryFn: getNetworkConfig }).data?.site;
  const urlOf = (gallery: GalleryRef) => galleryUrl(gallery, site);
  const copyLink = async (gallery: GalleryRef) => {
    if (await copyText(urlOf(gallery))) toast.success(t("link.copied"));
    else toast.error(t("common.copyFailed"));
  };
  return { urlOf, copyLink };
}
