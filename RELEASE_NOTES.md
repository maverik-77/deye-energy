# Deye Energy 0.8.2.8

Release date: 2026-12-18  
Card resource revision: `v=0.8.2.8`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

This release polishes the 7-day Forecast chart and makes hover interaction cheaper.
It also finishes the Weather slope tab work from 0.8.2.6/0.8.2.7 by moving that tab
to the end of the Inverter configuration tab strip and replacing the whole-card
rerender on graph hover with an in-place overlay. The previous release's Today
detail fix remains included.

## Changed

- **Forecast bars:** each day's stacked device segments now share one rounded clip
  with a subtle top highlight, instead of each segment being an independently
  rounded pill. Bars are slightly wider and numeric forecast-table headers are
  right-aligned.
- **Forecast line and axes:** the temperature line uses a thinner stroke (`1.3`),
  legend lines are thinner, and the X/Y axis and temperature-axis labels are smaller.
- **Weather slope tab:** moved after Graph config as the last top-level Inverter
  configuration tab. Graph axis labels are smaller and the history temperature
  sensor input is wider.
- **Weather slope hover:** hovering the graph now updates an in-place overlay
  instead of rerendering the whole card; leaving the graph clears the overlay.

## Performance

- **Forecast day profile:** hovering a chart day no longer rebuilds the 24-hour
  profile SVG on every pointer move. It is rebuilt only when the hovered day
  changes, and not while a day is pinned. The crosshair, tooltip and cursor still
  follow the pointer.

## Included from 0.8.2.7

- The 7-day forecast sensor exposes `today_detail` (plus `today`, `tomorrow` and
  `calc_mode`) so the Forecast card can show actual usage so far, remaining-day
  forecast and projected (blended) total, with the Today detail overlay.

## Tests / docs

- Forecast card tests for the rounded bar clip, reduced line width and axis fonts,
  and the no-rebuild-on-pointer-move behavior.
- Inverter configuration tests for the top-level tab order and the in-place slope
  hover overlay.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md` and `CHANGELOG.md`.
- Release notes now cover the current release only; the obsolete release-note
  file and its dedicated tests were removed.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python/custom-integration change).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load updated Lovelace resources (`?v=0.8.2.8`).

## Notes

- `CHANGELOG.md` remains the full release history.
