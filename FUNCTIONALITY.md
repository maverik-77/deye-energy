# Deye Energy functionality reference

This document describes the functionality of the **Deye Energy** custom Home
Assistant integration as of version **0.8.3.21**.

It is a functional reference, not an installation changelog. For upgrade
history, see `CHANGELOG.md`; for installation steps, see `INSTALL.md`.

> **Target hardware:** this integration is built and tested for the **Deye
> SUN-16K-SG01LP1-EU** (single-phase, low-voltage hybrid) exposed through MQTT
> via the Sunsynk / mbusd add-on (Sunsynk/Deye MQTT profile). It is configured to
> work with that inverter's entity set/mapping. **Other Deye inverters/models will
> likely need configuration and entity-mapping adaptation to work correctly.**

> Safety model: Deye Energy controls an inverter. Physical writes require the
> Deye control switch to be enabled and active. Manual Schedule is independent
> from the six physical Deye Time Of Use (TOU) ranges and never auto-writes
> physical TOU slots.

---

## 1. What the integration does

Deye Energy combines:

- live inverter monitoring and mapping;
- a variable-row Manual Schedule;
- direct editing of six physical Deye TOU ranges where the selected inverter
  profile supports it;
- work-mode, sell-power and battery-control decisions;
- Octopus-style buy/sell tariff handling;
- energy-history tracking;
- trigger logs, diagnostics and safety fallbacks;
- a seven-day appliance power forecast fitted to Recorder history and the
  weather forecast;
- six Lovelace cards for control, graphs, power flow, forecast and inverter
  setup.

The integration exposes six Home Assistant platforms:

- `switch`
- `select`
- `number`
- `sensor`
- `binary_sensor`
- `button`

It requires Home Assistant **2026.6+**.

---

## 2. Supported inverter profiles

The integration uses provider profiles to translate stable logical modes into
provider-specific inverter options.

| Provider key | Label | Control behavior |
|---|---|---|
| `sunsynk` | Sunsynk | Full control; requires aux export switch |
| `lewa_reka` | ESPHome Deye Inverter — Lewa-Reka | Full control |
| `solarman` | Solarman | Full control |
| `deye_addon` | Deye Inverter MQTT | Read-only profile |
| `custom` | Custom mapping | Generic explicit mapping |

Important profile behavior:

- Logical manager modes are translated by `inverter_provider.py`.
- Sunsynk normal-mode technical options are `Essentials` and `Zero Export`.
- Lewa-Reka and Solarman use `Zero Export To Load` and `Zero Export To CT`.
- The `deye_addon` MQTT profile is read-only because the pinned MQTT revision
  does not expose complete native work-mode and six-slot TOU control.

---

## 3. Installation and frontend resource

Deye Energy can be installed as a HACS custom repository or by copying
`custom_components/deye_energy` into the Home Assistant configuration
directory. After installation, restart Home Assistant and add **Deye Energy**
from **Settings → Devices & services → Add integration**.

The integration registers the Lovelace module resource:

```yaml
lovelace:
  resources:
    - url: /deye_energy/deye-energy-card.js?v=0.8.3.21
      type: module
```

In storage-mode Lovelace, the integration creates, updates and deduplicates the
canonical resource automatically. In YAML mode it does not write the resource;
the YAML entry must be added manually.

The main card is an ES module entry point. It imports these card modules:

- `deye-energy-main-card.js`
- `deye-energy-inverter-config-card.js`
- `deye-energy-trigger-logs-card.js`
- `deye-energy-graphs-card.js`
- `deye-energy-power-flow-card.js`

The same JavaScript files are delivered from both:

- `custom_components/deye_energy/www/`
- `www/`

Both copies must remain byte-identical.

---

## 4. Configuration flow

The config flow walks through mapping and safety review steps:

| Step | Purpose |
|---|---|
| `user` | Choose integration name and provider |
| `mapping_mode` | Automatic discovery or manual entity selection |
| `inverter_device` | Restrict discovery to one HA device |
| `inverter` | Map core control and measurement entities |
| `provider_options` | Review provider-specific option values |
| `tou_1_3` / `tou_4_6` | Map six physical TOU slots |
| `energy_details` | Optional phase, string, battery and energy sensors |
| `prices` | Buy/sell price entities |
| `weather` | Hourly weather entity |
| `capabilities` | Read-only capability report |
| `inverter_power` | Maximum AC power ceiling |
| `summary` | Review mapped, skipped and missing entities |

Automatic mapping uses semantic token scoring over entity IDs and friendly
names. Vendor names are only a tie-breaker. Ambiguous matches are left empty
for review. Explicitly selecting an entity already assigned to another HA
device is treated as a hard safety error.

The options flow supports changing the provider. Re-running with
`mapping_mode: existing` is an intentional no-op that preserves current
mappings.

Key defaults include:

- provider: `sunsynk`
- DSO: `octopus`
- tariff plan: `intelligent_go`
- peak rate: `0.3281 GBP/kWh`
- off-peak rate: `0.066 GBP/kWh`
- off-peak window: `23:30–05:30`
- tariff mode: `automatic`
- grid sign: positive means import
- battery sign: positive means discharge
- maximum AC power: `16000 W`, capped at `30000 W`
- scheduler: disabled
- SOC guard: enabled
- price guard: disabled
- emergency stop: off
- control mode: `Schedule`
- minimum sell SOC: `30%`

---

## 5. Entity mapping and overrides

The integration ships with a bundled MQTT map:

- `custom_components/deye_energy/mqtt_entity_map.json`

User overrides are stored in:

- `deye_energy_entity_map.json`

Behavior:

- Config-entry mappings take precedence over bundled defaults.
- Invalid or unreadable overrides fail closed to the bundled map.
- Display overrides for Power Flow and Graphs are stored in the shared
  entity-map override file.
- Display writes are atomic using a temporary file and `os.replace`.

---

## 6. Services

Service definitions are in `custom_components/deye_energy/services.yaml`.
There are 25 services.

### 6.1 Direct control services

| Service | Fields | Behavior |
|---|---|---|
| `deye_energy.apply_settings` | `mode`, `sell_power` | Applies work mode and max sell power only |
| `deye_energy.manual_sell` | `sell_power` | Switches to Selling and applies manual sell limits |
| `deye_energy.charge_now` | — | Charges using existing inverter current limits |
| `deye_energy.stop_selling` | — | Latches control and applies saved defaults |
| `deye_energy.restore_defaults` | — | Applies saved default settings manually |
| `deye_energy.resume_manager` | — | Re-enables Schedule mode and scheduler after stop/emergency |
| `deye_energy.emergency_stop` | — | Immediately latches control and applies complete saved defaults |

