# Deye Energy 0.8.3.07

Release date: 2026-12-23  
Card resource revision: `v=0.8.3.07`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Refines the Forecast card's hourly heatmap and bottom summary. On the current
day, elapsed hours in the 7×24 "Hourly kWh by day" heatmap are greyed out and
show actual recorded kWh (from recorder hourly statistics) instead of forecast
values, with the hover tooltip compacted and showing recorded actual temperature
for past hours. The per-device "Yest." chips below the heatmap are replaced with
summary pills for 7-day forecasted usage, mean temperature, lowest temperature
and highest temperature. The resource revision is swept to 0.8.3.07 so browsers
reload the updated module.

## Changed

- **Today's elapsed hours show actuals:** for the current day row in the hourly
  kWh heatmap, fully elapsed hours (`hour < current hour`) are greyed out and
  display actual recorded kWh from recorder hourly statistics; the in-progress
  current hour and future hours remain forecast (blue) cells. If no actual is
  available for an elapsed hour, the forecast value is shown as a safe fallback.
- **Compacted hover tooltip:** the hour-cell hover now uses 2 rows — the header
  shows the day + hour range (e.g. `Wed 12/23  05:00–06:00`) and the second row
  shows `Actual`/`Forecast` with the kWh value (the redundant kWh was removed
  from the header and the separate time row removed).
- **Actual temperature on past hours:** for elapsed past hours the tooltip shows
  the recorded actual hourly temperature (labelled `Actual temp`) when
  available, falling back to the forecast temperature; future/current hours show
  the forecast `Temperature`.
- **Bottom summary pills:** replaced the per-device "Yest." legend chips below
  the heatmap with four summary pills — **Forecasted usage** (next 7 days),
  **Mean temp** (7-day average), **Lowest temp** and **Highest temp** (forecast
  range).
- **Backend:** `today_detail` now includes `hourly_actual` (per-hour actual kWh
  for today) and `hourly_actual_temp` (per-hour recorded mean temperature for
  today), sourced from recorder hourly statistics; wiring is backward-compatible.
- Bumped the Deye Energy integration/card resource version to **0.8.3.07**.
- Updated `README.md`, `FUNCTIONALITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`
  and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** (or reload the Deye Energy integration) after
  installing/syncing this version so the backend publishes `today_detail.hourly_actual`
  / `hourly_actual_temp` and the new resource revision is registered.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.07`).

## Notes

- `CHANGELOG.md` remains the full release history.
