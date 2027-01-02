// Focused checks for the standalone Inverter configuration card.
// Verifies live loading, sub-tabs, read-only labeling, live metadata validation,
// confirmation overlay with previous/current values, and apply behavior.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("path");

const CARD = ["deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", f),"utf8").replace(/^\/\/ Resource revision:.*\n/,"").replace(/^export class /m,"class ")).join("\n");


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

const ALL_GROUPS = [

  "specification",
  "grid",
  "battery_charging",
  "work_mode",
  "work_mode_detail",
];

function installDom() {
  global.window = {
    customElements: { define: () => {} },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    addEventListener: () => {},
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };
  global.document = {
    createElement: () => ({ children: [], appendChild() {}, setAttribute() {}, addEventListener() {} }),
    createTextNode: (text) => ({ textContent: text }),
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener: () => {},
    body: {},
    scrollingElement: {},
    documentElement: {},
  };
  global.HTMLElement = class HTMLElement {
    connectedCallback() {}
    disconnectedCallback() {}
  };
  global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  global.cancelAnimationFrame = (id) => clearTimeout(id);
  global.customElements = { _defs: {}, get(n){return this._defs[n];}, define(n,c){this._defs[n]=c;} }; global.window.customElements = global.customElements;
  global.CSSStyleSheet = function () {};
  global.ShadowRoot = function () {};
  window.customCards = [];
}

function evalCard() {
  installDom();
  const reg = `
    const defs = [
      ["deye-energy-card", DeyeEnergyCard],
      ["deye-energy-inverter-config-card", DeyeEnergyInverterConfigCard],
      ["deye-energy-trigger-logs-card", DeyeEnergyTriggerLogsCard],
      ["deye-energy-graphs-card", DeyeEnergyGraphsCard],
      ["deye-energy-power-flow-card", DeyeEnergyPowerFlowCard],
    ];
    for (const [name, cls] of defs) { if (!customElements.get(name)) customElements.define(name, cls); }
    window.customCards = window.customCards || [];
    window.customCards.push({type:"deye-energy-card",name:"Deye Energy",description:"Deye Energy 0.8.1.11"});
    window.customCards.push({type:"deye-energy-inverter-config-card",name:"Deye Inverter Configuration",description:"Live inverter configuration with confirmation before upload"});
    window.customCards.push({type:"deye-energy-trigger-logs-card",name:"Trigger logs",description:"Logs inverter inputs/triggers with success/failure status"});
    window.customCards.push({type:"deye-energy-graphs-card",name:"Deye Energy Graphs",description:"History graphs for inverter, grid, load, and battery metrics"});
    window.customCards.push({type:"deye-energy-power-flow-card",name:"Deye Energy Power Flow",description:"Live power flow between PV, Grid, Inverter, Battery, and Home"});
  `;
  eval(CARD + "\n" + reg + "\n" +
    "global.DeyeEnergyCard = typeof DeyeEnergyCard !== 'undefined' ? DeyeEnergyCard : undefined;\n" +
    "global.DeyeEnergyInverterConfigCard = typeof DeyeEnergyInverterConfigCard !== 'undefined' ? DeyeEnergyInverterConfigCard : undefined;\n" +
    "global.DeyeEnergyTriggerLogsCard = typeof DeyeEnergyTriggerLogsCard !== 'undefined' ? DeyeEnergyTriggerLogsCard : undefined;");
}

function makeMainCard() {
  evalCard();
  const card = new global.DeyeEnergyCard();
  card.setConfig({ type: "custom:deye-energy-card" });
  card.querySelectorAll = () => [];
  card.querySelector = () => null;
  card._hass = { states: {}, services: { deye_energy: {} }, callService: async () => null };
  return card;
}

function makeCard() {
  evalCard();
  const card = new global.DeyeEnergyInverterConfigCard();
  card.isConnected = true;
  card.setConfig({ type: "custom:deye-energy-inverter-config-card" });
  card._serviceCalls = [];
  card._hass = {
    states: {},
    services: {
      deye_energy: {
        get_inverter_configuration: {},
        apply_inverter_configuration_group: {},
        sync_inverter_datetime: {},
      },
    },
    callService: async (...args) => {
      card._serviceCalls.push(args);
      return null;
    },
  };
  // Avoid real DOM dependency in unit tests; render to innerHTML string
  card.querySelectorAll = (sel) => {
    // Minimal support for collectInverterConfigDrafts in tests: no DOM inputs, use drafts
    return [];
  };
  card.querySelector = () => null;
  return card;
}

function renderHtml(card) {
  card._render();
  return card.innerHTML || "";
}

function setServiceResponses(card, responses) {
  card._hass.callService = async (...args) => {
    card._serviceCalls.push(args);
    const suffix = String(args[1]).split(".").pop();
    if (Object.prototype.hasOwnProperty.call(responses, suffix)) {
      const response = responses[suffix];
      return typeof response === "function" ? response(args) : response;
    }
    return null;
  };
}

function configurationResponse(groups, datetimeStatus = null) {
  return { groups, datetime_status: datetimeStatus };
}

function writableGroup() {
  return {
    key: "battery_charging",
    label: "Battery charging",
    writable: true,
    fields: [
      { key: "charge_current", label: "Charge current", value: "20", display_value: "20", unit: "A", domain: "number", writable: true, min: 0, max: 500, step: 0.5 },
      { key: "grid_charge_current", label: "Grid charge current", value: "10", display_value: "10", unit: "A", domain: "number", writable: true, min: 0, max: 500, step: 0.5 },
      { key: "charging_mode", label: "Charging mode", value: "Auto", display_value: "Auto", domain: "select", writable: true, options: ["Auto", "Manual"] },
      { key: "duration", label: "Duration", value: "12h", display_value: "Not mapped", writable: false, read_only_reason: "Not mapped" },
    ],
  };
}

function readOnlyGroup() {
  return {
    key: "specification",
    label: "Specification",
    writable: false,
    fields: [
      { key: "rated_power", label: "Rated power", value: "5000", unit: "W", display_value: "Not mapped", writable: false, read_only_reason: "Not mapped" },
      { key: "serial_number", label: "Serial", display_value: "Unavailable", writable: false, read_only_reason: "Unavailable" },
    ],
  };
}

function fillDraft(card, values) {
  card._inverterConfigDrafts ||= {};
  Object.assign(card._inverterConfigDrafts, values);
}

