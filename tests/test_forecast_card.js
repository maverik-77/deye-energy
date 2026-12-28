const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(
  "custom_components/deye_energy/www/deye-energy-forecast-card.js",
  "utf8",
);

let checkCount = 0;
function check(condition, message) {
  checkCount += 1;
  if (!condition) throw new Error(message);
}

function loadCardSource(src) {
  const sandbox = {
    console,
    HTMLElement: class {
      constructor() {
        this._inner = "";
        this._listeners = [];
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
      addEventListener(type, fn) { this._listeners.push({ type, fn }); }
      removeEventListener(type, fn) { this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn)); }
    },
    customElements: { define() {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const body = src
    .replace(/^\/\/ Resource revision:.*\n/, "")
    .replace(/^export class /m, "class ");
  vm.runInContext(`${body}\nthis.ForecastCard = DeyeEnergyForecastCard;`, sandbox);
  return sandbox.ForecastCard;
}

const ForecastCard = loadCardSource(source);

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
    yesterday: {
      date: "2026-12-10",
      total: 17.9,
      temperature: 5.6,
      devices: { left_ac: 9.8, right_ac: 5.2, unifi: 0.4, washer: 0.6, dryer: 1.9 },
      forecast: {
        devices: { left_ac: 8.0, right_ac: 4.6, unifi: 0.3, washer: 0.6, dryer: 1.7 },
        total: 15.2,
        complete: true,
        temperature: 4.7,
      },
    },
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
check(payload.yesterday && payload.yesterday.total === 17.9, "payload yesterday actual total");
check(
  payload.yesterday.forecast && payload.yesterday.forecast.total === 15.2,
  "payload yesterday hindcast total"
);
check(payload.errors.length === 0, "payload errors");
check(
  payload.weather_entity === undefined
    && payload.temperature_entity === undefined
    && payload.fit_days === undefined
    && payload.generated_at === undefined
    && payload.forecast_provider === undefined
    && payload.model === undefined,
  "payload must not feed the removed header/footer texts",
);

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
check(svg.includes('<g class="fc-cursor"'), "chart must provide a hover crosshair");
check(
  svg.includes('pointer-events:auto'),
  "chart svg must opt into pointer events so day hover works in HA shadow DOM"
);
check(
  !(svg.match(/class="fc-hit-area" data-fc-day-index=/g) || []).length,
  "the chart must no longer emit click-to-pin hit areas"
);
check(
  svg.includes('<g class="fc-cursor" style="display:none" aria-hidden="true" pointer-events="none">'),
  "cursor overlay must not swallow pointer events"
);
check(svg.includes('class="fc-tip"'), "chart must provide a hover tooltip");
check(
  svg.includes("<defs>") && svg.includes("<clipPath id="),
  "bar segments must share a rounded clip so each day reads as one column"
);
check(svg.includes('stroke-width="1.3"'), "temperature line must use the reduced stroke width");
check(svg.includes('font-size="8"'), "chart axis labels must use the reduced font size");
check(!svg.includes("fc-dots-"), "yesterday must not use polka dots");
check(svg.includes('fill-opacity="0.42"'), "yesterday bars must be a dimmed version of the actual colours");
check(svg.includes("fc-value-actual"), "yesterday's total must use the actual styling");
check(svg.includes(">Yest<"), "yesterday must be labelled as the actual column");
check(svg.includes(">actual<"), "chart must label the actual temperature marker");
check(svg.includes(">forecast<"), "chart must label the forecast temperature marker");
check(
  svg.includes('class="fc-axis-temp">0°C<') && svg.includes('class="fc-axis-temp">5°C<')
    && svg.includes('class="fc-axis-temp">10°C<') && svg.includes('>°C</text>'),
  "chart adds a rounded right-hand temperature axis with °C labels",
);
check(
  svg.includes(`<line x1="${720 - 46}" y1="24" x2="${720 - 46}" y2="188" stroke="#FFFFFF" stroke-opacity="0.24"`),
  "right-hand temperature axis draws a subtle vertical spine in the light-mode temperature colour",
);
check(
  svg.includes(`<text x="${46 - 8}" y="${24 - 10}" text-anchor="end" fill="#9eb8c8" fill-opacity="0.7" font-size="7">kWh</text>`)
    && svg.includes('class="fc-axis-kwh"')
    && (svg.match(/<line x1="42"[^>]*stroke-opacity="0.4"/g) || []).length === 5,
  "left kWh axis mirrors the right temperature axis with tick marks and a kWh header",
);
check(
  svg.includes('r="2" fill="#FFFFFF"') && svg.includes('r="2.4" fill="#8fd0ff"')
    && !svg.includes('r="3.2"') && !svg.includes('r="3.8"'),
  "actual and forecast mean markers are tiny",
);
check(
  source.includes(".fc-tip-row { display: flex; align-items: center; gap: 6px; line-height: 1.55; font-size: 11px; }")
    && source.includes(".fc-value { fill: #eef7ff; font-size: 9px;")
    && source.includes(".fc-cursor-temp { fill: var(--fc-temp, #FEF3C7); font-size: 8px;")
    && source.includes(".fc-tip-temp { margin-top: 6px; color: #ffd9a0; font-size: 10px; }"),
  "hover overlay keeps its font size while chart fonts shrink",
);
check(svg.includes('viewBox="0 0 720 240"'), "chart is 20% shorter than the original 300px height");
check(
  svg.includes('class="fc-inline-legend"')
    && ["Left AC", "Right &lt;AC&gt; &amp; &quot;co&quot;", "UniFi", "Washing machine", "Dryer", "Temperature"]
      .every((label) => svg.includes(`>${label}</span>`)),
  "chart includes a compact inline legend for device colours and the temperature line",
);
check(svg.includes('class="fc-leg-line"'), "inline legend shows a cream swatch for the temperature line");
check(
  svg.indexOf('class="fc-inline-legend"') > svg.indexOf("</svg>"),
  "inline legend sits at the bottom of the chart box, below the SVG",
);
check(
  svg.indexOf('<div class="fc-surround">') < svg.indexOf("<svg")
    && svg.indexOf('<div class="fc-surround">') < svg.indexOf('class="fc-inline-legend"')
    && svg.indexOf('</div>\n        <div class="fc-tip"') > svg.indexOf('class="fc-inline-legend"')
    && source.includes(".fc-surround { background: linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,.01)); border-radius: 12px; border: 1px solid rgba(118,166,190,.16); padding: 8px 8px 6px; }"),
  "legend lives inside the bordered surround with the SVG, which grows to fit it",
);
check(
  source.includes(".fc-leg-item i { display: inline-block; width: 12px; height: 12px;")
    && source.includes(".fc-inline-legend { display: flex; flex-wrap: wrap; justify-content: center;"),
  "legend swatches are enlarged and the legend is centred",
);
check(
  (svg.match(/stroke="#06131c" stroke-width="1"\/>/g) || []).length >= 30,
  "bar segments carry a 1px chart-background stroke for crisp edges",
);
check(
  svg.includes('stroke="#FFFFFF" stroke-width="1.3"') && svg.includes('style="--fc-temp:#FFFFFF"'),
  "without a dark-mode theme the temperature line uses white",
);

// --- Theme-aware device bar colours --------------------------------------
card._hass.themes = { darkMode: true };
const darkColors = card._colors([
  { key: "left_ac", color_dark: "#111111", color_light: "#222222" },
  { key: "right_ac" },
  { key: "unifi" },
  { key: "washer" },
  { key: "dryer" },
]);
check(darkColors.left_ac === "#111111", "dark mode uses the configured color_dark");
check(darkColors.right_ac === "#6366F1", "dark mode falls back to the known-device default");
check(darkColors.unifi === "#2DD4BF", "dark mode falls back to the UniFi default");
check(darkColors.washer === "#FBBF24" && darkColors.dryer === "#FB7185", "dark mode falls back to washing/dryer defaults");
card._hass.themes = { darkMode: false };
const lightColors = card._colors([
  { key: "left_ac", color_dark: "#111111", color_light: "#222222" },
  { key: "right_ac" },
  { key: "unifi" },
  { key: "washing_machine" },
  { key: "dryer", color_dark: "not-a-colour", color_light: "#abcdef" },
]);
check(lightColors.left_ac === "#222222", "light mode uses the configured color_light");
check(lightColors.right_ac === "#4F46E5", "light mode falls back to the known-device default");
check(lightColors.unifi === "#0D9488", "light mode falls back to the UniFi default");
check(lightColors.washing_machine === "#D97706", "light mode falls back to the washing-machine default");
check(lightColors.dryer === "#abcdef", "light mode ignores an invalid dark colour");
check(card._colors([{ key: "unknown" }]).unknown === "#5bc0ff", "unknown devices keep the palette fallback");
delete card._hass.themes;

// Artwork source follows the power-flow setting (theme vs sunrise/sunset),
// exactly like the power-flow card's node artwork.
const artworkDisplay = (mode) => {
  card._hass.states["sensor.deye_energy_dashboard_state"] = {
    entity_id: "sensor.deye_energy_dashboard_state",
    state: "ok",
    attributes: { power_flow_display: { artwork_mode: mode } },
  };
};
const artworkSun = (state) => {
  if (state) card._hass.states["sun.sun"] = { state };
  else delete card._hass.states["sun.sun"];
};
const probeColors = () => card._colors([{ key: "left_ac", color_dark: "#111111", color_light: "#222222" }]).left_ac;
artworkDisplay("sun");
card._hass.themes = { darkMode: true };
artworkSun("above_horizon");
check(card._isDarkMode() === false && probeColors() === "#222222", "sun artwork above horizon uses light colours even in a dark theme");
card._hass.themes = { darkMode: false };
artworkSun("below_horizon");
check(card._isDarkMode() === true && probeColors() === "#111111", "sun artwork below horizon uses dark colours even in a light theme");
artworkSun(null);
card._hass.themes = { darkMode: true };
check(card._isDarkMode() === true, "sun artwork without sun.sun falls back to the theme");
artworkDisplay("theme");
card._hass.themes = { darkMode: false };
artworkSun("below_horizon");
check(card._isDarkMode() === false, "theme artwork ignores the sun state");
delete card._hass.themes;
artworkSun(null);
delete card._hass.states["sensor.deye_energy_dashboard_state"];
check(card._isDarkMode() === false, "no artwork setting falls back to a light theme default");
const heatArtwork = card._heatmap({
  daily: [{ date: "2026-12-11", weekday: "Fri", total: 12.5, hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, temp_c: 4, kwh: 0.5 })) }],
});
check(heatArtwork.includes('class="fc-heat fc-heat-light"'), "heatmap theme follows the artwork source (light by default)");
const model = card._chartModel;
check(model && model.rows.length === 8, "chart model must add yesterday to the seven forecast days");
const yesterdayRow = model.rows[0];
check(yesterdayRow.actual === true && yesterdayRow.total === 17.9, "first chart row must be yesterday's actual");
check(
  yesterdayRow.values.some((item) => item.label === "Left AC" && item.value === 9.8),
  "yesterday tooltip values must be the recorded per-item actuals"
);
check(
  model.rows[1].values.some((item) => item.label === "Left AC" && item.value === 8.4),
  "forecast rows must expose per-item values for the tooltip"
);
check(model.rows[1].tempForecast === 4.2 && model.rows[1].tempActual === null, "forecast rows expose the forecast mean");
check(yesterdayRow.tempActual === 5.6, "yesterday must expose the measured actual mean temperature");
check(yesterdayRow.tempForecast === 4.7, "yesterday must expose the temperature that was forecast for it");
check(!svg.includes("NaN"), "chart must not emit NaN");
check(!svg.includes("undefined"), "chart must not emit undefined");

