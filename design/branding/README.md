# Branding

The mark is a folded Y: two facing pages with a central opening and a short
spine, in flat fills that stay legible at icon sizes.

`yomira.svg` is the editable master. The tile is charcoal `#0a0a0c` and the
mark is rose `#fb7185`. Keep the central opening clear at small sizes.

## Regenerating icons

Run `bun run gen:icons` from the project root after changing the master, then
commit the results. Package builds run it automatically. It generates:

- Desktop PNG, ICO and ICNS files in `src-tauri/icons`.
- Android legacy, adaptive and monochrome launcher resources.
- iOS icons, which are not tracked.
- `public/yomira.svg` for the sidebar and favicon, `public/yomira.png` as its
  PNG fallback, and `public/yomira-mark.svg` as the transparent mark.

## Android launcher

The foreground layer is scaled to leave room for launcher masks, over a
separate solid charcoal background. The monochrome layer is a plain white
silhouette that launchers recolor; do not bake a rounded tile into it. The
manifest declares square and round launcher resources, both using the adaptive
layers on Android 8 and later.

The Windows installer and uninstaller icons are configured separately from the
application's ICO file.
