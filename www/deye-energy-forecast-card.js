// Resource revision: v=0.8.2.0
const FORECAST_PALETTE = ["#5bc0ff", "#bc63ff", "#f6a619", "#7ee22d", "#ff7a45", "#42d4c4"];

const FORECAST_STATUS = {
  ok: "",
  no_weather: "Waiting for the daily weather forecast before the next refit.",
  insufficient_history: "Not enough complete daily history yet — the figures use the days available.",
  error: "The forecast could not be updated. The previous values are shown when available.",
  unavailable: "The forecast sensors have not published a value yet.",
};

export class DeyeEnergyForecastCard extends HTMLElement {
  constructor() {
    super();
    this._hass = null;
    this._config = {};
    this._lastSig = "";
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
    return {
      status: String(attrs.status || "unavailable"),
      generated_at: attrs.generated_at || "",
      weather_entity: attrs.weather_entity || "",
      temperature_entity: attrs.temperature_entity || "",
      fit_days: attrs.fit_days,
      daily,
      devices,
      totals: attrs.totals || {},
      week_total:
        this._number(ids.week) !== null
          ? this._number(ids.week)
          : Number.isFinite(Number(attrs.week_total))
          ? Number(attrs.week_total)
          : null,
      today_total: this._number(ids.today),
      tomorrow_total: this._number(ids.tomorrow),
      errors: Array.isArray(attrs.errors) ? attrs.errors : [],
    };
  }

  _colors(devices) {
    const colors = {};
    devices.forEach((device, index) => {
      colors[String(device && device.key ? device.key : index)] =
        FORECAST_PALETTE[index % FORECAST_PALETTE.length];
    });
    return colors;
  }

  _esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  _fixed(value, digits = 1) {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(digits) : "–";
  }

  _pill(label, value, note) {
    return `
      <div class="fc-pill">
        <div class="fc-pill-label">${this._esc(label)}</div>
        <div class="fc-pill-value">${value === null ? "–" : this._fixed(value, 2)}<span class="fc-pill-unit">kWh</span></div>
        <div class="fc-pill-note">${this._esc(note || "")}</div>
      </div>`;
  }

