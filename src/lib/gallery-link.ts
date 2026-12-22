import type { GalleryRef } from "./types";

// A link inside another link's address belongs to that one.
const GALLERY_LINK = /(?:(?:^|[^\w\-.~/?#@!$&'*+,;=%])https?:\/\/|(?:^|\s))(?:g\.)?(?:e-|ex)hentai\.org\/(?:g|mpv)\/(\d+)\/([0-9a-f]{10})(?![0-9a-z])/i;

/** The gallery a pasted, shared or clicked link points at. */
export function parseGalleryLink(text: string): GalleryRef | null {
  const match = GALLERY_LINK.exec(text);
  return match && { gid: Number(match[1]), token: match[2] };
}

export function galleryPath({ gid, token }: GalleryRef): string {
  return `/gallery/${gid}/${token}`;
}

/** `site` is the network setting: "ex" for exhentai.org, anything else for e-hentai.org. */
export function galleryUrl({ gid, token }: GalleryRef, site?: string): string {
  return `https://${site === "ex" ? "exhentai.org" : "e-hentai.org"}/g/${gid}/${token}/`;
}
