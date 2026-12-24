# Deye Energy 0.8.3.15

Release date: 2026-12-24
Card resource revision: `v=0.8.3.15`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast and power-flow polish: `point` usage-mode items (Washing, Dryer)
now forecast their full daily total at day level with no per-hour
distribution, and the two forecast types combine into each day's total. The
forecast card follows the same Artwork source as the power-flow card (theme
or sunrise/sunset) for bar colours, the temperature line, the heatmap theme
and hover tones, and the Today overlay is wider so its table fits without
horizontal scroll on desktop. Power-flow node artwork moves from PNG to SVG,
the battery widget drops the redundant Charging/Discharging text (the watts
sign shows direction) and shows a code-drawn 10-segment SOC bar coloured by
percentage band, and the Power | Today toggle sits in a single segmented pill
track. The resource revision is swept to 0.8.3.15 so browsers reload the
updated modules.

## Changed

- **Point-mode items forecast a full daily total.** Home items with
  `usage_mode: point` (Washing, Dryer) previously published only the current
  hour's share, so their bars were invisible. They now publish the fitted
  full daily total at day level with every hourly cell at zero — no per-hour
  forecast for switch-on/switch-off appliances — and the day total combines
  both types as the hourly sum plus point items' daily totals. Today's
  "forecasted remaining" for point items is the full-day forecast less
  actual so far.
- **Forecast follows the artwork source.** The forecast card now uses the
  same Artwork source as the power-flow card (Power Flow -> General -> Node
  artwork): `theme` follows `hass.themes.darkMode`, `sun` follows
  sunrise/sunset with a theme fallback. Bar colours, the temperature line,
  the heatmap theme and hover tones all follow it, and the render signature
  re-renders on sunrise/sunset crossings.
- **Today overlay is wider.** The Today panel is `min(920px, 100%)` instead
  of the shared 680px modal panel, so its six columns fit without horizontal
  scroll on desktop; the Yesterday overlay is unchanged.
- **SVG power-flow artwork.** Node artwork (battery, grid, home, inverter,
  solar-pv, light/dark) moves from `pf-*.png` to `pf-*.svg` (same 256x256
  viewBox, so the battery gauge window is unchanged) and the PNG assets are
  removed.
- **Battery widget.** The redundant Charging/Discharging/Idle text is
  removed — the sign of the watts value shows direction. The translucent
  single-fill gauge overlay is replaced by an opaque, code-drawn 10-segment
  SOC bar covering the artwork's own battery fill, each segment coloured by
  its percentage band (red 0–20%, amber 20–50%, green 50–100%).
- **Power | Today toggle.** The two buttons sit in a single subtle segmented
  pill track (translucent background, hairline border, 4px padding) instead
  of floating independently; inactive buttons are borderless inside the
  track.
- **Tests and docs:** Forecast card tests cover the artwork source and the
  wider Today panel; power-flow tests cover the segmented SOC bar and pill
  track; power-forecast tests cover point-mode daily totals and Today's
  point-item remaining. `FUNCTIONALITY.md`, `README.md`, `INSTALL.md`,
  `AGENTS.md`, `docs/ARCHITECTURE.md` and `CHANGELOG.md` are updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.15**.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the
  new resource revision (and the point-mode forecast logic) is loaded.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new
  Lovelace resources (`?v=0.8.3.15`).

## Notes

- `CHANGELOG.md` remains the full release history.
