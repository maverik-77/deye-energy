# Deye Energy for Home Assistant

![Deye Energy](docs/banner.svg)

[![version](https://img.shields.io/badge/version-0.8.3.21-blue.svg)](CHANGELOG.md)
[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](#quick-start)
[![license](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2026.6%2B-18BCF2.svg)](#requirements)

Deye Energy is a custom Home Assistant integration for planning and safely
controlling a Deye hybrid inverter. It combines a 24-hour manual schedule, the
six physical Deye Time Of Use (TOU) ranges, energy prices and statistics in a
family of Lovelace cards. It is built and tested for the **Deye
SUN-16K-SG01LP1-EU** (single-phase, low-voltage hybrid) exposed through MQTT via
the Sunsynk / mbusd add-on (the Sunsynk/Deye MQTT profile), and for a UK-style
tariff. Other Deye inverters/models will likely need configuration/entity-mapping
adaptation to work correctly.

> **Release 0.8.3.21:** Forecast, Power Flow and Octopus price-display release. The Forecast card's four headline pills now use a compact label/value header row with condensed secondary lines: Today and Tomorrow show weather condition icons and temperature context, Tomorrow adds its weekday and largest forecast item, and Next 7 days shows average kWh/day plus the week's temperature range/mean instead of P10–P90/confidence text. Power Flow summary widgets are now compact single-row title/value chips. The Schedule page's **Tariff and distribution** tab now shows read-only BUY/SELL price-contract details for every adapter and a read-only **Octopus price data** section for each mapped buy/sell-today/tomorrow entity, including current price, validity window, tariff, MPAN, serial number, flags and day min/max/average rates. The resource revision moves to `v=0.8.3.21`; after upgrading, restart Home Assistant as required by your installation method and hard-refresh the browser so the new card resources load. The full history is in [CHANGELOG.md](CHANGELOG.md).

- **Manual Schedule** with variable-length rows covering the full 24 hours and
  the three logical modes **Normal Operation**, **Charging** and **Selling**.
  Rows use whole-minute `HH:MM` boundaries and can be any number of rows, as
  long as they cover the full day without gaps/overlaps. Manual Schedule is
  independent from physical Deye TOU: while active, its rows drive the
  integration's timed control decisions; when inactive, manual rows remain saved
  but no integration schedule/TOU actions are triggered from them.
- **Exact source/control separation**: Manual Schedule activation controls
  whether manual rows are the timed control source. The master **Deye control**
  switch remains a separate hardware gate. Physical TOU is edited directly and
  is not auto-triggered by the integration.
- **Six physical Deye TOU ranges** as direct inverter TOU editing/baseline,
  editable inline in the **Deye Time Of Use** table with whole-minute `HH:MM`
  boundaries (for example `0:00`, `23:30`); Deye `H:MM` options are accepted.
  Save validates the whole day; **Refresh** reloads the local rows from the
  inverter and discards unsaved edits — it does not write to the inverter. The
  inverter's 6-range physical TOU limit applies to physical TOU, not Manual
  Schedule rows.
- **Single-phase inverters** are supported by default; set
  `layout.phase_count: 3` where separate L1/L2/L3 readings are needed.
- **Power formatting:** the main card's live power readouts and backend decision
  text switch W→kW at 10 kW (2 decimals on the card, 1 decimal in backend
  decisions). Power-flow links switch at 10 kW and use 1 decimal in kW.
- **Prices** from Octopus Energy or any mapped entity, an Octopus tariff
  catalogue and a fully manual tariff mode.
- **Seven-day appliance power forecast** card
  (`custom:deye-energy-forecast-card`) and sensors
  (`sensor.deye_energy_power_forecast_today`, `_tomorrow`, `_7_days`) fitted to
  the last 60 complete days of Recorder daily statistics for the custom rows in
  the Power Flow **Home** node. Each Home row has a **Weather dependent**
  checkbox and **Dark colour** / **Light colour** pickers for its stacked bar
  in the Forecast chart (the chart uses the one matching the Home Assistant
  theme; defaults are Left AC `#38BDF8`/`#0284C7`, Right AC `#6366F1`/`#4F46E5`,
  UniFi `#2DD4BF`/`#0D9488`, Washing `#FBBF24`/`#D97706`, Dryer `#FB7185`/`#E11D48`):
  ticked rows are regressed on heating degree days
  (`HDD = max(0, 15.5 °C − daily mean temperature)`) and projected with the
  forecast weather provider's daily forecast (OpenMeteo / `weather.home` is the
  bundled default when available; daily mean temperatures are blended across up
  to three weather providers weighted by learned scores); unticked rows use
  their own recent usage mean, and a ticked row without a credible temperature
  response falls back to its window mean. The history temperature probe and
  the forecast weather provider are configurable on the Weather slope tab, a
  Home row may be a power sensor (daily `mean`
  integrated over 24 h) or an energy meter (daily `change`), and abnormal days
  are dropped before fitting. Weather models and the drift correction are
  selected on 10-fold walk-forward (out-of-sample) error, and each item's 24-hour
  forecast profile follows its own learned weekday/weekend time-of-use shape
  from recent hourly Recorder statistics. A global **Weather slope** table (the
  Weather slope tab of the Inverter configuration card) makes the temperature
  response nonlinear by band: each degree below 15.5 °C is multiplied per band
  (colder bands can use more per degree), while each item's own fitted
  baseline/slope stays calibrated from history. The card draws yesterday's
  recorded actual as a dimmed column ahead of the seven forecast days, shows
  a per-day legend of weekday, day total and temperature range/mean, pulses
  today's bars, and shows a hover/tap tooltip with every item's value plus
  actual/forecast temperature markers, alongside the stacked daily bars,
  mean-temperature overlay, compact today/yesterday/tomorrow/7-day pills
  (Today and Tomorrow show weather condition icons; Tomorrow adds weekday,
  weather condition, temperature and largest forecast item; Next 7 days adds
  average kWh/day and the week's temperature range/mean) and per-item totals
  in the Today modal. Below the chart, an hourly kWh heatmap shows every day
  as a 24-hour grid coloured by temperature, with recorded actual hours
  marked and a pulsing current-hour cell; on narrow screens it transposes so
  hours run down the side. The temperature curve uses recorded hourly probe readings
  for yesterday and today's elapsed hours (with the probe's live state for
  the in-progress hour) in cyan before continuing with the hourly forecast;
  missing hours split the line, hover readouts label points as actual or
  forecast, the inline legend adds **Actual**, and the Today summary
  separates Actual and Forecast temperature ranges. The Yesterday pill
  also reports what was forecast for that day and whether the actual came
  in higher, lower or in line with it; clicking it opens a per-item
  forecast-versus-actual table that names the items that missed the
  forecast and compares the measured vs forecast mean temperature.
- **Transaction-safe control writes:** TOU and manual-schedule writes are
  diff-only, confirmed and rolled back on failure; inverter-configuration writes
  are confirmed but sequential and stop at the first failure (no rollback).
  Physical writes are blocked when Deye control is disabled or the inverter link
  is gated.
- **Automatically managed Lovelace resource** in the default UI/storage mode.
- **Diagnostics** for providers, entity mapping, data quality and the active
  schedule source, exposed through a dedicated System diagnostics sensor and
  the main card's System and diagnostics tab (there is no separate Home
  Assistant diagnostics download).
- **Trigger logs** card (`custom:deye-energy-trigger-logs-card`) recording guarded
  inverter writes from the scheduler, TOU and manual schedule, with timestamp,
  target/value and success/failure status. Inverter time sync and the one-time
  startup capacity write are not logged. Full-height layout with sticky header,
  scrollable content, adaptive pagination (a minimum of 20 entries per page,
  sized to the card height), time filters and 30-day/5000-entry retention;
  addable to any dashboard.
- **Graphs** card (`custom:deye-energy-graphs-card`) with 5min/1h/6h/24h/7d/30d/1y
  history graphs (default `24h`) and a custom From/To date+time range, in flat
  metric-group tabs with a bottom accent for Power flow, Inverter, Grid, Load,
  and Battery. The time-range buttons stay flat and blue, while the
  metric-group (level-2) tabs use an amber/orange accent; short spans label the
  x-axis with seconds, and **Apply range** commits a custom range.
  Charts render full-width within the selected group; default entity mappings
  are overridable in card config (including `entities.ac_output_voltage`) or
  managed from the **Graph config** tab of the Inverter configuration card
  (edit/add/remove/hide groups,
  charts, series, titles and sensor entities); addable to any dashboard.
- **Power flow** card (`custom:deye-energy-power-flow-card`) showing live
  animated power flow between PV, Grid, Inverter, Battery and Home, with
  configurable layout (`cross` default, or `left_right`), straight/curved
  glowing links, directional arrows, glowing node widgets and per-node details
  for daily energy, voltage, current, temperature, SOC and configurable custom
  rows. The Grid node shows import/export energy and voltage by default, with no
  frequency row. Optional consumers (including `rest` untracked load), energy
  period switching (`power/today`), the battery sign convention
  in power mode (positive = discharging, negative = charging; display flipped),
  W/kW formatting (`<10000 W` in watts, `>=10000 W` in kW with one decimal),
  power-mode home load calculated from PV, grid and battery power, theme-aware
  or sun-driven node artwork, coloured active glow, a battery SOC vault gauge
  coloured by charge level and shown with one decimal, and per-node click to
  open Home Assistant more-info are supported.

  A summary row below the power flow diagram shows Overall grid (import/export
  power), Electricity (import energy and cost today), Gas (import and cost today)
  and Export (export energy and income today) by default; each widget is a
  compact single-row chip with its title and values side by side. Optional
  backend-configured summary chip groups can also appear, and both values in
  each widget share the same font format. The period selector is pinned to the
  top-right corner inside the diagram outline; the header shows only the title
  and live timestamp once data has loaded. Energy-period values keep the kWh unit
  on the same row.

   Active links carry discrete SVG glow balls: the travel duration is linear in
   link power, from 8 seconds at 0 W down to 0.8 seconds at 5000 W (power is
   clamped to 0–5000 W), so higher link power means faster travel. Direction
  comes from the signed flow, so the arrowhead and ball travel always agree. A
  reversal runs a 1.6 s staged transition: dim the current glow and old arrow,
  cross-fade the arrowhead to the other end, re-brighten the glow and resume
  movement. Generic links show no arrow or balls at or below 10 W; Grid is
  boosted above that threshold whenever it imports or exports, so sub-watt Grid
  flows still animate while the Grid link is idle only at 0 W. The plain link
  always remains.

  The delegated click listener is installed on connect, removed on disconnect
  and restored on reconnect; animation frames stop while the card is detached.
  With the default detail rows, PV is 174×132 (70%×60% of the original node),
  Grid 174×154 (70%×70%), Home 174×165 (70%×75%) and Battery 223 px wide (90% of
  the original width) with a default height of 220 px; detail-row changes adjust
  heights and the canvas. PV, Grid and Home outer surrounds are 255 px wide like
  Battery, while their inner cards stay 174 px wide and start at Battery's 16 px
  left inset. The Inverter ring is 121 px radius with a 9 px stroke, smaller than
  the original 151/11, and node halos and link endpoints follow the surrounds.
  Layout can be switched in Inverter Configuration > Power Flow > "Power flow
  layout" (`cross` or `left_right`). Left-right links keep their existing
  start/end points and use direction-aware cubic curves: they leave and enter
  each entity horizontally through its side edge and meet the Inverter ring
  radially at the wider side joins instead of the earlier fixed 75° tangent.
  Forward and reverse flows keep their own curves, arrowheads and glow-ball
  logic, and ball spacing follows the updated path length. At widths of 640 px
  or less the card switches to a dedicated portrait mobile diagram (PV/Battery
  on top, Inverter centred, Grid/Home below, matching the desktop `left_right`
  positions) in a 460-wide viewBox with compact
  node cards, tight frame padding and thicker mobile link strokes, instead of
  shrinking the 1200-wide desktop layout; mobile links start at the centre of
  each entity's facing halo edge, curve into wider side joins on the Inverter
  ring, and preserve arrowheads, moving glow balls and glow filters, while the
  desktop `cross` layout is unchanged. The card listens for the 640 px breakpoint and
  re-renders when crossing it.
  Artwork can be set in the same Power Flow settings with `artwork_mode`
  (`theme` default, or `sun`). In `sun`
  mode the card uses the light node images while `sun.sun` is above the horizon
  and the dark images while it is below it, falling back to the theme if
  `sun.sun` is unavailable. The battery vault gauge follows the same light/dark
  artwork geometry. Date rendering across the integration is configurable with
  `date_format` (`DD/MM/YYYY` default, or `DD/MM`), applied to forecast day
  labels, the graphs hover readout, trigger-log timestamps and backend date
  strings. With default detail rows in cross layout the visible gaps
  to the Inverter are 88.5 px for Grid and Home, 70 px for PV and 100 px for
  Battery on a 1200×1081 canvas; custom
  detail rows change the canvas height. The Inverter Temperature and Status rows
  are centred inside its ring. Grid has no frequency detail row by default, and
  detail-row label/value gaps are tighter. Entity mappings are overridable in
  card config in the order defaults → backend display settings → card config,
  and the card is addable to any dashboard.

## Requirements

- Home Assistant 2026.6 or newer;
- a **Deye SUN-16K-SG01LP1-EU** inverter whose entities are available in Home Assistant (this is the model the integration is configured and tested for; other Deye inverters/models will likely need configuration/entity-mapping adaptation);
- **[Sunsynk / Deye Inverter Add-on (multi)](https://github.com/kbialek/deye-inverter-mqtt) by kbialek** — required for the Sunsynk/Deye MQTT profile used by the SUN-16K-SG01LP1-EU setup; ESPHome Deye (Lewa-Reka), Solarman and custom-mapping profiles do not require it, and the `deye_addon` profile is read-only;
- optional: a weather entity, an energy price entity.

## Supported inverter connections

> **Target hardware:** configured and tested for the **Deye SUN-16K-SG01LP1-EU** (single-phase, low-voltage hybrid) via MQTT (Sunsynk / mbusd add-on, Sunsynk/Deye MQTT profile). Other Deye inverters/models will likely need configuration and entity-mapping adaptation to work correctly.

| Profile | How the inverter reaches Home Assistant |
|---|---|
| **Sunsynk / Deye MQTT** (default) | Uses MQTT discovery entities published by **kbialek's Sunsynk / Deye Inverter Add-on (multi)**. Full control of work mode, sell power and the six TOU slots; battery current limits are set separately in **Inverter configuration**. This is the tested/configured profile for the SUN-16K-SG01LP1-EU. |
| **ESPHome Deye Inverter — Lewa-Reka** | Uses ESPHome `select`, `time` and `switch` entities for work mode and TOU control. |
| **Solarman** | Uses Solarman `select` entities for work mode and TOU grid/export control. |
| **Deye Inverter MQTT** (read-only) | The pinned kbialek MQTT revision publishes safe readings but does not expose complete native control of work mode and the six TOU slots; control is refused (fail closed). |
| **Custom mapping** | Map any compatible entities and give the exact option values yourself. Recommended starting point for other Deye inverter models. |

### Deye SUN-16K-SG01LP1-EU over MQTT

With the Sunsynk profile the default entity mapping already matches the usual
MQTT discovery names for the SUN-16K-SG01LP1-EU (`select.deye_load_limit`,
`number.deye_max_sell_power`, `number.deye_battery_max_charge_current`,
`select.deye_prog1_time` …, `sensor.deye_battery_soc`, `sensor.deye_grid_power`
and so on). TOU time options are exposed as `H:MM` (for example `0:00`, `23:30`)
and the integration accepts that format. Physical battery current number entities
can be mapped in the configuration wizard; the standalone **Inverter
configuration** card validates each value against the live entity's own range.
Anything that does not match can be re-mapped in the configuration wizard.

The wizard performs a **read-only capability test** before anything is saved
and lists which features (selling, charging and full TOU) are available for the
selected entities.

### Mirrored charge defaults

A fresh install uses safe defaults: 0 W sell power, grid charging enabled and a
100% charge target. Existing installations receive a one-time `sa_defaults_v1`
migration that replaces only the original grid-charge-disabled template; a
profile you have edited since is kept as-is. Battery charge, discharge and
grid-charge currents are no longer part of any profile or schedule. Set them
directly in the **Inverter configuration** card, which calls
`deye_energy.apply_inverter_configuration_group` and writes only the three
configured physical number entities. A positive grid-charge current is only a
limit; Grid Charge permission remains a separate TOU setting.

### Inverter configuration

The **Inverter configuration** card (`custom:deye-energy-inverter-config-card`)
is a standalone card, separate from the main Energy Manager settings. Add it
manually to any dashboard; the bundled `deye-energy` dashboard has Manager,
Graphs, Power flow and Forecast tabs.

The card has four top-level tabs: **Inverter configuration**, **Power flow**,
**Graph config** and **Weather slope**. The Inverter configuration tab contains
the sub-tabs Inverter, Grid, Battery settings in inverter, Battery settings,
Mode & control, Specification, Voltages, Power, Battery and Energy. The Power
flow tab contains General, PV, Grid, Inverter, Battery and Home; the Graph
config tab generates its sub-tabs from saved graph groups; the Weather slope
tab holds the per-degree weather-slope table used by the forecast, plus the
forecast weather provider and history temperature sensor. There is no separate
duplicate subtab row.
Live values are loaded from the inverter every time the page is accessed and can
be refreshed manually. A field whose entity is missing, unavailable or has no usable metadata
is shown as **Not mapped** or **Unavailable** and stays read-only; the backend
refuses to write it.

Each editable group has its own **Apply** button. All values in the group are
prevalidated against the live entity's own `min`, `max`, `step` or `options`
before anything is written. Before upload, the card shows a confirmation overlay
with **Field | Previous (live) | New** values; upload happens only after explicit
confirmation. Writes then run sequentially and stop at the first failure (there
is no rollback). After a successful apply, the card refreshes live values. Two
response-only services expose the same behaviour:
`deye_energy.get_inverter_configuration` and
`deye_energy.apply_inverter_configuration_group` (fields `group` and `values`).

The three battery/grid current limits live in **Battery settings in inverter**
and are the only direct write path for those entities. Manual schedule rows,
profiles, defaults, manual sell/charge and automatic reconciliation never write
them.

**Inverter time sync**: The Inverter configuration card shows inverter and Home
Assistant time. Use **Sync now** to write the current Home Assistant time to the
configured inverter datetime entity. The backend also runs a periodic 6-hour
drift check and force-syncs the inverter clock when any hour, minute, or second
deviation is detected.

## Quick start

1. Install through HACS (custom repository) or copy
   `custom_components/deye_energy` into your `custom_components` folder.
2. Restart Home Assistant.
3. **Settings → Devices & services → Add integration → Deye Energy**.
4. Choose an inverter profile (for the kbialek MQTT add-on choose **Sunsynk**),
   then work through the wizard: inverter device, mapping method, entity
   selection (including TOU and energy details), prices and weather, a
   read-only capability test, inverter power settings, and finally a summary
   to review and confirm.
5. Add the card to a dashboard:

   ```yaml
   type: custom:deye-energy-card
   ```

In the default **UI/storage mode** the integration automatically registers its
bundled card resource. In **YAML mode** add the resource manually:

```yaml
lovelace:
  resources:
    - url: /deye_energy/deye-energy-card.js?v=0.8.3.21
      type: module
```

See [INSTALL.md](INSTALL.md) for the full procedure.

## Manual Schedule and physical TOU ranges

**Manual Schedule** and **physical Deye TOU** are independent models.

- **Manual Schedule**: variable-length rows, whole-minute `HH:MM`, any number of
  rows, covering the complete 24 hours with no gaps/overlaps. When Manual
  Schedule is active and Deye control is active, the integration applies the
  active manual row's decision at minute boundaries. Manual rows do not auto-write
  physical TOU ranges.
- **Physical Deye TOU**: exactly six inverter ranges, edited directly in the
  Deye Time Of Use tab or via `set_tou_slot`. Physical TOU is direct inverter
  editing/baseline; the integration does not auto-trigger TOU/schedule writes
  from it.
- Manual rows do not overwrite physical work-mode or minimum sell-price fields.
- Battery charge, discharge and grid-charge current limits are not part of the
  schedule and are changed in **Inverter configuration**; a manual row's
  **Battery charge** toggle controls the grid-charge enable switch, not a current
  limit.
- Disabling Manual Schedule leaves rows saved but inactive; no integration
  schedule/TOU actions are triggered from inactive manual rows.

The manual table columns are **From**, **To**, **Mode**, **Sell power**,
**Grid charging**, **Battery charge**, **Stop selling at SOC**, **Active** and
**Action**. Rows are read-only by default; the footer **Edit rows** control makes
every row editable at once and changes to **Done editing**. Edit mode uses
fixed-width columns and 28 px controls so fields stay aligned and do not overlap.
While editing, each row also shows a drag handle and a delete control. Dragging a
row to a new position keeps that row's own duration and recomputes the contiguous
`From`/`To` boundaries from `00:00`, so the day stays valid without gaps or
overlaps. At widths of 620 px or less the Manual Schedule and Deye Time Of Use
tables switch from horizontally scrolling tables to stacked labelled cards with
full-width touch-sized controls; Manual Schedule editing shows Up/Down buttons
in place of the desktop drag handle, so reordering and every edit control remain
usable on a phone. **Save** validates and saves the schedule and leaves edit mode.
Enable/Disable saves internally without clearing edit mode; new rows added during
an edit session stay editable, and removing a row asks for confirmation.
The row covering the current time has a slow amber/orange text/icon glow so the
active window is easy to spot. The manual header also contains the shared
Deye control button.
The base Schedule page has four tabs: **Manual schedule**, **Deye Time Of Use**,
**Tariff and distribution**, and **System and diagnostics**. There is no
separate settings overlay or gear button.

Manual rows use `minimum_sell_soc` for **Stop selling at SOC**; legacy `tou_soc`
on manual rows is ignored. The physical TOU SOC stays with each physical TOU
range, separate from the manual rows.

## Deye Time Of Use

The **Deye Time Of Use** tab maps the full day onto the inverter's six physical
Deye ranges. Physical TOU is direct inverter editing/baseline; it is not
auto-triggered by the integration, and Manual Schedule is independent from it.
The six rows are read-only until the header **Edit** button is used; then
start/end, mode, charge, sell, power, voltage and SOC are inline controls. The
first From and last To are fixed at `00:00`, and each To follows the next row's
From.

- **Save** validates the entire day before writing: it must start at `00:00`,
  end at `00:00` and have no gaps, overlaps or non-positive durations, with SOC
  between 0 and 100% and non-negative power/voltage. Errors appear below the
  table and name the affected range.
- **Refresh** (internally a rollback of local edits) force-refreshes the TOU
  entities from the inverter, discards all local edits, rebuilds every row from
  the live values and reports the result. It does not write to the inverter.
- **Refresh** and **Edit** sit in the header; **Save** is in the footer. Save is
  disabled for read-only providers, during a local save and while Deye control
  is not Active; a pending backend TOU write is also rejected. Refresh is
  disabled only during a local save.
- The tab keeps the operation status and schedule-synchronisation summary, so
  confirmed writes and reverse-sync changes remain visible.

## Tariff and distribution / System and diagnostics

These are tabs on the base Schedule page alongside **Manual schedule** and
**Deye Time Of Use**:

- **Tariff and distribution** for the tariff provider, plan and manual rates,
  plus read-only BUY/SELL price-contract details and live Octopus price data
  for each mapped price entity;
- **System and diagnostics** for connection status, required entities, mapping,
  physical TOU read-back, capabilities, last apply attempt and backup/restore
  controls.

There is no separate settings overlay, or Mode settings, profile-form, mapping
or history overlay.
Manual rows are edited in the **Manual schedule** tab and the six physical TOU
ranges are edited inline in the **Deye Time Of Use** tab; inverter current
limits are edited in the standalone **Inverter configuration** card. The backend
services `deye_energy.save_charge_profile`, `deye_energy.save_normal_profile`
and `deye_energy.save_default_settings` remain registered for automations and
API calls. `deye_energy.apply_settings` and
`deye_energy.get_power_flow_display` also remain registered; their historical
behaviour is documented in the release notes.

## Octopus Energy, tariff and currency

Prices and cost values are displayed with GBP units (`GBP/kWh`, `GBP`). The
integration is set up for **Octopus Energy** through the Octopus Energy Home
Assistant integration:

| Item | Default |
|---|---|
| Tariff | Intelligent Octopus Go (`intelligent_go`) |
| Manual peak rate | `0.3281` GBP/kWh (32.81 p/kWh) |
| Manual off-peak rate | `0.066` GBP/kWh (6.60 p/kWh) |
| Bundled off-peak window | `23:30–05:30` |
| Import price entity | `sensor.electricity_<serial>_<mpan>_current_rate` |
| Export price entity | `sensor.octopus_energy_electricity_<serial>_<mpan>_export_current_rate` |

The **Octopus Energy** price adapter understands two kinds of entity:

- the Octopus Energy `current_day_rates` / `next_day_rates` event entities, whose
  `rates` list holds half-hourly `value_inc_vat` prices (averaged into hours,
  so Agile works when those events are enabled);
- the `current_rate` sensors, whose `start`/`end` attributes define a validity
  window (a flat export rate such as Outgoing covers today and tomorrow).

The bundled `tariff_catalog.json` lists Octopus Energy products. Intelligent
Octopus Go uses the selected seller tariff's rates; the bundled DSO entry adds
`0` because account unit rates already include distribution. Agile needs the
rates events, and Flexible has no fixed bundled rate — enter your unit rate in
manual mode or map the Octopus rates entities. Change the plan or enter your own
values under the Schedule page's **Tariff and distribution** tab. That tab also
displays, read-only, the live attributes of each mapped Octopus price entity:
current price and unit, validity window (`start`/`end`), tariff, MPAN and serial
number, export/smart-meter/capped/intelligent-adjusted flags, day
minimum/maximum/average rates and price cap. Unmapped slots say “Not
configured” and missing or unavailable entities are reported as such; the
section makes no changes and calls no services.

### Known limitations of the tariff engine

- the daily **standing charge** is not modelled; `56.61 p/day` is a documented
  example figure, not a value read from the catalog or price entities;
- manual rows and physical TOU boundaries accept whole-minute `HH:MM`. The
  displayed tariff profile uses fixed 30-minute rows sampled at `:00` and `:30`,
  while runtime pricing remains minute-exact; the bundled/default off-peak zone
  is `23:30–05:30`, and the live zone is evaluated at the exact current minute;
- there is no manual flat export rate (for example a fixed 12 p/kWh): export
  value comes from the export price entity you map;
- Intelligent Octopus Go dispatch slots are not used for pricing.

## Safety

- Schedule decisions are made locally from the active manual rows or physical
  TOU ranges and live sensor readings.
- This software **does not replace hardware protection** of the inverter or
  the battery; keep the limits configured on the inverter itself.
- Missing SOC or sell-price readings block Selling First schedule entries and
  apply safe defaults; they do not block every write. Disabled Deye control
  blocks physical writes, and a failed Schedule TOU readback/mapping preflight
  blocks the schedule write.
- The master **Deye control** switch blocks every physical write.

## Development

```bash
python3 -m pip install pytest pyyaml    # test dependencies (no dependency manifest)
python3 -m pytest -q                    # full Python suite
for file in tests/*.js; do node "$file"; done  # all frontend suites
```

The suite currently holds 42 Python and 39 JavaScript test files, including
`tests/test_power_forecast.py` (model, sanitisation, dynamic Home items,
per-item weather flags, power/energy conversion, yesterday actuals, cache
signature and payload) and `tests/test_forecast_card.js` (card rendering,
including the Yesterday pill and per-item actuals). See
[CONTRIBUTING.md](CONTRIBUTING.md). Issues:
<https://github.com/maverik-77/deye-energy/issues>.

## Upstream project

This English edition is adapted from the original
[deye-energy-manager](https://github.com/pasierbrg/deye-energy-manager) project.
The original copyright notice is kept in [LICENSE](LICENSE).