function getResponse(card) {
  const calls = card._serviceCalls.filter((args) => args[0] === "deye_energy" && args[1] === "get_inverter_configuration");
  assert.ok(calls.length >= 1, "expected a get_inverter_configuration call");
  return calls[calls.length - 1];
}

function getMutation(card) {
  const calls = card._serviceCalls.filter((args) => args[0] === "deye_energy" && args[1] === "apply_inverter_configuration_group");
  assert.ok(calls.length >= 1, "expected an apply_inverter_configuration_group call");
  return calls[calls.length - 1][2];
}

function mutationCount(card) {
  return card._serviceCalls.filter((args) => args[0] === "deye_energy" && args[1] === "apply_inverter_configuration_group").length;
}

function testStandaloneCardRegistered() {
  evalCard();
  assert.ok(global.DeyeEnergyInverterConfigCard, "DeyeEnergyInverterConfigCard must be defined");
  const types = (window.customCards || []).map((c) => c.type);
  assert.ok(types.includes("deye-energy-inverter-config-card"), "customCards should include deye-energy-inverter-config-card");
}

function testSchedulePageHasNoWorkScheduleTable() {
  const card = makeMainCard();
  card.renderV073();
  const html = card.innerHTML || "";
  assert.match(html, /data-schedule-tab="manual"/, "Manual schedule tab must be rendered");
  assert.match(html, /data-schedule-tab="tou"/, "Deye Time Of Use tab must be rendered");
  assert.doesNotMatch(html, /data-schedule-tab="work"/, "Work schedule tab must be removed");
  assert.ok(!html.includes('<th class="check-col">'), "work schedule table header must be removed");
  assert.ok(!html.includes("Grid charge current"), "work schedule must not show Grid charge current");
  assert.ok(!html.includes("<th>Disch.</th>"), "work schedule must not show a Disch. column");
  assert.ok(!html.includes("<th>Chg.</th>"), "work schedule must not show a Chg. column");
}

async function testLoadInverterConfigurationStoresAllGroupsWithReturnResponse() {
  const card = makeCard();
  setServiceResponses(card, {
    get_inverter_configuration: configurationResponse(ALL_GROUPS.map((key) => ({ key, label: key, fields: [] }))),
  });
  const ok = await card._loadLive(true);
  assert.equal(ok, true, `load failed: ${card._inverterConfigError}`);
  getResponse(card);
  assert.deepEqual((card.inverterConfigGroups() || []).map((group) => group.key), ALL_GROUPS);
}

function testInverterTabUsesInverterConfigAndLoadLimitLabels() {
  const card = makeCard();
  const workModeGroup = {
    key: "work_mode_detail",
    label: "Inverter config",
    writable: true,
    fields: [
      { key: "work_mode", label: "Load limit", value: "Zero export to load", display_value: "Zero export to load", domain: "select", writable: true, options: ["Zero export to load", "Selling first"] },
    ],
  };
  card._inverterConfig = { groups: [workModeGroup] };
  card._inverterConfigLoaded = true;
  card._inverterConfigSubTab = "inverter";
  const html = renderHtml(card);
  assert.match(html, /<h4>Inverter config<\/h4>/, "Inverter tab must title the section 'Inverter config'");
  assert.match(html, /<strong>Load limit<\/strong>/, "work mode field must be labelled 'Load limit'");
  assert.doesNotMatch(html, /Work mode detail/, "old 'Work mode detail' label must be gone");
  assert.match(html, /data-apply-inverter-config="work_mode_detail"[^>]*>Apply to Inverter</, "Inverter tab button must read 'Apply to Inverter'");
  assert.equal(card.inverterConfigApplyLabel({ key: "battery_charging", label: "Battery charging" }), "Apply Battery charging");
  assert.equal(card.inverterConfigApplyLabel({ key: "work_mode_detail", label: "Inverter config" }), "Apply to Inverter");
}

function testUnmappedAndUnavailableFieldsAreReadOnlyAndLabelled() {
  const card = makeCard();
  card._inverterConfig = { groups: [readOnlyGroup()] };
  card._inverterConfigLoaded = true;
  card._inverterConfigSubTab = "specification";
  const html = renderHtml(card);
  assert.match(html, /Inverter configuration/);
  assert.match(html, /data-inverter-config-subtab="specification"/);
  assert.match(html, /data-inverter-config-display="rated_power">Not mapped</);
  assert.match(html, /data-inverter-config-display="serial_number">Unavailable</);
  assert.ok(!html.includes("data-inverter-config-field="), "read-only fields must not expose editable inputs");
  assert.match(html, /data-apply-inverter-config="specification"[^>]*disabled/, "Apply must be disabled when the group has no writable fields");
}

function testWritableFieldsUseLiveLimitsAndOptions() {
  const card = makeCard();
  card._inverterConfig = { groups: [writableGroup()] };
  card._inverterConfigLoaded = true;
  card._inverterConfigSubTab = "battery_inverter";
  const html = renderHtml(card);
  assert.match(html, /data-inverter-config-subtab="battery_inverter"/);
  assert.match(
    html,
    /data-inverter-config-field="charge_current"[^>]*min="0"[^>]*max="500"[^>]*step="0\.5"/,
    "number limits must come from the service, not hard-coded current limits"
  );
  assert.ok(!/min="240"|max="290"|max="300"|max="320"/.test(html), "hard-coded current limits returned");
  assert.match(html, /data-inverter-config-field="charging_mode"[\s\S]*<option value="Auto"/);
  assert.match(html, /<option value="Manual"/);
}

async function testApplyShowsConfirmationThenSendsOnConfirm() {
  const card = makeCard();
  let reads = 0;
  setServiceResponses(card, {
    get_inverter_configuration: () => {
      reads += 1;
      return configurationResponse([writableGroup(), readOnlyGroup()]);
    },
    apply_inverter_configuration_group: () => ({ group: "battery_charging", status: "ok", results: [] }),
  });
  await card._loadLive(true);
  assert.equal(reads, 1);
  fillDraft(card, { charge_current: "25.5", grid_charge_current: "12,5", charging_mode: "Manual" });

  card.requestApplyInverterConfigGroup("battery_charging");
  assert.ok(card._pendingApply, "confirmation overlay should be shown");
  assert.equal(card._pendingApply.groupKey, "battery_charging");
  assert.equal(mutationCount(card), 0, "no apply call before confirmation");
  const confirmHtml = renderHtml(card);
  assert.match(confirmHtml, /Confirm upload to inverter/);
  assert.match(confirmHtml, /Charge current/);
  assert.match(confirmHtml, />20 A</); // previous
  assert.match(confirmHtml, />25\.5 A</); // new

  await card.confirmPendingApply();
  assert.equal(mutationCount(card), 1);
  assert.deepEqual(getMutation(card), {
    group: "battery_charging",
    values: { charge_current: 25.5, grid_charge_current: 12.5, charging_mode: "Manual" },
  });
  assert.equal(reads, 2, "apply must re-read configuration after a successful write");
}

