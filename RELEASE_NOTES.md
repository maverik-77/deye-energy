# Deye Energy 0.8.3.04

Release date: 2026-12-23  
Card resource revision: `v=0.8.3.04`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast card polish release for the 7×24 hourly kWh heatmap: a brighter
recolour with a prominent blue header row, highlighted Day column and amber
daily Total, plus a styled hover tooltip on the hour cells replacing the plain
browser tooltips. The hourly temperature curve, heatmap layout and daily-total
column from 0.8.3.02/0.8.3.03 are unchanged. The resource revision is swept to
0.8.3.04 so browsers reload the updated module instead of a cached copy.

## Changed

- **Heatmap recolour:** the day/time header row is now a translucent blue band
  with pure-white text, the Day column is bold light blue (`#eef7ff`), and the
  daily Total column is amber (`#ffd166`) on a soft amber background.
- **Hour-cell hover tooltip:** hour cells no longer use the native `title`
  tooltip. Hovering one shows a styled tooltip matching the main chart's —
  day and date, hour range (e.g. "14:00–15:00"), forecast kWh for that hour
  ("no forecast" when missing), and the hourly temperature. The tooltip is
  edge-clamped within the heatmap so it never overflows. Day and Total cells
  keep their native tooltips.
- Bumped the Deye Energy integration/card resource version to **0.8.3.04**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md`.
- Forecast card tests now count their checks dynamically and cover the new
  heatmap hover behaviour (161 checks).

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes, including the new resource revision).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.04`).

## Notes

- `CHANGELOG.md` remains the full release history.