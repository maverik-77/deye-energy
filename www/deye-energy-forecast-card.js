// Resource revision: v=0.8.3.22
const FORECAST_PALETTE = ["#5bc0ff", "#bc63ff", "#f6a619", "#7ee22d", "#ff7a45", "#42d4c4"];
const FORECAST_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

// Default theme-aware bar colours for the known Home items; overridden by the
// per-item Dark colour / Light colour chosen in Power Flow -> Home.
const FORECAST_DEVICE_COLORS = {
  left_ac: { dark: "#38BDF8", light: "#0284C7" },
  right_ac: { dark: "#6366F1", light: "#4F46E5" },
  unifi: { dark: "#2DD4BF", light: "#0D9488" },
  washing: { dark: "#FBBF24", light: "#D97706" },
  washing_machine: { dark: "#FBBF24", light: "#D97706" },
  washer: { dark: "#FBBF24", light: "#D97706" },
  dryer: { dark: "#FB7185", light: "#E11D48" },
};

// Hourly temperature colours, indexed by (rounded °C + 20), covering -20..40 °C.
// Hourly temperature palette, indexed by (rounded °C + 20), covering
// -20..40 °C. Flat #08519C below -8 °C and flat #E31A1C from 30 °C.
const FORECAST_HEAT_TEMP_PALETTE = [
  "#08519C", "#08519C", "#08519C", "#08519C", "#08519C", "#08519C", "#08519C", "#08519C", "#08519C", "#08519C",
  "#08519C", "#0E58A1", "#145FA5", "#1A67AB", "#206EAF", "#2776B5", "#2D7DBA", "#3585BE", "#4790C4", "#569BC9",
  "#68A6CF", "#78B1D4", "#87BBD9", "#99C7DF", "#A4CEDB", "#ADD4D1", "#B6D9C8", "#BEDFBF", "#C8E5B5", "#D0EAAC",
  "#D9F0A3", "#DFF1A7", "#E4F2AA", "#EAF3AE", "#F0F4B2", "#F6F5B6", "#FBF6BA", "#FFF4B7", "#FFE8A4", "#FFDF94",
  "#FED382", "#FECA72", "#FEC062", "#FEB450", "#FBA247", "#F7893F", "#F37338", "#EF5E31", "#EB452A", "#E72F23",
  "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C", "#E31A1C",
  "#E31A1C",
];

// A device is called out as off forecast when it differs by more than half a
// kWh and more than a tenth of its forecast.
const FORECAST_TOLERANCE_KWH = 0.5;
const FORECAST_TOLERANCE_FRACTION = 0.1;

const FORECAST_STATUS = {
  ok: "",
  no_weather: "Waiting for the daily weather forecast before the next refit.",
  insufficient_history: "Not enough complete daily history yet — the figures use the days available.",
  error: "The forecast could not be updated. The previous values are shown when available.",
  unavailable: "The forecast sensors have not published a value yet.",
};

const FORECAST_CONDITION_LABELS = {
  "clear-night": "Clear night",
  partlycloudy: "Partly cloudy",
  "partly-cloudy": "Partly cloudy",
  rainy: "Rainy",
  snowy: "Snowy",
  fog: "Fog",
  windy: "Windy",
  lightning: "Thunderstorms",
  "lightning-rainy": "Thunderstorms",
  pouring: "Heavy rain",
  hail: "Hail",
  sunny: "Sunny",
  cloudy: "Cloudy",
};

const FORECAST_CONDITION_ICONS = {
  "clear-night": "mdi:weather-night",
  partlycloudy: "mdi:weather-partly-cloudy",
  "partly-cloudy": "mdi:weather-partly-cloudy",
  sunny: "mdi:weather-sunny",
  cloudy: "mdi:weather-cloudy",
  rainy: "mdi:weather-rainy",
  pouring: "mdi:weather-pouring",
  snowy: "mdi:weather-snowy",
  fog: "mdi:weather-fog",
  windy: "mdi:weather-windy",
  lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy",
  hail: "mdi:weather-hail",
};

const FORECAST_CONDITION_ICON_COLORS = {
  "clear-night": "#a5b4fc",
  partlycloudy: "#ffd166",
  "partly-cloudy": "#ffd166",
  sunny: "#ffd166",
  cloudy: "#9eb8c8",
  rainy: "#5bc0ff",
  pouring: "#5bc0ff",
  snowy: "#cfe8ff",
  fog: "#b0b8c0",
  windy: "#8fd0ff",
  lightning: "#ffb74d",
  "lightning-rainy": "#ffb74d",
  hail: "#8fd0ff",
};

export class DeyeEnergyForecastCard extends HTMLElement {
  constructor() {
    super();
    this._hass = null;
    this._config = {};
    this._lastSig = "";
    this._heatInitialScrollDone = false;
  }

  static getStubConfig() {
    return { title: "Deye Energy Forecast" };
  }

  getCardSize() {
    return 8;
  }

  setConfig(config) {
    this._config = config || {};
    this._lastSig = "";
    this._render();
  }