// Today's column pulses; the pattern and model follow a forecast dated today.
const todayPayload = {
  ...payload,
  daily: [
    { ...payload.daily[0], date: card._todayIso() },
    ...payload.daily.slice(1),
  ],
};
const todaySvg = card._chart(todayPayload);
check(todaySvg.includes('class="fc-bar-today"'), "today's bars must pulse");
const todayOnlyPayload = {
  ...payload,
  yesterday: null,
  daily: [{ ...payload.daily[0], date: card._todayIso() }, ...payload.daily.slice(1)],
};
check(
  card._chart(todayOnlyPayload).includes("fc-bar-today"),
  "the pulse must follow the forecast day, not the yesterday column"
);

// Missing temperature breaks the line instead of inventing a value.
check(svg.includes("polyline"), "temperature polyline must still render around the gap");
check(source.includes("const barW = Math.min(56, slot * 0.54);"), "bars use a narrower 0.54 slot fraction");
const continuousSvg = card._chart({
  devices: payload.devices,
  daily: ["2026-12-24", "2026-12-25"].map((date, index) => ({
    date,
    weekday: ["Thu", "Fri"][index],
    total: 10,
    mean_temp: 10,
    devices: { left_ac: 10 },
    hourly_temps_c: Array(24).fill(10),
    hourly: [],
    calc_mode: "hourly",
  })),
  yesterday: null,
});
const polylines = [...continuousSvg.matchAll(/<polyline points="([^"]*)"/g)].map((m) => m[1].split(" "));
check(
  polylines.length === 1 && polylines[0].length === 48,
  "temperature line is one continuous polyline across day boundaries",
);

// --- Recorded hourly temperatures: yesterday and elapsed/current today -----
delete card._hass.states["sensor.apollo_probe"];
const yesterdayHourlyPayload = {
  ...payload,
  daily: [payload.daily[0]],
  yesterday: {
    ...payload.yesterday,
    hourly_temps_c: Array.from({ length: 24 }, (_, hour) => (hour === 0 ? 2.0 : hour === 12 ? 8.0 : 5.0)),
  },
  today_detail: null,
};
const yesterdayHourlySvg = card._chart(yesterdayHourlyPayload);
const yesterdayHourlyModel = card._chartModel.rows[0];
check(
  yesterdayHourlyModel.hourlyTemps.length === 24
    && yesterdayHourlyModel.hourlyActual.every(Boolean)
    && yesterdayHourlyModel.hourlyTemps[0] === 2.0
    && yesterdayHourlyModel.hourlyTemps[12] === 8.0,
  "yesterday exposes recorded hourly temperatures marked as actual",
);
check(
  yesterdayHourlySvg.includes('stroke="#8fd0ff" stroke-width="1.3"'),
  "recorded actual hourly temperature line is cyan",
);
check(
  yesterdayHourlySvg.includes("fc-leg-line-actual") && yesterdayHourlySvg.includes(">Actual</span>"),
  "inline legend explains the cyan actual temperature line",
);

const liveHour = new Date().getHours();
const todayTempIso = card._todayIso();
card._hass.states["sensor.apollo_probe"] = {
  entity_id: "sensor.apollo_probe",
  state: "7.8",
  attributes: { unit_of_measurement: "°C" },
};
const todayTempPayload = {
  ...payload,
  daily: [
    { ...payload.daily[0], date: todayTempIso, hourly_temps_c: Array(24).fill(6.0) },
    ...payload.daily.slice(1),
  ],
  yesterday: null,
  today_detail: {
    date: todayTempIso,
    current_hour: liveHour,
    hourly_actual_temp: { "0": 2.5, "1": 3.0 },
  },
};
check(card._liveTemperature() === 7.8, "live temperature reads the configured probe state");
const todayTempSvg = card._chart(todayTempPayload);
const todayTempModel = card._chartModel.rows[0];
check(
  todayTempModel.hourlyTemps[0] === 2.5
    && todayTempModel.hourlyActual[0] === true
    && todayTempModel.hourlyTemps[1] === 3.0
    && todayTempModel.hourlyActual[1] === true,
  "today merges elapsed recorded hourly temperatures as actual",
);
check(
  todayTempModel.hourlyTemps[liveHour] === 7.8 && todayTempModel.hourlyActual[liveHour] === true,
  "the in-progress hour uses the probe's live state",
);
const forecastHour = todayTempModel.hourlyActual.findIndex((flag) => !flag);
check(
  forecastHour >= 0 && todayTempModel.hourlyTemps[forecastHour] === 6.0,
  "today's future hours remain forecast temperatures",
);
check(
  todayTempSvg.includes('stroke="#8fd0ff" stroke-width="1.3"')
    && todayTempSvg.includes('stroke="#FFFFFF" stroke-width="1.3"'),
  "today draws actual and forecast temperature polylines in distinct colours",
);
delete card._hass.states["sensor.apollo_probe"];
check(card._liveTemperature() === null, "missing probe state falls back to payload temperatures");