Battery current limits are not changed by `apply_settings`; they are owned by
Inverter Configuration.

### 6.2 Tariff and profile services

| Service | Fields | Behavior |
|---|---|---|
| `save_tariff_settings` | `data` | Validates and saves DSO, tariff, price sources and sign conventions |
| `save_charge_profile` | `grid_charge_enabled`, `target_soc` | Saves the template used when a new Charging row is created |
| `save_normal_profile` | `physical_work_mode`, `sell_power`, `tou_soc` | Saves the Normal Operation template |
| `save_default_settings` | `mode`, `physical_work_mode`, `sell_power` | Saves fallback state without writing immediately |
| `refresh_tariff_catalog` | — | Refreshes the versioned tariff catalog; keeps last valid version on error |

These services do not overwrite existing Manual Schedule rows or physical TOU
slots. They affect future transitions or fallback behavior.

### 6.3 TOU and Manual Schedule services

| Service | Fields | Behavior |
|---|---|---|
| `set_tou_slot` | `slot`, and any supported slot fields | Diff-only write to one physical TOU slot |
| `save_manual_schedule` | `data` | Saves all Manual Schedule rows without activating them |
| `init_manual_schedule_from_tou` | — | Replaces Manual Schedule rows with the six physical TOU ranges |
| `activate_manual_schedule` | — | Makes Manual Schedule the timed control source |
| `deactivate_manual_schedule` | — | Keeps rows saved but inactive |

Manual Schedule rows:

- may be any number of rows;
- must cover all 24 hours;
- must not overlap or leave gaps;
- use whole-minute `HH:MM` boundaries;
- never write physical TOU slots automatically.

The `set_tou_slot` service writes only supplied fields. At least one field must
be provided. Start and End accept whole-minute `HH:MM` boundaries; half-hour
alignment is not required.

### 6.4 Inverter configuration and display services

| Service | Fields | Behavior |
|---|---|---|
| `get_inverter_configuration` | — | Returns groups, live values, metadata and writability |
| `apply_inverter_configuration_group` | `group`, `values` | Validates against live metadata and writes sequentially |
| `sync_inverter_datetime` | — | Writes HA time to the configured inverter datetime entity |
| `get_power_flow_display` | — | Returns effective Power Flow display configuration |
| `save_power_flow_display` | `data` | Saves Power Flow display overrides |
| `get_graphs_display` | — | Returns effective graph groups/charts/series |
| `save_graphs_display` | `data` | Saves Deye Energy Graphs display overrides |
| `restore_configuration_wiring` | `data` | Restores exported non-secret config-entry wiring; unknown/invalid keys are skipped and reported |

The display services write only their corresponding entity-map override
section.

---

## 7. Runtime manager behavior

### 7.1 Control gate

Physical writes require:

- `control_enabled == True`
- `control_status == "Active"`

Each physical control operation is bound to a UUID transaction ID and epoch.
Every physical service call is written to the trigger log and increments the
physical write counter.

When disabling:

- new writes are blocked while status is `Disabling`;
- the manager waits up to 30 seconds for active operations;
- after timeout it invalidates stale operations with:
  `Timed out after 30 s waiting for Deye control to finish. Previous operations were invalidated.`
- rollback is only allowed for an exact snapshot restoration during
  `Disabling`.

### 7.2 Availability

`data_available` requires work mode and max sell power, plus the aux export
switch where the provider needs it. SOC and price are intentionally excluded so
that Zero Export does not become globally non-executable.

`required_entities_complete` additionally requires battery SOC.

### 7.3 Tick loop

The manager tick:

- updates energy samples;
- updates weather hourly and refits the appliance power forecast whenever the
  cached daily weather forecast changes (a forced refit follows every weather
  refresh, and the local hour is part of the cache key so completed hourly
  probe/energy buckets and `today_detail` refresh at each hour boundary);
- reconciles TOU state;
- refreshes tariffs;
- syncs inverter datetime when required;
- branches by control mode;
- skips writes when read-only, inverter unavailable or control disabled.

Ticks are aligned to minute boundaries using
`async_track_time_change(..., second=0)`, with a one-minute interval fallback.

### 7.4 Startup and migrations

The integration performs one-time install setup where it best-effort sets
**Start battery discharge capacity** to `10%`, persists a done flag, and
retries later if the entity is unavailable.

Migrations include:

- moving older read-only `deye_addon` entries to writable `sunsynk` when
  matching entities exist;
- defaulting pre-provider entries to `lewa_reka`;
- migrating legacy price contracts with stable registry bindings;
- filling missing Sunsynk TOU fallbacks;
- history migration to `HISTORY_SCHEMA_VERSION = 4`.

Performance instrumentation code exists but is intentionally dormant in
production.

---

## 8. Manual Schedule

Manual Schedule is the integration’s independent logical scheduler.

Features:

- variable number of rows;
- whole-minute `HH:MM` boundaries;
- row modes: Normal Operation, Charging, Selling;
- rows can be active or inactive;
- activation is explicit;
- active rows drive minute-boundary decisions;
- Manual Schedule never auto-writes physical TOU ranges;
- Manual Schedule never writes battery charge/discharge/grid-current limits;
- Manual rows use `minimum_sell_soc` for Stop selling at SOC;
- legacy `tou_soc` on manual rows is ignored.

The UI validates contiguous 24-hour coverage and save-before-activate ordering.
One footer **Edit rows** / **Done editing** control toggles every row, while
delete and drag handles appear only during editing. Dragging a row keeps that
row's duration and recomputes contiguous boundaries from `00:00`. Edit mode uses
fixed-width columns and 28 px controls so fields stay aligned and do not overlap.
At widths of 620 px or less, both the Manual Schedule and Deye Time Of Use
tables stack each row as a two-column labelled card instead of scrolling
horizontally. Mobile fields use full-width 44 px touch controls with 16 px input
text; the desktop drag handle is hidden and replaced by Up/Down row buttons
that use the same duration-preserving reorder logic. Read-only Action cells are
hidden on mobile, while Add row, Edit rows, Save, remove and validation remain
available.

Manual Schedule page messages, including the active banner and the Save,
Save and re-apply, Enable and Disable status text, describe rows as applying to
the inverter; they do not reference physical TOU. After Save, Save and re-apply,
Enable or Disable, the card keeps the saved rows on screen and then refreshes
from the latest `sensor.deye_energy_dashboard_state` snapshot, so the page does
not keep showing the previous schedule until a reload. A background refresh still
re-renders when the backend schedule changes but leaves unsaved row edits intact
while editing is in progress.