async function testApplyErrorIsReportedWithoutThrowing() {
  const card = makeCard();
  setServiceResponses(card, {
    get_inverter_configuration: configurationResponse([writableGroup()]),
    apply_inverter_configuration_group: () => ({ group: "battery_charging", status: "failed", results: [], error: "register write failed" }),
  });
  await card._loadLive(true);
  fillDraft(card, { charge_current: "21" });
  card.requestApplyInverterConfigGroup("battery_charging");
  await card.confirmPendingApply();
  assert.match(String(card._inverterConfigMessages.battery_charging?.text), /register write failed/);
}

async function testApplyRejectsOutOfRangeInputWithoutCallingService() {
  const card = makeCard();
  setServiceResponses(card, {
    get_inverter_configuration: configurationResponse([writableGroup()]),
    apply_inverter_configuration_group: () => ({ status: "ok" }),
  });
  await card._loadLive(true);
  fillDraft(card, { charge_current: "9999" });
  card.requestApplyInverterConfigGroup("battery_charging");
  assert.equal(card._pendingApply, null, "invalid input must not open confirmation");
  assert.match(String(card._inverterConfigMessages.battery_charging?.text), /Charge current.*between 0 and 500/);
  assert.equal(mutationCount(card), 0, "no apply service call should be made for invalid input");
}

async function testNoChangeDoesNotOpenConfirmation() {
  const card = makeCard();
  setServiceResponses(card, { get_inverter_configuration: configurationResponse([writableGroup()]) });
  await card._loadLive(true);
  fillDraft(card, { charge_current: "20", grid_charge_current: "10", charging_mode: "Auto" });
  card.requestApplyInverterConfigGroup("battery_charging");
  assert.equal(card._pendingApply, null);
  assert.match(String(card._inverterConfigMessages.battery_charging?.text), /No changes to upload/);
  assert.equal(mutationCount(card), 0);
}

async function testInverterDatetimeSectionRendersAndSyncs() {
  const card = makeCard();
  let reads = 0;
  setServiceResponses(card, {
    get_inverter_configuration: () => {
      reads += 1;
      return configurationResponse([writableGroup()], {
        entity_id: "text.deye_date_time",
        inverter_time: reads === 1 ? "2026-11-21 10:00:05" : "2026-11-21 10:00:10",
        ha_time: "2026-11-21 10:00:10",
        in_sync: reads !== 1,
        deviation_seconds: reads === 1 ? 5 : 0,
        last_check_at: "2026-11-21T10:00:00+00:00",
        last_sync_at: reads === 1 ? null : "2026-11-21T10:00:10+00:00",
        last_error: "",
      });
    },
    sync_inverter_datetime: () => ({ status: "ok", ha_time: "2026-11-21 10:00:10" }),
  });
  await card._loadLive(true);
  const html = renderHtml(card);
  assert.match(html, /Inverter time/);
  assert.match(html, /Home Assistant server time/);
  assert.match(html, /2026-11-21 10:00:05/);
  assert.match(html, /2026-11-21 10:00:10/);
  assert.match(html, /data-sync-inverter-datetime="1"/);
  assert.match(html, /Out of sync/);

  const ok = await card.syncInverterDatetime();
  assert.equal(ok, true);
  const syncCalls = card._serviceCalls.filter((args) => args[0] === "deye_energy" && args[1] === "sync_inverter_datetime");
  assert.equal(syncCalls.length, 1);
  assert.equal(reads, 2, "sync should refresh inverter configuration");
  const htmlAfter = renderHtml(card);
  assert.match(htmlAfter, /In sync/);
}

async function testLoadsLiveOnConnectedCallback() {
  const card = makeCard();
  let reads = 0;
  setServiceResponses(card, { get_inverter_configuration: () => { reads++; return configurationResponse([writableGroup()]); } });
  card.connectedCallback();
  // allow async load
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(reads >= 1, "should load live values on connect");
}

function withPowerFlowState(card) {
  const display = {
    schema_version: 1,
    entities: { pv: "sensor.custom_pv" },
    sensor_groups: [
      { key: "pv", label: "PV", sensors: [{ key: "pv", label: "PV power" }] },
    ],
    node_detail_keys: ["pv"],
    node_details: {},
    chip_rows: { summary: [] },
    formats: ["w", "num"],
    chip_kinds: ["bolt"],
  };
  card._hass.states["sensor.test_dashboard_state"] = {
    state: "ready",
    attributes: { power_flow_display: display },
  };
  card._hass.states["sensor.custom_pv"] = {
    state: "1234",
    attributes: { unit_of_measurement: "W" },
  };
  card._hass.services.deye_energy.save_power_flow_display = {};
  return display;
}

