const fs = require("fs");
const path = require("path");

global.window = {
  setTimeout: (fn, ms) => (ms >= 1000 ? 1 : setTimeout(fn, ms)),
  clearTimeout: (id) => { if (id && id !== 1) clearTimeout(id); },
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
};
global.requestAnimationFrame = global.window.requestAnimationFrame;
global.cancelAnimationFrame = global.window.cancelAnimationFrame;
global.document = { scrollingElement: {}, documentElement: {}, body: {} };
class HTMLElement {}
global.HTMLElement = HTMLElement;
global.customElements = { define: () => {} };

const root = path.resolve(__dirname, "..");
const componentCard = path.join(__dirname, "..", "custom_components", "deye_energy", "www", "deye-energy-card.js");
const rootCard = path.join(__dirname, "..", "www", "deye-energy-card.js");
eval(loadDeyeCardClass("DeyeEnergyCard") + "\nglobal.DeyeEnergyCard = DeyeEnergyCard;");

let failures = 0;
function assertTrue(value, message) {
  if (!value) {
    failures += 1;
    console.error(`FAIL: ${message}`);
  }
}
function assertEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures += 1;
    console.error(`FAIL: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

function methodBody(source, signature) {
  const start = source.indexOf(signature);
  if (start < 0) return "";
  const opening = source.indexOf("{", start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = opening; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") quote = character;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return "";
}

function manualRow(overrides = {}) {
  return {
    from: "00:00",
    to: "00:00",
    enabled: true,
    mode: "Normal Operation",
    sell_power: 0,
    minimum_sell_soc: 0,
    charge_enabled: false,
    battery_charge_enabled: false,
    ...overrides,
  };
}

function makeCard(options = {}) {
  const manual = options.manual || {
    schema_version: 1,
    active: false,
    rows: [
      manualRow({ to: "12:00" }),
      manualRow({ from: "12:00", mode: "Selling", sell_power: 4000 }),
    ],
    has_activation_snapshot: false,
    valid: true,
    validation_error: "",
  };
  const calls = [];
  let response = options.response;
  const card = new DeyeEnergyCard();
  card.setConfig({});
  card._hass = {
    states: {
      "sensor.deye_energy_dashboard_state": { state: "ok", attributes: { manual_schedule: manual } },
    },
    services: {
      deye_energy: {
        save_manual_schedule: true,
        init_manual_schedule_from_tou: true,
        activate_manual_schedule: true,
        deactivate_manual_schedule: true,
      },
    },
    callService: async (domain, service, data) => {
      calls.push({ domain, service, data });
      if (typeof response === "function") return response(domain, service, data);
      return response;
    },
  };
  card.normalProfileStoredValues = () => ({
    physical_work_mode: "Zero Export To Load",
    sell_power: 3000,
    tou_soc: 45,
  });
  card.normalProfileModeOptions = () => [
    ["Zero Export To Load", "Zero Export To Load"],
    ["Zero Export To CT", "Zero Export To CT"],
  ];
  card.querySelector = () => null;
  card.querySelectorAll = () => [];
  card.render = () => {};
  card.beginSave = () => {};
  card.finishSave = () => {};
  card.failSave = () => {};
  return { card, calls, manual };
}

function serviceCalls(calls, service) {
  return calls.filter((call) => call.domain === "deye_energy" && call.service === service);
}

function test_manual_backend_state_populates_draft() {
  const { card } = makeCard();
  const rows = card.ensureManualScheduleDraft();
  assertEqual(rows.length, 2, "backend rows must populate the draft");
  assertEqual(rows[0].to, "12:00", "first row end must be kept");
  assertEqual(rows[1].mode, "Selling", "row mode must be kept");
  assertEqual(card._manualScheduleOriginal, undefined, "removed dirty-tracking field must not reappear");
}

function test_manual_empty_backend_starts_with_no_rows() {
  const { card } = makeCard({ manual: { rows: [] } });
  const rows = card.ensureManualScheduleDraft();
  assertEqual(rows.length, 0, "empty backend must not invent a row");
  assertTrue(card.validateManualScheduleRows(rows).includes("at least one"), "empty draft must ask the user to add a row");
}

function test_manual_validation_rejects_gaps_overlaps_and_boundaries() {
  const { card } = makeCard();
  const cases = [
    [[manualRow({ from: "00:01" })], "must start at 00:00"],
    [[manualRow({ to: "12:00" }), manualRow({ from: "12:00", to: "13:00" })], "must end at 00:00"],
    [[manualRow({ to: "12:00" }), manualRow({ from: "13:00" })], "without gaps"],
    [[manualRow({ to: "13:00" }), manualRow({ from: "12:00" })], "must not overlap"],
    [[manualRow({ to: "10:00" }), manualRow({ from: "10:00", to: "10:00" }), manualRow({ from: "10:00" })], "at least 1 minute"],
  ];
  cases.forEach(([rows, expected]) => {
    const error = card.validateManualScheduleRows(rows);
    assertTrue(error.includes(expected), `validation must report "${expected}", got "${error}"`);
  });
}

function test_manual_validation_accepts_arbitrary_minute_contiguous_rows() {
  const { card } = makeCard();
  const rows = [
    manualRow({ to: "07:15" }),
    manualRow({ from: "07:15", to: "19:45", mode: "Selling", sell_power: 4000 }),
    manualRow({ from: "19:45", mode: "Charging", charge_enabled: true }),
  ];
  assertEqual(card.validateManualScheduleRows(rows), "", "contiguous arbitrary-minute rows must be valid");
}

function test_manual_add_and_remove_rows_keep_the_chain_contiguous() {
  const { card } = makeCard({ manual: { rows: [] } });
  let rows = card.ensureManualScheduleDraft();
  assertEqual(rows.length, 0, "empty backend must start empty");
  card.addManualScheduleRow();
  rows = card.ensureManualScheduleDraft();
  assertEqual(rows.length, 1, "first add must create a full-day row");
  assertEqual([rows[0].from, rows[0].to], ["00:00", "00:00"], "new row must cover the full day");
  card.addManualScheduleRow();
  rows = card.ensureManualScheduleDraft();
  assertEqual(rows.length, 2, "second add must split the full-day row");
  assertEqual([rows[0].to, rows[1].from], ["12:00", "12:00"], "split must keep the boundary contiguous");
  assertEqual(rows[1].to, "00:00", "new last row must end at midnight");
  assertEqual(card.validateManualScheduleRows(rows), "", "split rows must cover the full day");

  card.removeManualScheduleRow(0);
  rows = card.ensureManualScheduleDraft();
  assertEqual(rows.length, 1, "remove must drop the row");
  assertEqual([rows[0].from, rows[0].to], ["00:00", "00:00"], "removing the first row must keep full-day coverage");
}

function test_manual_save_sends_normalized_rows_once() {
  const { card, calls } = makeCard();
  card.ensureManualScheduleDraft()[1].sell_power = 4321;
  card.ensureManualScheduleDraft()[1].battery_charge_enabled = true;
  return card.saveManualSchedule().then((saved) => {
    assertTrue(saved, "save must succeed");
    const saveCalls = serviceCalls(calls, "save_manual_schedule");
    assertEqual(saveCalls.length, 1, "save must call save_manual_schedule once");
    const payload = JSON.parse(saveCalls[0].data.data);
    assertEqual(payload.length, 2, "payload must contain every row");
    assertEqual(payload[1].sell_power, 4321, "payload must contain the edited value");
    assertEqual(payload[1].battery_charge_enabled, true, "payload must contain battery charge");
    assertEqual(payload[0].from, "00:00", "first row must start at 00:00");
    assertEqual(payload[1].to, "00:00", "last row must end at 00:00");
  });
}

function test_manual_rows_and_payload_exclude_removed_fields() {
  const removed = [
    "physical_work_mode", "discharge_current", "charge_current",
    "grid_charge_current", "min_sell_price", "tou_soc",
  ];
  const { card } = makeCard({
    manual: {
      active: false,
      rows: [manualRow({
        physical_work_mode: "Zero Export To CT",
        discharge_current: 120,
        charge_current: 120,
        grid_charge_current: 60,
        min_sell_price: 1.5,
        tou_soc: 99,
      })],
    },
  });
  const rows = card.ensureManualScheduleDraft();
  const payload = card.manualSchedulePayloadRows(rows);
  removed.forEach((field) => {
    assertTrue(!(field in rows[0]), `legacy ${field} must be dropped from the draft`);
    assertTrue(!(field in payload[0]), `${field} must not be sent to the backend`);
  });
  assertEqual(payload[0].sell_power, 0, "Sell power must remain a row field");
  assertEqual(payload[0].charge_enabled, false, "Grid charging must remain a row field");
  assertEqual(payload[0].battery_charge_enabled, false, "Battery charge must remain a row field");
}

function test_manual_tab_hides_removed_controls() {
  const { card } = makeCard();
  card.setManualScheduleEditing(true);
  const html = card.renderManualScheduleTab();
  [
    'data-manual-field="physical_work_mode"',
    'data-manual-field="discharge_current"',
    'data-manual-field="charge_current"',
    'data-manual-field="grid_charge_current"',
    'data-manual-field="min_sell_price"',
    'data-manual-field="tou_soc"',
  ].forEach((marker) => assertTrue(!html.includes(marker), `removed control must be absent: ${marker}`));
  assertTrue(html.includes('data-manual-field="sell_power"'), "Sell power must stay editable");
  assertTrue(html.includes('data-manual-field="charge_enabled"'), "Grid charging must stay editable");
  assertTrue(html.includes('data-manual-field="battery_charge_enabled"'), "Battery charge must stay editable");
}

function test_manual_save_rejects_invalid_rows_before_calling_the_service() {
  const { card, calls } = makeCard();
  card.ensureManualScheduleDraft()[0].to = "11:30";
  return card.saveManualSchedule().then((saved) => {
    assertTrue(!saved, "invalid save must not succeed");
    assertEqual(serviceCalls(calls, "save_manual_schedule").length, 0, "invalid save must not call the service");
    assertTrue(card._manualScheduleError.includes("without gaps"), "invalid save must show the validation error");
  });
}

function test_manual_activate_saves_then_activates_and_applies_response() {
  const activated = {
    active: true,
    rows: [manualRow({ to: "12:00" }), manualRow({ from: "12:00", mode: "Selling", sell_power: 4000 })],
    has_activation_snapshot: true,
    valid: true,
    validation_error: "",
  };
  const { card, calls } = makeCard({ response: (domain, service) => service === "activate_manual_schedule" ? activated : undefined });
  return card.activateManualSchedule().then((ok) => {
    assertTrue(ok, "activation must succeed");
    const order = calls.filter((call) => ["save_manual_schedule", "activate_manual_schedule"].includes(call.service)).map((call) => call.service);
    assertEqual(order, ["save_manual_schedule", "activate_manual_schedule"], "activation must save first, then activate");
    assertTrue(card._manualScheduleActive, "service response must mark the schedule active");
  });
}

function test_manual_deactivate_calls_the_service_and_clears_active_state() {
  const { card, calls } = makeCard({
    response: (domain, service) => service === "deactivate_manual_schedule"
      ? { active: false, rows: [manualRow()], has_activation_snapshot: false, valid: true, validation_error: "" }
      : undefined,
  });
  card.applyManualScheduleState({ active: true, rows: [manualRow()] });
  return card.deactivateManualSchedule().then((ok) => {
    assertTrue(ok, "deactivation must succeed");
    assertEqual(serviceCalls(calls, "deactivate_manual_schedule").length, 1, "deactivate service must be called once");
    assertTrue(!card._manualScheduleActive, "service response must clear active state");
  });
}

function test_manual_empty_backend_auto_loads_tou_rows_once() {
  const touRows = [manualRow({ to: "12:00" }), manualRow({ from: "12:00" })];
  const { card, calls } = makeCard({
    manual: { rows: [], active: false },
    response: (domain, service) => service === "init_manual_schedule_from_tou"
      ? { active: false, rows: touRows, has_activation_snapshot: false, valid: true, validation_error: "" }
      : undefined,
  });
  return card.maybeAutoLoadManualScheduleFromTou().then((loaded) => {
    assertTrue(loaded, "auto-load must succeed");
    return card.maybeAutoLoadManualScheduleFromTou().then((loadedAgain) => {
      assertTrue(!loadedAgain, "empty backend must not call the service twice");
      assertEqual(serviceCalls(calls, "init_manual_schedule_from_tou").length, 1, "TOU service must be called once");
      assertEqual(card.ensureManualScheduleDraft().length, 2, "service response must populate the draft");
    });
  });
}

function test_manual_existing_row_does_not_auto_load_tou_rows() {
  const { card, calls } = makeCard({ manual: { rows: [manualRow()], active: false } });
  return card.maybeAutoLoadManualScheduleFromTou().then((loaded) => {
    assertTrue(!loaded, "a saved row must prevent auto-load");
    assertEqual(serviceCalls(calls, "init_manual_schedule_from_tou").length, 0, "TOU service must not be called when a row exists");
    assertEqual(card.ensureManualScheduleDraft().length, 1, "the existing row must be kept untouched");
  });
}

function test_manual_tou_init_button_and_handler_are_removed_from_the_card() {
  const source = ["deye-energy-card.js","deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(root,"custom_components","deye_energy","www",f),"utf8")).join("\n");
  assertTrue(!source.includes("initManualScheduleFromTou"), "manual init handler must be removed");
  assertTrue(!source.includes("data-manual-init"), "manual init button binding must be removed");
  assertTrue(!source.includes("Initialize from Deye Time Of Use"), "manual init button must be removed");
  assertTrue(source.includes("maybeAutoLoadManualScheduleFromTou"), "empty-state auto-load must remain");
}

function test_manual_tab_renders_rows_controls_and_active_status() {
  const { card } = makeCard();
  const inactive = card.renderManualScheduleTab();
  assertTrue(inactive.includes("Manual schedule — Enable"), "Enable label must be shown");
  assertTrue(inactive.includes('class="tool-btn" data-manual-activate="1"'), "Enable control must use the tool button styling");
  assertTrue(inactive.includes('data-manual-add="1"'), "add row control must be present");
  assertTrue(!inactive.includes('data-manual-init="1"'), "initialize control must be absent");
  assertTrue(!inactive.includes("Initialize from Deye Time Of Use"), "initialize label must be absent");
  assertTrue(inactive.includes('data-manual-save="1"'), "save control must be present");
  assertTrue(!inactive.includes("data-manual-field="), "rows must be read-only by default");
  assertTrue(!inactive.includes("data-manual-edit="), "per-row edit icon must be removed");
  assertTrue(!inactive.includes('data-manual-remove="0"'), "remove icon must be hidden while read-only");
  assertTrue(!inactive.includes('data-manual-drag="0"'), "drag handle must be hidden while read-only");
  assertTrue(inactive.includes('data-manual-edit-all="1"'), "shared edit control must be in the footer");
  assertTrue(inactive.includes(">Edit rows</button>"), "shared edit control must start as Edit rows");
  card.setManualScheduleEditing(true);
  const editing = card.renderManualScheduleTab();
  assertTrue(editing.includes('data-manual-field="from" data-manual-index="1"'), "middle From must be editable");
  assertTrue(editing.includes('data-manual-field="to" data-manual-index="0"'), "middle To must be editable");
  assertTrue(!editing.includes('data-manual-field="from" data-manual-index="0"'), "first From must be fixed");
  assertTrue(!editing.includes('data-manual-field="to" data-manual-index="1"'), "last To must be fixed");
  assertTrue(editing.includes('data-manual-remove="0"'), "remove icon must appear while editing");
  assertTrue(editing.includes('data-manual-drag="0"'), "drag handle must appear while editing");
  assertTrue(editing.includes(">Done editing</button>"), "shared edit control must become Done editing");
  assertTrue(editing.indexOf('data-manual-edit-all="1"') < editing.indexOf('data-manual-save="1"'), "Edit rows must sit next to Save");

  card.applyManualScheduleState({ active: true, rows: [manualRow()] });
  const active = card.renderManualScheduleTab();
  assertTrue(active.includes("Manual schedule — Disable"), "Disable label must be shown");
  assertTrue(active.includes('class="tool-btn active" data-manual-deactivate="1"'), "Disable control must use the active tool button styling");
  assertTrue(active.includes('<div class="schedule-tools">'), "toggle must live in the header tools row");
}

function test_manual_tab_drops_stale_slot_mapping_copy() {
  const { card } = makeCard();
  const html = card.renderManualScheduleTab();
  assertTrue(!html.includes("48 work schedule slots"), "48-slot mapping message must be removed");
  assertTrue(!html.includes("mapped onto the work schedule"), "stale mapping subheading must be removed");
  assertTrue(!html.includes("manual-schedule-status"), "separate status bar must be removed");
}

function test_manual_tab_exposes_fixed_last_midnight_boundary() {
  const { card } = makeCard();
  card.applyManualScheduleState({ active: false, rows: [manualRow(), manualRow({ from: "12:00" })] });
  card.setManualScheduleEditing(true);
  const html = card.renderManualScheduleTab();
  assertTrue(!html.includes('data-manual-field="to" data-manual-index="1"'), "last To must be fixed at 00:00");
  assertTrue(html.includes('data-manual-field="to" data-manual-index="0"'), "middle To must be editable");
}

function test_manual_tab_shares_control_button_without_settings_gear() {
  const { card } = makeCard();
  const html = card.renderManualScheduleTab();
  assertTrue(html.includes('data-control-toggle="1"'), "Deye control button must be available from Manual schedule");
  assertTrue(html.includes("Deye control — "), "Deye control button must keep the same label");
  assertTrue(html.includes('class="tool-btn '), "Deye control button must use tool button styling");
  assertTrue(!html.includes("data-open-settings"), "Settings gear must be removed from Manual schedule");
  assertTrue(!html.includes("gear-btn"), "Gear button styling must be removed from Manual schedule");
}

function test_manual_tab_uses_schedule_table_styling() {
  const { card } = makeCard();
  const html = card.renderManualScheduleTab();
  assertTrue(html.includes('<div class="schedule-table-card">'), "manual rows must use the schedule table card");
  assertTrue(html.includes('<table class="schedule-table manual-schedule-table">'), "manual rows must use the schedule table styling");
  assertTrue(html.includes('<thead><tr><th class="time-col">From</th><th class="time-col">To</th><th>Mode</th><th>Sell power</th><th>Grid charging</th><th>Battery charge</th><th>Stop selling at SOC</th><th>Active</th><th>Action</th></tr></thead>'), "manual table headers must describe the manual fields");
  assertTrue(html.indexOf('<td data-label="Active">') < html.indexOf('<td data-label="Action">'), "Active must sit immediately before the Action icons");
  assertTrue(!html.includes('data-manual-edit="'), "per-row edit icon must be gone from the Action column");
  assertTrue(!html.includes('data-manual-remove="'), "remove icon must not be present while read-only");
  assertTrue(!html.includes('class="manual-row"'), "old manual row cards must be gone");
}

function test_manual_editing_lifecycle_clears_only_on_save() {
  const { card } = makeCard();
  card.setManualScheduleEditing(true);
  let html = card.renderManualScheduleTab();
  assertTrue(html.includes('data-manual-field="mode" data-manual-index="0"'), "all rows must become editable");
  assertTrue(html.includes('data-manual-field="mode" data-manual-index="1"'), "all rows must become editable");
  card.addManualScheduleRow();
  html = card.renderManualScheduleTab();
  assertTrue(html.includes('data-manual-field="mode" data-manual-index="2"'), "new rows must stay editable while global edit is active");
  return card.activateManualSchedule().then((ok) => {
    assertTrue(ok, "activate must succeed");
    assertTrue(card.renderManualScheduleTab().includes('data-manual-field="mode"'), "activate must not clear edit mode");
    return card.saveManualSchedule();
  }).then((ok) => {
    assertTrue(ok, "save must succeed");
    html = card.renderManualScheduleTab();
    assertTrue(!html.includes("data-manual-field="), "save must clear edit mode for every row");
    assertTrue(!html.includes('data-manual-remove="'), "save must hide row delete buttons");
    assertTrue(!html.includes('data-manual-drag="'), "save must hide row drag handles");
  });
}

function test_manual_row_reorder_keeps_each_row_duration() {
  const { card } = makeCard();
  card.applyManualScheduleState({
    active: false,
    rows: [
      manualRow({ to: "06:00", mode: "Normal Operation" }),
      manualRow({ from: "06:00", to: "09:00", mode: "Selling" }),
      manualRow({ from: "09:00", mode: "Charging" }),
    ],
  });
  card.moveManualScheduleRow(2, 0);
  const rows = card.ensureManualScheduleDraft();
  assertEqual(rows.map((row) => row.mode), ["Charging", "Normal Operation", "Selling"], "reordered rows must keep their settings");
  assertEqual(rows.map((row) => row.from), ["00:00", "15:00", "21:00"], "reordered From times must follow the moved row durations");
  assertEqual(rows.map((row) => row.to), ["15:00", "21:00", "00:00"], "reordered To times must stay contiguous and end at midnight");
  assertEqual(card.validateManualScheduleRows(rows), "", "reordered rows must remain valid");
}

function test_manual_remove_asks_for_confirmation() {
  const { card } = makeCard();
  const originalConfirm = window.confirm;
  let message = "";
  let accept = false;
  window.confirm = (text) => { message = text; return accept; };
  let removeHandler = null;
  let editAllHandler = null;
  card.querySelectorAll = (selector) => {
    if (selector === "[data-manual-remove]") return [{ dataset: { manualRemove: "0" }, addEventListener: (_type, fn) => { removeHandler = fn; } }];
    if (selector === "[data-manual-edit-all]") return [{ dataset: {}, addEventListener: (_type, fn) => { editAllHandler = fn; } }];
    return [];
  };
  try {
    card.bindDashboardControls(card.ensureManualScheduleDraft());
    assertTrue(typeof removeHandler === "function", "remove icon must be bound");
    assertTrue(typeof editAllHandler === "function", "shared edit control must be bound");

    editAllHandler();
    assertTrue(card._manualScheduleEditingAll, "shared edit control must turn editing on");
    assertTrue(card._manualScheduleEditing.has(1), "all rows must be editable after the shared toggle");
    card.removeManualScheduleRow(0);
    assertTrue(card._manualScheduleEditing.has(0), "editing index must shift down after a row is removed");
    card.applyManualScheduleState({ active: false, rows: [manualRow({ to: "12:00" }), manualRow({ from: "12:00" })] });
    card.clearManualScheduleRowEdits();

    removeHandler();
    assertEqual(card.ensureManualScheduleDraft().length, 2, "cancelling confirmation must keep the row");
    assertTrue(message.includes("row 1"), "confirmation must name the row being removed");
    accept = true;
    removeHandler();
    assertEqual(card.ensureManualScheduleDraft().length, 1, "accepting confirmation must remove the row");
  } finally {
    window.confirm = originalConfirm;
  }
}

function test_schedule_tabs_default_to_manual_and_switch_between_all_three() {
  const { card } = makeCard();
  const touPanel = "<div>tou panel</div>";
  const systemPanel = "<div>system panel</div>";
  assertEqual(card._scheduleTab, "manual", "Manual schedule must be the default page tab");
  const manual = card.renderScheduleTabs("<div>manual panel</div>", touPanel, systemPanel);
  const tabOrder = ['data-schedule-tab="manual"', 'data-schedule-tab="tou"', 'data-schedule-tab="system"'].map((marker) => manual.indexOf(marker));
  assertTrue(tabOrder.every((position) => position >= 0), "All three Schedule tabs must be present");
  assertTrue(tabOrder.every((position, index) => index === 0 || tabOrder[index - 1] < position), "Tabs must be ordered Manual, TOU, System");
  assertTrue(!manual.includes('data-schedule-tab="work"'), "Work schedule tab must be removed");
  assertTrue(manual.includes('class="active" data-schedule-tab="manual"'), "Manual tab must be active by default");
  assertTrue(manual.includes('role="tablist"'), "Schedule controls must be a tablist");
  assertTrue(manual.includes('role="tab"'), "Schedule controls must be tabs");
  assertTrue(manual.includes('aria-selected="true"'), "Active schedule tab must be aria-selected");
  assertTrue(manual.includes('role="tabpanel"'), "Schedule panels must be tabpanels");
  assertTrue(manual.includes('data-schedule-panel="manual"'), "Manual panel must be present");
  assertTrue(manual.includes('data-schedule-panel="tou" hidden'), "TOU panel must be hidden by default");
  assertTrue(manual.includes('data-schedule-panel="system" hidden'), "System panel must be hidden by default");
  assertTrue(manual.includes("system panel"), "System panel must be rendered");
  assertTrue(!manual.includes('data-schedule-tab="tariff"'), "Tariff tab must be removed");
  assertEqual((manual.match(/class="active"/g) || []).length, 1, "Exactly one tab must be active");

  for (const tab of ["tou", "system"]) {
    card._scheduleTab = tab;
    const html = card.renderScheduleTabs("<div>manual panel</div>", touPanel, systemPanel);
    assertTrue(html.includes(`class="active" data-schedule-tab="${tab}"`), `${tab} tab must become active`);
    assertTrue(html.includes(`data-schedule-panel="${tab}"`) && !html.includes(`data-schedule-panel="${tab}" hidden`), `${tab} panel must be visible when active`);
    assertTrue(html.includes('data-schedule-panel="manual" hidden'), `Manual panel must be hidden on ${tab}`);
    assertEqual((html.match(/class="active"/g) || []).length, 1, `Exactly one tab must stay active on ${tab}`);
  }
}

function test_schedule_tabs_show_active_source_banner() {
  const { card } = makeCard();
  assertTrue(!card.renderManualScheduleTab().includes("data-schedule-source-banner"), "No source banner while manual schedule is inactive");
  assertTrue(!card.renderScheduleTabs("<div>manual panel</div>").includes("data-schedule-source-banner"), "Schedule shell must not show the banner above other tabs");

  card.applyManualScheduleState({ active: true, rows: [] });
  assertTrue(!card.renderScheduleTabs("<div>manual panel</div>").includes("data-schedule-source-banner"), "Schedule shell must not show the banner above other tabs while active");
  assertTrue(card.renderManualScheduleTab().includes("data-schedule-source-banner"), "Source banner must appear only in the Manual schedule tab while active");
}

function test_manual_tab_uses_the_schedule_page_styling() {
  const { card } = makeCard();
  const html = card.renderManualScheduleTab();
  assertTrue(html.includes('class="schedule-head manual-panel-head"'), "Manual tab must use the page schedule head");
  assertTrue(html.includes("<h2>Manual schedule</h2>"), "Manual tab must have a page-style title");
  assertTrue(html.includes('<div class="schedule-tools">'), "Toggle must be in the page header tools row");
  assertTrue(html.includes('class="foot-actions manual-save-actions"'), "Save action must use page footer styling");
  assertTrue(html.includes('class="primary" data-manual-save="1"'), "Save action must be the primary page button");
  assertTrue(!html.includes('class="dialog-actions"'), "Manual tab must not use dialog-only styling");
}

function test_schedule_panels_are_removed_from_the_settings_overlay() {
  const source = ["deye-energy-card.js","deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(root,"custom_components","deye_energy","www",f),"utf8")).join("\n");
  assertTrue(!source.includes('tabButton("manual"'), "Manual schedule must not be a settings nav item");
  assertTrue(!source.includes('else if (tab === "manual")'), "Manual schedule must not be a settings dialog branch");
  for (const removed of [
    'data-open-settings', 'data-settings-tab', '_settingsTab', 'settings-dialog',
    'gear-btn', 'gear:', 'dialog-host', 'renderDialog', 'renderDialogOnly',
    'bindDialogControls', 'closeDialog', '_dialog', 'data-close-dialog',
  ]) {
    assertTrue(!source.includes(removed), `Obsolete settings overlay code must be removed: ${removed}`);
  }
  assertTrue(!source.includes('scheduleTabButton("tariff"'), "Tariff tab must be removed");
  assertTrue(source.includes('scheduleTabButton("system", "System and diagnostics")'), "System must render as a Schedule tab");
  assertTrue(source.includes("renderScheduleTabs(") && source.includes("renderManualScheduleTab(") && source.includes("renderTouSettingsContent(") && source.includes("renderDiagnostics("), "Manual, TOU and System must render as page tabs");
}

function test_page_schedule_controls_are_bound_in_the_dashboard_binder() {
  const source = ["deye-energy-card.js","deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(root,"custom_components","deye_energy","www",f),"utf8")).join("\n");
  const dashboard = methodBody(source, "bindDashboardControls() {") || methodBody(source, "bindDashboardControls(slots) {");
  assertTrue(dashboard.length > 0, "dashboard bind method must be present");
  assertTrue(!source.includes("bindDialogControls"), "dialog binder must be removed");
  assertTrue(!source.includes("renderDialogOnly"), "dialog-only renderer must be removed");
  for (const selector of [
    "[data-schedule-tab]", "[data-manual-field]", "[data-manual-add]",
    "[data-manual-edit-all]", "[data-manual-drag]", "[data-manual-remove]", "[data-manual-save]",
    "[data-manual-activate]", "[data-manual-deactivate]",
    "[data-mapping-field]", "[data-refresh-mapping]", "[data-edit-mapping]",
    "[data-cancel-mapping]", "[data-save-mapping]",
    "[data-save-power-flow-signs]",
    "[data-export-config]", "[data-create-backup]", "[data-restore-backup]",
    "[data-restore-defaults]", "[data-import-config-open]", "[data-import-config]",
  ]) {
    assertTrue(dashboard.includes(selector), `${selector} must be bound on the page`);
  }
  assertTrue(dashboard.includes('["manual", "tou", "system"]'), "schedule tab handler must accept all three Schedule tabs");
  assertTrue(dashboard.includes("[data-control-toggle]") || dashboard.includes("data-control-toggle"), "shared Deye control button must be bound on the page");
  assertTrue(dashboard.includes("toggleControl"), "shared Deye control must keep its handler");
  assertTrue(!source.includes("data-open-settings"), "settings gear handler must be removed");
  assertTrue(!source.includes("data-manual-init"), "obsolete manual init binding must not exist");
}

function test_tou_page_tab_is_bound_on_the_dashboard() {
  const source = ["deye-energy-card.js","deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(root,"custom_components","deye_energy","www",f),"utf8")).join("\n");
  const dashboard = methodBody(source, "bindDashboardControls() {") || methodBody(source, "bindDashboardControls(slots) {");
  assertTrue(dashboard.includes("schedule-tab") || dashboard.includes('"tou"'), "schedule tab handler must accept the TOU tab");
  assertTrue(dashboard.includes("refreshMappingFromInverter") || dashboard.includes("renderTouSettingsContent"), "opening TOU must refresh the inverter values");
  assertTrue(!source.includes('data-open-settings="tou"'), "TOU footer shortcut must be removed");
  assertTrue(!source.includes('tabButton("tou"'), "TOU must not be a settings overlay nav item");
  assertTrue(!source.includes('tab === "tou"'), "TOU must not be a settings dialog branch");
  assertTrue(!source.includes("bindDialogControls"), "dialog binder must be removed");
}

function test_manual_activation_is_independent_of_deye_control() {
  const { card, calls } = makeCard();
  card._hass.states["sensor.deye_energy_manager_status"] = {
    state: "ok",
    attributes: { control: { entity_id: "switch.deye_energy_control", enabled: true, status: "Active" } },
  };
  const html = card.renderManualScheduleTab();
  assertTrue(!html.includes('data-manual-activate="1" disabled'), "Activate must not be disabled while Deye control is Active");
  return card.activateManualSchedule().then((ok) => {
    assertTrue(ok, "activation must be allowed while Deye control is Active");
    assertEqual(serviceCalls(calls, "activate_manual_schedule").length, 1, "activation service must be called while Deye control is Active");
  });
}

function test_deye_control_toggle_is_independent_of_manual_schedule() {
  const { card, calls } = makeCard();
  card._hass.states["sensor.deye_energy_manager_status"] = {
    state: "ok",
    attributes: { control: { entity_id: "switch.deye_energy_control", enabled: false, status: "Disabled" } },
  };
  card._hass.states["switch.deye_energy_control"] = { state: "off", attributes: {} };
  const button = { textContent: "", disabled: false, classList: { toggle: () => {} } };
  card.querySelectorAll = (selector) => (selector === "[data-control-toggle]" ? [button] : []);
  card.querySelector = () => null;
  card.applyManualScheduleState({ active: true, rows: [manualRow()] });
  card.updateControlUi();
  assertTrue(!button.disabled, "Deye control toggle must remain available while manual schedule is active");
  return card.toggleControl().then((ok) => {
    assertTrue(ok, "Deye control must toggle while manual schedule is active");
    assertEqual(calls.filter((call) => call.domain === "switch").length, 1, "switch service call must be made while manual schedule is active");
  });
}

function test_work_schedule_ui_is_removed_from_the_card() {
  const source = ["deye-energy-card.js","deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(root,"custom_components","deye_energy","www",f),"utf8")).join("\n");
  assertTrue(!source.includes('data-work-schedule-toggle="1"'), "work schedule toggle must be removed");
  assertTrue(!source.includes("Work schedule —"), "work toggle label must be removed");
  assertTrue(!source.includes("toggleWorkSchedule"), "work schedule toggle method must be removed");
  const dashboard = methodBody(source, "bindDashboardControls(slots) {");
  assertTrue(!dashboard.includes("[data-work-schedule-toggle]"), "work toggle binding must be removed");
}

function test_work_schedule_source_switching_is_removed() {
  const source = ["deye-energy-card.js","deye-energy-main-card.js","deye-energy-inverter-config-card.js","deye-energy-trigger-logs-card.js","deye-energy-graphs-card.js","deye-energy-power-flow-card.js"].map(f=>fs.readFileSync(path.join(root,"custom_components","deye_energy","www",f),"utf8")).join("\n");
  assertTrue(!source.includes("async toggleWorkSchedule"), "work schedule source switching must be removed");
  assertTrue(!source.includes('schedule_source === "work"'), "work schedule source branch must be removed");
  assertTrue(source.includes('data-manual-activate="1"'), "manual Enable control must remain");
  assertTrue(source.includes('data-manual-deactivate="1"'), "manual Disable control must remain");
}

function withFixedDate(iso, fn) {
  const RealDate = Date;
  global.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [iso])); }
  };
  try { return fn(); } finally { global.Date = RealDate; }
}

function test_manual_current_row_index_follows_the_local_clock() {
  const { card } = makeCard();
  card._hass.config = { time_zone: "UTC" };
  const rows = [
    manualRow({ to: "12:00" }),
    manualRow({ from: "12:00", mode: "Selling", sell_power: 4000 }),
  ];
  const at = (iso) => card.manualScheduleCurrentRowIndex(rows, new Date(iso));
  assertEqual(at("2026-11-19T00:00:00Z"), 0, "midnight must select the first row");
  assertEqual(at("2026-11-19T06:30:00Z"), 0, "a time inside the first window must select row 0");
  assertEqual(at("2026-11-19T11:59:00Z"), 0, "the minute before the boundary must stay on row 0");
  assertEqual(at("2026-11-19T12:00:00Z"), 1, "the boundary must select only the second row");
  assertEqual(at("2026-11-19T23:59:00Z"), 1, "late evening must select the final row");

  const three = [
    manualRow({ to: "07:15" }),
    manualRow({ from: "07:15", to: "19:45" }),
    manualRow({ from: "19:45" }),
  ];
  assertEqual(card.manualScheduleCurrentRowIndex(three, new Date("2026-11-19T19:44:00Z")), 1, "arbitrary-minute rows must use their own boundaries");
  assertEqual(card.manualScheduleCurrentRowIndex(three, new Date("2026-11-19T19:45:00Z")), 2, "the next row must take over at its exact start");

  card._hass.config = { time_zone: "Asia/Tokyo" };
  assertEqual(at("2026-11-19T03:00:00Z"), 1, "selection must use the Home Assistant time zone");
  assertEqual(card.manualScheduleCurrentRowIndex([], new Date("2026-11-19T06:30:00Z")), -1, "no rows must select nothing");
}

function test_manual_tab_glows_only_the_row_covering_now() {
  const { card } = makeCard();
  card._hass.config = { time_zone: "UTC" };
  withFixedDate("2026-11-19T06:30:00Z", () => {
    const html = card.renderManualScheduleTab();
    const rendered = [...html.matchAll(/<tr class="([^"]*)" data-manual-row="(\d+)"/g)];
    assertEqual(rendered.length, 2, "both manual rows must render");
    const glowing = rendered.filter((match) => match[1].split(" ").includes("time-current"));
    assertEqual(glowing.length, 1, "exactly one row must carry the glow");
    assertEqual(Number(glowing[0][2]), 0, "the row covering the current time must glow");
    assertTrue(!rendered[1][1].includes("time-current"), "other rows must not glow");
  });
}

function test_manual_glow_follows_time_on_live_updates() {
  const { card } = makeCard();
  card._hass.config = { time_zone: "UTC" };
  card._isRendered = true;
  card.setText = () => {};
  const makeRow = (index) => {
    const row = { applied: null };
    row.getAttribute = (name) => (name === "data-manual-row" ? String(index) : null);
    row.classList = { toggle: (name, on) => { if (name === "time-current") row.applied = on; } };
    return row;
  };
  const rows = [makeRow(0), makeRow(1)];
  card.querySelectorAll = (selector) => (selector === "[data-manual-row]" ? rows : []);
  let iso = "2026-11-19T06:30:00Z";
  const RealDate = Date;
  global.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [iso])); }
  };
  try {
    card.updateDynamicValues();
    assertEqual(rows.map((row) => row.applied), [true, false], "the live glow must follow the first window");
    iso = "2026-11-19T12:30:00Z";
    card.updateDynamicValues();
    assertEqual(rows.map((row) => row.applied), [false, true], "the live glow must move at the next boundary");
  } finally {
    global.Date = RealDate;
  }
}

function test_manual_schedule_edit_layout_uses_fixed_columns() {
  const source = fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", "deye-energy-main-card.js"), "utf8");
  assertTrue(source.includes(".manual-schedule-table{min-width:1000px;table-layout:fixed}"), "manual schedule must use fixed columns");
  assertTrue(source.includes(".manual-schedule-table col.col-time{width:92px}"), "manual schedule time column must have a fixed width");
  assertTrue(source.includes(".manual-schedule-table tr.editing{height:38px"), "editing rows must reserve enough height");
  assertTrue(source.includes("height:28px;font:inherit"), "manual schedule controls must share a consistent height");
  assertTrue(!/\.manual-schedule-table input,\.manual-schedule-table select\{[^}]*min-width:90px/.test(source), "stale overflowing control width must remain removed");
}

function test_manual_mobile_table_uses_stacked_cards_and_touch_controls() {
  const source = fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", "deye-energy-main-card.js"), "utf8");
  for (const marker of [
    ".schedule-table.manual-schedule-table,.schedule-table.mapping-table{display:block;width:100%;min-width:0;table-layout:auto}",
    "content:attr(data-label)",
    "grid-template-columns:repeat(2,minmax(0,1fr))",
    ".schedule-table.manual-schedule-table input,.schedule-table.manual-schedule-table select,.schedule-table.mapping-table input,.schedule-table.mapping-table select{display:block;width:100%;min-width:0;min-height:44px;height:auto;font:inherit;font-size:16px",
    ".manual-action-cell .mobile-reorder{display:none}",
    ".manual-action-cell .drag-handle{display:none}",
    ".manual-action-cell .mobile-reorder{display:inline-flex;width:44px;min-height:44px;padding:0}",
    '.schedule-table.manual-schedule-table tr:not(.editing) td[data-label="Action"]{display:none}',
  ]) {
    assertTrue(source.includes(marker), `mobile schedule CSS must include ${marker}`);
  }

  const { card } = makeCard();
  const inactive = card.renderManualScheduleTab();
  assertTrue(!inactive.includes("data-manual-move="), "mobile move buttons must stay hidden while read-only");
  card.setManualScheduleEditing(true);
  const html = card.renderManualScheduleTab();
  assertTrue(html.includes('aria-label="Row 1 From"') || html.includes('aria-label="Row 1 Mode"'), "manual controls must carry row labels for accessibility");
  assertTrue(html.includes('aria-label="Row 1 Mode"') && html.includes('aria-label="Row 2 Active"'), "manual selects and checkbox must be labelled by row and field");
  const rows = [...html.matchAll(/<tr class="([^"]*)" data-manual-row="(\d+)">([\s\S]*?)<\/tr>/g)];
  assertEqual(rows.length, 2, "both manual rows must render");
  const moveTag = (rowHtml, direction) => (rowHtml.match(new RegExp(`<button[^>]*data-manual-move="${direction}"[^>]*>`)) || [""])[0];
  const firstUp = moveTag(rows[0][3], "up");
  const firstDown = moveTag(rows[0][3], "down");
  const lastUp = moveTag(rows[1][3], "up");
  const lastDown = moveTag(rows[1][3], "down");
  assertTrue(firstUp.includes('data-manual-index="0"') && firstUp.includes("disabled"), "first row move-up must be present and disabled");
  assertTrue(firstDown.includes('aria-label="Move row 1 down"') && !firstDown.includes("disabled"), "first row move-down must be enabled");
  assertTrue(lastUp.includes('aria-label="Move row 2 up"') && !lastUp.includes("disabled"), "last row move-up must be enabled");
  assertTrue(lastDown.includes('data-manual-index="1"') && lastDown.includes("disabled"), "last row move-down must be present and disabled");
}

function test_manual_mobile_move_buttons_reorder_and_render() {
  const { card } = makeCard();
  card.applyManualScheduleState({
    active: false,
    rows: [
      manualRow({ to: "06:00", mode: "Normal Operation" }),
      manualRow({ from: "06:00", to: "09:00", mode: "Selling", sell_power: 4000 }),
      manualRow({ from: "09:00", mode: "Charging" }),
    ],
  });
  card.setManualScheduleEditing(true);
  let moveHandler = null;
  card.querySelectorAll = (selector) => {
    if (selector === "[data-manual-move]") {
      return [{
        dataset: { manualMove: "down", manualIndex: "0" },
        addEventListener: (type, fn) => { if (type === "click") moveHandler = fn; },
      }];
    }
    return [];
  };
  let renders = 0;
  card.render = () => { renders += 1; };
  card.bindDashboardControls();
  assertTrue(typeof moveHandler === "function", "mobile move control must be bound");
  moveHandler();
  const rows = card.ensureManualScheduleDraft();
  assertEqual(rows.map((row) => row.mode), ["Selling", "Normal Operation", "Charging"], "moving a row down must reorder it while keeping settings");
  assertEqual(rows.map((row) => row.from), ["00:00", "03:00", "09:00"], "mobile reorder must preserve durations and contiguous starts");
  assertEqual(rows.map((row) => row.to), ["03:00", "09:00", "00:00"], "mobile reorder must keep the day contiguous to midnight");
  assertEqual(renders, 1, "mobile reorder must re-render the schedule");
}

function test_both_card_copies_remain_identical() {
  assertTrue(fs.readFileSync(componentCard).equals(fs.readFileSync(rootCard)), "both card copies must remain identical");
}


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

function test_manual_schedule_copy_does_not_reference_tou() {
  const { card } = makeCard();
  card.applyManualScheduleState({ active: true, rows: [manualRow()] });
  const panel = card.renderManualScheduleTab();
  assertTrue(!/TOU|Time Of Use/i.test(panel), "manual schedule panel must not mention TOU");
  const tabs = card.renderScheduleTabs(panel);
  const banner = tabs.match(/<div class="good schedule-source-banner"[^>]*>([\s\S]*?)<\/div>/);
  assertTrue(Boolean(banner), "active source banner must render");
  assertTrue(!/TOU|Time Of Use/i.test(banner[1]), "active source banner must not mention TOU");
}

function test_manual_save_messages_do_not_reference_tou() {
  const source = fs.readFileSync(
    path.join(root, "custom_components", "deye_energy", "www", "deye-energy-main-card.js"),
    "utf8",
  );
  const block = [
    methodBody(source, "async runManualScheduleService("),
    methodBody(source, "async saveManualSchedule("),
    methodBody(source, "async activateManualSchedule("),
    methodBody(source, "async deactivateManualSchedule("),
  ].join("\n");
  assertTrue(block.length > 0, "manual schedule service methods must be found");
  assertTrue(!/TOU|Time Of Use/i.test(block), "manual schedule service messages must not mention TOU");
}

function test_manual_save_without_service_response_keeps_the_saved_rows() {
  const { card } = makeCard({ response: () => undefined });
  card._isRendered = true;
  card.ensureManualScheduleDraft()[1].sell_power = 4321;
  return card.saveManualSchedule().then((saved) => {
    assertTrue(saved, "save must succeed");
    assertEqual(card.ensureManualScheduleDraft()[1].sell_power, 4321, "saved rows must not revert to the previous backend snapshot");
  });
}

function test_manual_save_queues_a_backend_refresh() {
  const { card } = makeCard({ response: () => undefined });
  card._isRendered = true;
  return card.saveManualSchedule().then((saved) => {
    assertTrue(saved, "save must succeed");
    assertTrue(card._manualScheduleRefreshPending, "save must queue a refresh from the backend");
  });
}

function test_manual_backend_refresh_updates_the_page_after_save() {
  const { card } = makeCard();
  card._isRendered = true;
  card._manualScheduleSignature = card.manualScheduleSignature();
  let renders = 0;
  card.render = () => { renders += 1; };
  card._hass.states["sensor.deye_energy_dashboard_state"].attributes.manual_schedule = {
    schema_version: 1,
    active: true,
    rows: [manualRow({ to: "06:00", sell_power: 1234 }), manualRow({ from: "06:00" })],
    has_activation_snapshot: true,
    valid: true,
    validation_error: "",
  };
  assertTrue(card.syncManualScheduleFromBackend(), "a backend change must refresh the page");
  assertEqual(renders, 1, "the page must re-render once");
  assertTrue(card._manualScheduleActive, "active state must follow the backend");
  assertEqual(card.ensureManualScheduleDraft()[0].sell_power, 1234, "rows must follow the backend");
}

function test_manual_backend_refresh_keeps_unsaved_edits() {
  const { card } = makeCard();
  card._isRendered = true;
  card._manualScheduleSignature = card.manualScheduleSignature();
  card._manualScheduleEditingAll = true;
  card.ensureManualScheduleDraft()[0].sell_power = 9999;
  let renders = 0;
  card.render = () => { renders += 1; };
  card._hass.states["sensor.deye_energy_dashboard_state"].attributes.manual_schedule = {
    active: true,
    rows: [manualRow({ sell_power: 1234 }), manualRow({ from: "12:00" })],
  };
  assertTrue(card.syncManualScheduleFromBackend(), "the page must still re-render");
  assertEqual(renders, 1, "the page must re-render once");
  assertEqual(card.ensureManualScheduleDraft()[0].sell_power, 9999, "unsaved edits must survive a background refresh");
}

const tests = [

  test_manual_backend_state_populates_draft,
  test_manual_empty_backend_starts_with_no_rows,
  test_manual_validation_rejects_gaps_overlaps_and_boundaries,
  test_manual_validation_accepts_arbitrary_minute_contiguous_rows,
  test_manual_add_and_remove_rows_keep_the_chain_contiguous,
  test_manual_save_sends_normalized_rows_once,
  test_manual_rows_and_payload_exclude_removed_fields,
  test_manual_tab_hides_removed_controls,
  test_manual_save_rejects_invalid_rows_before_calling_the_service,
  test_manual_activate_saves_then_activates_and_applies_response,
  test_manual_deactivate_calls_the_service_and_clears_active_state,
  test_manual_empty_backend_auto_loads_tou_rows_once,
  test_manual_existing_row_does_not_auto_load_tou_rows,
  test_manual_tou_init_button_and_handler_are_removed_from_the_card,
  test_manual_tab_renders_rows_controls_and_active_status,
  test_manual_tab_drops_stale_slot_mapping_copy,
  test_manual_tab_exposes_fixed_last_midnight_boundary,
  test_manual_tab_shares_control_button_without_settings_gear,
  test_manual_tab_uses_schedule_table_styling,
  test_manual_editing_lifecycle_clears_only_on_save,
  test_manual_row_reorder_keeps_each_row_duration,
  test_manual_remove_asks_for_confirmation,
  test_schedule_tabs_default_to_manual_and_switch_between_all_three,
  test_schedule_tabs_show_active_source_banner,
  test_manual_tab_uses_the_schedule_page_styling,
  test_schedule_panels_are_removed_from_the_settings_overlay,
  test_page_schedule_controls_are_bound_in_the_dashboard_binder,
  test_tou_page_tab_is_bound_on_the_dashboard,
  test_manual_activation_is_independent_of_deye_control,
  test_deye_control_toggle_is_independent_of_manual_schedule,
  test_work_schedule_ui_is_removed_from_the_card,
  test_work_schedule_source_switching_is_removed,
  test_manual_current_row_index_follows_the_local_clock,
  test_manual_tab_glows_only_the_row_covering_now,
  test_manual_glow_follows_time_on_live_updates,
  test_manual_schedule_edit_layout_uses_fixed_columns,
  test_manual_mobile_table_uses_stacked_cards_and_touch_controls,
  test_manual_mobile_move_buttons_reorder_and_render,
  test_manual_schedule_copy_does_not_reference_tou,
  test_manual_save_messages_do_not_reference_tou,
  test_manual_save_without_service_response_keeps_the_saved_rows,
  test_manual_save_queues_a_backend_refresh,
  test_manual_backend_refresh_updates_the_page_after_save,
  test_manual_backend_refresh_keeps_unsaved_edits,
  test_both_card_copies_remain_identical,
];

(async () => {
  for (const test of tests) {
    try { await test(); } catch (error) {
      failures += 1;
      console.error(`FAIL: ${test.name}\n  ${error?.stack || error}`);
    }
  }
  if (failures) process.exit(1);
  console.log(`All manual schedule tests passed (${tests.length})`);
})();