  _chart(payload) {
    const daily = payload.daily;
    const devices = payload.devices;
    const colors = this._colors(devices);
    const width = 720;
    const height = 300;
    const padL = 46;
    const padR = 46;
    const padT = 24;
    const padB = 52;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const totals = daily.map((row) => Number(row && row.total) || 0);
    const maxTotal = Math.max(1, ...totals);
    const headroom = maxTotal * 1.18;
    const slot = plotW / Math.max(1, daily.length);
    const barW = Math.min(54, slot * 0.58);
    const baseY = padT + plotH;

    const yKwh = (value) => padT + plotH * (1 - (Number(value) || 0) / headroom);

    let grid = "";
    for (let index = 0; index <= 4; index += 1) {
      const value = (headroom * index) / 4;
      const y = yKwh(value);
      grid += `<line x1="${padL}" y1="${y.toFixed(2)}" x2="${width - padR}" y2="${y.toFixed(2)}" stroke="rgba(158,184,200,.14)" stroke-dasharray="4 4"/>`;
      grid += `<text x="${padL - 8}" y="${(y + 4).toFixed(2)}" text-anchor="end" fill="#9eb8c8" font-size="10">${value.toFixed(1)}</text>`;
    }

    const temps = daily
      .map((row) => (row && Number.isFinite(Number(row.mean_temp)) ? Number(row.mean_temp) : null))
      .filter((value) => value !== null);
    const minT = temps.length ? Math.min(...temps) : 0;
    const maxT = temps.length ? Math.max(...temps) : 1;
    const spanT = Math.max(1, maxT - minT);
    const loT = minT - spanT * 0.2;
    const hiT = maxT + spanT * 0.2;
    const yTemp = (value) => padT + plotH * (1 - (Number(value) - loT) / (hiT - loT));

    let bars = "";
    let labels = "";
    daily.forEach((row, index) => {
      const x = padL + slot * index + (slot - barW) / 2;
      let cursor = baseY;
      devices.forEach((device) => {
        const key = String(device && device.key ? device.key : "");
        const value = Number(row && row.devices ? row.devices[key] : 0) || 0;
        if (value <= 0) return;
        const barHeight = Math.max(0, (value / headroom) * plotH);
        cursor -= barHeight;
        bars += `<rect x="${x.toFixed(2)}" y="${cursor.toFixed(2)}" width="${barW.toFixed(2)}" height="${barHeight.toFixed(2)}" rx="2" fill="${this._esc(colors[key] || "#5bc0ff")}"><title>${this._esc(device.label || key)}: ${value.toFixed(2)} kWh</title></rect>`;
      });
      const total = Number(row && row.total) || 0;
      labels += `<text x="${(x + barW / 2).toFixed(2)}" y="${(yKwh(total) - 7).toFixed(2)}" text-anchor="middle" fill="#eef7ff" font-size="11" font-weight="600">${total.toFixed(1)}</text>`;
      const weekday = String(row && row.weekday ? row.weekday : "");
      const stamp = String(row && row.date ? row.date : "").slice(5).replace("-", "/");
      labels += `<text x="${(x + barW / 2).toFixed(2)}" y="${height - padB + 20}" text-anchor="middle" fill="#9eb8c8" font-size="11">${this._esc(weekday)}</text>`;
      labels += `<text x="${(x + barW / 2).toFixed(2)}" y="${height - padB + 34}" text-anchor="middle" fill="#6f8798" font-size="10">${this._esc(stamp)}</text>`;
    });

    let tempMarkup = "";
    if (temps.length) {
      let segment = [];
      const flush = () => {
        if (segment.length > 1) {
          tempMarkup += `<polyline points="${segment.join(" ")}" fill="none" stroke="#ffd9a0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        segment = [];
      };
      daily.forEach((row, index) => {
        const value = row && Number.isFinite(Number(row.mean_temp)) ? Number(row.mean_temp) : null;
        if (value === null) {
          flush();
          return;
        }
        const cx = padL + slot * index + slot / 2;
        const cy = yTemp(value);
        segment.push(`${cx.toFixed(2)},${cy.toFixed(2)}`);
        tempMarkup += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="3.2" fill="#ffd9a0" stroke="#06131c" stroke-width="1.2"><title>${value.toFixed(1)} °C</title></circle>`;
      });
      flush();
      tempMarkup += `<text x="${width - padR + 8}" y="${(yTemp(maxT) + 4).toFixed(2)}" fill="#ffd9a0" font-size="10">${maxT.toFixed(1)}°</text>`;
      tempMarkup += `<text x="${width - padR + 8}" y="${(yTemp(minT) + 4).toFixed(2)}" fill="#ffd9a0" font-size="10">${minT.toFixed(1)}°</text>`;
    }

    return `
      <svg class="fc-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Seven day power forecast with daily mean temperature" style="width:100%;height:auto;display:block;background:linear-gradient(180deg,rgba(255,255,255,.02),rgba(255,255,255,.01));border-radius:12px;border:1px solid rgba(118,166,190,.16);">
        ${grid}
        ${bars}
        ${tempMarkup}
        ${labels}
      </svg>`;
  }

  _legend(payload) {
    const colors = this._colors(payload.devices);
    if (!payload.devices.length) {
      return `<div class="fc-empty">No forecast devices are configured.</div>`;
    }
    return payload.devices
      .map((device) => {
        const key = String(device && device.key ? device.key : "");
        const total = Number(payload.totals[key]);
        let fit = "usage mean";
        if (device && device.weather_dependent === false) {
          fit = "usage mean";
        } else if (device && device.weather_sensitive) {
          fit = `R² ${this._fixed(device.r2, 2)}`;
        } else {
          fit = "flat mean";
        }
        return `
          <div class="fc-chip" title="${this._esc(device.energy_entity || "")}">
            <span class="fc-swatch" style="background:${this._esc(colors[key] || "#5bc0ff")};"></span>
            <span class="fc-chip-name">${this._esc(device.label || key)}</span>
            <span class="fc-chip-value">${Number.isFinite(total) ? total.toFixed(1) : "–"} kWh</span>
            <span class="fc-chip-fit">${this._esc(fit)}</span>
          </div>`;
      })
      .join("");
  }

