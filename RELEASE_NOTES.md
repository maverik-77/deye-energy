# Deye Energy 0.8.3.06

Release date: 2026-12-23  
Card resource revision: `v=0.8.3.06`  
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Small cleanup for the hourly kWh heatmap: the hour-cell hover tooltip no longer
shows the full ISO date next to the day label — the row label next to the grid
already reads `Wed 12/23`, so the tooltip now just shows that short label plus
the kWh value. Everything else from 0.8.3.02–0.8.3.05 (recolour, hover tooltip
behaviour, sticky Day/Total columns, intensity-aware text) is unchanged. The
resource revision is swept to 0.8.3.06 so browsers reload the updated module.

## Changed

- **Simplified hour-cell tooltip:** the full date (`2026-12-23`) is removed
  from the hover tooltip head; it now shows only the short day label
  (`Wed 12/23`) and the kWh value.
- Bumped the Deye Energy integration/card resource version to **0.8.3.06**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version (Python and
  custom-integration changes, including the new resource revision).
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.06`).

## Notes

- `CHANGELOG.md` remains the full release history.