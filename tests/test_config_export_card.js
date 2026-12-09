const fs = require("fs");
const path = require("path");

global.window = {
  setTimeout: (fn, ms) => (ms >= 1000 ? 1 : setTimeout(fn, ms)),
  clearTimeout: (id) => { if (id && id !== 1) clearTimeout(id); },
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  confirm: () => true,
  alert: () => {},
};
global.requestAnimationFrame = global.window.requestAnimationFrame;
global.cancelAnimationFrame = global.window.cancelAnimationFrame;
global.document = { scrollingElement: {}, documentElement: {}, body: {} };
global.HTMLElement = class {};
global.customElements = { define: () => {} };
global.localStorage = {
  _data: {},
  getItem(key) { return Object.prototype.hasOwnProperty.call(this._data, key) ? this._data[key] : null; },
  setItem(key, value) { this._data[key] = String(value); },
};

function loadDeyeCardSource(file = "deye-energy-card.js") {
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
  return loadDeyeCardSource(map[className] || "deye-energy-card.js").replace(/^export class /m, "class ");
}

eval(loadDeyeCardClass("DeyeEnergyCard") + "\nglobal.DeyeEnergyCard = DeyeEnergyCard;");

let failures = 0;
function assertTrue(value, message) {
  if (!value) { failures += 1; console.error(`FAIL: ${message}`); }
}
function assertEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures += 1;
    console.error(`FAIL: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

const MANUAL_ROW = {
  from: "00:00", to: "05:30", enabled: true, mode: "Selling",
  sell_power: 16000, minimum_sell_soc: 20, charge_enabled: false, battery_charge_enabled: false,
};
const POWER_FLOW = { schema_version: 1, layout: "left_right", artwork_mode: "sun" };
const GRAPHS = { schema_version: 1, groups: [{ id: "g1", label: "Group" }] };
const CONFIGURATION = { battery_soc_sensor: "sensor.battery_soc", inverter_provider: "deye_addon" };

function makeCard() {
  const states = {
    "sensor.deye_energy_dashboard_state": {
      entity_id: "sensor.deye_energy_dashboard_state",
      state: "ok",
      attributes: {
        manual_schedule: { schema_version: 1, active: true, rows: [MANUAL_ROW], valid: true },
        power_flow_display: POWER_FLOW,
        graphs_display: GRAPHS,
        tariff: { mode: "automatic", provider: "octopus", plan: "intelligent_go" },
      },
    },
    "sensor.deye_energy_diagnostics": {
      entity_id: "sensor.deye_energy_diagnostics",
      state: "ok",
      attributes: { configuration: CONFIGURATION },
    },
    "number.deye_energy_default_sell_power": {
      entity_id: "number.deye_energy_default_sell_power", state: "4000", attributes: {},
    },
    "select.deye_energy_default_work_mode": {
      entity_id: "select.deye_energy_default_work_mode", state: "Selling First", attributes: {},
    },
    "switch.deye_energy_scheduler": {
      entity_id: "switch.deye_energy_scheduler", state: "on", attributes: {},
    },
  };
  const card = new DeyeEnergyCard();
  card._config = {};
  card._hass = { states };
  card.controlEntityId = () => "";
  card.entity = (domain, suffixes) => {
    const list = Array.isArray(suffixes) ? suffixes : [suffixes];
    const suffix = list[0];
    if (domain === "sensor" && suffix === "dashboard_state") return "sensor.deye_energy_dashboard_state";
    if (domain === "sensor" && suffix === "diagnostics") return "sensor.deye_energy_diagnostics";
    if (domain === "select" && suffix === "control_mode") return "select.deye_energy_control_mode";
    if (domain === "switch" && suffix === "scheduler") return "switch.deye_energy_scheduler";
    if (domain === "switch" && suffix === "charge_scheduler") return "switch.deye_energy_charge_scheduler";
    return `${domain}.deye_energy_${suffix}`;
  };
  card.tariffData = () => ({ mode: "automatic", provider: "octopus", plan: "intelligent_go", custom_offpeak_windows: "13:00-15:00,22:00-06:00", peak_rate: 0, offpeak_rate: 0, price_includes_distribution: false, grid_positive_is_import: true, battery_positive_is_discharge: true });
  card.hasService = () => true;
  card.calls = [];
  card.responses = [];
  card.callService = async (domain, service, data) => { card.calls.push({ domain, service, data }); };
  card.callServiceWithResponse = async (domain, service, data) => {
    card.responses.push({ domain, service, data });
    if (service === "save_configuration") return { applied: [], skipped: [{ key: "pv_power_sensor", reason: "entity not found: sensor.missing" }], reload: false };
    return {};
  };
  return card;
}

async function test_snapshot_captures_every_restorable_block() {
  const snapshot = makeCard().configurationSnapshot();
  assertEqual(snapshot.format, "deye-energy-config", "snapshot format");
  assertEqual(snapshot.version, "0.8.1", "snapshot version must be 0.8.1");
  assertEqual(snapshot.manual_schedule.active, true, "manual schedule active flag exported");
  assertEqual(snapshot.manual_schedule.rows, [MANUAL_ROW], "manual schedule rows exported in payload shape");
  assertEqual(snapshot.power_flow, POWER_FLOW, "power flow display exported");
  assertEqual(snapshot.graphs, GRAPHS, "graphs display exported");
  assertEqual(snapshot.configuration, CONFIGURATION, "configuration wiring exported");
  assertEqual(snapshot.values["number.deye_energy_default_sell_power"], "4000", "editable entities still exported");
}

async function test_snapshot_tolerates_missing_dashboard_state() {
  const card = makeCard();
  card._hass.states = {};
  const snapshot = card.configurationSnapshot();
  assertEqual(snapshot.manual_schedule, { active: false, rows: [] }, "missing manual schedule is empty");
  assertEqual(snapshot.power_flow, {}, "missing power flow is empty");
  assertEqual(snapshot.graphs, {}, "missing graphs is empty");
  assertEqual(snapshot.configuration, {}, "missing configuration is empty");
}

async function test_restore_applies_new_blocks_and_reports_skips() {
  const card = makeCard();
  const snapshot = card.configurationSnapshot();
  await card.applyConfigurationSnapshot(snapshot);

  const entityServices = card.calls.filter((call) => call.domain !== "deye_energy");
  assertTrue(entityServices.some((call) => call.domain === "number" && call.data.entity_id === "number.deye_energy_default_sell_power" && call.data.value === 4000), "number entity restored");
  assertTrue(entityServices.some((call) => call.domain === "select" && call.data.option === "Selling First"), "select entity restored");
  assertTrue(card.calls.some((call) => call.service === "save_tariff_settings"), "tariff settings restored");

  const responseServices = card.responses.map((call) => call.service);
  assertTrue(responseServices.includes("save_power_flow_display"), "power flow display restored");
  assertTrue(responseServices.includes("save_graphs_display"), "graphs display restored");
  assertTrue(responseServices.includes("save_manual_schedule"), "manual schedule rows restored");
  assertTrue(responseServices.includes("save_configuration"), "configuration wiring restored");

  const manual = card.responses.find((call) => call.service === "save_manual_schedule");
  assertEqual(JSON.parse(manual.data.data), [MANUAL_ROW], "manual schedule rows sent as JSON array");
  const activation = card.calls.find((call) => call.service === "activate_manual_schedule");
  assertTrue(Boolean(activation), "manual schedule activated to match the export");

  const powerFlow = card.responses.find((call) => call.service === "save_power_flow_display");
  assertEqual(JSON.parse(powerFlow.data.data), POWER_FLOW, "power flow payload sent as JSON");
  const configuration = card.responses.find((call) => call.service === "save_configuration");
  assertEqual(JSON.parse(configuration.data.data), CONFIGURATION, "configuration payload sent as JSON");

  assertTrue(card._saveMessage.includes("entity not found: sensor.missing"), "skipped configuration is reported to the user");
}

async function test_restore_deactivates_manual_schedule_when_exported_inactive() {
  const card = makeCard();
  const snapshot = card.configurationSnapshot();
  snapshot.manual_schedule.active = false;
  await card.applyConfigurationSnapshot(snapshot);
  assertTrue(card.calls.some((call) => call.service === "deactivate_manual_schedule"), "inactive export must deactivate the manual schedule");
  assertTrue(!card.calls.some((call) => call.service === "activate_manual_schedule"), "inactive export must not activate");
}

async function test_restore_accepts_legacy_version_and_rejects_unknown() {
  const card = makeCard();
  const snapshot = card.configurationSnapshot();
  snapshot.version = "0.8.0";
  delete snapshot.manual_schedule;
  delete snapshot.power_flow;
  delete snapshot.graphs;
  delete snapshot.configuration;
  await card.applyConfigurationSnapshot(snapshot);
  assertTrue(card.calls.some((call) => call.service === "save_tariff_settings"), "legacy 0.8.0 backup still restores");

  const bad = card.configurationSnapshot();
  bad.version = "1.0.0";
  let threw = false;
  try { await card.applyConfigurationSnapshot(bad); } catch (error) { threw = true; }
  assertTrue(threw, "unsupported payload version must be rejected");
}

(async () => {
  await test_snapshot_captures_every_restorable_block();
  await test_snapshot_tolerates_missing_dashboard_state();
  await test_restore_applies_new_blocks_and_reports_skips();
  await test_restore_deactivates_manual_schedule_when_exported_inactive();
  await test_restore_accepts_legacy_version_and_rejects_unknown();
  if (failures) process.exit(1);
  console.log("Configuration export/restore card tests passed");
})().catch((error) => { console.error(error); process.exit(1); });
