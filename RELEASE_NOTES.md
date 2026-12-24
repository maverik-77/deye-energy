# Deye Energy 0.8.3.13

Release date: 2026-12-24
Card resource revision: `v=0.8.3.13`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast chart polish: a 20% shorter chart with narrower bars, a continuous
temperature line with no gaps between days, smaller chart fonts, tiny mean
dots, a mirrored kWh axis, and a centred legend with larger swatches. The
current-hour heatmap cell now uses the weather provider's live current
temperature and pulses as the active cell, and day totals are published as
the exact sum of their hourly cells so the heatmap Total column and the
bottom pills always agree. The resource revision is swept to 0.8.3.13 so
browsers reload the updated module.

## Changed

- **Shorter chart, narrower bars.** Chart height drops from 300px to 240px
  and bars narrow from 62% to 54% of each day slot; the temperature line
  still spreads over the full width of each slot.
- **Continuous temperature line.** The hourly temperature polyline is now
  one continuous line joined across day boundaries — no gap between days.
  Today's elapsed hours still break the line rather than inventing values.
- **Smaller fonts, tiny dots.** Chart fonts shrink slightly (bar values
  11→10px, weekday labels 9→8px, axis labels 8→7px, hover readout 10→9px)
  while the hover overlay keeps its size. Actual and forecast
  mean-temperature dots shrink to r 2.4 / r 2.0.
- **Mirrored kWh axis.** The left kWh axis now matches the right °C axis:
  tick marks at each gridline and a `kWh` unit header above it.
- **Legend at the bottom middle.** The device/temperature legend moves from
  above the chart to centred below it, with larger 12px swatches.
- **Current-hour heatmap cell.** The current hour takes its temperature
  from the weather provider's live current temperature (the hourly forecast
  starts at the next hour) and pulses with a glowing ring, styled like its
  temperature neighbours instead of as missing data.
- **Consistent day totals.** A day's published `total` is the exact sum of
  its published hourly cells for complete 24-hour profiles, and the heatmap
  Total column and per-day pills read through one `_dayTotal` helper, so
  they always agree.
- **Tests and docs:** Forecast card, power-forecast and entity-map tests
  cover the new geometry, polyline, axis, dots, current-hour backfill and
  total agreement. `FUNCTIONALITY.md`, `README.md`, `INSTALL.md`,
  `AGENTS.md`, `docs/ARCHITECTURE.md` and `CHANGELOG.md` are updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.13**.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the
  new resource revision and the backend total/current-hour handling are
  loaded.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new
  Lovelace resource (`?v=0.8.3.13`).

## Notes

- `CHANGELOG.md` remains the full release history.