---

## 9. Physical Deye Time Of Use

Physical TOU is direct inverter configuration. It has exactly six ranges.

Behavior:

- edited in the **Deye Time Of Use** tab or through `set_tou_slot`;
- first From and last To are fixed at `00:00`;
- each To value follows the next range’s From;
- save validates full-day coverage and entity writability;
- refresh reloads live values and discards local edits;
- refresh does not write to the inverter;
- save is disabled for read-only providers;
- save is disabled while control is not Active;
- save is disabled during local save or a pending backend TOU write.

At widths of 620 px or less the six rows render as stacked labelled cards with
fixed boundary values, full-width touch controls and the same Edit, Cancel,
Save and Refresh actions; no horizontal scrolling is required.

Physical TOU remains independent from Manual Schedule.

---

## 10. Profiles and defaults

The integration stores templates for:

- Charging;
- Normal Operation;
- default fallback state.

Templates are:

- validated against live entity metadata;
- saved durably with rollback on save failure;
- copied only when a new mode is selected;
- not applied retroactively to existing rows or TOU slots.

Fresh installs use:

- `0 W` default sell power;
- grid charging enabled;
- `100%` charge target.

Earlier installs receive a one-time `sa_defaults_v1` migration.

Battery current limits are owned exclusively by Inverter Configuration.

---

## 11. Home Assistant entities

All entities use:

- unique ID: `<entry_id>_<key>`
- suggested object ID: `deye_energy_<key>`
- device: **Deye Energy**
- manufacturer: **Deye**
- model: **Deye Energy**

Manager sensors mark attributes unrecorded to avoid duplicating large live
payloads in Recorder.

### 11.1 Sensors

Status and decision sensors include:

- `manager_status`
- `planned_manager_action`
- `executed_manager_action`
- `decision_reason`
- `last_applied_at`
- `mapping_status`
- `diagnostics`
- `trigger_log`
- `target_mode`
- `target_sell_power`
- `last_action`
- `dashboard_state`

Live measurements and derived sensors include:

- `battery_soc`
- `pv_power`
- `load_power`
- `battery_power`
- `grid_power`
- `energy_price`
- `current_work_mode`
- `current_sell_power`

Price sensors include:

- `sell_price_today`
- `sell_price_tomorrow`
- `buy_price_today`
- `buy_price_tomorrow`

Environment and tariff sensors include:

- `daily_pv_production`
- `weather_forecast`
- `tariff_status`

Power forecast sensors include:

- `power_forecast_today` — `sensor.deye_energy_power_forecast_today`, kWh;
- `power_forecast_tomorrow` — `sensor.deye_energy_power_forecast_tomorrow`,
  kWh;
- `power_forecast_7_days` — `sensor.deye_energy_power_forecast_7_days`, kWh.

The forecast items are exactly the custom rows in the Power Flow **Home** node,
so adding, renaming, reordering or removing a Home row redefines the forecast.
Each Home row carries a **Weather dependent** checkbox:

- - ticked rows are fitted as `a + b × HDD` with
  `HDD = max(0, 15.5 °C − daily mean temperature)`, using the slope only when
  the fit is positive and R² clears 0.25, otherwise falling back to the window mean;
- a global **Weather slope** table (Inverter configuration → Weather slope, stored in `power_flow_display.weather_slope_table`) makes that temperature response nonlinear by band. It computes an effective HDD as `Σ multiplier × degrees_in_band` and predicts `intercept + slope × effective_hdd`, so colder bands can contribute more per degree than milder bands (multiplier 1.0 = linear). The default curve is used when no table is stored. The editor is the last top-level Inverter configuration tab; its graph previews the per-degree multiplier with a crosshair/value overlay that updates in place without rerendering the card.
- unticked rows are never regressed; they are forecast from their own recent
  usage mean, so a load with no real weather response is not over-fitted.

The model fits the last 60 complete days of daily Recorder statistics. Model
selection and the drift correction now use a 10-fold walk-forward validation:
the last days are predicted from fits that exclude each held-out day, so
residuals are out-of-sample and a weather model must beat the flat mean on
held-out MAE (by at least 5 %) as well as passing the normal R²/day-count gate.
A capped, recency-weighted residual correction absorbs drift, and predictions are
clamped at zero. The history temperature probe is configured under Inverter configuration →
Weather slope (default `sensor.apollo_temp_1_95d600_temperature_probe`); future days
use the daily `weather.home` forecast.

A Home row may point at a power sensor or an energy meter. A daily energy value
is read from the meter's `change` when it exists, otherwise from the power
sensor's daily `mean` integrated over 24 hours (`mean W × 24 / 1000`). Both were
verified to agree within about 1 % for the air-conditioning circuits. Hourly
Recorder statistics from the last 28 days also teach each item's normalised
24-hour time-of-use shape, separately for weekdays and weekends, with smoothing
toward a flat profile so a short history cannot overfit. That learned shape is
multiplied by the weather-driven hourly factor when building the hourly forecast
profile; it never changes the predicted daily total. When a day has only partial
hourly temperatures, known hours keep their weather factor and unknown hours use
the mean known-temperature weight; a row whose selected fit is not
weather-sensitive uses a flat hourly base. Missing hourly temperatures therefore
cannot inflate cold/evening hours or change the predicted daily total.

Daily values are sanitised before fitting: non-positive or non-finite changes,
rows without a temperature (for weather-dependent items) and outliers beyond a
modified z-score of 3.5 with a ratio guard are dropped, so a meter reset cannot
skew the fit. A second pass compares each day against the model's own prediction
for that day's temperature, so a genuinely high-use cold day is kept while an
implausible spike is rejected.

Yesterday is also hindcast for comparison with the recorded actual. Each item is
refitted without yesterday's sample and evaluated with yesterday's measured mean
temperature (plus the same capped residual correction), so the actual is never
compared with a prediction that already contained it. The forecast total in the
comparison covers the same items as the actual total, and the `complete` flag is
false when an item with a recorded actual has no hindcast. A weather-sensitive
item cannot be hindcast when the probe has no reading for yesterday; such an
item reports `null` rather than a flat-mean substitute.

Forecast values are `unknown` until the first successful publication. The
sensors carry their payload as unrecorded attributes:

- today/tomorrow: `status`, `generated_at`, `weather_entity`,
  `temperature_entity`, `fit_days`, `row` (the day's date, condition, mean
  temperature, total and per-item values), `devices` and `errors`;
