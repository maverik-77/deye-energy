# Deye Energy 0.8.3.00

Release date: 2026-12-20  
Card resource revision: `v=0.8.3.00`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

This release corrects the 7-day forecast hourly distribution and Today's
remaining-day forecast, and fixes Forecast chart day click/hover hit areas.

## Fixed

- **Hourly distribution:** an item whose selected fit is not weather-sensitive
  now spreads the daily forecast evenly across the 24 hours (a learned
  time-of-use shape may still shape it). For weather-sensitive items, hours with
  no forecast temperature use the mean of the known-temperature weights instead
  of a flat `1.0`. Partial hourly temperature coverage can no longer inflate
  particular hours or change the daily total.
- **Today's remaining and re-forecasted total:** `forecast_remaining` is the sum
  of the remaining hours of the corrected hourly profile, with no intraday
  actual-vs-expected pace multiplier. The re-forecasted (`blended`) total is
  `actual_so_far + forecast_remaining`, per device and in total.
- **Forecast chart interaction:** day click/hover hit areas are rendered above
  the bars and labels with explicit pointer events, and the cursor overlay is
  `pointer-events: none`, so hovering or clicking a forecast day reliably opens
  its 24-hour profile.

## Included from 0.8.2.9

- Pure-Python forecast AI layer (backtested champion-challenger models,
  weather-provider weighting/blending, conformal P10/P90 intervals, hierarchical
  total reconciliation and adaptive bias).
- Forecast model/confidence metadata on the payload/sensor and in the Forecast
  card, with `AGENTS.md` for repo/agent guidance.

## Tests / docs

- Regression coverage for flat hourly profiles when temperatures are missing,
  top-layer day hit areas/pointer events, and the actual + remaining Today
  total.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md` and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the updated
  Lovelace resource (`?v=0.8.3.00`).

## Notes

- `CHANGELOG.md` remains the full release history.
