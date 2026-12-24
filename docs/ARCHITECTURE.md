# Deye Energy — Architecture

Durable, consolidated architecture reference for the **Deye Energy** Home Assistant
custom integration (`custom_components/deye_energy`). Read this before working in the
repo so you don't have to re-derive the module map.

- **Domain:** `deye_energy`
- **Current version:** `0.8.3.16` (source of truth: `custom_components/deye_energy/manifest.json`;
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
| `tests/` | 41 Python (`unittest`/pytest-style) + 39 JS (plain Node scripts) tests. |
| `dashboard/energy_manager.yaml` | Sample dashboard. |
| `docs/` | Assets (`banner.svg`) and this file. |
| `brand/` | 8 PNG assets (dark_icon, dark_logo, icon, logo variants + `@2x`). |
| `.github/` | CI (`workflows/validate.yml`, Python 3.12 / Node 22) and issue template config. |
| `hacs.json` | HACS manifest. |
| `references/` | Empty (0 entries). |
| `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `CONTRIBUTING.md` | User/developer docs. |

Backend totals 20,983 lines of Python (27 modules).

---

## 2. Module map (backend, descending by size)

| Module | Lines | Role |
| --- | --- | --- |
| `manager.py` | 11,205 | Central runtime / state machine: control gates, TOU/schedule decisions, sell-power gating, price/forecast orchestration, inverter reads/writes, caching. Largest and most sensitive file. |
| `config_flow.py` | 1,105 | Config/options flow and mapping/setup UI logic. |
| `price_sources.py` | 1,018 | Price contract v1 (`PRICE_CONTRACT_VERSION = 1`): adapter detection, per-day contract rebuild, interval helpers, canonical direction. |
| `tariffs.py` | 864 | Tariff engine and 30-minute profile handling. |
| `forecast_ai.py` | 843 | Deterministic pure-Python ML helpers: backtest, GBM challenger, features, conformal intervals, provider weighting, regime/outlier helpers. **No HA imports.** |
| `forecast.py` | 820 | Deterministic forecast math: HDD regression, sanitisation, walk-forward selection, hourly profile. **No HA imports.** |
| `entity_map.py` | 781 | Entity mapping/catalogue; source of truth for mapped HA entity IDs/defaults. |
| `__init__.py` | 753 | Integration setup, config-entry/runtime wiring, config migrations. |
| `inverter_provider.py` | 599 | Provider-specific behavior. |
| `sensor.py` | 361 | Forecast/schedule/status sensors exposing runtime payloads. |
| `frontend.py` | 359 | Static path/resource registration; `CARD_RESOURCE_REVISION = "0.8.3.16"`; `_async_register_static_path` (L55), `_async_reconcile_collection` (L149), `async_setup_frontend` (L348). |
| `performance.py` | 322 | Performance helpers. |
| `config_backup.py` | 312 | Config backup/restore via HA storage helpers. |
| `const.py` | 283 | Constants, config keys, provider/mode defaults, `DEFAULT_*` aliases resolving via `entity_map`. |
| `inverter_config.py` | 234 | Inverter config metadata/provider-specific behavior. |
| `history.py` | 205 | History handling. |
| `telemetry.py` | 166 | Telemetry helpers. |
| `number.py` | 163 | Number platform. |
| `tariff_catalog.py` | 159 | Tariff catalog loader (data: `tariff_catalog.json`). |
| `select.py` | 114 | Select platform. |
| `switch.py` | 100 | Switch platform. |
| `schedule_helpers.py` | 67 | Schedule helpers. |
| `binary_sensor.py` | 41 | Binary sensor platform. |
| `entity.py` | 39 | Shared entity base. |
| `entity_migration.py` | 37 | Entity migration helpers. |
| `button.py` | 33 | Button platform. |

Data/config assets under `custom_components/deye_energy/`:
`manifest.json`, `mqtt_entity_map.json`, `services.yaml`, `strings.json`, `tariff_catalog.json`.

---

## 3. Runtime architecture

### 3.1 Lifecycle

1. **Config/Options** — `config_flow.py` + `const.py` + `entity_map.py` (+ `mqtt_entity_map.json`).
   Users select provider/device/entities; entity IDs resolve through the mapping catalogue.
2. **Setup** — `__init__.py`: `async_setup` (L142), migrations `_migrate_24_to_25` (L217),
   `async_migrate_entry` (L243), `async_setup_entry` (L710).
3. **Runtime** — `manager.py` owns live state, schedules/TOU logic, safety gates,
   price/forecast inputs, writes to inverter entities, and cached payloads.
4. **HA entities/services** — `sensor.py`, `binary_sensor.py`, `switch.py`, `select.py`,
   `number.py`, `button.py` expose runtime state/actions. Sensors reflect runtime payloads;
   avoid heavy recomputation in entity properties.
5. **Frontend** — `frontend.py` + `www/*.js`; cards are vanilla custom elements (no build step),
   resource registered revisioned (`/deye_energy/...?v=...`).

### 3.2 Control gate stack (`manager.py`, verified anchors)

No physical Deye write path may bypass the central guard:

| Method | Line |
| --- | --- |
| `_ensure_control_active` | 654 |
| `_control_operation` (async context manager) | 659 |
| `_finish_control_operation` | 689 |
| `_set_control_transaction_snapshot` | 699 |
| `_control_rollback_scope` | 712 |
| `_guard_physical_write` | 766 |
| `_async_physical_service_call` | 797 |
| `_control_result_is_current` | 840 |
| `_control_transaction_is_stale` | 852 |
| `_async_persist_control_enabled` | 858 |
| `async_disable_control` | 861 |
| `async_enable_control` | 918 |

### 3.3 Sell-power / sell gating (`manager.py`)

| Member | Line |
| --- | --- |
| `max_sell_power_number` | 956 |
| `max_sell_power_range` | 986 |
| `validate_manual_sell_power_w` | 990 |
| `normalize_automatic_sell_power_w` | 1029 |
| `async_set_max_sell_power_number` | 1053 |
| `async_set_max_sell_power_number_if_needed` | 1068 |
| `_last_sell_block_signature` (state, L589; assigned 10590/10592) | 589 |

### 3.4 Decision engine (manual schedule vs physical TOU)

| Member | Line |
| --- | --- |
| `_tou_range_at_minute` | 2628 |
| `_physical_tou_soc_at_minute` | 2648 (also defined 7984 in the physical TOU engine block) |
| `active_decision_at_minute` | 2737 |
| `active_decision` | 2751 |
| `soc_diagnostics` (default `stale_after_seconds=900`) | 2906 |
| `active_decision_control_diagnostics` | 3953 |

Key rules:
- **Manual Schedule activation** controls the timed control source (manual rows).
- **Physical Deye TOU** is edited directly/baseline; not auto-triggered by the integration.
- The inverter's **6-range TOU limit** applies to physical TOU, not manual schedule rows.
- Physical TOU is 6 ranges; start/end minutes normalized modulo `MINUTES_PER_DAY`.

### 3.5 Write/apply API (`manager.py`)

| Method | Line |
| --- | --- |
| `async_set_work_mode` | 7160 |
| `async_set_work_mode_if_needed` | 7180 |
| `async_set_number` | 7198 |
| `async_set_select` | 7207 |
| `async_set_number_if_needed` | 7217 |
| `async_set_switch` | 7227 |
| `async_set_switch_if_needed` | 7236 |
| `async_set_time` | 7245 |
| `async_set_boolean_control` | 7277 |

### 3.6 Pending-control lifecycle (`manager.py`)

| Member | Line |
| --- | --- |
| `_start_schedule_input_listener` | 7554 |
| `_spawn_control_task` | 7653 |
| `_tou_transaction_lock_obj` (creation) | 8002 |

### 3.7 Forecast entry points (`manager.py`)

| Member | Line |
| --- | --- |
| `power_forecast` (dataclass field) | 529 |
| `power_forecast_items` | 5121 |
| `power_forecast_temperature_entity` | 5184 |
| `build_power_forecast` | 5627 |
| `integration_version` (hard-coded payload) | 4061 |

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

- `_SOLCAST_DAILY_FORECAST_STALE_SECONDS = 30 * 60 * 60` (L20)
- `_SOLCAST_TRACKING_STALE_SECONDS = 30 * 60` (L21)
- `_INVERTER_LINK_STALE_SECONDS = 600` (L30)
- `_INVERTER_LINK_UNAVAILABLE_TICKS = 2` / `_INVERTER_LINK_AVAILABLE_TICKS = 2` (L31–32)
- Measurement sources normalize to W/kWh with `stale_after_seconds=900` and **no zero fallback**.

---

## 5. Price/tariff layer

- `price_sources.py` — price contract version 1 (`PRICE_CONTRACT_VERSION = 1`, L17),
  `PriceInterval` (L58), `detect_source_adapter` (L75), `default_price_contract` (L101),
  `normalize_price_contract` (L175), `rebuild_price_contract` (L332),
  `migrate_legacy_price_contracts` (L451), `resolve_price_schema` (L509),
  `aggregate_hourly` (L831), `canonical_maps` (L1008).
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
  hover state change).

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
- `pytest` may not be installed; 9 test modules are pytest-style and fail under
  `unittest` discovery without it: `test_power_forecast.py`,
  `test_stage5g3b1_performance.py`, `test_stage5g3c_runtime_diagnostics.py`,
  `test_stage5g4i_soc_health.py`, `test_stage5g4k3_price_sources.py`,
  `test_stage5g4k3a_price_mapping.py`, `test_stage5g4k3e_v2_seller_tariffs.py`,
  `test_stage5g4k5_open_issues.py`, `test_stage5h3_solcast_consistency.py`.
- No live Home Assistant runtime/integration harness exists in this environment;
  never claim HA runtime/integration tests passed unless actually run.
- Tests must use local fixtures/mocks; never depend on live Home Assistant, real APIs,
  or real devices.
- For frontend JS changes, verify mirror equality with `cmp -s` (all 7 files currently pass).

---

## 9. Release/versioning touchpoints (only when explicitly requested)

- `custom_components/deye_energy/manifest.json` (`version`)
- `custom_components/deye_energy/frontend.py` (`CARD_RESOURCE_REVISION` / resource URL version)
- `custom_components/deye_energy/manager.py` (hard-coded `integration_version` payload, L4061)
- `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`
- `CHANGELOG.md` (full history) and `RELEASE_NOTES.md` (current release notes)
- Any card `// Resource revision:` headers/comments as used by this repo
  (incl. `www/deye-energy-main-card.js` version footer)

---

## 10. Agent working rules

- Read before editing; make the smallest safe change.
- Inspect `git status` first; do not revert unrelated local changes.
- No HA deployment/sync, no HA restart/reload, no version bumps, no secrets, no
  generated junk (`__pycache__`, `.pyc`), no weakening safety guards.
- Call out any change affecting control safety explicitly.