function testPowerFlowTabRendersGroupsAndControls() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "general";
  let html = renderHtml(card);
  assert.match(html, /data-ic-top-tab="power_flow"/);
  assert.match(html, /data-ic-top-tab="graph_config"/);
  assert.match(html, /data-power-flow-subtab="general"/);
  assert.match(html, /data-power-flow-subtab="pv"/);
  assert.match(html, /Power flow mapping/);
  assert.match(html, /Power flow layout/);
  assert.match(html, /data-pf-layout="1"/);
  assert.match(html, /<option value="cross" selected>Cross \(default\)<\/option>/);
  assert.match(html, /<option value="left_right">Left and right<\/option>/);
  assert.match(html, /Node artwork/);
  assert.match(html, /data-pf-artwork="1"/);
  assert.match(html, /<option value="theme" selected>Follow theme<\/option>/);
  assert.match(html, /<option value="sun">Follow sunrise \/ sunset<\/option>/);
  assert.match(html, /Summary pills below the Power Flow diagram/);
  assert.match(html, /data-pf-load-default-chips="1"/);
  assert.match(html, /data-pf-add-chip="summary"/);
  assert.match(html, /data-pf-save="1"/);
  assert.doesNotMatch(html, /data-pf-show-pv/, "PV visibility switch only shows in the PV node tab");

  card._powerFlowSubTab = "pv";
  html = renderHtml(card);
  assert.match(html, /data-pf-show-pv="1"/);
  assert.match(html, /Show PV in the Power Flow card/);
  assert.match(html, /data-pf-show-pv="1" checked/, "switch is checked by default");
  assert.match(html, /data-pf-entity="pv"/);
  assert.match(html, /sensor\.custom_pv/);
  assert.match(html, /1234 W/);
  assert.match(html, /Additional data shown in the pv node/);
  assert.match(html, /data-pf-add-detail="pv"/);
  assert.match(html, /data-pf-move-detail="pv:0:down"/);
  assert.match(html, /data-pf-remove-detail="pv:0"/);
  assert.match(html, /class="pf-entity-input"/);
  assert.ok(CARD.includes(`.ic-field input, .ic-select, .ic-input, .pf-group .pf-entity-input, .pf-edit input[type="text"] { background:`));
  assert.ok(CARD.includes(`.pf-group .pf-entity-input, .pf-edit input[data-pf-summary$=":entity"], .ic-table input.ic-input[data-gc-series$=":entity"] { min-width: 480px; width: 480px;`));
  assert.ok(CARD.includes(`.pf-edit .pf-detail-entity-input { min-width: 340px; width: 340px; max-width: 100%; }`));
  assert.doesNotMatch(html, /Top chips — main row/);
  assert.doesNotMatch(html, /data-pf-add-chip="main"/);
  assert.doesNotMatch(html, /data-pf-chip="main:/);
}

async function testPowerFlowSaveSendsDraftPayload() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "pv";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  draft.node_detail_layout.pv = [
    { label: "Temperature", entity: "sensor.inv_temp", format: "num" },
    { builtin: "pv_energy" },
  ];
  draft.chip_rows.summary = [{
    label: "Extra",
    items: [{
      label: "Reading",
      entity: "sensor.extra",
      format: "num",
      kind: "bolt",
      color: "#bc63ff",
    }],
  }];
  card._powerFlowDraftDirty = true;
  draft.artwork_mode = "sun";
  setServiceResponses(card, {
    save_power_flow_display: () => ({
      schema_version: 1,
      artwork_mode: "sun",
      entities: { pv: "sensor.custom_pv" },
      node_details: { pv: [{ label: "Temperature", entity: "sensor.inv_temp", format: "num" }] },
      node_detail_layout: draft.node_detail_layout,
      chip_rows: draft.chip_rows,
    }),
  });
  await card.savePowerFlowDisplay();
  const calls = card._serviceCalls.filter(
    (args) => args[0] === "deye_energy" && args[1] === "save_power_flow_display"
  );
  assert.equal(calls.length, 1);
  const payload = JSON.parse(calls[0][2].data);
  assert.deepEqual(Object.keys(payload).sort(), [
    "artwork_mode", "chip_rows", "date_format", "entities", "forecast_provider", "layout", "node_detail_layout", "node_details", "schema_version", "show_pv", "weather_slope_table",
  ]);
  assert.equal(payload.show_pv, true, "show_pv defaults to true when not set in saved display");
  assert.equal(payload.layout, "cross");
  assert.equal(payload.artwork_mode, "sun");
  assert.equal(payload.date_format, "DD/MM/YYYY");
  assert.equal(payload.forecast_provider, "", "no weather entities means no forecast provider is selected");
  assert.equal(payload.entities.pv, "sensor.custom_pv");
  assert.equal(payload.node_detail_layout.pv[0].label, "Temperature");
  assert.equal(payload.node_detail_layout.pv[1].builtin, "pv_energy");
  assert.deepEqual(payload.node_details.pv, [
    { label: "Temperature", entity: "sensor.inv_temp", format: "num" },
  ]);
  assert.deepEqual(Object.keys(payload.chip_rows), ["summary"]);
  assert.equal(payload.chip_rows.main, undefined);
  assert.equal(payload.chip_rows.summary[0].label, "Extra");
  assert.equal(payload.chip_rows.summary[0].items[0].entity, "sensor.extra");
  assert.match(renderHtml(card), /Power flow mapping saved\./);
}

function testPowerFlowShowPvSwitchTogglesDraft() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "pv";
  renderHtml(card);
  assert.equal(card.powerFlowDraft().show_pv, true, "missing show_pv in saved display means visible");

  const input = makeFocusControl("INPUT", { pfShowPv: "1" });
  input.checked = true;
  card.querySelectorAll = (selector) => selector === "[data-pf-show-pv]" ? [input] : [];
  card._bind();

  input.checked = false;
  input.dispatch("change");
  assert.equal(card.powerFlowDraft().show_pv, false, "unchecking the switch hides PV in the draft");
  assert.equal(card._powerFlowDraftDirty, true);

  input.checked = true;
  input.dispatch("change");
  assert.equal(card.powerFlowDraft().show_pv, true, "re-checking the switch shows PV again");
}

async function testPowerFlowShowPvOffIsSavedAndRebuilt() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "pv";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  draft.show_pv = false;
  card._powerFlowDraftDirty = true;
  setServiceResponses(card, { save_power_flow_display: () => ({ ...draft }) });
  await card.savePowerFlowDisplay();
  const calls = card._serviceCalls.filter(
    (args) => args[0] === "deye_energy" && args[1] === "save_power_flow_display"
  );
  assert.equal(calls.length, 1);
  const payload = JSON.parse(calls[0][2].data);
  assert.equal(payload.show_pv, false);
  assert.equal(card.powerFlowDraft().show_pv, false, "draft is rebuilt from the saved response");

  card._hass.states["sensor.test_dashboard_state"].attributes.power_flow_display = card.powerFlowDraft();
  card._pfDisplayKey = null;
  card._powerFlowSubTab = "pv";
  const html = renderHtml(card);
  assert.doesNotMatch(html, /data-pf-show-pv="1" checked/, "saved-off state renders the switch unchecked");
}

