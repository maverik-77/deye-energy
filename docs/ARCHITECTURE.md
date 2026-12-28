# Deye Energy — Architecture

Durable, consolidated architecture reference for the **Deye Energy** Home Assistant
custom integration (`custom_components/deye_energy`). Read this before working in the
repo so you don't have to re-derive the module map.

- **Domain:** `deye_energy`
- **Current version:** `0.8.3.21` (source of truth: `custom_components/deye_energy/manifest.json`;
  mirrored by `CARD_RESOURCE_REVISION` in `frontend.py`)
- **Target platform:** Home Assistant (HACS/custom repo), local push/control around
  mapped Sunsynk/Deye MQTT/Modbus entities.
- **Target hardware:** built and tested for the **Deye SUN-16K-SG01LP1-EU**
  (single-phase, low-voltage hybrid) exposed through MQTT via the Sunsynk / mbusd
  add-on (Sunsynk/Deye MQTT profile). The entity mapping/catalogue and control
  logic are configured for this inverter. **Other Deye inverters/models will
  likely need configuration and entity-mapping adaptation to work correctly.**

---

## 1. Repository layout

| Path | Purpose |
| --- | --- |
| `custom_components/deye_energy/` | The integration as installed into HA (backend + packaged `www/`). |
| `www/` | Top-level copies of card JS used by tests/dev. **Must stay byte-identical** to `custom_components/deye_energy/www/` for the same card files. (The packaged copy additionally carries `pf-*.svg` power-flow assets.) |
| `tests/` | 42 Python (`unittest`/pytest-style) + 39 JS (plain Node scripts) test files. |
| `dashboard/energy_manager.yaml` | Sample dashboard. |
| `docs/` | Assets (`banner.svg`) and this file. |
| `brand/` | 8 PNG assets (dark_icon, dark_logo, icon, logo variants + `@2x`). |
| `.github/` | CI (`workflows/validate.yml`, Python 3.12 / Node 22) and issue template config. |
| `hacs.json` | HACS manifest. |
| `references/` | Empty (0 entries). |
| `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `CONTRIBUTING.md` | User/developer docs. |

## 2. Module map (backend)

| Module | Role |
| --- | --- |
| `__init__.py` | Integration setup, config-entry/runtime wiring, config migrations. |
| `binary_sensor.py` | Binary sensor platform. |
| `button.py` | Button platform. |
| `config_backup.py` | Config backup/restore validation (no HA imports). |
| `config_flow.py` | Config/options flow and mapping/setup UI logic. |
| `const.py` | Constants, config keys, provider/mode defaults, `DEFAULT_*` aliases resolving via `entity_map`. |
| `entity.py` | Shared entity base. |
| `entity_map.py` | Entity mapping/catalogue; source of truth for mapped HA entity IDs/defaults. |
| `entity_migration.py` | Entity migration helpers. |
| `forecast.py` | Deterministic forecast math: HDD regression, sanitisation, walk-forward selection, hourly profile. **No HA imports.** |
| `forecast_ai.py` | Deterministic pure-Python ML helpers: backtest, GBM challenger, features, conformal intervals, provider weighting, regime/outlier helpers. **No HA imports.** |
| `frontend.py` | Static path/resource registration (resource revision defined in `frontend.py`; version source of truth is `manifest.json`). |
| `history.py` | History handling. |
| `inverter_config.py` | Inverter config metadata/provider-specific behavior. |
| `inverter_provider.py` | Provider-specific behavior. |
| `manager.py` | Central runtime / state machine: control gates, TOU/schedule decisions, sell-power gating, price/forecast orchestration, inverter reads/writes, caching. Largest and most sensitive file. |
| `number.py` | Number platform. |
| `performance.py` | Performance helpers. |
| `price_sources.py` | Price contract v1 (`PRICE_CONTRACT_VERSION = 1`): adapter detection, per-day contract rebuild, interval helpers, canonical direction. |
| `schedule_helpers.py` | Schedule helpers. |
| `select.py` | Select platform. |
| `sensor.py` | Forecast/schedule/status sensors exposing runtime payloads. |
| `switch.py` | Switch platform. |
| `tariff_catalog.py` | Tariff catalog loader/refresh (data: `tariff_catalog.json`); HTTPS-only remote refresh, 1 MB cap. |
| `tariffs.py` | Tariff engine and 30-minute profile handling. |
| `telemetry.py` | Pure telemetry quality helpers (no HA imports). |

Data/config assets under `custom_components/deye_energy/`:
`manifest.json`, `mqtt_entity_map.json`, `services.yaml`, `strings.json`, `tariff_catalog.json`.

---

## 3. Runtime architecture

### 3.1 Lifecycle

1. **Config/Options** — `config_flow.py` + `const.py` + `entity_map.py` (+ `mqtt_entity_map.json`).
   Users select provider/device/entities; entity IDs resolve through the mapping catalogue.
2. **Setup** — `__init__.py`: `async_setup`, migrations `_migrate_24_to_25`,
   `async_migrate_entry`, `async_setup_entry`.
3. **Runtime** — `manager.py` owns live state, schedules/TOU logic, safety gates,
   price/forecast inputs, writes to inverter entities, and cached payloads.
4. **HA entities/services** — `sensor.py`, `binary_sensor.py`, `switch.py`, `select.py`,
   `number.py`, `button.py` expose runtime state/actions. Sensors reflect runtime payloads;
   avoid heavy recomputation in entity properties.
5. **Frontend** — `frontend.py` + `www/*.js`; cards are vanilla custom elements (no build step),
   resource registered revisioned (`/deye_energy/...?v=...`).

### 3.2 Control gate stack (`manager.py`)

No physical Deye write path may bypass the central guard:

- `_ensure_control_active`
- `_control_operation` (async context manager)
- `_finish_control_operation`
- `_set_control_transaction_snapshot`
- `_control_rollback_scope`
- `_guard_physical_write`
- `_async_physical_service_call`
- `_control_result_is_current`
- `_control_transaction_is_stale`
- `_async_persist_control_enabled`
- `async_disable_control`
- `async_enable_control`

### 3.3 Sell-power / sell gating (`manager.py`)

- `max_sell_power_number`
- `max_sell_power_range`
- `validate_manual_sell_power_w`
- `normalize_automatic_sell_power_w`
- `async_set_max_sell_power_number`
- `async_set_max_sell_power_number_if_needed`
- `_last_sell_block_signature` (state)

### 3.4 Decision engine (manual schedule vs physical TOU)

- `_tou_range_at_minute`
- `physical_tou_soc_at_minute` (public; `_physical_tou_soc_at_minute` delegates)
- `active_decision_at_minute`
- `active_decision`
- `soc_diagnostics` (default `stale_after_seconds=900`)
- `active_decision_control_diagnostics`

Key rules:
- **Manual Schedule activation** controls the timed control source (manual rows).
- **Physical Deye TOU** is edited directly/baseline; not auto-triggered by the integration.
- The inverter's **6-range TOU limit** applies to physical TOU, not manual schedule rows.
- Physical TOU is 6 ranges; start/end minutes normalized modulo `MINUTES_PER_DAY`.

### 3.5 Write/apply API (`manager.py`)

- `async_set_work_mode`
- `async_set_work_mode_if_needed`
- `async_set_number`
- `async_set_select`
- `async_set_switch`
- `async_set_time`
- `async_set_boolean_control`

### 3.6 Pending-control lifecycle (`manager.py`)

- `_start_schedule_input_listener`
- `_spawn_control_task`
- `_tou_transaction_lock_obj` (creation)

### 3.7 Forecast entry points (`manager.py`)

- `power_forecast` (dataclass field)
- `power_forecast_items`
- `power_forecast_temperature_entity`
- `build_power_forecast`
- `integration_version` (hard-coded payload)
---

## 4. Safety invariants (DO NOT BREAK)

- **Deye control master gate:** no physical write path may bypass `_guard_physical_write` / `_control_operation`.
- **Manual Schedule vs Physical TOU separation** (see §3.4).
- **Fail-closed** on missing/invalid critical data (SOC/price/physical readback/link state).
  Never guess unsafe control actions.
- **TOU/manual-schedule writes:** diff-only, confirmed, rollback on failure.
- **Inverter config writes:** confirmed, sequential, stop at first failure (no rollback).
- **Reverse sync** may update only allowed physical schedule fields; must not overwrite
  mode/enabled/power/currents/logical thresholds.
- **`minimum_sell_soc` and `tou_soc` are different concepts** and must remain separate.
- **No silent unsafe defaults.** Missing entities degrade capability visibility/behavior safely.
- User-visible strings are English.

### Runtime defaults (`manager.py`)

- `control_mode = "Schedule"`
- `min_sell_soc = 30` (field `min_sell_soc` / `minimum_sell_soc`)
- `price_sell_threshold = 0`
- `manual_sell_power = 3000`
- `default_sell_power = MIRRORED_MAX_SELL_POWER_W`
- `normal_profile_sell_power = 0`
- `default_work_mode = MODE_NORMAL_OPERATION`

### Staleness constants (`manager.py`)

- `_INVERTER_LINK_STALE_SECONDS = 600`
- `_INVERTER_LINK_UNAVAILABLE_TICKS = 2` / `_INVERTER_LINK_AVAILABLE_TICKS = 2`
- Measurement sources normalize to W/kWh with `stale_after_seconds=900` and **no zero fallback**.

---

## 5. Price/tariff layer

- `price_sources.py` — price contract version 1 (`PRICE_CONTRACT_VERSION = 1`),
  `PriceInterval`, `detect_source_adapter`, `default_price_contract`,
  `normalize_price_contract`, `rebuild_price_contract`,
  `migrate_legacy_price_contracts`, `resolve_price_schema`,
  `aggregate_hourly`.
- `tariffs.py` + `tariff_catalog.py` + `tariff_catalog.json` — tariff catalog and
  30-minute profile engine.

---

## 6. Forecast pipeline

1. `forecast.py` = deterministic model math (HDD/weather slope, fit/residuals,
   walk-forward selection, hourly profile). No HA imports.
2. `forecast_ai.py` = deterministic pure-Python ML/backtest helpers (no external ML deps,
   no threads). No HA imports.
3. `manager.py` builds the `power_forecast` payload (status, daily/totals, yesterday,
   today/today_detail, confidence/model metadata).
4. `sensor.py` exposes payload attributes for cards/entities.
5. `www/*forecast-card.js` renders chart/heatmap/today-yesterday detail and 7 per-day summary pills; keep hover
   interactions cheap (no full rerender per pointer move unless necessary).

Weather-compensated 7-day forecast, optional AI/champion-challenger helpers
(backtest + GBM challenger, conformal intervals, provider weighting, regime/outlier helpers).

Recorded hourly probe temperatures are presentation data only: `manager.py`
collects yesterday's hourly means and today's completed hourly means from
Recorder statistics plus the probe's live state for the in-progress hour, and
publishes `yesterday.hourly_temps_c` and `today_detail.hourly_actual_temp`.
These never replace forecast `daily[].hourly_temps_c` or model inputs. The
forecast cache signature includes the local year-month-day/hour so completed
hourly buckets and `today_detail` refresh at each hour boundary.

### 6.1 `forecast.py` symbols

| Symbol | Line |
| --- | --- |
| `DailySample` | 137 |
| `normalise_weather_slope_table` | 158 |
| `weather_slope_energy` | 195 |
| `daily_effective_hdd_from_hourly` | 243 |
| `hourly_usage_profile` | 274 |
| `FitResult` | 348 |
| `heating_degree_days` | 394 |
| `sanitise_samples` | 418 |
| `time_of_use_weights` | 540 |
| `walk_forward_residuals` | 582 |
| `select_model_by_walk_forward` | 617 |
| `select_fit_window` | 662 |
| `fit_daily_model` | 675 |

### 6.2 `forecast_ai.py` symbols

| Symbol | Line |
| --- | --- |
| `_best_split` | 106 |
| `_fit_tree` | 149 |
| `GradientBoostedRegressor` | 186 |
| `update_provider_scores` | 804 |
| `reconcile_totals` | 837 |

### 6.3 Today-overlay rules (forecast card)

- Today `forecast_remaining` = remaining-hours profile sum, **no nowcast scaling**.
- Re-forecasted total = `actual_so_far + forecast_remaining`.
- Difference = `(actual_so_far + forecast_remaining) - full-day forecast`.
- Status uses Yesterday tolerance logic.
- `point` = full daily total with no hourly distribution (switch-on/switch-off
  appliances); `24h` keeps the whole-day model with hourly distribution. The
  daily total combines both: hourly sum plus point items' daily totals.
- Recorded hourly temperature curves (yesterday and today's elapsed/current
  hours) are cyan `#8fd0ff`; forecast portions keep the temperature colour,
  missing hours split the line, and hover/legend identify actual points.

---

## 7. Frontend/card rules

- Card JS exists in two locations and must remain **byte-identical**:
  - `www/deye-energy-*.js`
  - `custom_components/deye_energy/www/deye-energy-*.js`
- Current card set (7 JS files): `deye-energy-card.js`, `deye-energy-forecast-card.js`,
  `deye-energy-graphs-card.js`, `deye-energy-inverter-config-card.js`,
  `deye-energy-main-card.js`, `deye-energy-power-flow-card.js`,
  `deye-energy-trigger-logs-card.js`.
- The packaged `www/` additionally carries `pf-*.svg` power-flow assets
  (dark/light variants for battery, grid, home, inverter, solar-pv); all
  are 256×256 viewBox SVGs embedding a 256×256 PNG raster.
- Mirror equality check:
  `cmp -s www/deye-energy-<card>.js custom_components/deye_energy/www/deye-energy-<card>.js`
- Keep resource revision/version references consistent when releasing:
  `frontend.py` (`CARD_RESOURCE_REVISION`), `manifest.json`.
- Prefer minimal, targeted rerenders; avoid timers/subscriptions that cause unwanted
  in-page refreshes. The forecast card rerenders on signature changes (not on every
  hover state change), including the live probe state for the in-progress hour.
- Power Flow mobile layout: at `<=640px` the card uses a `window.matchMedia`
  breakpoint listener to render the dedicated portrait viewBox (PV/Battery top,
  Inverter centre, Grid/Home bottom, matching the desktop `left_right`
  positions) with compact nodes and the same flow renderer. Mobile links start
  at the centre of each entity's facing halo edge (PV/Battery bottom-centre,
  Grid/Home top-centre) and use cubic curves into wider side joins on the
  Inverter ring, preserving sampled cubic geometry, arrowheads, glow-ball
  spacing and reverse-flow paths. The listener is removed on disconnect.
- Power Flow desktop `left_right` curves: links leave and enter each entity
  horizontally through its side edge and meet the Inverter ring radially at the
  wider side joins. Forward and reverse Grid/Battery flows use direction-aware
  cubic curves while keeping sampled geometry, arrowheads and glow-ball
  spacing. Desktop `cross` links remain straight and radial; all desktop
  coordinates above 640px are unchanged.
- Schedule mobile layout: at `<=620px` the Manual Schedule and Deye Time Of Use
  tables stack as labelled two-column cards with full-width 44px/16px touch
  controls. Manual Schedule edit mode uses Up/Down buttons on mobile and keeps
  desktop drag-and-drop and fixed-column CSS unchanged.

---

## 8. Testing & validation

Run from repo root:

```bash
python3 -m compileall custom_components/deye_energy tests
python3 -m unittest discover -s tests
node tests/test_forecast_card.js
node tests/test_inverter_config_card.js
for f in tests/test_*.js; do node "$f"; done
```

Notes:
- `pytest` may not be installed; 8 test modules are pytest-style and fail under
  `unittest` discovery without it: `test_power_forecast.py`,
  `test_stage5g3b1_performance.py`, `test_stage5g3c_runtime_diagnostics.py`,
  `test_stage5g4i_soc_health.py`, `test_stage5g4k3_price_sources.py`,
  `test_stage5g4k3a_price_mapping.py`, `test_stage5g4k3e_v2_seller_tariffs.py`,
  `test_stage5g4k5_open_issues.py`.
- No live Home Assistant runtime/integration harness exists in this environment;
  never claim HA runtime/integration tests passed unless actually run.
- Tests must use local fixtures/mocks; never depend on live Home Assistant, real APIs,
  or real devices.
- For frontend JS changes, verify mirror equality with `cmp -s` (all 7 files currently pass).

---

## 9. Release/versioning touchpoints (only when explicitly requested)

- `custom_components/deye_energy/manifest.json` (`version`)
- `custom_components/deye_energy/frontend.py` (`CARD_RESOURCE_REVISION` / resource URL version)
- `custom_components/deye_energy/manager.py` (hard-coded `integration_version` payload)
- `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`
- `CHANGELOG.md` (full history) and `RELEASE_NOTES.md` (current release notes)
- All 7 card `// Resource revision:` headers in both `custom_components/deye_energy/www/` and `www/`,
  `deye-energy-card.js` imports/description, `PF_RESOURCE_REVISION` in the Power Flow card, and the
  main-card version fallback/footer

---

## 10. Agent working rules

- Read before editing; make the smallest safe change.
- Inspect `git status` first; do not revert unrelated local changes.
- No HA deployment/sync, no HA restart/reload, no version bumps, no secrets, no
  generated junk (`__pycache__`, `.pyc`), no weakening safety guards.
- Call out any change affecting control safety explicitly.