// --- Hover -------------------------------------------------------------------
// The day-profile panel is gone; hovering the chart only moves the crosshair and
// fills the tooltip, so there is no per-day rebuild to guard against any more.
card._chart(payload);
const hoverRect = () => ({ left: 0, top: 0, width: 720, height: 300 });
const hoverBox = { getBoundingClientRect: hoverRect };
const hoverSvg = { getBoundingClientRect: hoverRect, querySelector: () => null };
const hoverTip = { style: {}, innerHTML: "", offsetWidth: 0, offsetHeight: 0 };
const hoverNode = () => ({ style: {}, setAttribute() {}, textContent: "" });
const hoverCursor = { style: {}, querySelector: () => hoverNode() };
const dayX = (index) => card._chartModel.padL + card._chartModel.slot * index + card._chartModel.slot / 2;
const hoverAt = (index, y) => card._hoverChart(
  { clientX: dayX(index) + 1, clientY: y }, hoverBox, hoverSvg, hoverTip, hoverCursor
);
hoverAt(1, 100);
check(hoverTip.innerHTML.includes("fc-tip-head"), "hovering a day fills the chart tooltip");
check(card._selectedDayIndex === undefined, "the pinned-day state must be gone with the day profile panel");
hoverAt(2, 100);
hoverAt(1, 100);
check(hoverTip.innerHTML.includes("fc-tip-head"), "the tooltip keeps following the hovered day");

// Smooth hover: the crosshair/dot follow the pointer continuously and the
// temperature is interpolated between hourly points, not stepped.
const smoothNodes = {};
const smoothNode = (selector) => smoothNodes[selector] || (smoothNodes[selector] = {
  style: {}, attrs: {}, textContent: "",
  setAttribute(name, value) { this.attrs[name] = value; },
});
const smoothCursor = { style: {}, querySelector: smoothNode };
const smoothTip = { style: {}, innerHTML: "", offsetWidth: 0, offsetHeight: 0 };
const smoothPayload = {
  devices: payload.devices,
  daily: [{
    date: "2026-12-24", weekday: "Thu", total: 10, mean_temp: 10,
    devices: { left_ac: 10 },
    hourly_temps_c: Array.from({ length: 24 }, (_, hour) => hour * 1.0),
    hourly: [], calc_mode: "hourly",
  }],
  yesterday: null,
};
card._chart(smoothPayload);
const smoothModel = card._chartModel;
const hourX = (hourFrac) => smoothModel.padL + (smoothModel.slot / 24) * (hourFrac + 0.5);
card._hoverChart({ clientX: hourX(0.5), clientY: 100 }, hoverBox, hoverSvg, smoothTip, smoothCursor);
const yTempAt = (t) => smoothModel.padT + smoothModel.plotH * (1 - (t - smoothModel.loT) / (smoothModel.hiT - smoothModel.loT));
check(
  Math.abs(Number(smoothNodes[".fc-cursor-dot"].attrs.cx) - hourX(0.5)) < 0.01
    && Math.abs(Number(smoothNodes[".fc-cursor-dot"].attrs.cy) - yTempAt(0.5)) < 0.01,
  "hover dot follows the pointer and interpolates the temperature",
);
card._hoverChart({ clientX: hourX(1.25), clientY: 100 }, hoverBox, hoverSvg, smoothTip, smoothCursor);
check(
  Math.abs(Number(smoothNodes[".fc-cursor-line"].attrs.x1) - hourX(1.25)) < 0.01,
  "crosshair line tracks the pointer instead of snapping to the day centre",
);
card._chart(yesterdayHourlyPayload);
const yesterdayHoverModel = card._chartModel;
const actualHourX = (hour) => yesterdayHoverModel.padL + (yesterdayHoverModel.slot / 24) * (hour + 0.5);
card._hoverChart({ clientX: actualHourX(0), clientY: 100 }, hoverBox, hoverSvg, smoothTip, smoothCursor);
check(
  smoothNodes[".fc-cursor-temp"].textContent.includes("00:00 actual 2.0 °C"),
  "hover readout labels recorded hourly temperatures as actual",
);
check(
  smoothNodes[".fc-cursor-dot"].style.fill === "#8fd0ff",
  "hover dot uses the cyan actual temperature colour on recorded points",
);

// Tooltip steers clear of the on-chart temperature readout.
const wideTip = { style: {}, innerHTML: "", offsetWidth: 200, offsetHeight: 80 };
card._hoverChart({ clientX: dayX(1), clientY: 100 }, hoverBox, hoverSvg, wideTip, smoothCursor);
check(
  !(wideTip.style.left === `${dayX(1) + 16}px` && wideTip.style.top === "60px"),
  "tooltip is steered clear of the on-chart temperature readout",
);

// --- Bottom per-day summary pills (replaced device legend) ----------------
check(
  card._dayOrdinal("2026-12-01", "Tue") === "Tue 1st"
    && card._dayOrdinal("2026-12-02", "Wed") === "Wed 2nd"
    && card._dayOrdinal("2026-12-03", "Thu") === "Thu 3rd"
    && card._dayOrdinal("2026-12-04", "Fri") === "Fri 4th"
    && card._dayOrdinal("2026-12-11", "Fri") === "Fri 11th"
    && card._dayOrdinal("2026-12-12", "Sat") === "Sat 12th"
    && card._dayOrdinal("2026-12-13", "Sun") === "Sun 13th"
    && card._dayOrdinal("2026-12-21", "Mon") === "Mon 21st"
    && card._dayOrdinal("2026-12-22", "Tue") === "Tue 22nd"
    && card._dayOrdinal("2026-12-23", "Wed") === "Wed 23rd"
    && card._dayOrdinal("2026-12-24", "Thu") === "Thu 24th"
    && card._dayOrdinal("2026-12-26", "Sat") === "Sat 26th"
    && card._dayOrdinal("2026-12-31", "Thu") === "Thu 31st",
  "ordinal day labels use the correct st/nd/rd/th suffix",
);
const legend = card._legend(payload);
check((legend.match(/fc-day-pill/g) || []).length === 7, "one summary pill per forecast day");
check(legend.includes('class="fc-pill-label">FRI 11th<'), "per-day pill shows uppercase weekday and ordinal day");
check(!legend.includes("11/12/2026"), "per-day pills omit month and year");
check(!legend.includes("Usage") && !legend.includes("Mean</span>") && !legend.includes("Low</span>") && !legend.includes("High</span>"), "per-day pills drop the metric labels");
check(
  legend.includes('<div class="fc-day-kwh">12.50<span class="fc-day-kwh-unit">kWh</span></div>'),
  "per-day pill shows the forecast kWh value to the right without a label",
);
check(
  legend.includes('<div class="fc-day-temp">4.2°C–4.2°C · avg 4°C</div>'),
  "per-day pill shows the compact temperature range and rounded mean on the second row",
);
check(legend.includes("5.8°C–5.8°C · avg 6°C"), "per-day pill second row uses each day's temperature range and mean");
check(
  (legend.match(/class="fc-day-temp"/g) || []).length === 7,
  "every per-day pill reserves the second row so all seven stay the same height",
);
card._hass.states["sensor.deye_energy_dashboard_state"] = {
  entity_id: "sensor.deye_energy_dashboard_state",
  state: "ok",
  attributes: { power_flow_display: { date_format: "DD/MM" } },
};
check(card._legend(payload).includes('class="fc-pill-label">FRI 11th<'), "DD/MM date format does not alter the compact pill label");
delete card._hass.states["sensor.deye_energy_dashboard_state"];
check(card._legend(payload).includes('class="fc-pill-label">FRI 11th<'), "date format fallback does not alter the compact pill label");
const examplePill = card._legend({
  daily: [{
    date: "2026-12-24",
    weekday: "Thu",
    total: 17.45,
    mean_temp: 11,
    hourly_temps_c: [9.9, 10.4, 12.4],
  }],
});
check(
  examplePill.includes('<div class="fc-pill-label">THU 24th</div><div class="fc-day-kwh">17.45<span class="fc-day-kwh-unit">kWh</span></div>')
    && examplePill.includes('<div class="fc-day-temp">9.9°C–12.4°C · avg 11°C</div>'),
  "per-day pill renders 'THU 24th   17.45kWh' and '9.9°C–12.4°C · avg 11°C'",
);