  _footer(payload) {
    const parts = [];
    if (payload.fit_days) parts.push(`${payload.fit_days}-day fit`);
    if (payload.weather_entity) parts.push(payload.weather_entity);
    if (payload.temperature_entity) parts.push(`probe ${payload.temperature_entity}`);
    if (payload.generated_at) {
      const stamp = new Date(payload.generated_at);
      if (!Number.isNaN(stamp.getTime())) parts.push(`Updated ${stamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
    }
    if (!parts.length) return "";
    return `<div class="fc-footer">${this._esc(parts.join(" · "))}</div>`;
  }

  _render() {
    if (!this._hass) return;
    const payload = this._payload();
    const signature = JSON.stringify({
      title: this._config && this._config.title ? this._config.title : "",
      status: payload ? payload.status : "missing",
      generated: payload ? payload.generated_at : "",
      daily: payload ? payload.daily.map((row) => `${row.date}:${row.total}`).join(",") : "",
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
    const todayNote = payload.daily[0] && payload.daily[0].date === new Date().toISOString().slice(0, 10)
      ? "today"
      : "first forecast day";
    const tomorrowNote = payload.daily.length > 1 ? payload.daily[1].weekday || "next day" : "next day";

    this.innerHTML = `
      <ha-card style="${this._cardStyle()}">
        <style>
          .fc-root { font-family: Roboto,Arial,sans-serif; font-size: 14px; color: #eef7ff; }
          .fc-title { font-size: 20px; font-weight: 700; color: #eef7ff; }
          .fc-sub { color: #9eb8c8; font-size: 12px; margin-top: 4px; }
          .fc-banner { margin-top: 12px; padding: 9px 12px; border-radius: 10px; background: rgba(255,183,77,.12); border: 1px solid rgba(255,183,77,.35); color: #ffd9a0; font-size: 12px; }
          .fc-errors { margin-top: 8px; color: #9eb8c8; font-size: 11px; }
          .fc-pills { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-top: 14px; }
          .fc-pill { padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,.03); border: 1px solid rgba(118,166,190,.16); }
          .fc-pill-label { font-size: 11px; color: #9eb8c8; text-transform: uppercase; letter-spacing: .04em; }
          .fc-pill-value { font-size: 22px; font-weight: 700; color: #eef7ff; margin-top: 2px; }
          .fc-pill-unit { font-size: 12px; font-weight: 500; color: #9eb8c8; margin-left: 4px; }
          .fc-pill-note { font-size: 11px; color: #6f8798; margin-top: 2px; }
          .fc-chart { margin-top: 14px; }
          .fc-legend { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
          .fc-chip { display: flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; background: rgba(255,255,255,.03); border: 1px solid rgba(118,166,190,.16); font-size: 12px; }
          .fc-swatch { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
          .fc-chip-name { color: #eef7ff; }
          .fc-chip-value { color: #9eb8c8; }
          .fc-chip-fit { color: #6f8798; }
          .fc-footer { margin-top: 12px; font-size: 11px; color: #6f8798; }
          .fc-waiting { margin-top: 10px; color: #9eb8c8; font-size: 13px; }
          .fc-empty { margin-top: 10px; color: #9eb8c8; font-size: 13px; }
          @media (max-width: 520px) {
            .fc-pill-value { font-size: 18px; }
            .fc-chip-fit { display: none; }
          }
        </style>
        <div class="fc-root" data-status="${this._esc(payload.status)}" style="padding:16px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div class="fc-title">${this._esc((this._config && this._config.title) || "Deye Energy Forecast")}</div>
              <div class="fc-sub">Next 7 days · ${payload.devices.length} Home items · weather from ${this._esc(payload.weather_entity || "the weather forecast")}${payload.temperature_entity ? ` · history probe ${this._esc(payload.temperature_entity)}` : ""}</div>
            </div>
          </div>
          ${banner}
          <div class="fc-pills">
            ${this._pill("Today", payload.today_total, todayNote)}
            ${this._pill("Tomorrow", payload.tomorrow_total, tomorrowNote)}
            ${this._pill("Next 7 days", payload.week_total, "sum of daily bars")}
          </div>
          <div class="fc-chart">${this._chart(payload)}</div>
          <div class="fc-legend">${this._legend(payload)}</div>
          ${errors}
          ${this._footer(payload)}
        </div>
      </ha-card>`;
  }

  _cardStyle() {
    return "overflow:hidden;background:radial-gradient(circle at 18% 0%,rgba(26,106,164,.22),transparent 34%),linear-gradient(180deg,#020913,#06131c 54%,#050b10);border:1px solid rgba(101,142,164,.32);box-shadow:0 18px 45px rgba(0,0,0,.35);color:#eef7ff;--primary-text-color:#eef7ff;--secondary-text-color:#9eb8c8;--divider-color:rgba(118,166,190,.22);";
  }
}
