const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(
  "custom_components/deye_energy/www/deye-energy-card.js",
  "utf8",
);
const sandbox = {
  console,
  HTMLElement: class {
    constructor() { this._inner = ""; this._listeners = {}; this._children = []; }
    set innerHTML(v) { this._inner = v; this._children = []; }
    get innerHTML() { return this._inner; }
    querySelector(sel) {
      if (sel === ".graphs-root") return this._inner.includes('graphs-root') ? {} : null;
      if (sel === ".g-apply") return this._applyBtn || null;
      return null;
    }
    querySelectorAll(sel) {
      if (sel === "[data-range]") return this._rangeBtns || [];
      if (sel === "[data-group]") return this._groupBtns || [];
      return [];
    }
  },
  customElements: { define() {} },
  setTimeout: (fn) => 1,
  clearTimeout: () => {},
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(`${loadDeyeCardClass("DeyeEnergyGraphsCard")}\nthis.GraphsCard = DeyeEnergyGraphsCard;`, sandbox);

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const card = new sandbox.GraphsCard();
card._hass = { states: {}, connected: true, callApi: async () => [] };

// Smooth hover interpolation: binary search between bracketing samples,
// clamped outside the sampled range.
const interpPoints = [[0, 0], [1000, 10], [2000, 20]];
check(card._interpolateSeriesAt(interpPoints, 500) === 5, "hover interpolation must halfway between bracketing samples");
check(card._interpolateSeriesAt(interpPoints, 1500) === 15, "hover interpolation must follow the second segment");
check(card._interpolateSeriesAt(interpPoints, 1000) === 10, "hover interpolation must hit exact samples");
check(card._interpolateSeriesAt(interpPoints, -100) === 0, "hover interpolation must clamp before the first sample");
check(card._interpolateSeriesAt(interpPoints, 3000) === 20, "hover interpolation must clamp after the last sample");
check(card._interpolateSeriesAt([], 100) === null, "hover interpolation must return null for empty series");
check(card._interpolateSeriesAt([[42, 7]], 99) === 7, "hover interpolation must return the only sample");

// Ranges
const ranges = card._ranges();
check(ranges.some(r => r[0] === "5min"), "missing 5min range");
check(ranges[0][0] === "5min", "5min must be the first range");
check(ranges[0][2] === 5 * 60 * 1000, "5min range must cover five minutes");
check(ranges.some(r => r[0] === "1h"), "missing 1h range");
check(ranges.some(r => r[0] === "6h"), "missing 6h range");
check(ranges.some(r => r[0] === "24h"), "missing 24h range");
check(ranges.some(r => r[0] === "7d"), "missing 7d range");
check(ranges.some(r => r[0] === "30d"), "missing 30d range");
check(ranges.some(r => r[0] === "1y"), "missing 1y range");

// Default range applies to every graph group
check(card._range === "24h", "constructor default range must be 24h");
check(sandbox.GraphsCard.getStubConfig().default_range === "24h", "stub default range must be 24h");
const defaultCard = new sandbox.GraphsCard();
defaultCard._hass = { states: {} };
defaultCard.setConfig({});
check(defaultCard._range === "24h", "setConfig fallback range must be 24h");
check(defaultCard._rangeMs() === 24 * 60 * 60 * 1000, "range fallback must be 24 hours");
const explicitCard = new sandbox.GraphsCard();
explicitCard._hass = { states: {} };
explicitCard.setConfig({ default_range: "7d" });
check(explicitCard._range === "7d", "explicit default_range must still win");

// Group defs / sub-tabs
const groups = card._groupDefs();
const keys = groups.map(g => g.key);
for (const k of ["power_flow", "inverter", "grid", "load", "battery"]) {
  check(keys.includes(k), `missing group ${k}`);
}

// Custom range state
check(card._customRange === false, "customRange default should be false");
check(typeof card._customFrom === "string", "customFrom should be string");
check(typeof card._customTo === "string", "customTo should be string");

// Render contract
const now = Date.now();
card._history = {
  "sensor.deye_grid_power": [[now - 60000, 100], [now, 120]],
  "sensor.deye_load_power": [[now - 60000, 200], [now, 220]],
  "sensor.deye_battery_power": [[now - 60000, 50], [now, 60]],
  "sensor.deye_inverter_power": [[now - 60000, 300], [now, 320]],
};
card._lastSig = "";
card._render();
const html = card.innerHTML;
check(html.includes('data-group="power_flow"'), "missing power flow tab");
check(html.includes('data-group="inverter"'), "missing inverter tab");
check(html.includes('data-group="grid"'), "missing grid tab");
check(html.includes('data-group="load"'), "missing load tab");
check(html.includes('data-group="battery"'), "missing battery tab");
check(html.includes('grid-template-columns:1fr'), "charts should be full width");
check(html.includes('type="datetime-local"'), "missing datetime-local inputs");
check(html.includes('g-apply'), "missing apply range button");
check(html.includes('Apply range'), "missing Apply range label");
check(html.includes('g-clear'), "missing clear button");
card._loading = true;
card._lastSig = '';
card._render();
const loadingHtml = card.innerHTML;

function loadDeyeCardSource(file = "deye-energy-card.js") {
  const fs = require("fs");
  const path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", file), "utf8");
  if (file === "deye-energy-card.js" && src.includes("import {")) {
    return src.replace(/import \{ (\w+) \} from "\.\/(.*?)\?v=[^"]+";/g, (_, cls, mod) => {
      return fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", mod), "utf8").replace(/^\/\/ Resource revision:.*\n/, "").replace(/^export class /m, "class ");
    });
  }
  if (/^deye-energy-.*-card\.js$/.test(file)) {
    return src.replace(/^\/\/ Resource revision:.*\n/, "").replace(/^export class /m, "class ");
  }
  return src;
}
function loadDeyeCardClass(className) {
  const map = {
    DeyeEnergyCard: "deye-energy-main-card.js",
    DeyeEnergyInverterConfigCard: "deye-energy-inverter-config-card.js",
    DeyeEnergyTriggerLogsCard: "deye-energy-trigger-logs-card.js",
    DeyeEnergyGraphsCard: "deye-energy-graphs-card.js",
    DeyeEnergyPowerFlowCard: "deye-energy-power-flow-card.js",
  };
  const src = loadDeyeCardSource(map[className] || "deye-energy-card.js").replace(/^export class /m, "class ");
  return src;
}

