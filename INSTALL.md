# Deye Energy 0.8.2.1 — installation and upgrade

This guide covers a first installation and an upgrade of Deye Energy 0.8.2.1.
Repository: <https://github.com/maverik-77/deye-energy>.

## 1. Before you start

- Home Assistant 2026.6 or newer.
- Your Deye inverter must already be available in Home Assistant. For MQTT,
  install the Sunsynk / Deye add-on and the MQTT integration first and check that
  `sensor.deye_battery_soc` and the `select.deye_prog*` entities exist.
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
4. Review each step (inverter, prices, Solcast, weather, TOU ranges). Every field
   is optional; a missing entity only limits the related capability.
5. Read the capability test, set the inverter's maximum AC power and confirm.

## 4. Lovelace card

**Mode UI/storage — automatic resource.** In the default dashboard mode the
integration registers the bundled card resource by itself; nothing to add.

**Mode YAML — manual configuration.** Add the resource yourself:

```yaml
lovelace:
  resources:
    - url: /deye_energy/deye-energy-card.js?v=0.8.2.1
      type: module
```

Then add the card:

```yaml
type: custom:deye-energy-card
```

A sample dashboard is in `dashboard/energy_manager.yaml` (card revision
`v=0.8.2.1`). After an upgrade, hard-refresh the browser (or clear the app
cache) so that the new card revision is loaded.

## 5. First-run checklist

1. Open the card and check that **Deye control** is **off** until you have
   reviewed the schedule.
2. Check the mapped physical TOU ranges in the Deye Energy integration
   configuration under **Settings → Devices & services**.
3. Check that the tariff under **Tariff and distribution** is **Octopus Energy →
   Intelligent Octopus Go** (or enter your own rates).
4. Switch **Deye control** on and watch the active manual row or physical TOU
   range take effect in the schedule panel.

## 6. Upgrade

1. Back up Home Assistant.
2. Update through HACS (or replace the folder) and restart.
3. Hard-refresh the browser. The resource revision is updated automatically in
   UI/storage mode; in YAML mode change `v=` to `0.8.2.1`.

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
export/restore coverage and 0.8.1.12 Power Flow/tariff improvements remain
included.

## 7. Uninstall

Remove the integration in **Devices & services**, delete the card from your
dashboards and remove `custom_components/deye_energy`.
