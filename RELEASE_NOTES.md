# Deye Energy 0.8.3.14

Release date: 2026-12-24
Card resource revision: `v=0.8.3.14`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast chart hover and heatmap polish: the crosshair and temperature dot
follow the pointer continuously with the temperature interpolated between
hourly points, Actual/Forecast hover text is smaller, day kWh labels are
smaller, and the tooltip steers clear of the on-chart temperature readout.
The legend strip sits inside the chart surround, the Hourly kWh by day
heatmap gets its own bordered surround with fully bordered header cells,
and the footnote between the table and the daily pills is removed. Hovering
an elapsed heatmap hour now lists per-device actual consumption below the
totals, with the same legend colours and names as the bar chart. The
resource revision is swept to 0.8.3.14 so browsers reload the updated
module.

## Changed

- **Smooth chart hover.** The crosshair line and temperature dot now follow
  the pointer continuously instead of snapping to the day centre, and the
  temperature is linearly interpolated between neighbouring hourly points
  instead of stepping hour to hour. The tooltip contents are rebuilt only
  when the hovered day changes.
- **Smaller hover text and collision avoidance.** The on-chart hover readout
  shrinks to 8px, the tooltip temperature row to 10px, and day kWh labels
  to 9px. The tooltip now estimates the temperature readout's footprint and
  picks the first placement (right, left, above, below) that fits inside
  the chart and does not cover it.
- **Surrounds.** The legend strip moves inside the chart's bordered
  surround, and the Hourly kWh by day heatmap gets its own bordered
  surround with fully bordered header cells (top and sides included). The
  footnote between the heatmap and the per-day pills is removed.
- **Per-device actuals in elapsed-hour hover.** Hovering an elapsed
  heatmap hour now lists each device's actual consumption below the
  totals, with the same legend colours and names as the bar chart, taken
  from `today_detail.hourly_actual[].devices`.
- **Tests and docs:** Forecast card tests cover interpolation, crosshair
  tracking, tooltip collision avoidance, the surround wrapping and the
  per-device hover breakdown. `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` and `CHANGELOG.md`
  are updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.14**.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the
  new resource revision is loaded.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new
  Lovelace resource (`?v=0.8.3.14`).

## Notes

- `CHANGELOG.md` remains the full release history.
