# Catalog Page Overrides

> Overrides `MASTER.md` for the dense catalog / organize / audit tool UI.

## Pattern

Not a landing page. Keep **dense instrument panel** IA:
header → search + kind tabs + filters popover → list/detail.

## Catalog UX

- Kind tabs show `summary.byKind` counts
- Secondary filters (duplicates, missing RU, tag) live in Filters popover
- Detail uses tabs: Description / Prompt / Tags / Sources
- Empty filtered list shows clear-filters CTA

## Typography override

- Keep **IBM Plex Sans Variable** + **IBM Plex Mono** (Cyrillic required).
- Do **not** switch to Inter (no reliable Cyrillic in our stack choice).

## Density

- 8px spacing rhythm
- Compact tables and list rows
- Segmented controls for view + kind filters

## Icons

- Phosphor outline, weight regular, size 16–18 in buttons, 20 in empty states
- Never emoji as icons