// --- Yesterday versus forecast --------------------------------------------
const comparison = card._yesterdayComparison(payload);
check(comparison, "yesterday comparison must parse");
check(Math.abs(comparison.forecast - 15.2) < 1e-9, "comparison reads the hindcast total");
check(Math.abs(comparison.diff - 2.7) < 1e-9, "comparison difference");
check(comparison.higher === true && comparison.within === false, "actual was higher");
check(Math.abs(comparison.pct - 17.763) < 0.01, "comparison percentage");
check(card._tolerance(15.2) === 1.52, "tolerance follows a tenth of the forecast");
check(card._tolerance(1) === 0.5, "tolerance has a half kWh floor");
check(card._deltaText(comparison) === "2.70 kWh higher (18%)", "delta phrasing");

const actualPill = card._yesterdayPill(payload);
check(actualPill.includes("fc-pill-button"), "yesterday pill must be clickable");
check(actualPill.includes('aria-haspopup="dialog"'), "yesterday pill announces the overlay");
check(
  actualPill.includes("recorded actual · forecast 15.20 kWh"),
  "yesterday pill must show what was forecast"
);
check(actualPill.includes("2.70 kWh higher (18%)"), "yesterday pill must compare with the forecast");
check(actualPill.includes("fc-delta-high"), "a higher actual must use the higher tone");
check(actualPill.includes("View device detail"), "yesterday pill must offer the detail overlay");
check(actualPill.includes('class="fc-pill-head"'), "yesterday pill puts label and value on one compact top row");

const tomorrowPill = card._tomorrowPill(payload);
check(tomorrowPill.includes("Sat · Cloudy · avg 5.8 °C"), "tomorrow pill shows weekday, condition and temperature");
check(tomorrowPill.includes('icon="mdi:weather-cloudy"'), "tomorrow pill shows a weather condition icon");
check(tomorrowPill.includes("Top: Left AC 7.9 kWh"), "tomorrow pill shows the largest forecast item");
const tomorrowRangePill = card._tomorrowPill({
  tomorrow_total: 12,
  daily: [
    { weekday: "Fri" },
    { weekday: "Sun", condition: "rainy", mean_temp: 5.2, hourly_temps_c: [3.4, 7.1], devices: { left_ac: 8.4 } },
  ],
  devices: [{ key: "left_ac", label: "Left AC" }],
});
check(tomorrowRangePill.includes("Sun · Rainy · 3.4–7.1 °C"), "tomorrow pill prefers the hourly temperature range");
check(tomorrowRangePill.includes('icon="mdi:weather-rainy"'), "tomorrow pill icon follows the weather condition");
check(tomorrowRangePill.includes("Top: Left AC 8.4 kWh"), "tomorrow pill resolves the largest item label");
check(
  card._conditionIconHtml("sunny").includes('icon="mdi:weather-sunny"')
    && card._conditionIconHtml("partlycloudy").includes('icon="mdi:weather-partly-cloudy"')
    && card._conditionIconHtml("pouring").includes('icon="mdi:weather-pouring"')
    && card._conditionIconHtml("clear-night").includes('icon="mdi:weather-night"')
    && card._conditionIconHtml("unknown-weather").includes('icon="mdi:weather-cloudy"')
    && card._conditionIconHtml("") === "",
  "weather conditions map to representative MDI icons with a safe fallback",
);
const weekPill = card._weekPill(payload);
check(weekPill.includes("avg 11.8 kWh/day"), "next-7-days pill shows the daily average");
check(/3\.0–8\.0 °C · avg \d+\.\d °C/.test(weekPill), "next-7-days pill shows the temperature range and mean");
check(
  !weekPill.includes("P10") && !weekPill.includes("confidence") && !weekPill.includes("sum of daily bars"),
  "next-7-days pill removes the P10-P90/confidence text",
);
check(
  source.includes(".fc-pill { padding: 8px 10px;")
    && source.includes(".fc-pill-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }")
    && source.includes(".fc-pill-value { font-size: 19px;")
    && source.includes(".fc-weather-icon { --mdc-icon-size: 14px;"),
  "top forecast pills use the compact head-row layout and weather icons",
);

const closePayload = {
  ...payload,
  yesterday: {
    ...payload.yesterday,
    forecast: { ...payload.yesterday.forecast, total: 17.7 },
  },
};
const closeComparison = card._yesterdayComparison(closePayload);
check(closeComparison.within === true, "a small difference is in line with forecast");
check(card._deltaText(closeComparison) === "in line with forecast", "in-line phrasing");
check(card._yesterdayPill(closePayload).includes("fc-delta-ok"), "in-line pill tone");

const noForecastPayload = {
  ...payload,
  yesterday: { ...payload.yesterday, forecast: null },
};
check(card._yesterdayComparison(noForecastPayload) === null, "no hindcast means no comparison");
check(
  card._yesterdayPill(noForecastPayload).includes("no forecast"),
  "the pill says when no forecast is available"
);

const rows = card._yesterdayRows(payload);
const byKey = Object.fromEntries(rows.map((row) => [row.key, row]));
check(rows.length === 5, "one detail row per item");
check(byKey.left_ac.status === "Higher" && byKey.left_ac.tone === "high", "over-forecast item is higher");
check(Math.abs(byKey.left_ac.diff - 1.8) < 1e-9, "per-item difference");
check(byKey.unifi.status === "On forecast" && byKey.unifi.tone === "ok", "small differences are on forecast");
check(byKey.dryer.status === "On forecast", "within tolerance items are on forecast");
check(card._signed(byKey.left_ac.diff) === "+1.80", "signed difference for a higher actual");
check(card._signed(-0.6) === "-0.60", "signed difference for a lower actual");
check(card._signed(null) === "–", "missing difference renders a dash");

const noActualRows = card._yesterdayRows({
  devices: [{ key: "a", label: "A" }],
  yesterday: { devices: { a: null }, forecast: { devices: { a: 2 } } },
});
check(noActualRows[0].status === "No actual" && noActualRows[0].diff === null, "missing actual status");

const orphanRows = card._yesterdayRows({
  devices: [],
  yesterday: { devices: { ghost: 1.2 }, forecast: { devices: { ghost: 1.0 } } },
});
check(orphanRows.length === 1, "an item no longer configured still gets a row");
check(orphanRows[0].label === "ghost" && orphanRows[0].tone === "ok", "orphan row fallback label");