check(loadingHtml.includes('Loading data…') || loadingHtml.includes('Loading history…'), "missing loading state");
check(html.includes('g-hover-x'), "missing hover X line");
check(html.includes('g-hover-y'), "missing hover Y line");
check(html.includes('g-hover-readout'), "missing hover readout");
check(html.includes('g-capture'), "missing hover capture area");
check(html.includes('g-chart-wrap'), "missing chart wrap");
check(html.includes('data-range="5min"'), "missing 5min range button");
check(/\d{1,2}:\d{2}:\d{2}/.test(html), "x-axis should show seconds when the visible span is minutes");

// Sub-ten-minute spans label ticks with seconds; longer spans stay hh:mm.
const tickTs = Date.UTC(2026, 0, 2, 14, 32, 5);
check(/\d{1,2}:\d{2}:\d{2}/.test(card._fmtTime(tickTs, true)), "second-precision tick format missing");
check(!/\d{1,2}:\d{2}:\d{2}/.test(card._fmtTime(tickTs, false)), "minute tick format must not carry seconds");

// The Power Flow date_format drives the hover readout stamp only; x-axis
// ticks stay time-only (checked above).
const stampDate = new Date(2026, 11, 21, 10, 5, 7);
const setStampFormat = (format) => {
  card._hass = {
    states: format === undefined ? {} : {
      "sensor.deye_energy_dashboard_state": {
        state: "ready",
        attributes: { power_flow_display: { date_format: format } },
      },
    },
    connected: true,
    callApi: async () => [],
  };
};
setStampFormat(undefined);
check(card._powerFlowDateFormat() === "DD/MM/YYYY", "missing dashboard_state must default to DD/MM/YYYY");
check(card._powerFlowStamp(stampDate) === "21/12/2026", "default stamp must include the year");
setStampFormat("DD/MM/YYYY");
check(card._powerFlowStamp(stampDate) === "21/12/2026", "explicit DD/MM/YYYY stamp must include the year");
setStampFormat("DD/MM");
check(card._powerFlowDateFormat() === "DD/MM", "DD/MM must be honoured");
check(card._powerFlowStamp(stampDate) === "21/12", "DD/MM stamp must omit the year");
setStampFormat("dd/mm");
check(card._powerFlowStamp(stampDate) === "21/12", "lowercase dd/mm must be honoured");
setStampFormat("MM/DD/YYYY");
check(card._powerFlowStamp(stampDate) === "21/12/2026", "unsupported formats must fall back to DD/MM/YYYY");
setStampFormat("");
check(card._powerFlowStamp(stampDate) === "21/12/2026", "empty date_format must fall back to DD/MM/YYYY");
setStampFormat("DD/MM");
check(card._powerFlowStamp(new Date(2026, 0, 5, 9, 1)) === "05/01", "single-digit day/month must be zero-padded");
card._hass = { states: {}, connected: true, callApi: async () => [] };

