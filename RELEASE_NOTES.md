# Deye Energy 0.8.3.03

Release date: 2026-12-23  
Card resource revision: `v=0.8.3.03`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast card cleanup release: the header subtitle and AI model note and the
bottom fit/weather footer are removed, and the 7×24 hourly kWh heatmap gains a
daily-total column with a more prominent, fully labelled header. The hourly
temperature curve, hourly hover detail, and per-hour kWh tooltips from
0.8.3.02 are unchanged. The resource revision is swept to 0.8.3.03 so browsers
reload the updated module instead of a cached copy.

## Removed

- **Header subtitle and AI note:** the "Next 7 days …" text between the title
  and the pills, including the weather-provider / history-probe detail and
  the "AI deye-ai-1 …" model note.
- **Bottom footer:** the "60-day fit …" text and its weather / update-time
  detail.
- The code that fed those texts: `model`, `generated_at`, `weather_entity`,
  `forecast_provider`, `temperature_entity` and `fit_days` are no longer read
  into the card payload, and their render-signature triggers are gone.

## Changed

- **Hourly kWh heatmap:** a daily-total column immediately after Day, showing
  the day's forecast total in kWh (from `total`, falling back to the sum of
  the day's hourly kWh). The day/time header is more prominent and labels all
  24 hours instead of every third hour.
- Bumped the Deye Energy integration/card resource version to **0.8.3.03**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes, including the new resource revision).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.03`).

## Notes

- `CHANGELOG.md` remains the full release history.
