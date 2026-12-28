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

function loadDeyeCardSource(file) {
  const src = fs.readFileSync(path.join(__dirname, "..", "custom_components", "deye_energy", "www", file), "utf8");
  return src.replace(/^\/\/ Resource revision:.*\n/, "").replace(/^export class /m, "class ");
}

const src = loadDeyeCardSource("deye-energy-main-card.js");
eval(src + "\nglobal.DeyeEnergyCard = DeyeEnergyCard;");

let failures = 0;
function assertTrue(value, message) {
  if (!value) {
    failures += 1;
    console.error(`FAIL: ${message}`);
  }
}
function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    failures += 1;
    console.error(`FAIL: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

const BUY_ENTITY = "sensor.electricity_17m0034926_1415291530000_current_rate";
const SELL_ENTITY = "sensor.octopus_energy_electricity_17m0034926_1470001581693_export_current_rate";

function octopusContract(direction, entityId) {
  return {
    source_adapter: "octopus_energy",
    today_entity: entityId,
    tomorrow_entity: "",
    resolved_adapter_today: "octopus_energy",
    resolved_adapter_tomorrow: "unmapped",
    resolved_schema_today: { schema_id: "octopus_rate_window_v1" },
    resolved_source_today: {
      economic_role: direction === "buy" ? "retail_buy_all_in" : "prosumer_sell",
      semantic_scope: "all_in_variable",
      includes_distribution_variable: true,
      includes_excise: true,
      includes_service_margin: true,
    },
  };
}

function octopusTariffAttributes() {
  return {
    provider: "octopus",
    provider_name: "Octopus Energy (distribution included in unit rates)",
    plan: "intelligent_go",
    plan_name: "Intelligent Octopus Go",
    mode: "automatic",
    configured: true,
    zone: "peak",
    season: "winter",
    day_type: "holiday",
    total_distribution_rate: 0,
    distribution_rate: 0,
    peak_rate: 0,
    offpeak_rate: 0,
    custom_offpeak_windows: "23:30-05:30",
    price_includes_distribution: true,
    grid_positive_is_import: true,
    battery_positive_is_discharge: true,
    catalog_version: "2026.11.09.1",
    catalog_source: "bundled",
    catalog_current_validity: "valid",
    catalog_effective_from: "2026-09-28",
    catalog_valid_to: "2027-09-27",
    providers: [{
      id: "octopus",
      name: "Octopus Energy (distribution included in unit rates)",
      tariffs: [
        { id: "intelligent_go", name: "Intelligent Octopus Go", available: true },
        { id: "agile", name: "Agile Octopus", available: false, unavailable_reason: "requires a separate dynamic-zone signal" },
      ],
    }],
    price_contracts: {
      buy: octopusContract("buy", BUY_ENTITY),
      sell: octopusContract("sell", SELL_ENTITY),
    },
    seller_fallback: { selected_seller_id: "", selected_seller_tariff_id: "", support_matrix: {}, seller_options: [] },
  };
}

function makeCard(hass) {
  const card = new DeyeEnergyCard();
  card.setConfig({});
  card._hass = hass;
  return card;
}

function octopusHass() {
  return {
    states: {
      "sensor.deye_energy_tariff_status": { state: "peak", attributes: octopusTariffAttributes() },
      [BUY_ENTITY]: {
        state: "0.3281",
        attributes: {
          friendly_name: "Electricity Meter Current Rate Electricity (17M0034926 1415291530000)",
          unit_of_measurement: "GBP/kWh",
          tariff: "E-1R-IOG-SMB-FIX-LOYAL2-12M-26-09-28-E",
          mpan: "1415291530000",
          serial_number: "17M0034926",
          is_export: false,
          is_smart_meter: true,
          is_capped: true,
          is_intelligent_adjusted: false,
          start: "2026-12-28T05:30:00+00:00",
          end: "2026-12-28T23:30:00+00:00",
          current_day_min_rate: 0.066,
          current_day_max_rate: 0.3281,
          current_day_average_rate: 0.262575,
          price_cap: 32.81,
        },
      },
      [SELL_ENTITY]: {
        state: "0.12",
        attributes: {
          friendly_name: "Electricity Meter Export Current Rate Export Electricity (17M0034926 1470001581693)",
          unit_of_measurement: "GBP/kWh",
          tariff: "E-1R-OUTGOING-VAR-24-10-26-E",
          mpan: "1470001581693",
          serial_number: "17M0034926",
          is_export: true,
          is_smart_meter: true,
          is_capped: false,
          is_intelligent_adjusted: false,
          start: "2026-12-27T00:00:00+00:00",
          end: "2026-12-30T00:00:00+00:00",
          current_day_min_rate: 0.12,
          current_day_max_rate: 0.12,
          current_day_average_rate: 0.12,
          price_cap: 32.81,
        },
      },
    },
    config: {},
  };
}

{
  const card = makeCard(octopusHass());
  const html = card.renderTariffTab();
  assertTrue(html.includes("Octopus price data (read-only)"), "tariff tab must show the Octopus price data section");
  assertTrue(html.includes("E-1R-IOG-SMB-FIX-LOYAL2-12M-26-09-28-E"), "buy tariff code must be shown");
  assertTrue(html.includes("E-1R-OUTGOING-VAR-24-10-26-E"), "sell tariff code must be shown");
  assertTrue(html.includes("1415291530000"), "buy MPAN must be shown");
  assertTrue(html.includes("1470001581693"), "sell MPAN must be shown");
  assertTrue(html.includes("0.3281 GBP/kWh"), "buy current price must be shown with unit");
  assertTrue(html.includes("0.1200 GBP/kWh"), "sell current price must be shown with unit");
  assertTrue(html.includes("0.0660"), "buy day min rate must be shown");
  assertTrue(html.includes("0.2626"), "buy day average rate must be shown");
  assertTrue(html.includes("32.81"), "price cap must be shown");
  assertEqual(countOccurrences(html, "Not configured"), 2, "both unmapped tomorrow slots must say Not configured");
  assertTrue(html.includes("octopus_rate_window_v1"), "read-only contract sections must be rendered for Octopus adapters");
  assertTrue(html.includes("BUY — purchase"), "buy contract section must be rendered");
  assertTrue(html.includes("SELL — selling"), "sell contract section must be rendered");
  const octopusSection = html.slice(html.indexOf("Octopus price data (read-only)"), html.indexOf("<details", html.indexOf("Octopus price data (read-only)")));
  assertTrue(!octopusSection.includes("<input"), "Octopus price data section must be read-only (no inputs)");
  assertTrue(!octopusSection.includes("<select"), "Octopus price data section must be read-only (no selects)");
}

{
  // Missing mapped entity degrades gracefully instead of throwing.
  const hass = octopusHass();
  delete hass.states[BUY_ENTITY];
  const card = makeCard(hass);
  const html = card.renderTariffTab();
  assertTrue(html.includes("is missing from Home Assistant"), "missing mapped entity must be reported, not crash");
  assertTrue(html.includes("E-1R-OUTGOING-VAR-24-10-26-E"), "sell data must still render when buy entity is missing");
}

{
  // Non-Octopus contracts: no Octopus section at all.
  const attrs = octopusTariffAttributes();
  attrs.price_contracts = {
    buy: { source_adapter: "generic", today_entity: "sensor.custom_buy", tomorrow_entity: "" },
    sell: { source_adapter: "generic", today_entity: "sensor.custom_sell", tomorrow_entity: "" },
  };
  const card = makeCard({ states: { "sensor.deye_energy_tariff_status": { state: "peak", attributes: attrs } }, config: {} });
  assertEqual(card.renderOctopusPriceData(), "", "non-Octopus contracts must not render the Octopus section");
  assertTrue(!card.renderTariffTab().includes("Octopus price data"), "tariff tab must not show Octopus section for generic adapters");
}

if (failures) process.exit(1);
console.log("All tariff tab Octopus price data tests passed");
