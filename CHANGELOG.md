# Changelog

All notable changes to Deye Energy. Versions before 0.8.0 are the history of the
upstream Deye Energy Manager project and are not repeated here. Attribution is
recorded at the bottom of README.md.

## [0.8.3.24] - 2027-01-02

### Added
- **PV visibility switch.** Inverter configuration → Power flow → PV gains a
  **Show PV in the Power Flow card** checkbox, stored as the boolean `show_pv`
  in the Power Flow display settings (on by default). When off, the PV node,
  its flow line, glow balls, arrowheads, halo and detail rows are hidden from
  the Power Flow card in both the desktop layouts and the portrait mobile
  layout; the remaining nodes keep their positions and flows. The backend
  validators accept `show_pv` with strict boolean validation and always emit
  it (defaulting to `true` when missing), and the override merge preserves it,
  so saved configurations without the key (older setups) keep PV visible.

### Changed
- **Inverter widget redesign.** The inverter node in the Power Flow card drops
  the "Status Online" row and the "Active" sub-label; the widget now uses an
  icon-left layout with the watts value right-aligned, and the temperature row
  is labelled **Temp**. The inverter ring is tightened (desktop radius
  121 → 100, mobile 102 → 88; stroke widths 9/7 unchanged), which pulls the
  desktop flow gaps in (Grid/Home 109.5, PV 91, Battery 121) and reduces the
  portrait mobile canvas height from 673 to 645.
- **Home node spacing.** The Home node now hugs its content like the Battery
  and Grid nodes (desktop base height 165 → 149) instead of carrying extra
  padding; the detail-row expansion logic is unchanged.
- **Tests and docs:** extended the power-flow, inverter-config and entity-map
  suites for the new behaviour and geometry. Updated `README.md`,
  `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`,
  `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.24**.
  Front-end behaviour change — restart Home Assistant after updating the
  integration as required by your installation method, then hard-refresh the
  browser so the new card resources load.

## [0.8.3.23] - 2027-01-02

### Added
- **Editable Power Flow summary pills.** The summary pills below the Power Flow
  diagram are now fully configurable in Inverter configuration → Power flow →
  General ("Summary pills below the Power Flow diagram"). When one or more chip
  groups are configured in `chip_rows.summary` (up to 20 groups, 6 items each,
  `{label, entity, format, kind, color}`), they replace the four built-in groups
  (Overall grid, Electricity, Gas, Export) in the configured order; an empty or
  missing list keeps the four default groups, so existing setups are unchanged.
  The General tab gains a **Load default pills** button that seeds the four
  default groups into the editor, resolving each entity through the draft's
  entity mapping with bundled-default fallbacks. Pills are deactivated by
  removing the group or item. No backend change: `validate_power_flow_payload`
  already accepted `chip_rows.summary`.

### Fixed
- **Main card schedule visibility.** The schedule section in `renderV073()` now
  honours the dashboard layout configuration — shown when `layout.section` is
  `schedule` in single-section mode and following `layout.sections.schedule` in
  multi-section mode — instead of rendering unconditionally.
- **Stale polarity-save rendering.** After a successful `save_power_flow_signs`,
  the System and diagnostics checkboxes show the saved signs immediately through
  a pending overlay rather than stale backend signs while the `dashboard_state`
  attribute catches up. The overlay is dropped as soon as the backend
  `power_flow_signs` signature changes (the backend is authoritative again), and
  a failed save keeps rendering the backend signs with only the error surfaced.
- **Schedule tab keyboard and focus.** Schedule tabs use a roving tabindex with
  `role="tab"`/`aria-selected`, support Arrow Left/Right/Up/Down, Home and End,
  and after a re-render focus moves onto the selected tab instead of dropping to
  `<body>`; touch/click activation resets, refreshes and refocuses the tab.
- **Graphs series compaction.** Series emptied by the °C plausibility filter are
  compacted away before rendering so paths, hover dots and the chart metadata
  share the same indexes — hover readouts no longer pair the wrong labels with
  the wrong dots — and a chart whose series are all empty now shows the "No
  history data for selected range" placeholder.
- **Trigger Logs filters, sort headers and entity handling.** The filter
  dropdown gains an "All entries" (`all`) option that bypasses the time cutoff;
  `default_filter` is validated against the supported filters; sortable column
  headers expose `aria-sort`; and a configured `entity` that does not exist no
  longer falls through to auto-detection, so the card shows its empty state
  instead of another entity's logs.

### Changed
- **Tests and docs:** added `tests/test_main_card_layout_polarity_tabs.js` and
  extended the graphs, power-flow, inverter-config and trigger-logs suites for
  the new behaviour; the Node suite is now 31 test files and the Python suite is
  unchanged at 565 tests (33 subtests). Updated `README.md`, `INSTALL.md`,
  `FUNCTIONALITY.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md`
  and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.23**.
  Front-end behaviour change — restart Home Assistant after updating the
  integration as required by your installation method, then hard-refresh the
  browser so the new card resources load.

## [0.8.3.22] - 2026-12-30

### Removed
- **Tariff and price functionality.** Removed `tariffs.py`, `tariff_catalog.py`,
  `price_sources.py` and `tariff_catalog.json`; the configuration wizard's
  Prices step; the `save_tariff_settings` and `refresh_tariff_catalog` services;
  scalar price sensors (`energy_price`, `buy_price_today`,
  `buy_price_tomorrow`, `sell_price_today`, `sell_price_tomorrow`); the
  `minimum_sell_price` number and Manual Schedule `min_sell_price` field; the
  price guard and price-contract/catalogue machinery; and the main card's price
  tables, Tariff and distribution tab and read-only Octopus price-data section.
  The Schedule page now has three tabs — Manual schedule, Deye Time Of Use and
  System and diagnostics — and the manual-active message appears only in Manual
  schedule. Schedule controls remain tabs, with accessible tab roles.
- **Price/tariff documentation and tests.** Removed price/tariff claims from
  `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CONTRIBUTING.md` and the sample dashboard, and
  deleted the tariff/price test suites. Existing saved price/tariff settings are
  no longer read or edited.

### Changed
- **Power-flow polarity preserved in System and diagnostics.** The grid and
  battery sign conventions (`grid_positive_is_import` and
  `battery_positive_is_discharge`, both defaulting to `True`) are now edited in
  the main card's System and diagnostics tab and saved through the new
  `save_power_flow_signs` service. `dashboard_state` exposes them as
  `power_flow_signs`; the backend applies the sign flips in
  `grid_power_reading()` and `battery_power_reading()`.
- **Configuration export/import and wiring restore.** Export/import now carries
  `power_flow_signs` instead of tariff settings, and wiring restore no longer
  includes price contracts, catalogue URL or seller identifiers.
- **Graphs hover performance.** Chart hover now uses pointer events with
  `requestAnimationFrame` throttling, binary-search series interpolation,
  cached bounding rectangles and readouts that update only when the displayed
  values change. Live entity `last_updated` is no longer part of the render
  signature, so hovering is not interrupted by background updates, and hover
  animation frames are cancelled on disconnect.
- **Licence and attribution.** The MIT licence now carries dual copyright
  notices for pasierbrg and maverik-77 and an explicit provenance block:
  upstream Deye Energy Manager code remains © pasierbrg, subsequent work is
  © maverik-77, and the project is Deye Energy for the Deye
  SUN-16K-SG01LP1-EU.
- **Tests and docs:** suite is 565 Python tests (33 subtests) and 30 Node test
  files. Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.22**.
  Backend and frontend changes — restart Home Assistant after updating the
  integration as required by your installation method, then hard-refresh the
  browser so the new card resources load.

## [0.8.3.21] - 2026-12-28

### Added
- **Forecast headline pill weather and top-item detail.** Today and Tomorrow
  show a representative MDI weather icon and weather line; Tomorrow adds its
  weekday and largest forecast item, and the Today pill still shows the weather
  line when `today_detail` is unavailable.

### Changed
- **Compact Forecast headline pills.** All four pills now use a compact
  label/value header row with condensed secondary lines. Next 7 days shows
  average kWh/day plus the seven-day temperature range/mean instead of
  P10–P90/confidence text. The pill grid and type are tightened.
- **Compact Power Flow summary chips.** The summary widgets below the diagram
  are now single-row title/value chips with no stacked title row or vertical
  margin.
- **Documentation audit.** Corrected Inverter configuration tab contents,
  forecast provider blending and Weather slope tab location, per-day legend
  wording, hourly kWh heatmap documentation, diagnostics wording, trigger-log
  pagination, Graph config location, quick-start wizard order and the
  Development test-dependency instructions.
- **Tests and docs:** expanded `tests/test_forecast_card.js` and
  `tests/test_power_flow_card.js` for the pill, weather-icon and
  summary-chip behavior. Suite remains 565 Python tests (33 subtests) and is
  now 30 JavaScript test files.
  Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.21**.
  Front-end behavior change — restart Home Assistant after updating the
  integration as required by your installation method, then hard-refresh the
  browser so the new card resources load.

## [0.8.3.20] - 2026-12-27

### Changed
- **Mobile Power Flow layout and curved links.** At widths of 640 px or less
  the portrait diagram now matches the desktop `left_right` arrangement:
  PV and Battery sit side by side on top, the Inverter ring is centred, and
  Grid and Home sit side by side below. Each mobile arrow starts at the centre
  of the entity halo edge facing the Inverter (PV/Battery bottom-centre,
  Grid/Home top-centre), follows a cubic curve, and joins wider side positions
  on the Inverter ring instead of the ring's top and bottom. Grid import/export
  and Battery charge/discharge keep separate direction-aware curves, with
  arrowheads, moving glow balls, glow filters and reverse-flow transitions
  preserved. Desktop layouts are unaffected by the mobile switch.
- **Desktop `left_right` curve alignment.** Left-right links keep their
  existing start/end points but now leave and enter each entity horizontally
  through its side edge, and meet the Inverter ring radially at the wider
  ±0.45R side joins. Forward and reverse Grid/Battery flows use their own
  direction-aware cubic curves instead of a fixed 75° tangent, keeping sampled
  cubic geometry, arrowheads and glow-ball spacing. Desktop `cross` links
  remain straight and radial.
- **Tests and docs:** updated `tests/test_power_flow_card.js` for the mobile
  entity-edge anchors, wider ring joins, curved geometry, glow-ball spacing,
  reverse directions and desktop `left_right` horizontal/radial tangents. Suite
  remains 655 Python tests (33 subtests) and 38 JavaScript test files. Updated
  `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.20**.
  Front-end behavior change — restart Home Assistant after updating the
  integration as required by your installation method, then hard-refresh the
  browser so the new card resources load.

## [0.8.3.19] - 2026-12-27

### Added
- **Recorded hourly temperatures on the Forecast chart.**
  The backend collects yesterday's recorded hourly probe means and today's
  completed hourly means from Recorder statistics, publishes
  `yesterday.hourly_temps_c` and `today_detail.hourly_actual_temp`, and uses
  the probe's live state for today's in-progress hour. The local hour is part
  of the forecast cache signature so hourly buckets and `today_detail` refresh
  at each hour boundary. The card draws recorded portions in cyan `#8fd0ff`
  and forecast portions in the usual temperature colour, splitting the line
  on missing hours; hover readouts label points `actual` or `forecast`, the
  hover dot follows the actual colour, the legend adds **Actual**, and the
  Today summary reports Actual and Forecast ranges separately. These values
  are presentation-only and never replace forecast `daily[].hourly_temps_c`
  or model inputs.
