# Deye Energy 0.8.3.08

Release date: 2026-12-23  
Card resource revision: `v=0.8.3.08`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Refines the Forecast card's hourly heatmap: elapsed hours on today's row show
actual recorded kWh (greyed out) with a compact hover tooltip that also shows
recorded actual temperature for past hours, the bottom of the heatmap now shows
7 flat per-day pills (one per forecast day, each with usage/mean/low/high), and
the heatmap's left edge clipping is fixed. The resource revision is swept to
0.8.3.08 so browsers reload the updated module.

## Changed

- **Today's elapsed hours show actuals:** For the current day row in the hourly
  kWh heatmap, fully elapsed hours (`hour < current hour`) are greyed out and
  display actual recorded kWh from recorder hourly statistics; the in-progress
  current hour and future hours remain forecast (blue) cells. If no actual is
  available for an elapsed hour, the forecast value is shown as a safe fallback.
- **Compacted hover tooltip:** The hour-cell hover uses 2 rows — the header
  shows the day + hour range (e.g. `Wed 12/23  05:00–06:00`), and the second row
  shows `Actual`/`Forecast` with the kWh value.
- **Actual temperature on past hours:** For elapsed past hours, the tooltip shows
  the recorded actual hourly temperature (labelled `Actual temp`) when
  available, falling back to the forecast temperature; future/current hours show
  the forecast `Temperature`.
- **Per-day summary pills:** Below the heatmap, 7 flat per-day pills (one per
  forecast day) show **Usage**, **Mean**, **Low** and **High** for that day.
- **Heatmap left-edge fix:** Added padding to the heatmap scroll container so
  the left edge is not clipped.
- **Backend:** `today_detail` now includes `hourly_actual` (per-hour actual kWh
  for today) and `hourly_actual_temp` (per-hour recorded mean temperature for
  today), sourced from recorder hourly statistics; wiring is backward-compatible.
- Bumped the Deye Energy integration/card resource version to **0.8.3.08**.
- Updated `README.md`, `FUNCTIONALITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`,
  and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** (or reload the Deye Energy integration) after
  installing/syncing this version so the backend publishes `today_detail.hourly_actual`
  / `hourly_actual_temp` and the new resource revision is registered.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.08`).

## Notes

- `CHANGELOG.md` remains the full release history.
