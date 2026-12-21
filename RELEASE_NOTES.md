# Deye Energy 0.8.3.01

Release date: 2026-12-21  
Card resource revision: `v=0.8.3.01`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Documentation and polish release: the Graphs card now filters sentinel
temperatures reported by the Sunsynk/Deye multi bridge, a new
`docs/ARCHITECTURE.md` describes the codebase, and all version references are
swept to 0.8.3.01. The forecast corrections from 0.8.3.00 are unchanged.

## Fixed

- **Graphs card sentinel temperatures:** the Sunsynk/Deye multi add-on bridge
  reports sentinel temperatures (e.g. `-50.025 °C`, `-100 °C`) when a probe is
  absent. Graph series with the `°C` unit now drop implausible values (outside
  `-40…95 °C`), so a missing probe no longer skews the temperature axis or the
  chart shape.

## Changed

- Bumped the Deye Energy integration/card resource version to **0.8.3.01**.
- Added `docs/ARCHITECTURE.md` (module map, data flow, card/backend split).
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md` and
  `CHANGELOG.md`; refreshed the stale hardcoded version string in the main
  card's diagnostics footer.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the updated
  Lovelace resource (`?v=0.8.3.01`).

## Notes

- `CHANGELOG.md` remains the full release history.
- An empty "New section" card was removed from the live `deye_comprehensive`
  dashboard; that change lives in the dashboard, not in this repository.