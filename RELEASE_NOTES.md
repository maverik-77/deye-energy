# Deye Energy 0.8.3.18

Release date: 2026-12-26
Card resource revision: `v=0.8.3.18`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Diagnostics simplification release. The mobile 7-day forecast heatmap is
transposed, the schedule tables use larger type, and Power Flow artwork
URLs are cache-busted. Several display-only sections are removed, while
the backend data and services behind them are kept. CI actions are
upgraded to their Node 24 majors. Restart Home Assistant and hard-refresh
the browser after upgrading.

## Changed

- **Mobile 7-day forecast transposed.** Below 640 px the heatmap renders
  with hours as rows and days as columns (both grids are rendered; CSS
  toggles visibility), with 28 px rows, 11 px type, `touch-action: pan-y`,
  a tooltip suppressed while touch-scrolling, and a once-only scroll to
  the current-hour row. The desktop grid is unchanged.
- **Schedule tables use larger type.** Deye Time Of Use and Manual
  schedule headers move from 10 px to 12 px and cells from 11 px to 13 px
  (11 px for both on small screens), matching the other cards.
- **Power Flow artwork cache-buster.** Node icon URLs now carry
  `?v=<resource revision>` (via a `PF_RESOURCE_REVISION` constant), so a
  replaced artwork file is fetched instead of being served from the
  browser cache at the unchanged URL.
- **CI actions on Node 24.** `actions/checkout` v5, `actions/setup-python`
  v6 and `actions/setup-node` v5 replace the Node 20 majors, keeping the
  SHA-pinned style.

## Removed

- **Control and read-back.** The System and diagnostics buttons (Enable
  Manager and schedule, Stop Manager and apply defaults, Re-read entities)
  are removed from the card. The shared `restoreDefaults()` /
  `applyDefaultValues()` paths and the backend `deye_energy.resume_manager`
  and `deye_energy.restore_defaults` services remain.
- **Distribution cost profile.** The Tariff and distribution table is
  removed: every DSO rate in the bundled catalog is `0.0` and
  `common_variable_fees` is empty, so it could only ever show zeros. The
  card was the only consumer of the published `hourly_profile`.
- **System and diagnostics sections.** Physical Deye TOU ranges, Required
  entities, the Complete schedule data capability row, and the
  Operations assigned to entities collapsible are removed. The
  `physical_tou_snapshot()`, `operation_for_entity()` and provider
  capability data remain for the TOU tab and export.
- **Tariff and distribution sections.** The Price sources summary and the
  Technical price diagnostics (resolver, schema and coverage) collapsible
  are removed. `renderPriceContract()` and the canonical-price data behind
  the price tables are unchanged.
- **Docs cleanup.** `docs/ARCHITECTURE.md` no longer carries per-module
  line counts, the backend totals line, size-based sorting, or line
  anchors.

## Tests and docs

- Suite now holds 651 Python tests (33 subtests) and 38 JavaScript test
  files; tests asserting the removed sections were pruned and the
  Power Flow artwork checks now expect the `?v=` URL.
- `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes are
  updated.
- Bumped the Deye Energy integration/card resource version to **0.8.3.18**.

## Upgrade notes

- **Restart Home Assistant** and **hard-refresh the browser** (clear cache /
  Ctrl+F5) to load the new Lovelace resources (`?v=0.8.3.18`). This release
  changes backend Python as well as card JavaScript, so a restart is needed.

## Notes

- `CHANGELOG.md` remains the full release history.