const modal = card._yesterdayModal(payload);
check(modal.includes('role="dialog"') && modal.includes("hidden"), "overlay must be hidden by default");
check(modal.includes("Yesterday: actual vs forecast"), "overlay title");
check(modal.includes("10/12/2026"), "overlay names yesterday with the full date stamp");
check(modal.includes("actual 5.6 °C"), "overlay shows yesterday's actual mean temperature");
check(modal.includes("forecast 4.7 °C"), "overlay shows yesterday's forecast mean temperature");
check(modal.includes("Left AC") && modal.includes("Higher"), "overlay marks the item above forecast");
check(
  modal.includes("Off forecast: Left AC (higher), Right &lt;AC&gt; &amp; &quot;co&quot; (higher)."),
  "overlay names the items that missed the forecast"
);
check(modal.includes("All items") && modal.includes("15.20") && modal.includes("17.90"), "overlay totals");
check(!modal.includes("undefined"), "overlay must not emit undefined");

check(card._yesterdayModal({ devices: [], yesterday: null }) === "", "no overlay without an actual day");
check(
  card
    ._yesterdayModal({
      devices: [],
      yesterday: { devices: { a: 1 }, forecast: null },
    })
    .includes("No forecast"),
  "the overlay flags a missing forecast"
);

// --- Render ---------------------------------------------------------------
card._lastSig = "";
card._render();
const html = card.innerHTML;
check(
  html.includes(".fc-heat-kwh { border: 1px solid rgba(118,166,190,.08); font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; }"),
  "heatmap cell numbers use a 10px semibold tabular font",
);
check(html.includes('class="fc-inline-legend"'), "render includes the compact chart legend");
check(html.includes('data-status="ok"'), "render must expose the status");
check(html.includes("Today"), "render must show the today pill");
check(html.includes("Yesterday"), "render must show the yesterday actual pill");
check(html.includes("recorded actual"), "yesterday pill must be labelled as actual");
check(html.includes("fc-pill-actual"), "yesterday pill must use the actual style");
check(html.includes("Forecast") || html.includes("forecast"), "yesterday pill must show the forecast");
check(html.includes('aria-controls="fc-yesterday-modal"'), "yesterday pill must control the overlay");
check(html.includes("fc-yesterday-modal"), "render must include the device detail overlay");
check(html.includes("Yesterday: actual vs forecast"), "render must include the overlay table");
check(html.includes(">Item<"), "overlay must list the items");
check(html.includes("Tomorrow"), "render must show the tomorrow pill");
check(html.includes("Top: Left AC 7.9 kWh"), "render must fill the tomorrow pill with forecast detail");
check(
  html.includes('icon="mdi:weather-rainy"') && html.includes('icon="mdi:weather-cloudy"'),
  "render must show weather icons for today and tomorrow",
);
check(html.includes("82.7"), "render must show the week total");
check(html.includes("avg 11.8 kWh/day"), "render must fill the next-7-days pill with summary detail");
check(!html.includes("fc-sub"), "render must not include the removed header subtitle");
check(!html.includes("fc-footer"), "render must not include the removed footer");
check(!html.includes("weather.home"), "render must not name the weather entity in removed header/footer");
check(!html.includes("sensor.apollo_probe"), "render must not name the history temperature probe");
check(!html.includes("60-day fit"), "render must not include the removed fit footer text");
check(html.includes("fc-chart"), "render must include the chart");

// --- Heatmap ---------------------------------------------------------------
const heatPayload = {
  daily: [
    {
      date: "2026-12-11",
      weekday: "Fri",
      total: 12.5,
      hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, temp_c: 4 + hour * 0.1, kwh: 0.5 })),
    },
    {
      date: "2026-12-12",
      weekday: "Sat",
      total: 0,
      hourly: [
        { hour: 0, temp_c: 5, kwh: 1.25 },
        { hour: 1, temp_c: 5.1, kwh: 2.5 },
      ],
    },
  ],
};
const heatHtml = card._heatmap(heatPayload);
check(
  !heatHtml.includes("fc-heat-foot") && !heatHtml.includes("cell colour = hourly temperature"),
  "heatmap no longer prints the footnote text between the table and the daily pills",
);
check(
  heatHtml.indexOf('<div class="fc-heat-surround">') < heatHtml.indexOf('<div class="fc-heat-head">')
    && heatHtml.indexOf('<div class="fc-heat-surround">') < heatHtml.indexOf('<div class="fc-heat-scroll">')
    && source.includes(".fc-heat-surround { background: linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,.01)); border-radius: 12px; border: 1px solid rgba(118,166,190,.16); padding: 10px; }"),
  "heatmap table sits inside a bordered surround like the chart",
);
check(
  heatHtml.includes('<div class="fc-heat-cell fc-heat-total-head">Total</div>'),
  "heatmap header must include a Total column",
);
check(
  Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"))
    .every((label) => heatHtml.includes(`<div class="fc-heat-cell fc-heat-hour">${label}</div>`)),
  "heatmap header must show all 24 hours",
);
check(
  heatHtml.indexOf(">Day<") < heatHtml.indexOf('fc-heat-total-head')
    && heatHtml.indexOf('fc-heat-total-head') < heatHtml.indexOf('fc-heat-hour">00<'),
  "heatmap Total column must sit after Day and before the hour columns",
);
check(heatHtml.includes('class="fc-heat-cell fc-heat-total"') && heatHtml.includes(">12.50<"), "heatmap row must show the daily total from row.total");
check(heatHtml.includes(">3.75<"), "heatmap row must fall back to summing hourly kWh for the daily total");
check(!card._heatmap({ daily: [] }).includes("fc-heat-total-head"), "empty heatmap must not show a Total column");
check(heatHtml.includes('<div class="fc-tip" aria-hidden="true" style="display:none"></div>'), "heatmap must contain a styled tooltip div");
check(
  heatHtml.includes('class="fc-heat-cell fc-heat-day" title="Fri 11/12/2026">Fri 11th<'),
  "heatmap Day column shows weekday and ordinal day, keeping the full date in the title",
);