- next 7 days: the same metadata plus `fit_start`, `fit_end`, the full `daily`
  list, `totals`, `week_total`, `yesterday` (the previous day's recorded date,
  total and per-item actuals, plus a `forecast` block with the per-item
  hindcast, its comparable total, a `complete` flag and the day's mean
  temperature), `devices` and `errors`. `yesterday` also carries
  `hourly_temps_c` with the probe's recorded hourly means for that day when
  available, and `today_detail.hourly_actual_temp` carries today's completed
  hourly means plus the probe's live state for the in-progress hour; these are
  presentation data and do not alter the forecast model inputs.

`status` is one of `ok`, `no_weather` (no daily forecast, or one without
temperatures), `insufficient_history` (no usable statistics) or `error`. Each
`devices` entry reports `key`, `label`, `entity`, `weather_dependent`, `slope`,
`intercept`, `r2`, `mae`, `days_used`, `mean_kwh`, `weather_sensitive`,
`bias_kwh`, `fit_window_days`, `rejected_days` and the first few rejected days.

Optional detail sensors include PV string, battery, grid phase, load phase,
daily energy and inverter temperature sensors.

### 11.2 Numbers

| Entity | Range / step |
|---|---|
| `minimum_sell_soc` | 0–100, step 1, `%` |
| `minimum_sell_price` | 0–5, step 0.01, `GBP/kWh` |
| `manual_sell_power` | 0–16000, step 100, W |
| `default_sell_power` | 0–16000, step 100, W |
| `charge_profile_target_soc` | 0–100, step 1, `%` |
| `normal_profile_sell_power` | 0–16000, step 100, W |
| `normal_profile_tou_soc` | 0–100, step 1, `%` |

### 11.3 Selects

| Entity | Options |
|---|---|
| `control_mode` | Schedule, Manual Sell, Stop Sell, Protect Battery, Charge Battery |
| `default_work_mode` | Normal Operation, Selling |
| `normal_profile_mode` | Provider-specific English labels |

### 11.4 Switches

| Entity | Purpose |
|---|---|
| `control` | Master hardware control gate |
| `scheduler_enabled` | Enables timed schedule decisions |
| `soc_guard_enabled` | Enables SOC safety guard |
| `price_guard_enabled` | Enables price safety guard |
| `emergency_stop` | Emergency stop latch |
| `charge_profile_grid_enabled` | Allows grid charge in new Charging rows |

### 11.5 Binary sensors

| Entity | Meaning |
|---|---|
| `sell_allowed` | Selling is permitted |
| `charge_allowed` | Charging is permitted |
| `soc_guard_ok` | SOC guard passes |
| `price_guard_ok` | Price guard passes |
| `scheduler_running` | Scheduler, control, data, mode and emergency conditions are satisfied |

### 11.6 Buttons

| Entity | Action |
|---|---|
| `apply_schedule` | Apply schedule |
| `manual_sell` | Manual sell |
| `charge_now` | Charge now |
| `stop_selling` | Stop selling |
| `restore_defaults` | Restore defaults |
| `resume_manager` | Resume manager and schedule |
| `emergency_stop` | Emergency stop |

---

## 12. Prices, tariffs and currency

Price contracts are versioned and fail closed.

Supported units and bases:

- `GBP/kWh`
- `GBP/MWh`
- `gross`
- `net`

Supported scopes:

- `all_in_variable`
- `energy_only`
- `partial`

Supported adapters:

- `octopus_energy`
- `generic`
- `custom`

Supported roles include:

- `retail_buy_all_in`
- `energy_only`
- `market_reference`
- `prosumer_sell`
- custom roles

Supported schemas include:

- `octopus_rates_v1`
- `start_end_price_v1`
- `timestamp_price_v1`
- `octopus_rate_window_v1`

Parsers reject overlaps and incomplete hours, then emit normalized
`final_price_gbp_kwh` rows. Unknown units, bases, roles or semantics block
planning.

Octopus handling:

- forced gross, all-in variable and `GBP/kWh`;
- 30-minute source rates are averaged into hourly rows;
- `value_inc_vat` is used;
- no fallback to numeric state;
- distribution is added only where contract semantics require it.

The bundled tariff catalog is `tariff_catalog.json`:

- `schema_version: 2`
- `catalog_version: 2026.11.09.1`
- effective `2026-09-28`
- valid to `2027-09-27`
- Intelligent Go seller tariff: peak `0.3281`, off-peak `0.066`

Catalog refresh is bounded to 90 days and 1,000,000 bytes, validates before
activation, and keeps the last known good version on error.

Known tariff limitations:

- standing charge is not modelled;
- the displayed tariff profile uses fixed 30-minute rows, while runtime pricing
  remains minute-exact;
- there is no manual flat export rate;
- Intelligent Octopus Go dispatch slots are not used for pricing;
- bundled/default off-peak is `23:30–05:30`.

---

## 13. Energy history and telemetry

Energy history includes:

- last 288 detailed samples;
- compact algorithm/archive samples;
- schema version 4;
- compact format version 2.

Telemetry data quality scores:

| Score | Meaning |
|---|---|
| `100` | good |
| `70` | degraded |
| `40` | low |
| `0` | unavailable |

Hourly balance compares:

```text
pv + imported + discharged  vs  load + exported + charged
```

Status thresholds:

- `ok` at or below 10%;
- `warning` at or below 25%;
- `inconsistent` above 25%.

Schedule helpers retained after optimizer removal:

- `quantize_power_w`
- canonical SHA-256 `snapshot_id`

---

## 14. Trigger logs

The trigger log backend uses a HA `Store` key scoped to each config entry.

Retention:

- 30 days;
- 5000 entries;
- oldest entries pruned after limits.

The Trigger Logs card provides:

- filters: `1h`, `2h`, `today`, `24h`, `7d`, `30d`;
- 20 entries per page;
- Previous/Next paging;
- sortable columns: Time, Input / trigger, Status / source;
- timestamps in the Time column follow the Power Flow `date_format` setting
  (`DD/MM/YYYY` default, or `DD/MM`), followed by `HH:MM:SS`;
- default sort: newest time first;
- compact rows;
- inline success/failure and source details.

Inverter datetime sync and one-time startup capacity writes are not logged as
physical control triggers.

---

## 15. Diagnostics and `dashboard_state`

`sensor.deye_energy_dashboard_state` is the neutral dashboard/display snapshot
entity, exposed with the friendly name `Dashboard state`. It is not an AI
feature or optimizer input. It replaces the former `AI state` entity; the
registry unique ID is unchanged so Home Assistant migrates the existing entity
on startup rather than creating a duplicate.

