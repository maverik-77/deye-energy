# Deye Energy 0.8.3.09

Release date: 2026-12-24
Card resource revision: `v=0.8.3.09`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Adds a configurable **Date format** option under Power Flow → General
(`DD/MM/YYYY` default, or `DD/MM`) and applies it consistently across the
integration: backend date strings (sales rows and the inverter datetime
readout), Forecast card day labels, the Graphs card hover readout and Trigger
Logs card timestamps. An empty or invalid value falls back to the default. The
card, backend and heatmap actual-temperature behaviours are covered by new
tests. The resource revision is swept to 0.8.3.09 so browsers reload the
updated module.

## Changed

- **Date format option:** Power Flow → General now offers **Date format**
  (`DD/MM/YYYY` default, or `DD/MM`). It is stored in the Power Flow display
  override and applied by all five cards plus the backend date formatting
  (`_format_power_flow_date`); an empty or invalid value falls back to the
  default. Graphs x-axis tick labels stay time-only.
- **Tests:** New card tests cover the date-format stamp on the main card
  (`powerFlowDateStamp`, `formatAppliedAt`), the Graphs hover readout stamp
  and Trigger Logs timestamps (both formats, case-insensitivity, invalid/empty
  fallback, zero-padding, empty and invalid timestamp handling), and the
  heatmap's recorded `Actual temp` label and actual kWh/temperature cell kinds
  for elapsed hours.
- Bumped the Deye Energy integration/card resource version to **0.8.3.09**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, and `CHANGELOG.md`.

## Upgrade notes

- **Restart Home Assistant** after installing/syncing this version so the
  backend picks up the new date formatting and the new resource revision is
  registered.
- **Hard-refresh the browser** (clear cache / Ctrl+F5) to load the new Lovelace
  resource (`?v=0.8.3.09`).

## Notes

- `CHANGELOG.md` remains the full release history.
