## Deye Energy 0.8.3.24 — installation and upgrade

This guide covers a first installation and an upgrade of Deye Energy 0.8.3.24.
Repository: <https://github.com/maverik-77/deye-energy>.

## 1. Before you start

- Home Assistant 2026.6 or newer.
- Your **Deye SUN-16K-SG01LP1-EU** inverter must already be available in Home
  Assistant via MQTT. Install the Sunsynk / mbusd add-on (Sunsynk/Deye MQTT
  profile) and the MQTT integration first and check that `sensor.deye_battery_soc`
  and the `select.deye_prog*` entities exist. This integration is configured for
  the SUN-16K-SG01LP1-EU; other Deye inverters will likely need configuration/
  entity-mapping adaptation.
- Make a Home Assistant backup.

## 2. Install the integration

### HACS (custom repository)

1. HACS → Integrations → ⋮ → **Custom repositories**.
2. Add `https://github.com/maverik-77/deye-energy` as type **Integration**.
3. Install **Deye Energy** and restart Home Assistant.

### Manual

Copy `custom_components/deye_energy` to `<config>/custom_components/deye_energy`
and restart Home Assistant.

## 3. Add the integration

1. **Settings → Devices & services → Add integration → Deye Energy**.
2. **Inverter communication type** — choose **Sunsynk** for MQTT.
3. Select the inverter's Home Assistant device. Automatic mapping then uses only
   entities that belong to this device.
4. Review each step (inverter, weather, TOU ranges). Every field
   is optional; a missing entity only limits the related capability.
5. Read the capability test, set the inverter's maximum AC power and confirm.

## 4. Lovelace card

**Mode UI/storage — automatic resource.** In the default dashboard mode the
integration registers the bundled card resource by itself; nothing to add.

**Mode YAML — manual configuration.** Add the resource yourself:

```yaml
lovelace:
  resources:
    - url: /deye_energy/deye-energy-card.js?v=0.8.3.24
      type: module
```

Then add the card:

```yaml
type: custom:deye-energy-card
```

A sample dashboard is in `dashboard/energy_manager.yaml` (card revision
`v=0.8.3.24`). After an upgrade, hard-refresh the browser (or clear the app
cache) so that the new card revision is loaded.

## 5. First-run checklist

1. Open the card and check that **Deye control** is **off** until you have
   reviewed the schedule.
2. Check the mapped physical TOU ranges in the Deye Energy integration
   configuration under **Settings → Devices & services**.
3. Check the power-flow sign conventions under **System and diagnostics** if
   your grid or battery sensor reports the opposite sign.
4. Switch **Deye control** on and watch the active manual row or physical TOU
   range take effect in the schedule panel.

## 6. Upgrade

1. Back up Home Assistant.
2. Update through HACS (or replace the folder) and restart.
3. Hard-refresh the browser. The resource revision is updated automatically in
   UI/storage mode; in YAML mode change `v=` to `0.8.3.24`.

**0.8.3.24 behavior update — PV visibility switch and inverter widget
redesign.** Inverter configuration → Power flow → PV gains a **Show PV in the
Power Flow card** switch (stored as the boolean `show_pv`, on by default).
When off, the PV node, its flow line, glow balls, arrowheads, halo and detail
rows are hidden from the Power Flow card in both desktop layouts and the
portrait mobile layout; configurations saved before this release keep PV
visible. The inverter widget in the diagram is redesigned: the "Status Online"
row and "Active" sub-label are gone, the layout is icon-left with the watts
value right-aligned, the temperature row is labelled **Temp**, and the
inverter ring is tightened (desktop radius 121 → 100, mobile 102 → 88), which
pulls the desktop flow gaps in and shortens the portrait mobile canvas. The
Home node now hugs its content like the Battery and Grid nodes. This is a
front-end behavior change: restart Home Assistant after updating the
integration, then hard-refresh the browser so the new card resources load.