The payload can include:

- Manual Schedule;
- Power Flow display;
- Graphs display;
- weather;
- tariff;
- daily and monthly summaries;
- last 288 energy samples;
- current-hour partial context;
- live state values.

Full diagnostics include:

- provider and mapping status;
- control lifecycle state;
- capabilities;
- mapping plan;
- power limits;
- TOU transaction state;
- reverse-sync state;
- reconciliation state;
- physical TOU snapshot;
- active decision diagnostics;
- SOC semantics;
- profiles;
- history schema version;
- optional entities;
- data quality;
- weather and tariff status.

The TOU capability matrix exposes each of the six slots with:

- `start`
- `end-as-next-start`
- `soc`
- `grid_charge`
- `mode`
- `charge`
- `sell`
- `power`
- `voltage`
- `out_power = False`

It also reports read-only and master-control blockers.

---

## 16. Lovelace cards

Five custom cards are registered.

| Element | Purpose |
|---|---|
| `custom:deye-energy-card` | Main Energy Manager card |
| `custom:deye-energy-inverter-config-card` | Inverter, Power Flow and Graph configuration |
| `custom:deye-energy-trigger-logs-card` | Trigger log viewer |
| `custom:deye-energy-graphs-card` | History graphs |
| `custom:deye-energy-power-flow-card` | Animated power-flow diagram |

### 16.1 Main Energy Manager card

Panels include:

- prices;
- Schedule page with **Manual schedule**, **Deye Time Of Use**,
  **Tariff and distribution** and **System and diagnostics** tabs.

**Tariff and distribution** contains the tariff provider, plan and manual rate
settings, plus read-only BUY/SELL price-contract details for every adapter.
When an Octopus Energy adapter is mapped it also shows a read-only **Octopus
price data** section with one panel per buy/sell today/tomorrow slot, reading
the live state of the mapped entity: current price and unit, validity window
(`start`/`end`), tariff, MPAN, serial number, export/smart-meter/capped/
intelligent-adjusted flags, day minimum/maximum/average rates and price cap.
Unmapped slots say “Not configured”; missing or unavailable entities are
reported as such. The section is display-only and calls no services.
**System and diagnostics** includes:

- export/import configuration (editable settings, tariff, physical TOU, manual schedule rows/active state, Power Flow display, Graphs display, and non-secret configuration-entry wiring such as entity mappings/provider/mode/work-mode labels);
- create/restore local browser backup (same payload as export/import);
- restore defaults;
- physical TOU read-back;
- capability matrix.

There is no separate Mode, profile-form, mapping or history overlay in the
current card.

### 16.2 Inverter Configuration card

Top-level tabs:

- **Inverter configuration**
- **Power flow**
- **Graph config**
- **Weather slope**

Inverter configuration sub-tabs:

- Inverter
- Grid
- Battery settings in inverter
- Battery settings
- Mode & control
- Specification
- Voltages
- Power
- Battery
- Energy

Power Flow sub-tabs:

- General
- PV
- Grid
- Inverter
- Battery
- Home

Graph config sub-tabs are generated from saved graph groups.

Behavior:

- live values load on each access;
- Refresh live values reloads manually;
- unmapped/unavailable fields are read-only and labelled;
- the Inverter tab section is titled `Inverter config`, and its work mode field is labelled `Load limit`;
- each editable group has its own Apply button (the Inverter tab button reads `Apply to Inverter`);
- values are prevalidated against live `min`, `max`, `step` or `options`;
- confirmation shows Field, Previous and New;
- writes run sequentially and stop at the first failure;
- successful writes refresh live values;
- inverter time sync shows inverter and HA time with Sync now.

The top-level and level-2 tabs use tab-strip styling with a connected active
tab and an accent indicator: level-1 tabs stay blue and level-2 tabs use an
amber/orange accent. The internal duplicate Power Flow and Graph config
subtab rows were removed; the main level-2 row is the only navigation row.

### 16.3 Deye Energy Graphs card

Features:

- default range `24h`;
- ranges `5min`, `1h`, `6h`, `24h`, `7d`, `30d`, `1y`;
- x-axis ticks switch to `hh:mm:ss` when the visible span is 10 minutes or less;
- custom From/To range;
- groups: Power flow, Inverter, Grid, Load, Battery;
- saved graph display overrides replace built-in defaults;
- disabled groups/charts/series are hidden;
- hover readout shows time and values; the timestamp follows the Power Flow
  `date_format` setting (`DD/MM/YYYY` default, or `DD/MM`), while x-axis tick
  labels stay time-only;
- default series color `#5bc0ff`.

Custom date inputs survive rerenders. The Clear button clears both custom
dates. Selecting a range pill clears custom date inputs. Range pills stay blue;
metric-group tabs use the amber/orange level-2 accent.

### 16.4 Power Flow card

Nodes:

- PV
- Grid
- Inverter
- Battery
- Home

Layouts:

- `cross` default;
- `left_right`.

Rendering features:

- straight links in cross layout;
- curved links in left-right layout that leave and enter each entity
  horizontally through its side edge and meet the Inverter ring radially at the
  wider side joins; forward and reverse flows use their own direction-aware
  curves;
- glowing active links;
- arrowheads aligned to the target end of flow lines;
- evenly spaced moving glow balls whose spacing follows the path length;
- summary chips rendered below the power flow diagram;
- node detail rows;
- consumer tiles including optional untracked `rest` load;
- battery SOC shown as an opaque, code-drawn 10-segment bar (each segment
  10%, coloured red 0–20%, amber 20–50%, green 50–100%) covering the
  artwork's own battery fill, in an extended gauge window (light
  `top: 45.3%`, `height: 25.9%`; dark `top: 45.7%`, `height: 27%`) with no
  inset padding so the segments fill the full gauge height, with one-decimal
  SOC and theme-aware or sun-driven node artwork (`theme` or `sun`); the
  battery node shows no Charging/Discharging text — the sign of the watts
  value shows direction;
- inverter temperature/status rows centered in the inverter ring;
- `hass-more-info` on node/value clicks;
- warning list for missing or unavailable core entities.

Periods are restricted to:

- Power
- Today

The Power and Today buttons sit in a single subtle segmented pill track
(translucent background, hairline border, 4px padding) that reads as one
segmented control. At widths of 640 px or less the period row flows above the
SVG inside the same frame instead of being absolutely positioned, so both
pills stay visible and full-size on phones. The desktop offsets and the
left-to-right centring transform are reset in that layout, and the row is
margined off the frame edge. Both the `cross` and `left_right` layouts use
the same mobile rule.

