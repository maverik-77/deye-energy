# Deye Energy 0.8.3.20

Release date: 2026-12-27
Card resource revision: `v=0.8.3.20`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Power Flow refinement release. At widths of 640 px or less the portrait mobile
diagram now matches the desktop `left_right` arrangement — PV and Battery on
top, Inverter centred, Grid and Home below — with arrows starting at the centre
of each entity edge facing the Inverter and curving into wider side joins on the
Inverter ring. Desktop `left_right` links now leave and enter entities
horizontally and meet the Inverter ring radially. Flow direction, reversal,
arrowheads and moving glow balls are preserved. This is a front-end behavior
change.

## Changed

- **Mobile Power Flow layout and curved links.**
  - PV and Battery now sit side by side on top, with Grid and Home side by side
    below, matching the desktop `left_right` node positions.
  - Each mobile link starts at the centre of the entity halo edge facing the
    Inverter: PV/Battery bottom-centre and Grid/Home top-centre.
  - Links use cubic curves that join wider side positions on the Inverter ring
    instead of the ring's top and bottom.
  - Grid import/export and Battery charge/discharge keep separate
    direction-aware curves; arrowheads, moving glow balls, glow filters and
    reverse-flow transitions remain intact.
- **Desktop `left_right` curve alignment.**
  - Left-right links keep their existing start/end points but leave and enter
    each entity horizontally through its side edge.
  - Inverter ends meet the ring radially at the wider ±0.45R side joins instead
    of using a fixed 75° tangent.
  - Forward and reverse Grid/Battery flows use their own direction-aware cubic
    curves, preserving sampled cubic geometry, arrowheads and glow-ball
    spacing.
  - Desktop `cross` links remain straight and radial.

## Tests and docs

- Suite remains 655 Python tests (33 subtests) and 38 JavaScript test files.
  `tests/test_power_flow_card.js` now covers the mobile entity-edge anchors,
  wider ring joins, curved geometry, glow-ball spacing, reverse directions and
  desktop `left_right` horizontal/radial tangents.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes.
- Bumped the Deye Energy integration/card resource version to **0.8.3.20**.

## Upgrade notes

- **Restart Home Assistant** after updating the integration as required by your
  installation method, then **hard-refresh the browser** (clear cache / Ctrl+F5)
  to load the new Lovelace resources (`?v=0.8.3.20`).
- No backend behavior change is included; the Power Flow changes are in the
  bundled frontend card.

## Notes

- `CHANGELOG.md` remains the full release history.
