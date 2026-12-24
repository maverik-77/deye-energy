# Deye Energy 0.8.3.16

Release date: 2026-12-24
Card resource revision: `v=0.8.3.16`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Small visual refinements: in light mode the forecast chart's temperature
line and markers are now white `#FFFFFF` (dark mode keeps cream `#FEF3C7`),
the power-flow battery SOC bar is taller with no inset padding so its ten
segments fill the full gauge height, and the dark solar-pv node artwork is
re-encoded as a true 256×256 PNG inside its `.svg` (was a mislabelled
1024×1024 JPEG). The resource revision is swept to 0.8.3.16 so browsers
reload the updated modules. Front-end only — no Home Assistant restart is
needed.

## Changed

- **Light-mode forecast temperature is white.** The forecast chart's
  temperature line, mean markers, °C axis and hover temperature readout now
  use `#FFFFFF` in light mode (including `sun` artwork above the horizon);
  dark mode keeps cream `#FEF3C7`.
- **Taller battery SOC bar.** The power-flow battery gauge window is
  extended — light `top: 45.3%`, `height: 25.9%`; dark `top: 45.7%`,
  `height: 27%` — and the segment container has no inset padding, so the
  ten 10% segments fill the full gauge height instead of being squeezed
  inside a padded frame.
- **Dark solar-pv artwork re-encoded.** `pf-solar-pv-dark.svg` now embeds a
  true 256×256 PNG (133,885 bytes), replacing a mislabelled 1024×1024 JPEG
  (615,179 bytes) whose `data:image/png` declaration browsers reject. All
  ten `pf-*.svg` artwork files are now uniform 256×256 viewBox / PNG.
- **Tests and docs:** Forecast card tests assert the white light-mode
  temperature; power-flow tests assert the extended gauge window and
  padding-free segment container. `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` and `CHANGELOG.md`
  are updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.16**.

## Upgrade notes

- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new
  Lovelace resources (`?v=0.8.3.16`). No Home Assistant restart is needed:
  this release changes only card JavaScript and one static SVG asset.

## Notes

- `CHANGELOG.md` remains the full release history.
