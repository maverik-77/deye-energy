# Deye Energy 0.8.3.23

Release date: 2027-01-02
Card resource revision: `v=0.8.3.23`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Card-polish and configurability release. The Power Flow summary pills are now
editable from Inverter configuration → Power flow → General: configure the chip
groups (sensors, formats, icons, colours), seed them with a new **Load default
pills** button, or remove them to fall back to the four built-in groups. The
main card's schedule section now honours the dashboard layout configuration,
polarity saves render immediately instead of showing stale checkboxes, and the
schedule tabs are fully keyboard-accessible. Graphs compact away series emptied
by the temperature plausibility filter so hover readouts stay aligned, and
Trigger Logs gains an "All entries" filter, `aria-sort` headers and stricter
configured-entity handling.

## Added

- **Editable Power Flow summary pills.** Configured `chip_rows.summary` chip
  groups (up to 20 groups, 6 items each, `{label, entity, format, kind,
  color}`) replace the four built-in groups (Overall grid, Electricity, Gas,
  Export) in the configured order. An empty or missing list keeps the four
  default groups, so existing setups are visually unchanged. The Inverter
  configuration → Power flow → General section is retitled "Summary pills below
  the Power Flow diagram" and gains a **Load default pills** button that seeds
  the four default groups, resolving each entity through the draft's entity
  mapping with bundled-default fallbacks. Deactivation is by removing a group or
  item. No backend change: `validate_power_flow_payload` already accepted
  `chip_rows.summary`.

## Fixed

- **Main card schedule visibility.** The schedule section now honours the
  dashboard layout configuration — `layout.section === "schedule"` in
  single-section mode, `layout.sections.schedule` in multi-section mode —
  instead of rendering unconditionally.
- **Stale polarity-save rendering.** After `save_power_flow_signs` succeeds,
  the System and diagnostics checkboxes show the saved signs immediately via a
  pending overlay; the overlay is dropped once the backend `power_flow_signs`
  signature changes, and a failed save keeps the backend signs.
- **Schedule tab keyboard and focus.** Roving tabindex with `role="tab"`,
  Arrow/Home/End navigation, focus moved onto the selected tab after re-renders,
  and touch/click activation that resets, refreshes and refocuses the tab.
- **Graphs series compaction.** Series emptied by the °C plausibility filter are
  removed before rendering so paths, hover dots and chart metadata share the
  same indexes; all-empty charts show the "No history data for selected range"
  placeholder.
- **Trigger Logs.** New "All entries" (`all`) filter that bypasses the time
  cutoff, `default_filter` validated against the supported filters, `aria-sort`
  on sortable column headers, and a configured `entity` that does not exist no
  longer falls through to auto-detection.

## Tests and docs

- Suite is 565 Python tests (33 subtests) and 31 Node test files: added
  `tests/test_main_card_layout_polarity_tabs.js` and extended the graphs,
  power-flow, inverter-config and trigger-logs suites.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes.
- Bumped the Deye Energy integration/card resource version to **0.8.3.23**.

## Upgrade notes

- **Restart Home Assistant** after updating the integration as required by your
  installation method, then **hard-refresh the browser** (clear cache / Ctrl+F5)
  to load the new Lovelace resources (`?v=0.8.3.23`).
- This is a front-end behaviour change. Existing Power Flow setups are
  unchanged: with no configured chip groups the card keeps showing the four
  default summary groups.

## Notes

- `CHANGELOG.md` remains the full release history.