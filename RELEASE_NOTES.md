# Deye Energy 0.8.3.22

Release date: 2026-12-30
Card resource revision: `v=0.8.3.22`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Tariff and price removal release. Price and tariff handling has been removed
from the backend, configuration flow, services, sensors and main card. The
Schedule page now has three tabs — Manual schedule, Deye Time Of Use and
System and diagnostics — and the manual-active message appears only in Manual
schedule. Power-flow polarity is preserved in System and diagnostics and is
saved through the new `save_power_flow_signs` service. Graphs hover handling
is pointer- and animation-frame-based with interpolated values. Licence
attribution now credits pasierbrg for the upstream code and maverik-77 for
subsequent work.

## Removed

- **Tariff and price functionality.** Removed `tariffs.py`, `tariff_catalog.py`,
  `price_sources.py` and `tariff_catalog.json`; the configuration wizard's
  Prices step; the `save_tariff_settings` and `refresh_tariff_catalog`
  services; scalar price sensors; the `minimum_sell_price` number and Manual
  Schedule `min_sell_price` field; the price guard and price-contract/catalogue
  machinery; and the main card's price tables, Tariff and distribution tab and
  read-only Octopus price-data section.
- **Price/tariff documentation and tests.** Removed price/tariff claims from
  the user and developer docs and deleted the tariff/price test suites.
  Existing saved price/tariff settings are no longer read or edited.

## Changed

- **Power-flow polarity preserved.** `grid_positive_is_import` and
  `battery_positive_is_discharge` (both defaulting to `True`) are edited in
  System and diagnostics and saved with `save_power_flow_signs`.
  `dashboard_state` exposes them as `power_flow_signs`.
- **Configuration export/import and wiring restore.** Export/import carries
  `power_flow_signs` instead of tariff settings; wiring restore no longer
  includes price contracts, catalogue URL or seller identifiers.
- **Graphs hover performance.** Pointer events, `requestAnimationFrame`
  throttling, binary-search series interpolation, cached bounding rectangles
  and change-only readout updates; live entity `last_updated` no longer
  triggers re-renders during hover.
- **Licence and attribution.** Dual copyright notices for pasierbrg and
  maverik-77 with an explicit provenance block identifying Deye Energy as the
  SUN-16K-SG01LP1-EU-specific fork of Deye Energy Manager.

## Tests and docs

- Suite is 565 Python tests (33 subtests) and 30 Node test files.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes.
- Bumped the Deye Energy integration/card resource version to **0.8.3.22**.

## Upgrade notes

- **Restart Home Assistant** after updating the integration as required by your
  installation method, then **hard-refresh the browser** (clear cache / Ctrl+F5)
  to load the new Lovelace resources (`?v=0.8.3.22`).
- This release changes both backend and frontend behavior. Power-flow sign
  settings are preserved; price and tariff settings are no longer used.

## Notes

- `CHANGELOG.md` remains the full release history.
