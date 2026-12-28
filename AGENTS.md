# AGENTS.md — Deye Energy (Home Assistant custom integration)

This repository contains **Deye Energy**, a custom Home Assistant integration (`custom_components/deye_energy`) for planning and safely controlling a Deye hybrid inverter. It is built and tested for the **Deye SUN-16K-SG01LP1-EU** (single-phase, low-voltage hybrid) exposed through MQTT via the Sunsynk / mbusd add-on (Sunsynk/Deye MQTT profile). It includes the backend integration, bundled Lovelace cards, tests, and user/developer docs.

> **Target hardware / scope:** configured for the SUN-16K-SG01LP1-EU entity set and mapping. Other Deye inverters/models will likely need configuration and entity-mapping adaptation to work correctly — do not assume generic Deye compatibility.

This file is for coding agents working in this repo. Follow it together with the system/user instructions (user consent/scope rules take priority).

## 1) What this app is

- **Domain:** `deye_energy` (see `custom_components/deye_energy/manifest.json`)
- **Current version:** `0.8.3.21` (manifest + frontend resource revision + docs must stay consistent when bumping)
- **Platform:** Home Assistant custom integration (HACS/custom repo), local push/control style around mapped inverter entities.
- **Main capabilities:** 24h manual schedule, 6 physical Deye TOU ranges, price/tariff handling, 7-day power forecast (weather-compensated + AI/champion-challenger helpers), power-flow/graphs/inverter-config cards, safe write/confirm/rollback flows.

## 2) Quick repository map

- `custom_components/deye_energy/` — integration backend (this is what gets installed into HA).
  - `__init__.py` — integration setup, services, config-entry/runtime wiring.
  - `manager.py` — central runtime/state machine/business logic (scheduling/control decisions, forecast build, inverter reads/writes coordination, caching). Largest/most sensitive file.
  - `const.py` — constants, config keys, provider/mode defaults.
  - `config_flow.py` — config/options flow and mapping/setup UI logic.
  - `entity_map.py` + `mqtt_entity_map.json` — entity mapping/catalogue and mapping helpers (source of truth for mapped HA entity IDs/defaults).
  - `forecast.py` — pure-Python forecast math/model (HDD regression, sanitisation, walk-forward, hourly profile). **No HA imports.**
  - `forecast_ai.py` — pure-Python forecast AI helpers (backtest, GBM challenger, features, conformal intervals, reconciliation, provider weighting, regime/outlier helpers). **No HA imports.**
  - `sensor.py`, `binary_sensor.py`, `switch.py`, `select.py`, `number.py`, `button.py` — HA entity platforms exposing runtime state/actions.
  - `inverter_config.py`, `inverter_provider.py` — inverter config metadata/provider-specific behavior.
  - `services.yaml` — HA service schema/descriptions.
  - `frontend.py` — frontend static path/resource registration (`/deye_energy/...`, revisioned card URL).
  - `tariffs.py`, `tariff_catalog.py`, `price_sources.py`, `schedule_helpers.py`, `history.py`, `telemetry.py`, `config_backup.py`, `entity_migration.py` etc. — supporting domain logic.
  - `www/` — bundled frontend card JS assets (packaged with integration).