// --- Mobile (transposed) heatmap ------------------------------------------
const mobileGridStart = heatHtml.indexOf("fc-heat-grid-mobile");
check(mobileGridStart > heatHtml.indexOf('<div class="fc-heat-grid">'), "mobile heatmap grid renders after the desktop grid");
const mobileGridHtml = heatHtml.slice(mobileGridStart);
check(
  mobileGridHtml.includes('grid-template-columns: 44px repeat(2, minmax(0, 1fr))'),
  "mobile heatmap uses one hour column plus one column per day",
);
check(
  mobileGridHtml.includes('<div class="fc-heat-cell fc-heat-corner">Hour</div>')
    && mobileGridHtml.includes('>Fri 11<span>12.50 kWh</span>')
    && mobileGridHtml.includes('>Sat 12<span>3.75 kWh</span>'),
  "mobile heatmap header shows short day labels with daily totals",
);
check(
  Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"))
    .every((label) => mobileGridHtml.includes(`<div class="fc-heat-cell fc-heat-hour-m">${label}</div>`)),
  "mobile heatmap shows all 24 hours as rows",
);
check(
  (heatHtml.match(/fc-heat-kwh/g) || []).length === 96,
  "mobile heatmap reuses the same 24x2 cell set as the desktop grid",
);
check(
  source.includes("@media (max-width: 640px)") && source.includes(".fc-heat-grid-mobile { display: grid; }")
    && source.includes(".fc-heat-grid { display: none; }") && source.includes(".fc-heat-grid-mobile { display: none; min-width: 0; width: 100%; touch-action: pan-y; }"),
  "mobile heatmap is shown only at or below 640px, with vertical page scrolling",
);
check(
  source.includes(".fc-heat-cell { min-height: 28px; font-size: 11px; }")
    && source.includes(".fc-heat-kwh { min-height: 28px; font-size: 11px; }"),
  "mobile heatmap cells use touch-friendly 28px rows",
);
check(
  heatHtml.includes('data-fc-h-day="Fri 11th" data-fc-h-date="2026-12-11" data-fc-h-hour="14" data-fc-h-kwh="0.50" data-fc-h-temp="5.4"'),
  "hour cells must carry the hover data attributes",
);
check(heatHtml.includes('data-fc-h-hour="2" data-fc-h-kwh=""'), "hours without a forecast must carry an empty kWh attribute");
const heatHoverCell = (attrs) => ({ getAttribute: (name) => attrs[name] });
const heatHoverBox = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 300 }) };
const heatHoverTip = { style: {}, innerHTML: "", offsetWidth: 180, offsetHeight: 60 };
card._hoverHeat(
  { clientX: 300, clientY: 120 },
  heatHoverBox,
  heatHoverTip,
  heatHoverCell({
    "data-fc-h-day": "Fri 11/12/2026",
    "data-fc-h-date": "2026-12-11",
    "data-fc-h-hour": "14",
    "data-fc-h-kwh": "0.50",
    "data-fc-h-temp": "5.4",
  })
);
check(heatHoverTip.innerHTML.includes("fc-tip-head"), "hovering an hour cell fills the heatmap tooltip");
check(heatHoverTip.innerHTML.includes("14:00–15:00"), "heatmap tooltip must show the hour range");
check(heatHoverTip.innerHTML.includes("0.50 kWh"), "heatmap tooltip must show the forecast kWh");
check(heatHoverTip.innerHTML.includes("5.4 °C"), "heatmap tooltip must show the hourly temperature");
check(heatHoverTip.style.display === "block" && heatHoverTip.style.left && heatHoverTip.style.top, "heatmap tooltip must be positioned and shown");
card._hoverHeat(
  { clientX: 300, clientY: 120 },
  heatHoverBox,
  heatHoverTip,
  heatHoverCell({
    "data-fc-h-day": "Sat 12/12",
    "data-fc-h-date": "2026-12-12",
    "data-fc-h-hour": "2",
    "data-fc-h-kwh": "",
    "data-fc-h-temp": "",
  })
);
check(heatHoverTip.innerHTML.includes("no forecast"), "hours without a forecast must say so in the tooltip");
check(!heatHoverTip.innerHTML.includes("°C"), "hours without a temperature must omit it from the tooltip");

// Elapsed (actual) cells label the temperature as recorded, not forecast.
card._hoverHeat(
  { clientX: 300, clientY: 120 },
  heatHoverBox,
  heatHoverTip,
  heatHoverCell({
    "data-fc-h-day": "Fri 11/12/2026",
    "data-fc-h-date": "2026-12-11",
    "data-fc-h-hour": "14",
    "data-fc-h-kwh": "0.75",
    "data-fc-h-temp": "6.1",
    "data-fc-h-temp-kind": "actual",
    "data-fc-h-kind": "actual",
  })
);
check(heatHoverTip.innerHTML.includes("Actual temp"), "actual cells must label the temperature as recorded");
check(heatHoverTip.innerHTML.includes("6.1 °C"), "actual cells must show the recorded temperature");
check(heatHoverTip.innerHTML.includes(">Actual<"), "actual cells must label the kWh row as Actual");
check(!heatHoverTip.innerHTML.includes("Temperature</span>"), "actual cells must not use the forecast temperature label");

// Explicit forecast kinds keep the forecast labels.
card._hoverHeat(
  { clientX: 300, clientY: 120 },
  heatHoverBox,
  heatHoverTip,
  heatHoverCell({
    "data-fc-h-day": "Fri 11/12/2026",
    "data-fc-h-date": "2026-12-11",
    "data-fc-h-hour": "14",
    "data-fc-h-kwh": "0.50",
    "data-fc-h-temp": "5.4",
    "data-fc-h-temp-kind": "forecast",
    "data-fc-h-kind": "forecast",
  })
);
check(heatHoverTip.innerHTML.includes("Temperature</span>"), "forecast cells must label the temperature as Temperature");
check(heatHoverTip.innerHTML.includes(">Forecast<"), "forecast cells must label the kWh row as Forecast");

// Past hours of today use recorded actuals, including the recorded temperature.
const todayIso = card._todayIso();
const actualHeatHtml = card._heatmap({
  daily: [{
    date: todayIso,
    weekday: "Mon",
    total: 0,
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, temp_c: 5 + hour * 0.1, kwh: 0.5 })),
  }],
  today_detail: {
    date: todayIso,
    current_hour: 10,
    hourly_actual: [{ hour: 9, kwh: 1.25 }],
    hourly_actual_temp: { "9": 3.2 },
  },
});
check(
  actualHeatHtml.includes(`data-fc-h-date="${todayIso}" data-fc-h-hour="9" data-fc-h-kwh="1.25" data-fc-h-temp="3.2" data-fc-h-temp-kind="actual" data-fc-h-kind="actual"`),
  "past hours must use recorded actual kWh/temperature with actual kinds",
);
check(
  actualHeatHtml.includes('data-fc-h-hour="10" data-fc-h-kwh="0.50" data-fc-h-temp="6.0" data-fc-h-temp-kind="forecast" data-fc-h-kind="forecast"'),
  "the current hour must stay forecast",
);
const deviceActualHtml = card._heatmap({
  devices: [
    { key: "left_ac", label: "Left AC", color_dark: "#38BDF8", color_light: "#0284C7" },
    { key: "unifi", label: "UniFi", color_dark: "#2DD4BF", color_light: "#0D9488" },
  ],
  daily: [{
    date: todayIso,
    weekday: "Mon",
    total: 0,
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, temp_c: 5 + hour * 0.1, kwh: 0.5 })),
  }],
  today_detail: {
    date: todayIso,
    current_hour: 10,
    hourly_actual: [{ hour: 9, kwh: 1.25, devices: { left_ac: 1.1, unifi: 0.15 } }],
    hourly_actual_temp: { "9": 3.2 },
  },
});
const deviceCell = deviceActualHtml.match(/data-fc-h-hour="9"[^>]*>/);
check(
  deviceCell && deviceCell[0].includes("data-fc-h-actual-devices="),
  "elapsed hour cells carry the per-device actual breakdown",
);
card._hass.themes = { darkMode: true };
card._hoverHeat(
  { clientX: 300, clientY: 120 },
  heatHoverBox,
  heatHoverTip,
  heatHoverCell({
    "data-fc-h-day": "Mon 24th",
    "data-fc-h-date": todayIso,
    "data-fc-h-hour": "9",
    "data-fc-h-kwh": "1.25",
    "data-fc-h-temp": "3.2",
    "data-fc-h-temp-kind": "actual",
    "data-fc-h-kind": "actual",
    "data-fc-h-actual-devices": JSON.stringify([
      ["left_ac", "Left AC", "#38BDF8", 1.1],
      ["unifi", "UniFi", "#2DD4BF", 0.15],
    ]),
  })
);
check(
  heatHoverTip.innerHTML.includes('style="background:#38BDF8"')
    && heatHoverTip.innerHTML.includes(">Left AC</span>")
    && heatHoverTip.innerHTML.includes("1.10 kWh")
    && heatHoverTip.innerHTML.includes('style="background:#2DD4BF"')
    && heatHoverTip.innerHTML.includes(">UniFi</span>")
    && heatHoverTip.innerHTML.includes("0.15 kWh"),
  "elapsed-hour hover lists per-device actual consumption with graph colours and names",
);
delete card._hass.themes;
const currentHourNoTempHtml = card._heatmap({
  daily: [{
    date: todayIso,
    weekday: "Mon",
    total: 0,
    mean_temp: 9,
    hourly: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      temp_c: hour === 10 ? null : 10,
      kwh: 0.5,
    })),
  }],
  today_detail: { date: todayIso, current_hour: 10 },
});
const currentCell = currentHourNoTempHtml.match(/<div class="fc-heat-cell fc-heat-kwh fc-heat-current"[^>]*>/);
check(currentCell !== null, "the current-hour cell carries the active fc-heat-current marker");
check(
  currentCell && currentCell[0].includes(`background:${card._heatTempColor(10)}`),
  "a current hour without a forecast temperature still gets a temperature background",
);
check(
  source.includes(".fc-heat-current { animation: fc-heat-current-pulse"),
  "the current-hour cell pulses to show it is active",
);
check(
  card._dayTotal({ total: 17.221, hourly: [{ kwh: 0.1 }] }) === 17.221
    && Math.abs(card._dayTotal({ hourly: [{ kwh: 0.1 }, { kwh: 0.2 }] }) - 0.3) < 1e-9
    && Number.isNaN(card._dayTotal({})),
  "_dayTotal prefers the published total and falls back to the hourly sum",
);
const agreementPayload = {
  daily: [{
    date: todayIso,
    weekday: "Thu",
    total: 17.221,
    mean_temp: 11,
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, temp_c: 10, kwh: 0.7166 })),
  }],
};
const agreementHeat = card._heatmap(agreementPayload);
const agreementLegend = card._legend(agreementPayload);
check(
  agreementHeat.includes('class="fc-heat-cell fc-heat-total" title=') && agreementHeat.includes(">17.22<")
    && agreementLegend.includes(">17.22<"),
  "heatmap Total column and bottom pills show the same 2-decimal day total",
);
check(!html.includes("undefined"), "render must not emit undefined");

