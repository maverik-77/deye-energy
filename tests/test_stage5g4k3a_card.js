const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = loadDeyeCardClass("DeyeEnergyCard");
const sandbox = { console, HTMLElement: class {}, customElements: { _defs:{}, get(n){return this._defs[n];}, define(n,c){this._defs[n]=c;} }, setTimeout, clearTimeout };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(`${source}\nthis.Card = DeyeEnergyCard;`, sandbox);

function check(condition, message) { if (!condition) throw new Error(message); }
const rows = (direction, todayValue, tomorrowValue) => Array.from({ length: 48 }, (_, index) => ({
  day: index < 24 ? "today" : "tomorrow",
  hour: index % 24,
  direction,
  quality: "ready",
  final_price_gbp_kwh: index < 24 ? todayValue : tomorrowValue,
}));

const canonical = {
  schema_version: 1,
  buy: {
    contract: { source_adapter: "octopus_energy", semantic_scope: "all_in_variable", unit: "GBP/kWh", price_basis: "gross", granularity: "60m" },
    rows: rows("buy", 0.31, 0.32),
  },
  sell: {
    contract: { source_adapter: "octopus_energy", semantic_scope: "energy_only", unit: "GBP/kWh", price_basis: "gross", granularity: "15m" },
    rows: rows("sell", 0.81, 0.82),
  },
};

const card = new sandbox.Card();
card._config = {};
card._hass = { states: {
  "sensor.deye_energy_tariff_status": { attributes: { price_diagnostics: canonical } },
} };

const buy = card.canonicalPriceMaps("buy");
const sell = card.canonicalPriceMaps("sell");
check(buy[0].size === 24 && buy[1].size === 24, "Octopus Energy canonical Today/Tomorrow must render 24/24");
check(sell[0].size === 24 && sell[1].size === 24, "Octopus canonical Today/Tomorrow must render 24/24");
check(buy[0].get(7) === 0.31 && buy[1].get(7) === 0.32, "BUY days must remain independent");
check(sell[0].get(7) === 0.81 && sell[1].get(7) === 0.82, "SELL must remain independent from BUY");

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

check(/^\/\/ Resource revision: v=\d+\.\d+\.\d+(\.\d+)?\n/.test(fs.readFileSync(path.join(__dirname,"..","custom_components","deye_energy","www","deye-energy-main-card.js"),"utf8")), "resource revision header missing/invalid");
console.log("stage5g4k3a card contract OK");