At widths of 640 px or less the card renders a dedicated portrait diagram in a
460-wide viewBox rather than scaling down the 1200-wide desktop canvas: PV and
Battery sit side by side on top, the Inverter ring is centred, and Grid and Home
sit side by side underneath, matching the desktop `left_right` positions. Node
cards use compact padding and icons with a
22 px value size, the mobile frame has no forced 1100 px minimum height, and
links start at the centre of each entity halo edge facing the Inverter
(PV/Battery bottom-centre, Grid/Home top-centre) and curve into the wider side
joins on the Inverter ring using sampled cubic flow geometry, arrowheads,
moving glow balls and filters. Grid export and battery charging reverse the
curve direction while keeping the same endpoints. Mobile line strokes are slightly thicker, the line-glow filter covers the portrait
viewBox, and the desktop `cross` and `left_right` coordinates are unchanged
above 640 px.
While connected the card listens to `matchMedia('(max-width: 640px)')`,
re-renders when crossing the breakpoint, and removes the listener on
disconnect.

Summary chips include:

- Overall grid
- Electricity
- Gas
- Export
- backend-configured extra chips

Each summary widget is a compact single-row chip: the title stays on the same
row as its values, with no stacked title row or vertical margin.

Entity precedence:

1. card config;
2. backend Power Flow display settings;
3. built-in defaults.

Power Flow display configuration supports:

- layout selection;
- artwork mode: `theme` (default) or `sun`;
- date format: `DD/MM/YYYY` (default) or `DD/MM`;
- entity overrides;
- extra node detail rows;
- extra summary chip rows;
- color validation;
- up to 20 extra rows.

### 16.5 Trigger Logs card

See section 14.

### 16.6 Forecast card

`custom:deye-energy-forecast-card` visualises the three power forecast sensors.

Features:

- one stacked daily bar segment per Power Flow Home item, with a colour per item;
  the segments of a day share one rounded clip and a subtle top highlight, so
  the day reads as a single bar rather than a stack of rounded pills;
- an **actual yesterday column** ahead of the seven forecast days, drawn as
  dimmed versions of the same item colours (not a separate pattern) with its own
  total so it reads as recorded rather than forecast and shares the forecast kWh
  scale for direct comparison;
- a gentle pulse on today's bars (suppressed under `prefers-reduced-motion`);
- a hover (or tap) tooltip listing every Home item's value for the hovered day,
  the day total and the temperature (actual vs forecast for yesterday);
- compact X/Y axis labels and a thin temperature line (cream `#FEF3C7` in dark
  mode, white `#FFFFFF` in light mode, so it crosses the bars cleanly);
  stacked bar segments carry a 1px chart-background stroke for crisp edges; a
  subtle right-hand °C axis (rounded 5°C steps, e.g. 0°C to 15°C) makes the
  temperature curve readable against a real scale, and the left kWh axis
  mirrors it with tick marks and a `kWh` header. The chart is 240px tall
  with bars at 54% of each day slot; the hourly temperature line spreads
  over the full slot width as one continuous polyline joined across days
  (missing hours break it rather than inventing a value), with tiny
  actual/forecast mean dots. Yesterday's recorded hourly probe temperatures
  draw the actual curve across its column, and today's elapsed hours use the
  recorded hourly temperatures from the probe with the in-progress hour taking
  the probe's live state; recorded portions are cyan `#8fd0ff` while forecast
  portions keep the temperature colour, and gaps still split the line. Hover
  readouts label points `actual` or `forecast`, the hover dot switches to
  cyan on actual points, and the Today summary reports Actual and
  Forecast temperature ranges separately when both exist. A compact
  inline legend centred below the chart names the stacked device colours,
  the temperature line and the cyan **Actual** line; the crosshair and
  tooltip update in place. The crosshair and temperature dot follow the pointer
  continuously (temperature interpolated between hourly points) and the
  tooltip is steered clear of the on-chart temperature readout; the legend
  strip sits inside the chart's bordered surround;
- theme-aware bar colours: each Home item's **Dark colour** and **Light colour**
  are editable in Power Flow -> Home ("Additional data shown in the home node")
  and the stacked bars (and legend, tooltip and overlays) pick the one matching
  the artwork source — Power Flow -> General -> Node artwork -> Artwork source
  (`theme` follows `hass.themes.darkMode`; `sun` follows sunrise/sunset, falling
  back to the theme when `sun.sun` is unavailable). The heatmap theme,
  temperature line and hover tones use the same artwork source; defaults are
  Left AC `#38BDF8`/`#0284C7`, Right AC
  `#6366F1`/`#4F46E5`, UniFi `#2DD4BF`/`#0D9488`, Washing `#FBBF24`/`#D97706`
  and Dryer `#FB7185`/`#E11D48`;
- usage modes combine at day level: `24h` items are distributed hourly via the
  learned time-of-use profile, while `point` items (switch-on/switch-off
  appliances) forecast their full fitted daily total with every hourly cell
  at zero; each day's total is the hourly sum plus point items' daily totals;
- temperature markers: forecast mean line for forecast days, and on yesterday
  the measured actual mean alongside the mean that was forecast for that day;
- day labels follow the Power Flow `date_format` setting (`DD/MM/YYYY` default,
  or `DD/MM`), rendered as weekday plus date (e.g. `Fri 11/12/2026`);
- daily mean-temperature overlay derived from the weather forecast high/low;
- a **Yesterday** pill with the previous day's recorded actual total, styled
  separately from the forecast pills, the total that was forecast for the same
  day and whether the actual came in higher, lower or in line with it;
- clicking or tapping the Yesterday pill opens a **device detail overlay**: a
  table of each Home item's forecast, actual and signed difference with a
  status badge, a totals row and a summary naming every item that missed the
  forecast;