// --- Heatmap temperature palette, elapsed glow and theme styling -----------
check(
  card._heatTempColor(-20) === "#08519C"
    && card._heatTempColor(0) === "#68A6CF"
    && card._heatTempColor(20) === "#FED382"
    && card._heatTempColor(40) === "#E31A1C",
  "heatmap palette anchors match the °C to hex table",
);
check(
  card._heatTempColor(-11) === "#08519C"
    && card._heatTempColor(15) === "#F6F5B6"
    && card._heatTempColor(39) === "#E31A1C"
    && card._heatTempColor(-9) === "#0E58A1"
    && card._heatTempColor(29) === "#E72F23",
  "heatmap palette covers intermediate temperatures",
);
check(
  card._heatTempColor(-30) === "#08519C"
    && card._heatTempColor(50) === "#E31A1C"
    && card._heatTempColor(null) === null
    && card._heatTempColor("n/a") === null,
  "heatmap palette clamps outside -20..40 °C and rejects missing values",
);
check(
  card._heatTextOn("#08519C", -20).color === "#FFFFFF"
    && card._heatTextOn("#2D7DBA", -4).color === "#FFFFFF"
    && card._heatTextOn("#3585BE", -3).color === "#111827"
    && card._heatTextOn("#F6F5B6", 15).color === "#111827"
    && card._heatTextOn("#EB452A", 28).color === "#111827"
    && card._heatTextOn("#E72F23", 29).color === "#FFFFFF"
    && card._heatTextOn("#E31A1C", 40).color === "#FFFFFF",
  "heatmap cell text is white at -20..-4 and 29..40 °C, dark at -3..28 °C",
);
const paletteHtml = card._heatmap({
  daily: [{
    date: "2026-12-13",
    weekday: "Sun",
    total: 0,
    hourly: [
      { hour: 0, temp_c: -20, kwh: 0.1 },
      { hour: 1, temp_c: 0, kwh: 2.5 },
      { hour: 2, temp_c: 20, kwh: 0.1 },
      { hour: 3, temp_c: 40, kwh: 2.5 },
    ],
  }],
});
check(
  paletteHtml.includes("background:#08519C;color:#FFFFFF")
    && paletteHtml.includes("background:#68A6CF;color:#111827")
    && paletteHtml.includes("background:#FED382;color:#111827")
    && paletteHtml.includes("background:#E31A1C;color:#FFFFFF"),
  "heatmap cell backgrounds follow hourly temperature, not kWh intensity",
);
check(paletteHtml.includes('class="fc-heat fc-heat-light"'), "heatmap defaults to light theme classes");
const pastCell = actualHeatHtml.match(/class="fc-heat-cell fc-heat-kwh fc-heat-past" style="([^"]+)"[^>]*data-fc-h-hour="9"/);
check(
  pastCell && pastCell[1].includes(`background:${card._heatTempColor(3.2)};`)
    && pastCell[1].includes("text-shadow:0 0 4px ")
    && !pastCell[1].includes("rgba(120,138,152"),
  "elapsed hours keep the temperature background and glow instead of greying out",
);
check(
  source.includes("background: #F1F5F9; color: #0F172A;")
    && source.includes("border: 1.5px solid #CBD5E1;")
    && source.includes("background: #0B1220; color: #F8FAFC; border-color: #334155;"),
  "heatmap header cells are fully bordered on all sides in light and dark themes",
);
check(
  source.includes("background: #F8FAFC; color: #1E293B; border: 1.5px solid #CBD5E1;")
    && source.includes("background: #111827; color: #E2E8F0; border-color: #334155;"),
  "heatmap Day and Total cells use the specified light and dark colours",
);
check(
  source.includes("box-shadow: 2px 0 6px rgba(0, 0, 0, 0.12);"),
  "sticky left header and Day cells carry the faint drop shadow",
);
card._hass.themes = { darkMode: true };
check(card._heatmap(heatPayload).includes('class="fc-heat fc-heat-dark"'), "HA darkMode selects dark heatmap theme");
card._hass.themes = { darkMode: false };
card._lastSig = "";
card._render();
check(card.innerHTML.includes('class="fc-heat fc-heat-light"'), "render uses light heatmap theme");
card._hass.themes = { darkMode: true };
card._render();
check(card.innerHTML.includes('class="fc-heat fc-heat-dark"'), "toggling HA darkMode rerenders the heatmap in dark theme");
const darkChart = card._chart(payload);
check(
  darkChart.includes('stroke="#FEF3C7" stroke-width="1.3"') && darkChart.includes('style="--fc-temp:#FEF3C7"'),
  "dark mode draws the temperature line in cream",
);
delete card._hass.themes;

