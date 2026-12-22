import { expect, test } from "bun:test";
import { galleryUrl, parseGalleryLink } from "../src/lib/gallery-link";

test("a gallery link is found in whatever text carries it", () => {
  const gallery = { gid: 123456, token: "0a1b2c3d4e" };
  for (const text of [
    "https://e-hentai.org/g/123456/0a1b2c3d4e/",
    "http://exhentai.org/g/123456/0a1b2c3d4e?p=2",
    "e-hentai.org/mpv/123456/0a1b2c3d4e/#page5",
    "  A title someone shared\nhttps://exhentai.org/g/123456/0a1b2c3d4e/ ",
    "标题：https://e-hentai.org/g/123456/0a1b2c3d4e/",
    "A title (https://e-hentai.org/g/123456/0a1b2c3d4e/)",
  ]) expect(parseGalleryLink(text)).toEqual(gallery);
  expect(parseGalleryLink(galleryUrl(gallery, "ex"))).toEqual(gallery);
});

test("other links and searches are left alone", () => {
  for (const text of [
    "",
    "artist:someone garden",
    "https://e-hentai.org/s/0a1b2c3d4e/123456-1",
    "https://e-hentai.org/tag/language:english",
    "https://e-hentai.org/g/123456/0a1b2c3d4",
    "https://example.org/?to=https://e-hentai.org/g/123456/0a1b2c3d4e/",
    "https://not-e-hentai.org/g/123456/0a1b2c3d4e/",
  ]) expect(parseGalleryLink(text)).toBeNull();
});