  disconnectedCallback() {
    this._lastSig = "";
    this._chartModel = null;
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _entities() {
    const config = this._config || {};
    return {
      week: config.entity || "sensor.deye_energy_power_forecast_7_days",
      today: config.today_entity || "sensor.deye_energy_power_forecast_today",
      tomorrow: config.tomorrow_entity || "sensor.deye_energy_power_forecast_tomorrow",
    };
  }

  _number(entityId) {
    const state = this._hass && this._hass.states ? this._hass.states[entityId] : null;
    if (!state) return null;
    const raw = String(state.state);
    if (raw === "" || raw === "unknown" || raw === "unavailable") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }

  _payload() {
    if (!this._hass || !this._hass.states) return null;
    const ids = this._entities();
    const state = this._hass.states[ids.week];
    if (!state) return null;
    const attrs = state.attributes || {};
    const daily = Array.isArray(attrs.daily) ? attrs.daily : [];
    const devices = Array.isArray(attrs.devices) ? attrs.devices : [];
    const yesterday =
      attrs.yesterday && typeof attrs.yesterday === "object" ? attrs.yesterday : null;
    return {
      status: String(attrs.status || "unavailable"),
      daily,
      devices,
      totals: attrs.totals || {},
      yesterday,
      today_detail:
        attrs.today_detail && typeof attrs.today_detail === "object" ? attrs.today_detail : null,
      week_total:
        this._number(ids.week) !== null
          ? this._number(ids.week)
          : Number.isFinite(Number(attrs.week_total))
          ? Number(attrs.week_total)
          : null,
      week_p10_kwh: Number.isFinite(Number(attrs.week_p10_kwh)) ? Number(attrs.week_p10_kwh) : null,
      week_p90_kwh: Number.isFinite(Number(attrs.week_p90_kwh)) ? Number(attrs.week_p90_kwh) : null,
      confidence: attrs.confidence || "",
      today_total: this._number(ids.today),
      tomorrow_total: this._number(ids.tomorrow),
      errors: Array.isArray(attrs.errors) ? attrs.errors : [],
    };
  }

  _colors(devices) {
    const dark = this._isDarkMode();
    const mode = dark ? "dark" : "light";
    const field = dark ? "color_dark" : "color_light";
    const colors = {};
    devices.forEach((device, index) => {
      const key = String(device && device.key ? device.key : index);
      const configured = String((device && device[field]) || "").trim();
      const fallback = (FORECAST_DEVICE_COLORS[key] && FORECAST_DEVICE_COLORS[key][mode]) || "";
      colors[key] = FORECAST_HEX_COLOR.test(configured)
        ? configured
        : FORECAST_HEX_COLOR.test(fallback)
        ? fallback
        : FORECAST_PALETTE[index % FORECAST_PALETTE.length];
    });
    return colors;
  }

  _powerFlowDisplay() {
    const states = this._hass?.states || {};
    const entry = Object.entries(states).find(
      ([id, state]) => id.startsWith("sensor.") && id.endsWith("_dashboard_state") && state?.attributes?.power_flow_display
    );
    const source = entry?.[1]?.attributes?.power_flow_display;
    return source && typeof source === "object" && !Array.isArray(source) ? source : {};
  }

  // Same artwork source as the power-flow card: Inverter Configuration ->
  // Power Flow -> General -> Node artwork -> Artwork source. "sun" follows
  // sunrise/sunset; anything else follows the Home Assistant theme, and a
  // missing sun.sun state falls back to the theme.
  _isDarkMode() {
    const display = this._powerFlowDisplay();
    const mode = String(display.artwork_mode || "theme").toLowerCase();
    const themeDark = !!(this._hass && this._hass.themes && this._hass.themes.darkMode);
    if (mode !== "sun") return themeDark;
    const sunState = String(this._hass?.states?.["sun.sun"]?.state || "").toLowerCase();
    if (sunState === "above_horizon") return false;
    if (sunState === "below_horizon") return true;
    return themeDark;
  }

  _esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  _fixed(value, digits = 1) {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(digits) : "–";
  }

  _pill(label, value, notes, actual = false, extra = "") {
    const number = Number(value);
    const display = Number.isFinite(number) ? number.toFixed(1) : "–";
    const items = Array.isArray(notes) ? notes : [notes];
    const noteHtml = items
      .filter((note) => (
        note !== null &&
        note !== undefined &&
        (typeof note === "object" || String(note) !== "")
      ))
      .map((note) => {
        if (note && typeof note === "object" && typeof note.html === "string") {
          return note.html;
        }
        return `<div class="fc-pill-note">${this._esc(note)}</div>`;
      })
      .join("");
    return `
      <div class="fc-pill${actual ? " fc-pill-actual" : ""}">
        <div class="fc-pill-head">
          <div class="fc-pill-label">${this._esc(label)}</div>
          <div class="fc-pill-value">${this._esc(display)}<span class="fc-pill-unit">kWh</span></div>
        </div>
        ${noteHtml}
        ${extra}
      </div>`;
  }

  _dayTemps(row) {
    const rawMean = row && row.mean_temp;
    const mean = rawMean === null || rawMean === undefined || rawMean === "" ? NaN : Number(rawMean);
    const hourly = Array.isArray(row && row.hourly_temps_c) ? row.hourly_temps_c : [];
    const hourlyNums = hourly
      .filter((value) => value !== null && value !== undefined && value !== "")
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));
    const hasHourly = hourlyNums.length > 0;
    return {
      low: hasHourly ? Math.min(...hourlyNums) : mean,
      high: hasHourly ? Math.max(...hourlyNums) : mean,
      mean,
    };
  }

  _conditionIconHtml(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const key = raw.toLowerCase();
    const icon = FORECAST_CONDITION_ICONS[key] || "mdi:weather-cloudy";
    const color = FORECAST_CONDITION_ICON_COLORS[key] || "#9eb8c8";
    return `<ha-icon class="fc-weather-icon" icon="${this._esc(icon)}" style="color:${this._esc(color)};"></ha-icon>`;
  }

  _conditionLabel(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const mapped = FORECAST_CONDITION_LABELS[raw.toLowerCase()];
    if (mapped) return mapped;
    const clean = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    return clean ? `${clean.charAt(0).toUpperCase()}${clean.slice(1)}` : "";
  }

  _dayTempText(row) {
    const temps = this._dayTemps(row);
    if (
      Number.isFinite(temps.low) &&
      Number.isFinite(temps.high) &&
      Math.abs(temps.high - temps.low) > 0.05
    ) {
      return `${this._fixed(temps.low, 1)}–${this._fixed(temps.high, 1)} °C`;
    }
    const avg = Number.isFinite(temps.mean)
      ? temps.mean
      : Number.isFinite(temps.low)
      ? temps.low
      : NaN;
    return Number.isFinite(avg) ? `avg ${this._fixed(avg, 1)} °C` : "";
  }

  _weatherNote(row, includeWeekday = false) {
    const parts = [];
    if (includeWeekday && row && row.weekday) parts.push(row.weekday);
    const condition = this._conditionLabel(row && row.condition);
    if (condition) parts.push(condition);
    const tempText = this._dayTempText(row);
    if (tempText) parts.push(tempText);
    const text = parts.join(" · ");
    if (!text) return "";
    return `<div class="fc-pill-note fc-weather-line">${this._conditionIconHtml(row && row.condition)}<span>${this._esc(text)}</span></div>`;
  }

  _todayRow(payload) {
    const daily = payload && Array.isArray(payload.daily) ? payload.daily : [];
    const detailDate = payload && payload.today_detail ? payload.today_detail.date : "";
    if (detailDate) {
      const matched = daily.find((row) => row && row.date === detailDate);
      if (matched) return matched;
    }
    return daily[0] || null;
  }

  _topDeviceText(row, devices) {
    const values = row && row.devices && typeof row.devices === "object" ? row.devices : {};
    const labels = new Map(
      (Array.isArray(devices) ? devices : []).map((device) => [
        String(device && device.key ? device.key : ""),
        String(device && device.label ? device.label : device && device.key ? device.key : ""),
      ])
    );
    let best = null;
    Object.entries(values).forEach(([key, raw]) => {
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= 0) return;
      if (!best || value > best.value) best = { key, value };
    });
    if (!best) return "";
    return `Top: ${labels.get(best.key) || best.key} ${this._fixed(best.value, 1)} kWh`;
  }

  _tomorrowPill(payload) {
    const row = payload && payload.daily && payload.daily.length > 1 ? payload.daily[1] : null;
    if (!row) {
      return this._pill("Tomorrow", payload ? payload.tomorrow_total : null, "next day");
    }
    const meta = this._weatherNote(row, true);
    const top = this._topDeviceText(row, payload.devices || []);
    return this._pill("Tomorrow", payload.tomorrow_total, [meta ? { html: meta } : "", top]);
  }

  _weekPill(payload) {
    const daily = payload && Array.isArray(payload.daily) ? payload.daily : [];
    const weekTotal = Number(payload && payload.week_total);
    const avgKwh = Number.isFinite(weekTotal) && daily.length ? weekTotal / daily.length : NaN;
    const dayTemps = daily.map((row) => this._dayTemps(row));
    const lows = dayTemps.map((entry) => entry.low).filter((value) => Number.isFinite(value));
    const highs = dayTemps.map((entry) => entry.high).filter((value) => Number.isFinite(value));
    const means = dayTemps.map((entry) => entry.mean).filter((value) => Number.isFinite(value));
    const low = lows.length ? Math.min(...lows) : NaN;
    const high = highs.length ? Math.max(...highs) : NaN;
    const avgTemp = means.length
      ? means.reduce((sum, value) => sum + value, 0) / means.length
      : lows.length && highs.length
      ? (Math.min(...lows) + Math.max(...highs)) / 2
      : NaN;
    const avgText = Number.isFinite(avgKwh) ? `avg ${this._fixed(avgKwh, 1)} kWh/day` : "";
    let tempText = "";
    if (Number.isFinite(low) && Number.isFinite(high)) {
      tempText = `${this._fixed(low, 1)}–${this._fixed(high, 1)} °C`;
      if (Number.isFinite(avgTemp)) tempText += ` · avg ${this._fixed(avgTemp, 1)} °C`;
    } else if (Number.isFinite(avgTemp)) {
      tempText = `avg ${this._fixed(avgTemp, 1)} °C`;
    }
    return this._pill("Next 7 days", weekTotal, [avgText, tempText]);
  }

  _todayPill(payload) {
    const detail = payload.today_detail;
    const full = payload.today_total;
    if (!detail) {
      const weatherLine = this._weatherNote(this._todayRow(payload), false);
      return this._pill("Today", full, weatherLine ? [{ html: weatherLine }] : "today");
    }
    const actual = detail.actual_so_far && detail.actual_so_far.total;
    const remaining = detail.forecast_remaining && detail.forecast_remaining.total;
    const blended = detail.blended && detail.blended.total;
    const actualNum = actual === null || actual === undefined ? null : Number(actual);
    const remNum = remaining === null || remaining === undefined ? null : Number(remaining);
    const blendedNum = blended === null || blended === undefined ? (full === null ? null : Number(full)) : Number(blended);
    const projectedNum = Number.isFinite(blendedNum) ? blendedNum : (full === null ? null : Number(full));
    const actualText = Number.isFinite(actualNum) ? `${this._fixed(actualNum, 2)} kWh` : "–";
    const remainingText = Number.isFinite(remNum) ? `${this._fixed(remNum, 2)} kWh remaining` : "remaining forecast unavailable";
    const projectedText = Number.isFinite(projectedNum) ? `${this._fixed(projectedNum, 2)} kWh projected` : "projection unavailable";
    const pct = Number.isFinite(actualNum) && Number.isFinite(projectedNum) && projectedNum > 0
      ? Math.max(0, Math.min(100, (actualNum / projectedNum) * 100))
      : null;
    const progress = pct === null ? "" : `
        <div class="fc-today-progress" role="progressbar" aria-label="Today's usage progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(0)}" aria-valuetext="${this._esc(`${this._fixed(actualNum, 2)} kWh of ${this._fixed(projectedNum, 2)} kWh projected`)}"><div class="fc-today-progress-fill" style="width:${pct.toFixed(1)}%"></div></div>`;
    const hint = `<div class="fc-pill-hint">View actual + remaining detail →</div>`;
    const weatherLine = this._weatherNote(this._todayRow(payload), false);
    return `
      <div class="fc-pill fc-pill-today fc-pill-button" role="button" tabindex="0" aria-haspopup="dialog" aria-expanded="false" aria-controls="fc-today-modal">
        <div class="fc-pill-head">
          <div class="fc-pill-label">Today</div>
          <div class="fc-pill-value">${this._esc(actualText)}<span class="fc-pill-unit">${Number.isFinite(actualNum) ? " so far" : ""}</span></div>
        </div>${progress}
        ${weatherLine}
        <div class="fc-pill-note">+ ${this._esc(remainingText)} · ${this._esc(projectedText)}</div>
        ${hint}
      </div>`;
  }

  _tolerance(value) {
    const forecast = Number(value);
    if (!Number.isFinite(forecast)) return FORECAST_TOLERANCE_KWH;
    return Math.max(
      FORECAST_TOLERANCE_KWH,
      Math.abs(forecast) * FORECAST_TOLERANCE_FRACTION
    );
  }

  _yesterdayComparison(payload) {
    const yesterday = payload && payload.yesterday;
    const block = yesterday && yesterday.forecast;
    if (!yesterday || !block) return null;
    const actual = Number(yesterday.total);
    const raw =
      block.total === null || block.total === undefined ? null : Number(block.total);
    if (!Number.isFinite(actual) || raw === null || !Number.isFinite(raw)) return null;
    const diff = actual - raw;
    return {
      actual,
      forecast: raw,
      diff,
      tolerance: this._tolerance(raw),
      within: Math.abs(diff) <= this._tolerance(raw),
      higher: diff > 0,
      pct: raw > 0 ? (diff / raw) * 100 : null,
      complete: block.complete !== false,
    };
  }

  _deltaText(comparison) {
    if (!comparison) return "";
    if (comparison.within) return "in line with forecast";
    const amount = `${this._fixed(Math.abs(comparison.diff), 2)} kWh`;
    if (comparison.pct === null) {
      return `${amount} ${comparison.higher ? "higher" : "lower"}`;
    }
    const pct = Math.abs(comparison.pct).toFixed(0);
    return `${amount} ${comparison.higher ? "higher" : "lower"} (${pct}%)`;
  }

  _yesterdayPill(payload) {
    const yesterday = payload.yesterday;
    const comparison = this._yesterdayComparison(payload);
    const interactive = Boolean(yesterday);
    const attrs = interactive
      ? ` role="button" tabindex="0" aria-haspopup="dialog" aria-expanded="false" aria-controls="fc-yesterday-modal"`
      : ` aria-disabled="true"`;
    const value = yesterday
      ? `${this._fixed(yesterday.total, 2)}<span class="fc-pill-unit">kWh</span>`
      : "–";
    let forecastLine = yesterday ? "recorded actual · no forecast" : "no recorded data";
    let deltaLine = "";
    if (comparison) {
      const tone = comparison.within ? "ok" : comparison.higher ? "high" : "low";
      const arrow = comparison.within ? "" : comparison.higher ? "▲ " : "▼ ";
      forecastLine = `recorded actual · forecast ${this._fixed(comparison.forecast, 2)} kWh`;
      deltaLine = `<div class="fc-pill-note fc-pill-delta fc-delta-${tone}">${arrow}${this._esc(this._deltaText(comparison))}</div>`;
    }
    const hint = interactive
      ? `<div class="fc-pill-hint">View device detail →</div>`
      : "";
    return `
      <div class="fc-pill fc-pill-actual fc-pill-yesterday${interactive ? " fc-pill-button" : ""}"${attrs}>
        <div class="fc-pill-head">
          <div class="fc-pill-label">Yesterday</div>
          <div class="fc-pill-value">${value}</div>
        </div>
        <div class="fc-pill-note">${this._esc(forecastLine)}</div>
        ${deltaLine}
        ${hint}
      </div>`;
  }

  _yesterdayRows(payload) {
    const yesterday = payload.yesterday || {};
    const recorded =
      yesterday.devices && typeof yesterday.devices === "object" ? yesterday.devices : {};
    const block =
      yesterday.forecast && typeof yesterday.forecast === "object" ? yesterday.forecast : {};
    const forecasts = block.devices && typeof block.devices === "object" ? block.devices : {};
    const colors = this._colors(payload.devices || []);
    const seen = new Set();
    const entries = [];
    (payload.devices || []).forEach((device) => {
      const key = String(device && device.key ? device.key : "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      entries.push({ key, label: String((device && device.label) || key) });
    });
    Object.keys(recorded).forEach((key) => {
      if (seen.has(key)) return;
      seen.add(key);
      entries.push({ key, label: key });
    });
    return entries.map((entry) => {
      const rawActual = recorded[entry.key];
      const rawForecast = forecasts[entry.key];
      const actual = rawActual === null || rawActual === undefined ? null : Number(rawActual);
      const forecast =
        rawForecast === null || rawForecast === undefined ? null : Number(rawForecast);
      const actualValue = Number.isFinite(actual) ? actual : null;
      const forecastValue = Number.isFinite(forecast) ? forecast : null;
      let diff = null;
      let tone = "muted";
      let status = "No data";
      if (actualValue !== null && forecastValue !== null) {
        diff = actualValue - forecastValue;
        if (Math.abs(diff) <= this._tolerance(forecastValue)) {
          tone = "ok";
          status = "On forecast";
        } else if (diff > 0) {
          tone = "high";
          status = "Higher";
        } else {
          tone = "low";
          status = "Lower";
        }
      } else if (forecastValue !== null) {
        status = "No actual";
      } else if (actualValue !== null) {
        status = "No forecast";
      }
      return {
        key: entry.key,
        label: entry.label,
        color: colors[entry.key] || "#5bc0ff",
        actual: actualValue,
        forecast: forecastValue,
        diff,
        tone,
        status,
      };
    });
  }

  _yesterdaySummary(rows) {
    const off = rows.filter((row) => row.tone === "high" || row.tone === "low");
    if (off.length) {
      const names = off
        .map((row) => `${row.label} (${row.status.toLowerCase()})`)
        .join(", ");
      return `Off forecast: ${names}.`;
    }
    const compared = rows.some((row) => row.actual !== null && row.forecast !== null);
    return compared
      ? "Every item with a forecast was within tolerance of its recorded actual."
      : "No item has both a forecast and a recorded actual yet.";
  }

  _signed(value) {
    if (value === null || value === undefined) return "–";
    const number = Number(value);
    if (!Number.isFinite(number)) return "–";
    const magnitude = Math.abs(number).toFixed(2);
    if (number > 0) return `+${magnitude}`;
    if (number < 0) return `-${magnitude}`;
    return magnitude;
  }

  _dateFormat() {
    const states = this._hass?.states || {};
    const entry = Object.entries(states).find(
      ([id, state]) => id.startsWith("sensor.") && id.endsWith("_dashboard_state") && state?.attributes?.power_flow_display
    );
    const display = entry?.[1]?.attributes?.power_flow_display;
    const format = String(display && display.date_format || "").toUpperCase();
    return format === "DD/MM" ? "DD/MM" : "DD/MM/YYYY";
  }

  _dateStamp(iso) {
    const raw = String(iso || "");
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return raw;
    return this._dateFormat() === "DD/MM"
      ? `${match[3]}/${match[2]}`
      : `${match[3]}/${match[2]}/${match[1]}`;
  }

  _formatDay(iso) {
    const raw = String(iso || "");
    if (!raw) return "";
    const parsed = new Date(`${raw}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return raw;
    const weekday = parsed.toLocaleDateString("en-GB", { weekday: "short" });
    return `${weekday} ${this._dateStamp(raw)}`;
  }

  // Compact weekday + ordinal day (e.g. "Thu 24th"), omitting month and year.
  _dayOrdinal(iso, weekday) {
    const match = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(weekday || iso || "Day").trim() || "Day";
    const day = Number(match[3]);
    const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th"
      : (day % 10 === 1 ? "st" : day % 10 === 2 ? "nd" : day % 10 === 3 ? "rd" : "th");
    const wd = String(weekday || "").trim()
      || new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
    return `${wd} ${day}${suffix}`.trim();
  }

  _dayShort(iso, weekday) {
    const match = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(weekday || iso || "Day").trim() || "Day";
    const wd = String(weekday || "").trim()
      || new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
    return `${wd} ${Number(match[3])}`.trim();
  }

  _todayRows(payload) {
    const detail = payload.today_detail;
    if (!detail) return [];
    const actuals = (detail.actual_so_far && detail.actual_so_far.devices) || {};
    const remaining = (detail.forecast_remaining && detail.forecast_remaining.devices) || {};
    const full = (detail.forecast_full_day && detail.forecast_full_day.devices) || {};
    const blended = (detail.blended && detail.blended.devices) || {};
    const colors = this._colors(payload.devices || []);
    const seen = new Set();
    const entries = [];
    (payload.devices || []).forEach((device) => {
      const key = String(device && device.key ? device.key : "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      entries.push({ key, label: String((device && device.label) || key) });
    });
    Object.keys(full).forEach((key) => { if (!seen.has(key)) { seen.add(key); entries.push({ key, label: key }); } });
    return entries.map((entry) => {
      const a = actuals[entry.key]; const r = remaining[entry.key]; const f = full[entry.key]; const b = blended[entry.key];
      const actual = a === null || a === undefined ? null : Number(a);
      const rem = r === null || r === undefined ? null : Number(r);
      const fullv = f === null || f === undefined ? null : Number(f);
      const blend = b === null || b === undefined ? null : Number(b);
      const actualValue = Number.isFinite(actual) ? actual : null;
      const remainingValue = Number.isFinite(rem) ? rem : null;
      const fullValue = Number.isFinite(fullv) ? fullv : null;
      const blendedValue = Number.isFinite(blend) ? blend : null;
      const projected = actualValue !== null && remainingValue !== null
        ? actualValue + remainingValue
        : blendedValue;
      let difference = null;
      let tone = "muted";
      let status = "No data";
      if (fullValue === null) {
        status = "No forecast";
      } else if (actualValue === null && remainingValue === null) {
        status = "No data";
      } else if (actualValue === null) {
        status = "No actual";
      } else if (remainingValue === null) {
        status = "No forecast";
      } else {
        difference = projected - fullValue;
        const tolerance = this._tolerance(fullValue);
        if (Math.abs(difference) <= tolerance) {
          tone = "ok";
          status = "On forecast";
        } else if (difference > 0) {
          tone = "high";
          status = "Higher";
        } else {
          tone = "low";
          status = "Lower";
        }
      }
      return {
        key: entry.key,
        label: entry.label,
        color: colors[entry.key] || "#5bc0ff",
        actual: actualValue,
        remaining: remainingValue,
        full: fullValue,
        blended: blendedValue,
        difference,
        tone,
        status,
      };
    });
  }

  _todaySummary(rows) {
    const off = rows.filter((row) => row.tone === "high" || row.tone === "low");
    if (off.length) {
      const names = off
        .map((row) => `${row.label} (${row.status.toLowerCase()})`)
        .join(", ");
      return `Potential difference from the full-day forecast: ${names}.`;
    }
    const compared = rows.some((row) => row.difference !== null);
    return compared
      ? "Every item's projected total is within tolerance of its full-day forecast."
      : "No item has both recorded usage so far and a remaining forecast yet.";
  }

  _todayModal(payload) {
    const detail = payload.today_detail;
    if (!detail) return "";
    const rows = this._todayRows(payload);
    const actualTemp = Number(detail.actual_temperature);
    const forecastTemp = Number(detail.temperature);
    const actualTempText = Number.isFinite(actualTemp) ? `actual ${this._fixed(actualTemp, 1)} °C` : "";
    const forecastTempText = Number.isFinite(forecastTemp) ? `forecast mean ${this._fixed(forecastTemp, 1)} °C` : "";
    const subtitle = [
      this._formatDay(detail.date),
      [actualTempText, forecastTempText].filter(Boolean).join(" · "),
      detail.calc_mode === "hourly" ? "24-hour hourly forecast" : "daily-mean estimate",
    ].filter(Boolean).join(" · ");
    const tempCompare = (actualTempText || forecastTempText)
      ? `<div class="fc-modal-note">Temperature: <span class="fc-temp-actual">${this._esc(actualTempText || "actual –")}</span><span class="fc-temp-sep"> · </span><span class="fc-temp-forecast">${this._esc(forecastTempText || "forecast –")}</span></div>`
      : "";
    const body = rows.map((row) => `
            <tr class="fc-row fc-row-${row.tone}">
              <td><span class="fc-table-item"><span class="fc-table-dot" style="background:${this._esc(row.color)};"></span>${this._esc(row.label)}</span></td>
              <td class="fc-num">${row.full === null ? "–" : row.full.toFixed(2)}</td>
              <td class="fc-num">${row.actual === null ? "–" : row.actual.toFixed(2)}</td>
              <td class="fc-num">${row.remaining === null ? "–" : row.remaining.toFixed(2)}</td>
              <td class="fc-num">${this._signed(row.difference)}</td>
              <td><span class="fc-badge fc-badge-${row.tone}">${this._esc(row.status)}</span></td>
            </tr>`).join("");
    const totals = {
      actual: detail.actual_so_far ? detail.actual_so_far.total : null,
      remaining: detail.forecast_remaining ? detail.forecast_remaining.total : null,
      full: detail.forecast_full_day ? detail.forecast_full_day.total : null,
      blended: detail.blended ? detail.blended.total : null,
    };
    const totalActual = totals.actual === null || totals.actual === undefined ? null : Number(totals.actual);
    const totalRemaining = totals.remaining === null || totals.remaining === undefined ? null : Number(totals.remaining);
    const totalFull = totals.full === null || totals.full === undefined ? null : Number(totals.full);
    const totalProjected = totalActual !== null && totalRemaining !== null
      ? totalActual + totalRemaining
      : (totals.blended === null || totals.blended === undefined ? null : Number(totals.blended));
    let totalDifference = null;
    let totalTone = "muted";
    let totalStatus = "No data";
    if (totalFull === null) {
      totalStatus = "No forecast";
    } else if (totalActual === null && totalRemaining === null) {
      totalStatus = "No data";
    } else if (totalActual === null) {
      totalStatus = "No actual";
    } else if (totalRemaining === null) {
      totalStatus = "No forecast";
    } else {
      totalDifference = totalProjected - totalFull;
      const tolerance = this._tolerance(totalFull);
      if (Math.abs(totalDifference) <= tolerance) {
        totalTone = "ok";
        totalStatus = "On forecast";
      } else if (totalDifference > 0) {
        totalTone = "high";
        totalStatus = "Higher";
      } else {
        totalTone = "low";
        totalStatus = "Lower";
      }
    }
    const footerRow = `
            <tr class="fc-row fc-row-${totalTone}">
              <td><strong>All items</strong></td>
              <td class="fc-num">${totalFull === null ? "–" : totalFull.toFixed(2)}</td>
              <td class="fc-num">${totalActual === null ? "–" : totalActual.toFixed(2)}</td>
              <td class="fc-num">${totalRemaining === null ? "–" : totalRemaining.toFixed(2)}</td>
              <td class="fc-num">${this._signed(totalDifference)}</td>
              <td><span class="fc-badge fc-badge-${totalTone}">${this._esc(totalStatus)}</span></td>
            </tr>`;
    return `
      <div class="fc-modal fc-today-modal" id="fc-today-modal" role="dialog" aria-modal="true" aria-labelledby="fc-today-title" hidden>
        <div class="fc-modal-backdrop" data-fc-today-close="1"></div>
        <div class="fc-modal-panel fc-modal-panel-today" role="document">
          <div class="fc-modal-head">
            <div>
              <div class="fc-modal-title" id="fc-today-title">Today: actual so far + forecast for remaining day</div>
              <div class="fc-modal-sub">${this._esc(subtitle)}</div>
            </div>
            <button type="button" class="fc-modal-close" data-fc-today-close="1" aria-label="Close today detail">×</button>
          </div>
          <div class="fc-modal-body">
            ${tempCompare}
            <div class="fc-table-scroll">
              <table class="fc-table">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col" class="fc-num">Full Day<br>Forecast</th>
                    <th scope="col" class="fc-num">Actual<br>so far</th>
                    <th scope="col" class="fc-num">Forecasted<br>remaining</th>
                    <th scope="col" class="fc-num">Potential<br>Difference</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>${body}</tbody>
                <tfoot>${footerRow}</tfoot>
              </table>
            </div>
          </div>
          <div class="fc-modal-foot">${this._esc(this._todaySummary(rows))} Potential Difference = (actual so far + forecasted remaining) − full-day forecast; Status uses the same tolerance as Yesterday.</div>
        </div>
      </div>`;
  }

  _yesterdayModal(payload) {
    if (!payload.yesterday) return "";
    const rows = this._yesterdayRows(payload);
    const comparison = this._yesterdayComparison(payload);
    const block = payload.yesterday.forecast || {};
    const actualTemp = Number(payload.yesterday.temperature);
    const forecastTemp = Number(block.temperature);
    const actualTempText = Number.isFinite(actualTemp)
      ? `actual ${this._fixed(actualTemp, 1)} °C`
      : "";
    const forecastTempText = Number.isFinite(forecastTemp)
      ? `forecast ${this._fixed(forecastTemp, 1)} °C`
      : "";
    const subtitle = [
      this._formatDay(payload.yesterday.date),
      [actualTempText, forecastTempText].filter(Boolean).join(" · "),
      comparison && !comparison.complete ? "partial forecast" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const tempCompare = actualTempText || forecastTempText
      ? `<div class="fc-modal-note">Temperature: <span class="fc-temp-actual">${this._esc(actualTempText || "actual –")}</span><span class="fc-temp-sep"> · </span><span class="fc-temp-forecast">${this._esc(forecastTempText || "forecast –")}</span></div>`
      : "";
    const body = rows
      .map(
        (row) => `
            <tr class="fc-row fc-row-${row.tone}">
              <td><span class="fc-table-item"><span class="fc-table-dot" style="background:${this._esc(row.color)};"></span>${this._esc(row.label)}</span></td>
              <td class="fc-num">${row.forecast === null ? "–" : row.forecast.toFixed(2)}</td>
              <td class="fc-num">${row.actual === null ? "–" : row.actual.toFixed(2)}</td>
              <td class="fc-num">${this._signed(row.diff)}</td>
              <td><span class="fc-badge fc-badge-${row.tone}">${this._esc(row.status)}</span></td>
            </tr>`
      )
      .join("");
    const actualTotal = Number(payload.yesterday.total);
    const forecastTotal =
      comparison === null ? null : comparison.forecast;
    const totalTone = comparison
      ? comparison.within
        ? "ok"
        : comparison.higher
        ? "high"
        : "low"
      : "muted";
    const totalStatus = comparison
      ? comparison.within
        ? "On forecast"
        : comparison.higher
        ? "Higher"
        : "Lower"
      : "No forecast";
    const footerRow = `
            <tr class="fc-row fc-row-${totalTone}">
              <td><strong>All items</strong></td>
              <td class="fc-num">${forecastTotal === null ? "–" : forecastTotal.toFixed(2)}</td>
              <td class="fc-num">${Number.isFinite(actualTotal) ? actualTotal.toFixed(2) : "–"}</td>
              <td class="fc-num">${this._signed(comparison ? comparison.diff : null)}</td>
              <td><span class="fc-badge fc-badge-${totalTone}">${this._esc(totalStatus)}</span></td>
            </tr>`;
    return `
      <div class="fc-modal fc-yesterday-modal" id="fc-yesterday-modal" role="dialog" aria-modal="true" aria-labelledby="fc-yesterday-title" hidden>
        <div class="fc-modal-backdrop" data-fc-close="1"></div>
        <div class="fc-modal-panel" role="document">
          <div class="fc-modal-head">
            <div>
              <div class="fc-modal-title" id="fc-yesterday-title">Yesterday: actual vs forecast</div>
              <div class="fc-modal-sub">${this._esc(subtitle)}</div>
            </div>
            <button type="button" class="fc-modal-close" data-fc-close="1" aria-label="Close device detail">×</button>
          </div>
          <div class="fc-modal-body">
            ${tempCompare}
            <div class="fc-table-scroll">
              <table class="fc-table">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col" class="fc-num">Forecast</th>
                    <th scope="col" class="fc-num">Actual</th>
                    <th scope="col" class="fc-num">Difference</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>${body}</tbody>
                <tfoot>${footerRow}</tfoot>
              </table>
            </div>
          </div>
          <div class="fc-modal-foot">${this._esc(this._yesterdaySummary(rows))}</div>
        </div>
      </div>`;
  }

  _todayIso() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  _liveTemperature() {
    const states = this._hass && this._hass.states ? this._hass.states : null;
    if (!states) return null;
    const week = states[this._entities().week];
    const entityId = week && week.attributes ? String(week.attributes.temperature_entity || "") : "";
    if (!entityId) return null;
    const state = states[entityId];
    if (!state) return null;
    const raw = String(state.state);
    if (raw === "" || raw === "unknown" || raw === "unavailable") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }

  _chartRows(payload) {
    const todayIso = this._todayIso();
    const liveTemp = this._liveTemperature();
    const detail =
      payload.today_detail && typeof payload.today_detail === "object"
        ? payload.today_detail
        : null;
    const parseTemps = (raw) => {
      if (!Array.isArray(raw)) return [];
      return raw.map((value) => {
        const number = Number(value);
        return value === null || value === undefined || value === "" || !Number.isFinite(number)
          ? null
          : number;
      });
    };
    const rows = (payload.daily || []).map((row) => {
      const date = String(row && row.date ? row.date : "");
      const hourlyTemps = parseTemps(row && row.hourly_temps_c);
      const hourlyActual = hourlyTemps.map(() => false);
      if (date === todayIso) {
        const actualTemps =
          detail &&
          String(detail.date || "") === date &&
          detail.hourly_actual_temp &&
          typeof detail.hourly_actual_temp === "object"
            ? detail.hourly_actual_temp
            : {};
        Object.entries(actualTemps).forEach(([key, value]) => {
          const hour = Number(key);
          const temp = Number(value);
          if (
            !Number.isInteger(hour) ||
            hour < 0 ||
            hour > 23 ||
            value === null ||
            value === undefined ||
            value === "" ||
            !Number.isFinite(temp)
          ) {
            return;
          }
          while (hourlyTemps.length <= hour) {
            hourlyTemps.push(null);
            hourlyActual.push(false);
          }
          hourlyTemps[hour] = temp;
          hourlyActual[hour] = true;
        });
        // Use the probe's live state for the in-progress hour so the curve
        // follows it while the hourly statistics bucket is still open.
        if (liveTemp !== null) {
          const liveHour = new Date().getHours();
          while (hourlyTemps.length <= liveHour) {
            hourlyTemps.push(null);
            hourlyActual.push(false);
          }
          hourlyTemps[liveHour] = liveTemp;
          hourlyActual[liveHour] = true;
        }
      }
      return {
        date,
        weekday: String(row && row.weekday ? row.weekday : ""),
        total: Number(row && row.total) || 0,
        tempForecast:
          row && Number.isFinite(Number(row.mean_temp)) ? Number(row.mean_temp) : null,
        tempActual: null,
        devices: (row && row.devices) || {},
        hourly: Array.isArray(row && row.hourly) ? row.hourly : [],
        hourlyTemps,
        hourlyActual,
        calcMode: String(row && row.calc_mode ? row.calc_mode : ""),
        actual: false,
      };
    });
    const actual = payload.yesterday && payload.yesterday.date ? payload.yesterday : null;
    if (actual) {
      const block = actual.forecast && typeof actual.forecast === "object" ? actual.forecast : {};
      const actualHourlyTemps = parseTemps(actual.hourly_temps_c);
      rows.unshift({
        date: String(actual.date || ""),
        weekday: "Yest",
        total: Number(actual.total) || 0,
        tempForecast:
          Number.isFinite(Number(block.temperature)) ? Number(block.temperature) : null,
        tempActual:
          Number.isFinite(Number(actual.temperature)) ? Number(actual.temperature) : null,
        devices: actual.devices && typeof actual.devices === "object" ? actual.devices : {},
        hourly: [],
        hourlyTemps: actualHourlyTemps,
        hourlyActual: actualHourlyTemps.map(() => true),
        calcMode: "actual",
        actual: true,
      });
    }
    return rows;
  }

  _chart(payload) {
    const devices = payload.devices;
    const colors = this._colors(devices);
    const rows = this._chartRows(payload);
    const width = 720;
    const height = 240;
    const padL = 46;
    const padR = 46;
    const padT = 24;
    const padB = 52;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const headroom = Math.max(1, ...rows.map((row) => row.total)) * 1.18;
    const slot = plotW / Math.max(1, rows.length);
    const barW = Math.min(56, slot * 0.54);
    const baseY = padT + plotH;
    const todayIso = this._todayIso();

    const yKwh = (value) => padT + plotH * (1 - (Number(value) || 0) / headroom);

    let grid = "";
    for (let index = 0; index <= 4; index += 1) {
      const value = (headroom * index) / 4;
      const y = yKwh(value);
      grid += `<line x1="${padL}" y1="${y.toFixed(2)}" x2="${width - padR}" y2="${y.toFixed(2)}" stroke="rgba(158,184,200,.14)" stroke-dasharray="4 4"/>`;
      grid += `<line x1="${padL - 4}" y1="${y.toFixed(2)}" x2="${padL}" y2="${y.toFixed(2)}" stroke="#9eb8c8" stroke-opacity="0.4" stroke-width="1"/>`;
      grid += `<text x="${padL - 8}" y="${(y + 3).toFixed(2)}" text-anchor="end" fill="#9eb8c8" fill-opacity="0.75" font-size="7" class="fc-axis-kwh">${value.toFixed(1)}</text>`;
    }
    grid += `<text x="${padL - 8}" y="${padT - 10}" text-anchor="end" fill="#9eb8c8" fill-opacity="0.7" font-size="7">kWh</text>`;

    const hasHourlyTemps = rows.some((row) => row.hourlyTemps.some((value) => value !== null));
    const hasActualTemps = rows.some((row) =>
      row.hourlyTemps.some((value, hour) => value !== null && row.hourlyActual[hour])
    );
    const temps = rows
      .flatMap((row) => [row.tempForecast, row.tempActual, ...row.hourlyTemps])
      .filter((value) => value !== null);
    const minT = temps.length ? Math.min(...temps) : 0;
    const maxT = temps.length ? Math.max(...temps) : 15;
    // Rounded right-hand temperature axis (e.g. 0°C to 15°C in 5°C steps) so
    // the temperature curve can be read against a real scale.
    const loT = Math.floor((minT - 0.5) / 5) * 5;
    const hiT = Math.max(loT + 5, Math.ceil((maxT + 0.5) / 5) * 5);
    const yTemp = (value) => padT + plotH * (1 - (Number(value) - loT) / (hiT - loT));
    // Temperature line: cream in dark mode, deep slate in light mode, so it
    // crosses the bars cleanly without clashing with any segment colour.
    const tempColor = this._isDarkMode() ? "#FEF3C7" : "#FFFFFF";

    let defs = "";
    devices.forEach((device, index) => {
      const key = String(device && device.key ? device.key : "");
      const color = this._esc(colors[key] || "#5bc0ff");
      defs += `<pattern id="fc-dots-${index}" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${color}" fill-opacity="0.16"/><circle cx="2" cy="2" r="1.1" fill="${color}" fill-opacity="0.95"/></pattern>`;
    });

    let bars = "";
    let barDefs = "";
    let labels = "";
    const clipSeq = this._chartClipSeq = (this._chartClipSeq || 0) + 1;
    rows.forEach((row, index) => {
      const x = padL + slot * index + (slot - barW) / 2;
      const isToday = !row.actual && row.date === todayIso;
      const totalHeight = Math.max(0, (Number(row.total) || 0) / headroom * plotH);
      const barTop = baseY - totalHeight;
      const clipId = `fc-barclip-${clipSeq}-${index}`;
      barDefs += `<clipPath id="${clipId}"><rect x="${x.toFixed(2)}" y="${barTop.toFixed(2)}" width="${barW.toFixed(2)}" height="${totalHeight.toFixed(2)}" rx="4" ry="4"/></clipPath>`;
      let cursor = baseY;
      let segments = "";
      devices.forEach((device, deviceIndex) => {
        const key = String(device && device.key ? device.key : "");
        const value = Number(row.devices[key]) || 0;
        if (value <= 0) return;
        const barHeight = Math.max(0, (value / headroom) * plotH);
        cursor -= barHeight;
        const color = this._esc(colors[key] || "#5bc0ff");
        const opacity = row.actual ? ' fill-opacity="0.42"' : "";
        // Flush segments with a tiny top inset give a clean separator instead of
        // independently rounded "pill" slices. The 1px chart-background stroke
        // keeps every stacked layer distinct even where colours sit close.
        const segInset = barHeight > 1.2 ? 0.6 : 0;
        segments += `<rect x="${x.toFixed(2)}" y="${(cursor + segInset).toFixed(2)}" width="${barW.toFixed(2)}" height="${Math.max(0, barHeight - segInset).toFixed(2)}" fill="${color}"${opacity} stroke="#06131c" stroke-width="1"/>`;
      });
      const pulse = isToday ? ` class="fc-bar-today"` : "";
      bars += `<g clip-path="url(#${clipId})"${pulse}>${segments}<rect x="${x.toFixed(2)}" y="${barTop.toFixed(2)}" width="${barW.toFixed(2)}" height="2" fill="#ffffff" fill-opacity="0.08"/></g>`;
      const total = row.total;
      const valueClass = row.actual ? "fc-value fc-value-actual" : "fc-value";
      labels += `<text x="${(x + barW / 2).toFixed(2)}" y="${(yKwh(total) - 7).toFixed(2)}" text-anchor="middle" class="${valueClass}">${total.toFixed(1)}</text>`;
      labels += `<text x="${(x + barW / 2).toFixed(2)}" y="${height - padB + 20}" text-anchor="middle" class="fc-axis${row.actual ? " fc-axis-actual" : ""}">${this._esc(row.weekday)}</text>`;
      const stamp = this._dateStamp(row.date);
      labels += `<text x="${(x + barW / 2).toFixed(2)}" y="${height - padB + 34}" text-anchor="middle" class="fc-axis-stamp">${this._esc(stamp)}</text>`;
    });

    let tempMarkup = "";
    if (temps.length) {
      // Hourly temperatures: a continuous polyline spread over each day's
      // full slot width, joined across day boundaries so there is no gap
      // between days. Recorded actual hours (yesterday and elapsed/current
      // hours of today) are cyan; forecast hours keep the temperature colour.
      // Missing hours split the line instead of inventing a value. Older
      // payloads keep the daily-mean line.
      if (hasHourlyTemps) {
        const actualTempColor = "#8fd0ff";
        let points = [];
        let segmentKind = null;
        let previous = null;
        const flushHourly = () => {
          if (points.length > 1) {
            const stroke = segmentKind === "actual" ? actualTempColor : tempColor;
            tempMarkup += `<polyline points="${points.join(" ")}" fill="none" stroke="${stroke}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>`;
          }
          points = [];
          segmentKind = null;
        };
        rows.forEach((row, index) => {
          if (!row.hourlyTemps.length) return;
          row.hourlyTemps.forEach((value, hour) => {
            if (value === null || hour > 23) {
              flushHourly();
              previous = null;
              return;
            }
            const kind = row.hourlyActual[hour] ? "actual" : "forecast";
            const cx = padL + slot * index + slot * (hour + 0.5) / 24;
            const cy = yTemp(value);
            const point = `${cx.toFixed(2)},${cy.toFixed(2)}`;
            if (segmentKind === null) {
              segmentKind = kind;
              points.push(point);
            } else if (kind === segmentKind) {
              points.push(point);
            } else {
              flushHourly();
              segmentKind = kind;
              if (previous) points.push(previous);
              points.push(point);
            }
            previous = point;
          });
        });
        flushHourly();
      } else {
        let segment = [];
        const flush = () => {
          if (segment.length > 1) {
            tempMarkup += `<polyline points="${segment.join(" ")}" fill="none" stroke="${tempColor}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
          }
          segment = [];
        };
        rows.forEach((row, index) => {
          if (row.tempForecast === null) {
            flush();
            return;
          }
          const cx = padL + slot * index + slot / 2;
          const cy = yTemp(row.tempForecast);
          if (!row.actual) segment.push(`${cx.toFixed(2)},${cy.toFixed(2)}`);
          else flush();
        });
        flush();
      }
      // Daily mean markers remain as a reference for the legend and tooltip.
      rows.forEach((row, index) => {
        if (row.tempForecast === null) return;
        const cx = padL + slot * index + slot / 2;
        const cy = yTemp(row.tempForecast);
        const fill = row.actual ? "#06131c" : tempColor;
        const stroke = row.actual ? tempColor : "#06131c";
        const sw = row.actual ? 1.2 : 1.0;
        tempMarkup += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
      });

      // Measured actual mean temperature (cyan): yesterday only, when the probe
      // recorded a value for that day.
      rows.forEach((row, index) => {
        if (row.tempActual === null) return;
        const cx = padL + slot * index + slot / 2;
        const cy = yTemp(row.tempActual);
        tempMarkup += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="2.4" fill="#8fd0ff" stroke="#06131c" stroke-width="1"/>`;
        tempMarkup += `<text x="${(cx + 5).toFixed(2)}" y="${Math.max(padT + 10, cy - 6).toFixed(2)}" fill="#8fd0ff" font-size="8">actual</text>`;
      });

      const actualOnly = rows.find((row) => row.actual);
      if (actualOnly && actualOnly.tempActual !== null && actualOnly.tempForecast !== null) {
        tempMarkup += `<line x1="${padL}" y1="${padT - 8}" x2="${padL + 14}" y2="${padT - 8}" stroke="#8fd0ff" stroke-width="1.2"/>`;
        tempMarkup += `<circle cx="${(padL + 7).toFixed(2)}" cy="${padT - 8}" r="2" fill="#8fd0ff"/>`;
        tempMarkup += `<text x="${padL + 17}" y="${padT - 4}" fill="#8fd0ff" font-size="8">actual</text>`;
        tempMarkup += `<line x1="${padL + 56}" y1="${padT - 8}" x2="${padL + 70}" y2="${padT - 8}" stroke="${tempColor}" stroke-width="1.2"/>`;
        tempMarkup += `<circle cx="${(padL + 63).toFixed(2)}" cy="${padT - 8}" r="2" fill="#06131c" stroke="${tempColor}" stroke-width="1"/>`;
        tempMarkup += `<text x="${padL + 73}" y="${padT - 4}" fill="${tempColor}" font-size="8">forecast</text>`;
      }

      tempMarkup += `<line x1="${width - padR}" y1="${padT}" x2="${width - padR}" y2="${baseY}" stroke="${tempColor}" stroke-opacity="0.24" stroke-width="1"/>`;
      for (let t = loT; t <= hiT; t += 5) {
        const y = yTemp(t);
        tempMarkup += `<line x1="${width - padR}" y1="${y.toFixed(2)}" x2="${width - padR + 4}" y2="${y.toFixed(2)}" stroke="${tempColor}" stroke-opacity="0.4" stroke-width="1"/>`;
        tempMarkup += `<text x="${width - padR + 8}" y="${(y + 3).toFixed(2)}" fill="${tempColor}" fill-opacity="0.75" font-size="7" class="fc-axis-temp">${t}°C</text>`;
      }
      tempMarkup += `<text x="${width - padR + 8}" y="${padT - 10}" fill="${tempColor}" fill-opacity="0.7" font-size="7">°C</text>`;
    }

    this._chartModel = {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotH,
      slot,
      baseY,
      loT,
      hiT,
      rows: rows.map((row) => ({
        date: row.date,
        weekday: row.weekday,
        total: row.total,
        tempForecast: row.tempForecast,
        tempActual: row.tempActual,
        hourlyTemps: row.hourlyTemps,
        hourlyActual: row.hourlyActual,
        actual: row.actual,
        values: devices.map((device) => {
          const key = String(device && device.key ? device.key : "");
          const raw = row.devices ? row.devices[key] : null;
          const value = raw === null || raw === undefined ? null : Number(raw);
          return {
            key,
            label: String((device && device.label) || key),
            color: colors[key] || "#5bc0ff",
            value: Number.isFinite(value) ? value : null,
          };
        }),
      })),
    };

    const inlineLegend = [
      ...devices.map((device) => {
        const key = String(device && device.key ? device.key : "");
        const label = String((device && device.label) || key);
        const color = this._esc(colors[key] || "#5bc0ff");
        return `<span class="fc-leg-item"><i style="background:${color}"></i>${this._esc(label)}</span>`;
      }),
      ...(hasActualTemps
        ? [`<span class="fc-leg-item"><i class="fc-leg-line fc-leg-line-actual"></i>Actual</span>`]
        : []),
      `<span class="fc-leg-item"><i class="fc-leg-line"></i>Temperature</span>`,
    ].join("");

    return `
      <div class="fc-chartbox" style="--fc-temp:${tempColor}">
        <div class="fc-surround">
        <svg class="fc-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Power forecast for the next seven days with yesterday's recorded actual usage, the hourly forecast temperature curve and daily mean temperature markers" style="pointer-events:auto">
          <defs>${barDefs}</defs>
          ${grid}
          ${bars}
          ${tempMarkup}
          ${labels}
          <g class="fc-cursor" style="display:none" aria-hidden="true" pointer-events="none">
            <rect class="fc-cursor-col" x="${padL}" y="${padT}" width="${slot.toFixed(2)}" height="${plotH}" pointer-events="none"></rect>
            <line class="fc-cursor-line" x1="0" y1="${padT}" x2="0" y2="${baseY}" pointer-events="none"></line>
            <circle class="fc-cursor-dot" cx="0" cy="0" r="3" style="display:none" pointer-events="none"></circle>
            <text class="fc-cursor-temp" x="0" y="0" text-anchor="middle" style="display:none" pointer-events="none"></text>
          </g>
        </svg>
        <div class="fc-inline-legend" style="--fc-temp:${tempColor}" aria-label="Chart legend">${inlineLegend}</div>
        </div>
        <div class="fc-tip" aria-hidden="true" style="display:none"></div>
      </div>`;
  }

  _wire() {
    this._wireChart();
    this._wireHeatmap();
    this._wireYesterdayModal();
    this._wireTodayModal();
  }

  _wireTodayModal() {
    const pill = this.querySelector ? this.querySelector(".fc-pill-today") : null;
    const modal = this.querySelector ? this.querySelector(".fc-today-modal") : null;
    if (!pill || !modal || typeof pill.addEventListener !== "function") return;
    const closeButtons = typeof modal.querySelectorAll === "function" ? modal.querySelectorAll("[data-fc-today-close]") : [];
    const open = () => {
      modal.removeAttribute("hidden");
      modal.classList.add("fc-open");
      pill.setAttribute("aria-expanded", "true");
      const target = typeof modal.querySelector === "function" ? modal.querySelector(".fc-modal-close") : null;
      if (target && typeof target.focus === "function") target.focus();
    };
    const close = () => {
      modal.setAttribute("hidden", "");
      modal.classList.remove("fc-open");
      pill.setAttribute("aria-expanded", "false");
      if (typeof pill.focus === "function") pill.focus();
    };
    pill.addEventListener("click", open);
    pill.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
    });
    Array.from(closeButtons).forEach((button) => { if (button && typeof button.addEventListener === "function") button.addEventListener("click", close); });
    if (typeof modal.addEventListener === "function") {
      modal.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
    }
  }

  _wireYesterdayModal() {
    const pill = this.querySelector ? this.querySelector(".fc-pill-yesterday") : null;
    const modal = this.querySelector ? this.querySelector(".fc-yesterday-modal") : null;
    if (!pill || !modal || typeof pill.addEventListener !== "function") return;
    const closeButtons = typeof modal.querySelectorAll === "function" ? modal.querySelectorAll("[data-fc-close]") : [];
    const open = () => {
      modal.removeAttribute("hidden");
      modal.classList.add("fc-open");
      pill.setAttribute("aria-expanded", "true");
      const target = typeof modal.querySelector === "function" ? modal.querySelector(".fc-modal-close") : null;
      if (target && typeof target.focus === "function") target.focus();
    };
    const close = () => {
      modal.setAttribute("hidden", "");
      modal.classList.remove("fc-open");
      pill.setAttribute("aria-expanded", "false");
      if (typeof pill.focus === "function") pill.focus();
    };
    pill.addEventListener("click", open);
    pill.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
    });
    Array.from(closeButtons).forEach((button) => { if (button && typeof button.addEventListener === "function") button.addEventListener("click", close); });
    if (typeof modal.addEventListener === "function") {
      modal.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
    }
  }

  _wireChart() {
    const box = this.querySelector ? this.querySelector(".fc-chartbox") : null;
    const svg = box && box.querySelector ? box.querySelector(".fc-svg") : null;
    const tip = box && box.querySelector ? box.querySelector(".fc-tip") : null;
    const cursor = svg && svg.querySelector ? svg.querySelector(".fc-cursor") : null;
    if (!box || !svg || !tip || !cursor || typeof svg.addEventListener !== "function") return;
    const show = (event) => this._hoverChart(event, box, svg, tip, cursor);
    const hide = () => { this._hideChart(tip, cursor); };
    svg.addEventListener("pointermove", show);
    svg.addEventListener("pointerdown", show);
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("pointercancel", hide);
  }

  _wireHeatmap() {
    const box = this.querySelector ? this.querySelector(".fc-heat") : null;
    const tip = box && box.querySelector ? box.querySelector(".fc-tip") : null;
    if (!box || !tip) return;
    let grids = [];
    if (typeof this.querySelectorAll === "function") {
      try { grids = Array.from(this.querySelectorAll(".fc-heat-grid")); } catch (_err) { grids = []; }
    }
    if (!grids.length && box.querySelector) {
      const grid = box.querySelector(".fc-heat-grid");
      if (grid) grids = [grid];
    }
    grids.forEach((grid) => {
      if (!grid || typeof grid.addEventListener !== "function") return;
      let downX = 0;
      let downY = 0;
      let scrolling = false;
      const show = (event) => {
        const target = event && event.target;
        const cell = target && typeof target.closest === "function" ? target.closest(".fc-heat-kwh") : null;
        if (cell) this._hoverHeat(event, box, tip, cell);
        else this._hideChart(tip);
      };
      const hide = () => { this._hideChart(tip); };
      grid.addEventListener("pointerdown", (event) => {
        downX = event && Number.isFinite(event.clientX) ? event.clientX : 0;
        downY = event && Number.isFinite(event.clientY) ? event.clientY : 0;
        scrolling = false;
        show(event);
      });
      grid.addEventListener("pointermove", (event) => {
        if (event && event.pointerType === "touch"
          && Math.hypot((Number.isFinite(event.clientX) ? event.clientX : 0) - downX,
                        (Number.isFinite(event.clientY) ? event.clientY : 0) - downY) > 12) {
          scrolling = true;
          hide();
          return;
        }
        if (!scrolling) show(event);
      });
      grid.addEventListener("pointerup", () => { scrolling = false; });
      grid.addEventListener("pointerleave", hide);
      grid.addEventListener("pointercancel", () => { scrolling = false; hide(); });
    });
    if (!this._heatInitialScrollDone && typeof this.querySelectorAll === "function") {
      let mobileGrid = null;
      try { mobileGrid = Array.from(this.querySelectorAll(".fc-heat-grid-mobile"))[0]; } catch (_err) { mobileGrid = null; }
      const current = mobileGrid && typeof mobileGrid.querySelector === "function" && mobileGrid.offsetParent !== null
        ? mobileGrid.querySelector(".fc-heat-current") : null;
      if (current && typeof current.scrollIntoView === "function") {
        this._heatInitialScrollDone = true;
        current.scrollIntoView({ block: "nearest" });
      }
    }
  }

  _hoverChart(event, box, svg, tip, cursor) {
    const model = this._chartModel;
    if (!model || !model.rows.length) return;
    const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!rect || !rect.width) return;
    const xView = ((event.clientX - rect.left) / rect.width) * model.width;
    let index = Math.floor((xView - model.padL) / model.slot);
    index = Math.max(0, Math.min(model.rows.length - 1, index));
    const row = model.rows[index];
    const centre = model.padL + model.slot * index + model.slot / 2;

    const column = cursor.querySelector(".fc-cursor-col");
    if (column) {
      column.setAttribute("x", (centre - model.slot / 2).toFixed(2));
      column.setAttribute("width", model.slot.toFixed(2));
    }
    // The crosshair, dot and temperature readout follow the pointer
    // continuously (not snapped to the day centre), and the temperature is
    // linearly interpolated between neighbouring hourly points, so moving
    // along the line is smooth instead of jumping hour to hour.
    const cursorX = Math.max(model.padL, Math.min(model.width - model.padR, xView));
    const line = cursor.querySelector(".fc-cursor-line");
    if (line) {
      line.setAttribute("x1", cursorX.toFixed(2));
      line.setAttribute("x2", cursorX.toFixed(2));
    }
    const dot = cursor.querySelector(".fc-cursor-dot");
    const tempText = cursor.querySelector(".fc-cursor-temp");
    const hourlyTemps = row.hourlyTemps || [];
    const hourlyActual = row.hourlyActual || [];
    const actualHourlyValues = hourlyTemps.filter(
      (value, hour) => value !== null && hourlyActual[hour]
    );
    const forecastHourlyValues = hourlyTemps.filter(
      (value, hour) => value !== null && !hourlyActual[hour]
    );
    const fracHour = Math.max(
      0,
      Math.min(23, (cursorX - model.padL - model.slot * index) / (model.slot / 24) - 0.5)
    );
    const hoverHour = Math.round(fracHour);
    const loHour = Math.floor(fracHour);
    const hiHour = Math.ceil(fracHour);
    let hourlyValue = null;
    let hourlyIsActual = false;
    if (loHour === hiHour) {
      hourlyValue = hourlyTemps[loHour] ?? null;
      hourlyIsActual = hourlyValue !== null && !!hourlyActual[loHour];
    } else if (hourlyTemps[loHour] != null && hourlyTemps[hiHour] != null) {
      hourlyValue = hourlyTemps[loHour] + (hourlyTemps[hiHour] - hourlyTemps[loHour]) * (fracHour - loHour);
      hourlyIsActual = !!hourlyActual[loHour] && !!hourlyActual[hiHour];
    } else {
      for (let offset = 0; offset < 24 && hourlyValue === null; offset += 1) {
        const forwardIndex = hoverHour + offset;
        const backwardIndex = hoverHour - offset;
        const forward = hourlyTemps[forwardIndex];
        const backward = offset === 0 ? undefined : hourlyTemps[backwardIndex];
        if (forward !== undefined && forward !== null) {
          hourlyValue = forward;
          hourlyIsActual = !!hourlyActual[forwardIndex];
        } else if (backward !== undefined && backward !== null) {
          hourlyValue = backward;
          hourlyIsActual = !!hourlyActual[backwardIndex];
        }
      }
    }
    const tempValue = hourlyValue !== null
      ? hourlyValue
      : (row.tempActual !== null ? row.tempActual : row.tempForecast);
    let tempTextX = 0;
    let tempTextY = 0;
    if (tempValue === null) {
      if (dot) dot.style.display = "none";
      if (tempText) tempText.style.display = "none";
    } else {
      const cy = model.padT + model.plotH * (1 - (tempValue - model.loT) / (model.hiT - model.loT));
      if (dot) {
        dot.setAttribute("cx", cursorX.toFixed(2));
        dot.setAttribute("cy", cy.toFixed(2));
        dot.style.fill = hourlyIsActual ? "#8fd0ff" : "";
        dot.style.display = "";
      }
      if (tempText) {
        tempTextX = Math.max(model.padL + 16, Math.min(cursorX, model.width - model.padR - 16));
        tempTextY = Math.max(model.padT + 10, cy - 10);
        tempText.setAttribute("x", tempTextX.toFixed(2));
        tempText.setAttribute("y", tempTextY.toFixed(2));
        const parts = [];
        if (hourlyValue !== null) {
          parts.push(
            `${String(hoverHour).padStart(2, "0")}:00 ${hourlyIsActual ? "actual" : "forecast"} ${hourlyValue.toFixed(1)} °C`
          );
        }
        if (row.tempActual !== null) parts.push(`Actual ${row.tempActual.toFixed(1)} °C`);
        if (row.tempForecast !== null) {
          parts.push(`${row.tempActual !== null ? "Forecast" : "Mean"} ${row.tempForecast.toFixed(1)} °C`);
        }
        tempText.textContent = parts.join(" · ");
        tempText.style.display = "";
      }
    }
    cursor.style.display = "";

    const items = row.values
      .map((item) => {
        const missing = item.value === null;
        const quiet = missing || item.value === 0;
        return `<div class="fc-tip-row${quiet ? " fc-tip-row-muted" : ""}">
            <span class="fc-tip-dot" style="background:${this._esc(item.color)};"></span>
            <span class="fc-tip-name">${this._esc(item.label)}</span>
            <span class="fc-tip-val">${missing ? "–" : `${item.value.toFixed(2)} kWh`}</span>
          </div>`;
      })
      .join("");
    const tempParts = [];
    if (actualHourlyValues.length && forecastHourlyValues.length) {
      tempParts.push(
        `Actual ${Math.min(...actualHourlyValues).toFixed(1)}–${Math.max(...actualHourlyValues).toFixed(1)} °C`
      );
      tempParts.push(
        `Forecast ${Math.min(...forecastHourlyValues).toFixed(1)}–${Math.max(...forecastHourlyValues).toFixed(1)} °C`
      );
    } else if (actualHourlyValues.length) {
      tempParts.push(
        `Actual hourly ${Math.min(...actualHourlyValues).toFixed(1)}–${Math.max(...actualHourlyValues).toFixed(1)} °C`
      );
    } else if (forecastHourlyValues.length) {
      tempParts.push(
        `Hourly ${Math.min(...forecastHourlyValues).toFixed(1)}–${Math.max(...forecastHourlyValues).toFixed(1)} °C`
      );
    }
    if (row.tempActual !== null) tempParts.push(`Actual ${row.tempActual.toFixed(1)} °C`);
    if (row.tempForecast !== null) {
      tempParts.push(
        `${row.tempActual !== null ? "Forecast" : "Mean"} ${row.tempForecast.toFixed(1)} °C`
      );
    }
    const tempRow = tempParts.length
      ? `<div class="fc-tip-temp">${this._esc(tempParts.join(" · "))}</div>`
      : "";
    const note = row.actual ? `<div class="fc-tip-note">Recorded actual</div>` : "";
    const stamp = this._dateStamp(row.date);
    // Rebuild the tooltip only when the hovered day changes; repositioning
    // on every pointer move keeps the sweep smooth.
    if (this._hoverTipIndex !== index) {
      this._hoverTipIndex = index;
      tip.innerHTML = `
      <div class="fc-tip-head"><span>${this._esc(row.weekday || "Day")}<span class="fc-tip-date">${this._esc(stamp)}</span></span><span>${row.total.toFixed(2)} kWh</span></div>
      ${items}
      ${tempRow}
      ${note}`;
    }

    tip.style.display = "block";
    const boxRect = box.getBoundingClientRect();
    const tipW = tip.offsetWidth || 0;
    const tipH = tip.offsetHeight || 0;
    const pointerX = event.clientX - boxRect.left;
    const pointerY = event.clientY - boxRect.top;
    // Approximate the on-chart temperature readout's footprint in box
    // coordinates, so the overlay can be steered clear of it.
    let tempBox = null;
    if (tempValue !== null && tempText && tempText.textContent) {
      const scaleX = rect.width / model.width;
      const scaleY = rect.height / model.height;
      const halfW = (tempText.textContent.length * 4.4 * scaleX) / 2 + 4;
      tempBox = {
        x: rect.left - boxRect.left + tempTextX * scaleX - halfW,
        y: rect.top - boxRect.top + tempTextY * scaleY - 9 * scaleY,
        w: halfW * 2,
        h: 12 * scaleY,
      };
    }
    const fits = (l, t) => l >= 4 && t >= 4 && l + tipW <= boxRect.width - 4 && t + tipH <= boxRect.height - 4;
    const clashes = (l, t) => tempBox
      && l < tempBox.x + tempBox.w && l + tipW > tempBox.x && t < tempBox.y + tempBox.h && t + tipH > tempBox.y;
    const centredTop = Math.max(4, Math.min(pointerY - tipH / 2, boxRect.height - tipH - 4));
    const candidates = [
      [pointerX + 16, centredTop],
      [pointerX - tipW - 16, centredTop],
      [Math.max(4, Math.min(pointerX - tipW / 2, boxRect.width - tipW - 4)), tempBox ? tempBox.y - tipH - 6 : centredTop],
      [Math.max(4, Math.min(pointerX - tipW / 2, boxRect.width - tipW - 4)), tempBox ? tempBox.y + tempBox.h + 6 : centredTop],
    ];
    let [left, top] = candidates.find(([l, t]) => fits(l, t) && !clashes(l, t))
      || [Math.max(4, Math.min(pointerX + 16, boxRect.width - tipW - 4)), centredTop];
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  _hideChart(tip, cursor) {
    this._hoverTipIndex = null;
    if (tip) {
      tip.style.display = "none";
      tip.innerHTML = "";
      tip.style.background = "";
      tip.style.color = "";
    }
    if (cursor) cursor.style.display = "none";
  }

  _hoverHeat(event, box, tip, cell) {
    if (!box || !tip || !cell) return;
    const dayLabel = cell.getAttribute("data-fc-h-day") || "";
    const hour = Number(cell.getAttribute("data-fc-h-hour"));
    const kwhRaw = cell.getAttribute("data-fc-h-kwh");
    const fcKwhRaw = cell.getAttribute("data-fc-h-fc-kwh");
    const kwh = Number(kwhRaw);
    const fcKwh = Number(fcKwhRaw);
    const temp = cell.getAttribute("data-fc-h-temp");
    const fcTemp = cell.getAttribute("data-fc-h-fc-temp");
    const kind = cell.getAttribute("data-fc-h-kind") || "forecast";
    const tempKind = cell.getAttribute("data-fc-h-temp-kind") || "forecast";
    const hourNum = Number.isInteger(hour) ? hour : 0;
    const range = `${String(hourNum).padStart(2, "0")}:00–${String((hourNum + 1) % 24).padStart(2, "0")}:00`;
    const hasKwh = Number.isFinite(kwh) && kwh > 0;
    const hasActualKwh = kwhRaw !== null && kwhRaw !== "" && Number.isFinite(kwh);
    const hasFcKwh = fcKwhRaw !== null && fcKwhRaw !== "" && Number.isFinite(fcKwh);
    const isActual = kind === "actual";
    const showBothKwh = isActual && hasActualKwh && hasFcKwh;
    const showBothTemp = isActual && tempKind === "actual"
      && temp !== null && temp !== "" && Number.isFinite(Number(temp))
      && fcTemp !== null && fcTemp !== "" && Number.isFinite(Number(fcTemp));
    let tone = "";
    if (showBothKwh && fcKwh !== kwh) {
      const under = fcKwh < kwh;
      // Same deep tone in light and dark mode so the coloured tooltip stays
      // readable on the light card instead of washing out to near-white.
      tone = under ? { bg: "#134E4A", fg: "#99F6E4" } : { bg: "#4C1D95", fg: "#DDD6FE" };
    }
    const inherit = tone ? ' style="color:inherit"' : "";
    let kwhText;
    if (showBothKwh) {
      kwhText = `<div class="fc-tip-row"><span class="fc-tip-name"${inherit}>Actual/ Forecast</span><span class="fc-tip-val"${inherit}>${kwh.toFixed(1)}kWh/${fcKwh.toFixed(1)}kWh</span></div>`;
    } else if (hasKwh) {
      kwhText = `<div class="fc-tip-row"><span class="fc-tip-name"${inherit}>${isActual ? "Actual" : "Forecast"}</span><span class="fc-tip-val"${inherit}>${kwh.toFixed(2)} kWh</span></div>`;
    } else {
      kwhText = `<div class="fc-tip-row fc-tip-row-muted"><span class="fc-tip-name"${inherit}>${isActual ? "Actual" : "Forecast"}</span><span class="fc-tip-val"${inherit}>${isActual ? "no actual" : "no forecast"}</span></div>`;
    }
    let tempText = "";
    if (showBothTemp) {
      tempText = `<div class="fc-tip-row"><span class="fc-tip-name"${inherit}>Actual/ Forecast temp</span><span class="fc-tip-val"${inherit}>${Number(temp).toFixed(1)}°C/${Number(fcTemp).toFixed(1)}°C</span></div>`;
    } else if (temp !== null && temp !== undefined && temp !== "" && Number.isFinite(Number(temp))) {
      const tempLabel = tempKind === "actual" ? "Actual temp" : "Temperature";
      tempText = `<div class="fc-tip-row"><span class="fc-tip-name"${inherit}>${tempLabel}</span><span class="fc-tip-val"${inherit}>${Number(temp).toFixed(1)} °C</span></div>`;
    }
    // Per-device actual consumption for elapsed hours, with the same
    // legend colours and names as the bar chart.
    let deviceRows = "";
    if (isActual) {
      let entries = [];
      try {
        entries = JSON.parse(cell.getAttribute("data-fc-h-actual-devices") || "[]");
      } catch (_err) {
        entries = [];
      }
      if (Array.isArray(entries) && entries.length) {
        deviceRows = `<div class="fc-tip-devices">${entries.map((entry) => {
          const value = Number(entry && entry[3]);
          const muted = !Number.isFinite(value) || value === 0;
          return `<div class="fc-tip-row${muted ? " fc-tip-row-muted" : ""}"><span class="fc-tip-dot" style="background:${this._esc(entry[2] || "#5bc0ff")}"></span><span class="fc-tip-name">${this._esc(entry[1] || entry[0] || "")}</span><span class="fc-tip-val">${Number.isFinite(value) ? `${value.toFixed(2)} kWh` : "–"}</span></div>`;
        }).join("")}</div>`;
      }
    }
    tip.innerHTML = `
      <div class="fc-tip-head"${inherit}><span>${this._esc(dayLabel)}</span><span>${this._esc(range)}</span></div>
      ${kwhText}
      ${tempText}
      ${deviceRows}`;
    tip.style.background = tone ? tone.bg : "";
    tip.style.color = tone ? tone.fg : "";
    tip.style.display = "block";
    const boxRect = box.getBoundingClientRect();
    const cellRect = typeof cell.getBoundingClientRect === "function" ? cell.getBoundingClientRect() : boxRect;
    const tipW = tip.offsetWidth || 0;
    const tipH = tip.offsetHeight || 0;
    const pointerX = event && Number.isFinite(event.clientX) ? event.clientX - boxRect.left : 0;
    const pointerY = event && Number.isFinite(event.clientY) ? event.clientY - boxRect.top : cellRect.top - boxRect.top;
    let left = pointerX + 16;
    if (left + tipW > boxRect.width - 4) left = Math.max(4, pointerX - tipW - 16);
    const top = Math.max(4, Math.min(pointerY - tipH / 2, boxRect.height - tipH - 4));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  _heatTempColor(temp) {
    if (temp === null || temp === undefined || temp === "") return null;
    const value = Number(temp);
    if (!Number.isFinite(value)) return null;
    const index = Math.max(0, Math.min(60, Math.round(value) + 20));
    return FORECAST_HEAT_TEMP_PALETTE[index];
  }

  _heatTextOn(hex, tempC) {
    // Readability by temperature band: white on the cold and hot ends,
    // dark on the pale middle. Falls back to background luminance when
    // the temperature is unknown (e.g. missing-data cells).
    const temp = Number(tempC);
    if (Number.isFinite(temp)) {
      const rounded = Math.round(temp);
      return rounded <= -4 || rounded >= 29
        ? { color: "#FFFFFF", glow: "rgba(255,255,255,.95)" }
        : { color: "#111827", glow: "rgba(17,24,39,.65)" };
    }
    const raw = String(hex || "").replace("#", "");
    const linear = [0, 2, 4].map((i) => {
      const c = parseInt(raw.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const lum = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    return lum > 0.179
      ? { color: "#111827", glow: "rgba(17,24,39,.65)" }
      : { color: "#FFFFFF", glow: "rgba(255,255,255,.95)" };
  }

  _dayTotal(row) {
    // One source for every day-total display (heatmap Total column, per-day
    // pills, bar chart): the published total, falling back to the sum of the
    // hourly cells for payloads without a total.
    const total = Number(row && row.total);
    if (Number.isFinite(total) && total > 0) return total;
    const hourly = Array.isArray(row && row.hourly) ? row.hourly : [];
    if (!hourly.length) return NaN;
    return hourly.reduce((sum, cell) => sum + (Number.isFinite(Number(cell && cell.kwh)) ? Number(cell.kwh) : 0), 0);
  }

  _heatmap(payload) {
    const days = (payload.daily || []).filter(
      (row) => row && Array.isArray(row.hourly) && row.hourly.length > 0
    );
    const dark = this._isDarkMode();
    const theme = dark ? "fc-heat-dark" : "fc-heat-light";
    const missingBg = dark ? "#162330" : "#F1F5F9";
    const missingColor = dark ? "#9eb8c8" : "#64748B";
    if (!days.length) {
      return `<div class="fc-heat ${theme}">
          <div class="fc-heat-surround">
            <div class="fc-heat-head"><div class="fc-heat-title">Hourly kWh by day</div></div>
            <div class="fc-heat-empty">Hourly detail is not available for these days yet.</div>
          </div>
        </div>`;
    }
    const todayIso = this._todayIso();
    const detail = payload.today_detail && typeof payload.today_detail === "object" ? payload.today_detail : null;
    const actualByHour = {};
    const actualDevicesByHour = {};
    const actualTempByHour = {};
    if (detail && String(detail.date || "") === todayIso && Array.isArray(detail.hourly_actual)) {
      detail.hourly_actual.forEach((item) => {
        const hour = Number(item && item.hour);
        const kwh = Number(item && item.kwh);
        if (Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isFinite(kwh)) {
          actualByHour[hour] = kwh;
          if (item && item.devices && typeof item.devices === "object") {
            actualDevicesByHour[hour] = item.devices;
          }
        }
      });
    }
    // Device labels and graph colours for the elapsed-hour hover breakdown.
    const heatDevices = Array.isArray(payload.devices) ? payload.devices : [];
    const heatColors = this._colors(heatDevices);
    if (detail && String(detail.date || "") === todayIso && detail.hourly_actual_temp && typeof detail.hourly_actual_temp === "object") {
      Object.entries(detail.hourly_actual_temp).forEach(([key, value]) => {
        const hour = Number(key);
        const temp = Number(value);
        if (Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isFinite(temp)) {
          actualTempByHour[hour] = temp;
        }
      });
    }
    const currentHour = detail && String(detail.date || "") === todayIso && Number.isInteger(Number(detail.current_hour))
      ? Number(detail.current_hour)
      : null;
    let header = `<div class="fc-heat-cell fc-heat-corner">Day</div><div class="fc-heat-cell fc-heat-total-head">Total</div>`;
    for (let hour = 0; hour < 24; hour += 1) {
      header += `<div class="fc-heat-cell fc-heat-hour">${String(hour).padStart(2, "0")}</div>`;
    }
    const dayMeta = [];
    const cellHtmlByDate = {};
    const body = days.map((row) => {
      const byHour = {};
      row.hourly.forEach((cell) => {
        const hour = Number(cell && cell.hour);
        if (Number.isInteger(hour) && hour >= 0 && hour <= 23) byHour[hour] = cell;
      });
      const date = String(row.date || "");
      const stamp = this._dateStamp(date);
      const fullLabel = `${String(row.weekday || "")}${stamp ? ` ${stamp}` : ""}`.trim();
      const dayLabel = this._dayOrdinal(date, row.weekday);
      const dayTotal = this._dayTotal(row);
      dayMeta.push({ date, fullLabel, dayLabel, shortLabel: this._dayShort(date, row.weekday), dayTotal });
      const cellHtmlByHour = {};
      cellHtmlByDate[date] = cellHtmlByHour;
      let cells = `<div class="fc-heat-cell fc-heat-day${date === todayIso ? " fc-heat-today" : ""}" title="${this._esc(fullLabel)}">${this._esc(dayLabel)}</div><div class="fc-heat-cell fc-heat-total" title="${this._esc(fullLabel)} · forecast total ${dayTotal.toFixed(2)} kWh">${dayTotal.toFixed(2)}</div>`;
      for (let hour = 0; hour < 24; hour += 1) {
        const cell = byHour[hour];
        const forecastKwh = cell ? Number(cell.kwh) : NaN;
        const hasForecast = Number.isFinite(forecastKwh) && forecastKwh > 0;
        const isToday = date === todayIso;
        const isPast = isToday && currentHour !== null && hour < currentHour;
        const isCurrent = isToday && currentHour !== null && hour === currentHour;
        const actualKwh = isPast ? Number(actualByHour[hour]) : NaN;
        const hasActual = Number.isFinite(actualKwh);
        const useActual = isPast && hasActual;
        const kwh = useActual ? actualKwh : forecastKwh;
        const hasValue = Number.isFinite(kwh) && kwh > 0;
        const text = hasValue ? kwh.toFixed(1) : "·";
        const rawForecastTemp = cell ? cell.temp_c : null;
        const forecastTemp = rawForecastTemp !== null && rawForecastTemp !== undefined && Number.isFinite(Number(rawForecastTemp))
          ? Number(rawForecastTemp)
          : NaN;
        const actualTemp = useActual ? Number(actualTempByHour[hour]) : NaN;
        const displayTemp = Number.isFinite(actualTemp) ? actualTemp : forecastTemp;
        const tempAttr = Number.isFinite(displayTemp) ? displayTemp.toFixed(1) : "";
        const tempKind = Number.isFinite(actualTemp) ? "actual" : (Number.isFinite(forecastTemp) ? "forecast" : "");
        const kwhAttr = Number.isFinite(kwh) ? Number(kwh).toFixed(2) : "";
        const fcKwhAttr = Number.isFinite(forecastKwh) ? forecastKwh.toFixed(2) : "";
        const fcTempAttr = Number.isFinite(forecastTemp) ? forecastTemp.toFixed(1) : "";
        let tempBgHex = this._heatTempColor(displayTemp);
        let bgTempValue = Number.isFinite(displayTemp) ? displayTemp : NaN;
        if (isCurrent && !tempBgHex) {
          // The weather provider only publishes hourly temperatures from the
          // next hour onward, so the current hour often has no forecast
          // temperature yet. Colour it like its neighbours from the nearest
          // known temperature (background only; the hover data keeps the true
          // forecast value) instead of the missing-data grey.
          const nextCell = byHour[hour + 1];
          const nextForecastTemp = nextCell ? Number(nextCell.temp_c) : NaN;
          const bgTemp = [actualTempByHour[hour], actualTempByHour[hour - 1], nextForecastTemp, Number(row.mean_temp)]
            .map((value) => Number(value))
            .find((value) => Number.isFinite(value));
          tempBgHex = bgTemp !== undefined ? this._heatTempColor(bgTemp) : null;
          if (bgTemp !== undefined) bgTempValue = bgTemp;
        }
        const bg = tempBgHex || missingBg;
        const ink = this._heatTextOn(bg, bgTempValue);
        const txtColor = hasValue || tempBgHex ? ink.color : missingColor;
        const glow = useActual || isCurrent ? `;text-shadow:0 0 4px ${ink.glow},0 0 8px ${ink.glow}` : "";
        const kind = useActual ? "actual" : "forecast";
        let actualDevicesAttr = "";
        if (useActual && actualDevicesByHour[hour]) {
          const entries = heatDevices
            .map((device) => {
              const key = String(device && device.key ? device.key : "");
              const value = Number(actualDevicesByHour[hour][key]);
              return Number.isFinite(value) ? [key, String((device && device.label) || key), heatColors[key] || "#5bc0ff", value] : null;
            })
            .filter(Boolean);
          if (entries.length) {
            actualDevicesAttr = ` data-fc-h-actual-devices="${this._esc(JSON.stringify(entries))}"`;
          }
        }
        const cellHtml = `<div class="fc-heat-cell fc-heat-kwh${useActual ? " fc-heat-past" : ""}${isCurrent ? " fc-heat-current" : ""}" style="background:${bg};color:${txtColor}${glow}" data-fc-h-day="${this._esc(dayLabel)}" data-fc-h-date="${this._esc(date)}" data-fc-h-hour="${hour}" data-fc-h-kwh="${this._esc(kwhAttr)}" data-fc-h-temp="${this._esc(tempAttr)}" data-fc-h-temp-kind="${tempKind}" data-fc-h-kind="${kind}" data-fc-h-fc-kwh="${this._esc(fcKwhAttr)}" data-fc-h-fc-temp="${this._esc(fcTempAttr)}"${actualDevicesAttr}>${text}</div>`;
        cellHtmlByHour[hour] = cellHtml;
        cells += cellHtml;
      }
      return cells;
    }).join("");
    const mobileHeader = `<div class="fc-heat-cell fc-heat-corner">Hour</div>` + dayMeta.map((meta) => {
      const totalText = Number.isFinite(meta.dayTotal) ? `${meta.dayTotal.toFixed(2)} kWh` : "—";
      return `<div class="fc-heat-cell fc-heat-day-head${meta.date === todayIso ? " fc-heat-today" : ""}" title="${this._esc(meta.fullLabel)} · forecast total ${totalText}">${this._esc(meta.shortLabel)}<span>${this._esc(totalText)}</span></div>`;
    }).join("");
    const mobileBody = Array.from({ length: 24 }, (_, hour) => {
      const isCurrentRow = hour === currentHour && days.some((row) => String(row.date || "") === todayIso);
      let rowHtml = `<div class="fc-heat-cell fc-heat-hour-m${isCurrentRow ? " fc-heat-current" : ""}">${String(hour).padStart(2, "0")}</div>`;
      dayMeta.forEach((meta) => {
        const cellHtml = cellHtmlByDate[meta.date] && cellHtmlByDate[meta.date][hour];
        if (cellHtml) rowHtml += cellHtml;
      });
      return rowHtml;
    }).join("");
    const mobileGrid = `<div class="fc-heat-grid fc-heat-grid-mobile" style="grid-template-columns: 44px repeat(${Math.max(1, dayMeta.length)}, minmax(0, 1fr));">${mobileHeader}${mobileBody}</div>`;
    return `
      <div class="fc-heat ${theme}">
        <div class="fc-heat-surround">
          <div class="fc-heat-head">
            <div class="fc-heat-title">Hourly kWh by day</div>
            <div class="fc-heat-scale"><i style="background:#08519C"></i>-20°C<i style="background:#68A6CF"></i>0°C<i style="background:#D9F0A3"></i>10°C<i style="background:#FED382"></i>20°C<i style="background:#E31A1C"></i>40°C</div>
          </div>
          <div class="fc-heat-scroll"><div class="fc-heat-grid">${header}${body}</div>${mobileGrid}</div>
        </div>
        <div class="fc-tip" aria-hidden="true" style="display:none"></div>
      </div>`;
  }

  _legend(payload) {
    const daily = Array.isArray(payload && payload.daily) ? payload.daily : [];
    const fmtTemp = (value) => Number.isFinite(value) ? `${this._fixed(value, 1)}°C` : "—";
    if (!daily.length) {
      return `<div class="fc-empty">No forecast days available.</div>`;
    }
    return daily.map((row) => {
      const date = String(row && row.date ? row.date : "");
      const label = this._dayOrdinal(date, row && row.weekday)
        .replace(/^([A-Za-z]+)/, (wd) => wd.toUpperCase());
      const usage = this._dayTotal(row);
      const rawMean = row && row.mean_temp;
      const mean = (rawMean === null || rawMean === undefined || rawMean === "") ? NaN : Number(rawMean);
      const hourly = Array.isArray(row && row.hourly_temps_c) ? row.hourly_temps_c : [];
      const hourlyNums = hourly
        .filter((v) => v !== null && v !== undefined && v !== "")
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v));
      const low = hourlyNums.length ? Math.min(...hourlyNums) : (Number.isFinite(mean) ? mean : NaN);
      const high = hourlyNums.length ? Math.max(...hourlyNums) : (Number.isFinite(mean) ? mean : NaN);
      const usageText = Number.isFinite(usage) ? this._fixed(usage, 2) : "—";
      const tempText = [
        Number.isFinite(low) && Number.isFinite(high) ? `${fmtTemp(low)}–${fmtTemp(high)}` : "",
        Number.isFinite(mean) ? `avg ${Math.round(mean)}°C` : "",
      ].filter(Boolean).join(" · ");
      return `
      <div class="fc-pill fc-day-pill" title="${this._esc(date)}">
        <div class="fc-day-head"><div class="fc-pill-label">${this._esc(label)}</div><div class="fc-day-kwh">${this._esc(usageText)}<span class="fc-day-kwh-unit">kWh</span></div></div>
        <div class="fc-day-temp">${this._esc(tempText)}</div>
      </div>`;
    }).join("");
  }

  _render() {
    if (!this._hass) return;
    const payload = this._payload();
    const signature = JSON.stringify({
      title: this._config && this._config.title ? this._config.title : "",
      status: payload ? payload.status : "missing",
      daily: payload ? payload.daily.map((row) => `${row.date}:${row.total}:${row.p10_total || ""}:${row.p90_total || ""}`).join(",") : "",
      hourly: payload ? payload.daily.map((row) => `${row.date}:${(row.hourly_temps_c || []).join(",")}:${(row.hourly || []).map((cell) => cell && cell.kwh).join(",")}`).join("|") : "",
      yesterday:
        payload && payload.yesterday ? JSON.stringify(payload.yesterday) : "",
      todayActual:
        payload && payload.today_detail && payload.today_detail.hourly_actual_temp
          ? JSON.stringify(payload.today_detail.hourly_actual_temp)
          : "",
      liveTemperature: this._liveTemperature(),
      today: this._todayIso(),
      dark: this._isDarkMode(),
      confidence: payload ? `${payload.week_p10_kwh}|${payload.week_p90_kwh}|${payload.confidence || ""}` : "",
    });
    if (signature === this._lastSig && this.querySelector(".fc-root")) return;
    this._lastSig = signature;

    if (!payload) {
      this.innerHTML = `
        <ha-card style="${this._cardStyle()}">
          <div class="fc-root" data-status="missing" style="padding:16px;">
            <div class="fc-title">${this._esc((this._config && this._config.title) || "Deye Energy Forecast")}</div>
            <div class="fc-waiting">Waiting for <code>${this._esc(this._entities().week)}</code> to publish the first forecast.</div>
          </div>
        </ha-card>`;
      return;
    }

    if (!payload.daily.length) {
      this.innerHTML = `
        <ha-card style="${this._cardStyle()}">
          <div class="fc-root" data-status="${this._esc(payload.status)}" style="padding:16px;">
            <div class="fc-title">${this._esc((this._config && this._config.title) || "Deye Energy Forecast")}</div>
            <div class="fc-waiting">${this._esc(FORECAST_STATUS[payload.status] || FORECAST_STATUS.unavailable)}</div>
          </div>
        </ha-card>`;
      return;
    }

    const statusText = FORECAST_STATUS[payload.status] || "";
    const banner = statusText
      ? `<div class="fc-banner">${this._esc(statusText)}</div>`
      : "";
    const errors = payload.errors && payload.errors.length
      ? `<div class="fc-errors">${payload.errors.map((error) => `<div>${this._esc(error)}</div>`).join("")}</div>`
      : "";
    const todayNote = payload.daily[0] && payload.daily[0].date === this._todayIso()
      ? "today"
      : "first forecast day";
    this.innerHTML = `
      <ha-card style="${this._cardStyle()}">
        <style>
          .fc-root { font-family: Roboto,Arial,sans-serif; font-size: 14px; color: #eef7ff; }
          .fc-title { font-size: 20px; font-weight: 700; color: #eef7ff; }
          .fc-banner { margin-top: 12px; padding: 9px 12px; border-radius: 10px; background: rgba(255,183,77,.12); border: 1px solid rgba(255,183,77,.35); color: #ffd9a0; font-size: 12px; }
          .fc-errors { margin-top: 8px; color: #9eb8c8; font-size: 11px; }
          .fc-pills { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; margin-top: 12px; }
          .fc-pill { padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,.03); border: 1px solid rgba(118,166,190,.16); }
          .fc-pill-actual { background: rgba(126,226,45,.06); border-color: rgba(126,226,45,.28); }
          .fc-pill-actual .fc-pill-label { color: #9fe3a8; }
          .fc-pill-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
          .fc-pill-label { font-size: 10px; color: #9eb8c8; text-transform: uppercase; letter-spacing: .04em; line-height: 1.2; }
          .fc-pill-value { font-size: 19px; font-weight: 700; color: #eef7ff; margin-top: 0; line-height: 1.1; white-space: nowrap; }
          .fc-pill-unit { font-size: 11px; font-weight: 500; color: #9eb8c8; margin-left: 3px; }
          .fc-pill-note { font-size: 10px; color: #6f8798; margin-top: 2px; line-height: 1.25; }
          .fc-pill-note.fc-weather-line { display: flex; align-items: center; gap: 5px; color: #9eb8c8; }
          .fc-weather-icon { --mdc-icon-size: 14px; --iron-icon-width: 14px; --iron-icon-height: 14px; width: 14px; height: 14px; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; }
          .fc-pill-button { cursor: pointer; transition: border-color .15s ease, background .15s ease, box-shadow .15s ease; }
          .fc-pill-button:hover, .fc-pill-button:focus-visible { border-color: rgba(126,226,45,.6); background: rgba(126,226,45,.1); outline: none; box-shadow: 0 0 0 1px rgba(126,226,45,.35); }
          .fc-pill-delta { font-weight: 600; }
          .fc-delta-high { color: #ffb74d; }
          .fc-delta-low { color: #8fd0ff; }
          .fc-delta-ok { color: #9fe3a8; }
          .fc-pill-hint { margin-top: 2px; font-size: 9px; color: #9fe3a8; }
          .fc-today-progress { height: 3px; border-radius: 999px; background: rgba(158,184,200,.2); margin-top: 4px; overflow: hidden; }
          .fc-today-progress-fill { height: 100%; border-radius: 999px; background: #7ee22d; box-shadow: 0 0 6px rgba(126,226,45,.45); }
          .fc-chart { margin-top: 14px; }
          .fc-inline-legend { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px 16px; margin-top: 8px; font-size: 10px; color: #cfe3f0; pointer-events: none; }
          .fc-leg-item { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
          .fc-leg-item i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; border: 1px solid rgba(255,255,255,.35); box-shadow: inset 0 0 0 1px rgba(0,0,0,.25); flex: 0 0 auto; }
          .fc-leg-line { width: 18px; height: 3px; border-radius: 0; border: none; box-shadow: none; background: var(--fc-temp, #FEF3C7); }
          .fc-leg-line-actual { background: #8fd0ff; }
          .fc-chartbox { position: relative; }
          .fc-surround { background: linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,.01)); border-radius: 12px; border: 1px solid rgba(118,166,190,.16); padding: 8px 8px 6px; }
          .fc-svg { width: 100%; height: auto; display: block; touch-action: pan-y; pointer-events: auto; }

          .fc-heat { margin-top: 14px; position: relative; }
          .fc-heat-surround { background: linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,.01)); border-radius: 12px; border: 1px solid rgba(118,166,190,.16); padding: 10px; }
          .fc-heat-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
          .fc-heat-title { font-size: 12px; font-weight: 600; color: #cfe3f0; }
          .fc-heat-light .fc-heat-title { color: #0F172A; }
          .fc-heat-scale { display: flex; align-items: center; gap: 5px; font-size: 10px; color: #6f8798; }
          .fc-heat-light .fc-heat-scale, .fc-heat-light .fc-heat-empty { color: #475569; }
          .fc-heat-scale i { display: inline-block; width: 16px; height: 8px; border-radius: 2px; border: 1px solid rgba(118,166,190,.2); }
          .fc-heat-scroll { overflow-x: auto; margin-top: 8px; padding: 1px 1px 2px 3px; }
          .fc-heat-grid { display: grid; grid-template-columns: 58px 62px repeat(24, minmax(20px, 1fr)); gap: 2px; min-width: 680px; }
          .fc-heat-grid-mobile { display: none; min-width: 0; width: 100%; touch-action: pan-y; }
          .fc-heat-day-head { flex-direction: column; gap: 1px; padding: 4px 2px; line-height: 1.2; text-align: center; }
          .fc-heat-day-head span { font-size: 9px; font-weight: 600; opacity: .75; }
          .fc-heat-hour-m { font-weight: 700; }
          .fc-heat-cell { min-height: 20px; display: flex; align-items: center; justify-content: center; border-radius: 3px; font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; color: #eef7ff; }
          .fc-heat-corner, .fc-heat-hour, .fc-heat-total-head { font-size: 10px; font-weight: 700; border: 1.5px solid #CBD5E1; background: #F1F5F9; color: #0F172A; }
          .fc-heat-dark .fc-heat-corner, .fc-heat-dark .fc-heat-hour, .fc-heat-dark .fc-heat-total-head { background: #0B1220; color: #F8FAFC; border-color: #334155; }
          .fc-heat-corner { position: sticky; left: 0; z-index: 3; box-shadow: 2px 0 6px rgba(0, 0, 0, 0.12); }
          .fc-heat-total-head { position: sticky; left: 58px; z-index: 3; }
          .fc-heat-day { justify-content: flex-start; font-weight: 700; font-size: 10px; white-space: nowrap; background: #F8FAFC; color: #1E293B; border: 1.5px solid #CBD5E1; box-shadow: 2px 0 6px rgba(0, 0, 0, 0.12); position: sticky; left: 0; z-index: 2; }
          .fc-heat-total { background: #F8FAFC; border: 1.5px solid #CBD5E1; color: #1E293B; font-size: 10px; font-weight: 700; position: sticky; left: 58px; z-index: 2; }
          .fc-heat-dark .fc-heat-day, .fc-heat-dark .fc-heat-total { background: #111827; color: #E2E8F0; border-color: #334155; }
          .fc-heat-today { outline: 1px solid rgba(126,226,45,.5); }
          .fc-heat-kwh { border: 1px solid rgba(118,166,190,.08); font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; }
          .fc-heat-past { font-weight: 700; }
          .fc-heat-current { animation: fc-heat-current-pulse 2s ease-in-out infinite; }
          .fc-heat-light .fc-heat-current { animation-name: fc-heat-current-light; }
          @keyframes fc-heat-current-pulse {
            0%, 100% { box-shadow: 0 0 0 2px rgba(248,250,252,.95), 0 0 6px rgba(248,250,252,.55); }
            50% { box-shadow: 0 0 0 2px rgba(248,250,252,.35), 0 0 12px rgba(248,250,252,.15); }
          }
          @keyframes fc-heat-current-light {
            0%, 100% { box-shadow: 0 0 0 2px rgba(15,23,42,.9), 0 0 6px rgba(15,23,42,.45); }
            50% { box-shadow: 0 0 0 2px rgba(15,23,42,.3), 0 0 12px rgba(15,23,42,.12); }
          }
          .fc-heat-empty { margin-top: 6px; font-size: 10px; color: #6f8798; }

          .fc-value { fill: #eef7ff; font-size: 9px; font-weight: 600; }
          .fc-value-actual { fill: #9fe3a8; }
          .fc-axis { fill: #9eb8c8; font-size: 8px; }
          .fc-axis-actual { fill: #9fe3a8; }
          .fc-axis-stamp { fill: #6f8798; font-size: 7px; }
          .fc-bar-today { animation: fc-bar-pulse 3s ease-in-out infinite; }
          @keyframes fc-bar-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .5; } }
          .fc-cursor-col { fill: rgba(158,184,200,.07); }
          .fc-cursor-line { stroke: rgba(158,184,200,.5); stroke-width: 1; stroke-dasharray: 3 3; }
          .fc-cursor-dot { fill: var(--fc-temp, #FEF3C7); stroke: #06131c; stroke-width: 1.4; }
          .fc-cursor-temp { fill: var(--fc-temp, #FEF3C7); font-size: 8px; font-weight: 600; }
          .fc-tip { position: absolute; z-index: 3; pointer-events: none; display: none; min-width: 168px; max-width: 260px; padding: 8px 10px; border-radius: 10px; background: rgba(4,14,22,.96); border: 1px solid rgba(118,166,190,.42); box-shadow: 0 10px 24px rgba(0,0,0,.45); }
          .fc-tip-head { display: flex; justify-content: space-between; gap: 12px; font-size: 11px; font-weight: 600; color: #9eb8c8; margin-bottom: 6px; }
          .fc-tip-date { color: #6f8798; font-weight: 500; margin-left: 6px; }
          .fc-tip-row { display: flex; align-items: center; gap: 6px; line-height: 1.55; font-size: 11px; }
          .fc-tip-row-muted { opacity: .55; }
          .fc-tip-dot { width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
          .fc-tip-name { flex: 1 1 auto; color: #cfe3f0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .fc-tip-val { color: #eef7ff; font-variant-numeric: tabular-nums; }
          .fc-tip-temp { margin-top: 6px; color: #ffd9a0; font-size: 10px; }
          .fc-tip-devices { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(158,184,200,.25); }
          .fc-tip-note { margin-top: 4px; color: #9fe3a8; font-size: 11px; }
          .fc-modal { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; font-family: Roboto,Arial,sans-serif; }
          .fc-modal[hidden] { display: none; }
          .fc-modal-backdrop { position: absolute; inset: 0; background: rgba(2,9,19,.74); }
          .fc-modal-panel { position: relative; width: min(680px, 100%); max-width: 100%; min-width: 0; max-height: min(84vh, 640px); overflow-y: auto; overflow-x: hidden; box-sizing: border-box; background: linear-gradient(180deg,#06131c,#040d14); border: 1px solid rgba(118,166,190,.4); border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,.6); color: #eef7ff; }
          .fc-modal-panel-today { width: min(700px, 100%); }
          .fc-modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 14px 16px 10px; background: linear-gradient(180deg,#071620,rgba(7,22,32,.92)); border-bottom: 1px solid rgba(118,166,190,.22); }
          .fc-modal-title { font-size: 16px; font-weight: 700; }
          .fc-modal-sub { font-size: 11px; color: #9eb8c8; margin-top: 2px; }
          .fc-modal-close { flex: 0 0 auto; width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(118,166,190,.35); background: rgba(255,255,255,.04); color: #cfe3f0; font-size: 18px; line-height: 1; cursor: pointer; }
          .fc-modal-close:hover, .fc-modal-close:focus-visible { border-color: rgba(255,183,77,.6); color: #ffd9a0; outline: none; }
          .fc-modal-body { padding: 4px 16px 0; min-width: 0; }
          .fc-table-scroll { overflow-x: auto; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; }
          .fc-table { width: 100%; border-collapse: collapse; font-size: 12px; }
          .fc-table th { padding: 8px 6px; text-align: left; color: #9eb8c8; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; border-bottom: 1px solid rgba(118,166,190,.22); white-space: normal; line-height: 1.25; vertical-align: bottom; }
          .fc-table td { padding: 8px 6px; border-bottom: 1px solid rgba(118,166,190,.12); vertical-align: middle; }
          .fc-table tfoot td { border-bottom: none; border-top: 1px solid rgba(118,166,190,.28); font-weight: 700; }
          .fc-table .fc-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
          .fc-table-item { display: flex; align-items: center; gap: 7px; }
          .fc-table-dot { width: 9px; height: 9px; border-radius: 50%; flex: 0 0 auto; }
          .fc-row-high td { background: rgba(255,183,77,.07); }
          .fc-row-low td { background: rgba(91,192,255,.07); }
          .fc-badge { display: inline-block; padding: 2px 8px; border-radius: 999px; border: 1px solid transparent; font-size: 10px; font-weight: 600; white-space: nowrap; }
          .fc-badge-ok { color: #9fe3a8; background: rgba(126,226,45,.12); border-color: rgba(126,226,45,.3); }
          .fc-badge-high { color: #ffb74d; background: rgba(255,183,77,.12); border-color: rgba(255,183,77,.35); }
          .fc-badge-low { color: #8fd0ff; background: rgba(91,192,255,.12); border-color: rgba(91,192,255,.35); }
          .fc-badge-muted { color: #6f8798; background: rgba(255,255,255,.04); border-color: rgba(118,166,190,.2); }
          .fc-modal-foot { padding: 10px 16px 16px; font-size: 11px; color: #9eb8c8; }
          .fc-modal-note { padding: 10px 0 2px; font-size: 12px; color: #9eb8c8; }
          .fc-temp-actual { color: #8fd0ff; font-weight: 600; }
          .fc-temp-forecast { color: #ffd9a0; font-weight: 600; }
          .fc-temp-sep { color: #6f8798; }
          @media (prefers-reduced-motion: reduce) {
            .fc-bar-today { animation: none; }
            .fc-heat-current { animation: none; box-shadow: 0 0 0 2px currentColor; }
          }
          .fc-legend { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 8px; margin-top: 12px; }
          .fc-day-pill { padding: 8px 10px; }
          .fc-day-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
          .fc-day-head .fc-pill-label { margin: 0; }
          .fc-day-kwh { font-size: 16px; font-weight: 700; color: #eef7ff; font-variant-numeric: tabular-nums; white-space: nowrap; }
          .fc-day-kwh-unit { font-size: 11px; font-weight: 500; color: #9eb8c8; margin-left: 1px; }
          .fc-day-temp { margin-top: 5px; min-height: 13px; font-size: 10px; color: #9eb8c8; white-space: nowrap; }
          .fc-waiting { margin-top: 10px; color: #9eb8c8; font-size: 13px; }
          .fc-empty { margin-top: 10px; color: #9eb8c8; font-size: 13px; }
          @media (max-width: 520px) {
            .fc-pill-value { font-size: 18px; }
            .fc-modal { padding: 10px; }
            .fc-modal-panel { max-height: calc(100vh - 20px); }
            .fc-modal-head { padding: 12px 12px 9px; gap: 8px; }
            .fc-modal-title { font-size: 15px; }
            .fc-modal-body { padding: 4px 10px 0; }
            .fc-modal-foot { padding: 10px 12px 14px; }
            .fc-table { font-size: 11px; }
            .fc-table th { padding: 6px 4px; font-size: 10px; }
            .fc-table td { padding: 6px 4px; }
            .fc-table-item { gap: 5px; }
            .fc-badge { padding: 2px 6px; }
          }
          @media (max-width: 640px) {
            .fc-heat-scroll { overflow-x: visible; }
            .fc-heat-grid { display: none; }
            .fc-heat-grid-mobile { display: grid; }
            .fc-heat-cell { min-height: 28px; font-size: 11px; }
            .fc-heat-kwh { min-height: 28px; font-size: 11px; }
            .fc-heat-day-head { font-size: 11px; min-height: 34px; }
            .fc-heat-hour-m { font-size: 11px; }
          }
        </style>
        <div class="fc-root" data-status="${this._esc(payload.status)}" style="padding:16px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div class="fc-title">${this._esc((this._config && this._config.title) || "Deye Energy Forecast")}</div>
            </div>
          </div>
          ${banner}
          <div class="fc-pills">
            ${this._yesterdayPill(payload)}
            ${this._todayPill(payload)}
            ${this._tomorrowPill(payload)}
            ${this._weekPill(payload)}
          </div>
          <div class="fc-chart">${this._chart(payload)}</div>
          ${this._heatmap(payload)}
          <div class="fc-legend">${this._legend(payload)}</div>
          ${errors}
        </div>
      </ha-card>
      ${this._todayModal(payload)}
      ${this._yesterdayModal(payload)}`;
    this._wire();
  }

  _cardStyle() {
    return "overflow:hidden;background:radial-gradient(circle at 18% 0%,rgba(26,106,164,.22),transparent 34%),linear-gradient(180deg,#020913,#06131c 54%,#050b10);border:1px solid rgba(101,142,164,.32);box-shadow:0 18px 45px rgba(0,0,0,.35);color:#eef7ff;--primary-text-color:#eef7ff;--secondary-text-color:#9eb8c8;--divider-color:rgba(118,166,190,.22);";
  }
}