**0.8.3.23 behavior update — editable Power Flow summary pills and card
polish.** The Power Flow summary pills are now configurable in Inverter
configuration → Power flow → General ("Summary pills below the Power Flow
diagram"): configure the chip groups (sensors, formats, icons, colours), seed
them with the new **Load default pills** button, or remove them to fall back to
the four built-in groups (Overall grid, Electricity, Gas, Export). Setups with
no configured chip groups are visually unchanged. The main card's schedule
section now honours the dashboard layout configuration, `save_power_flow_signs`
results render immediately instead of stale checkboxes, and the schedule tabs
are fully keyboard-accessible. Graphs compact away series emptied by the °C
plausibility filter so hover readouts stay aligned, and Trigger Logs gains an
"All entries" filter, `aria-sort` headers and stricter configured-entity
handling. This is a front-end behavior change: restart Home Assistant after
updating the integration, then hard-refresh the browser so the new card
resources load.

**0.8.3.22 behavior update — tariff and price removal, power-flow signs in
System and diagnostics.** Price and tariff handling has been removed: the
configuration wizard no longer has a Prices step, the Schedule page no longer
has a Tariff and distribution tab, and the `save_tariff_settings` and
`refresh_tariff_catalog` services, scalar price sensors, price guard and
tariff catalogue are gone. Power-flow sign conventions are preserved and are
now edited in **System and diagnostics**, saving with
`save_power_flow_signs`. Graphs hover now uses pointer events, animation-frame
throttling and interpolated series values. This is a backend and front-end
change: restart Home Assistant after updating the integration, then
hard-refresh the browser so the new card resources load.

**0.8.3.21 behavior update — compact Forecast pills and compact Power Flow
summary chips.** The Forecast card's four
headline pills now use a compact label/value header row with condensed
secondary lines: Today and Tomorrow show weather condition icons and
temperature context, Tomorrow adds its weekday and largest forecast item, and
Next 7 days shows average kWh/day plus the week's temperature range/mean
instead of P10–P90/confidence text. Power Flow summary widgets are now compact
single-row title/value chips. This is a front-end
behavior change: restart Home Assistant after updating the integration, then
hard-refresh the browser so the new card resources load.

**0.8.3.20 behavior update — refined mobile Power Flow and desktop left-right
curves.** The portrait mobile Power Flow diagram now places PV and Battery on
top with Grid and Home below, matching desktop `left_right`. Its arrows start
at the centre of each entity edge facing the Inverter and follow cubic curves
into wider side joins on the Inverter ring, preserving direction-aware arrows,
glow-ball movement and reverse-flow paths. Desktop `left_right` links now leave
and enter each entity horizontally through its side edge and meet the Inverter
ring radially at the wider side joins, using direction-aware forward and
reverse cubic curves; desktop `cross` is unchanged. This is a front-end
behavior change: restart Home Assistant after updating the integration, then
hard-refresh the browser so the new card resources load.

**0.8.3.19 behavior update — recorded forecast temperatures, portrait mobile
Power Flow, stacked mobile schedule cards.** The Forecast chart now uses
recorded hourly probe temperatures for yesterday and today's elapsed/current
hours (current hour from the probe's live state) in cyan before continuing
with the forecast temperature line; hover labels actual vs forecast, the legend
adds **Actual**, and Today shows separate Actual/Forecast temperature ranges.
Power Flow renders a dedicated portrait diagram below 640 px (PV/Grid top,
Inverter centre, Battery/Home bottom) with compact nodes and the same animated
flows, arrows and glow effects. Manual Schedule and Deye Time Of Use tables
stack as labelled two-column touch cards below 620 px, and Manual Schedule
editing adds Up/Down reorder buttons on mobile. Restart Home Assistant and
hard-refresh the browser after upgrading because both backend and frontend
changed.

**0.8.3.18 behavior update — diagnostics simplification, mobile forecast
transpose, larger schedule tables.** On narrow screens the 7-day forecast
heatmap now shows hours as rows and days as columns. The Manual schedule and
Deye Time Of Use tables use larger type. Power Flow artwork URLs carry a
`?v=` cache-buster so updated artwork replaces cached copies. Display-only
sections are removed: Control and read-back, Physical Deye TOU ranges,
Required entities, the Complete schedule data row and Operations assigned to
entities (System and diagnostics). Backend
services `resume_manager` and `restore_defaults` remain available to
automations and API calls. Restart Home Assistant and hard-refresh the
browser after upgrading.

**0.8.3.17 behavior update — Solcast, Sales and settings-overlay removal.**
Solcast forecast ingestion and its sensors/history are removed, as are the
Sales statistics section and its sold-energy/value sensors (the
`daily_energy_sold` grid-export sensor and the Selling-mode controls are
kept). The Schedule page no longer has a settings overlay or gear button:
System and diagnostics is a tab on the base Schedule page alongside Manual
schedule and Deye Time Of Use. The Forecast card's Today overlay table is now
scrollable. This release also removes dead code across the backend and cards.
Restart Home Assistant and hard-refresh the browser after upgrading.

**0.8.3.16 behavior update — white light-mode temperature, taller SOC bar,
re-encoded solar artwork.** In light mode the forecast chart's temperature
line, mean markers and °C axis are now white `#FFFFFF` (dark mode keeps cream
`#FEF3C7`). The power-flow battery SOC gauge window is extended (light
`top: 45.3%`, `height: 25.9%`; dark `top: 45.7%`, `height: 27%`) and its
segment container has no inset padding, so the ten segments fill the full
gauge height. The dark solar-pv artwork (`pf-solar-pv-dark.svg`) is
re-encoded as a true 256×256 PNG inside its `.svg`, replacing a
mislabelled 1024×1024 JPEG. Front-end only — hard-refresh the browser after
upgrading; no restart is needed.

**0.8.3.15 behavior update — point-mode daily totals, SVG artwork, segmented
SOC bar.** Home items with `usage_mode: point` (switch-on/switch-off
appliances such as Washing and Dryer) now forecast their full daily total at
day level with no per-hour distribution; `24h` items keep their hourly
profile and both types combine into each day's total. The forecast card
follows the same Artwork source as the power-flow card (theme or
sunrise/sunset) for bar colours, the temperature line, the heatmap theme and
hover tones, and the Today overlay is wider so its table fits without
horizontal scroll on desktop. Power-flow node artwork moves from PNG to SVG,
the battery widget drops the redundant Charging/Discharging text (the watts
sign shows direction) and shows a code-drawn 10-segment SOC bar coloured by
percentage band, and the Power | Today toggle sits in a single segmented pill
track. Restart Home Assistant and hard-refresh the browser after upgrading.

**0.8.3.14 behavior update — smoother hover and per-device heatmap detail.**
The chart crosshair and temperature dot now follow the pointer continuously,
with the temperature interpolated between hourly points; Actual/Forecast
hover text and day kWh labels are smaller, and the tooltip steers clear of
the on-chart temperature readout. The legend strip sits inside the chart
surround, the Hourly kWh by day heatmap gets its own bordered surround with
fully bordered header cells, and the footnote between the table and the
daily pills is removed. Hovering an elapsed heatmap hour now lists
per-device actual consumption below the totals, with the same legend colours
and names as the bar chart. Restart Home Assistant and hard-refresh the
browser after upgrading.

**0.8.3.13 behavior update — shorter, tidier Forecast chart.** The stacked
bar chart is now 240px tall (20% shorter) with narrower bars (54% of each
day slot); the temperature line still spreads over the full width of each
slot and is now drawn as one continuous polyline joined across days, with no
gap between days. Chart fonts are slightly smaller (the hover overlay keeps
its size), the actual/forecast mean dots are tiny, and the left kWh axis
mirrors the right °C axis with tick marks and a `kWh` header. The legend
strip sits centred below the chart with larger 12px swatches. The
current-hour heatmap cell takes its temperature from the weather provider's
live current temperature and pulses with a glowing ring, and each day's
published total is the exact sum of its hourly cells, so the heatmap Total
column and the bottom per-day pills always agree. Restart Home Assistant
and hard-refresh the browser after upgrading.

**0.8.3.12 behavior update — Forecast chart readability and theme-aware bar
colours.** The Forecast chart now has a subtle right-hand °C axis (rounded 5 °C
steps) and a compact inline legend for the stacked item colours and the
temperature line; stacked bar segments carry a 1px chart-background border so
every layer stays distinct, and the temperature line uses cream `#FEF3C7` in
dark mode and deep slate `#334155` in light mode. The Today pill shows a thin
progress bar for actual usage so far against the projected total, heatmap cell
numbers are 10px tabular, and the heatmap caption reads `cell colour = hourly
temperature · hover for exact °C`. Per-day pills below the heatmap show
`9.7°C–12.3°C · avg 11°C` on the second row. Each Home item in Power Flow →
Home now has **Dark colour** and **Light colour** pickers (Inverter
Configuration → Power Flow → Home, "Additional data shown in the home node");
the Forecast chart picks the colour matching the Home Assistant theme, with
defaults Left AC `#38BDF8`/`#0284C7`, Right AC `#6366F1`/`#4F46E5`, UniFi
`#2DD4BF`/`#0D9488`, Washing `#FBBF24`/`#D97706` and Dryer `#FB7185`/`#E11D48`.
Restart Home Assistant and hard-refresh the browser after upgrading so the new
card resources load.

**0.8.3.11 behavior update — compact heatmap labels and actual/forecast hover.**
The Forecast card's 7×24 **Hourly kWh by day** Day column now shows weekday +
ordinal day (e.g. `Thu 24th`) without month or year, with the full date in the
cell's native tooltip. The 7 per-day pills below it show `THU 24th` with the
forecast value right-aligned (`17.45kWh`) and a second row
`Temp (9.9°C - 12.4°C) mean 11°C`. Hovering a today elapsed hour displays both
actual and forecast kWh and temperature (`Actual/ Forecast 1.2kWh/2.2kWh`,
`Actual/ Forecast temp 8.0°C/8.7°C`), with teal tones when the forecast was
lower than actual (`#CCFBF1`/`#115E59` light, `#134E4A`/`#99F6E4` dark) and
violet tones when it was higher (`#EDE9FE`/`#5B21B6` light, `#4C1D95`/`#DDD6FE`
dark). Restart Home Assistant and hard-refresh the browser after upgrading so
the new card resources load.

**0.8.3.10 behavior update — heatmap temperature palette and theme styling.**
The Forecast card's 7×24 **Hourly kWh by day** heatmap now colours each hour
cell by its hourly temperature on a -20 °C to 40 °C palette (clamped outside
that range, neutral fallback when temperature is missing) instead of by kWh
intensity. Today's fully elapsed hours keep that temperature background and
show actual recorded kWh with glowing content instead of a greyed-out fill.
Header and Day/Total cells follow the Home Assistant light/dark theme
(`hass.themes.darkMode`), and the sticky left header/Day column has a faint
drop shadow. Restart Home Assistant and hard-refresh the browser after
upgrading so the new card resources load.

**0.8.3.09 behavior update — date format option.** A new **Date format**
setting under Power Flow → General (`DD/MM/YYYY` default, or `DD/MM`) controls
how dates are rendered across the integration: backend date strings (the inverter
datetime readout), Forecast card day labels, the Graphs card
hover readout and Trigger Logs card timestamps. The setting is stored in the
Power Flow display override and applied by all five cards; an empty or invalid
value falls back to the default. Restart Home Assistant and hard-refresh the
browser after upgrading so the new card resources load.

**0.8.3.08 behavior update — heatmap polish.** The 7×24 hourly kWh heatmap gets a brighter recolour: a translucent blue header row with white text, a bold light-blue Day column, and an amber daily Total column. Hovering an hour cell now shows a styled tooltip (matching the main chart's) with the day and date, hour range, forecast kWh for that hour, and the hourly temperature, edge-clamped within the heatmap; Day and Total cells keep their native tooltips. Release 0.8.3.03 removed the Forecast card header subtitle/AI note and bottom footer and added the daily-total column. The card resource revision moves to `v=0.8.3.08`; restart Home Assistant and hard-refresh the browser after upgrading.

**0.8.3.01 behavior update — corrected hourly distribution and remaining-day forecast.** Non-weather-sensitive forecast items now spread the daily total evenly across hours (learned time-of-use may still shape it), and weather-sensitive items fill missing hourly temperatures with the mean known-temperature weight, so partial provider temperature coverage no longer inflates particular hours. Today's `forecast_remaining` is the sum of the remaining-hours hourly profile with no intraday pace multiplier, and the re-forecasted (`blended`) total is actual usage so far + remaining. The Forecast chart's day click/hover hit areas now sit above the chart layers with explicit pointer events. The previous release added the pure-Python AI layer (backtested champion-challenger models, provider weighting/blending, conformal P10/P90 confidence, total reconciliation) and model/confidence metadata. Release notes cover the current release only — `CHANGELOG.md` remains the full history.

**0.8.2.7 behavior update — Today actual + remaining forecast UI (fix).**
The 7-day forecast sensor now publishes `today_detail` attributes used by the Forecast card. The Today pill shows actual usage so far (primary), plus remaining-day forecast and projected/blended total. Click Today for the detail overlay (actual so far, remaining, full-day forecast, blended per device). After upgrading, restart Home Assistant and hard-refresh the browser.

**0.8.2.7 behavior update — Weather slope UI.**
The Weather slope editor is now a top-level Inverter configuration tab. Forecast temperature moved there from Power flow → General. The slope table is per-degree (-15°C to 20°C) with a graph/crosshairs preview, and saved per-degree multipliers are used by forecast calculations.

**0.8.2.4 behavior note.**
Partial-day mean-power actuals use local-midnight elapsed hours.

**0.8.2.1 behavior update — yesterday's actual usage.**
The forecast card now shows a **Yesterday** pill with the recorded actual total
and each Home item's yesterday kWh in the legend, next to the existing
today/tomorrow/7-day forecast pills. The pill also reports the total that was
forecast for the same day and whether the actual came in higher, lower or in
line with it; click or tap it for a per-item forecast-versus-actual table that
names the items that missed the forecast. The chart adds a dimmed yesterday
column on the same kWh scale, pulses today's bars gently, and gives a hover or
tap tooltip with every item's value plus actual vs forecast temperature markers.
The values come from the same daily Recorder statistics as the fit, and
yesterday is hindcast by refitting without that day. The forecast mean
temperature is stored when published so the overlay can compare it with the
measured mean; no new sensor or option is required, and a day with no recorded
output shows `–`.

The Forecast card **Today** pill now shows **actual usage so far today + forecast for the remaining hours** (blended). Click **Today** to open the detail overlay (actual so far, remaining forecast, full-day forecast, blended total per device). The full-day `sensor.deye_energy_power_forecast_today` value remains the model's full-day forecast for compatibility.

The forecast uses hourly weather temperatures when available (24-hour profile), with a daily-mean fallback.

### Weather slope table (0.8.2.7)
The default slope table is calibrated against 60 complete local days (2026-10-17..2026-12-16) using only weather-dependent AC items (`sensor.s3em_ac_usage_power`, `sensor.proem50_right_ac_power`) versus `sensor.apollo_temp_1_95d600_temperature_probe` mean temperature. Observed bands supported a colder-steeper/milder-shallower shape; sub-zero bands remain extrapolated. You can still edit/reset the global table in **Inverter configuration → Weather slope**.

The temperature response is configurable under **Inverter configuration → Weather
slope**. The table is global (applies to every weather-dependent Home item) and
defines a **multiplier per degree** for temperature bands below 15.5 °C. Each
item keeps its own fitted baseline/slope from history; the table scales the
heating-degree contribution per band (effective HDD = sum of multiplier ×
degrees in that band). This makes the forecast nonlinear: you can give colder
bands a higher multiplier so 0 °C → -0.5 °C adds more than 5 °C → 4.5 °C. A
multiplier of 1.0 is linear. Save writes the shared entity-map override
(`power_flow_display.weather_slope_table`); the default curve is used when no
table is stored.
The Power Flow → General **History temperature sensor** field now matches the
Entity ID field styling.

**0.8.2.0 behavior update — seven-day appliance power forecast.**
The integration now publishes `sensor.deye_energy_power_forecast_today`,
`sensor.deye_energy_power_forecast_tomorrow` and
`sensor.deye_energy_power_forecast_7_days`, and adds the
`custom:deye-energy-forecast-card`. The forecast uses the custom rows in the
Power Flow **Home** node: each row has a **Weather dependent** checkbox, ticked
rows are regressed against heating degree days and projected with the daily
OpenMeteo forecast from `weather.home`, while unticked rows use their own recent
usage mean. The history temperature probe is set under Power Flow → General
(default `sensor.apollo_temp_1_95d600_temperature_probe`). The first values
appear after the Recorder has daily statistics and the weather forecast has been
fetched; allow a full update cycle after restart.

**0.8.1.15 behavior update — graphs, inverter labels and mobile Power Flow.**
Deye Energy Graphs now offers a `5min` range ahead of `1h/6h/24h/7d/30d/1y`
and still defaults to `24h`; short spans label the x-axis with seconds. The
Inverter configuration tab now shows the section heading `Inverter config`, the
`Load limit` field and the `Apply to Inverter` button. On screens 640 px wide or
narrower the Power Flow Power/Today pills flow above the diagram and are no
longer clipped. The 0.8.1.14 Manual Schedule messaging/refresh, 0.8.1.13
export/restore coverage and 0.8.1.12 Power Flow improvements remain
included.

## 7. Uninstall

Remove the integration in **Devices & services**, delete the card from your
dashboards and remove `custom_components/deye_energy`.