- **Dedicated portrait mobile Power Flow diagram.** At widths of 640 px or
  less the card uses a 460-wide viewBox with PV/Grid on top, Inverter centred
  and Battery/Home below. Node cards use compact padding, 44 px icons and
  22 px values; the forced 1100 px minimum height is removed; period pills sit
  above the SVG; and straight links connect each node halo to the Inverter
  ring through the same flow renderer, arrows, glow balls and filters. Mobile
  line strokes are slightly thicker and the line-glow filter covers the
  portrait viewBox. A `matchMedia` breakpoint listener re-renders on layout
  changes and is removed on disconnect. Desktop `cross` and `left_right`
  layouts above 640 px are unchanged.
- **Stacked mobile schedule tables.** At widths of 620 px or less the Manual
  Schedule and Deye Time Of Use tables render each row as a two-column
  labelled card instead of scrolling horizontally. Headers are visually
  hidden, TOU cells carry `data-label` captions, controls carry accessible
  labels, read-only Action cells are hidden, and inputs/selects use full-width
  44 px touch targets with 16 px text. Fixed boundary values and current-row
  glow styling remain.
- **Touch reordering for Manual Schedule.** In mobile edit mode the desktop
  drag handle is hidden and replaced by accessible Up/Down buttons that call
  the existing duration-preserving reorder logic, keeping contiguous
  `From`/`To` boundaries from `00:00`. Desktop drag-and-drop is unchanged.

### Changed
- **Tests and docs:** suite now holds 655 Python tests (33 subtests) and 38
  JavaScript test files, with coverage for the recorded forecast temperature
  curve and payload, live current-hour probe state and hourly cache refresh,
  mobile Power Flow geometry/layout/breakpoint lifecycle, mobile schedule
  cards and labels, manual Up/Down reordering, and unchanged desktop rules.
  Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.19**.
  Backend and frontend changes — restart Home Assistant and hard-refresh the
  browser after upgrading.

## [0.8.3.18] - 2026-12-26

### Removed
- **Control and read-back section removed.** The Enable Manager and
  schedule, Stop Manager and apply defaults, and Re-read entities buttons
  are gone from System and diagnostics. The backend
  `deye_energy.resume_manager` and `deye_energy.restore_defaults`
  services remain for automations and API calls.
- **System and diagnostics sections removed.** Physical Deye TOU ranges,
  Required entities, the Complete schedule data capability row, and the
  Operations assigned to entities collapsible are removed; the
  underlying `physical_tou_snapshot()` / provider-capability data is
  kept.
- **Architecture doc cleanup.** `docs/ARCHITECTURE.md` drops per-module
  line counts, the backend totals line, size-based sorting, and line
  anchors.

### Changed
- **Mobile 7-day forecast transposed.** Below 640 px the heatmap shows
  hours as rows and days as columns, with touch-safe sizing, scrolling
  and tooltip handling; the desktop grid is unchanged.
- **Schedule tables use larger type.** Deye Time Of Use and Manual
  schedule headers move from 10 px to 12 px and cells from 11 px to
  13 px (11 px for both on small screens).
- **Power Flow artwork cache-buster.** Node icon URLs carry
  `?v=<resource revision>`, so replaced artwork is fetched instead of
  being served from the browser cache.
- **CI actions on Node 24.** `actions/checkout` v5,
  `actions/setup-python` v6 and `actions/setup-node` v5 replace the
  Node 20 majors, still SHA-pinned.
- **Tests and docs:** tests asserting the removed sections pruned; suite
  now holds 651 Python tests (33 subtests) and 38 JavaScript test
  files. Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`,
  `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and
  `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to
  **0.8.3.18**. Backend and frontend changes — restart Home Assistant
  and hard-refresh the browser after upgrading.

## [0.8.3.17] - 2026-12-26

### Removed
- **Solcast forecast ingestion removed.** The Solcast mapping step, its
  current-power/forecast/peak sensors, history snapshots and accuracy
  tracking are gone; the weather entity remains an auxiliary risk signal.
- **Sales statistics removed.** The Sales section and its sold-energy/value
  sensors and stored sales history are gone. The Selling-mode controls
  (`stop_selling`, work modes) and the `daily_energy_sold` grid-export sensor
  are kept.
- **Schedule settings overlay removed.** There is no longer a settings
  overlay or gear button on the Schedule page; System and diagnostics is a
  tab on the base page alongside Manual schedule and Deye Time Of Use. The backend `save_charge_profile`,
  `save_normal_profile` and `save_default_settings` services remain for
  automations and API calls.

### Changed
- **Forecast card Today overlay** table is wrapped in a scrollable container
  so wide tables fit without horizontal scroll of the page.
- **Codebase audit.** Dead code removed across the backend (`manager.py`,
  `telemetry.py`, `const.py`, and the
  unreferenced `async_set_*_if_needed` helpers) and the cards. CI
  syntax/mirror checks cover all cards and actions
  are pinned to commit SHAs.
- **Tests and docs:** Solcast consistency tests removed; new telemetry tests added. Suite now holds 653 Python tests (33 subtests)
  and 38 JavaScript tests. Updated `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and
  `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.17**.
  Backend and frontend changes — restart Home Assistant and hard-refresh the
  browser after upgrading.

## [0.8.3.16] - 2026-12-24

### Changed
- **Light-mode forecast temperature is white.** The forecast chart's
  temperature line, mean markers, °C axis and hover temperature readout now
  use `#FFFFFF` in light mode (including `sun` artwork above the horizon);
  dark mode keeps cream `#FEF3C7`.
- **Taller battery SOC bar.** The power-flow battery gauge window is
  extended — light `top: 45.3%`, `height: 25.9%`; dark `top: 45.7%`,
  `height: 27%` — and the segment container has no inset padding, so the
  ten 10% segments fill the full gauge height instead of being squeezed
  inside a padded frame.
- **Dark solar-pv artwork re-encoded.** `pf-solar-pv-dark.svg` now embeds a
  true 256×256 PNG (133,885 bytes), replacing a mislabelled 1024×1024 JPEG
  (615,179 bytes) whose `data:image/png` declaration browsers reject. All
  ten `pf-*.svg` artwork files are now uniform 256×256 viewBox / PNG.
- **Tests and docs:** Forecast card tests assert the white light-mode
  temperature; power-flow tests assert the extended gauge window and
  padding-free segment container. Updated `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md`
  and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.16** so
  browsers fetch the updated cards instead of the cached 0.8.3.15 modules.
  Front-end only — no Home Assistant restart is needed.

## [0.8.3.15] - 2026-12-24

### Changed
- **Point-mode items forecast a full daily total.** Home items with
  `usage_mode: point` (Washing, Dryer) previously published only the current
  hour's share, so their bars were invisible. They now publish the fitted
  full daily total at day level with every hourly cell at zero — no per-hour
  forecast for switch-on/switch-off appliances — and the day total combines
  both types as the hourly sum plus point items' daily totals. Today's
  "forecasted remaining" for point items is the full-day forecast less
  actual so far.
- **Forecast follows the artwork source.** The forecast card now uses the
  same Artwork source as the power-flow card (Power Flow -> General -> Node
  artwork): `theme` follows `hass.themes.darkMode`, `sun` follows
  sunrise/sunset with a theme fallback. Bar colours, the temperature line,
  the heatmap theme and hover tones all follow it, and the render signature
  re-renders on sunrise/sunset crossings.
- **Today overlay is wider.** The Today panel is `min(920px, 100%)` instead
  of the shared 680px modal panel, so its six columns fit without horizontal
  scroll on desktop; the Yesterday overlay is unchanged.
- **SVG power-flow artwork.** Node artwork (battery, grid, home, inverter,
  solar-pv, light/dark) moves from `pf-*.png` to `pf-*.svg` (same 256x256
  viewBox, so the battery gauge window is unchanged) and the PNG assets are
  removed.
- **Battery widget.** The redundant Charging/Discharging/Idle text is
  removed — the sign of the watts value shows direction. The translucent
  single-fill gauge overlay is replaced by an opaque, code-drawn 10-segment
  SOC bar covering the artwork's own battery fill, each segment coloured by
  its percentage band (red 0–20%, amber 20–50%, green 50–100%).
- **Power | Today toggle.** The two buttons sit in a single subtle segmented
  pill track (translucent background, hairline border, 4px padding) instead
  of floating independently; inactive buttons are borderless inside the
  track.
- **Tests and docs:** Forecast card tests cover the artwork source and the
  wider Today panel; power-flow tests cover the segmented SOC bar and pill
  track; power-forecast tests cover point-mode daily totals and Today's
  point-item remaining. Updated `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md`
  and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.15** so
  browsers fetch the updated cards instead of the cached 0.8.3.14 modules.

## [0.8.3.14] - 2026-12-24

### Changed
- **Smooth chart hover.** The crosshair line and temperature dot now follow
  the pointer continuously instead of snapping to the day centre, and the
  temperature is linearly interpolated between neighbouring hourly points
  instead of stepping hour to hour. The tooltip contents are rebuilt only
  when the hovered day changes.
- **Smaller hover text and collision avoidance.** The on-chart hover readout
  shrinks to 8px, the tooltip temperature row to 10px, and day kWh labels
  to 9px. The tooltip now estimates the temperature readout's footprint and
  picks the first placement (right, left, above, below) that fits inside the
  chart and does not cover it.
- **Surrounds.** The legend strip moves inside the chart's bordered
  surround, and the Hourly kWh by day heatmap gets its own bordered
  surround with fully bordered header cells (top and sides included). The
  footnote between the heatmap and the per-day pills is removed.
- **Per-device actuals in elapsed-hour hover.** Hovering an elapsed
  heatmap hour now lists each device's actual consumption below the
  totals, with the same legend colours and names as the bar chart, taken
  from `today_detail.hourly_actual[].devices`.
- **Tests and docs:** Forecast card tests cover interpolation, crosshair
  tracking, tooltip collision avoidance, the surround wrapping and the
  per-device hover breakdown. Updated `FUNCTIONALITY.md`, `README.md`,
  `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md`
  and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.14** so
  browsers fetch the updated card instead of the cached 0.8.3.13 module.

## [0.8.3.13] - 2026-12-24

### Changed
- **Shorter, tidier Forecast bar chart.** The chart height drops from 300px
  to 240px (20% shorter) and bars narrow from 62% to 54% of each day slot,
  while the temperature line still spreads over the full slot width. The
  hourly temperature polyline is now a single continuous line joined across
  day boundaries (previously one polyline per day left a gap between days);
  today's elapsed hours still break the line rather than inventing values.
- **Smaller chart fonts and tiny mean dots.** Chart fonts shrink slightly
  (bar values 11→10px, weekday labels 9→8px, axis labels 8→7px, hover
  readout 10→9px) except the hover overlay, which keeps its size. Actual
  and forecast mean-temperature dots shrink to r 2.4 / r 2.0, and the left
  kWh axis now mirrors the right °C axis with tick marks and a `kWh` header.
- **Legend at the bottom middle.** The device/temperature legend moves from
  above the chart to centred below it, with larger 12px swatches.
- **Current-hour heatmap cell.** The current hour takes its temperature from
  the weather provider's live current temperature (the hourly forecast
  starts at the next hour) and pulses with a glowing ring, styled like its
  temperature neighbours instead of as missing data.
- **Consistent day totals.** A day's published `total` is now the exact sum
  of its published hourly cells for complete 24-hour profiles, and both the
  heatmap Total column and the per-day pills read through one `_dayTotal`
  helper, so the two displays always agree.
- **Tests and docs:** Forecast card tests cover the 240px height, 0.54 bar
  fraction, continuous polyline, kWh axis, tiny dots, current-hour cell and
  day-total agreement; Python tests cover the hourly-cell total and the
  current-hour temperature backfill. Updated `FUNCTIONALITY.md`,
  `README.md`, `INSTALL.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`,
  `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.13** so
  browsers fetch the updated card instead of the cached 0.8.3.12 module.

## [0.8.3.12] - 2026-12-24

### Changed
- **Forecast chart readability.** The stacked bar chart gains a subtle
  right-hand °C axis (rounded 5 °C steps, e.g. 0°C to 15°C) and a compact
  inline legend above the chart naming the stacked item colours and the
  temperature line. Stacked bar segments carry a 1px chart-background border
  (`#06131c`) for crisp edges, and the temperature line is cream `#FEF3C7`
  in dark mode and deep slate `#334155` in light mode.