// --- Elapsed-hour hover: actual + forecast values and prediction tone ------
const todayActualForecast = card._heatmap({
  daily: [{
    date: todayIso,
    weekday: "Mon",
    total: 0,
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, temp_c: 8.7 + hour * 0.1, kwh: 2.2 })),
  }],
  today_detail: {
    date: todayIso,
    current_hour: 3,
    hourly_actual: [{ hour: 1, kwh: 1.2 }],
    hourly_actual_temp: { "1": 8.0 },
  },
});
check(
  todayActualForecast.includes(`data-fc-h-date="${todayIso}" data-fc-h-hour="1" data-fc-h-kwh="1.20" data-fc-h-temp="8.0" data-fc-h-temp-kind="actual" data-fc-h-kind="actual" data-fc-h-fc-kwh="2.20" data-fc-h-fc-temp="8.8"`),
  "elapsed cells carry both actual and forecast kWh/temperature attributes",
);
const toneTip = { style: {}, innerHTML: "", offsetWidth: 200, offsetHeight: 70 };
const toneCell = (actual, forecast, actualTemp = "8.0", forecastTemp = "8.7") => heatHoverCell({
  "data-fc-h-day": "Mon 24th",
  "data-fc-h-hour": "1",
  "data-fc-h-kwh": String(actual),
  "data-fc-h-fc-kwh": String(forecast),
  "data-fc-h-temp": actualTemp,
  "data-fc-h-fc-temp": forecastTemp,
  "data-fc-h-temp-kind": "actual",
  "data-fc-h-kind": "actual",
});
card._hass.themes = { darkMode: false };
card._hoverHeat({ clientX: 300, clientY: 120 }, heatHoverBox, toneTip, toneCell(1.2, 2.2));
check(
  toneTip.innerHTML.includes("Actual/ Forecast")
    && toneTip.innerHTML.includes("1.2kWh/2.2kWh")
    && toneTip.innerHTML.includes("Actual/ Forecast temp")
    && toneTip.innerHTML.includes("8.0°C/8.7°C"),
  "elapsed-hour hover shows actual and forecast kWh and temperature together",
);
check(toneTip.style.background === "#4C1D95" && toneTip.style.color === "#DDD6FE", "light over-predicted tooltip uses the same deep violet as dark mode");
card._hass.themes = { darkMode: true };
card._hoverHeat({ clientX: 300, clientY: 120 }, heatHoverBox, toneTip, toneCell(1.2, 2.2));
check(toneTip.style.background === "#4C1D95" && toneTip.style.color === "#DDD6FE", "dark over-predicted tooltip uses deep violet");
card._hass.themes = { darkMode: false };
card._hoverHeat({ clientX: 300, clientY: 120 }, heatHoverBox, toneTip, toneCell(2.2, 1.2));
check(toneTip.style.background === "#134E4A" && toneTip.style.color === "#99F6E4", "light under-predicted tooltip uses the same deep teal as dark mode");
card._hass.themes = { darkMode: true };
card._hoverHeat({ clientX: 300, clientY: 120 }, heatHoverBox, toneTip, toneCell(2.2, 1.2));
check(toneTip.style.background === "#134E4A" && toneTip.style.color === "#99F6E4", "dark under-predicted tooltip uses deep teal");
card._hoverHeat({ clientX: 300, clientY: 120 }, heatHoverBox, toneTip, toneCell(1.5, 1.5));
check(toneTip.style.background === "" && toneTip.style.color === "", "matching actual and forecast keeps the default tooltip styling");
delete card._hass.themes;
card._hoverHeat({ clientX: 300, clientY: 120 }, heatHoverBox, toneTip, heatHoverCell({
  "data-fc-h-day": "Fri 11th",
  "data-fc-h-hour": "14",
  "data-fc-h-kwh": "0.50",
  "data-fc-h-temp": "5.4",
}));
check(toneTip.style.background === "" && toneTip.style.color === "", "forecast-only cells keep the default tooltip styling");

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
// --- Today pill / overlay (actual so far + remaining forecast) ----------------
const todayDetailPayload = JSON.parse(JSON.stringify(payload));
todayDetailPayload.today_total = 13.05;
todayDetailPayload.today_detail = {
  date: "2025-12-11",
  actual_so_far: { devices: { left_ac: 2.0, right_ac: 1.5, dryer: 0.2, shed: 0.1, unifi: 0.1 }, total: 3.9 },
  forecast_remaining: { devices: { left_ac: 4.1, right_ac: 2.0, dryer: 0.8, shed: 0.8, unifi: 0.45 }, total: 8.15 },
  forecast_full_day: { devices: { left_ac: 6.0, right_ac: 3.5, dryer: 1.0, shed: 1.0, unifi: 0.55 }, total: 12.05 },
  blended: { devices: { left_ac: 6.1, right_ac: 3.5, dryer: 1.0, shed: 0.9, unifi: 0.55 }, total: 12.05 },
  calc_mode: "hourly",
  temperature: 4.7,
  actual_temperature: 5.1,
};
const todayPill = card._todayPill(todayDetailPayload);
check(todayPill.includes("fc-pill-today"), "today pill class present");
check(todayPill.includes("fc-pill-button"), "today pill is clickable");
check(todayPill.includes("3.90") && todayPill.includes("so far"), "today pill shows actual so far value");
check(todayPill.includes("8.15 kWh remaining"), "today pill shows remaining forecast");
check(todayPill.includes("12.05 kWh projected"), "today pill shows projected blended total");
check(todayPill.includes('class="fc-pill-head"'), "today pill puts label and value on one compact top row");
check(
  todayPill.includes('icon="mdi:weather-rainy"') && todayPill.includes("Rainy · avg 4.2 °C"),
  "today pill shows the weather condition and icon",
);
check(
  todayPill.includes("+ 8.15 kWh remaining · 12.05 kWh projected"),
  "today pill combines remaining and projected totals on one line",
);
check(todayPill.includes("View actual + remaining detail"), "today pill offers detail overlay");
check(
  todayPill.includes('class="fc-today-progress"')
    && todayPill.includes('class="fc-today-progress-fill" style="width:32.4%"')
    && todayPill.includes('aria-valuetext="3.90 kWh of 12.05 kWh projected"'),
  "today pill shows a proportional progress bar for actual vs projected usage",
);
const exampleTodayPill = card._todayPill({
  today_detail: {
    actual_so_far: { total: 7.89 },
    forecast_remaining: { total: 10.12 },
    blended: { total: 18.01 },
  },
});
check(
  exampleTodayPill.includes('class="fc-today-progress-fill" style="width:43.8%"'),
  "today progress bar renders 7.89 kWh so far out of 18.01 kWh projected as 43.8%",
);

const todayModal = card._todayModal(todayDetailPayload);
check(todayModal.includes("Today: actual so far + forecast for remaining day"), "today overlay title");
check(
  todayModal.includes('class="fc-modal-panel fc-modal-panel-today"')
    && source.includes(".fc-modal-panel-today { width: min(700px, 100%); }"),
  "today overlay panel is only slightly wider than the shared modal panel to avoid desktop column gaps",
);
check(
  todayModal.includes('class="fc-table-scroll"')
    && source.includes(".fc-table-scroll { overflow-x: auto;"),
  "modal tables scroll horizontally inside the panel instead of widening it on mobile",
);
check(
  source.includes(".fc-modal-panel { position: relative; width: min(680px, 100%); max-width: 100%; min-width: 0;")
    && source.includes("overflow-y: auto; overflow-x: hidden;")
    && source.includes("@media (max-width: 520px) {\n            .fc-pill-value { font-size: 18px; }\n            .fc-modal { padding: 10px; }"),
  "today overlay is constrained to the viewport on mobile with compact spacing",
);
check(
  todayModal.includes("Item")
    && todayModal.includes("Full Day<br>Forecast")
    && todayModal.includes("Actual<br>so far")
    && todayModal.includes("Forecasted<br>remaining")
    && todayModal.includes("Potential<br>Difference")
    && todayModal.includes("Status"),
  "today overlay columns use two-line headers to keep the table compact",
);
check(todayModal.includes("All items") && todayModal.includes("3.90") && todayModal.includes("8.15") && todayModal.includes("12.05"), "today overlay totals row");
check(todayModal.includes("Left AC"), "today overlay includes device row");
check(todayModal.includes("actual 5.1 °C"), "today overlay shows actual temperature");
check(todayModal.includes("forecast mean 4.7 °C"), "today overlay shows forecast temperature");
check(
  todayModal.includes("Potential Difference = (actual so far + forecasted remaining) − full-day forecast")
    && todayModal.includes("Status uses the same tolerance as Yesterday"),
  "today overlay explains potential difference and status",
);
// Every item's projected total lands within tolerance, so the summary reports that.
check(typeof card._todaySummary === "function", "today summary helper exists");
const todayRows = card._todayRows(todayDetailPayload);
const todayLeft = todayRows.find((row) => row.key === "left_ac");
check(todayLeft && Math.abs(todayLeft.difference - 0.1) < 1e-9 && todayLeft.tone === "ok", "today rows compare projected total with full-day forecast");
check(
  card._todaySummary(todayRows).includes("within tolerance of its full-day forecast"),
  "today summary reports all items within tolerance",
);
check(card._todayModal({ today_detail: null }) === "", "no today overlay without detail");

card._hass.states["sensor.custom_week"] = {
  entity_id: "sensor.custom_week",
  state: "unavailable",
  attributes: {},
};
card._lastSig = "";
card._render();
check(card.innerHTML.includes("fc-root"), "unavailable state must still render");

console.log(`forecast card: ${checkCount} checks passed`);
