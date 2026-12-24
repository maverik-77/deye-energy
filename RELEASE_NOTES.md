# Deye Energy 0.8.3.10

Release date: 2026-12-24
Card resource revision: `v=0.8.3.10`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Restyles the Forecast card's **Hourly kWh by day** heatmap: hour cells are
coloured by hourly temperature on a -20 °C to 40 °C palette, today's elapsed
hours keep the temperature background with glowing content instead of a grey
fill, and header/Day/Total cells follow the Home Assistant light/dark theme
with a faint drop shadow on the sticky left column. The resource revision is
swept to 0.8.3.10 so browsers reload the updated module.

## Changed

- **Temperature-based hour colours.** Each hour cell's background uses the
  hourly temperature on the -20 °C to 40 °C palette (`#08519C` cold blue,
  `#9ECAE1` at 0 °C, `#FFF7BC` at 20 °C, `#FEB04B` at 30 °C and `#E31A1C`
  at 40 °C), clamped outside that range, with a theme-appropriate neutral
  fallback when no temperature is available. Cell text and elapsed-hour glow
  contrast adapt to the background. The scale legend and footnote now describe
  the temperature palette.
- **Elapsed-hour glow.** Today's fully elapsed hours show actual recorded kWh
  on the same temperature background, with glowing cell content instead of
  the previous greyed-out background; the current hour and future hours stay
  forecast cells.
- **Light/dark header and Day/Total styling.** Header cells use `#F1F5F9` /
  `#0F172A` with a `2px solid #94A3B8` bottom accent in Light mode and
  `#0B1220` / `#F8FAFC` with `2px solid #334155` in Dark mode. Day and Total
  cells use `#F8FAFC` / `#1E293B` with `1.5px solid #CBD5E1` in Light mode
  and `#111827` / `#E2E8F0` with `1.5px solid #334155` in Dark mode. The
  sticky left header/Day column has a `2px 0 6px rgba(0, 0, 0, 0.12)` drop
  shadow. The light/dark choice follows `hass.themes.darkMode` and is part of
  the render signature so a theme change updates the heatmap immediately.
- **Tests and docs:** New Forecast card tests cover palette anchors and
  clamping, text contrast, temperature-based backgrounds, elapsed-hour glow,
  light/dark CSS values, the drop shadow and darkMode re-rendering;
  `FUNCTIONALITY.md`, `README.md`, `INSTALL.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md` are updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.10**.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the new
  resource revision is registered.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.10`).

## Notes

- `CHANGELOG.md` remains the full release history.
