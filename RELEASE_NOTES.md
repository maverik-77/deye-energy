# Deye Energy 0.8.3.19

Release date: 2026-12-27
Card resource revision: `v=0.8.3.19`
Repository: <https://github.com/maverik-77/deye-energy>

## Summary

Feature release. The Forecast chart now draws recorded hourly probe
temperatures for yesterday and today's elapsed and in-progress hours in cyan
ahead of the forecast temperature line. The Power Flow card has a dedicated
portrait mobile diagram below 640 px, and the Manual Schedule and Deye Time
Of Use tables stack into touch-friendly labelled cards below 620 px. Backend
and frontend changes — restart Home Assistant and hard-refresh the browser
after upgrading.

## Added

- **Recorded hourly temperatures on the Forecast chart.**
  - The backend collects yesterday's recorded hourly probe means and today's
    completed hourly means from Recorder statistics, publishes
    `yesterday.hourly_temps_c` and `today_detail.hourly_actual_temp`, and uses
    the probe's live state for today's in-progress hour. The local hour is
    part of the forecast cache signature so completed hourly buckets and
    `today_detail` refresh at each hour boundary.
  - The card draws recorded portions of the curve in cyan `#8fd0ff` and
    forecast portions in the usual temperature colour, with gaps splitting
    the line rather than inventing a value. Yesterday's full recorded curve
    and today's elapsed/current hours use the actual styling.
  - Hover readouts label points as `actual` or `forecast`, the hover dot
    follows the cyan actual colour, the inline legend adds **Actual**, and the
    Today summary separates Actual and Forecast temperature ranges.
  - Actual temperature measurements are presentation-only and do not
    overwrite forecast `daily[].hourly_temps_c` or feed the model inputs.
- **Dedicated portrait mobile Power Flow diagram.** At widths of 640 px or
  less the card renders a 460-wide viewBox instead of shrinking the 1200-wide
  desktop canvas: PV and Grid on top, Inverter centred, Battery and Home
  below. Node cards use compact padding, 44 px icons and 22 px values; the
  title and body padding shrink, the forced 1100 px minimum height is removed,
  period pills sit above the SVG, and link endpoints meet each node halo and
  the Inverter ring using the same flow renderer, arrows, moving glow balls
  and glow filters. Mobile strokes are slightly thicker and the line-glow
  filter covers the portrait viewBox. Desktop `cross` and `left_right`
  layouts are unchanged. A breakpoint listener re-renders when crossing
  640 px and is removed on disconnect.
- **Stacked mobile schedule tables.** At widths of 620 px or less the Manual
  Schedule and Deye Time Of Use tables render each row as a two-column
  labelled card with no horizontal scrolling. Table headers are visually
  hidden, every TOU cell has a `data-label` caption, read-only Action cells
  are hidden, and inputs carry accessible row/slot labels. Inputs and selects
  use full-width 44 px touch targets with 16 px text, the checkbox is enlarged,
  and existing fixed boundary values and current-row glow styling remain.
- **Touch reordering for Manual Schedule.** In edit mode on mobile the desktop
  drag handle is hidden and replaced by accessible Up/Down buttons that call
  the existing duration-preserving reorder logic, keeping contiguous
  `From`/`To` boundaries from `00:00`. Desktop drag-and-drop remains unchanged.

## Tests and docs

- Suite now holds 655 Python tests (33 subtests) and 38 JavaScript test files.
  Added coverage for recorded forecast temperature payloads and curve
  rendering, the live in-progress probe state and hourly cache refresh, the
  mobile Power Flow layout and breakpoint lifecycle, mobile schedule layout
  and labels, manual Up/Down reordering, and mirror/version consistency.
- Updated `README.md`, `INSTALL.md`, `FUNCTIONALITY.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md` and these release notes.
- Bumped the Deye Energy integration/card resource version to **0.8.3.19**.

## Upgrade notes

- **Restart Home Assistant** because the forecast backend in `manager.py`
  changed, then **hard-refresh the browser** (clear cache / Ctrl+F5) to load
  the new Lovelace resources (`?v=0.8.3.19`).

## Notes

- `CHANGELOG.md` remains the full release history.
