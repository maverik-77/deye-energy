# Deye Energy 0.8.3.12

Release date: 2026-12-24
Card resource revision: `v=0.8.3.12`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast chart readability improvements and theme-aware, editable Home item
bar colours. The stacked chart gains a right-hand °C axis and an inline
legend, crisp 1px segment borders and a cream/slate temperature line; the
Today pill gains a progress bar; heatmap cells and per-day pills are tidier.
Each Power Flow Home item can now be given a Dark colour and a Light colour,
and the chart picks the one matching the Home Assistant theme. The resource
revision is swept to 0.8.3.12 so browsers reload the updated module.

## Changed

- **Right-hand temperature axis and inline legend.** The chart now draws a
  subtle °C axis on the right (rounded 5 °C steps, e.g. 0°C to 15°C) with a
  faint spine and ticks, and a compact inline legend above the chart naming
  each stacked item's colour plus the temperature line.
- **Crisp segment edges.** Stacked bar segments carry a 1px chart-background
  border (`#06131c`), so every layer stays distinct.
- **Temperature line colours.** Cream `#FEF3C7` in dark mode and deep slate
  `#334155` in light mode, for the polylines, markers, right-hand axis,
  legend and hover cursor — it crosses the bars cleanly without clashing
  with any segment.
- **Theme-aware, editable item colours.** Inverter Configuration → Power Flow
  → Home ("Additional data shown in the home node") now has **Dark colour**
  and **Light colour** pickers per row, saved as `color_dark`/`color_light`
  through `save_power_flow_display` and published on the forecast sensor's
  `devices[]`. The chart picks the colour matching `hass.themes.darkMode`.
  Defaults: Left AC `#38BDF8`/`#0284C7`, Right AC `#6366F1`/`#4F46E5`,
  UniFi `#2DD4BF`/`#0D9488`, Washing `#FBBF24`/`#D97706`, Dryer
  `#FB7185`/`#E11D48`. The Entity ID input in that table is narrowed from
  480px to 340px to fit the two colour columns.
- **Today progress bar.** A thin bar under the actual-so-far value shows the
  share of the projected total used so far (e.g. 7.89 kWh of 18.01 kWh =
  43.8%), with accessible progressbar values.
- **Heatmap and pill polish.** Heatmap cell numbers use a 10px semibold
  tabular font; the caption is corrected to `cell colour = hourly
  temperature · hover for exact °C` (kWh is already printed in each cell);
  per-day pills shorten to `9.7°C–12.3°C · avg 11°C` and reserve the second
  row so all seven stay the same height.
- **Tests and docs:** Forecast card, Inverter Configuration, entity-map and
  power-forecast tests cover the axis, legend, borders, temperature line,
  colour pickers and payload propagation. `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` and `CHANGELOG.md` are
  updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.12**.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the new
  resource revision and the `color_dark`/`color_light` handling are loaded.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new
  Lovelace resource (`?v=0.8.3.12`).

## Notes

- `CHANGELOG.md` remains the full release history.
