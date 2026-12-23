# Deye Energy 0.8.3.05

Release date: 2026-12-23  
Card resource revision: `v=0.8.3.05`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Readability pass for the 7×24 hourly kWh heatmap: intensity-aware cell text,
slightly larger cell font, muted zero markers, and sticky Day/Total columns so
the row labels stay visible while scrolling the 24-hour grid horizontally. The
heatmap recolour, hover tooltip, temperature curve and layout from 0.8.3.02–
0.8.3.04 are unchanged. The resource revision is swept to 0.8.3.05 so browsers
reload the updated module instead of a cached copy.

## Changed

- **Intensity-aware heatmap text:** hour cells at ≥ 55% of the weekly peak get
  dark navy text (`#07202c`) on the bright blue fill for contrast; darker cells
  keep light text; zero/missing cells show a muted grey `·` instead of bright
  white.
- **Larger cell font:** hour-cell text grows from 8px to 9px.
- **Sticky Day and Total columns:** both columns (and the "Day"/"Total" header
  corners) stay pinned to the left edge when the 24-hour grid scrolls
  horizontally, with opaque backgrounds so scrolled cells don't show through.
- **Softened Total box:** the daily Total border drops from .45 to .3 opacity
  and its background becomes opaque (`#221a0e`) for the sticky stack.
- Bumped the Deye Energy integration/card resource version to **0.8.3.05**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes, including the new resource revision).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.05`).

## Notes

- `CHANGELOG.md` remains the full release history.