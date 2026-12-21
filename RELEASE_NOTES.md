# Deye Energy 0.8.3.02

Release date: 2026-12-21  
Card resource revision: `v=0.8.3.02`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast card release: the chart now plots the OpenMeteo hourly temperature
curve for each of the seven days, and a new 7×24 grid exposes the hourly kWh
forecast with per-hour temperature on hover. The resource revision is swept to
0.8.3.02 so browsers reload the updated module instead of a cached copy.

## Added

- **Hourly temperature polyline:** one amber curve per forecast day, drawn across
  that day's chart slot from the 24 OpenMeteo hourly temperatures. Missing hours
  (for example already-elapsed hours today) break the line instead of being
  invented. Daily mean markers remain as a reference.
- **Hourly kWh heatmap:** a 7×24 grid below the chart, colour-scaled by kWh with
  a kWh and °C tooltip per cell. Today's row is outlined.
- **Hourly hover detail:** the crosshair labels the hovered hour's temperature;
  the tooltip includes the day's hourly temperature range.

## Changed

- Bumped the Deye Energy integration/card resource version to **0.8.3.02**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md`.
- The forecast chart's accessible label now names the hourly temperature curve.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes, including the new resource revision).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.02`).

## Notes

- `CHANGELOG.md` remains the full release history.