- `www/` — top-level copies of card JS used by tests/dev; **must stay byte-identical to** `custom_components/deye_energy/www/` for the same card files.
- `tests/` — Python (`unittest`/pytest-style) and Node JS card tests.
- `dashboard/energy_manager.yaml` — sample dashboard.
- Docs: `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `CONTRIBUTING.md`.
- `brand/`, `docs/`, `images/` — assets.

## 3) Runtime architecture (how it works)

1. **Config/Options** (`config_flow.py`, `const.py`, `entity_map.py`)
   - User selects provider/device/entities and options.
   - Entity IDs are resolved through the mapping catalogue (`mqtt_entity_map.json`) / entity map helpers; the optional user override file is handled by `entity_map.py` and is a HA-config concern (do not create/edit user HA config files unless explicitly asked).
2. **Runtime** (`manager.py`)
   - Owns live state, schedules/TOU logic, safety gates, price/forecast inputs, writes to inverter entities, and cached payloads.
   - Forecast pipeline: collects samples/weather/provider data -> fits/selects model (HDD baseline + optional challenger/backtest) -> builds 7-day payload (`power_forecast`) including yesterday/today detail, confidence/model metadata.
   - Control writes are safety-critical (see invariants below).
3. **HA entities/services** (`sensor.py` etc., `__init__.py`, `services.yaml`)
   - Expose forecast/schedule/status and actions. Sensors should reflect runtime payloads; avoid heavy recomputation in entity properties.
4. **Frontend** (`frontend.py` + `www/*.js`)
   - Cards are vanilla/custom elements (no build step). Resource is revisioned (`?v=...`).
   - Main cards include schedule, power-flow, graphs, inverter config, forecast, etc. (see `www/` / packaged `www/`).
5. **Persistence/migration**
   - Uses HA storage/helpers patterns where implemented (`config_backup.py`, migration helpers). Do not touch HA `.storage` directly.

## 4) Frontend/card rules

- Card JS exists in two locations:
  - `www/deye-energy-*.js`
  - `custom_components/deye_energy/www/deye-energy-*.js`
- **These mirrored JS files must remain byte-identical.** After changing a card, copy/sync both and verify with `cmp -s`.
- Keep resource revision/version references consistent when doing a release bump (`frontend.py`, `manifest.json`, docs/dashboard/examples as needed). Do not bump versions unless asked.
- Prefer minimal, targeted rerenders; avoid timers/subscriptions that cause unwanted in-page refreshes. Forecast card currently rerenders on signature changes (not on every hover state change), including the live probe temperature for the in-progress hour.
- **Power Flow mobile layout:** at `<=640px` the card switches via `window.matchMedia` to the dedicated portrait viewBox (PV/Battery top, Inverter centre, Grid/Home bottom, matching the desktop `left_right` positions) with compact nodes and the same flow renderer. Mobile links start at the centre of each entity's facing halo edge (PV/Battery bottom-centre, Grid/Home top-centre) and use cubic curves into wider side joins on the Inverter ring; preserve the sampled cubic geometry, arrowheads, glow-ball spacing and reverse-flow paths. Keep the breakpoint listener cleaned up in `disconnectedCallback`, and keep the desktop `cross` layout unchanged above 640px.
- **Power Flow desktop `left_right` curves:** links leave and enter each entity horizontally through its side edge and meet the Inverter ring radially at the wider side joins. Forward and reverse Grid/Battery flows use direction-aware cubic curves; preserve sampled cubic geometry, arrowheads and glow-ball spacing. Desktop `cross` links remain straight and radial.
- **Schedule mobile layout:** at `<=620px` the Manual Schedule and Deye Time Of Use tables stack into labelled two-column cards with full-width 44px/16px touch controls. Desktop drag handles stay for desktop; mobile edit mode uses Up/Down `data-manual-move` buttons calling the duration-preserving reorder logic. Keep existing desktop CSS rules and fixed column strings intact.
- **Forecast actual temperature curve:** the cyan actual hourly temperatures are presentation-only. Never overwrite forecast `daily[].hourly_temps_c` or feed actual probe temperatures into model inputs. The backend cache signature includes the local hour so hourly buckets and `today_detail` refresh at each hour boundary.
- **Tariff and distribution Octopus read-only data:** the main card renders BUY/SELL price-contract sections for every adapter and, for Octopus mappings, a read-only Octopus price data section reading the live state/attributes of the four mapped price entities. Keep it display-only: no inputs, no service calls, and graceful “Not configured”/missing/unavailable degradation.
- JS tests in `tests/test_*.js` are plain Node scripts (`node tests/test_forecast_card.js`).

## 5) Safety/control invariants (DO NOT BREAK)

These are product-safety behaviors; changing them requires explicit user request and careful review.

- **Deye control master gate:** no physical Deye write path may bypass the central Deye control guard.
- **Manual Schedule vs Physical TOU separation:**
  - Manual Schedule activation controls timed control source (manual rows).
  - Physical Deye TOU is edited directly/baseline; not auto-triggered by integration.
  - Inverter 6-range TOU limit applies to physical TOU, not manual schedule rows.
- **Fail-closed behavior** for missing/invalid critical data (SOC/price/physical readback/link state as applicable). Do not guess unsafe control actions.
- **TOU/manual-schedule writes:** diff-only, confirmed, rollback on failure as designed.
- **Inverter config writes:** confirmed, sequential, stop at first failure (no rollback) as designed.
- **Reverse sync:** may update only allowed physical schedule fields; must not overwrite mode/enabled/power/currents/logical thresholds.
- **`minimum_sell_soc` and `tou_soc` are different concepts** and must remain separate.
- **No silent unsafe defaults.** Missing entities should degrade capability visibility/behavior safely, not invent data.
- User-visible strings are English.

## 6) What can be changed (with care)

- Bug fixes, tests, docs, and feature code requested by the user.
- Pure forecast logic (`forecast.py`, `forecast_ai.py`) when behavior/tests/docs are updated together.
- Backend/frontend payload wiring when schema is kept compatible (or updated consistently across sensor/card/tests/docs).
- Add tests for regressions/new behavior.
- Refactors only when explicitly requested or required for the task; keep minimal and behavior-preserving.

## 7) What must NOT be changed without explicit approval

- **No HA deployment/sync:** do not copy to `/homeassistant/custom_components/deye_energy` or any live HA config path.
- **No HA restart/reload/reboot** and no service calls that change live system state unless explicitly requested.
- **No version bumps/tag/push/release** unless explicitly requested.
- **No secrets/credentials/tokens** in code, tests, logs, or docs. Never read/expose `secrets.yaml`.
- **Do not touch HA internal dirs** (`.storage`, `.cloud`, DB) or unrelated `/homeassistant` config.
- **Do not weaken safety guards** (Deye control gate, fail-closed checks, write confirmation/rollback semantics) as a shortcut.
- **Do not make networked/test behavior depend on live Home Assistant, real APIs, or real devices.** Tests must use local fixtures/mocks.
- **Do not add generated junk** (`__pycache__`, `.pyc`, temp artifacts) or modify unrelated files.
- **Do not hand-edit packaged artifacts outside source intent**; keep JS mirrors in sync.
- Avoid destructive git commands / reverting unrelated user changes.

## 8) Testing & validation

Run from repo root (`/homeassistant/deye-energy` in this workspace):

```bash
python3 -m compileall custom_components/deye_energy tests
python3 -m unittest discover -s tests
node tests/test_forecast_card.js
node tests/test_inverter_config_card.js
# run other relevant node tests for touched cards/JS
for f in tests/test_*.js; do node "$f"; done
```

Notes:
- `pytest` may not be installed in this environment; some tests (`tests/test_power_forecast.py`) are pytest-style. If pytest is unavailable, use `python3 -m unittest` where possible and/or run pytest-style tests with a local shim only for diagnosis (do not add shim files unless asked).
- Node is available for JS card tests.
- There is no live Home Assistant Python test harness here; do not claim HA runtime/integration tests passed unless actually run.
- For frontend JS changes: run relevant node tests and verify mirror equality:
  - `cmp -s www/deye-energy-forecast-card.js custom_components/deye_energy/www/deye-energy-forecast-card.js`
  - `cmp -s www/deye-energy-inverter-config-card.js custom_components/deye_energy/www/deye-energy-inverter-config-card.js`

## 9) Forecast-specific notes

- `forecast.py` = deterministic model math (HDD/weather slope, fit/residuals, walk-forward selection, hourly profile).
- `forecast_ai.py` = deterministic pure-Python ML/backtest helpers (no external ML deps, no threads).
- `manager.py` builds `power_forecast` payload (status, daily/totals, yesterday, today/today_detail, confidence/model metadata).
- `sensor.py` exposes payload attributes for cards/entities.
- `www/*forecast-card.js` renders chart/heatmap/today-yesterday detail and 7 per-day summary pills; keep hover interactions cheap (no full rerender per pointer move unless necessary).
- Recorded hourly temperature payloads: `yesterday.hourly_temps_c` holds yesterday's recorded hourly probe means; `today_detail.hourly_actual_temp` holds today's completed hourly means plus the probe's live state for the in-progress hour. They feed the card's cyan actual curve only, not the forecast model.
- When changing forecast behavior, update tests + `FUNCTIONALITY.md`/`README.md`/`CHANGELOG.md`/`RELEASE_NOTES.md` as appropriate for the release policy.

## 10) Release/versioning touchpoints (only when requested)

When a real version bump is requested, keep these consistent:
- `custom_components/deye_energy/manifest.json` (`version`)
- `custom_components/deye_energy/frontend.py` (`CARD_RESOURCE_REVISION` / resource URL version)
- `custom_components/deye_energy/manager.py` (`integration_version` payload)
- `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, dashboard/example revision refs
- `CHANGELOG.md` (full history) and `RELEASE_NOTES.md` (current release notes only)
- All 7 card `// Resource revision:` headers in both `custom_components/deye_energy/www/` and `www/`, plus `deye-energy-card.js` imports/description, `PF_RESOURCE_REVISION` in the Power Flow card, and the main-card version fallback/footer. Keep mirrored copies byte-identical.

## 11) Working style for agents

- Read before editing; make the smallest safe change.
- Inspect current `git status` first; do not revert unrelated local changes.
- Prefer `rg` for search, small targeted patches, and focused tests.
- After changes: report what changed, what was validated, and what was not run (e.g., no HA runtime restart/tests).
- If a change affects control safety, call it out explicitly.
