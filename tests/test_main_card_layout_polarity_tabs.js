const fs = require("fs");
const path = require("path");

global.window = {
  setTimeout: (fn, ms) => (ms >= 1000 ? 1 : setTimeout(fn, ms)),
  clearTimeout: (id) => { if (id && id !== 1) clearTimeout(id); },
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  innerWidth: 1400,
};
global.requestAnimationFrame = global.window.requestAnimationFrame;
global.cancelAnimationFrame = global.window.cancelAnimationFrame;
global.document = { scrollingElement: {}, documentElement: {}, body: {} };
class HTMLElement {
  querySelectorAll() { return []; }
  querySelector() { return null; }
  addEventListener() {}
  getBoundingClientRect() { return { width: 1400 }; }
}
global.HTMLElement = HTMLElement;
global.customElements = { define: () => {} };

const cardPath = path.join(
  __dirname,
  "..",
  "custom_components",
  "deye_energy",
  "www",
  "deye-energy-main-card.js"
);

function loadDeyeCardClass(className) {
  let source = fs.readFileSync(cardPath, "utf8");
  source = source.replace(/^\/\/ Resource revision:.*$/m, "");
  source = source.replace(/^export class /m, "class ");
  return source;
}

eval(loadDeyeCardClass("DeyeEnergyCard") + "\nglobal.DeyeEnergyCard = DeyeEnergyCard;");