// --- Series compaction: sentinel °C values filtered, emptied series compacted out ---
{
  const chart = {
    key: "inverter_temperatures",
    title: "Inverter temperatures",
    unit: "°C",
    series: [
      { key: "radiator", label: "Radiator", entity: "sensor.temp_rad", color: "#ff7a45" },
      { key: "dcx", label: "DC transformer", entity: "sensor.temp_dcx", color: "#f6a619" },
      { key: "ac", label: "AC temperature", entity: "sensor.temp_ac", color: "#5bc0ff" },
    ],
  };

  check(card._plausibleTemp(-40) === true, "-40 must be plausible");
  check(card._plausibleTemp(-40.1) === false, "-40.1 must be excluded");
  check(card._plausibleTemp(95) === true, "95 must be plausible");
  check(card._plausibleTemp(95.1) === false, "95.1 must be excluded");
  check(card._plausibleTemp(NaN) === false, "NaN must be excluded");

  const t0 = Date.now() - 3600e3;
  const t1 = Date.now();
  card._history = {
    "sensor.temp_rad": [[t0, 42.5], [t1, 43.1]],
    "sensor.temp_dcx": [[t0, -50.025], [t1, -100]],
    "sensor.temp_ac": [[t0, 38.2], [t1, 39.0]],
  };
  card._chartMeta = {};
  const chartHtml = card._chartSvg(chart);
  const meta = card._chartMeta["inverter_temperatures"];
  check(meta, "chart meta must be recorded");
  check(meta.series.length === 2, `sentinel-only series must be compacted out, got ${meta.series.length}`);
  check(meta.series[0].label === "Radiator" && meta.series[1].label === "AC temperature", "retained series keep order");
  check((chartHtml.match(/<path d="/g) || []).length === 2, "one path per retained series");
  check(chartHtml.includes('data-series="0"') && chartHtml.includes('data-series="1"') && !chartHtml.includes('data-series="2"'), "hover dots use compacted indexes");

  // All-empty chart falls back to the placeholder.
  card._history = { "sensor.temp_rad": [[t0, -50.025], [t1, -100]] };
  const emptyHtml = card._chartSvg(chart);
  check(emptyHtml.includes("No history data for selected range"), "all-empty chart must show the no-data placeholder");
  check(!emptyHtml.includes("data-chart-key"), "placeholder must not carry a chart-key wrap");

  // Non-°C charts keep sentinel-looking values.
  card._history = { "sensor.power_total": [[t0, -999], [t1, 1200]] };
  const wattChart = { key: "power_total", title: "Power", unit: "W", series: [{ key: "p", label: "Total", entity: "sensor.power_total", color: "#4caf50" }] };
  card._chartMeta = {};
  const wattHtml = card._chartSvg(wattChart);
  check(card._chartMeta["power_total"].series.length === 1, "non-°C series must not be filtered");
  check(card._chartMeta["power_total"].series[0].points.length === 2 && card._chartMeta["power_total"].series[0].points[0][1] === -999, "non-°C sentinel values must be kept");
}

// History parsing: minimal_response entity_id only on first item
card._hass = {
  states: { "sensor.deye_battery_soc": { last_updated: "2026-11-21T16:00:00Z" } },
  connected: true,
  callApi: async () => [[
    { entity_id: "sensor.deye_battery_soc", state: "64", last_changed: "2026-11-21T15:00:00Z" },
    { state: "63", last_changed: "2026-11-21T15:05:00Z" },
  ]],
};
card._config = { entities: { battery_soc: "sensor.deye_battery_soc" } };
card._group = "battery";
card._loading = false;
card._history = {};
(async () => {
  card._lastFetch = 0;
  await card._fetchHistory();
  const pts = card._history["sensor.deye_battery_soc"] || [];
  check(pts.length === 2, `expected 2 parsed points, got ${pts.length}`);
  check(pts[0][1] === 64, "first point value mismatch");
  check(pts[1][1] === 63, "second point value mismatch");

  // 5min preset requests a five minute history window
  card._range = "5min";
  card._customRange = false;
  let requestedUrl = "";
  card._hass = { states: {}, connected: true, callApi: async (method, url) => { requestedUrl = url; return []; } };
  await card._fetchHistory();
  const windowMatch = requestedUrl.match(/^history\/period\/([^?]+)\?.*[?&]end_time=([^&]+)/);
  check(windowMatch, `unexpected history url: ${requestedUrl}`);
  const windowMs = new Date(decodeURIComponent(windowMatch[2])).getTime() - new Date(decodeURIComponent(windowMatch[1])).getTime();
  check(Math.abs(windowMs - 5 * 60 * 1000) < 1000, `5min range must request a 5 minute window, got ${windowMs}ms`);
  check(card._rangeMs() === 5 * 60 * 1000, "rangeMs must resolve 5min");

  // Clicking a range pill switches range and clears any custom window
  const clicks = {};
  card._rangeBtns = ranges.map(([key]) => ({
    getAttribute: (name) => (name === "data-range" ? key : null),
    addEventListener: (_type, fn) => { clicks[key] = fn; },
  }));
  card._groupBtns = [];
  card._customRange = true;
  card._customFrom = "2026-01-01T00:00";
  card._customTo = "2026-01-01T01:00";
  let refetches = 0;
  card._fetchHistory = async () => { refetches += 1; };
  card._lastSig = "";
  card._render();
  check(typeof clicks["5min"] === "function", "5min pill should have a click handler");
  clicks["5min"]();
  check(card._range === "5min", "range pill click should select 5min");
  check(card._customRange === false, "range pill click should clear the custom range flag");
  check(card._customFrom === "" && card._customTo === "", "range pill click should clear custom dates");
  check(refetches === 1, "range pill click should trigger one history fetch");
  delete card._fetchHistory;

  // Custom range validation: a reversed window reports an error, no request
  let apiCalls = 0;
  card._loading = false;
  card._range = "5min";
  card._customRange = true;
  card._customFrom = "2026-01-01T02:00";
  card._customTo = "2026-01-01T01:00";
  card._hass = { states: {}, connected: true, callApi: async () => { apiCalls += 1; return []; } };
  await card._fetchHistory();
  check(card._error.includes("Invalid custom date range"), "reversed custom range should surface an error");
  check(apiCalls === 0, "invalid custom range must not call history API");

  // Custom range fetch uses the supplied window
  let customUrl = "";
  card._customFrom = "2026-01-01T01:00";
  card._customTo = "2026-01-01T02:00";
  card._hass = { states: {}, connected: true, callApi: async (method, url) => { customUrl = url; return []; } };
  await card._fetchHistory();
  check(customUrl.includes("2026-01-01T01%3A00") || customUrl.includes("2026-01-01T01:00"), `custom range start missing from url: ${customUrl}`);
  check(customUrl.includes("2026-01-01T02%3A00") || customUrl.includes("2026-01-01T02:00"), `custom range end missing from url: ${customUrl}`);
  card._customRange = false;
  card._range = "24h";

  const graphSource = fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", "deye-energy-graphs-card.js"), "utf8");
  check(graphSource.includes("addEventListener('pointerdown'"), "graph hover must show on pointerdown for touch");
  check(graphSource.includes("addEventListener('pointermove'"), "graph hover must use pointermove");
  check(graphSource.includes("addEventListener('pointercancel'"), "graph hover must handle pointercancel");
  check(!graphSource.includes("addEventListener('mousemove'"), "graph hover must not rely on mousemove alone");
  check(graphSource.includes("touch-action:pan-y"), "graph hover must allow vertical page scroll while scrubbing");
  check(graphSource.includes("requestAnimationFrame"), "graph hover must coalesce moves through requestAnimationFrame");
  check(graphSource.includes("g-hover-num") && graphSource.includes("textContent"), "graph hover readout must update text nodes instead of rebuilding innerHTML");
  check(!graphSource.includes("ids: this._allEntityIds().map"), "graph render signature must not rebuild on live entity last_updated");
  check(graphSource.includes("rgba(77,163,255,.9)"), "range pills should keep the blue level-1 accent");
  check(/\.gg \{[^}]*color:#c9b38f/.test(graphSource), "group tabs should use level-2 base styling");
  check(/\.gg\.active \{[^}]*rgba\(255,183,77,\.9\)/.test(graphSource), "group tabs should use the amber level-2 accent");

  check(/^\/\/ Resource revision: v=\d+\.\d+\.\d+(\.\d+)?\n/.test(source), "resource revision header missing/invalid");
  console.log("Graphs card tests passed");
})().catch(e => { console.error(e); process.exit(1); });