function testPowerFlowDetailReorderAndRemove() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "pv";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  assert.deepEqual(draft.node_detail_layout.pv, [{ builtin: "pv_energy" }]);
  draft.node_detail_layout.pv.push({ label: "Added", entity: "sensor.added", format: "num" });
  card.movePowerFlowDetailRow("pv", 1, "up");
  assert.deepEqual(card.powerFlowDraft().node_detail_layout.pv, [
    { label: "Added", entity: "sensor.added", format: "num" },
    { builtin: "pv_energy" },
  ]);
  assert.equal(card._powerFlowDraftDirty, true);
  card.movePowerFlowDetailRow("pv", 0, "up");
  assert.equal(card.powerFlowDraft().node_detail_layout.pv[0].label, "Added");
  card.removePowerFlowDetailRow("pv", 0);
  assert.deepEqual(card.powerFlowDraft().node_detail_layout.pv, [{ builtin: "pv_energy" }]);
}

function withHomePowerFlowState(card) {
  const display = {
    schema_version: 1,
    entities: { forecast_temperature: "sensor.probe" },
    sensor_groups: [
      { key: "home", label: "Home", sensors: [{ key: "home_power", label: "Home power" }] },
    ],
    node_detail_keys: ["home"],
    node_details: {
      home: [{ label: "Left AC", entity: "sensor.left_power", format: "num" }],
    },
    node_detail_layout: {
      home: [
        { label: "Left AC", entity: "sensor.left_power", format: "num", weather_dependent: true },
        { label: "Shed", entity: "sensor.shed_power", format: "num" },
      ],
    },
    chip_rows: { summary: [] },
    formats: ["w", "num"],
    chip_kinds: ["bolt"],
  };
  card._hass.states["sensor.test_dashboard_state"] = {
    state: "ready",
    attributes: { power_flow_display: display },
  };
  card._hass.states["sensor.probe"] = {
    state: "5.5",
    attributes: { unit_of_measurement: "°C" },
  };
  card._hass.services.deye_energy.save_power_flow_display = {};
  return display;
}

function testPowerFlowHomeWeatherCheckboxAndTemperaturePicker() {
  const card = makeCard();
  withHomePowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "home";
  const html = renderHtml(card);
  assert.match(html, /data-pf-detail="home:0:weather_dependent"/);
  assert.match(html, /data-pf-detail="home:0:weather_dependent" checked/);
  assert.match(html, /data-pf-detail="home:1:weather_dependent"/);
  assert.doesNotMatch(html, /data-pf-detail="home:1:weather_dependent" checked/);
  assert.match(html, /Weather dependent/);
  assert.match(html, /Usage period/);
  assert.match(html, /spread across 24 hours or forecast only at the current hour/);

  // Forecast temperature moved to top-level Weather slope tab.
  card._topTab = "weather_slope";
  const slope = renderHtml(card);
  assert.match(slope, /Forecast temperature source/);
  assert.match(slope, /data-pf-entity="forecast_temperature"/);
  assert.match(slope, /value="sensor.probe"/);
  assert.match(slope, /<td style="width:1%; white-space:nowrap;"><strong>History temperature sensor<\/strong><\/td>/, "label cell must hug its text so the field sits alongside it");
  assert.match(slope, /style="width:min\(427px,66\.666%\); min-width:0;"[^>]*data-pf-entity="forecast_temperature"/, "history temperature input must be two-thirds width");
}

async function testPowerFlowSavePreservesWeatherFlagAndProbe() {
  const card = makeCard();
  withHomePowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "home";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  draft.node_detail_layout.home[1].weather_dependent = true;
  draft.entities.forecast_temperature = "sensor.new_probe";
  card._powerFlowDraftDirty = true;
  setServiceResponses(card, {
    save_power_flow_display: () => ({
      schema_version: 1,
      entities: { forecast_temperature: "sensor.new_probe" },
      node_details: {},
      node_detail_layout: draft.node_detail_layout,
      chip_rows: draft.chip_rows,
    }),
  });
  await card.savePowerFlowDisplay();
  const call = card._serviceCalls.find(
    (args) => args[0] === "deye_energy" && args[1] === "save_power_flow_display"
  );
  assert.ok(call, "save service must be called");
  const payload = JSON.parse(call[2].data);
  assert.equal(payload.entities.forecast_temperature, "sensor.new_probe");
  assert.equal(payload.node_detail_layout.home[0].weather_dependent, true);
  assert.equal(payload.node_detail_layout.home[1].weather_dependent, true);
  assert.equal(payload.node_details.home[0].weather_dependent, true);
  assert.equal(payload.node_details.home[1].weather_dependent, true);
}

function testWeatherSlopeProviderDropdownAndUsagePeriod() {
  const card = makeCard();
  withHomePowerFlowState(card);
  card._hass.states["weather.home"] = {
    state: "rainy",
    attributes: { friendly_name: "OpenMeteo" },
  };
  card._hass.states["weather.pirate_weather"] = {
    state: "cloudy",
    attributes: { friendly_name: "Pirate Weather" },
  };
  card._topTab = "weather_slope";
  const slope = renderHtml(card);
  assert.match(slope, /data-pf-provider="1"/, "forecast provider dropdown must render in Weather Slope tab");
  assert.match(slope, /<option value="weather\.home" selected>OpenMeteo<\/option>/, "weather.home is the default provider");
  assert.match(slope, /<option value="weather\.pirate_weather">Pirate Weather<\/option>/, "other weather entities are offered");
  assert.match(slope, /Forecast temperature source/);

  card._topTab = "power_flow";
  card._powerFlowSubTab = "home";
  const home = renderHtml(card);
  assert.match(home, /data-pf-detail="home:0:usage_mode"/);
  assert.match(home, /data-pf-detail="home:1:usage_mode"/);
  assert.match(home, /<option value="24h" selected>24 hours<\/option>/);
  assert.match(home, /<option value="point">Point in time<\/option>/);
  assert.match(home, /Usage period/, "usage period help text must be present");
}

async function testPowerFlowSaveIncludesProviderAndUsageMode() {
  const card = makeCard();
  withHomePowerFlowState(card);
  card._hass.states["weather.home"] = {
    state: "rainy",
    attributes: { friendly_name: "OpenMeteo" },
  };
  card._topTab = "power_flow";
  card._powerFlowSubTab = "home";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  draft.node_detail_layout.home[0].usage_mode = "point";
  draft.forecast_provider = "weather.home";
  card._powerFlowDraftDirty = true;
  setServiceResponses(card, { save_power_flow_display: () => ({
    schema_version: 1,
    entities: draft.entities,
    node_details: draft.node_details,
    node_detail_layout: draft.node_detail_layout,
    chip_rows: draft.chip_rows,
    forecast_provider: "weather.home",
  }) });
  await card.savePowerFlowDisplay();
  const call = card._serviceCalls.find(
    (args) => args[0] === "deye_energy" && args[1] === "save_power_flow_display"
  );
  assert.ok(call, "save service must be called");
  const payload = JSON.parse(call[2].data);
  assert.equal(payload.forecast_provider, "weather.home");
  assert.equal(payload.node_detail_layout.home[0].usage_mode, "point");
  assert.equal(payload.node_details.home[0].usage_mode, "point");
}