- all four headline pills use a compact label/value header row with condensed secondary lines;
- a **Today** pill showing **actual usage so far + forecast for the remaining day**: the primary value is actual-so-far, with remaining and projected (blended) totals combined on one compact line plus a thin horizontal progress bar for actual vs projected usage (e.g. 7.89 kWh of 18.01 kWh = 43.8%). The pill also shows the day's weather condition with a representative MDI `ha-icon` weather icon and temperature range/mean. Clicking/tapping opens a Today detail overlay with per-item actual-so-far, remaining forecast, full-day forecast and blended (projected) totals, plus temperatures/calc mode. The remaining figure is the sum of the remaining hours of the corrected hourly profile (no intraday pace multiplier); the re-forecasted total is actual so far + remaining. The 7-day forecast sensor exposes `today_detail`/`today`/`tomorrow`/`calc_mode` attributes for this UI.
- a **Tomorrow** pill showing the next day's forecast total, weekday, weather condition with a representative MDI `ha-icon` weather icon, hourly temperature range (falling back to the daily mean), plus the largest forecast item (e.g. `Top: Left AC 7.9 kWh`);
- a **Next 7 days** pill showing the week total, average per day (e.g. `avg 11.8 kWh/day`) and the seven-day temperature range/mean, instead of the removed P10–P90/confidence text;
- below the 7×24 **Hourly kWh by day** heatmap, 7 flat per-day pills (one per forecast day) show an uppercase weekday and ordinal day (e.g. `THU 24th`) with the forecast total aligned to the right without a label (`17.45kWh`), and a second row `9.9°C–12.4°C · avg 11°C` with the low/high hourly temperature range and rounded mean; every pill reserves that second row so all seven stay the same height;
- **Hourly kWh by day** colours and actuals: the Day column shows weekday + ordinal day (e.g. `Thu 24th`) without month or year, with the full date kept in the cell's native tooltip. Each hour cell's background is coloured by that hour's temperature on a -20 °C to 40 °C palette (flat `#08519C` cold blue below -8 °C through pale greens/yellows to flat `#E31A1C` hot red from 30 °C), clamped outside that range, with a neutral fallback when no temperature is available. Cell text is white (`#FFFFFF`) at -20..-4 °C and 29..40 °C and dark (`#111827`) at -3..28 °C. For the current day, fully elapsed hours show actual recorded kWh (from recorder hourly statistics) instead of forecast values; their content glows while keeping the temperature background. The current in-progress hour and future hours remain forecast cells; the
current hour takes its temperature from the weather provider's live current
temperature (the hourly forecast starts at the next hour) and pulses with a
glowing ring so it reads as the active cell, styled like its temperature
neighbours rather than as missing data. Header and Day/Total cells follow the Home Assistant light/dark theme (light `#F1F5F9`/`#0F172A` header and `#F8FAFC`/`#1E293B` Day/Total; dark `#0B1220`/`#F8FAFC` header and `#111827`/`#E2E8F0` Day/Total), and the sticky left header/Day column carries a faint drop shadow. Cell numbers use a 10px semibold tabular font. The heatmap sits inside a bordered surround like the top pills and chart, with fully bordered header cells, and no footnote text between the table and the per-day pills below. The hover tooltip has a compact header row (compact day + hour range) plus kWh and temperature rows. For elapsed hours with both actual and forecast values it shows `Actual/ Forecast` with `1.2kWh/2.2kWh` and `Actual/ Forecast temp` with `8.0°C/8.7°C`; when the forecast is lower than actual (under-predicted) the tooltip uses `#134E4A`/`#99F6E4`, and when the forecast is higher than actual (over-predicted) it uses `#4C1D95`/`#DDD6FE` in both light and dark mode. Otherwise the tooltip shows the single `Actual` or `Forecast` kWh value, with recorded actual temperature (labelled `Actual temp`) when available, falling back to forecast `Temperature`;
- the configured weather entity and history temperature probe in the subtitle;
- refit/no-weather/error banner and an unavailable state before the first
  publication;
- card options `entity`, `today_entity`, `tomorrow_entity` and `title`;
- default entities `sensor.deye_energy_power_forecast_7_days`,
  `sensor.deye_energy_power_forecast_today` and
  `sensor.deye_energy_power_forecast_tomorrow`.

---

## 17. Power Flow and Graph display configuration

Power Flow display configuration is persisted in the entity-map override under
the `power_flow` section and exposed through `sensor.deye_energy_dashboard_state`.

The `date_format` field (`DD/MM/YYYY` default, or `DD/MM`) applies
consistently across the integration: backend date strings (the inverter
datetime readout), forecast chart day labels, the graphs hover readout
and trigger-log timestamps (the heatmap Day column and per-day pills use compact
ordinal labels instead). An empty or invalid value falls back to the default.

Graph display configuration is persisted under the `graphs` section and exposed
through `sensor.deye_energy_dashboard_state`.

Graph display validation supports:

- up to 20 groups;
- up to 20 charts per group;
- up to 12 series per chart;
- enabled/disabled flags for groups, charts and series;
- default series color `#5bc0ff`.

Changes made in Graph config are reflected in Deye Energy Graphs without a Home
Assistant restart after the backend service saves the override.

---

## 18. Tests and validation

The repository contains 81 test files:

- 42 Python tests;
- 39 JavaScript tests.

Documented commands:

```bash
python3 -m pytest -q
for file in tests/*.js; do node "$file"; done
```

The project validation set used during recent releases also includes:

```bash
node --check custom_components/deye_energy/www/*.js
node --check www/*.js
PYTHONPATH=/data/v2/cache/opencode/pylibs python3 -m pytest tests -q
for f in custom_components/deye_energy/www/*.js; do
  cmp -s "$f" "www/$(basename "$f")" || echo "mirror diff: $f"
done
git diff --check
```

Test areas include:

- manager logic and lifecycle;
- service validation;
- price contracts and catalog semantics;
- SOC freshness and health;
- entity map and history migration;
- provider migration;
- frontend resource registration;
- release identity;
- direct-current ownership;
- main card behavior;
- Manual Schedule and TOU editing, including fixed-column desktop edit spacing,
  stacked mobile cards with labelled controls and touch targets, mobile Up/Down
  row reordering, TOU-free Manual Schedule messaging, and refresh after
  save/re-apply/enable/disable;
- Inverter Configuration, including the blue/amber tab palette and the absence
  of implicit read-only/no-mapping notices;
- Trigger Logs, including height-derived page sizing with a 20-row minimum;
- Graphs, including the 24-hour default range, the 5-minute preset and its
  five-minute history window, second-precision ticks on short spans, and the
  amber metric-group tab accent;
- Power Flow rendering, including artwork mode, vault-gauge geometry,
  left/right link endpoints, horizontal entity tangents, radial ring tangents,
  forward/reverse flow paths and glow-ball spacing, the mobile portrait
  viewBox/node positions/compact type and curved links with wider ring joins,
  preserved arrows, glow balls and filters, breakpoint re-render/listener
  cleanup, and the mobile period row (transform/inset reset, inner padding,
  both layouts);
- Power Flow `date_format` rendering, including the `DD/MM/YYYY` default, the
  `DD/MM` short form, fallback on invalid or empty values and zero-padding,
  across the main card, the Graphs hover readout and Trigger Logs timestamps,
  plus the heatmap's recorded `Actual temp` label for elapsed hours;
