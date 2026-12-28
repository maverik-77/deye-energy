# Deye Energy 0.8.3.21

Release date: 2026-12-28
Card resource revision: `v=0.8.3.21`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Forecast, Power Flow and Octopus price-display release. The Forecast card's
four headline pills now use a compact label/value header row with condensed
secondary lines: Today and Tomorrow show weather condition icons and
temperature context, Tomorrow adds its weekday and largest forecast item, and
Next 7 days shows average kWh/day plus the week's temperature range/mean
instead of P10–P90/confidence text. Power Flow summary widgets are now
compact single-row title/value chips. The Schedule page's **Tariff and
distribution** tab now shows read-only BUY/SELL price-contract details for
every adapter and a read-only **Octopus price data** section for each mapped
buy/sell today/tomorrow entity. This is a front-end behavior change.

## Added

- **Read-only Octopus price data on the Tariff and distribution tab.**
  One panel per buy/sell today/tomorrow slot reads the live state of the mapped
  entity: current price and unit, validity window (`start`/`end`), tariff,
  MPAN, serial number, export/smart-meter/capped/intelligent-adjusted flags,
  day minimum/maximum/average rates and price cap. Unmapped slots say “Not
  configured”; missing or unavailable entities are reported as such. The
  section is display-only and calls no services.
- **Forecast headline pill weather and top-item detail.** Today and Tomorrow
  show a representative MDI weather icon and weather line; Tomorrow adds its
  weekday and largest forecast item, and the Today pill still shows the weather
  line when `today_detail` is unavailable.

## Changed

- **Compact Forecast headline pills.** All four pills use a compact
  label/value header row with condensed secondary lines; Next 7 days shows
  average kWh/day plus the seven-day temperature range/mean instead of
  P10–P90/confidence text. The pill grid and type are tightened.
- **Compact Power Flow summary chips.** The summary widgets below the diagram
  are single-row title/value chips with no stacked title row or vertical
  margin.
- **Documentation audit.** Corrected Inverter configuration tab contents,
  forecast provider blending and Weather slope tab location, per-day legend
  wording, hourly kWh heatmap documentation, diagnostics wording, trigger-log
  pagination, Graph config location, quick-start wizard order and the
  Development test-dependency instructions.

## Tests and docs

- Suite remains 655 Python tests (33 subtests) and is now 39 JavaScript test
  files. Added `tests/test_tariff_tab_octopus.js`; expanded
  `tests/test_forecast_card.js` and `tests/test_power_flow_card.js` for the
  pill, weather-icon, summary-chip and Octopus read-only behavior.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes.
- Bumped the Deye Energy integration/card resource version to **0.8.3.21**.

## Upgrade notes

- **Restart Home Assistant** after updating the integration as required by your
  installation method, then **hard-refresh the browser** (clear cache / Ctrl+F5)
  to load the new Lovelace resources (`?v=0.8.3.21`).
- No backend behavior change is included; the Forecast, Power Flow and Tariff
  tab changes are in the bundled frontend cards.

## Notes

- `CHANGELOG.md` remains the full release history.