function testPowerFlowHomeForecastBarColours() {
  const card = makeCard();
  withHomePowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "home";
  const html = renderHtml(card);
  assert.match(html, /<th>Dark colour<\/th><th>Light colour<\/th>/, "Home detail table offers dark and light bar colour columns");
  assert.match(html, /value="#38BDF8" data-pf-detail="home:0:color_dark"/, "Left AC defaults to the requested dark colour");
  assert.match(html, /value="#0284C7" data-pf-detail="home:0:color_light"/, "Left AC defaults to the requested light colour");
  assert.match(html, /value="#5bc0ff" data-pf-detail="home:1:color_dark"/, "unknown rows get a valid default dark colour");
  assert.doesNotMatch(html, /data-pf-detail="home:0:color_dark"[^>]*disabled/, "colour pickers are editable");
  assert.match(html, /Choose <strong>Dark colour<\/strong> and <strong>Light colour<\/strong>/);
  assert.deepEqual(card.powerFlowDefaultColors("Right AC"), { dark: "#6366F1", light: "#4F46E5" });
  assert.deepEqual(card.powerFlowDefaultColors("Unifi"), { dark: "#2DD4BF", light: "#0D9488" });
  assert.deepEqual(card.powerFlowDefaultColors("Washing"), { dark: "#FBBF24", light: "#D97706" });
  assert.deepEqual(card.powerFlowDefaultColors("Dryer"), { dark: "#FB7185", light: "#E11D48" });
}

async function testPowerFlowSavePreservesBarColours() {
  const card = makeCard();
  withHomePowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "home";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  draft.node_detail_layout.home[0].color_dark = "#123456";
  draft.node_detail_layout.home[0].color_light = "#ABCDEF";
  card._powerFlowDraftDirty = true;
  setServiceResponses(card, { save_power_flow_display: () => ({
    schema_version: 1,
    entities: draft.entities,
    node_details: draft.node_details,
    node_detail_layout: draft.node_detail_layout,
    chip_rows: draft.chip_rows,
  }) });
  await card.savePowerFlowDisplay();
  const call = card._serviceCalls.find(
    (args) => args[0] === "deye_energy" && args[1] === "save_power_flow_display"
  );
  assert.ok(call, "save service must be called");
  const payload = JSON.parse(call[2].data);
  assert.equal(payload.node_detail_layout.home[0].color_dark, "#123456");
  assert.equal(payload.node_detail_layout.home[0].color_light, "#ABCDEF");
  assert.equal(payload.node_details.home[0].color_dark, "#123456");
  assert.equal(payload.node_details.home[0].color_light, "#ABCDEF");
}

function testPowerFlowChipAndItemControlsRender() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "general";
  renderHtml(card);
  const draft = card.powerFlowDraft();
  draft.chip_rows.summary = [{
    label: "Chips",
    items: [{ label: "Reading", entity: "sensor.extra", format: "num", kind: "bolt", color: "#bc63ff" }],
  }];
  card._powerFlowDraftDirty = true;
  const html = renderHtml(card);
  assert.match(html, /data-pf-add-chip="summary"/);
  assert.match(html, /data-pf-remove-chip="summary:0"/);
  assert.match(html, /data-pf-add-summary-item="0"/);
  assert.match(html, /data-pf-remove-summary-item="0:0"/);
  assert.match(html, /data-pf-chip="summary:0:label"/);
  assert.match(html, /data-pf-summary="0:0:entity"/);
}

async function testPowerFlowLoadDefaultChipsSeedsAndSaves() {
  const card = makeCard();
  const display = withPowerFlowState(card);
  display.entities.overall_grid_import = "sensor.custom_grid_import";
  card._topTab = "power_flow";
  card._powerFlowSubTab = "general";
  const before = renderHtml(card);
  assert.match(before, /No summary chip groups yet — the card is showing the four default groups/, "empty chip list must explain the fallback");
  assert.match(before, /Load default pills/);

  // The "Load default pills" button runs exactly this seeding logic.
  const draft = card.powerFlowDraft();
  draft.chip_rows.summary = card._pfCopy(card.powerFlowDefaultSummaryChips());
  card._powerFlowDraftDirty = true;
  const seeded = draft.chip_rows.summary;
  assert.deepEqual(seeded.map((group) => group.label), ["Overall grid", "Electricity", "Gas", "Export"]);
  assert.equal(seeded[0].items[0].entity, "sensor.custom_grid_import", "seeding must resolve entities through the draft mapping");
  assert.equal(seeded[0].items[1].entity, "sensor.givenergy_ed2253g336_export_power", "missing keys fall back to bundled defaults");
  assert.equal(seeded[1].items[0].format, "kwh");
  assert.equal(seeded[1].items[0].kind, "bolt");
  assert.equal(seeded[1].items[1].kind, "pound");
  assert.equal(seeded[2].items[0].kind, "flame");
  assert.equal(seeded[3].items[1].color, "#7ee22d");

  const html = renderHtml(card);
  assert.match(html, /data-pf-remove-chip="summary:3"/);
  assert.match(html, /sensor\.custom_grid_import/);

  setServiceResponses(card, { save_power_flow_display: () => draft });
  await card.savePowerFlowDisplay();
  const calls = card._serviceCalls.filter(
    (args) => args[0] === "deye_energy" && args[1] === "save_power_flow_display"
  );
  assert.equal(calls.length, 1);
  const payload = JSON.parse(calls[0][2].data);
  assert.deepEqual(payload.chip_rows.summary.map((group) => group.label), ["Overall grid", "Electricity", "Gas", "Export"]);
  assert.equal(payload.chip_rows.summary[0].items[0].entity, "sensor.custom_grid_import");
}