- **Theme-aware, editable Home item colours.** Each Home row in Power Flow →
  Home ("Additional data shown in the home node") now has **Dark colour** and
  **Light colour** pickers, persisted as `color_dark`/`color_light` through
  `save_power_flow_display` and published on the forecast sensor's
  `devices[]`. The chart picks the colour matching `hass.themes.darkMode`.
  Defaults: Left AC `#38BDF8`/`#0284C7`, Right AC `#6366F1`/`#4F46E5`, UniFi
  `#2DD4BF`/`#0D9488`, Washing `#FBBF24`/`#D97706`, Dryer `#FB7185`/`#E11D48`.
  The Entity ID input in that table is narrowed from 480px to 340px to fit
  the two colour columns.
- **Today progress bar, heatmap and pill polish.** The Today pill shows a thin
  progress bar for actual usage so far against the projected total; heatmap
  cell numbers move to a 10px semibold tabular font; the heatmap caption is
  corrected to `cell colour = hourly temperature · hover for exact °C`; and
  the per-day pills below the heatmap shorten to
  `9.7°C–12.3°C · avg 11°C` with the second row reserved so all seven stay
  the same height.
- **Tests and docs:** New Forecast card tests cover the right-hand °C axis,
  inline legend, segment borders, theme-aware temperature line and bar
  colours; Inverter Configuration tests cover the Dark/Light colour pickers,
  defaults and save round-trip; Python tests cover `color_dark`/`color_light`
  validation, item resolution and payload propagation. Updated
  `FUNCTIONALITY.md`, `README.md`, `INSTALL.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.12** so
  browsers fetch the updated card instead of the cached 0.8.3.11 module.

## [0.8.3.11] - 2026-12-24

### Changed
- **Hourly kWh heatmap — compact day labels and per-day pills.** The Day column
  now shows weekday + ordinal day (e.g. `Thu 24th`) without month or year,
  keeping the full date in the cell's native tooltip and using the compact day
  in hour-hover tooltips. The 7 per-day pills below the heatmap now show an
  uppercase weekday and ordinal day (`THU 24th`) with the forecast total
  right-aligned and unlabelled (`17.45kWh`) on the first row, and
  `Temp (9.9°C - 12.4°C) mean 11°C` on the second row (low/high hourly
  temperature range and rounded mean), replacing the previous Usage/Mean/Low/
  High metric grid.
- **Elapsed-hour hover overlay — actual and forecast values.** Elapsed hour
  cells now carry both actual and forecast kWh/temperature. When both are
  available the hover overlay shows `Actual/ Forecast` with
  `1.2kWh/2.2kWh` and `Actual/ Forecast temp` with `8.0°C/8.7°C`. When the
  forecast is lower than actual (under-predicted), the overlay uses
  `#CCFBF1`/`#115E59` in light mode and `#134E4A`/`#99F6E4` in dark mode;
  when the forecast is higher than actual (over-predicted), it uses
  `#EDE9FE`/`#5B21B6` in light mode and `#4C1D95`/`#DDD6FE` in dark mode.
  Matching actual/forecast and forecast-only cells keep the default styling.
- **Tests and docs:** Added ordinal-suffix, compact pill, actual/forecast
  overlay and light/dark under/over-prediction checks to the Forecast card
  tests, and updated `FUNCTIONALITY.md`, `README.md`, `INSTALL.md`,
  `AGENTS.md`, `docs/ARCHITECTURE.md`, `RELEASE_NOTES.md` and `CHANGELOG.md`.
- Bumped the Deye Energy integration/card resource version to **0.8.3.11** so
  browsers fetch the updated card instead of the cached 0.8.3.10 module.

## [0.8.3.10] - 2026-12-24

### Changed
- **Hourly kWh heatmap — temperature-based colours and theme styling.** Hour
  cells are now coloured by hourly temperature using a -20 °C to 40 °C palette
  (`#08519C` cold blue through `#FFF7BC` and `#FEB04B` to `#E31A1C` hot red;
  clamped outside that range, with a neutral fallback when no temperature is
  available) instead of a blue kWh-intensity scale, with contrast-aware cell
  text. Today's fully elapsed hours keep the same temperature background and
  show actual recorded kWh with glowing content instead of a greyed-out
  background. Header and Day/Total cells follow the Home Assistant
  light/dark theme (`hass.themes.darkMode`) with distinct background, text and
  border colours; the sticky left header/Day column carries a faint
  `2px 0 6px rgba(0, 0, 0, 0.12)` drop shadow. The scale legend and footnote
  now describe the temperature palette.
- **Tests and docs:** Added heatmap palette, contrast, elapsed-hour glow,
  light/dark styling, drop-shadow and darkMode re-render checks to the
  Forecast card tests, and updated `FUNCTIONALITY.md` to match.
- Bumped the Deye Energy integration/card resource version to **0.8.3.10** so
  browsers fetch the updated card instead of the cached 0.8.3.09 module.

## [0.8.3.09] - 2026-12-24

### Added
- **Date format option (Power Flow → General).** A new **Date format** setting
  (`DD/MM/YYYY` default, or `DD/MM`) controls how dates are rendered across the
  integration: backend date strings (sales rows and the inverter datetime
  readout), Forecast card day labels, the Graphs card hover readout and
  Trigger Logs card timestamps. The setting is stored in the Power Flow display
  override and applied by all five cards; an empty or invalid value falls back
  to the default. Graphs x-axis tick labels stay time-only.
- **Tests for the date format and heatmap actuals.** New card tests cover the
  date-format stamp on the main card, Graphs hover readout and Trigger Logs
  timestamps (both formats, case-insensitivity, invalid/empty fallback,
  zero-padding, empty and invalid timestamp handling), and the heatmap's
  recorded `Actual temp` label and actual kWh/temperature cell kinds for
  elapsed hours.

### Changed
- Bumped the Deye Energy integration/card resource version to **0.8.3.09** so
  browsers fetch the updated card instead of the cached 0.8.3.08 module.

## [0.8.3.08] - 2026-12-23

### Changed
- **Hourly kWh heatmap — today's elapsed hours show actuals.** For the current
  day row, fully elapsed hours (`hour < current hour`) are greyed out and display
  actual recorded kWh from recorder hourly statistics instead of forecast values;
  the in-progress current hour and future hours remain forecast (blue) cells. If
  no actual is available for an elapsed hour, the forecast value is kept as a
  fallback.
- **Compacted hour-cell hover tooltip.** The tooltip now uses 2 rows: the header
  shows the day + hour range (e.g. `Wed 12/23  05:00–06:00`), and the second row
  shows `Actual`/`Forecast` with the kWh value.
- **Actual temperature on past hours.** For elapsed past hours the tooltip shows
  the recorded actual hourly temperature (labelled `Actual temp`) when
  available, falling back to the forecast temperature; future/current hours show
  the forecast `Temperature`.
- **Per-day summary pills.** Below the heatmap, 7 flat per-day pills (one per
  forecast day) show Usage, Mean, Low and High for that day.
- **Heatmap left-edge fix.** Added padding to the heatmap scroll container so the
  left edge is not clipped.
- **Backend:** `today_detail` now includes `hourly_actual` (per-hour actual kWh
  for today) and `hourly_actual_temp` (per-hour recorded mean temperature for
  today) sourced from recorder hourly statistics; wiring is backward-compatible.
- Bumped the Deye Energy integration/card resource version to **0.8.3.08** so
  browsers fetch the updated card instead of the cached 0.8.3.07 module.

## [0.8.3.07] - 2026-12-23

### Changed
- **Hourly kWh heatmap — today's elapsed hours show actuals.** For the current
  day row, fully elapsed hours (`hour < current hour`) are greyed out and display
  actual recorded kWh from recorder hourly statistics instead of forecast values;
  the in-progress current hour and future hours remain forecast (blue) cells. If
  no actual is available for an elapsed hour, the forecast value is kept as a
  fallback.
- **Compacted hour-cell hover tooltip.** The tooltip now uses 2 rows: the header
  shows the day + hour range (e.g. `Wed 12/23  05:00–06:00`), and the second row
  shows `Actual`/`Forecast` with the kWh value (redundant header kWh and the
  separate time row removed).
- **Actual temperature on past hours.** For elapsed past hours the tooltip shows
  the recorded actual hourly temperature (labelled `Actual temp`) when
  available, falling back to the forecast temperature; future/current hours show
  the forecast `Temperature`.
- **Bottom summary pills.** Replaced the per-device "Yest." legend chips below
  the heatmap with four summary pills: Forecasted usage (next 7 days), Mean temp
  (7-day average), Lowest temp and Highest temp (forecast range).
- **Backend:** `today_detail` now includes `hourly_actual` (per-hour actual kWh
  for today) and `hourly_actual_temp` (per-hour recorded mean temperature for
  today) sourced from recorder hourly statistics; wiring is backward-compatible.
- Bumped the Deye Energy integration/card resource version to **0.8.3.07** so
  browsers fetch the updated card instead of the cached 0.8.3.06 module.

## [0.8.3.06] - 2026-12-23

### Changed
- **Hour-cell hover tooltip simplification.** The tooltip that appears when
  hovering an hour cell no longer repeats the full ISO date (e.g.
  `2026-12-23`) next to the day label — the row label already shows the short
  form (`Wed 12/23`), so the tooltip now reads just `Wed 12/23` plus the kWh
  value. The chart's daily tooltip (short `12/23` stamp) is unchanged.
- Bumped the Deye Energy integration/card resource version to **0.8.3.06** so
  browsers fetch the updated card instead of the cached 0.8.3.05 module.

## [0.8.3.05] - 2026-12-23

### Changed
- **Hourly kWh heatmap readability pass.**
  - Hour-cell text grows from 8px to 9px.
  - Cell text colour is now intensity-aware: bright cells (≥ 55% of the weekly
    peak) get dark navy text, darker cells keep light text, and zero/missing
    cells show a muted grey `·` instead of bright white.
  - The Day and Total columns are sticky when the 24-hour grid scrolls
    horizontally, with opaque backgrounds so scrolled cells don't show through;
    the "Day"/"Total" header corners stick with them.
  - The daily Total box border is softened (.45 → .3) and its background made
    opaque for the sticky stack.
- Bumped the Deye Energy integration/card resource version to **0.8.3.05** so
  browsers fetch the updated card instead of the cached 0.8.3.04 module.

## [0.8.3.04] - 2026-12-23

### Changed
- **Hourly kWh heatmap recolour.** The 7×24 grid gets a brighter colour scheme:
  the day/time header row is a translucent blue band with pure-white text, the
  Day column is highlighted in bold light blue, and the daily Total column is
  amber.
