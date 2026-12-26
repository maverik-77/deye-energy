# Deye Energy 0.8.3.17

Release date: 2026-12-26
Card resource revision: `v=0.8.3.17`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Simplification release. The obsolete Solcast forecast ingestion, the Sales
statistics section and its sensors, and the Schedule settings overlay are
removed; the Schedule page is now four tabs on the base page. A full codebase
audit removed dead code across the backend and cards and made tariff-catalog
refresh HTTPS-only. Selling-mode controls and the `daily_energy_sold`
grid-export sensor are kept. Restart Home Assistant and hard-refresh the
browser after upgrading.

## Changed

- **Solcast removed.** The Solcast mapping step, its current-power, daily
  forecast, remaining-today and peak-power sensors, history snapshots and
  accuracy tracking are removed. The weather entity remains an auxiliary
  risk signal.
- **Sales statistics removed.** The Sales section and its sold-energy/value
  sensors and stored sales history are removed. The Selling-mode controls
  (`stop_selling`, work modes) and the `daily_energy_sold` grid-export sensor
  are kept.
- **Settings overlay removed.** The Schedule page has no settings overlay or
  gear button any more; Tariff and distribution and System and diagnostics
  are tabs on the base page alongside Manual schedule and Deye Time Of Use.
  The backend `save_charge_profile`, `save_normal_profile` and
  `save_default_settings` services remain registered for automations and API
  calls.
- **Forecast card Today overlay** table is wrapped in a scrollable container
  so wide tables fit without horizontal scroll of the page.
- **Codebase audit.** Dead code removed across the backend (`manager.py`,
  `tariffs.py`, `price_sources.py`, `telemetry.py`, `const.py`, and the
  unreferenced `async_set_*_if_needed` helpers) and the cards;
  tariff-catalog refresh is now HTTPS-only, falling back to the bundled
  default catalog URL for non-HTTPS values. CI syntax/mirror checks cover
  all cards and actions are pinned to commit SHAs.
- **Tests and docs:** Solcast consistency tests removed; new telemetry and
  tariff-catalog tests added. The suite now holds 653 Python tests (33
  subtests) and 38 JavaScript tests. `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` and `CHANGELOG.md` are
  updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.17**.

## Upgrade notes

- **Restart Home Assistant** and **hard-refresh the browser** (clear cache /
  Ctrl+F5) to load the new Lovelace resources (`?v=0.8.3.17`). This release
  changes backend Python as well as card JavaScript, so a restart is needed.

## Notes

- `CHANGELOG.md` remains the full release history.