async function testInverterConfigButtonsAndActionsAreWired() {
  const card = makeCard();
  withPowerFlowState(card);
  setServiceResponses(card, {
    get_inverter_configuration: configurationResponse([writableGroup()], {
      entity_id: "text.deye_date_time",
      inverter_time: "2026-11-21 10:00:05",
      ha_time: "2026-11-21 10:00:10",
      in_sync: false,
      deviation_seconds: 5,
      last_check_at: "2026-11-21T10:00:00+00:00",
      last_sync_at: null,
      last_error: "",
    }),
  });
  await card._loadLive(true);
  card._topTab = "inverter_config";
  card._inverterConfigSubTab = "inverter";
  const inverter = renderHtml(card);
  assert.match(inverter, /data-refresh-inverter-config="1"/);
  assert.match(inverter, /data-sync-inverter-datetime="1"/);
  card._inverterConfigSubTab = "battery_inverter";
  assert.match(renderHtml(card), /data-apply-inverter-config=/);

  card._topTab = "power_flow";
  card._powerFlowSubTab = "general";
  const general = renderHtml(card);
  assert.match(general, /data-pf-layout="1"/);
  assert.match(general, /data-pf-artwork="1"/);
  assert.match(general, /data-pf-add-chip="summary"/);
  assert.match(general, /data-pf-save="1"/);

  card._powerFlowSubTab = "pv";
  const pv = renderHtml(card);
  assert.match(pv, /data-pf-add-detail="pv"/);
  assert.match(pv, /data-pf-move-detail="pv:0:down"/);
  assert.match(pv, /data-pf-remove-detail="pv:0"/);

  card._topTab = "graph_config";
  assert.match(renderHtml(card), /data-gc-save="1"/);

  for (const attr of [
    "data-refresh-inverter-config", "data-sync-inverter-datetime",
    "data-apply-inverter-config", "data-ic-cancel-apply", "data-ic-confirm-apply",
    "data-pf-save", "data-gc-save", "data-pf-layout", "data-pf-artwork",
    "data-pf-add-detail", "data-pf-remove-detail", "data-pf-move-detail",
    "data-pf-add-chip", "data-pf-remove-chip", "data-pf-add-summary-item",
    "data-pf-remove-summary-item", "data-pf-provider", "data-pf-detail",
    "data-pf-load-default-chips",
  ]) {
    assert.ok(CARD.includes(`[${attr}]`), `${attr} must have a live event handler`);
  }
}

async function testApplyCancelDiscardsPendingApply() {
  const card = makeCard();
  setServiceResponses(card, {
    get_inverter_configuration: configurationResponse([writableGroup()]),
    apply_inverter_configuration_group: () => ({ group: "battery_charging", status: "ok" }),
  });
  await card._loadLive(true);
  fillDraft(card, { charge_current: "25" });
  card.requestApplyInverterConfigGroup("battery_charging");
  assert.ok(card._pendingApply, "confirmation overlay should be shown");
  assert.match(renderHtml(card), /data-ic-cancel-apply="1"/);
  card.cancelPendingApply();
  assert.equal(card._pendingApply, null);
  assert.equal(mutationCount(card), 0, "cancel must not call the apply service");
  await card.confirmPendingApply();
  assert.equal(mutationCount(card), 0, "confirm with no pending apply must be a no-op");
}

function testGraphConfigTabRendersAndSaves() {
  const card = makeCard();
  card._hass.states["sensor.test_dashboard_state"] = {
    state: "ready",
    attributes: { graphs_display: { schema_version:1, groups:[{key:"g1",label:"Group 1",enabled:true,charts:[{key:"c1",title:"Chart 1",unit:"W",enabled:true,series:[{key:"s1","label":"S1","entity":"sensor.test","color":"#5bc0ff","enabled":true}]}]}] } },
  };
  card._hass.services.deye_energy.save_graphs_display = {};
  card._topTab = "graph_config";
  card._graphConfigSubTab = "g1";
  const html = renderHtml(card);
  assert.match(html, /Deye Energy Graphs configuration/);
  assert.match(html, /data-graph-config-subtab="g1"/);
  assert.match(html, /data-gc-save="1"/);
  assert.match(html, /data-gc-add-group="1"/);
  assert.match(html, /Group 1/);
  assert.match(html, /Chart 1/);
  assert.match(html, /sensor.test/);
}

async function testGraphConfigSaveSendsPayload() {
  const card = makeCard();
  card._hass.states["sensor.test_dashboard_state"] = {
    state: "ready",
    attributes: { graphs_display: { schema_version:1, groups:[] } },
  };
  card._hass.services.deye_energy.save_graphs_display = {};
  card._topTab = "graph_config";
  renderHtml(card);
  const draft = card.graphsDraft();
  draft.groups = [{key:"g1",label:"G1",enabled:true,charts:[{key:"c1",title:"C1",unit:"W",enabled:true,series:[{key:"s1","label":"S1","entity":"sensor.x","color":"#5bc0ff","enabled":true}]}]}];
  card._graphsDraftDirty = true;
  setServiceResponses(card, { save_graphs_display: () => draft });
  await card.saveGraphsDisplay();
  const calls = card._serviceCalls.filter(a => a[0]==="deye_energy" && a[1]==="save_graphs_display");
  assert.equal(calls.length, 1);
  const payload = JSON.parse(calls[0][2].data);
  assert.equal(payload.groups[0].charts[0].series[0].entity, "sensor.x");
}

function makeFocusControl(tagName, dataset = {}) {
  const listeners = {};
  return {
    tagName,
    dataset,
    value: "",
    addEventListener(type, fn) { listeners[type] = fn; },
    dispatch(type, event = {}) { if (listeners[type]) listeners[type](event); },
  };
}

function bindFocusControls(card, controls) {
  card.querySelectorAll = (selector) => selector === "input, select, textarea" ? controls : [];
  card._bind();
}

async function flushMicrotasks() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function testRenderKeepsFocusedTextField() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "pv";
  const before = renderHtml(card);

  const input = makeFocusControl("INPUT", { pfEntity: "pv" });
  const previousActive = global.document.activeElement;
  global.document.activeElement = input;
  card.contains = (node) => node === input;
  card._render();
  assert.equal(card.innerHTML, before, "render must not rebuild while a field is focused");

  bindFocusControls(card, [input]);
  input.dispatch("focusin");
  card.powerFlowDraft().entities.pv = "sensor.changed";
  card._render();
  assert.ok(card._editingField, "editing flag must stay set while focus is in the card");
  assert.equal(global.document.activeElement, input, "focus should remain on the same input");

  global.document.activeElement = global.document.body;
  input.dispatch("focusout");
  return flushMicrotasks().then(() => {
    global.document.activeElement = previousActive;
    assert.equal(card._editingField, false, "editing flag must clear after focus leaves");
  });
}