- **Hour-cell hover tooltip.** Hour cells no longer use the plain browser
  `title` tooltip; hovering one now shows a styled tooltip (matching the main
  chart's) with the day and date, the hour range (e.g. "14:00–15:00"), the
  forecast kWh for that hour ("no forecast" when missing), and the hourly
  temperature. The tooltip is edge-clamped within the heatmap. Day and Total
  cells keep their native tooltips.
- Bumped the Deye Energy integration/card resource version to **0.8.3.04** so
  browsers fetch the updated card instead of the cached 0.8.3.03 module.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and the release notes.
- Forecast card tests now count their checks dynamically and cover the new
  heatmap hover behaviour (161 checks).

## [0.8.3.03] - 2026-12-23

### Changed
- **Forecast card cleanup.** Removed the header subtitle ("Next 7 days …",
  weather provider / history probe) and the AI model note, and the bottom
  fit/weather footer, along with the code that fed them (`model`,
  `generated_at`, `weather_entity`, `forecast_provider`, `temperature_entity`
  and `fit_days` are no longer read into the card payload).
- **Hourly kWh heatmap.** Added a daily-total column immediately after Day
  (from `total`, falling back to the sum of the day's hourly kWh), and made
  the day/time header more prominent with all 24 hours labelled.
- Bumped the Deye Energy integration/card resource version to **0.8.3.03** so
  browsers fetch the updated card instead of the cached 0.8.3.02 module.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and the release notes.

## [0.8.3.02] - 2026-12-21

### Added
- **Forecast card hourly detail.** The main chart draws one OpenMeteo hourly
  temperature curve per forecast day, and a new 7×24 grid shows forecast kWh per
  hour with temperature in each cell's tooltip. Hovering the chart reports the
  hovered hour's temperature and the day's hourly temperature range.

### Changed
- Bumped the Deye Energy integration/card resource version to **0.8.3.02** so
  browsers fetch the updated card instead of the cached 0.8.3.01 module.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md` and the release notes.

### Fixed
- The forecast chart's accessible label now describes the hourly temperature
  curve as well as the daily mean markers.

## [0.8.3.01] - 2026-12-21

### Fixed
- **Graphs card sentinel temperatures.** The Sunsynk/Deye multi bridge reports
  sentinel temperatures (e.g. `-50.025 °C`, `-100 °C`) when a probe is absent.
  Graph series with the `°C` unit now exclude implausible values (outside
  `-40…95 °C`), so a missing probe no longer skews the temperature axis or the
  chart shape.

### Changed
- Bumped the Deye Energy integration/card resource version to **0.8.3.01**.
- Added `docs/ARCHITECTURE.md` and updated `README.md`, `INSTALL.md`,
  `FUNCTIONALITY.md`, `AGENTS.md` and the release notes; refreshed the stale
  hardcoded version string in the main card's diagnostics footer.

## [0.8.3.00] - 2026-12-20

### Fixed
- **Forecast hourly distribution.** Non-weather-sensitive items now use a flat
  hourly base (learned time-of-use may still shape it), and weather-sensitive
  items fill missing hourly temperatures with the mean of known-temperature
  weights. Partial provider temperature coverage no longer inflates specific
  hours or changes the daily total.
- **Today's remaining forecast and re-forecasted total.**
  `today_detail.forecast_remaining` is now the sum of the remaining hours in the
  hourly profile, with no intraday actual-vs-expected pace multiplier.
  `today_detail.blended` is `actual_so_far + forecast_remaining` per device and
  in total.
- **Forecast chart day click/hover.** Day hit areas are rendered in a top SVG
  layer with explicit pointer events, and the crosshair overlay cannot swallow
  pointer input.

### Changed
- Bumped the Deye Energy integration/card resource version to **0.8.3.00**.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md` and release notes.

### Tests
- Added regression coverage for flat hourly profiles with missing temperatures,
  top-layer day hit areas/pointer events, and the actual + remaining today total.

### Notes
- Synced the updated integration files to the installed integration. No Home
  Assistant restart/reload was performed.

## [0.8.2.9] - 2026-12-20

### Added
- **Forecast AI layer (`forecast_ai.py`)**: pure-Python, no external ML dependencies. Includes rolling-origin backtests, a small gradient-boosted challenger model, calendar/weather/lag features, conformal P10/P90 intervals, provider score weighting/blending, adaptive bias, contextual outlier flags, and hierarchical total reconciliation.
- **Forecast model/confidence metadata**: the 7-day forecast payload/sensor now exposes `forecast_provider`, `week_p10_kwh`, `week_p90_kwh`, `confidence`, and `model` summary (version, mode, provider weights/scores, reconciliation, per-item diagnostics).
- **Forecast card confidence/model context**: the 7-day Forecast card shows P10–P90/confidence and model/provider context, and includes these fields in its render signature.
- **Tests**: added `tests/test_forecast_ai.py` for backtest/interval/reconciliation/provider-weight/outlier helpers.

### Changed
- **Forecast accuracy pipeline**: weather-dependent items are evaluated with a champion-challenger backtest (HDD baseline vs ensemble) and may use the winning blend; provider day temperatures can be blended by learned provider scores; weekly/daily totals are reconciled to a direct total model; remaining-today forecast is intraday-nowcast from actual-so-far vs expected-so-far pace.
- **Forecast data model**: daily samples/weather rows carry richer temperature/condition context used by AI features; forecast sensor attributes include model/confidence fields.
- **Repo guidance**: added `AGENTS.md` describing app structure, safety invariants, and agent change rules.

### Notes
- Bumped the Deye Energy integration/card resource version to **0.8.2.9**.
- No HA restart/reload performed by this commit.

## [0.8.2.8] - 2026-12-18

### Changed
- **Forecast chart polish.** Each day's stacked device segments now share one rounded clip with a subtle top highlight instead of independently rounded slices, the bar is slightly wider, the temperature line is thinner (`stroke-width` 1.3), and the X/Y axis labels are smaller. Numeric forecast-table headers are right-aligned.
- **Weather slope tab order and graph hover.** Weather slope is now the last top-level Inverter configuration tab (after Graph config). Hovering its graph updates an in-place overlay instead of rerendering the whole card; the graph axis labels are smaller and the history temperature sensor input is wider.

### Performance
- **Forecast day-profile hover.** The 24-hour day-profile SVG is rebuilt only when the hovered day changes, and not at all while a day is pinned, instead of being regenerated on every pointer move. Crosshair, tooltip and cursor updates still track the pointer.

### Added / Tests
- Forecast card tests cover the rounded bar clip, reduced line width/axis fonts, and that pointer moves within a day do not rebuild the day profile.
- Inverter configuration tests cover the top-level tab order and the in-place slope hover overlay.
- Release notes now contain only the current release; the obsolete 0.8.0 release notes and their dedicated tests were removed.

### Notes
- Bumped the Deye Energy integration/card resource version to **0.8.2.8**.

## [0.8.2.7] - 2026-12-17

### Fixed
- **Today detail published to forecast card.** The 7-day forecast sensor now exposes `today_detail` (and `today`/`tomorrow`/`calc_mode`) attributes so the Forecast card can show actual-so-far + remaining-day forecast in the Today pill and open the Today detail overlay.

### Added / Tests
- Added regression coverage asserting `power_forecast_week_attrs()` exposes `today_detail`/`today`/`tomorrow`/`calc_mode` for the card.

### Changed
- Bumped the Deye Energy integration/card resource version to **0.8.2.7**.

## [0.8.2.6] - 2026-12-17

### Changed
- **Today forecast pill clarity (actual + remaining).** The Forecast card Today pill now shows **actual usage so far** as the primary value, plus **remaining-day forecast** and **projected (blended) total**. Clicking/tapping opens the Today detail overlay.
- **Today detail overlay wording/coverage.** The Today overlay (same modal pattern as Yesterday) shows per-item actual-so-far, remaining forecast, full-day forecast and blended/projected totals for the rest of today; docs/tests updated for this behavior.
- **Weather slope moved to top-level tab.** The Weather slope editor is now a top-level section (same level as Inverter configuration / Power flow / Graph config) instead of a subtab under Inverter configuration.
- **Forecast temperature moved to Weather slope tab.** The forecast history temperature sensor setting was removed from Power flow → General and added to the Weather slope tab (same saved mapping).
- **Per-degree weather slope table (-15°C to 20°C).** The slope table is now displayed/edited as one row per degree (36 rows) with multiplier per °C band. Existing saved band tables are expanded to per-degree rows for editing/display.
- **Weather slope graph added.** Added a visual graph above the table (multiplier vs outside temperature) with hover crosshairs/value tooltip and click-to-set preview temperature.
- **Slope-table limit increased for per-degree editing.** Backend `power_flow_display.weather_slope_table` validation now allows up to 80 rows (was 20) so per-degree tables can be saved.

### Notes
- Forecast calculations already consume the configured `weather_slope_table` from Power flow display settings; saving the Weather slope tab updates that same payload used by the forecast.
- Bumped the Deye Energy integration/card resource version to **0.8.2.6**.

## [0.8.2.4] - 2026-12-17

### Fixed
- **Forecast “Today” actual-so-far (non-UTC timezones, mean-power stats):** Partial-day actual calculation for recorder mean-power sensors now uses elapsed hours since **local midnight** (instead of UTC-midnight-based elapsed time). This prevents understated/incorrect “actual so far” values in the Today pill/detail when Home Assistant/local timezone is not UTC.
- **Forecast card DOM safety/cleanup:** Forecast card HTML escaping now escapes single quotes (`'`) as well, and the card clears cached chart/selection state on disconnect to avoid stale model/DOM references after card removal/reconnect.
- **Manager unload defensive cleanup:** `async_unload()` now cancels/clears a pending input-debounce handle if present (defensive background-task cleanup).

### Added / Tests
- Added forecast regression coverage for:
  - partial-day mean-power local-midnight elapsed-hour handling
  - cumulative-meter partial-day values preferring recorder `change` (when present)

### Changed
- Bumped the Deye Energy integration/card resource version to **0.8.2.4**.

## [0.8.2.2] - 2026-12-14

### Added

- **Weather slope table (nonlinear temperature forecast)**: the 7-day forecast no longer treats every degree below 15.5 °C the same. A new global **Weather slope** tab under **Inverter configuration** (editable, saved in the shared Deye Energy config) defines per-degree multipliers by temperature band (e.g. colder bands can carry a higher multiplier). The model keeps each weather-dependent item's own fitted baseline/slope from history, but applies an *effective* heating-degree-day value integrated from the table, so colder drops (for example 0 °C to -0.5 °C) can add more energy per degree than milder drops (5 °C to 4.5 °C). The configured table is stored in `power_flow_display.weather_slope_table` and included in the forecast payload (`weather_slope_table` / `weather_slope_table_default`); an empty/missing table falls back to the default curve.
- **Docs**: README/INSTALL/FUNCTIONALITY updated to document the weather slope table and the nonlinear temperature calculation.

## [0.8.2.1] - 2026-12-13

### Added

- **Yesterday actuals in the forecast card**: the card now shows a **Yesterday** pill with the previous day's recorded total and each Home item's actual kWh in its legend chip, so the forecast can be compared with real usage. The 7-day sensor exposes a `yesterday` block (`date`, `total` and per-item `devices`) alongside the forecast payload, read from the same daily Recorder statistics as the fit; a day with no recorded value shows `–` and is excluded from the pill total.
- **Yesterday versus forecast**: each item is hindcast for yesterday by refitting without that day's sample and evaluating the model at yesterday's measured mean temperature, so the comparison is honest rather than in-sample. The `yesterday` block gains a `forecast` sub-block (`devices`, like-for-like `total`, `complete` flag and the day's mean `temperature`). The Yesterday pill shows the forecast total and whether the actual came in higher, lower or in line with it, and clicking or tapping it opens a **device detail overlay** — a table of each Home item's forecast, actual and signed difference with a status badge, a totals row and a summary naming the items that missed the forecast.
- **Chart interaction and actual-usage column**: yesterday is drawn as an eighth column using dimmed versions of the same item colours (not a separate pattern), with its own total on the shared kWh scale; today's bars pulse gently (suppressed under `prefers-reduced-motion`); and hovering or tapping a day shows a column highlight, a crosshair and a tooltip listing every Home item's value for that day plus the total.
- **Actual vs forecast temperature**: the forecast stores each published daily mean temperature so yesterday can be compared with what was forecast for that day. The 7-day payload records the probe's measured mean as `yesterday.temperature` and the published forecast mean as `yesterday.forecast.temperature` (null when no stored value exists yet). The chart marks both (actual/forecast) on yesterday, the tooltip labels them, and the device detail overlay shows the temperature comparison.
- **Power Flow field alignment**: the *Forecast temperature* section now carries the same `pf-group` styling as the node groups, so the **History temperature sensor** input matches the **Entity ID** fields instead of rendering as a bare text box.
- **Regression coverage**: `tests/test_power_forecast.py` covers the yesterday actual block, the hindcast (including that it ignores yesterday's actual, missing temperature and missing prior history), the stored/retained forecast temperature and its absence when no complete day is recorded; `tests/test_forecast_card.js` covers the Yesterday pill, its forecast line and higher/lower/in-line phrasing, the device detail overlay rows, totals and off-forecast summary, the dimmed actual column, the pulse class, the hover model (per-item values, totals and actual-vs-forecast temperatures) and the per-item actuals; `tests/test_inverter_config_card.js` asserts the probe input uses the Power Flow field styling.

### Changed

- The card resource revision is now `v=0.8.2.1`; hard-refresh the browser after upgrading.

## [0.8.2.0] - 2026-12-11

### Added

- **Seven-day appliance power forecast**: a new `forecast.py` model fits the last 60 complete days of Recorder daily statistics for the custom rows in the Power Flow **Home** node. Each Home row has a **Weather dependent** checkbox: ticked rows are regressed on heating degree days (`HDD = max(0, 15.5 °C − daily mean temperature)`) and only use the fitted slope when it is positive and R² clears 0.25 (otherwise the window mean); unticked rows are never regressed and are forecast from their own recent usage mean. A capped, weighted residual correction absorbs recent drift, and every prediction is clamped at zero.
- **Configurable forecast inputs**: the history temperature probe is set under Power Flow → General (default `sensor.apollo_temp_1_95d600_temperature_probe`) and bundled in the entity map as `power_flow.entities.forecast_temperature`. A Home row may point at a power sensor (daily `mean` integrated as `mean W × 24 / 1000`) or an energy meter (daily `change` preferred).
- **Forecast sensors**: `sensor.deye_energy_power_forecast_today`, `sensor.deye_energy_power_forecast_tomorrow` and `sensor.deye_energy_power_forecast_7_days` publish the totals in kWh. The 7-day sensor carries the full `daily[]`, per-item fit metadata (`key`, `label`, `entity`, `weather_dependent`, `slope`, `intercept`, `r2`, `mae`, `days_used`, `weather_sensitive`, `bias_kwh`) and rejected-day reasons as unrecorded attributes, so automations can read them without Recorder growth.
- **Deye Energy Forecast card**: `custom:deye-energy-forecast-card` renders stacked daily bars for the current Home items, a daily mean-temperature overlay, today/tomorrow/7-day headline pills, per-item 7-day totals with fit quality and an unavailable/refit banner.
- **Robust daily sanitisation**: meter resets and absurd daily changes are dropped generically (negative or non-finite deltas, plus a modified z-score of 3.5 with a ratio guard), so a bad meter day can no longer skew a fit window.
- **Forecast dashboard view**: the sample `dashboard/energy_manager.yaml` gains a **Forecast** view using the new card.
- **Regression coverage**: `tests/test_power_forecast.py` covers heating degree days, fit-window selection, sanitisation and outlier rejection, the slope/R² gate and flat-mean fallback, bias correction, zero clamping, payload assembly, dynamic Home items (including slug collisions, the `node_details` and bundled fallbacks), per-item weather flags, custom labels/entities, power-then-energy conversion, the config/weather cache signature with force and error paths, and the custom temperature probe; `tests/test_forecast_card.js` covers the card's stacked bars, temperature overlay, pills, weather-dependency fit labels and unavailable/error states; `tests/test_entity_map.py` covers the `weather_dependent` round-trip and the forecast temperature entity. `tests/test_versioning.py`, `tests/test_profile_entities.py` and the other resource tests cover the new file in both card mirrors.

### Changed

- The forecast refits on the manager tick when the cached daily weather changes, on startup, and whenever the Home items or the forecast temperature probe change (a configuration signature invalidates the cache).
- A weather-forecast refresh now forces an immediate forecast refit instead of waiting for a signature change.
- Forecast items, labels and the temperature probe come from the Power Flow display configuration, so editing Home rows or General settings changes the forecast without editing code; the bundled five-item fallback is used only until Home rows exist.
- Documentation: `FUNCTIONALITY.md` documents the model, per-item weather flag, configurable probe, sensor payloads, card, test coverage and forecast limitations; `README.md` lists the card and sensors and the current test-file counts.

## [0.8.1.15] - 2026-12-10

### Added

- **5min Graphs range**: the Deye Energy Graphs card now starts with a `5min` range ahead of `1h`, `6h`, `24h`, `7d`, `30d` and `1y`. It requests a five-minute Recorder history window and uses the same custom-range, auto-refresh, group, hover and empty-state paths as the other presets.
- **Second-precision axis ticks**: when the visible span is 10 minutes or less, x-axis labels render as `hh:mm:ss` instead of repeating the same `hh:mm` across the chart.
- **Regression coverage**: graphs tests assert the 5min preset ordering and span, its rendered pill, the seconds tick format and the five-minute history URL; power-flow tests assert the mobile period row resets the desktop transform and insets.

### Changed

- **Graphs default range**: all Deye Energy Graphs now default to `24h` (previously `6h`), and an explicit `default_range` still wins.
- **Inverter tab labels**: the Inverter configuration section heading is now `Inverter config`, the work-mode field is labelled `Load limit`, and that group's apply button reads `Apply to Inverter` because work mode is edited directly on the inverter over MQTT. Keys, services and schemas are unchanged.

### Fixed

- **Mobile Power Flow period pills**: at 640 px or less the Power/Today row is no longer shifted out of the diagram frame. The mobile rule now resets `top/right/bottom/left` and `transform`, and adds inner padding, so both pills stay visible in the `cross` and `left_right` layouts.

## [0.8.1.14] - 2026-12-10

### Changed

- **Manual Schedule messages are independent of TOU**: the Manual Schedule banner/header and save/enable/disable status messages no longer mention physical TOU ranges or TOU override. Manual Schedule is described as applying rows to the inverter while enabled.

### Fixed

- **Manual Schedule refresh after save/re-apply**: after Save, Save and re-apply, Enable, or Disable, the card keeps the saved row state and refreshes from the latest backend/dashboard-state snapshot. It no longer falls back to a stale backend snapshot when the service call returns no response payload.
- **Manual Schedule background refresh safety**: backend refresh re-renders the page when Manual Schedule state changes, but preserves unsaved row edits while the user is editing.

## [0.8.1.13] - 2026-12-09

### Added

- **Full configuration export/restore coverage**: export, import and local browser backup now include Manual Schedule rows and active state, Power Flow display settings, Graphs display settings, and non-secret configuration-entry wiring (entity mappings, inverter provider, mapping mode, inverter max power and work-mode/TOU option labels).
- **Configuration wiring restore service**: `deye_energy.save_configuration` validates exported wiring keys, applies only entity mappings that resolve on the target Home Assistant instance, skips invalid/missing values with per-key reasons, and reloads the config entry when changes are applied.
- **Diagnostics configuration snapshot**: diagnostics now expose the non-secret configuration-entry wiring block used by export/backup.
- **Regression coverage**: Python tests cover configuration snapshot/apply validation, unknown-key handling, missing-entity skipping, service/schema registration, and diagnostics exposure; JS tests cover full export/import round-trip, missing-dashboard-state tolerance, skipped-item reporting, manual-schedule activation restore, and legacy `0.8.0` payload acceptance.

### Changed

- **Configuration payload version**: export/backup payloads are version `0.8.1` (legacy `0.8.0` imports remain accepted). New blocks are optional so older backups still restore cleanly.

### Fixed

- **Export/backup blind spots**: restoring a backup no longer loses Manual Schedule rows/active state, Power Flow display settings, Graphs display settings, or config-entry entity/wiring mappings.
- **Partial-restore safety**: missing or invalid configuration wiring values are reported as skipped items instead of aborting the whole restore or pointing the integration at nonexistent entities.

## [0.8.1.12] - 2026-12-04

### Added

- **Power Flow artwork mode**: `power_flow.artwork_mode` accepts `theme` (default) or `sun`. `sun` uses the light node artwork while `sun.sun` is above the horizon and the dark artwork below it, falling back to the theme when `sun.sun` is unavailable.
- **Power Flow battery vault gauge**: the SOC fill is drawn inside the battery artwork's vault window, follows the light/dark artwork geometry, and shows SOC with one decimal.
- **Manual Schedule shared editing and drag reorder**: one **Edit rows** / **Done editing** footer control toggles every row, rows can be dragged into a new order, and each moved row keeps its own duration while boundaries are recomputed contiguously from `00:00`.
- **Coverage for the new UI behavior**: tests cover artwork-mode validation/merge and light/dark rendering, vault-gauge geometry, link endpoints/angles and ball spacing, manual row reorder and focus retention.

### Changed

- **Power Flow left/right links**: curved links now leave and meet each entity at 75° instead of roughly 30–40°, using a chord-length handle. Endpoints, arrowheads and glow-ball logic are unchanged, and ball spacing follows the new path length.
- **Manual Schedule edit visibility**: delete and drag handles appear only while editing, and rows added during a global edit session remain editable.
- **Inverter Configuration focus retention**: live refreshes no longer re-render over a focused input, select or textarea, so the active draft and cursor survive background updates.

### Fixed

- **Manual Schedule row editing**: replacing per-row edit icons with the shared control keeps every row editable and avoids controls disappearing between edit states.
- **Inverter Configuration typing interruptions**: field focus and unsaved edits are preserved during live data refreshes.

## [0.8.1.11] - 2026-11-30

### Added

- **UI styling test coverage**: static card-source checks cover the blue level-1 / amber level-2 tab palette in Inverter Configuration and Graphs, and the fixed-column Manual Schedule edit layout.
- **Documentation release coverage**: version tests now require README, INSTALL and CHANGELOG to reference the active release.

### Changed

- **Dashboard state entity rename**: the neutral snapshot sensor is now `sensor.deye_energy_dashboard_state` with friendly name **Dashboard state**. Its registry unique ID is retained so Home Assistant migrates the existing entity instead of creating a duplicate.
- **Level-2 tab colour**: Inverter Configuration subtabs and Graphs metric-group tabs use an amber/orange accent while level-1 tabs stay blue.
- **Manual Schedule edit spacing**: fixed-width columns, wider cells, 28 px controls and a taller editing row prevent fields overlapping while editing.
- **Documentation**: README, INSTALL, CHANGELOG and FUNCTIONALITY describe the current off-peak, dashboard-state and UI behavior.

### Fixed

- **Manual Schedule field overlap**: inputs and selects stay inside their own columns in edit mode instead of spilling into neighbouring fields.
- **Trigger Logs test fixtures**: sorting tests use timestamps relative to now so the card's default 24-hour filter does not discard fixtures as they age.

## [0.8.1.10] - 2026-11-27

### Added

- **Trigger Logs sortable headers**: `Time`, `Input / trigger`, and `Status / source` table headers are clickable for ascending/descending sorting (default: newest time first).
- **Trigger Logs card test coverage**: added `tests/test_trigger_logs_card.js` covering default sort, input/status sorting, and compact same-row rendering.

### Changed

- **Trigger Logs compact layout**: reduced row height/padding and kept trigger details after input on the same row, and source/error details after status on the same row.
- **Card module split for maintainability**: split `deye-energy-card.js` into a stable entry module plus card modules (`deye-energy-main-card.js`, `deye-energy-inverter-config-card.js`, `deye-energy-trigger-logs-card.js`, `deye-energy-graphs-card.js`, `deye-energy-power-flow-card.js`) with mirrored `www/` copies and matching resource revisions.

### Fixed

- **Frontend/module test loading after split**: updated JS and Python tests to load/aggregate split card modules where needed; full JS and pytest validation pass.

## [0.8.1.06] - 2026-11-27

### Changed

- **Power Flow arrow placement**: arrowheads are rendered at the end of each active flow line with the tip at the target entity; the notch stays on the line centerline (middle of line thickness) so direction reads clearly on straight and curved paths.
- **Power Flow left-right layout**: increased curve depth and moved Inverter/Grid/Home nodes upward for a more compact, balanced layout.
- **Deye Energy Graphs**: reduced plotted line stroke width by ~50% for finer, more defined edges while keeping hover/legend/range behavior unchanged.

### Fixed

- **Power Flow arrow direction clarity**: corrected the earlier mid-line arrow implementation so arrows no longer sit in the middle of line length.

## [0.8.1.05] - 2026-11-27

### Changed

- **Power Flow periods**: removed 24h/Week/Month period filters from the Power Flow card; only Power and Today remain because longer-period statistics were not reliably available.
- **Power Flow glow balls**: halved the number of moving glow balls and aligned ball speed across all links to a consistent 0–5000 W range (clamped above 5000 W), independent of path length.
- **Power Flow arrows**: arrowheads are now rendered at mid-line and oriented along the actual path tangent, so curved/tilted flows no longer show axis-aligned arrow notches/points.
- **Inverter Configuration UI**: Power Flow layout selector now uses the same table/select style as other inverter configuration fields.

### Fixed

- **Power Flow tests**: updated Power Flow card tests for mid-line arrows, centered left-right period pills, and the Power/Today-only period model.

## [0.8.1.04] - 2026-11-26

### Changed

- **Power Flow left-right layout spacing**: separated PV/Battery and Grid/Home inverter attachment points on the inverter ring to avoid shared junctions, and moved left-right nodes upward for a more compact layout.
- **Power Flow period pill placement**: period filters (Power/Today) are centered at the top of the Power Flow card in `left_right` layout and remain right-aligned in `cross` layout.

### Fixed

- **Power Flow layout persistence at runtime**: `entity_map` now merges `power_flow.layout` from override files, so saved layout selection is retained after save/reload/restart.

## [0.8.1.03] - 2026-11-26

### Fixed

- **Power Flow cross layout clipping**: expanded Power Flow bounds calculation to include all node extents in cross and left-right layouts, preventing the Battery node from being cut off in cross mode.
- **Power Flow layout selector behavior**: changing the Power Flow layout dropdown in Inverter Configuration no longer forces an immediate re-render, avoiding jumpy selection behavior. The selected layout is saved when **Save power flow mapping** is clicked and then reflected by the Power Flow display configuration.

### Changed

- **Documentation and versioning**: bumped integration/card/resource revision to `0.8.1.03` and updated README/INSTALL/CHANGELOG to describe the Power Flow layout fixes.

## [0.8.1.02] - 2026-11-26

### Added

- **Configurable Power Flow layout**: the Power Flow card now supports a
  persisted `layout` setting with two modes: `cross` (default, existing layout)
  and `left_right`. In `left_right`, PV is top-left, Grid is bottom-left,
  Inverter is middle, Battery is top-right, and Home is bottom-right. The
  left-right layout uses curved SVG connection paths while preserving the same
  glow-ball direction, speed and reversal logic as straight paths.
- **Power Flow layout setting in Inverter Configuration**: added a separate
  "Power flow layout" group in Inverter Configuration > Power Flow tab, allowing
  users to switch layout and save it through the existing Power Flow display
  save flow (`deye_energy.save_power_flow_display`).

### Changed

- **Inverter Configuration action buttons**: action buttons in Inverter
  Configuration tabs now use a blue accent style to make them easier to locate.
- **Power Flow display schema**: `power_flow.layout` is now part of the
  effective/bundled/override Power Flow display payload and validation. Allowed
  values are `cross` and `left_right`; unknown layout values and unsupported
  fields are rejected.
- **Manual Schedule independent from physical TOU**: Manual Schedule rows are no
  longer compressed/mapped to the inverter's six physical Deye TOU ranges. Rows
  accept whole-minute `HH:MM` boundaries and any number of rows as long as they
  cover the full 24 hours with no gaps/overlaps. Active Manual Schedule drives
  integration-controlled timed decisions at minute boundaries; it does not
  auto-write physical TOU ranges.
- **TOU direct-edit semantics**: physical Deye TOU is direct inverter
  editing/baseline only. The integration does not auto-trigger TOU/schedule
  writes from physical TOU state. `set_tou_slot` and direct TOU editing remain
  available for physical range writes.
- **Manual-trigger only**: schedule-triggered apply/default/mapping paths run
  only when Manual Schedule is active, Deye control is active, and Schedule mode
  is selected. Inactive Manual Schedule does not trigger integration-controlled
  TOU/schedule actions.
- **Documentation and service descriptions**: README, INSTALL and
  `services.yaml` describe the Manual Schedule/physical TOU separation,
  manual-only trigger behavior, 6-range physical TOU limit scope, and Power Flow
  layout configuration.
- **Power flow animation**: active links now carry discrete SVG glow balls
  instead of the dotted stream. Travel time is `18 / flow_animation_speed`
  seconds, divided by `clamp(sqrt(abs(power) / 1000), 0.4, 3)` and clamped to
  0.35–8 seconds, so stronger links move faster. A reversal dims the current
  glow and old arrow, cross-fades the arrowhead to the other end, re-brightens
  the glow and then resumes movement; idle links show no arrow or balls.
- **Power flow lifecycle**: the delegated click listener is now installed
  idempotently, removed on disconnect and restored on reconnect. Animation
  frames stop while the card is detached, and the one-shot timers used by the
  main card's toggle and inverter focus-out handling are tracked and cleared.
- **Lovelace resource follow-up**: when Home Assistant is already running, the
  deferred `homeassistant_started` listener is cancelled instead of waiting for
  an event that will not fire, and a `not_ready` result stays retryable rather
  than being cached as complete.
- **Diagnostics**: the reported integration version is now `0.8.1.02`, and the
  manual-schedule guard says "schedule slots" instead of "work schedule".
- **Tests**: added/updated coverage for Power Flow layout schema, save payload,
  and render/geometry assumptions; retained lifecycle, deferral,
  version-consistency, minute-boundary, and manual-row coverage.
- **Maintenance**: bumped the integration version and card resource revision to
  `0.8.1.02` in the manifest, frontend, manager, both byte-identical card copies
  and the documentation.

### Fixed

- **Audit findings**: removed dead fields and locals, cleared ignored generated
  caches from the working tree and aligned stale documentation with the code.

### Removed

- **Breaking: stored 48-slot schedule model** — removed the unused 48 half-hour
  stored-slot model and its 336 per-slot helper entities, with no compatibility
  aliases. `deye_energy.apply_schedule_patch` is gone. Dashboards and automations
  that used them must be updated.
- **Settings overlay contents**: removed the unreachable Charge profile, Normal
  profile, Default settings, Mode settings and history UI from both card copies,
  including their card-side save, draft and history methods. The gear now opens
  **Settings and diagnostics** directly on **System and diagnostics**.
- **Inert layout options**: removed `energy_tile_width`, `energy_tile_gap` and
  `inverter_scale` from the sample dashboard and the card. Stale CSS selectors
  left behind by earlier UI removals were deleted too.
- **Obsolete tests**: removed the charge-profile and normal-profile card tests
  that exercised the deleted UI, and renamed the remaining stale test cases.

### Preserved

- The backend services `deye_energy.save_charge_profile`,
  `deye_energy.save_normal_profile` and `deye_energy.save_default_settings`, and
  the external-facing `deye_energy.apply_settings` and
  `deye_energy.get_power_flow_display` behaviour, are unchanged.
- `sensor.ai_state` remains available with a neutral payload.

## [0.8.0.88] - 2026-11-26

### Removed

- **Energy status**: removed the Energy status UI, its backend support and its
  service from both card copies and the integration.
- **PV disable toggle**: the PV enable/disable control was removed; PV is now
  always enabled.

### Changed

- **Tests**: updated card and backend tests for the removed Energy status layout
  and current helper names.
- **Maintenance**: bumped the integration version and card resource revision to
  0.8.0.88, with test, docs and CI cleanup.

## [0.8.0.87] - 2026-11-25

### Removed

- **Work schedule and AI suggestions overlay**: the Work schedule tab/toggle and
  the AI suggestions/settings/history UI were removed from both card copies. The
  underlying 48-slot schedule data model is retained for Manual schedule and TOU.
- **AI/Optimizer backend**: deleted the AI assistant/planner, Optimizer Core,
  FuturePlan/JIT and learning modules, their services and AI-only entities, plus
  the obsolete tests. `sensor.ai_state` remains available with a neutral payload.

### Changed

- **Schedule terminology**: remaining 48-slot controls are labelled "Schedule slots";
  Manual schedule, TOU and all enable/disable controls continue to work unchanged.
- **Maintenance**: bumped the integration version and card resource revision to
  0.8.0.87, with matching README and CHANGELOG updates.

## [0.8.0.86] - 2026-11-23

### Changed

- **Power flow node values**: in energy periods, PV, Grid and Home now keep the
  number and `kWh` unit on one row, using the free space inside the node
  surround instead of wrapping the unit to a second line.
- **Power flow period selector**: Power / Today / 24h / Week / Month now sits in
  the top-right corner inside the power flow display outline instead of in a
  separate row above the diagram.
- **Maintenance**: bumped the integration version and card resource revision to
  0.8.0.86, with matching README and regression tests.

### Removed

- **Power flow header subtitle**: the "Live energy flow" / "Energy period view"
  and "click any node for details" line was removed so the summary chips move
  up. Nodes remain clickable.

## [0.8.0.85] - 2026-11-23

### Changed

- **Power flow layout**: PV, Grid and Home entity cards now start at Battery's
  16 px left inset inside their surrounds. The period selector moved to its own
  row below the summary chips and above the diagram.

### Removed

- **Power flow main chip row**: the PV/Grid/Battery/Home chip row and its
  editor controls were removed. Only the summary chip row remains configurable;
  legacy `chip_rows.main` entries are ignored and dropped on the next save.

## [0.8.0.84] - 2026-11-23

### Added

- **Power flow display editor**: the Inverter configuration card can edit node
  entities, ordered detail rows and summary chip rows, including removing and
  reordering built-in detail rows. Saved settings persist through the backend
  override.

### Changed

- **Power flow node surrounds**: PV, Grid and Home outer surrounds now match
  Battery at 255 px while their inner cards stay 174 px wide. Flow endpoints and
  the 1200 × 1081 canvas were recalculated to preserve the 44 px margin.

## [0.8.0.81] - 2026-11-23

### Added

- **Shared MQTT entity map**: `mqtt_entity_map.json` and `entity_map.py` provide
  one catalogue of MQTT-discovered entity IDs with profiles named after the
  inverter providers (`sunsynk`, `solarman`, `deye_addon`, `lewa_reka`,
  `custom`). An optional `/homeassistant/deye_energy_entity_map.json` override
  is deep-merged over the bundled defaults; config-entry mappings still win and
  an invalid or unreadable override fails closed to the bundled map. Setup,
  config flow, settings fields and the manager now all read from this map.

### Changed

- **Power flow Grid activation**: the Grid node, its link and the
  Importing/Exporting labels activate at any non-zero power and stay idle only
  at exactly 0 W (0 kWh in energy periods). Active links pass a
  guaranteed-active value to the flow renderer so sub-10 W flows still animate.
- **Power flow geometry**: the Inverter ring is a further 20% smaller (151 → 121
  radius, 11 → 9 stroke) and the Battery card is 90% of its previous width
  (248 → 223). Visible gaps to the Inverter are now 70% for Grid and Home, 80%
  for PV and 230% for Battery, on a taller 1200 × 980 canvas. Temperature and
  Status are centred inside the Inverter ring.
- **Docs/tests**: README, INSTALL and release notes describe the shared entity
  map and the new Power Flow behaviour; tests cover the map profiles and
  override precedence, Grid activation at 0.5 W, and the new geometry; bumped
  the card resource revision and versioned docs.

## [0.8.0.80] - 2026-11-23

### Changed

- **Power flow node sizing**: PV and Home cards are now 174×132 (70% × 60% of
  the original 248×220), Grid is 174×154 (70% × 70%), and Battery is unchanged.
  Node halos and link endpoints were recalculated to keep links meeting each
  card's outer edge. The Inverter ring shrank by 10% in both radius (168 → 151)
  and stroke width (12 → 11).
- **Power flow details**: removed the Grid Frequency row and tightened the
  label/value gap in every detail row (`space-between; gap:10px` →
  `flex-start; gap:5px`).
- **Docs/tests**: README describes the new card proportions, ring and detail
  spacing; power-flow tests cover the new sizes, link/halo coordinates, ring
  dimensions, removed Frequency row and detail-row style; bumped the card
  resource revision and versioned docs.

### Fixed

- Restored visible flow lines and glow on the straight Power Flow links by
  giving `#pf-line-glow` an explicit `userSpaceOnUse` region and putting an
  explicit `stroke-width="4"` back on the path markup. The old object-bounding-
  box filter collapsed to zero area on axis-aligned links.

## [0.8.0.79] - 2026-11-23

### Changed

- **Power flow animation**: replaced the discrete SMIL glow balls with the
  Energy Status card's animated stroke-dash dots. Active links now carry a
  scrolling `1 22` dot pattern along the whole path at a speed controlled by
  the `flow_animation_speed` config option (default 6, clamped 1–20), with a
  tighter `1 18` variant on small screens. Each link keeps a persistent
  background path; at idle the dots and arrowhead disappear while the link
  remains. The arrowhead still follows the flow direction, which is carried by
  the path geometry.
- **Docs/tests**: README now describes the CSS-dash animation and its config
  option; power-flow card tests cover the dash classes, timing formulas,
  mobile variant and idle links; bumped the card resource revision and
  versioned docs.

## [0.8.0.78] - 2026-11-23

### Added

- **Power flow summary row**: four new widgets above the PV/Grid/Battery/Home
  chips — Overall grid (green import and export power), Electricity (blue import
  energy today and red cost today), Gas (blue import today and red cost today)
  and Export (blue export energy today and green income today). Both values in
  each widget share the same font format. The eight source entities are exposed
  as config-overridable defaults.

### Changed

- **Power flow animation**: glow balls now travel the full length of each link
  instead of stopping partway, keep a tight constant spatial gap, and move at a
  speed scaled to the power magnitude (faster at high flow, slow at low flow).
- **Flow direction**: direction is carried by the link path, so the arrowhead
  flips and the glow balls follow it when grid or battery power reverses. At
  idle the link stays visible while the arrowhead and balls disappear.
- **Docs/tests**: README now describes the summary widgets and flow behaviour;
  extended power-flow card tests for spacing, speed, full-path travel, direction
  reversal and idle links; bumped the card resource revision and versioned docs.

## [0.8.0.77] - 2026-11-23

### Changed

- **Power flow links**: links now run from the outer edge of one node to the
  next, with thinner strokes and a narrower glow. Arrow markers have a proper
  viewBox so arrowheads render whole instead of being clipped.
- **Power flow layout**: the inverter image is centred inside its pink ring and
  the ring encloses the node without crossing it. Added thin coloured rounded
  squares around the PV, Grid, Home and Battery nodes on a taller diagram, with
  links and flow balls updated to travel between the shapes.
- **Node clicks**: removed a duplicate click listener that opened the Home
  Assistant more-info dialog twice for every node and consumer.
- **Tests/docs**: extended the power-flow card tests for the new geometry,
  halos and click handling; bumped the card resource revision and documentation
  versions.

### Fixed

- Clicking any of the five power-flow nodes no longer reopens the linked entity
  dataset after the dialog is closed.

## [0.8.0.76] - 2026-11-23

### Changed

- **Power flow node images**: enlarged the node icon tiles and images, tightened
  the active glow to hug each image, and removed the oversized pulsing ring.
- **Node image assets**: replaced the five light and five dark node images with
  the updated square PNG references, deleted the old JPEG assets, and restored
  full-image alignment with the Battery SOC bar at the bottom of the icon.
- **Integration/brand icons**: all icon and branding assets now use the new
  Integration image as their base; light and dark assets are identical.
- **Banner**: updated the integration icon in `docs/banner.svg` to the same image.
- **Tests/docs**: updated power-flow card tests for the new image paths and
  alignment; bumped the card resource revision and documentation versions.

## [0.8.0.75] - 2026-11-23

### Changed

- **Power flow node images**: replaced the PV, Grid, Inverter, Home and Battery
  emoji with theme-aware raster icons; dark variants follow Home Assistant dark
  mode. Active nodes now get a coloured glow and a stronger pulsing ring.
- **Battery SOC bar**: the Battery node shows a proportional SOC bar with colour
  by charge level: red below 20%, amber from 20% to 49%, green at 50% and above,
  and an empty grey track when SOC is unavailable.
- **Integration/brand icons**: the Hybrid inverter image is now used for the
  integration and HACS brand icons at 256/256 and 512/512, with its dark variant
  for the dark assets and both `icon.svg` files embedding the same image.
- **Tests/docs**: extended power-flow card tests for node images, dark-mode
  switching, active glow and SOC bar colours; updated README and install docs.

## [0.8.0.74] - 2026-11-23

### Changed

- **Integration icon**: replaced the integration/brand icon assets with a new
  Deye-based icon.
- **Documentation**: removed Solarman, Solar Assistant and ESPHome Deye Inverter
  references from the README; the kbialek **Sunsynk / Deye Inverter Add-on
  (multi)** is now shown as required for MQTT data in this integration.

## [0.8.0.73] - 2026-11-22

### Changed

- **Manual schedule battery charge**: added a **Battery charge** column to the
  Manual schedule, stored as `battery_charge_enabled` in manual schedule rows.
- **Schedule enforcement**: when Manual schedule is active, the current row’s
  `battery_charge_enabled` is enforced on `switch.deye_grid_charge_enabled`
  during ticks and immediately on activate/save/init-from-TOU.
- **Trigger logging**: battery charge switch toggles triggered by the Manual
  schedule are recorded in trigger logs, including failures.
- **Power flow geometry**: replaced bent Bezier flow paths with straight
  edge-anchored paths so arrows and glow reach node edges cleanly; increased
  power-flow viewBox/spacing for clearer layout.
- **Power flow sizing**: increased power-flow card/SVG min-heights and added
  full-width card styling so the card fills its dashboard container; updated
  power-flow contract tests.
- **Power flow battery sign**: in power mode, battery sensor is treated as
  positive = discharging/releasing, negative = charging; displayed battery power
  is flipped accordingly (`-battP`), and charge/discharge flow/labels follow
  that convention.
- **Power flow power formatting**: values below `10000 W` display in watts;
  `10000 W` and above display in kW with one decimal.
- **Power flow home consumption**: in power mode, home load is calculated as
  `max(0, pv + gridImport + battDischarge - (gridExport + battCharge))`, the
  same formula as Energy Status “House (Loads)”; energy-period mode still uses
  configured load energy entities/stats.
- **Power flow period stats**: 24h/week/month statistics fetch now accepts
  wrapped `statistics` responses and `change/sum/state` numeric values, clears
  stale period stats on new fetch, and logs fetch failures to console.
- **Power flow period responsiveness**: period selection uses a fetch race guard
  so newer period clicks override in-flight requests and stale responses are
  ignored.

## [0.8.0.71] - 2026-11-21

### Changed

- **Power flow consumers**: added optional `consumers` config to
  `custom:deye-energy-power-flow-card`, rendering named consumer cards with live
  power, icons, active state, click-to-more-info, and optional `type: rest`
  untracked-load calculation.
- **Energy period switching**: added `view.energy_periods` selector
  (`power/today/24h/week/month`) with live power mode and energy-period display
  using configured daily/statistics energy entities where available.
- **Tests/docs**: extended power flow contract tests and updated documentation.

## [0.8.0.70] - 2026-11-21

### Changed

- **Power flow data density**: enhanced `custom:deye-energy-power-flow-card`
  with richer per-node details while keeping curved/glowing animated flows.
- **Node details**: added daily PV, grid import/export/voltage/frequency, inverter
  temperature, home daily consumption, and battery SOC/voltage/current/temperature
  plus daily charge/discharge details.
- **Layout/interaction**: kept responsive page-fitting SVG layout, glowing node
  widgets, and per-node click to open Home Assistant more-info.
- **Tests/docs**: extended power flow contract tests and updated documentation.

## [0.8.0.69] - 2026-11-21

### Changed

- **Power flow card visual overhaul**: redesigned `custom:deye-energy-power-flow-card`
  for a larger, page-fitting, responsive layout (`100%` width/height, scalable SVG
  with `preserveAspectRatio`).
- **Curved animated flows**: replaced straight lines with curved Bezier flow paths,
  directional arrows, and glowing animated balls/particles proportional to power.
- **Glowing node widgets**: added glowing icon halos, active pulse rings, glass
  node cards, ambient background glow, and stronger status/value typography.
- **Power flow tests**: updated contract tests for curved paths, responsive
  scaling, glow/icon filters, and click/more-info behavior.

## [0.8.0.68] - 2026-11-21

### Changed

- **Power flow card redesign**: redesigned `custom:deye-energy-power-flow-card`
  with a larger canvas, glass/gradient styling, stronger node cards, animated
  glow balls along active flows, directional arrows, power-proportional motion,
  summary strip, and improved active/inactive visuals.
- **Power flow details**: clicking any node opens Home Assistant more-info for
  the node's configured entity.
- **Power flow tests**: extended contract tests for larger layout, glow/arrow
  markup, click hooks, and more-info dispatch.

## [0.8.0.67] - 2026-11-21

### Added

- **Power flow card** (`custom:deye-energy-power-flow-card`): new live power
  flow card showing PV, Grid, Inverter, Battery, and Home nodes with animated
  directional flow lines, active/inactive styling, SOC/status labels, missing
  entity warnings, and config-overridable entity mappings.
- **Power flow dashboard tab**: added a dedicated Power flow view to the Deye
  Energy dashboard containing the power-flow card.
- **Power flow contract tests**: added `tests/test_power_flow_card.js` covering
  card registration, defaults, entity mapping, flow rendering, and status labels.

### Changed

- **Graphs hover interaction**: graphs now show dotted crosshair lines to bottom
  (time/X) and left (value/Y) on hover, with a bottom readout showing hovered
  time and all series values at the nearest X position.
- **Graphs tests**: extended `tests/test_graphs_card.js` to cover hover markup
  and interaction hooks.

## [0.8.0.66] - 2026-11-21

### Added

- **Graphs card range options**: Added `7d`, `30d`, and `1y` preset ranges plus
  a custom From/To date+time range selector in `custom:deye-energy-graphs-card`.
- **Graphs card tests**: Added `tests/test_graphs_card.js` covering range
  presets, group sub-tabs, full-width layout, custom range controls, and
  minimal_response history parsing.

### Changed

- **Graphs documentation**: Updated README and release notes to document the
  expanded graph range controls and custom date+time selection.

## [0.8.0.65] - 2026-11-21

### Fixed

- **Graphs card history parsing**: Fixed empty graphs when Home Assistant history
  is fetched with `minimal_response`/`no_attributes`, where `entity_id` is only
  present on the first item of each entity history array.

### Changed

- **Graphs card layout**: Added sub-tabs for `Power flow`, `Inverter`, `Grid`,
  `Load`, and `Battery`, and render charts full-width within the selected tab.
- **Release/test maintenance**: Removed brittle hardcoded release-version pins
  from tests and dashboard comments; kept version metadata in manifest, frontend,
  manager diagnostics, card JS, README, INSTALL, release notes, and changelog.

## [0.8.0.64] - 2026-11-21

### Added

- **Graphs card** (`custom:deye-energy-graphs-card`): new history graph card for
  inverter, grid, load, and battery metrics. Includes 1h/6h/24h range selector,
  responsive SVG charts, and grouped sections for Power flow, Inverter, Grid,
  Load, and Battery. Default entity mappings are overridable via card config.
- **Graphs dashboard view**: added a `Graphs` view to
  `dashboard/energy_manager.yaml` containing only the graphs card, avoiding
  duplicate charts across existing views.

### Changed

- **Manual schedule active row**: replaced the large row glow with a tighter
  text/icon-only pulse (2.4s) so the current row is more visible without
  highlighting the whole row background.

## [0.8.0.63] - 2026-11-21

### Fixed

- **Sunsynk TOU entity mappings**: On setup, Deye Energy now auto-fills missing
  Sunsynk Time Of Use entity mappings for `mode`, `charge`, `sell`, `power`, and
  `voltage` (slots 1-6) when the matching default Home Assistant entities exist
  (`select.deye_prog{n}_mode`, `select.deye_prog{n}_charge`,
  `switch.deye_prog{n}_sell`, `number.deye_prog{n}_power`,
  `number.deye_prog{n}_voltage`). Existing user mappings are never overwritten.
  This fixes Mode/Charge/Sell/Power/Voltage showing as Unavailable in the Deye
  Time Of Use table for existing Sunsynk entries where these mappings were not
  populated.

## [0.8.0.62] - 2026-11-21

### Changed

- **Inverter configuration card**: Added a render-signature guard to avoid
  unnecessary full DOM rebuilds on every Home Assistant state update, improving
  tab responsiveness.
- **Deye Time Of Use settings**: Added robust fallbacks to capability/diagnostics
  actual values for TOU fields (including Mode/Charge/Sell/Power/Voltage) and
  refresh the diagnostics entity when opening/refreshing the TOU tab, reducing
  cases where table data appears unavailable.
- **Card styling**: Aligned Trigger logs and Inverter configuration card
  backgrounds/border/text vars with the main Deye Energy dark blue card theme.

## [0.8.0.61] - 2026-11-21

### Changed

- **Inverter configuration**: Moved from the main Energy Manager settings tab to
  a standalone card (`custom:deye-energy-inverter-config-card`) with its own
  **Inverter config** tab on the `deye-energy` dashboard. The card keeps the
  existing editable groups and read-only monitor sections, uses a responsive
  layout without a fixed height, and loads live inverter values on every page
  access (with manual refresh).
- **Inverter configuration apply confirmation**: Before uploading an editable
  group, the card shows a confirmation overlay with **Field | Previous (live) |
  New** values; upload happens only after explicit confirmation, then live values
  are refreshed.
- **README**: Documented the standalone inverter configuration card/dashboard
  tab, live-load-on-access behavior, and confirmation-before-upload flow.

## [0.8.0.60] - 2026-11-21

### Changed

- **README**: Documented inverter time sync in Inverter configuration (inverter/
  Home Assistant time display, **Sync now**, and periodic 6-hour drift-check
  scheduler with force-sync on any hour/minute/second deviation).

## [0.8.0.59] - 2026-11-21

### Added

- **Deye Time Of Use settings**: slots 1–6 now expose editable `Mode`,
  `Charge`, `Sell`, `Power`, `Voltage` and `SOC` fields in the TOU table.
  `Mode` uses live entity options with fallback
  `None, General, Backup, Charge`.
- **Inverter datetime sync**: Inverter configuration shows inverter/HA time and
  a **Sync now** action; backend reports datetime status and performs a 6-hour
  drift check that force-syncs on any hour/minute/second deviation.

### Changed

- **Trigger logs card** (`custom:deye-energy-trigger-logs-card`): full-height
  flex layout fills available card space, table header is sticky with only rows
  scrolling, hass-update rerenders preserve scroll position (fixing mobile
  scroll jump), and logs are paginated at 20 entries per page with Prev/Next
  controls.
- **Manual schedule**: current active row highlight now uses text-only glow
  (no row background/box shadow) with a 4s ease-in-out pulse ramping from 0 to
  full intensity.
- **Inverter configuration catalog**: expanded direct-MQTT inverter
  configuration mappings/catalog coverage.

### Fixed

- **`deye_energy.set_tou_slot`**: accepts optional `mode`, `charge`, `sell`,
  `power` and `voltage` fields with validation/capability checks; legacy
  `grid_charge` remains backward-compatible and ambiguous `grid_charge`+`charge`
  payloads are rejected.

## [0.8.0.58] - 2026-11-20

### Added

- **Trigger logs**: `sensor.*_trigger_logs` and dashboard card
  `custom:deye-energy-trigger-logs-card` (addable to any dashboard) logging
  every individual physical inverter write with timestamp, target entity,
  service/value, success/failure status and error/source context.
- Trigger log time filter (Past hour, Past 2 hours, Day, Past 24 hours, Past
  week, Past 30 days) with 30-day retention and bounded persistent storage
  (safety cap). **Day** shows entries since local midnight; other ranges are
  rolling windows.

## [0.8.0.57] - 2026-11-20

### Added

- **Energy status**: an independent **Save PV** button in the PV generation row
  saves only `pv_enabled` through the existing
  `deye_energy.save_energy_status_display` service, preserving unsaved
  mapping/visibility draft edits. **Save sensor display** continues to save the
  full payload.

### Changed

- On first integration install/setup/start, `number.deye_battery_restart_capacity`
  (**Start battery discharge**) is set to **10% once** as a best-effort
  initialization. If the entity is missing, unknown/unavailable or the write
  fails, a warning is logged and initialization is retried on the next start;
  if it is already ~10% it is marked done without a write, and once recorded it
  is never changed automatically again.
- Manual schedule: the current active row glow/highlight is more pronounced
  (stronger amber text glow with a subtle row background/outline) for clearer
  visibility.

### Fixed

- **TOU mapping**: time validation/normalization now accepts and canonicalizes
  `H:MM`/`HH:MM` mapping start/end values to `HH:MM` without changing
  range/contiguity/SOC logic.
- **Energy status flow (PV disabled)**: Grid tile and grid↔inverter
  connection/flow remain at the bottom position and port in desktop and mobile
  layouts when PV generation is disabled (PV slot left empty), so the
  grid↔inverter line stays in the standard location.

## [0.8.0.56] - 2026-11-20

### Changed

- **Inverter configuration** now targets the direct-MQTT Deye device mappings
  for the fields provided: `start_battery_discharge_capacity` →
  `number.deye_battery_restart_capacity`, `stop_battery_discharge_capacity` →
  `number.deye_battery_shutdown_capacity`, and grid voltage/frequency are shown
  as live read-only sensors from `sensor.deye_grid_voltage` /
  `sensor.deye_grid_frequency` (replacing writable grid V/f limit fields).
- Removed inverter-configuration fields/groups with no direct-MQTT mapping from
  the UI (including `inverters_1_*`-backed auxiliary, battery-type, battery
  charge-voltage, remote/off-grid/grid-charge/output-shutdown/start-grid-charge,
  solar-export-when-full and energy-pattern fields), dropping now-empty
  Auxiliary and Battery type groups.

### Fixed

- Energy status PV-flow re-render: when PV generation is toggled, the card now
  detects Energy status display changes and reschedules a render so
  grid↔inverter flow/glow and layout rebuild correctly when PV is disabled.

## [0.8.0.55] - 2026-11-20

### Added

- **Inverter configuration** settings tab mirroring the Solar Assistant
  configuration page: Specification, Grid, Auxiliary, Battery type, Battery
  charging, Work mode and Work mode detail. Live values are loaded on page load,
  on tab open and after each group apply. Unmapped, unavailable or
  metadata-less fields display as **Not mapped** / **Unavailable** and are
  read-only.
- Response-only services `deye_energy.get_inverter_configuration` and
  `deye_energy.apply_inverter_configuration_group`. A group apply prevalidates
  every supplied value against the live entity's `min`, `max`, `step` or
  `options`, then writes sequentially and stops at the first failure without
  rollback.
- **PV generation** toggle in **Settings → Energy status sensors**
  (`pv_enabled`, default `true`). PV sensor mappings/visibility rows remain
  configurable but are ignored while PV generation is disabled.

### Changed

- Battery charge, discharge and grid-charge currents are now owned exclusively
  by the Inverter configuration tab and are no longer managed by Work Schedule,
  profiles, defaults, manual sell/charge, optimizer plans or automatic
  reconciliation. Grid charge current is only a limit; Grid Charge permission
  remains a separate TOU setting.
- When PV generation is disabled, PV is removed from the Energy status
  desktop/mobile layouts and treated as unavailable/zero in Energy status flows,
  telemetry, optimizer/planner inputs, forecasts, simulations and AI/plan
  analysis/state. When PV generation is enabled, existing behavior and layout
  are unchanged.

### Fixed

- Card lifecycle/connect-disconnect handling: prevented duplicate interaction
  listeners on reconnect and cleared pending interaction/save timers on
  disconnect.
- PV-disabled Solcast/learning/AI analysis surfaces: current-day metrics,
  forecast readings, daily/learning summaries and AI snapshot Solcast context no
  longer leak active PV/forecast analysis when PV generation is disabled.

### Removed

- Current helper number entities, per-slot current fields, and the superseded
  `set_current_limits` design.
- Unused Energy status role-group helper code in the card.

## [0.8.0]

### Added

- English-language integration, card, services and tests.
- Sunsynk (MQTT) inverter profile as the default, with pre-filled entity names.
- Editable 24 h Deye Time Of Use mapping in Settings and diagnostics, with a
  forced inverter refresh on open and save-only full-day validation.
- Manual schedule tab with editable variable-length rows covering the full 24 h.
  The rows are stored separately from the work schedule; activating snapshots the
  work schedule, maps the rows onto the 48 slots by slot start time and blocks
  AI, optimizer and future-plan applies until deactivated.
- Energy status sensor editor backed by a versioned role catalog: per-role
  source-entity overrides and visibility choices are validated and persisted by
  the integration.
- Manual schedule current-row highlight, explicit row editing workflow and
  confirmation before removing a row.
- Deye TOU slot editor with **Apply to Inverter** only for changed drafts and
  **Rollback** that reloads the values currently reported by the inverter.

### Changed

- The work schedule uses 48 half-hour slots (keys such as `0530_0600`); hourly plan keys such as `05_06` still work and apply to both halves. Deye TOU ranges may start and end on :00 or :30.
- Energy status power readouts use W below 10 kW and kW at or above it; the Sold today tile uses a pound icon.
- Manual schedule rows no longer store a separate `tou_soc` value; legacy values are ignored.
- Fresh installs and a one-time `sa_defaults_v1` migration use the mirrored Solar Assistant profile: 290 A battery charge, grid-charge and discharge current, 0 W sell power and grid charging enabled. Editable current helpers are capped at 300 A.
- The README documents all current functionality, upstream attribution is consolidated at its end, and the banner no longer duplicates the badges shown below it.

- Integration domain `deye_energy`, card `deye-energy-card`, resource revision
  `v=0.8.0.54`.
- Existing `deye_addon` config entries migrate to the writable `sunsynk` provider.
- Currency, number and date display use pounds and the `en-GB` locale.
- Deye Time Of Use options in `H:MM` format are parsed; the battery current cap is
  raised from 240 A to 320 A.
- Canonical manager modes are `Selling`, `Charging` and `Normal Operation`.
- Weekdays use `mon` … `sun`; legacy values are still accepted.

### Removed

- previous-language documentation, screenshots and the previous translation file.
