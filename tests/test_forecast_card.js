const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(
  "custom_components/deye_energy/www/deye-energy-forecast-card.js",
  "utf8",
);

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function loadCardClass() {
  const sandbox = {
    console,
    HTMLElement: class {
      constructor() {
        this._inner = "";
      }
      set innerHTML(value) {
        this._inner = value;
      }
      get innerHTML() {
        return this._inner;
      }
      querySelector(selector) {
        if (selector === ".fc-root") {
          return this._inner.includes("fc-root") ? {} : null;
        }
        return null;
      }
    },
    customElements: { define() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const body = source
    .replace(/^\/\/ Resource revision:.*\n/, "")
    .replace(/^export class /m, "class ");
  vm.runInContext(`${body}\nthis.ForecastCard = DeyeEnergyForecastCard;`, sandbox);
  return sandbox.ForecastCard;
}

const ForecastCard = loadCardClass();

// --- Stub config -----------------------------------------------------------
const stub = ForecastCard.getStubConfig();
check(stub && typeof stub.title === "string" && stub.title.length > 0, "stub config needs a title");
const WeekCard = new ForecastCard();
check(WeekCard.getCardSize() >= 1, "card size must be positive");

// --- Defaults and entity resolution ---------------------------------------
const card = new ForecastCard();
card.setConfig({});
check(card._entities().week === "sensor.deye_energy_power_forecast_7_days", "default week entity");
check(card._entities().today === "sensor.deye_energy_power_forecast_today", "default today entity");
check(card._entities().tomorrow === "sensor.deye_energy_power_forecast_tomorrow", "default tomorrow entity");

card.setConfig({
  entity: "sensor.custom_week",
  today_entity: "sensor.custom_today",
  tomorrow_entity: "sensor.custom_tomorrow",
  title: "Custom title",
});
check(card._entities().week === "sensor.custom_week", "config week override");
check(card._entities().today === "sensor.custom_today", "config today override");
check(card._entities().tomorrow === "sensor.custom_tomorrow", "config tomorrow override");
check(card._config.title === "Custom title", "config title stored");

// --- Missing state ---------------------------------------------------------
card._hass = { states: {} };
card._lastSig = "";
card._render();
check(card.innerHTML.includes("fc-root"), "missing sensor should still render the root");
check(card.innerHTML.includes("sensor.custom_week"), "missing state should name the expected entity");

// --- Payload parsing -------------------------------------------------------
const devices = [
  {
    key: "left_ac",
    label: "Left AC",
    energy_entity: "sensor.left_energy",
    power_entity: "sensor.left_power",
    slope: 1.25,
    intercept: 3.4,
    r2: 0.71,
    mae: 1.21,
    days_used: 58,
    mean_kwh: 8.1,
    weather_sensitive: true,
    weather_dependent: true,
    bias_kwh: 0.12,
    fit_window_days: 60,
    rejected_days: 2,
  },
  {
    key: "right_ac",
    label: "Right <AC> & \"co\"",
    energy_entity: "sensor.right_energy",
    slope: 0,
    intercept: 5.5,
    r2: 0.04,
    mae: 1.3,
    days_used: 58,
    mean_kwh: 5.5,
    weather_sensitive: false,
    weather_dependent: false,
    bias_kwh: 0,
    fit_window_days: 60,
    rejected_days: 0,
  },
  {
    key: "unifi",
    label: "UniFi",
    energy_entity: "sensor.unifi_energy",
    slope: 0,
    intercept: 0.4,
    r2: 0.01,
    mae: 0.03,
    days_used: 58,
    mean_kwh: 0.4,
    weather_sensitive: false,
    weather_dependent: false,
    bias_kwh: 0,
    fit_window_days: 60,
    rejected_days: 0,
  },
  {
    key: "washer",
    label: "Washing machine",
    energy_entity: "sensor.washer_energy",
    slope: 0,
    intercept: 0.6,
    r2: 0.02,
    mae: 0.2,
    days_used: 58,
    mean_kwh: 0.6,
    weather_sensitive: false,
    weather_dependent: false,
    bias_kwh: 0,
    fit_window_days: 60,
    rejected_days: 0,
  },
  {
    key: "dryer",
    label: "Dryer",
    energy_entity: "sensor.dryer_energy",
    slope: 0.4,
    intercept: 1.2,
    r2: 0.3,
    mae: 1.0,
    days_used: 58,
    mean_kwh: 2.0,
    weather_sensitive: true,
    weather_dependent: true,
    bias_kwh: -0.05,
    fit_window_days: 60,
    rejected_days: 1,
  },
];

const daily = [
  { date: "2026-12-11", weekday: "Fri", condition: "rainy", mean_temp: 4.2, total: 12.5, devices: { left_ac: 8.4, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 2.1 } },
  { date: "2026-12-12", weekday: "Sat", condition: "cloudy", mean_temp: 5.8, total: 12.0, devices: { left_ac: 7.9, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 1.9 } },
  { date: "2026-12-13", weekday: "Sun", condition: "sunny", mean_temp: 7.1, total: 11.2, devices: { left_ac: 7.1, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 1.7 } },
  { date: "2026-12-14", weekday: "Mon", condition: "sunny", mean_temp: 8.0, total: 10.7, devices: { left_ac: 6.7, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 1.6 } },
  { date: "2026-12-15", weekday: "Tue", condition: "cloudy", mean_temp: null, total: 10.5, devices: { left_ac: 6.5, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 1.5 } },
  { date: "2026-12-16", weekday: "Wed", condition: "rainy", mean_temp: 3.4, total: 12.8, devices: { left_ac: 8.7, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 2.2 } },
  { date: "2026-12-17", weekday: "Thu", condition: "rainy", mean_temp: 3.0, total: 13.0, devices: { left_ac: 8.9, right_ac: 5.5, unifi: 0.4, washer: 0.6, dryer: 2.2 } },
];

const weekState = {
  entity_id: "sensor.custom_week",
  state: "82.7",
  attributes: {
    status: "ok",
    generated_at: "2026-12-11T10:20:30+00:00",
    weather_entity: "weather.home",
    temperature_entity: "sensor.apollo_probe",
    fit_days: 60,
    fit_start: "2026-10-12",
    fit_end: "2026-12-10",
    daily,
    devices,
    totals: { left_ac: 54.2, right_ac: 38.5, unifi: 2.8, washer: 4.2, dryer: 13.2 },
    week_total: 82.7,
    errors: [],
  },
};

card._hass = {
  states: {
    "sensor.custom_week": weekState,
    "sensor.custom_today": { entity_id: "sensor.custom_today", state: "12.5", attributes: {} },
    "sensor.custom_tomorrow": { entity_id: "sensor.custom_tomorrow", state: "12.0", attributes: {} },
  },
};

const payload = card._payload();
check(payload, "payload must parse from the week sensor");
check(payload.status === "ok", "payload status");
check(payload.daily.length === 7, "payload daily length");
check(payload.devices.length === 5, "payload device length");
check(payload.week_total === 82.7, "payload week total");
check(payload.today_total === 12.5, "payload today total");
check(payload.tomorrow_total === 12.0, "payload tomorrow total");
check(payload.errors.length === 0, "payload errors");

// --- Value formatting ------------------------------------------------------
check(card._fixed(12.345, 1) === "12.3", "fixed formatting");
check(card._fixed("nope") === "–", "fixed formatting fallback");
check(card._esc('<a href="x">&') === "&lt;a href=&quot;x&quot;&gt;&amp;", "escaping must cover markup");

// --- Chart ----------------------------------------------------------------
const svg = card._chart(payload);
check(svg.includes("<svg"), "chart must render an svg");
check((svg.match(/<rect /g) || []).length >= 30, "chart must stack a bar segment per device per day");
check(svg.includes("<circle"), "chart must draw the temperature markers");
check(svg.includes("<polyline"), "chart must connect temperature markers");
check(svg.includes("Left AC: 8.40 kWh") || svg.includes("Left AC: 8.40 kWh"), "chart must expose a device tooltip");
check(!svg.includes("NaN"), "chart must not emit NaN");
check(!svg.includes("undefined"), "chart must not emit undefined");

// Missing temperature breaks the line instead of inventing a value.
check(svg.includes("polyline"), "temperature polyline must still render around the gap");

// --- Legend ---------------------------------------------------------------
const legend = card._legend(payload);
check(legend.includes("Left AC"), "legend must list each device");
check(legend.includes("usage mean"), "items not marked weather dependent read usage mean");
check(legend.includes("R² 0.71"), "sensitive devices must show R²");
check(legend.includes("&lt;AC&gt;"), "legend must escape device labels");

const flatLegend = card._legend({
  devices: [{ key: "x", label: "X", weather_dependent: true, weather_sensitive: false, r2: 0.1 }],
  totals: { x: 1 },
});
check(flatLegend.includes("flat mean"), "weather items without a signal must read flat mean");

const emptyLegend = card._legend({ devices: [], totals: {} });
check(emptyLegend.includes("No forecast devices"), "empty legend message");

// --- Render ---------------------------------------------------------------
card._lastSig = "";
card._render();
const html = card.innerHTML;
check(html.includes('data-status="ok"'), "render must expose the status");
check(html.includes("Today"), "render must show the today pill");
check(html.includes("Tomorrow"), "render must show the tomorrow pill");
check(html.includes("Next 7 days"), "render must show the week pill");
check(html.includes("82.7"), "render must show the week total");
check(html.includes("weather.home"), "render must name the weather entity");
check(html.includes("sensor.apollo_probe"), "render must name the history temperature probe");
check(html.includes("fc-chart"), "render must include the chart");
check(!html.includes("undefined"), "render must not emit undefined");

// Status banner for a partial state.
card._hass.states["sensor.custom_week"] = {
  entity_id: "sensor.custom_week",
  state: "12.5",
  attributes: {
    ...weekState.attributes,
    status: "no_weather",
    daily: [],
    errors: ["No daily weather forecast is available yet"],
  },
};
card._lastSig = "";
card._render();
check(card.innerHTML.includes("Waiting for the daily weather forecast"), "no_weather banner");

// Unknown sensor state renders the unavailable text rather than crashing.
card._hass.states["sensor.custom_week"] = {
  entity_id: "sensor.custom_week",
  state: "unavailable",
  attributes: {},
};
card._lastSig = "";
card._render();
check(card.innerHTML.includes("fc-root"), "unavailable state must still render");

console.log("forecast card checks passed");