function testRenderKeepsFocusedDropdown() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "general";
  renderHtml(card);

  const select = makeFocusControl("SELECT", { pfArtwork: "1" });
  const previousActive = global.document.activeElement;
  card.contains = (node) => node === select;
  bindFocusControls(card, [select]);
  global.document.activeElement = select;
  select.dispatch("focusin");

  card.powerFlowDraft().artwork_mode = "sun";
  card._render();
  assert.ok(card._editingField, "dropdown edits must not trigger rebuild");
  assert.equal(global.document.activeElement, select, "focus should remain on the dropdown");

  global.document.activeElement = global.document.body;
  select.dispatch("focusout");
  return flushMicrotasks().then(() => {
    global.document.activeElement = previousActive;
  });
}

function testFocusMovesBetweenFieldsWithoutRender() {
  const card = makeCard();
  withPowerFlowState(card);
  card._topTab = "power_flow";
  card._powerFlowSubTab = "pv";
  renderHtml(card);

  const input = makeFocusControl("INPUT", { pfEntity: "pv" });
  const select = makeFocusControl("SELECT", { pfArtwork: "1" });
  const previousActive = global.document.activeElement;
  card.contains = (node) => node === input || node === select;
  bindFocusControls(card, [input, select]);

  let renderCount = 0;
  card._render = () => { renderCount += 1; };

  global.document.activeElement = input;
  input.dispatch("focusin");
  global.document.activeElement = select;
  input.dispatch("focusout");
  select.dispatch("focusin");

  return flushMicrotasks().then(() => {
    assert.ok(card._editingField, "focus moving inside the card must keep editing active");
    assert.equal(renderCount, 0, "moving focus inside the card must not rebuild the card");
    global.document.activeElement = previousActive;
  });
}

async function testLiveLoadKeepsDraftWhileEditing() {
  const card = makeCard();
  setServiceResponses(card, { get_inverter_configuration: configurationResponse([writableGroup()]) });
  card._inverterConfigDrafts = { charge_current: "25" };
  const input = makeFocusControl("INPUT", { inverterConfigField: "charge_current" });
  const previousActive = global.document.activeElement;
  card.contains = (node) => node === input;
  global.document.activeElement = input;
  card._editingField = true;
  try {
    await card._loadLive(true);
    assert.equal(card._inverterConfigDrafts.charge_current, "25", "live refresh must not discard a draft being edited");
  } finally {
    global.document.activeElement = previousActive;
  }
}

function testTopTabOrderAndSlopeHoverOverlay() {
  const card = makeCard();
  assert.deepEqual(
    card.topTabDefs().map((tab) => tab.key),
    ["inverter_config", "power_flow", "graph_config", "weather_slope"],
    "Weather slope must be the last top-level tab"
  );
  assert.match(CARD, /data-ws-hover-overlay="1"/, "slope graph must reserve an in-place hover overlay");
  assert.match(CARD, /drawHover\(rounded\);/, "slope hover must update the overlay, not rerender the card");
  assert.doesNotMatch(CARD, /this\._wsHover = \{ temp: rounded \};\s*this\._render\(\);/, "slope hover must not rerender the whole card");
}

function testTabPaletteUsesBlueTopAndAmberLevelTwo() {
  assert.ok(CARD.includes("--ic-accent: #4da3ff; --ic-sub-accent: #ffb74d;"), "top/sub accent variables missing");
  assert.match(CARD, /\.ic-tabs-top \.ic-tab\.active::after \{[^}]*background: var\(--ic-accent\);/);
  assert.match(CARD, /\.ic-tabs-sub \.ic-tab\.active::after \{[^}]*background: var\(--ic-sub-accent\);/);
  assert.match(CARD, /\.ic-tabs-sub \.ic-tab\.active \{[^}]*rgba\(255,183,77,\.35\)/);
}

module.exports = async function run() {
  testStandaloneCardRegistered();
  testSchedulePageHasNoWorkScheduleTable();
  await testLoadInverterConfigurationStoresAllGroupsWithReturnResponse();
  testInverterTabUsesInverterConfigAndLoadLimitLabels();
  testUnmappedAndUnavailableFieldsAreReadOnlyAndLabelled();
  testWritableFieldsUseLiveLimitsAndOptions();
  await testApplyShowsConfirmationThenSendsOnConfirm();
  await testApplyErrorIsReportedWithoutThrowing();
  await testApplyRejectsOutOfRangeInputWithoutCallingService();
  await testNoChangeDoesNotOpenConfirmation();
  await testInverterDatetimeSectionRendersAndSyncs();
  await testLoadsLiveOnConnectedCallback();
  testPowerFlowTabRendersGroupsAndControls();
  await testPowerFlowSaveSendsDraftPayload();
  testPowerFlowShowPvSwitchTogglesDraft();
  await testPowerFlowShowPvOffIsSavedAndRebuilt();
  testPowerFlowDetailReorderAndRemove();
  testPowerFlowHomeWeatherCheckboxAndTemperaturePicker();
  await testPowerFlowSavePreservesWeatherFlagAndProbe();
  testWeatherSlopeProviderDropdownAndUsagePeriod();
  await testPowerFlowSaveIncludesProviderAndUsageMode();
  testPowerFlowHomeForecastBarColours();
  await testPowerFlowSavePreservesBarColours();
  testPowerFlowChipAndItemControlsRender();
  await testPowerFlowLoadDefaultChipsSeedsAndSaves();
  await testInverterConfigButtonsAndActionsAreWired();
  await testApplyCancelDiscardsPendingApply();
  await testRenderKeepsFocusedTextField();
  await testRenderKeepsFocusedDropdown();
  await testFocusMovesBetweenFieldsWithoutRender();
  await testLiveLoadKeepsDraftWhileEditing();
  testGraphConfigTabRendersAndSaves();
  await testGraphConfigSaveSendsPayload();
  testTopTabOrderAndSlopeHoverOverlay();
  testTabPaletteUsesBlueTopAndAmberLevelTwo();
  console.log("inverter config card: 30 checks passed");
};

if (require.main === module) module.exports().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});