let failures = 0;
function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    failures += 1;
    console.error(`FAIL: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
function assertTrue(value, message) {
  if (!value) {
    failures += 1;
    console.error(`FAIL: ${message}`);
  }
}

function hassWith(signs) {
  return {
    states: {
      "sensor.deye_energy_dashboard_state": {
        state: "ok",
        attributes: {
          power_flow_signs: signs || {},
          manual_schedule: [],
          tou_diagnostics: {},
        },
      },
    },
    services: {
      select: { select_option: true },
      deye_energy: {
        save_power_flow_signs: true,
        init_manual_schedule_from_tou: true,
      },
    },
    callService: async () => {},
  };
}

function makeCard(config, hass) {
  const card = new DeyeEnergyCard();
  card.setConfig(config || {});
  card._hass = hass || hassWith({});
  card._isRendered = true;
  card._scheduleEntityIds = ["sensor.deye_energy_dashboard_state"];
  card._lastScheduleSignature = "sensor.deye_energy_dashboard_state:ok";
  card.captureScrollPositions = () => {};
  card.restoreScrollPositions = () => {};
  card.updateSaveIndicator = () => {};
  card.updateDynamicValues = () => {};
  card.resetMappingEditor = () => {};
  card.refreshMappingFromInverter = () => {};
  return card;
}

// Tab buttons rendered with the active roving tabindex and hidden panels.
function renderedTabs(card, html) {
  const buttons = [...html.matchAll(/<button[^>]*data-schedule-tab="([^"]+)"[^>]*>/g)];
  return buttons.map((m) => ({ tab: m[1], attrs: m[0] }));
}

// Fake tab element that records listeners the way bindDashboardControls attaches them.
function makeTabElement(tab) {
  const el = { dataset: { scheduleTab: tab }, handlers: {}, clicked: 0, focused: 0 };
  el.addEventListener = (type, fn) => {
    (el.handlers[type] = el.handlers[type] || []).push(fn);
  };
  el.click = () => {
    el.clicked += 1;
    (el.handlers.click || []).forEach((fn) => fn({ preventDefault() {} }));
  };
  el.focus = () => { el.focused += 1; };
  return el;
}

(async () => {
  // --- Layout: section option drives single-mode schedule visibility ---
  {
    const card = makeCard({ layout: { layout_mode: "single", section: "schedule" } });
    const layout = card.layoutConfig();
    assertEqual(layout.layout_mode, "single", "layout_mode preserved");
    assertEqual(layout.section, "schedule", "section preserved when valid");

    const card2 = makeCard({ layout: { layout_mode: "single", section: "bogus" } });
    assertEqual(card2.layoutConfig().section, null, "invalid section falls back to null");

    const card3 = makeCard({});
    assertEqual(card3.layoutConfig().section, null, "section defaults to null");
    assertEqual(card3.layoutConfig().sections.schedule, true, "sections.schedule defaults to true");
  }

  // --- Layout: multi-column mode hides the schedule unless enabled ---
  {
    const card = makeCard({ layout: { layout_mode: "grid", grid_columns: 2 } });
    card.renderV073();
    assertTrue(card.innerHTML.includes("schedule-shell") && card.innerHTML.includes("Manual schedule"), "grid mode renders schedule by default");

    const card2 = makeCard({ layout: { layout_mode: "grid", grid_columns: 2, sections: { schedule: false } } });
    card2.renderV073();
    assertTrue(!card2.innerHTML.includes("Manual schedule"), "sections.schedule false hides the schedule in grid mode");
  }

  // --- Layout: single mode shows only the schedule section ---
  {
    const card = makeCard({ layout: { layout_mode: "single", section: "schedule" } });
    card.renderV073();
    assertTrue(card.innerHTML.includes("schedule-shell") && card.innerHTML.includes("Manual schedule"), "single+schedule mode shows the schedule");
  }

  // --- Polarity: checkbox defaults to checked when sign is undefined, unchecked when false ---
  {
    const card = makeCard({}, hassWith({ grid_positive_is_import: false }));
    const html = card.renderDiagnostics();
    const gridMatch = html.match(/data-polarity-field="grid_positive_is_import"[^>]*>/);
    const battMatch = html.match(/data-polarity-field="battery_positive_is_discharge"[^>]*>/);
    assertTrue(gridMatch, "grid polarity checkbox rendered");
    assertTrue(battMatch, "battery polarity checkbox rendered");
    assertTrue(!gridMatch[0].includes("checked"), "grid checkbox unchecked when sign is false");
    assertTrue(battMatch[0].includes("checked"), "battery checkbox checked when sign is undefined");
  }

  // --- Polarity: pending save keeps the new sign convention rendered before backend echo ---
  {
    const card = makeCard({}, hassWith({ grid_positive_is_import: false }));
    card._powerFlowSignsPending = { grid_positive_is_import: true };
    card._powerFlowSignsStatus = "Saved. Power readings use the new sign conventions.";
    const html = card.renderDiagnostics();
    const gridMatch = html.match(/data-polarity-field="grid_positive_is_import"[^>]*>/);
    assertTrue(gridMatch[0].includes("checked"), "pending sign renders grid checkbox checked even though backend sign is false");
    assertTrue(html.includes("Saved. Power readings use the new sign conventions."), "pending status hint rendered");
  }

  // --- Polarity: save collects checkbox state and calls the service ---
  {
    const calls = [];
    const hass = hassWith({});
    hass.services.deye_energy.save_power_flow_signs = true;
    hass.callService = async (domain, service, data) => { calls.push({ domain, service, data }); };
    const card = makeCard({}, hass);
    card.querySelectorAll = (sel) => {
      if (sel === "[data-polarity-field]") {
        return [
          { dataset: { polarityField: "grid_positive_is_import" }, checked: true },
          { dataset: { polarityField: "battery_positive_is_discharge" }, checked: false },
        ];
      }
      return [];
    };
    card.render = () => {};
    await card.savePowerFlowSigns();
    assertEqual(calls.length, 1, "save_power_flow_signs called once");
    assertEqual(calls[0].domain, "deye_energy", "service domain");
    assertEqual(calls[0].service, "save_power_flow_signs", "service name");
    const payload = JSON.parse(calls[0].data.data);
    assertEqual(payload.grid_positive_is_import, true, "payload grid sign from checkbox");
    assertEqual(payload.battery_positive_is_discharge, false, "payload battery sign from checkbox");
    assertTrue(card._powerFlowSignsPending, "pending flag set after successful save");
    assertTrue(card._powerFlowSignsStatus.includes("Saved."), "status set after successful save");
    assertEqual(card._lastPowerFlowSignsSignature, "", "signature untouched by save; refreshed on the next hass update");
  }

  // --- Polarity: failed save resets pending and reports the error ---
  {
    const hass = hassWith({});
    hass.callService = async () => { throw new Error("boom"); };
    const card = makeCard({}, hass);
    card.querySelectorAll = (sel) => {
      if (sel === "[data-polarity-field]") {
        return [{ dataset: { polarityField: "grid_positive_is_import" }, checked: true }];
      }
      return [];
    };
    card.render = () => {};
    await card.savePowerFlowSigns();
    assertEqual(card._powerFlowSignsPending, null, "pending cleared on failure");
    assertTrue(card._powerFlowSignsStatus.startsWith("Save error:"), "save error status reported");
  }

  // --- Polarity: set hass clears pending once the backend signature echoes ---
  {
    const card = makeCard({}, hassWith({ grid_positive_is_import: true }));
    card._lastPowerFlowSignsSignature = JSON.stringify({ grid_positive_is_import: false });
    card._powerFlowSignsPending = { grid_positive_is_import: true };
    card._powerFlowSignsStatus = "Saved. Power readings use the new sign conventions.";
    let rendered = 0;
    card.render = () => { rendered += 1; };
    card.hass = hassWith({ grid_positive_is_import: true });
    assertEqual(card._powerFlowSignsPending, null, "pending cleared when signature echoes");
    assertEqual(card._lastPowerFlowSignsSignature, JSON.stringify({ grid_positive_is_import: true }), "signature updated");
    assertTrue(rendered >= 1, "render scheduled when pending cleared");
  }

  // --- Tabs: roving tabindex, only active tab is tabbable ---
  {
    const card = makeCard({});
    const html = card.renderScheduleTabs("<div>manual panel</div>", "<div>tou panel</div>");
    const tabs = renderedTabs(card, html);
    assertTrue(tabs.length >= 2, "manual and system tabs rendered");
    const manual = tabs.find((t) => t.tab === "manual");
    const system = tabs.find((t) => t.tab === "system");
    assertTrue(manual, "manual tab present");
    assertTrue(system, "system tab present");
    assertTrue(manual.attrs.includes('tabindex="0"'), "active manual tab is tabbable");
    assertTrue(manual.attrs.includes('aria-selected="true"'), "active manual tab aria-selected");
    assertTrue(system.attrs.includes('tabindex="-1"'), "inactive system tab not tabbable");
    assertTrue(html.includes('data-schedule-panel="tou"') && html.includes("hidden"), "inactive tou panel hidden");
  }

  // --- Tabs: TOU tab only when TOU settings content exists ---
  {
    const card = makeCard({});
    const html = card.renderScheduleTabs("<div>manual panel</div>");
    assertTrue(!html.includes('data-schedule-tab="tou"'), "TOU tab omitted when panel empty");
  }

  // --- Tabs: keydown moves focus with wrap-around and Home/End ---
  {
    const card = makeCard({});
    const tabs = ["manual", "tou", "system"].map((tab) => makeTabElement(tab));
    card.querySelectorAll = (sel) => (sel === "[data-schedule-tab]" ? tabs : []);
    card.querySelector = () => null;
    card.render = () => {};
    card.bindDashboardControls();

    let preventDefaulted = 0;
    const fireKey = (tabEl, keyName) => {
      (tabEl.handlers.keydown || []).forEach((fn) => fn({
        key: keyName,
        preventDefault: () => { preventDefaulted += 1; },
      }));
    };

    fireKey(tabs[0], "ArrowRight");
    assertEqual(tabs[1].clicked, 1, "ArrowRight clicks the TOU tab");

    fireKey(tabs[2], "ArrowRight");
    assertEqual(tabs[0].clicked, 1, "ArrowRight wraps from last to first");

    fireKey(tabs[0], "ArrowLeft");
    assertEqual(tabs[2].clicked, 1, "ArrowLeft wraps from first to last");

    fireKey(tabs[2], "End");
    assertEqual(tabs[2].clicked, 2, "End clicks the last tab");

    fireKey(tabs[0], "Home");
    assertEqual(tabs[0].clicked, 2, "Home clicks the first tab");

    assertTrue(preventDefaulted >= 5, "keydown prevents default for all arrow/Home/End keys");
  }

  // --- Tabs: tou tab click refreshes mapping from the inverter ---
  {
    const card = makeCard({});
    let refreshed = 0;
    let reset = 0;
    card.refreshMappingFromInverter = () => { refreshed += 1; };
    card.resetMappingEditor = () => { reset += 1; };
    card.render = () => {};
    const tabs = ["manual", "tou", "system"].map((tab) => makeTabElement(tab));
    card.querySelectorAll = (sel) => (sel === "[data-schedule-tab]" ? tabs : []);
    const touFocusTarget = { focus: () => { touFocusTarget.focused = (touFocusTarget.focused || 0) + 1; } };
    card.querySelector = (sel) => (sel === '[data-schedule-tab="tou"]' ? touFocusTarget : null);
    card.bindDashboardControls();

    tabs[1].click();
    assertEqual(card._scheduleTab, "tou", "tab state updated");
    assertEqual(reset, 1, "mapping editor reset for TOU tab");
    assertEqual(refreshed, 1, "TOU mapping refreshed from inverter");
    assertEqual(touFocusTarget.focused, 1, "focus moved to the newly rendered TOU tab");
  }

  if (failures) {
    console.error(`${failures} failure(s)`);
    process.exit(1);
  }
  console.log("test_main_card_layout_polarity_tabs: all checks passed");
})();
