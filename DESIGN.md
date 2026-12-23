# Design system: RDC Digitization Review

Written from the source, so it describes what the app does today. Change the code and this file together.

## Character

A quiet internal work tool. Data comes first: dense tables, plain labels, one brand colour, colour used
only to carry meaning. Nothing moves unless something changed.

## Colour

### Brand

| Role | Value | Use |
|---|---|---|
| Logo green | `#00B51A` (`--brand`) | Logo, charts, underline, scrollbars, glows. Never text, never behind small white text (2.75:1). |
| Brand text green | `#047d16` (`colorPrimary`) | Buttons, links, selected menu item, tabs, focus. 5.3:1 with white. |
| Deep green | `#048a17` (`--brand-deep`) | Focus outlines, button depth. |
| Tint | `#e6f7e8` / hover `#d3f0d6` | Selected and hover backgrounds. |

With the Christmas switch on, `--brand` and `colorPrimary` become `#126049` (`christmas.css`, `App.jsx`).

### Text on white

| Role | Value |
|---|---|
| Body | Ant Design default |
| Secondary | `rgba(0,0,0,0.68)` |
| Description, tertiary | `rgba(0,0,0,0.62)` / `0.6` |
| Placeholder | `rgba(0,0,0,0.56)` |
| Muted captions and chart axes | `#666`, `#6b7280` |

### Meaning

| Meaning | Text | Stat tile (white text) |
|---|---|---|
| Open | blue tag | `#0958d9` |
| In Progress | `#ad4e00` | `#ad4e00` |
| Pending | `#874d00` | `#7c6200` |
| On Hold | purple tag | `#722ed1` |
| Pending with User | magenta tag | `#c41d7f` |
| Closed / success | `#237804` | `#08795a` |
| Overdue / error | `#cf1322` | `#cf1322` |

Waiting time (`utils/ageColor.js`): green up to 14 days, amber over 14, orange over 30, red over 60,
grey once closed. The number is always shown, so colour is never the only signal.

Priority (`components/PriorityBadge.jsx`): 1 orange `#fa8c16` with dark digit, 2 yellow `#fadb14` with dark
digit, 3 blue `#0f65e0` with white digit. Always a solid number circle, so it is not mistaken for a status tag.

## Type

`Aptos, "Segoe UI Variable", "Segoe UI", system-ui`. Table text 13px, captions 12px, chart labels 10-11px.
One `h1` per screen (the header title, 15px/600). Section titles are card titles.

## Shape, spacing, depth

- Radius 10 (theme), 8 for brand buttons and the sidebar toggle.
- Control height 36, large 42, brand buttons 40.
- Grid gaps 10-16px. Depth is a soft shadow (`.shadow-soft`); no heavy borders.

## Components

- **Buttons**: `components/ui/BrandButton.jsx` (primary, ghost). Destructive actions use `HoldButton`, not a confirm popup.
- **Tables**: searchable and sortable through `utils/tableTools.js` and `TableSearch`. Lists of events open newest first.
- **A value that opens history**: a `<button class="cell-trigger">`, dotted underline, `aria-expanded`, and an
  `aria-label` saying what it shows.
- **A row that opens something**: `onRow={row => openableRow(() => ...)}`.
- **Charts**: hover tooltip, and a click or Enter opens the SRs behind a number.

## Motion

CSS and SVG only. Entry motion (`.page-enter`, `.bar-grow`) and feedback for an action. No page-exit motion,
no looping decoration outside the seasonal switch. Respect `prefers-reduced-motion`; the hold and undo bars
still move because they show time left.

## Accessibility rules

1. Text is at least 4.5:1 against its background, in both themes.
2. Anything clickable is a `button` or link, or has `tabIndex`, a role and Enter/Space handling.
3. Icon-only buttons, switches, and placeholder-only inputs and selects have an `aria-label`.
4. A visible focus outline; never removed without a replacement.
5. Skip link first, `nav` labelled "Main", `main#main-content`, one `h1`, and the tab title names the screen.
6. No sideways page scroll at 375px (wide tables scroll inside themselves).

Ant Design preset tag and text colours are too pale for rule 1; the overrides are at the end of `index.css`.
