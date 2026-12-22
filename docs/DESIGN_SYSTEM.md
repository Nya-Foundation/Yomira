# Design system

Yomira is a content-first reading application: covers and pages carry the
color, and the interface stays quiet around them. Keep common actions visible
and reveal advanced controls on request. It is built from the project's own
React components, Tailwind and Lucide icons, with no component or animation
library.

## Color

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | `#0a0a0c` | `#fafafa` |
| Surface | `#141417` | `#ffffff` |
| Secondary surface | `#1b1b20` | `#f4f4f5` |
| Main text | `#f4f4f5` | `#18181b` |
| Supporting text | `#a1a1aa` | `#52525b` |
| Faint text | `#9696a0` | `#666670` |
| Accent | `#fb7185` | `#be123c` |
| Control border | `#71717a` | `#8a8a91` |

Use the semantic colors defined in `src/index.css`, never a page-specific
gray. Rose marks selection and the primary action. Success, warning and error
colors keep their status meaning. Category colors identify a category and must
not compete with the covers.

## Type and spacing

- The typeface is the system sans-serif: no font request, and consistent Latin
  and CJK rendering.
- The root size is 14px. The scale is caption 12, small 13, base 14, emphasis
  16, title 20, heading 24 and display 30, each with its own line height.
  Caption is for metadata, timestamps and badges; small is for secondary
  controls. Do not mix the two inside one component.
- Monospace is for technical values such as paths, hosts and cookies. Counts
  and ratings use tabular numerals in the text face.
- Sizes are in rem so the display-scale setting applies. Do not hard-code
  pixel font sizes.
- The spacing step is 4px (`--spacing` in `src/index.css`). Tailwind's default
  quarter-rem would be 3.5px at this root and put borders, icons and text on
  half pixels. Grid covers are sized to whole pixels for the same reason.
- `cn()` registers the custom type names with tailwind-merge. Keep that list
  in step with the theme, or a font-size class is mistaken for a text color.

## Shape and icons

- Controls have an 8px radius, covers and panels 10px, chips full rounding.
- Prefer space and a single separator over nested bordered cards.
- Covers keep a 3:4 slot in browsing, with metadata beneath the image.
- Icons are Lucide at one stroke weight, set once in `src/main.tsx`, in four
  sizes: 12 inside chips, 16 in buttons and inline, 20 in navigation and
  headers, 24 in empty states.
- Anything repeated in every gallery card is drawn with CSS, not as an inline
  icon: the rating is two tiled backgrounds (`.rating-hearts`).

## Selection

There are three selection styles.

- A pick-one control (tabs, sort order, view mode) is a neutral segmented
  group built from `SEGMENTED` and `segmentClass` in
  `src/components/ui/tabs.tsx`.
- An active filter, an active mode (selecting downloads) and a state (a
  favorited gallery) carry the rose tint, as does the current location.
- Solid rose is the primary action only.

## Layout

- **1280px and wider:** a labeled sidebar, with account and settings at the
  bottom.
- **768–1279px:** an icon rail with accessible names and hover titles.
- **Below 768px:** a bottom bar with Home, Favorites, History, Downloads and
  More. More holds every other destination. The bar never scrolls horizontally.
  Home, Popular, Watched and Toplist are tabs in the header instead of a title.
- On a phone a list starts with covers: filters open in one sheet, and what
  stands above the grid scrolls away with it.
- The shell reserves the bottom bar and safe-area space once. Pages do not add
  their own bottom padding.
- Each page owns one bounded scroll area. List pages give the grid the
  remaining height.
- Search is full width on small screens and secondary tools wrap. Icon-only
  actions keep an accessible name.
- Grid columns follow the available width and the display scale, and rows are
  measured after rendering. Do not estimate row height from text.
- Empty, loading and error states keep the page's scroll and retry behavior.

## Interaction

- Use the shared Button, Input, Select, Menu, Sheet and Dialog components.
  Dialogs make the page behind them inert, keep focus inside and restore it on
  close.
- A menu opens beside its button and becomes a bottom sheet on a phone. What a
  right-click or a long press offers must also be reachable from a visible
  control: iOS sends no long press.
- Escape closes the current dialog. Global shortcuts do not act on the page
  under a dialog.
- Tabs support the arrow keys, Home and End.
- Reader controls stay visible until hidden, and a named button brings them
  back. Nothing depends on mouse movement.
- The reader's back action returns to the gallery page for online reading and
  to Downloads for offline reading.
- Destructive actions ask for confirmation, unless the message that reports
  them offers Undo. Filters and navigation do not.
- Touch targets must be at least 44px. Compact controls (chips, small buttons,
  segments) draw 36px tall on a touch screen and take the `tap-44` class, which
  extends the target to 44px invisibly. Two controls inside one chip get
  explicit sizes instead: extended targets would overlap. Tag pills stay
  denser, since a gallery lists dozens.
- A press dims the control immediately.
- A control that appears on hover (a delete button on a chip or row) is always
  shown on a touch screen.
- A tooltip is not laid out until it shows, so it cannot widen the page.
- Transitions run 150–180ms and honor `prefers-reduced-motion`. Movement
  animates transform and opacity only; color may transition on controls. Covers do not animate on hover or scroll. A cover
  that took noticeably long to load fades in once; one that arrives at once
  just appears, and a placeholder does not pulse.
- A loading state occupies the boxes of what replaces it. Skeletons use the
  real layout's classes, and content being replaced (a preview page, a reader
  page) stays in place until its successor arrives.

## Checks for a visual change

Check both themes, a narrow viewport, keyboard focus, touch targets, and the
loading, empty and error states. Add English and Chinese strings together. The
project has not had a full accessibility audit; that work is on the
[roadmap](ROADMAP.md).
