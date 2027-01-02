# Deye Energy 0.8.3.24

Release date: 2027-01-02
Card resource revision: `v=0.8.3.24`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Power-flow refinement release. The PV node can now be hidden from the Power
Flow card with a new **Show PV in the Power Flow card** switch in Inverter
configuration → Power flow → PV (on by default; older configurations without
the setting keep PV visible). The inverter widget inside the diagram is
redesigned: no more "Status Online" row or "Active" sub-label, an icon-left
layout with the watts value right-aligned, a **Temp** row, and a tightened
inverter ring that pulls the desktop flow gaps in and shortens the portrait
mobile canvas. The Home node now hugs its content like the Battery and Grid
nodes.

## Added

- **PV visibility switch (`show_pv`).** Inverter configuration → Power flow →
  PV gains a **Show PV in the Power Flow card** checkbox, stored as the boolean
  `show_pv` in the Power Flow display settings and on by default. When off, the
  PV node, its flow line, glow balls, arrowheads, halo and detail rows are
  hidden from the Power Flow card in both desktop layouts and the portrait
  mobile layout; the remaining nodes keep their positions and flows. The
  backend `validate_power_flow_payload` accepts `show_pv` with strict boolean
  validation and always emits it (defaulting to `true` when missing), and the
  override merge preserves it. Saved configurations without the key keep PV
  visible.

## Changed

- **Inverter widget redesign.** The inverter node drops the "Status Online"
  row and the "Active" sub-label; the widget uses an icon-left layout with the
  watts value right-aligned, and the temperature row is labelled **Temp**. The
  inverter ring radius shrinks from 121 to 100 on desktop and 102 to 88 on
  mobile (stroke widths 9/7 unchanged), tightening the desktop flow gaps
  (Grid/Home 109.5, PV 91, Battery 121) and reducing the portrait mobile
  viewBox height from 673 to 645.
- **Home node spacing.** The Home node hugs its content like the Battery and
  Grid nodes (desktop base height 165 → 149); the detail-row expansion logic
  is unchanged.

## Tests and docs

- Extended the power-flow, inverter-config and entity-map test suites for the
  new behaviour and geometry; all 31 Node suites and the Python entity-map
  module pass.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes.
- Bumped the Deye Energy integration/card resource version to **0.8.3.24**.

## Upgrade notes

- **Restart Home Assistant** after updating the integration as required by your
  installation method, then **hard-refresh the browser** (clear cache / Ctrl+F5)
  to load the new Lovelace resources (`?v=0.8.3.24`).
- This is a front-end behaviour change. Existing Power Flow setups are
  unchanged: with no stored `show_pv` the card keeps showing the PV node.

## Notes