- Inverter Configuration labels, including the `Inverter config` heading,
  the `Load limit` field and the `Apply to Inverter` button;
- seven-day power forecast, including heating degree days, fit-window
  selection, daily sanitisation and outlier rejection, the slope/R² gate and
  flat-mean fallback, bias correction, zero clamping and payload assembly;
- forecast items driven by the Power Flow Home rows, including builtin/blank/
  duplicate filtering, slug collision suffixes, the `node_details` fallback and
  the bundled five-item fallback when no Home rows exist;
- per-item weather flags, custom labels and entities, the configurable history
  temperature probe with its bundled default, and `mean W × 24 / 1000` versus
  energy-meter `change` daily conversion;
- yesterday's recorded actuals in the payload and the card, including per-item
  values, the Yesterday pill, the separate actual styling and the dash for a
  missing recorded day;
- the yesterday hindcast: refitting without yesterday, its measured mean
  temperature, the like-for-like comparison total, the `complete` flag and the
  null cases (no prior history, or no probe reading for a weather-sensitive
  item);
- the yesterday pill's forecast line, higher/lower/in-line phrasing and delta
  tone, the device detail overlay rows (forecast, actual, signed difference and
  status badges), the totals row and the off-forecast summary;
- the chart's actual-usage column (dimmed item colours), its separate total,
  today's pulse class, the rounded bar clip, reduced line width and axis font
  sizes, the hover crosshair and tooltip model (per-item values, day total,
  actual-vs-forecast temperature), recorded hourly temperature curves for
  yesterday and today's elapsed/current hours in cyan, the live probe state
  for the in-progress hour, the legend entry for actual temperatures, the
  reduced-motion rule, and that pointer moves within a day do not rebuild the
  24-hour day profile;
- the stored forecast mean temperature (persistence, pruning, rounding) and the
  `yesterday.temperature` / `yesterday.forecast.temperature` split;
- the learned hourly time-of-use profile, the model-relative outlier pass,
  the walk-forward validation/bias and model-selection helpers;
- the forecast cache signature, including no refit for an unchanged
  config/weather/slope-table signature, a refit on `force`, a refit after the
  item list, slope table, hourly forecast values or local hour change, and
  error capture that leaves the control tick running;
- the forecast sensors' unrecorded attributes and the card's stacked bars,
  temperature overlay, pills, weather-dependency fit labels and
  error/unavailable states;
- the entity-map `weather_dependent` round-trip and the bundled
  `power_flow.entities.forecast_temperature` entry.

---

## 19. Known limitations and documentation notes

- The power forecast reads daily long-term statistics for the Power Flow Home
  items. An item needs several complete days before it fits anything useful;
  with none it reports `insufficient_history` and the sensors stay `unknown`.
  Until Home rows exist, the bundled five-item fallback (Left AC, Right AC,
  UniFi, washing machine, dryer) is used.
- Recorder daily statistics only finalise after the day closes, so the newest
  sample is normally yesterday and today's partial use is not part of the fit.
  The forecast also needs `weather.home` to supply daily `temperature` and
  `templow` values; without them it reports `no_weather`.
- The Yesterday pill reads the last complete recorded day. If an item has no
  statistic for that day (newly added row, meter outage or an unfinalised
  Recorder day) the card shows `–` for that item and leaves it out of the pill
  total; nothing is backfilled or estimated.
- Weather compensation applies only to ticked Home items. The history
  temperature probe must have daily Recorder statistics; if it has none the
  fitted slope cannot be learned and the item falls back to its flat mean.
- Home rows stored before the weather flag existed have no `weather_dependent`
  value and are treated as **not** weather dependent until the Power Flow tab is
  saved with the desired checkboxes. This is the current live-override state; it
  is not a default that the integration can infer.
- The forecast skips a refit while the configuration items, temperature probe,
  weather slope table, daily *and hourly* weather signature and local
  year-month-day/hour are unchanged and the last status is `ok` or
  `no_weather`. A Recorder backfill for an already-listed item is therefore
  only picked up on the next weather change, hour boundary or a forced
  refresh, not on every tick.
- Forecast accuracy depends on the fitted history. Loads that show no real
  temperature response should be left unticked, and the residual correction is
  capped, so large one-off appliance days are smoothed rather than predicted.
- Forecast values are planning estimates. They are not wired into control
  decisions and cannot block or trigger an inverter write.
- The Graphs card asks Recorder for raw history over the selected window. Very
  short windows (including `5min`) can look sparse when the recorder commit
  interval is longer than the sensor update interval; this is a Recorder
  property, not a card filter.
- Auto-refresh for Graphs is a 60-second timer over the same window; a `5min`
  range therefore always shows the most recent five minutes rather than a
  frozen snapshot.
- The mobile Power Flow layout is verified by code and unit tests. It should
  also be checked in a mobile browser when a live preview is available.
- `sensor.deye_energy_dashboard_state` is the neutral dashboard/display snapshot
  entity.
- Manager sensors mark attributes unrecorded to avoid Recorder duplication.
- Standing charges are not modelled by the tariff engine.
- Price planning is hourly.
- There is no manual flat export rate.
- Intelligent Octopus Go dispatch slots are not used for pricing.
- Default off-peak is `23:30–05:30`; the live zone is evaluated at the current
  minute, while the displayed tariff profile uses fixed 30-minute rows.
- Older changelog entries referring to 24h/Week/Month Power Flow filters are
  historical; the current card supports only Power and Today.
- Some historical UI/profile services remain registered even though their old
  overlay/profile forms were removed.

---

## 20. Stable contracts to preserve

The following contracts are deliberate and should not be changed casually:

- Manual Schedule is independent from physical TOU.
- Physical TOU is edited directly and is not auto-triggered by integration
  schedule logic.
- `save_charge_profile`, `save_normal_profile` and `save_default_settings`
  remain supported service contracts.
- `apply_settings` and `get_power_flow_display` remain external-facing
  contracts.
- `sensor.deye_energy_dashboard_state` remains a neutral payload.
- The unused stored 48-slot model remains fully removed.
- `TouMapping.slots` and `TouMappingSlot` naming remains intentional.
- Battery current limits are owned exclusively by Inverter Configuration.
- Card JavaScript files must remain byte-identical in the integration `www/`
  directory and the root `www/` directory.
- Protected historical wording such as `FuturePlan`, `JIT`, `deterministic`
  and `advisory only` remains part of release history and should not be
  rewritten.
