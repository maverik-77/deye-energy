# Deye Energy 0.8.3.11

Release date: 2026-12-24
Card resource revision: `v=0.8.3.11`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Compacts the Forecast card's **Hourly kWh by day** labels and per-day summary
pills, and expands elapsed-hour hover overlays to show actual and forecast kWh
and temperature side by side with light/dark under- and over-prediction
colouring. The resource revision is swept to 0.8.3.11 so browsers reload the
updated module.

## Changed

- **Compact Day column.** The heatmap's Day column shows weekday + ordinal day
  (e.g. `Thu 24th`) without month or year, using the correct `st`/`nd`/`rd`/`th`
  suffix. The full date (`Thu 24/12/2026`) stays in the cell's native tooltip,
  and hour-hover tooltips use the compact day label.
- **Compact per-day pills.** The 7 pills below the heatmap now show an uppercase
  weekday and ordinal day on the left with the forecast total right-aligned and
  unlabelled on the first row, e.g. `THU 24th   17.45kWh`, and a second row
  `Temp (9.9°C - 12.4°C) mean 11°C` with the low/high hourly temperature range
  and rounded mean. The previous Usage/Mean/Low/High metric grid is removed.
- **Elapsed-hour actual + forecast overlay.** Hour cells carry both actual and
  forecast kWh/temperature. When both are available, hovering an elapsed hour
  shows `Actual/ Forecast` with `1.2kWh/2.2kWh` and `Actual/ Forecast temp`
  with `8.0°C/8.7°C`.
  - Under-predicted (forecast lower than actual): light `#CCFBF1` background /
    `#115E59` text; dark `#134E4A` background / `#99F6E4` text.
  - Over-predicted (forecast higher than actual): light `#EDE9FE` background /
    `#5B21B6` text; dark `#4C1D95` background / `#DDD6FE` text.
  - Matching actual/forecast values and forecast-only hours keep the default
    overlay styling. Light/dark follows `hass.themes.darkMode`.
- **Tests and docs:** New Forecast card tests cover ordinal suffixes, compact
  pill formatting, actual/forecast overlay rows and all four tone combinations;
  `FUNCTIONALITY.md`, `README.md`, `INSTALL.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md` are updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.11**.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the new
  resource revision is registered.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.11`).

## Notes

- `CHANGELOG.md` remains the full release history.
