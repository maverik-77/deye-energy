// Resource revision: v=0.8.3.24
// Default theme-aware Forecast bar colours for the known Home items, keyed by
// the forecast slug; editable per row in Power Flow -> Home.
const POWER_FORECAST_DEVICE_COLORS = {
  left_ac: { dark: "#38BDF8", light: "#0284C7" },
  right_ac: { dark: "#6366F1", light: "#4F46E5" },
  unifi: { dark: "#2DD4BF", light: "#0D9488" },
  washing: { dark: "#FBBF24", light: "#D97706" },
  washing_machine: { dark: "#FBBF24", light: "#D97706" },
  washer: { dark: "#FBBF24", light: "#D97706" },
  dryer: { dark: "#FB7185", light: "#E11D48" },
};
const POWER_FORECAST_DEFAULT_COLOR = { dark: "#5bc0ff", light: "#0284c7" };

export class DeyeEnergyInverterConfigCard extends HTMLElement {
  constructor() {
    super();
    this._hass = null;
    this._config = {};
    this._inverterConfig = null;
    this._inverterConfigLoading = false;
    this._inverterConfigLoaded = false;
    this._inverterConfigError = "";
    this._inverterConfigDrafts = {};
    this._inverterConfigSaving = {};
    this._inverterConfigMessages = {};
    this._inverterDatetimeStatus = null;
    this._inverterDatetimeSyncing = false;
    this._inverterDatetimeMessage = "";
    this._topTab = "inverter_config";
    this._inverterConfigSubTab = "inverter";
    this._powerFlowSubTab = "general";
    this._graphConfigSubTab = "";
    this._pendingApply = null; // {groupKey, groupLabel, values, changes}
    this._forceReloadOnConnect = true;
    this._lastRenderSig = "";
    this._powerFlowDraft = null;
    this._powerFlowSaving = false;
    this._powerFlowMessage = "";
    this._powerFlowDraftDirty = false;
    this._pfDraftSource = null;
    this._pfDisplaySource = null;
    this._pfDisplayCache = null;
    this._pfDisplayKey = null;
    this._graphsDraft = null;
    this._graphsSaving = false;
    this._graphsMessage = "";
    this._graphsDraftDirty = false;
    this._graphsDraftSource = null;
    this._editingField = false;
    this._focusoutRenderTimer = null;
  }

  setConfig(config) {
    this._config = config || {};
    this._pfDraftSource = null;
    this._pfDisplaySource = null;
    this._pfDisplayCache = null;
    this._pfDisplayKey = null;
  }

  getCardSize() { return 8; }

  static getStubConfig() {
    return { title: "Inverter configuration" };
  }

  connectedCallback() {
    this._forceReloadOnConnect = true;
    this._lastRenderSig = "";
    if (this._hass) this._loadLive(true);
    this._render();
  }

  disconnectedCallback() {
    if (this._focusoutRenderTimer) {
      clearTimeout(this._focusoutRenderTimer);
      this._focusoutRenderTimer = null;
    }
    this._editingField = false;
    this._pfDraftSource = null;
    this._pfDisplaySource = null;
    this._pfDisplayCache = null;
    this._pfDisplayKey = null;
  }

  set hass(hass) {
    this._hass = hass;
    if (this.isConnected && this._forceReloadOnConnect) {
      this._loadLive(true);
    } else {
      this._render();
    }
  }

  /* ---------- helpers ---------- */
  escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  asNumber(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const text = String(value).trim();
    if (!text || ["unknown", "unavailable", "none", "null", "nan", "inf", "-inf"].includes(text.toLowerCase())) return null;
    const normalized = text.replace(",", ".");
    const match = normalized.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
    if (!match) return null;
    const parsed = Number(match[0]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  formatNumber(value, digits = 2) {
    const number = this.asNumber(value);
    return number === null ? "missing" : number.toFixed(digits);
  }

  hasService(domain, service) {
    return Boolean(this._hass?.services?.[domain]?.[service]);
  }

  async callService(domain, service, data = {}) {
    return this._hass.callService(domain, service, data);
  }

  async callServiceWithResponse(domain, service, data = {}) {
    if (typeof this._hass?.callService !== "function") return undefined;
    try {
      return await this._hass.callService(domain, service, data, undefined, false, true);
    } catch (error) {
      if (!/return_response|does not support response/i.test(String(error?.message || ""))) throw error;
      return this.callService(domain, service, data);
    }
  }

  /* ---------- data loading ---------- */
  inverterConfigGroups() {
    return Array.isArray(this._inverterConfig?.groups) ? this._inverterConfig.groups : [];
  }

  async _loadLive(force = false) {
    if (!this._hass) return false;
    if (!this.hasService("deye_energy", "get_inverter_configuration")) {
      this._inverterConfigError = "The deye_energy.get_inverter_configuration service is unavailable. Reload the integration after installing the new version.";
      this._forceReloadOnConnect = false;
      this._render();
      return false;
    }
    if (this._inverterConfigLoading) return false;
    if (!force && this._inverterConfigLoaded && !this._forceReloadOnConnect) return true;
    this._inverterConfigLoading = true;
    this._inverterConfigError = "";
    this._forceReloadOnConnect = false;
    this._render();
    try {
      const response = await this.callServiceWithResponse("deye_energy", "get_inverter_configuration", {});
      const nested = response?.response ?? response?.result;
      let payload = response;
      if (Array.isArray(response)) payload = { groups: response };
      else if (!Array.isArray(payload?.groups) && Array.isArray(nested?.groups)) payload = nested;
      const groups = Array.isArray(payload?.groups) ? payload.groups : [];
      if (!groups.length) throw new Error("No inverter configuration groups were returned");
      const datetimeStatus = payload?.datetime_status ?? nested?.datetime_status ?? response?.datetime_status ?? null;
      this._inverterConfig = { groups, datetime_status: datetimeStatus };
      this._inverterDatetimeStatus = datetimeStatus;
      if (!this._editingField) this._inverterConfigDrafts = {};
      this._inverterConfigLoaded = true;
      this._inverterConfigMessages = {};
      this._pendingApply = null;
      return true;
    } catch (error) {
      this._inverterConfigError = `Could not read inverter configuration: ${error?.message || error}`;
      return false;
    } finally {
      this._inverterConfigLoading = false;
      this._render();
    }
  }

  async syncInverterDatetime() {
    if (this._inverterDatetimeSyncing) return false;
    if (!this.hasService("deye_energy", "sync_inverter_datetime")) {
      this._inverterDatetimeMessage = "The deye_energy.sync_inverter_datetime service is unavailable. Reload the integration after installing the new version.";
      this._render();
      return false;
    }
    this._inverterDatetimeSyncing = true;
    this._inverterDatetimeMessage = "";
    this._render();
    try {
      const response = await this.callServiceWithResponse("deye_energy", "sync_inverter_datetime", {});
      const nested = response?.response ?? response?.result;
      const payload = response?.status !== undefined ? response : (nested?.status !== undefined ? nested : response);
      if (payload?.status === "failed" || payload?.error) {
        throw new Error(payload?.error || "Sync failed");
      }
      this._inverterDatetimeMessage = `Synced inverter time to ${payload?.ha_time || payload?.synced_value || "Home Assistant server time"}.`;
      await this._loadLive(true);
      return true;
    } catch (error) {
      this._inverterDatetimeMessage = `Sync failed: ${error?.message || error}`;
      this._render();
      return false;
    } finally {
      this._inverterDatetimeSyncing = false;
      this._render();
    }
  }

  /* ---------- field helpers ---------- */
  inverterConfigFieldValue(field) {
    if (Object.prototype.hasOwnProperty.call(this._inverterConfigDrafts, field.key)) {
      return this._inverterConfigDrafts[field.key];
    }
    if (field.domain === "switch") return field.value === true ? "true" : "false";
    return field.value === null || field.value === undefined ? "" : String(field.value);
  }

  _fieldDisplay(field) {
    const display = String(field.display_value ?? "Not mapped");
    const unit = display === "Not mapped" || display === "Unavailable" || !field.unit ? "" : ` ${String(field.unit)}`;
    return `${display}${unit}`.trim();
  }

  _draftDisplay(field, raw) {
    if (field.domain === "switch") return (raw === true || raw === "true" || raw === "on") ? "On" : "Off";
    const unit = field.unit ? ` ${String(field.unit)}` : "";
    return `${String(raw ?? "")}${unit}`.trim();
  }

  inverterConfigInput(groupKey, field) {
    const key = this.escapeHtml(String(field.key));
    if (!field.writable) {
      const display = this._fieldDisplay(field);
      const reason = field.read_only_reason && field.read_only_reason !== "Not mapped"
        ? `<small class="ic-muted">${this.escapeHtml(String(field.read_only_reason))}</small>` : "";
      return `<span class="ic-readonly" data-inverter-config-display="${key}">${this.escapeHtml(display)}</span>${reason}`;
    }
    const value = this.inverterConfigFieldValue(field);
    const attrs = `data-inverter-config-field="${key}" data-inverter-config-group="${this.escapeHtml(String(groupKey))}"`;
    if (field.domain === "number") {
      const min = field.min === null || field.min === undefined ? "" : ` min="${this.escapeHtml(String(field.min))}"`;
      const max = field.max === null || field.max === undefined ? "" : ` max="${this.escapeHtml(String(field.max))}"`;
      const step = field.step === null || field.step === undefined ? "" : ` step="${this.escapeHtml(String(field.step))}"`;
      const unit = field.unit ? ` <span class="ic-unit">${this.escapeHtml(String(field.unit))}</span>` : "";
      return `<label class="ic-field"><input type="number" inputmode="decimal" ${attrs}${min}${max}${step} value="${this.escapeHtml(String(value))}">${unit}</label>`;
    }
    const options = field.domain === "switch"
      ? [["true", "On"], ["false", "Off"]]
      : (Array.isArray(field.options) ? field.options.map((option) => [String(option), String(option)]) : []);
    const optionsHtml = options.map(([optionValue, label]) =>
      `<option value="${this.escapeHtml(String(optionValue))}"${String(optionValue) === String(value) ? " selected" : ""}>${this.escapeHtml(String(label))}</option>`
    ).join("");
    return `<select class="ic-select" ${attrs}>${optionsHtml}</select>`;
  }

  collectInverterConfigDrafts() {
    this.querySelectorAll("[data-inverter-config-field]").forEach((el) => {
      this._inverterConfigDrafts[el.dataset.inverterConfigField] = el.value;
    });
  }

  /* ---------- apply with confirmation ---------- */
  _validateAndBuildChanges(groupKey) {
    const group = this.inverterConfigGroups().find((item) => item.key === groupKey);
    if (!group) return { error: "Group not found" };
    this.collectInverterConfigDrafts();
    const values = {};
    const changes = [];
    for (const field of group.fields) {
      if (!field.writable) continue;
      const raw = this.inverterConfigFieldValue(field);
      let parsed;
      if (field.domain === "number") {
        parsed = Number(String(raw).replace(",", "."));
        if (!Number.isFinite(parsed)) return { error: `${field.label}: enter a valid number` };
        const min = Number(field.min);
        const max = Number(field.max);
        const step = Number(field.step);
        if (Number.isFinite(min) && Number.isFinite(max) && (parsed < min || parsed > max)) {
          return { error: `${field.label}: enter a value between ${min} and ${max}` };
        }
        if (Number.isFinite(step) && step > 0 && Number.isFinite(min)) {
          const steps = (parsed - min) / step;
          if (Math.abs(steps - Math.round(steps)) > 1e-6) {
            return { error: `${field.label}: value must follow step ${step}` };
          }
        }
      } else if (field.domain === "switch") {
        parsed = raw === true || raw === "true" || raw === "on";
      } else {
        const option = String(raw ?? "");
        if (Array.isArray(field.options) && field.options.length && !field.options.map(String).includes(option)) {
          return { error: `${field.label}: unsupported selection` };
        }
        parsed = option;
      }
      values[field.key] = parsed;

      // compare to current live value
      const oldVal = field.value;
      let changed = false;
      if (field.domain === "number") {
        const oldNum = Number(oldVal);
        changed = !(Number.isFinite(oldNum) && Math.abs(oldNum - parsed) < 1e-9);
      } else if (field.domain === "switch") {
        changed = Boolean(oldVal) !== Boolean(parsed);
      } else {
        changed = String(oldVal ?? "") !== String(parsed ?? "");
      }
      if (changed) {
        changes.push({
          key: field.key,
          label: String(field.label || field.key),
          previous: this._fieldDisplay(field),
          current: this._draftDisplay(field, raw),
        });
      }
    }
    return { group, values, changes };
  }

  requestApplyInverterConfigGroup(groupKey) {
    if (this._inverterConfigSaving[groupKey]) return;
    const result = this._validateAndBuildChanges(groupKey);
    if (result.error) {
      this._inverterConfigMessages[groupKey] = { ok: false, text: result.error };
      this._render();
      return;
    }
    if (!Object.keys(result.values).length) {
      this._inverterConfigMessages[groupKey] = { ok: false, text: "This group has no editable fields" };
      this._render();
      return;
    }
    if (!result.changes.length) {
      this._inverterConfigMessages[groupKey] = { ok: true, text: "No changes to upload." };
      this._render();
      return;
    }
    if (!this.hasService("deye_energy", "apply_inverter_configuration_group")) {
      this._inverterConfigMessages[groupKey] = { ok: false, text: "The apply service is unavailable. Reload the integration." };
      this._render();
      return;
    }
    this._pendingApply = {
      groupKey,
      groupLabel: String(result.group.label || groupKey),
      values: result.values,
      changes: result.changes,
    };
    this._render();
  }

  cancelPendingApply() {
    this._pendingApply = null;
    this._render();
  }

  async confirmPendingApply() {
    const pending = this._pendingApply;
    if (!pending) return;
    const { groupKey, values } = pending;
    this._pendingApply = null;
    this._inverterConfigSaving[groupKey] = true;
    this._inverterConfigMessages[groupKey] = null;
    this._render();
    let msg = null;
    try {
      const response = await this.callServiceWithResponse(
        "deye_energy",
        "apply_inverter_configuration_group",
        { group: groupKey, values },
      );
      const nested = response?.response ?? response?.result;
      const payload = response?.status !== undefined ? response : nested;
      const error = payload?.error || "";
      if (payload?.status === "failed" || error) throw new Error(error || "Apply failed");
      msg = { ok: true, text: "Applied and refreshed from live values." };
    } catch (error) {
      msg = { ok: false, text: String(error?.message || error) };
    } finally {
      this._inverterConfigSaving[groupKey] = false;
      await this._loadLive(true);
      if (msg) this._inverterConfigMessages[groupKey] = msg;
      this._render();
    }
  }

  /* ---------- render ---------- */
  topTabDefs() {
    return [
      { key: "inverter_config", label: "Inverter configuration" },
      { key: "power_flow", label: "Power flow" },
      { key: "graph_config", label: "Graph config" },
      { key: "weather_slope", label: "Weather slope" },
    ];
  }

  inverterConfigSubTabDefs() {
    return [
      { key: "inverter", label: "Inverter" },
      { key: "grid", label: "Grid" },
      { key: "battery_inverter", label: "Battery settings in inverter" },
      { key: "battery_settings", label: "Battery settings" },
      { key: "mode_control", label: "Mode & control" },
      { key: "specification", label: "Specification" },
      { key: "voltages", label: "Voltages" },
      { key: "power", label: "Power" },
      { key: "battery", label: "Battery" },
      { key: "energy", label: "Energy" },
    ];
  }

  powerFlowSubTabDefs() {
    return [
      { key: "general", label: "General" },
      { key: "pv", label: "PV" },
      { key: "grid", label: "Grid" },
      { key: "inverter", label: "Inverter" },
      { key: "battery", label: "Battery" },
      { key: "home", label: "Home" },
    ];
  }

  graphConfigSubTabDefs() {
    const draft = this.graphsDraft();
    const groups = Array.isArray(draft?.groups) ? draft.groups : [];
    return groups.map((group, index) => ({
      key: String(group?.key || `group_${index + 1}`),
      label: String(group?.label || group?.key || `Group ${index + 1}`),
      index,
    }));
  }

  inverterConfigMonitorEntityState(entityId) {
    const stateObj = this._hass?.states?.[entityId];
    if (!stateObj) return { text: "Unavailable", entity: entityId };
    const raw = stateObj.state;
    if (raw === undefined || raw === null || raw === "" || raw === "unknown" || raw === "unavailable") {
      return { text: "Unavailable", entity: entityId };
    }
    const unit = String(stateObj.attributes?.unit_of_measurement || "").trim();
    const numeric = Number(raw);
    if (Number.isFinite(numeric) && unit) {
      const decimals = Math.abs(numeric) >= 100 || Number.isInteger(numeric) ? (Number.isInteger(numeric) ? 0 : 1) : 2;
      return { text: `${numeric.toFixed(decimals)} ${unit}`.trim(), entity: entityId };
    }
    if (Number.isFinite(numeric)) return { text: String(raw), entity: entityId };
    return { text: String(raw), entity: entityId };
  }

  renderInverterConfigMonitorSections(sections, shownEntities = new Set()) {
    return sections.map((section) => {
      const rows = (section.entities || []).filter((item) => item && item.entity && !shownEntities.has(item.entity)).map((item) => {
        shownEntities.add(item.entity);
        const st = this.inverterConfigMonitorEntityState(item.entity);
        return `<tr><td><strong>${this.escapeHtml(item.label)}</strong><br><small class="ic-muted">${this.escapeHtml(item.entity)}</small></td><td class="ic-mono">${this.escapeHtml(st.text)}</td></tr>`;
      }).join("");
      if (!rows) return "";
      return `<section class="ic-section"><h4>${this.escapeHtml(section.title)}</h4><div class="ic-table-wrap"><table class="ic-table"><tbody>${rows}</tbody></table></div></section>`;
    }).join("");
  }

  inverterConfigGroupByKey(key) {
    return this.inverterConfigGroups().find((group) => group.key === key) || null;
  }

  inverterConfigApplyLabel(group) {
    const key = String(group?.key || "");
    if (key === "work_mode_detail") return "Apply to Inverter";
    return `Apply ${String(group?.label || key)}`;
  }

  renderInverterConfigEditableGroup(groupKey) {
    const group = this.inverterConfigGroupByKey(groupKey);
    if (!group) return `<div class="ic-hint">This group is unavailable. Load live inverter configuration first.</div>`;
    const rows = group.fields.map((field) => `<tr><td><strong>${this.escapeHtml(String(field.label))}</strong>${field.entity_id ? `<br><small class="ic-muted">${this.escapeHtml(String(field.entity_id))}</small>` : ""}</td><td>${this.inverterConfigInput(group.key, field)}</td></tr>`).join("");
    const message = this._inverterConfigMessages[group.key];
    const saving = Boolean(this._inverterConfigSaving[group.key]);
    const label = this.escapeHtml(String(group.label));
    return `<section class="ic-section">
      <h4>${label}</h4>
      <div class="ic-table-wrap"><table class="ic-table"><tbody>${rows}</tbody></table></div>
      ${message ? `<div class="${message.ok ? "ic-hint ic-ok" : "ic-hint ic-bad"}">${this.escapeHtml(String(message.text))}</div>` : ""}
      <button class="ic-action" data-apply-inverter-config="${this.escapeHtml(String(group.key))}" ${group.writable && !saving ? "" : "disabled"}>${saving ? "Applying…" : this.escapeHtml(this.inverterConfigApplyLabel(group))}</button>
    </section>`;
  }

  graphsDisplay() {
    const states = this._hass?.states || {};
    const entry = Object.entries(states).find(([id, state]) => id.startsWith("sensor.") && id.endsWith("_dashboard_state") && state?.attributes?.graphs_display);
    const source = entry?.[1]?.attributes?.graphs_display;
    if (!source || typeof source !== "object" || Array.isArray(source)) return { schema_version: 1, groups: [] };
    return source;
  }

  graphsDraft() {
    const display = this.graphsDisplay();
    const key = JSON.stringify(display);
    if (!this._graphsDraft || (this._graphsDraftSource !== key && !this._graphsDraftDirty)) {
      this._graphsDraft = this._pfCopy(display && Object.keys(display).length ? display : { schema_version: 1, groups: [] });
      if (!Array.isArray(this._graphsDraft.groups)) this._graphsDraft.groups = [];
      this._graphsDraftSource = key;
      this._graphsDraftDirty = false;
    }
    return this._graphsDraft;
  }

  powerFlowDisplay() {
    const states = this._hass?.states || {};
    const entry = Object.entries(states).find(([id, state]) => id.startsWith("sensor.") && id.endsWith("_dashboard_state") && state?.attributes?.power_flow_display);
    const source = entry?.[1]?.attributes?.power_flow_display;
    if (!source || typeof source !== "object" || Array.isArray(source)) return {};
    const key = JSON.stringify(source);
    if (this._pfDisplayKey === key) return this._pfDisplayCache;
    this._pfDisplayKey = key;
    this._pfDisplayCache = source;
    return source;
  }

  _pfCopy(value) {
    return value === undefined || value === null ? {} : JSON.parse(JSON.stringify(value));
  }

  defaultWeatherSlopeTable() {
    // Per-degree table from -15C to +20C (36 rows). Multiplier applies to that 1C band.
    const fixed = {
      "-15":1.90,"-14":1.88,"-13":1.86,"-12":1.84,"-11":1.82,"-10":1.80,"-9":1.75,"-8":1.70,
      "-7":1.65,"-6":1.60,"-5":1.55,"-4":1.50,"-3":1.45,"-2":1.40,"-1":1.35,"0":1.30,
      "1":1.27,"2":1.24,"3":1.21,"4":1.18,"5":1.15,"6":1.12,"7":1.10,"8":1.07,"9":1.04,"10":1.02,
      "11":1.01,"12":1.00,"13":0.99,"14":0.98,"15":0.98,"16":0.98,"17":0.98,"18":0.98,"19":0.98,"20":0.98
    };
    const rows = [];
    for (let t = -15; t <= 20; t += 1) {
      rows.push({ max_temp_c: t, multiplier: fixed[String(t)] ?? 0.98 });
    }
    return rows;
  }

  normalizeWeatherSlopeTable(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const out = [];
    list.forEach((row) => {
      if (!row || typeof row !== "object") return;
      const maxTemp = Number(row.max_temp_c);
      const mult = Number(row.multiplier ?? row.kwh_per_degree_day);
      if (!Number.isFinite(maxTemp) || !Number.isFinite(mult)) return;
      out.push({
        max_temp_c: Math.round(Math.max(-40, Math.min(40, maxTemp))),
        multiplier: Math.round(Math.max(0, Math.min(10, mult)) * 1000) / 1000,
      });
    });
    out.sort((a, b) => a.max_temp_c - b.max_temp_c);
    const deduped = [];
    out.forEach((row) => {
      const prev = deduped[deduped.length - 1];
      if (prev && prev.max_temp_c === row.max_temp_c) deduped[deduped.length - 1] = row;
      else deduped.push(row);
    });
    return deduped;
  }

  _weatherSlopeRange() {
    return { min: -15, max: 20 };
  }

  _expandWeatherSlopeToPerDegree(rows) {
    const { min, max } = this._weatherSlopeRange();
    const source = this.normalizeWeatherSlopeTable(rows);
    const defaults = this.defaultWeatherSlopeTable();
    const lookup = (temp) => {
      if (!source.length) return defaults.find((r) => r.max_temp_c === temp)?.multiplier ?? 1.0;
      const match = source.find((r) => temp <= r.max_temp_c);
      const row = match || source[source.length - 1];
      const value = Number(row.multiplier);
      return Number.isFinite(value) ? value : 1.0;
    };
    const out = [];
    for (let t = min; t <= max; t += 1) {
      const m = lookup(t);
      out.push({ max_temp_c: t, multiplier: Math.round(Math.max(0, Math.min(10, m)) * 1000) / 1000 });
    }
    return out;
  }

  powerFlowDraft() {
    const display = this.powerFlowDisplay();
    const key = JSON.stringify(display);
    if (!this._powerFlowDraft || (this._pfDraftSource !== key && !this._powerFlowDraftDirty)) {
      const sourceTable = this.normalizeWeatherSlopeTable(display.weather_slope_table);
      const table = this._expandWeatherSlopeToPerDegree(sourceTable.length ? sourceTable : this.defaultWeatherSlopeTable());
      this._powerFlowDraft = {
        schema_version: 1,
        layout: String(display.layout || "cross") === "left_right" ? "left_right" : "cross",
        artwork_mode: String(display.artwork_mode || "theme").toLowerCase() === "sun" ? "sun" : "theme",
        date_format: String(display.date_format || "DD/MM/YYYY").toUpperCase() === "DD/MM" ? "DD/MM" : "DD/MM/YYYY",
        show_pv: display.show_pv !== false,
        entities: { ...(display.entities || {}) },
        node_details: this._pfCopy(display.node_details || {}),
        node_detail_layout: this.powerFlowEffectiveDetailLayout(display),
        chip_rows: {
          summary: Array.isArray(display.chip_rows?.summary)
            ? this._pfCopy(display.chip_rows.summary)
            : [],
        },
        weather_slope_table: table,
      };
      this._pfDraftSource = key;
      this._powerFlowDraftDirty = false;
    }
    return this._powerFlowDraft;
  }

  powerFlowFormats() {
    const formats = this.powerFlowDisplay().formats;
    return Array.isArray(formats) && formats.length ? formats : ["w", "kw", "kwh", "num", "gbp", "pct"];
  }

  powerFlowChipKinds() {
    const kinds = this.powerFlowDisplay().chip_kinds;
    return Array.isArray(kinds) && kinds.length ? kinds : ["import", "export", "bolt", "flame", "pound"];
  }

  powerFlowNodeGroups() {
    const groups = this.powerFlowDisplay().node_detail_keys;
    return Array.isArray(groups) && groups.length ? groups : ["grid", "pv", "inverter", "home", "battery"];
  }

  powerFlowBuiltinDetails() {
    return {
      pv: [
        { builtin: "pv_energy", label: "Today / period" },
      ],
      grid: [
        { builtin: "grid_import", label: "Import today / period" },
        { builtin: "grid_export", label: "Export today / period" },
        { builtin: "grid_voltage", label: "Voltage" },
      ],
      inverter: [
        { builtin: "inv_temperature", label: "Temperature" },
        { builtin: "inv_status", label: "Status" },
      ],
      home: [
        { builtin: "home_energy", label: "Today / period" },
        { builtin: "home_consumers", label: "Consumers" },
      ],
      battery: [
        { builtin: "batt_soc", label: "SOC" },
        { builtin: "batt_voltage", label: "Voltage" },
        { builtin: "batt_current", label: "Current" },
        { builtin: "batt_temperature", label: "Temp" },
        { builtin: "batt_charged", label: "Charged today / period" },
        { builtin: "batt_discharged", label: "Discharged today / period" },
      ],
    };
  }

  powerFlowBuiltinEntity(key, entities) {
    const mapped = {
      pv_energy: entities.pv_energy || entities.daily_pv_production,
      grid_import: entities.grid_import_energy || entities.daily_energy_bought,
      grid_export: entities.grid_export_energy || entities.daily_energy_sold,
      grid_voltage: entities.grid_l1_voltage,
      inv_temperature: entities.inverter_temperature,
      inv_status: "",
      home_energy: entities.load_energy || entities.daily_load_consumption,
      home_consumers: "",
      batt_soc: entities.battery_soc,
      batt_voltage: entities.battery_voltage,
      batt_current: entities.battery_current,
      batt_temperature: entities.battery_temperature,
      batt_charged: entities.battery_charge_energy || entities.daily_battery_charge,
      batt_discharged: entities.battery_discharge_energy || entities.daily_battery_discharge,
    };
    return mapped[key] || "";
  }

  powerFlowEffectiveDetailLayout(display) {
    const builtins = this.powerFlowBuiltinDetails();
    const layout = {};
    this.powerFlowNodeGroups().forEach((group) => {
      const configured = display.node_detail_layout?.[group];
      if (Array.isArray(configured)) {
        layout[group] = this._pfCopy(configured);
        return;
      }
      const extras = Array.isArray(display.node_details?.[group]) ? display.node_details[group] : [];
      layout[group] = [
        ...(builtins[group] || []).map((row) => ({ builtin: row.builtin })),
        ...this._pfCopy(extras),
      ];
    });
    return layout;
  }

  powerFlowLive(entityId) {
    return this.inverterConfigMonitorEntityState(entityId);
  }

  powerFlowSelect(options, selected) {
    const chosen = String(selected ?? "");
    return options.map((option) => {
      const value = String(option);
      return `<option value="${this.escapeHtml(value)}"${value === chosen ? " selected" : ""}>${this.escapeHtml(value.toUpperCase())}</option>`;
    }).join("");
  }

  availableWeatherProviders() {
    const states = this._hass?.states || {};
    return Object.keys(states)
      .filter((id) => id.startsWith("weather."))
      .map((id) => ({
        id,
        label: String(states[id]?.attributes?.friendly_name || id),
      }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
  }

  powerFlowForecastProvider() {
    const draftValue = String(this.powerFlowDraft().forecast_provider || "").trim();
    if (draftValue) return draftValue;
    const providers = this.availableWeatherProviders();
    return providers.some((provider) => provider.id === "weather.home")
      ? "weather.home"
      : (providers[0]?.id || "");
  }

  powerFlowStateSignature() {
    const display = this.powerFlowDisplay();
    const draft = this._powerFlowDraft || {};
    const ids = new Set();
    const addEntity = (value) => { if (typeof value === "string" && value.trim()) ids.add(value.trim()); };
    Object.values(display.entities || {}).forEach(addEntity);
    Object.values(draft.entities || {}).forEach(addEntity);
    const collectRows = (groups) => Object.values(groups || {}).forEach((rows) => {
      if (!Array.isArray(rows)) return;
      rows.forEach((row) => {
        addEntity(row?.entity);
        (Array.isArray(row?.items) ? row.items : []).forEach((item) => addEntity(item?.entity));
      });
    });
    collectRows(display.node_details);
    collectRows(draft.node_details);
    collectRows(display.node_detail_layout);
    collectRows(draft.node_detail_layout);
    collectRows(display.chip_rows);
    collectRows(draft.chip_rows);
    return [...ids].sort().map((id) => {
      const state = this._hass?.states?.[id];
      return `${id}=${state ? `${state.state}|${state.attributes?.unit_of_measurement || ""}` : ""}`;
    }).join(";");
  }

  powerFlowDefaultColors(label) {
    const slug = String(label || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
    return POWER_FORECAST_DEVICE_COLORS[slug] || POWER_FORECAST_DEFAULT_COLOR;
  }

  renderPowerFlowDetailRows(group) {
    const draft = this.powerFlowDraft();
    const rows = Array.isArray(draft.node_detail_layout?.[group]) ? draft.node_detail_layout[group] : [];
    const formats = this.powerFlowFormats();
    const builtinLabels = this.powerFlowBuiltinDetails()[group] || [];
    const entities = draft.entities || {};
    const weatherColumn = group === "home";
    const columns = weatherColumn ? 9 : 5;
    const body = rows.map((row, index) => {
      const builtin = row && row.builtin;
      const label = builtin
        ? (builtinLabels.find((item) => item.builtin === builtin)?.label || builtin)
        : String(row?.label ?? "");
      const entity = builtin ? this.powerFlowBuiltinEntity(builtin, entities) : String(row?.entity ?? "");
      const live = this.powerFlowLive(entity);
      const weatherCell = weatherColumn
        ? (builtin
          ? `<td class="ic-muted">—</td>`
          : `<td style="text-align:center;"><input type="checkbox" data-pf-detail="${this.escapeHtml(group)}:${index}:weather_dependent" ${row && row.weather_dependent ? "checked" : ""} aria-label="Weather dependent ${index + 1}"></td>`)
        : "";
      const usageMode = String(row?.usage_mode || "24h") === "point" ? "point" : "24h";
      const usageCell = weatherColumn
        ? (builtin
          ? `<td class="ic-muted">—</td>`
          : `<td><select class="ic-select" data-pf-detail="${this.escapeHtml(group)}:${index}:usage_mode" aria-label="Usage period ${index + 1}">
              <option value="24h"${usageMode === "24h" ? " selected" : ""}>24 hours</option>
              <option value="point"${usageMode === "point" ? " selected" : ""}>Point in time</option>
            </select></td>`)
        : "";
      const defaults = this.powerFlowDefaultColors(label);
      const colorDark = String(row?.color_dark || defaults.dark);
      const colorLight = String(row?.color_light || defaults.light);
      const colorCells = weatherColumn
        ? (builtin
          ? `<td class="ic-muted">—</td><td class="ic-muted">—</td>`
          : `<td><input type="color" value="${this.escapeHtml(colorDark)}" data-pf-detail="${this.escapeHtml(group)}:${index}:color_dark" aria-label="Dark mode bar colour ${index + 1}"></td>
             <td><input type="color" value="${this.escapeHtml(colorLight)}" data-pf-detail="${this.escapeHtml(group)}:${index}:color_light" aria-label="Light mode bar colour ${index + 1}"></td>`)
        : "";
      return `<tr>
        <td>${builtin
          ? `<span class="ic-muted">${this.escapeHtml(label)}</span>`
          : `<input type="text" class="pf-detail-label-input" value="${this.escapeHtml(label)}" data-pf-detail="${this.escapeHtml(group)}:${index}:label" aria-label="Detail label ${index + 1}">`}</td>
        <td>${builtin
          ? `<span class="ic-mono">${this.escapeHtml(entity || "Built-in")}</span>`
          : `<input type="text" class="pf-detail-entity-input" value="${this.escapeHtml(entity)}" data-pf-detail="${this.escapeHtml(group)}:${index}:entity" aria-label="Detail entity ${index + 1}">`}</td>
        <td>${builtin
          ? `<span class="ic-muted">Built-in</span>`
          : `<select class="ic-select" data-pf-detail="${this.escapeHtml(group)}:${index}:format">${this.powerFlowSelect(formats, row.format || "num")}</select>`}</td>
        <td><span class="ic-mono">${builtin && !entity ? "—" : this.escapeHtml(live.text)}</span></td>
        ${weatherCell}
        ${usageCell}
        ${colorCells}
        <td class="pf-row-actions">
          <button class="ic-btn ic-btn-secondary" data-pf-move-detail="${this.escapeHtml(group)}:${index}:up" ${index === 0 ? "disabled" : ""} aria-label="Move row ${index + 1} up">↑</button>
          <button class="ic-btn ic-btn-secondary" data-pf-move-detail="${this.escapeHtml(group)}:${index}:down" ${index === rows.length - 1 ? "disabled" : ""} aria-label="Move row ${index + 1} down">↓</button>
          <button class="ic-btn ic-btn-secondary" data-pf-remove-detail="${this.escapeHtml(group)}:${index}">Remove</button>
        </td>
      </tr>`;
    }).join("");
    const hint = weatherColumn
      ? `<p class="ic-hint">Tick <strong>Weather dependent</strong> for items whose daily energy follows the outdoor temperature (for example air conditioners). Use <strong>Usage period</strong> to choose whether an item is spread across 24 hours or forecast only at the current hour. Choose <strong>Dark colour</strong> and <strong>Light colour</strong> for the item's bars in the Forecast card (matching the Home Assistant theme). Unticked items use their own recent usage mean. The set of forecast items is exactly this Home list.</p>`
      : "";
    return `<div class="pf-edit">
      <div class="pf-edit-title">Additional data shown in the ${this.escapeHtml(group)} node</div>
      ${hint}
      <div class="ic-table-wrap"><table class="ic-table"><thead><tr><th>Label</th><th>Entity ID</th><th>Format</th><th>Live value</th>${weatherColumn ? "<th>Weather dependent</th><th>Usage period</th><th>Dark colour</th><th>Light colour</th>" : ""}<th>Order</th></tr></thead><tbody>${body || `<tr><td colspan="${columns}" class="ic-muted">No rows are shown below the divider in this node.</td></tr>`}</tbody></table></div>
      <button class="ic-btn ic-btn-secondary" data-pf-add-detail="${this.escapeHtml(group)}">Add data row</button>
    </div>`;
  }

  movePowerFlowDetailRow(group, index, direction) {
    const rows = this.powerFlowDraft().node_detail_layout?.[group];
    if (!Array.isArray(rows)) return;
    const from = Number(index);
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= rows.length) return;
    [rows[from], rows[to]] = [rows[to], rows[from]];
    this._powerFlowDraftDirty = true;
    this._render();
  }

  removePowerFlowDetailRow(group, index) {
    const rows = this.powerFlowDraft().node_detail_layout?.[group];
    if (!Array.isArray(rows)) return;
    rows.splice(Number(index), 1);
    this._powerFlowDraftDirty = true;
    this._render();
  }

  powerFlowDefaultSummaryChips() {
    const entities = this.powerFlowDraft().entities || {};
    const resolve = (key, fallback) => String(entities[key] || fallback || "");
    return [
      {
        label: "Overall grid",
        items: [
          { label: "Import", entity: resolve("overall_grid_import", "sensor.givenergy_ed2253g336_import_power"), format: "w", kind: "import", color: "#7ee22d" },
          { label: "Export", entity: resolve("overall_grid_export", "sensor.givenergy_ed2253g336_export_power"), format: "w", kind: "export", color: "#7ee22d" },
        ],
      },
      {
        label: "Electricity",
        items: [
          { label: "Import today", entity: resolve("electricity_import_today", "sensor.givenergy_ed2253g336_import_energy_today_kwh"), format: "kwh", kind: "bolt", color: "#5bc0ff" },
          { label: "Cost today", entity: resolve("electricity_cost_today", "sensor.smart_meter_electricity_cost_today"), format: "gbp", kind: "pound", color: "#ff5d70" },
        ],
      },
      {
        label: "Gas",
        items: [
          { label: "Import today", entity: resolve("gas_import_today", "sensor.smart_meter_gas_import_today"), format: "kwh", kind: "flame", color: "#5bc0ff" },
          { label: "Cost today", entity: resolve("gas_cost_today", "sensor.smart_meter_gas_cost_today"), format: "gbp", kind: "pound", color: "#ff5d70" },
        ],
      },
      {
        label: "Export",
        items: [
          { label: "Export today", entity: resolve("electricity_export_today", "sensor.givenergy_ed2253g336_export_energy_today_kwh"), format: "kwh", kind: "export", color: "#5bc0ff" },
          { label: "Income today", entity: resolve("electricity_income_today", "sensor.smart_meter_electricity_income_today"), format: "gbp", kind: "pound", color: "#7ee22d" },
        ],
      },
    ];
  }

  renderPowerFlowSummaryChips() {
    const draft = this.powerFlowDraft();
    const rows = Array.isArray(draft.chip_rows?.summary) ? draft.chip_rows.summary : [];
    const formats = this.powerFlowFormats();
    const kinds = this.powerFlowChipKinds();
    const groups = rows.map((chip, chipIndex) => {
      const items = Array.isArray(chip.items) ? chip.items : [];
      const itemRows = items.map((item, itemIndex) => `<tr>
        <td><input type="text" value="${this.escapeHtml(String(item.label ?? ""))}" data-pf-summary="${chipIndex}:${itemIndex}:label" aria-label="Summary item label ${itemIndex + 1}"></td>
        <td><input type="text" value="${this.escapeHtml(String(item.entity ?? ""))}" data-pf-summary="${chipIndex}:${itemIndex}:entity" aria-label="Summary item entity ${itemIndex + 1}"></td>
        <td><select data-pf-summary="${chipIndex}:${itemIndex}:format">${this.powerFlowSelect(formats, item.format || "num")}</select></td>
        <td><select data-pf-summary="${chipIndex}:${itemIndex}:kind">${this.powerFlowSelect(kinds, item.kind || "bolt")}</select></td>
        <td><input type="color" value="${this.escapeHtml(String(item.color || "#bc63ff"))}" data-pf-summary="${chipIndex}:${itemIndex}:color" aria-label="Summary item colour ${itemIndex + 1}"></td>
        <td><span class="ic-mono">${this.escapeHtml(this.powerFlowLive(item.entity).text)}</span></td>
        <td><button class="ic-btn ic-btn-secondary" data-pf-remove-summary-item="${chipIndex}:${itemIndex}">Remove</button></td>
      </tr>`).join("");
      return `<div class="pf-group">
        <div class="pf-edit-row">
          <input type="text" value="${this.escapeHtml(String(chip.label ?? ""))}" data-pf-chip="summary:${chipIndex}:label" aria-label="Summary chip label ${chipIndex + 1}">
          <button class="ic-btn ic-btn-secondary" data-pf-remove-chip="summary:${chipIndex}">Remove chip group</button>
        </div>
        <div class="ic-table-wrap"><table class="ic-table"><thead><tr><th>Label</th><th>Entity ID</th><th>Format</th><th>Icon</th><th>Colour</th><th>Live value</th><th></th></tr></thead><tbody>${itemRows || `<tr><td colspan="7" class="ic-muted">No items yet.</td></tr>`}</tbody></table></div>
        <button class="ic-btn ic-btn-secondary" data-pf-add-summary-item="${chipIndex}">Add item</button>
      </div>`;
    }).join("");
    return `<div class="pf-edit">
      <div class="pf-edit-title">Summary pills below the Power Flow diagram</div>
      <p class="ic-hint">While no chip groups are configured, the Power Flow card shows four default groups (Overall grid, Electricity, Gas, Export). Add chip groups here to replace them, change their sensors, or remove them. Up to 20 chip groups, 6 items each.</p>
      ${groups || `<div class="ic-hint">No summary chip groups yet — the card is showing the four default groups. Use "Load default pills" to edit them.</div>`}
      <button class="ic-btn ic-btn-secondary" data-pf-load-default-chips="1">Load default pills</button>
      <button class="ic-btn ic-btn-secondary" data-pf-add-chip="summary">Add chip group</button>
    </div>`;
  }

  renderPowerFlowNodeGroup(groupKey) {
    const display = this.powerFlowDisplay();
    const draft = this.powerFlowDraft();
    const groups = Array.isArray(display.sensor_groups) ? display.sensor_groups : [];
    const group = groups.find((g) => String(g?.key) === String(groupKey));
    if (!group) return `<div class="ic-hint">No Power Flow configuration for ${this.escapeHtml(String(groupKey))}.</div>`;
    const sensors = Array.isArray(group.sensors) ? group.sensors : [];
    const rows = sensors.map((sensor) => {
      const entity = String(draft.entities?.[sensor.key] ?? "");
      const live = this.powerFlowLive(entity);
      return `<tr>
        <td><strong>${this.escapeHtml(String(sensor.label ?? sensor.key))}</strong></td>
        <td><input type="text" class="pf-entity-input" value="${this.escapeHtml(entity)}" data-pf-entity="${this.escapeHtml(String(sensor.key))}" aria-label="Source entity for ${this.escapeHtml(String(sensor.label ?? sensor.key))}"></td>
        <td class="ic-mono">${this.escapeHtml(live.text)}</td>
      </tr>`;
    }).join("");
    const nodeGroups = new Set(this.powerFlowNodeGroups());
    const showPv = draft.show_pv !== false;
    const visibility = String(groupKey) === "pv" ? `
      <div class="ic-table-wrap"><table class="ic-table"><tbody><tr>
        <td><strong>Show PV in the Power Flow card</strong></td>
        <td><label style="display:flex;gap:6px;align-items:center;"><input type="checkbox" data-pf-show-pv="1" ${showPv ? "checked" : ""}> Show PV</label></td>
      </tr></tbody></table></div>
      <p class="ic-hint">When off, the PV node, its flow lines, glow balls and detail rows are hidden from the Power Flow card.</p>` : "";
    return `<section class="ic-section pf-group">
      <h4>${this.escapeHtml(String(group.label ?? group.key))}</h4>
      ${visibility}
      <div class="ic-table-wrap"><table class="ic-table"><thead><tr><th>Sensor</th><th>Entity ID</th><th>Live value</th></tr></thead><tbody>${rows || `<tr><td colspan="3" class="ic-muted">No sensors listed.</td></tr>`}</tbody></table></div>
      ${nodeGroups.has(group.key) ? this.renderPowerFlowDetailRows(group.key) : ""}
    </section>`;
  }

  renderPowerFlowConfigTab() {
    const draft = this.powerFlowDraft();
    const message = this._powerFlowMessage
      ? `<div class="ic-hint ${/failed|unavailable/i.test(this._powerFlowMessage) ? "ic-bad" : "ic-ok"}">${this.escapeHtml(this._powerFlowMessage)}</div>`
      : "";
    const layout = String(draft.layout || "cross") === "left_right" ? "left_right" : "cross";
    const artworkMode = String(draft.artwork_mode || "theme").toLowerCase() === "sun" ? "sun" : "theme";
    const dateFormat = String(draft.date_format || "DD/MM/YYYY").toUpperCase() === "DD/MM" ? "DD/MM" : "DD/MM/YYYY";
    const subTabs = this.powerFlowSubTabDefs();
    const active = subTabs.some((tab) => tab.key === this._powerFlowSubTab) ? this._powerFlowSubTab : "general";
    this._powerFlowSubTab = active;

    let body = "";
    if (active === "general") {
      body = `<section class="ic-section">
        <h4>Power flow layout</h4>
        <p class="ic-hint">Choose how nodes are arranged in the Power Flow card. "Left and right" places PV/Grid on the left, Inverter in the middle, and Battery/Home on the right, with curved connection lines.</p>
        <div class="ic-table-wrap"><table class="ic-table"><tbody><tr><td><strong>Display layout</strong></td><td><select class="ic-select" id="pf-layout-select" data-pf-layout="1">
            <option value="cross"${layout === "cross" ? " selected" : ""}>Cross (default)</option>
            <option value="left_right"${layout === "left_right" ? " selected" : ""}>Left and right</option>
          </select></td></tr>
          <tr><td><strong>Date format</strong></td><td><select class="ic-select" id="pf-date-format-select" data-pf-date-format="1">
            <option value="DD/MM/YYYY"${dateFormat === "DD/MM/YYYY" ? " selected" : ""}>DD/MM/YYYY (default)</option>
            <option value="DD/MM"${dateFormat === "DD/MM" ? " selected" : ""}>DD/MM</option>
          </select></td></tr></tbody></table></div>
          <p class="ic-hint">Choose how dates are shown across the integration, including the forecast card, sensor readouts and the inverter date/time readout.</p>
      </section>
      <section class="ic-section">
        <h4>Node artwork</h4>
        <p class="ic-hint">Choose whether the PV, Grid, Inverter, Battery and Home images follow the Home Assistant theme, or the sun: light artwork between sunrise and sunset, dark artwork at night.</p>
        <div class="ic-table-wrap"><table class="ic-table"><tbody><tr><td><strong>Artwork source</strong></td><td><select class="ic-select" id="pf-artwork-select" data-pf-artwork="1">
            <option value="theme"${artworkMode === "theme" ? " selected" : ""}>Follow theme</option>
            <option value="sun"${artworkMode === "sun" ? " selected" : ""}>Follow sunrise / sunset</option>
          </select></td></tr></tbody></table></div>
        <p class="ic-hint">Sun mode falls back to the theme while <code>sun.sun</code> is unavailable.</p>
      </section>
      <section class="ic-section pf-group">
        <h4>Top chips — summary row</h4>
        ${this.renderPowerFlowSummaryChips()}
      </section>`;
    } else {
      body = this.renderPowerFlowNodeGroup(active);
    }

    return `<section class="ic-section">
        <h4>Power flow mapping</h4>
        <p class="ic-hint">Edit the entity IDs used by the Power Flow card, add extra detail rows to each node, and configure the summary pill row. Save writes the shared entity-map override; the Power Flow card then updates without a restart.</p>
      </section>
      ${body}
      <section class="ic-section">
        <button class="ic-action" data-pf-save="1" ${this._powerFlowSaving ? "disabled" : ""}>${this._powerFlowSaving ? "Saving…" : "Save power flow mapping"}</button>
        ${message}
      </section>`;
  }

  renderWeatherSlopeTable() {
    const draft = this.powerFlowDraft();
    const table = this._expandWeatherSlopeToPerDegree(draft.weather_slope_table);
    draft.weather_slope_table = table;
    const previewTemp = Number(this._weatherSlopePreviewTemp ?? 0);
    const preview = this._weatherSlopePreview(previewTemp, table);
    const graph = this._renderWeatherSlopeGraph(table, previewTemp);
    const temperatureEntity = String(draft.entities?.forecast_temperature ?? "");
    const temperatureLive = this.powerFlowLive(temperatureEntity);
    const providers = this.availableWeatherProviders();
    const selectedProvider = this.powerFlowForecastProvider();
    const providerOptions = providers.length
      ? providers.map((provider) => `<option value="${this.escapeHtml(provider.id)}"${provider.id === selectedProvider ? " selected" : ""}>${this.escapeHtml(provider.label)}</option>`).join("")
      : `<option value="">No available weather entities</option>`;

    const body = table.map((row, index) => `
      <tr>
        <td class="ic-mono">${this.escapeHtml(String(row.max_temp_c))}°C</td>
        <td>
          <input type="number" class="ic-input" step="0.01" min="0" max="10" value="${this.escapeHtml(String(row.multiplier ?? ""))}" data-ws-row="${index}:multiplier" aria-label="Multiplier for ${row.max_temp_c}°C">
        </td>
        <td class="ic-muted">Applies to ${this.escapeHtml(String(row.max_temp_c - 1))}°C → ${this.escapeHtml(String(row.max_temp_c))}°C</td>
      </tr>`).join("");

    return `<section class="ic-section">
      <h4>Weather slope (global, per-degree)</h4>
      <p class="ic-hint">This table is used by the 7-day forecast for weather-dependent Home items. Each row is a <strong>1°C band</strong> multiplier (per degree). It makes the forecast nonlinear: colder degrees can use more energy than milder degrees. <strong>1.00</strong> = normal linear HDD effect. Above 15.5°C there is no heating-degree effect, but rows are kept for a complete visual range.</p>
      ${graph}
      <div class="ic-hint" style="margin-top:10px;">
        <strong>Effect preview</strong>: at daily mean
        <input type="number" class="ic-input" style="width:96px; display:inline-block; margin:0 6px;" step="0.5" min="-30" max="30" value="${this.escapeHtml(String(previewTemp))}" data-ws-preview-temp="1" aria-label="Preview mean temperature">
        °C, effective heating degrees = <strong>${this.escapeHtml(preview.effectiveHdd.toFixed(2))}</strong> (linear ${this.escapeHtml(preview.linearHdd.toFixed(2))}). ${this.escapeHtml(preview.note)}
      </div>
    </section>

    <section class="ic-section">
      <h4>Forecast temperature source</h4>
      <p class="ic-hint">Choose the installed weather provider whose hourly temperatures drive future days (OpenMeteo is used by default when available). The separate history sensor still supplies recorded temperatures for fitting and yesterday's comparison. Leave it empty to use the bundled default.</p>
      <div class="ic-table-wrap"><table class="ic-table"><tbody>
        <tr>
          <td style="width:1%; white-space:nowrap;"><strong>Forecast provider</strong></td>
          <td><select class="ic-select" data-pf-provider="1" aria-label="Forecast weather provider">${providerOptions}</select></td>
          <td class="ic-mono">${this.escapeHtml(selectedProvider || "unavailable")}</td>
        </tr>
        <tr>
          <td style="width:1%; white-space:nowrap;"><strong>History temperature sensor</strong></td>
          <td><input type="text" class="ic-input ic-mono" style="width:min(427px,66.666%); min-width:0;" value="${this.escapeHtml(temperatureEntity)}" data-pf-entity="forecast_temperature" aria-label="Forecast history temperature sensor" placeholder="sensor.outdoor_temperature"></td>
          <td class="ic-mono">${this.escapeHtml(temperatureLive.text)}</td>
        </tr>
      </tbody></table></div>
    </section>

    <section class="ic-section">
      <h4>Per-degree multipliers (-15°C to 20°C)</h4>
      <div class="ic-table-wrap"><table class="ic-table">
        <thead><tr><th>Temperature (°C)</th><th>Multiplier (per °C)</th><th>Band</th></tr></thead>
        <tbody>${body}</tbody>
      </table></div>
      <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <button class="ic-btn ic-btn-secondary" data-ws-reset="1">Reset to defaults</button>
      </div>
      <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <button class="ic-action" data-pf-save="1" ${this._powerFlowSaving ? "disabled" : ""}>${this._powerFlowSaving ? "Saving…" : "Save weather slope settings"}</button>
        ${this._powerFlowMessage ? `<div class="ic-hint ${/failed|unavailable/i.test(this._powerFlowMessage) ? "ic-bad" : "ic-ok"}" style="margin:0;">${this.escapeHtml(this._powerFlowMessage)}</div>` : ""}
      </div>
    </section>`;
  }

  _weatherSlopePreview(meanTemp, table) {
    const base = 15.5;
    const t = Number(meanTemp);
    const linearHdd = Number.isFinite(t) ? Math.max(0, base - t) : 0;
    const rows = this.normalizeWeatherSlopeTable(table);
    if (!rows.length || !Number.isFinite(t) || t >= base) {
      return { effectiveHdd: linearHdd, linearHdd, note: rows.length ? "" : "No table rows — linear HDD is used." };
    }
    let effective = 0;
    let prev = -273.15;
    for (const row of rows) {
      const upper = Math.min(Number(row.max_temp_c), base);
      const mult = Math.max(0, Number(row.multiplier) || 0);
      const lo = Math.max(t, prev);
      const hi = Math.min(upper, base);
      if (hi > lo) effective += mult * (hi - lo);
      prev = Number(row.max_temp_c);
      if (prev >= base) break;
    }
    if (prev < base && t < base) {
      const last = Math.max(0, Number(rows[rows.length - 1].multiplier) || 0);
      const lo = Math.max(t, prev);
      if (base > lo) effective += last * (base - lo);
    }
    const ratio = linearHdd > 0 ? (effective / linearHdd) : 1;
    const note = ratio > 1.01 ? `Colder weighting is ${((ratio - 1) * 100).toFixed(0)}% higher than linear.` : (ratio < 0.99 ? `Weighting is ${((1 - ratio) * 100).toFixed(0)}% lower than linear.` : "Matches linear.");
    return { effectiveHdd: effective, linearHdd, note };
  }

  _renderWeatherSlopeGraph(table, previewTemp) {
    const rows = this._expandWeatherSlopeToPerDegree(table);
    const width = 860;
    const height = 280;
    const pad = { l: 52, r: 18, t: 18, b: 38 };
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;
    const minT = -15;
    const maxT = 20;
    const maxM = Math.max(2.0, ...rows.map((r) => Number(r.multiplier) || 0)) + 0.15;
    const x = (temp) => pad.l + ((temp - minT) / (maxT - minT)) * innerW;
    const y = (mult) => pad.t + innerH - ((Math.max(0, mult)) / maxM) * innerH;
    const line = rows.map((r, i) => `${i === 0 ? "M" : "L"} ${x(r.max_temp_c).toFixed(2)} ${y(Number(r.multiplier) || 0).toFixed(2)}`).join(" ");
    const area = `${line} L ${x(maxT).toFixed(2)} ${y(0).toFixed(2)} L ${x(minT).toFixed(2)} ${y(0).toFixed(2)} Z`;
    const grid = [];
    for (let t = minT; t <= maxT; t += 5) {
      const xx = x(t);
      grid.push(`<line x1="${xx.toFixed(2)}" y1="${pad.t}" x2="${xx.toFixed(2)}" y2="${(pad.t + innerH).toFixed(2)}" stroke="rgba(158,184,200,0.12)" stroke-dasharray="4 4"/>`);
      grid.push(`<text x="${xx.toFixed(2)}" y="${(height - 10).toFixed(2)}" text-anchor="middle" fill="#9eb8c8" font-size="9">${t}°</text>`);
    }
    for (let m = 0; m <= maxM; m += 0.5) {
      const yy = y(m);
      grid.push(`<line x1="${pad.l}" y1="${yy.toFixed(2)}" x2="${(pad.l + innerW).toFixed(2)}" y2="${yy.toFixed(2)}" stroke="rgba(158,184,200,0.10)" stroke-dasharray="4 4"/>`);
      grid.push(`<text x="${(pad.l - 8).toFixed(2)}" y="${(yy + 4).toFixed(2)}" text-anchor="end" fill="#9eb8c8" font-size="9">${m.toFixed(1)}</text>`);
    }
    const selectedTemp = Math.max(minT, Math.min(maxT, Math.round(Number(previewTemp))));
    const selected = rows.find((r) => r.max_temp_c === selectedTemp) || rows[0];
    const sx = x(selected.max_temp_c);
    const sy = y(Number(selected.multiplier) || 0);

    return `<div class="ic-ws-graph-wrap" style="position:relative;">
      <svg class="ic-ws-graph" data-ws-graph="1" viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block; background:rgba(0,0,0,0.12); border:1px solid rgba(118,166,190,0.18); border-radius:10px; cursor:crosshair;">
        <defs>
          <linearGradient id="wsFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stop-color="#4da3ff" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#4da3ff" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${grid.join("")}
        <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${(pad.t + innerH).toFixed(2)}" stroke="rgba(158,184,200,0.35)"/>
        <line x1="${pad.l}" y1="${(pad.t + innerH).toFixed(2)}" x2="${(pad.l + innerW).toFixed(2)}" y2="${(pad.t + innerH).toFixed(2)}" stroke="rgba(158,184,200,0.35)"/>
        <path d="${area}" fill="url(#wsFill)" stroke="none"></path>
        <path d="${line}" fill="none" stroke="#4da3ff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>
        ${rows.map((r) => `<circle cx="${x(r.max_temp_c).toFixed(2)}" cy="${y(Number(r.multiplier)||0).toFixed(2)}" r="2.5" fill="#7fc3ff"></circle>`).join("")}
        <line x1="${sx.toFixed(2)}" y1="${pad.t}" x2="${sx.toFixed(2)}" y2="${(pad.t + innerH).toFixed(2)}" stroke="rgba(77,163,255,0.35)" stroke-dasharray="5 4"/>
        <circle cx="${sx.toFixed(2)}" cy="${sy.toFixed(2)}" r="4" fill="#4da3ff" stroke="#d7efff" stroke-width="1.5"></circle>
        <g data-ws-hover-overlay="1"></g>
        <text x="${(pad.l + innerW / 2).toFixed(2)}" y="${(height - 2).toFixed(2)}" text-anchor="middle" fill="#9eb8c8" font-size="9">Outside temperature (°C)</text>
        <text transform="translate(14 ${(pad.t + innerH / 2).toFixed(2)}) rotate(-90)" text-anchor="middle" fill="#9eb8c8" font-size="9">Multiplier (× per °C HDD)</text>
      </svg>
      <div class="ic-hint" style="margin-top:8px;">Graph shows the per-degree multiplier used by the forecast. Hover for value/crosshairs, click to set preview temperature.</div>
    </div>`;
  }

  async savePowerFlowDisplay() {
    if (this._powerFlowSaving) return;
    if (!this.hasService("deye_energy", "save_power_flow_display")) {
      this._powerFlowMessage = "The save_power_flow_display service is unavailable. Update and restart the integration.";
      this._render();
      return;
    }
    this._powerFlowSaving = true;
    this._powerFlowMessage = "";
    this._render();
    try {
      const draft = this.powerFlowDraft();
      const layout = this._pfCopy(draft.node_detail_layout || {});
      const legacyDetails = {};
      Object.entries(layout).forEach(([group, rows]) => {
        legacyDetails[group] = (Array.isArray(rows) ? rows : [])
          .filter((row) => row && !row.builtin)
          .map((row) => {
            const detail = { label: row.label, entity: row.entity, format: row.format };
            if (row.weather_dependent !== undefined) {
              detail.weather_dependent = Boolean(row.weather_dependent);
            }
            if (row.usage_mode !== undefined) {
              detail.usage_mode = String(row.usage_mode) === "point" ? "point" : "24h";
            }
            for (const colorKey of ["color_dark", "color_light"]) {
              if (row[colorKey] !== undefined) {
                detail[colorKey] = String(row[colorKey]);
              }
            }
            return detail;
          });
      });
      const payload = {
        schema_version: 1,
        layout: String(draft.layout || "cross") === "left_right" ? "left_right" : "cross",
        artwork_mode: String(draft.artwork_mode || "theme").toLowerCase() === "sun" ? "sun" : "theme",
        date_format: String(draft.date_format || "DD/MM/YYYY").toUpperCase() === "DD/MM" ? "DD/MM" : "DD/MM/YYYY",
        show_pv: draft.show_pv !== false,
        entities: { ...(draft.entities || {}) },
        node_details: legacyDetails,
        node_detail_layout: layout,
        chip_rows: {
          summary: Array.isArray(draft.chip_rows?.summary)
            ? this._pfCopy(draft.chip_rows.summary)
            : [],
        },
        weather_slope_table: this.normalizeWeatherSlopeTable(draft.weather_slope_table),
        forecast_provider: this.powerFlowForecastProvider(),
      };
      const response = await this.callServiceWithResponse(
        "deye_energy",
        "save_power_flow_display",
        { data: JSON.stringify(payload) }
      );
      this._powerFlowMessage = this._topTab === "weather_slope"
        ? "Weather slope settings saved."
        : "Power flow mapping saved.";
      this._powerFlowDraftDirty = false;
      if (response && typeof response === "object") {
        this._pfDisplayKey = JSON.stringify(response);
        this._pfDisplayCache = response;
        this._pfDisplaySource = response;
        this._pfDraftSource = this._pfDisplayKey;
        const responseSlope = this.normalizeWeatherSlopeTable(response.weather_slope_table);
        const slopeTable = this._expandWeatherSlopeToPerDegree(
          responseSlope.length ? responseSlope : this.defaultWeatherSlopeTable()
        );
        this._powerFlowDraft = {
          schema_version: 1,
          layout: String(response.layout || "cross") === "left_right" ? "left_right" : "cross",
          artwork_mode: String(response.artwork_mode || "theme").toLowerCase() === "sun" ? "sun" : "theme",
          date_format: String(response.date_format || "DD/MM/YYYY").toUpperCase() === "DD/MM" ? "DD/MM" : "DD/MM/YYYY",
          show_pv: response.show_pv !== false,
          entities: { ...(response.entities || {}) },
          node_details: this._pfCopy(response.node_details || {}),
          node_detail_layout: this.powerFlowEffectiveDetailLayout(response),
          chip_rows: {
            summary: Array.isArray(response.chip_rows?.summary)
              ? this._pfCopy(response.chip_rows.summary)
              : [],
          },
          weather_slope_table: slopeTable,
          forecast_provider: String(response.forecast_provider || this.powerFlowForecastProvider() || ""),
        };
      }
    } catch (error) {
      this._powerFlowMessage = `Save failed: ${String(error?.message || error)}`;
    } finally {
      this._powerFlowSaving = false;
      this._render();
    }
  }

  async saveGraphsDisplay() {
    if (this._graphsSaving) return;
    if (!this.hasService("deye_energy", "save_graphs_display")) {
      this._graphsMessage = "The save_graphs_display service is unavailable. Update and restart the integration.";
      this._render();
      return;
    }
    this._graphsSaving = true;
    this._graphsMessage = "";
    this._render();
    try {
      const draft = this.graphsDraft();
      const payload = {
        schema_version: 1,
        groups: Array.isArray(draft.groups) ? this._pfCopy(draft.groups) : [],
      };
      const response = await this.callServiceWithResponse(
        "deye_energy",
        "save_graphs_display",
        { data: JSON.stringify(payload) }
      );
      this._graphsMessage = "Graphs configuration saved.";
      this._graphsDraftDirty = false;
      if (response && typeof response === "object") {
        this._graphsDraft = this._pfCopy(response);
        this._graphsDraftSource = JSON.stringify(this.graphsDisplay());
      }
    } catch (error) {
      this._graphsMessage = `Save failed: ${String(error?.message || error)}`;
    } finally {
      this._graphsSaving = false;
      this._render();
    }
  }

  renderGraphConfigGroup(group, gi) {
    const charts = Array.isArray(group?.charts) ? group.charts : [];
    const chartHtml = charts.map((chart, ci) => {
      const series = Array.isArray(chart.series) ? chart.series : [];
      const seriesRows = series.map((ser, si) => `<tr>
        <td><input class="ic-input" type="text" value="${this.escapeHtml(String(ser.label ?? ""))}" data-gc-series="${gi}:${ci}:${si}:label" placeholder="Label"></td>
        <td><input class="ic-input ic-mono" type="text" value="${this.escapeHtml(String(ser.entity ?? ""))}" data-gc-series="${gi}:${ci}:${si}:entity" placeholder="sensor.entity_id"></td>
        <td><input class="ic-input" type="text" value="${this.escapeHtml(String(ser.color ?? "#5bc0ff"))}" data-gc-series="${gi}:${ci}:${si}:color" placeholder="#5bc0ff"></td>
        <td><label style="display:flex;gap:6px;align-items:center;"><input type="checkbox" data-gc-series-enabled="${gi}:${ci}:${si}" ${ser.enabled === false ? "" : "checked"}> Show</label></td>
        <td><button class="ic-btn ic-btn-secondary" data-gc-remove-series="${gi}:${ci}:${si}">Remove</button></td>
      </tr>`).join("");
      return `<div class="ic-section" style="margin-top:10px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <strong>Chart: ${this.escapeHtml(String(chart.title || chart.key || `Chart ${ci+1}`))}</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <label style="display:flex;gap:6px;align-items:center;color:#9eb8c8;"><input type="checkbox" data-gc-chart-enabled="${gi}:${ci}" ${chart.enabled === false ? "" : "checked"}> Enabled</label>
            <button class="ic-btn ic-btn-secondary" data-gc-remove-chart="${gi}:${ci}">Remove chart</button>
          </div>
        </div>
        <div class="ic-table-wrap"><table class="ic-table"><tbody>
          <tr><td><strong>Title</strong></td><td><input class="ic-input" type="text" value="${this.escapeHtml(String(chart.title ?? ""))}" data-gc-chart="${gi}:${ci}:title"></td></tr>
          <tr><td><strong>Unit</strong></td><td><input class="ic-input" type="text" value="${this.escapeHtml(String(chart.unit ?? ""))}" data-gc-chart="${gi}:${ci}:unit" placeholder="W / V / °C / %"></td></tr>
        </tbody></table></div>
        <div class="ic-table-wrap"><table class="ic-table"><thead><tr><th>Series label</th><th>Entity</th><th>Color</th><th>Show</th><th></th></tr></thead><tbody>${seriesRows || `<tr><td colspan="5" class="ic-muted">No series. Add one below.</td></tr>`}</tbody></table></div>
        <button class="ic-btn ic-btn-secondary" data-gc-add-series="${gi}:${ci}">Add series</button>
      </div>`;
    }).join("");

    return `<section class="ic-section">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
        <h4 style="margin:0;">Group: ${this.escapeHtml(String(group.label || group.key || `Group ${gi+1}`))}</h4>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label style="display:flex;gap:6px;align-items:center;color:#9eb8c8;"><input type="checkbox" data-gc-group-enabled="${gi}" ${group.enabled === false ? "" : "checked"}> Enabled</label>
          <button class="ic-btn ic-btn-secondary" data-gc-remove-group="${gi}">Remove group</button>
        </div>
      </div>
      <div class="ic-table-wrap"><table class="ic-table"><tbody>
        <tr><td><strong>Group title</strong></td><td><input class="ic-input" type="text" value="${this.escapeHtml(String(group.label ?? ""))}" data-gc-group="${gi}:label"></td></tr>
      </tbody></table></div>
      ${chartHtml || `<div class="ic-hint">No charts in this group.</div>`}
      <button class="ic-btn ic-btn-secondary" data-gc-add-chart="${gi}">Add chart</button>
    </section>`;
  }

  renderGraphConfigTab() {
    const draft = this.graphsDraft();
    const groups = Array.isArray(draft.groups) ? draft.groups : [];
    const message = this._graphsMessage
      ? `<div class="ic-hint ${/failed|unavailable/i.test(this._graphsMessage) ? "ic-bad" : "ic-ok"}">${this.escapeHtml(this._graphsMessage)}</div>`
      : "";
    const subTabs = this.graphConfigSubTabDefs();
    if (!subTabs.some((tab) => tab.key === this._graphConfigSubTab)) this._graphConfigSubTab = subTabs[0]?.key || "";
    const activeKey = this._graphConfigSubTab;
    const activeTab = subTabs.find((tab) => tab.key === activeKey) || subTabs[0] || null;
    const activeGroup = activeTab ? groups[activeTab.index] : null;
    const groupHtml = activeGroup ? this.renderGraphConfigGroup(activeGroup, activeTab.index) : `<section class="ic-section"><div class="ic-hint">No graph groups configured. Add a group to start.</div></section>`;

    return `<section class="ic-section">
      <h4>Deye Energy Graphs configuration</h4>
      <p class="ic-hint">Edit graph groups, chart titles, sensor entities, colors, and visibility. Disabled groups/charts/series are hidden from Deye Energy Graphs. Save writes the shared entity-map override and updates graphs without restart.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="ic-btn ic-btn-secondary" data-gc-add-group="1">Add group</button>
        <button class="ic-action" data-gc-save="1" ${this._graphsSaving ? "disabled" : ""}>${this._graphsSaving ? "Saving…" : "Save graph config"}</button>
      </div>
      ${message}
    </section>
    ${groupHtml}`;
  }

  renderInverterDatetimeSection() {
    const status = this._inverterDatetimeStatus || this._inverterConfig?.datetime_status || null;
    const syncing = Boolean(this._inverterDatetimeSyncing);
    const message = this._inverterDatetimeMessage ? `<div class="ic-hint ${/failed/i.test(this._inverterDatetimeMessage) ? "ic-bad" : "ic-ok"}">${this.escapeHtml(String(this._inverterDatetimeMessage))}</div>` : "";
    const inverterTime = status?.inverter_time ?? "Not loaded";
    const haTime = status?.ha_time ?? "Not loaded";
    const inSync = status?.in_sync;
    const deviation = status?.deviation_seconds;
    const syncState = inSync === true
      ? `<span class="ic-good">In sync</span>`
      : inSync === false
        ? `<span class="ic-bad-text">Out of sync${Number.isFinite(Number(deviation)) ? ` (${this.formatNumber(Number(deviation), 0)}s)` : ""}</span>`
        : `<span class="ic-muted">Unknown</span>`;
    const lastCheck = status?.last_check_at ? this.escapeHtml(String(status.last_check_at).replace("T", " ")) : "Never";
    const lastSync = status?.last_sync_at ? this.escapeHtml(String(status.last_sync_at).replace("T", " ")) : "Never";
    const lastError = status?.last_error ? `<div class="ic-hint ic-bad">${this.escapeHtml(String(status.last_error))}</div>` : "";
    const entity = status?.entity_id ? `<div class="ic-hint">Entity: <code>${this.escapeHtml(String(status.entity_id))}</code></div>` : "";
    return `<section class="ic-section">
      <h4>Inverter time</h4>
      <div class="ic-table-wrap"><table class="ic-table"><tbody>
        <tr><td><strong>Inverter time</strong></td><td class="ic-mono">${this.escapeHtml(String(inverterTime))}</td></tr>
        <tr><td><strong>Home Assistant server time</strong></td><td class="ic-mono">${this.escapeHtml(String(haTime))}</td></tr>
        <tr><td><strong>Status</strong></td><td>${syncState}</td></tr>
        <tr><td><strong>Last 6-hour check</strong></td><td>${lastCheck}</td></tr>
        <tr><td><strong>Last sync</strong></td><td>${lastSync}</td></tr>
      </tbody></table></div>
      ${entity}
      ${lastError}
      ${message}
      <button class="ic-action" data-sync-inverter-datetime="1" ${syncing || this._inverterConfigLoading ? "disabled" : ""}>${syncing ? "Syncing…" : "Sync now"}</button>
      <div class="ic-hint">The integration compares inverter and Home Assistant server time every 6 hours and force-syncs if any hour, minute, or second differs.</div>
    </section>`;
  }

  renderConfirmOverlay() {
    const p = this._pendingApply;
    if (!p) return "";
    const rows = p.changes.map((c) => `<tr>
      <td><strong>${this.escapeHtml(c.label)}</strong><br><small class="ic-muted">${this.escapeHtml(c.key)}</small></td>
      <td class="ic-mono">${this.escapeHtml(c.previous)}</td>
      <td class="ic-mono ic-new">${this.escapeHtml(c.current)}</td>
    </tr>`).join("");
    return `<div class="ic-overlay" data-ic-overlay="1">
      <div class="ic-overlay-card" role="dialog" aria-modal="true" aria-label="Confirm inverter changes">
        <div class="ic-overlay-head">
          <h3>Confirm upload to inverter</h3>
          <p>Review the changes for <strong>${this.escapeHtml(p.groupLabel)}</strong> before uploading. Previous values are from the last live read.</p>
        </div>
        <div class="ic-overlay-body">
          <div class="ic-table-wrap"><table class="ic-table ic-confirm-table">
            <thead><tr><th>Setting</th><th>Previous</th><th>New</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
        </div>
        <div class="ic-overlay-actions">
          <button class="ic-btn ic-btn-secondary" data-ic-cancel-apply="1">Cancel</button>
          <button class="ic-btn ic-btn-primary" data-ic-confirm-apply="1">Confirm upload</button>
        </div>
      </div>
    </div>`;
  }

  _renderSig(topTab, activeSubTab) {
    const monitorIds = [
      "sensor.deye_pv1_voltage","sensor.deye_pv1_current","sensor.deye_pv2_voltage","sensor.deye_pv2_current","sensor.deye_pv3_voltage","sensor.deye_pv3_current",
      "sensor.deye_grid_voltage","sensor.deye_inverter_voltage",
      "sensor.deye_pv_power","sensor.deye_pv1_power","sensor.deye_pv2_power","sensor.deye_pv3_power",
      "sensor.deye_inverter_power","sensor.deye_load_power","sensor.deye_load_l1_power","sensor.deye_load_l2_power","sensor.deye_essential_power","sensor.deye_essential_1_power","sensor.deye_essential_2_power","sensor.deye_non_essential_power",
      "sensor.deye_grid_power","sensor.deye_gen_power",
      "sensor.deye_battery_soc","sensor.deye_battery_voltage","sensor.deye_battery_charging_voltage","sensor.deye_battery_current","sensor.deye_battery_power","sensor.deye_battery_temperature","sensor.deye_bat1_soc","sensor.deye_bat1_cycle","sensor.deye_battery_charge_limit_current","sensor.deye_battery_discharge_limit_current",
      "sensor.deye_day_battery_charge","sensor.deye_day_battery_discharge","sensor.deye_total_battery_charge","sensor.deye_total_battery_discharge",
      "sensor.deye_day_pv_energy","sensor.deye_day_load_energy","sensor.deye_day_grid_import","sensor.deye_day_grid_export","sensor.deye_day_active_energy","sensor.deye_day_reactive_energy",
      "sensor.deye_total_pv_energy","sensor.deye_total_load_energy","sensor.deye_total_grid_import","sensor.deye_total_grid_export","sensor.deye_total_active_energy","sensor.deye_year_pv_energy","sensor.deye_year_load_energy","sensor.deye_year_grid_export",
    ];
    const monitorStates = monitorIds.map((id) => {
      const s = this._hass?.states?.[id];
      return s ? `${id}=${s.state}|${s.attributes?.unit_of_measurement || ""}` : `${id}=`;
    }).join(";");
    return JSON.stringify([
      topTab, activeSubTab, this._inverterConfigLoading, this._inverterConfigLoaded, this._inverterConfigError,
      this._inverterDatetimeSyncing, this._inverterDatetimeMessage, this._inverterDatetimeStatus,
      this._inverterConfig, this._inverterConfigDrafts, this._inverterConfigSaving,
      this._inverterConfigMessages, this._pendingApply, this._config?.title || "",
      monitorStates, this.powerFlowStateSignature(), JSON.stringify(this.powerFlowDisplay()),
      JSON.stringify(this._powerFlowDraft), this._powerFlowSaving, this._powerFlowMessage,
      JSON.stringify(this.graphsDisplay()), JSON.stringify(this._graphsDraft), this._graphsSaving, this._graphsMessage,
      this._powerFlowSubTab, this._graphConfigSubTab,
    ]);
  }

  _render() {
    if (!this._hass) {
      this.innerHTML = `<ha-card><div style="padding:16px">Loading…</div></ha-card>`;
      return;
    }
    const focused = typeof document !== "undefined" ? document.activeElement : null;
    const hasFocusedControl = Boolean(
      focused && focused !== document.body
      && typeof this.contains === "function" && this.contains(focused)
      && /^(INPUT|SELECT|TEXTAREA)$/.test(focused.tagName),
    );
    if (this._editingField || hasFocusedControl) {
      this._editingField = true;
      return;
    }

    const topTabs = this.topTabDefs();
    const topActive = topTabs.some((tab) => tab.key === this._topTab) ? this._topTab : "inverter_config";
    this._topTab = topActive;

    let subTabs = [];
    let subActive = "";
    let subAttr = "";
    let subAria = "";
    let body = "";

    if (topActive === "inverter_config") {
      subTabs = this.inverterConfigSubTabDefs();
      subActive = subTabs.some((tab) => tab.key === this._inverterConfigSubTab) ? this._inverterConfigSubTab : "inverter";
      this._inverterConfigSubTab = subActive;
      subAttr = "data-inverter-config-subtab";
      subAria = "Inverter configuration sections";
      const shownEntities = new Set();
      this.inverterConfigGroups().forEach((group) => (group.fields || []).forEach((field) => { if (field.entity_id) shownEntities.add(String(field.entity_id)); }));
      if (subActive === "inverter") {
        body = `${this.renderInverterDatetimeSection()}${this.renderInverterConfigEditableGroup("work_mode_detail")}`;
      } else if (subActive === "grid") {
        body = this.renderInverterConfigEditableGroup("grid");
      } else if (subActive === "battery_inverter") {
        body = this.renderInverterConfigEditableGroup("battery_charging");
      } else if (subActive === "battery_settings") {
        body = this.renderInverterConfigEditableGroup("battery_config");
      } else if (subActive === "mode_control") {
        body = this.renderInverterConfigEditableGroup("system_control");
      } else if (subActive === "specification") {
        body = this.renderInverterConfigEditableGroup("specification");
      } else if (subActive === "voltages") {
        body = this.renderInverterConfigMonitorSections([
          { title: "PV voltages & currents", entities: [
            { label: "PV1 Voltage", entity: "sensor.deye_pv1_voltage" },
            { label: "PV1 Current", entity: "sensor.deye_pv1_current" },
            { label: "PV2 Voltage", entity: "sensor.deye_pv2_voltage" },
            { label: "PV2 Current", entity: "sensor.deye_pv2_current" },
            { label: "PV3 Voltage", entity: "sensor.deye_pv3_voltage" },
            { label: "PV3 Current", entity: "sensor.deye_pv3_current" },
          ] },
          { title: "AC / system voltages", entities: [
            { label: "Grid Voltage", entity: "sensor.deye_grid_voltage" },
            { label: "Inverter Voltage", entity: "sensor.deye_inverter_voltage" },
          ] },
        ], shownEntities);
      } else if (subActive === "power") {
        body = this.renderInverterConfigMonitorSections([
          { title: "PV power", entities: [
            { label: "PV Total Power", entity: "sensor.deye_pv_power" },
            { label: "PV1 Power", entity: "sensor.deye_pv1_power" },
            { label: "PV2 Power", entity: "sensor.deye_pv2_power" },
            { label: "PV3 Power", entity: "sensor.deye_pv3_power" },
          ] },
          { title: "Inverter / load / essential power", entities: [
            { label: "Inverter Power", entity: "sensor.deye_inverter_power" },
            { label: "Load Power", entity: "sensor.deye_load_power" },
            { label: "Load L1 Power", entity: "sensor.deye_load_l1_power" },
            { label: "Load L2 Power", entity: "sensor.deye_load_l2_power" },
            { label: "Essential Power", entity: "sensor.deye_essential_power" },
            { label: "Essential 1 Power", entity: "sensor.deye_essential_1_power" },
            { label: "Essential 2 Power", entity: "sensor.deye_essential_2_power" },
            { label: "Non-Essential Power", entity: "sensor.deye_non_essential_power" },
          ] },
          { title: "Grid / generator power", entities: [
            { label: "Grid Power", entity: "sensor.deye_grid_power" },
            { label: "Generator Power", entity: "sensor.deye_gen_power" },
          ] },
        ], shownEntities);
      } else if (subActive === "battery") {
        body = this.renderInverterConfigMonitorSections([
          { title: "Battery status", entities: [
            { label: "State of Charge", entity: "sensor.deye_battery_soc" },
            { label: "Battery Voltage", entity: "sensor.deye_battery_voltage" },
            { label: "Charging Voltage", entity: "sensor.deye_battery_charging_voltage" },
            { label: "Battery Current", entity: "sensor.deye_battery_current" },
            { label: "Battery Power", entity: "sensor.deye_battery_power" },
            { label: "Battery Temperature", entity: "sensor.deye_battery_temperature" },
            { label: "Battery 1 SOC", entity: "sensor.deye_bat1_soc" },
            { label: "Battery 1 Cycles", entity: "sensor.deye_bat1_cycle" },
            { label: "Charge Limit Current", entity: "sensor.deye_battery_charge_limit_current" },
            { label: "Discharge Limit Current", entity: "sensor.deye_battery_discharge_limit_current" },
          ] },
          { title: "Battery energy", entities: [
            { label: "Battery Charge Today", entity: "sensor.deye_day_battery_charge" },
            { label: "Battery Discharge Today", entity: "sensor.deye_day_battery_discharge" },
            { label: "Battery Charge Total", entity: "sensor.deye_total_battery_charge" },
            { label: "Battery Discharge Total", entity: "sensor.deye_total_battery_discharge" },
          ] },
        ], shownEntities);
      } else if (subActive === "energy") {
        body = this.renderInverterConfigMonitorSections([
          { title: "Energy today", entities: [
            { label: "PV Energy Today", entity: "sensor.deye_day_pv_energy" },
            { label: "Load Energy Today", entity: "sensor.deye_day_load_energy" },
            { label: "Grid Import Today", entity: "sensor.deye_day_grid_import" },
            { label: "Grid Export Today", entity: "sensor.deye_day_grid_export" },
            { label: "Active Energy Today", entity: "sensor.deye_day_active_energy" },
            { label: "Reactive Energy Today", entity: "sensor.deye_day_reactive_energy" },
          ] },
          { title: "Energy totals", entities: [
            { label: "PV Total", entity: "sensor.deye_total_pv_energy" },
            { label: "Load Total", entity: "sensor.deye_total_load_energy" },
            { label: "Grid Import Total", entity: "sensor.deye_total_grid_import" },
            { label: "Grid Export Total", entity: "sensor.deye_total_grid_export" },
            { label: "Active Energy Total", entity: "sensor.deye_total_active_energy" },
            { label: "PV Energy Year", entity: "sensor.deye_year_pv_energy" },
            { label: "Load Energy Year", entity: "sensor.deye_year_load_energy" },
            { label: "Grid Export Year", entity: "sensor.deye_year_grid_export" },
          ] },
        ], shownEntities);
      }
    } else if (topActive === "power_flow") {
      subTabs = this.powerFlowSubTabDefs();
      subActive = subTabs.some((tab) => tab.key === this._powerFlowSubTab) ? this._powerFlowSubTab : "general";
      this._powerFlowSubTab = subActive;
      subAttr = "data-power-flow-subtab";
      subAria = "Power flow sections";
      body = this.renderPowerFlowConfigTab();
    } else if (topActive === "weather_slope") {
      body = this.renderWeatherSlopeTable();
    } else if (topActive === "graph_config") {
      subTabs = this.graphConfigSubTabDefs();
      subActive = subTabs.some((tab) => tab.key === this._graphConfigSubTab) ? this._graphConfigSubTab : (subTabs[0]?.key || "");
      this._graphConfigSubTab = subActive;
      subAttr = "data-graph-config-subtab";
      subAria = "Graph config groups";
      body = this.renderGraphConfigTab();
    }

    const sig = this._renderSig(topActive, subActive);
    if (sig === this._lastRenderSig) return;
    this._lastRenderSig = sig;

    if (!body) body = `<div class="ic-hint">No data available for this section.</div>`;

    const title = this.escapeHtml(String(this._config.title || "Inverter configuration"));
    const err = this._inverterConfigError ? `<div class="ic-hint ic-bad">${this.escapeHtml(this._inverterConfigError)}</div>` : "";

    this.innerHTML = `
      <ha-card class="ic-card">
        <style>
          .ic-card { --ic-bg: var(--card-background-color, #111); --ic-surface: rgba(255,255,255,.03); --ic-surface2: rgba(255,255,255,.06); --ic-line: rgba(118,166,190,.22); --ic-text: #eef7ff; --ic-muted: #9eb8c8; --ic-accent: #4da3ff; --ic-sub-accent: #ffb74d; --ic-good: var(--success-color, #66bb6a); --ic-bad: var(--error-color, #ff6b6b); --primary-text-color:#eef7ff; --secondary-text-color:#9eb8c8; --divider-color:rgba(118,166,190,.22); --ha-card-background:transparent; --card-background-color:rgba(9,24,35,.92); color: var(--ic-text); background: radial-gradient(circle at 18% 0%,rgba(26,106,164,.22),transparent 34%),linear-gradient(180deg,#020913,#06131c 54%,#050b10); border: 1px solid rgba(101,142,164,.32); box-shadow: 0 18px 45px rgba(0,0,0,.35); overflow: hidden; font-family: Roboto,Arial,sans-serif; font-size: 14px; }
          .ic-wrap { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
          .ic-header { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; justify-content: space-between; }
          .ic-header h2 { margin: 0; font-size: 1.35rem; line-height: 1.2; }
          .ic-sub { margin: 4px 0 0; color: var(--ic-muted); font-size: .92rem; }
          .ic-toolbar { display: flex; gap: 8px; flex-wrap: wrap; }
          .ic-btn, .ic-action { appearance: none; border: 1px solid var(--ic-line); background: var(--ic-surface2); color: var(--ic-text); border-radius: 10px; padding: 8px 12px; font: inherit; cursor: pointer; }
          .ic-btn:hover, .ic-action:hover { border-color: var(--ic-accent); }
          .ic-btn:disabled, .ic-action:disabled { opacity: .55; cursor: default; }
          .ic-btn-primary, .ic-action { background: color-mix(in srgb, var(--ic-accent) 22%, var(--ic-surface2)); border-color: color-mix(in srgb, var(--ic-accent) 45%, var(--ic-line)); }
          .ic-tabs { display: flex; gap: 0; flex-wrap: wrap; border-bottom: 1px solid var(--ic-line); margin-bottom: 2px; }
          .ic-tabs-sub { gap: 0; margin-top: -4px; }
          .ic-tab { appearance: none; border: 1px solid transparent; border-bottom: none; background: transparent; color: var(--ic-muted); border-radius: 10px 10px 0 0; padding: 9px 14px; font: inherit; cursor: pointer; margin-bottom: -1px; position: relative; }
          .ic-tab:hover { color: var(--ic-text); background: rgba(255,255,255,.03); }
          .ic-tabs-top .ic-tab.active { color: var(--ic-text); background: rgba(12,34,49,.95); border-color: var(--ic-line); border-bottom-color: rgba(12,34,49,.95); font-weight: 600; }
          .ic-tabs-top .ic-tab.active::after { content: ""; position: absolute; left: 10px; right: 10px; top: 0; height: 2px; border-radius: 2px; background: var(--ic-accent); }
          .ic-tabs-sub .ic-tab { color: #c9b38f; }
          .ic-tabs-sub .ic-tab:hover { color: #ffd9a0; background: rgba(255,183,77,.08); }
          .ic-tabs-sub .ic-tab.active { color: #ffd9a0; background: rgba(82,52,12,.78); border-color: rgba(255,183,77,.35); border-bottom-color: rgba(82,52,12,.78); font-weight: 600; }
          .ic-tabs-sub .ic-tab.active::after { content: ""; position: absolute; left: 10px; right: 10px; top: 0; height: 2px; border-radius: 2px; background: var(--ic-sub-accent); }
          .ic-body { display: flex; flex-direction: column; gap: 12px; }
          .ic-section { background: rgba(255,255,255,.02); border: 1px solid var(--ic-line); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
          .ic-section h4 { margin: 0; font-size: 1rem; }
          .ic-table-wrap { overflow-x: auto; }
          .ic-table { width: 100%; border-collapse: collapse; min-width: 420px; }
          .ic-table th, .ic-table td { text-align: left; padding: 10px 8px; border-bottom: 1px solid rgba(118,166,190,.14); vertical-align: top; }
          .ic-table th { color: var(--ic-muted); font-size: .85rem; font-weight: 600; }
          .ic-muted { color: var(--ic-muted); }
          .ic-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .92em; word-break: break-word; }
          .ic-good { color: var(--ic-good); font-weight: 600; }
          .ic-bad-text { color: var(--ic-bad); font-weight: 600; }
          .ic-hint { font-size: .9rem; color: var(--ic-muted); padding: 10px 12px; border-radius: 10px; background: rgba(127,127,127,.08); }
          .ic-hint.ic-ok { color: var(--ic-good); background: color-mix(in srgb, var(--ic-good) 12%, transparent); }
          .ic-hint.ic-bad { color: var(--ic-bad); background: color-mix(in srgb, var(--ic-bad) 12%, transparent); }
          .ic-field { display: inline-flex; gap: 8px; align-items: center; flex-wrap: wrap; }
          .ic-field input, .ic-select, .ic-input, .pf-group .pf-entity-input, .pf-edit input[type="text"] { background: var(--card-background-color, rgba(0,0,0,.2)); color: var(--ic-text); border: 1px solid var(--ic-line); border-radius: 8px; padding: 8px 10px; font: inherit; min-width: 140px; max-width: 100%; }
          .ic-field input:focus, .ic-select:focus, .ic-input:focus, .pf-group .pf-entity-input:focus, .pf-edit input[type="text"]:focus { outline: 2px solid color-mix(in srgb, var(--ic-accent) 45%, transparent); border-color: var(--ic-accent); }
          .ic-unit { color: var(--ic-muted); font-size: .88rem; }
          .ic-readonly { color: var(--ic-text); }
          .ic-new { color: var(--ic-accent); font-weight: 600; }
          .pf-edit { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(118,166,190,.14); }
          .pf-edit-title { color: var(--ic-muted); font-size: .88rem; font-weight: 600; }
          .pf-edit-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
          .pf-group > .pf-edit + .pf-edit { margin-top: 16px; }
          .pf-edit select { min-width: 120px; }
          .pf-edit input[type="color"] { width: 48px; height: 36px; padding: 2px; }
          .pf-group .pf-entity-input, .pf-edit input[data-pf-summary$=":entity"], .ic-table input.ic-input[data-gc-series$=":entity"] { min-width: 480px; width: 480px; max-width: 100%; }
          .pf-edit .pf-detail-entity-input { min-width: 340px; width: 340px; max-width: 100%; }
          .pf-edit .pf-detail-label-input { min-width: 180px; max-width: 100%; }
          .pf-row-actions { display: flex; flex-wrap: wrap; gap: 4px; }
          .ic-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 1000; }
          .ic-overlay-card { width: min(760px, 100%); max-height: min(85vh, 900px); overflow: auto; background: var(--card-background-color, #1c1c1c); color: var(--ic-text); border: 1px solid var(--ic-line); border-radius: 16px; box-shadow: 0 12px 40px rgba(0,0,0,.45); }
          .ic-overlay-head { padding: 16px 18px; border-bottom: 1px solid var(--ic-line); }
          .ic-overlay-head h3 { margin: 0 0 6px; font-size: 1.15rem; }
          .ic-overlay-head p { margin: 0; color: var(--ic-muted); font-size: .92rem; }
          .ic-overlay-body { padding: 14px 18px; }
          .ic-overlay-actions { display: flex; gap: 10px; justify-content: flex-end; padding: 14px 18px; border-top: 1px solid var(--ic-line); flex-wrap: wrap; }
          .ic-confirm-table td, .ic-confirm-table th { white-space: normal; word-break: break-word; }
          @media (max-width: 720px) {
            .ic-wrap { padding: 12px; }
            .ic-header { flex-direction: column; align-items: stretch; }
            .ic-toolbar { width: 100%; }
            .ic-toolbar .ic-btn { flex: 1; }
            .ic-table { min-width: 280px; font-size: .94rem; }
            .ic-table th, .ic-table td { padding: 8px 6px; }
            .ic-field { display: flex; width: 100%; }
            .ic-field input, .ic-select { width: 100%; min-width: 0; }
            .pf-group .pf-entity-input, .pf-edit .pf-detail-entity-input, .pf-edit input[data-pf-summary$=":entity"], .ic-table input.ic-input[data-gc-series$=":entity"], .pf-edit .pf-detail-label-input { width: 100%; min-width: 0; }
            .ic-overlay { padding: 10px; align-items: flex-end; }
            .ic-overlay-card { width: 100%; max-height: 90vh; border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
            .ic-overlay-actions .ic-btn { flex: 1; }
          }
        </style>
        <div class="ic-wrap">
          <div class="ic-header">
            <div>
              <h2>${title}</h2>
              <p class="ic-sub">Live values are read from the inverter every time this page is accessed. Review changes before uploading.</p>
            </div>
            <div class="ic-toolbar">
              <button class="ic-btn" data-refresh-inverter-config="1" ${this._inverterConfigLoading ? "disabled" : ""}>${this._inverterConfigLoading ? "Loading…" : "Refresh live values"}</button>
            </div>
          </div>
          ${err}
          <div class="ic-tabs ic-tabs-top" role="tablist" aria-label="Configuration sections">
            ${topTabs.map((tab) => `<button type="button" role="tab" aria-selected="${topActive === tab.key ? "true" : "false"}" class="ic-tab ${topActive === tab.key ? "active" : ""}" data-ic-top-tab="${tab.key}">${this.escapeHtml(tab.label)}</button>`).join("")}
          </div>
          ${subTabs.length ? `<div class="ic-tabs ic-tabs-sub" role="tablist" aria-label="${this.escapeHtml(subAria)}">${subTabs.map((tab) => `<button type="button" role="tab" aria-selected="${subActive === tab.key ? "true" : "false"}" class="ic-tab ${subActive === tab.key ? "active" : ""}" ${subAttr}="${tab.key}">${this.escapeHtml(tab.label)}</button>`).join("")}</div>` : ""}
          <div class="ic-body">${body}</div>
        </div>
        ${this.renderConfirmOverlay()}
      </ha-card>`;

    this._bind();
  }

  _bind() {
    this.querySelectorAll("input, select, textarea").forEach((el) => {
      el.addEventListener("focusin", () => {
        this._editingField = true;
        if (this._focusoutRenderTimer) {
          clearTimeout(this._focusoutRenderTimer);
          this._focusoutRenderTimer = null;
        }
      });
      el.addEventListener("focusout", () => {
        if (this._focusoutRenderTimer) clearTimeout(this._focusoutRenderTimer);
        this._focusoutRenderTimer = setTimeout(() => {
          this._focusoutRenderTimer = null;
          if (this.isConnected === false) return;
          const focused = typeof document !== "undefined" ? document.activeElement : null;
          this._editingField = Boolean(
            focused && focused !== document.body
            && typeof this.contains === "function" && this.contains(focused)
            && /^(INPUT|SELECT|TEXTAREA)$/.test(focused.tagName),
          );
          if (!this._editingField) this._render();
        }, 0);
      });
    });
    this.querySelectorAll("[data-ws-row]").forEach((el) => {
      const handler = (e) => {
        const [idxStr, field] = String(e.currentTarget.dataset.wsRow || ":").split(":");
        const idx = Number(idxStr);
        if (!Number.isFinite(idx)) return;
        const draft = this.powerFlowDraft();
        const rows = Array.isArray(draft.weather_slope_table) ? draft.weather_slope_table : [];
        if (!rows[idx]) return;
        const raw = e.currentTarget.value;
        const num = raw === "" ? NaN : Number(raw);
        if (field === "max_temp_c") rows[idx].max_temp_c = Number.isFinite(num) ? num : rows[idx].max_temp_c;
        if (field === "multiplier") rows[idx].multiplier = Number.isFinite(num) ? num : rows[idx].multiplier;
        this._powerFlowDraftDirty = true;
        // Re-render on change to refresh graph; keep input fluid.
        if (e.type === "change") this._render();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });

    this.querySelectorAll("[data-ws-reset]").forEach((el) => {
      el.addEventListener("click", () => {
        const draft = this.powerFlowDraft();
        draft.weather_slope_table = this.defaultWeatherSlopeTable();
        this._powerFlowDraftDirty = true;
        this._render();
      });
    });
    this.querySelectorAll("[data-ws-preview-temp]").forEach((el) => {
      const handler = (e) => {
        const num = Number(e.currentTarget.value);
        this._weatherSlopePreviewTemp = Number.isFinite(num) ? num : 0;
        if (e.type === "change") this._render();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });
    this.querySelectorAll("[data-ws-graph]").forEach((el) => {
      const resolveTemp = (event) => {
        const rect = el.getBoundingClientRect();
        if (!rect.width) return null;
        const x = event.clientX - rect.left;
        const ratio = Math.max(0, Math.min(1, x / rect.width));
        // graph plotting area matches _renderWeatherSlopeGraph (min -15 max 20)
        return -15 + ratio * (20 - (-15));
      };
      const drawHover = (temp) => {
        const overlay = this.querySelector("[data-ws-hover-overlay]");
        if (!overlay) return;
        if (temp === null || !Number.isFinite(temp)) {
          overlay.innerHTML = "";
          return;
        }
        const rounded = Math.max(-15, Math.min(20, Math.round(temp)));
        const draft = this.powerFlowDraft();
        const rows = this._expandWeatherSlopeToPerDegree(draft.weather_slope_table);
        const row = rows.find((r) => r.max_temp_c === rounded);
        if (!row) { overlay.innerHTML = ""; return; }
        const width = 860, height = 280, pad = { l: 52, r: 18, t: 18, b: 38 };
        const innerW = width - pad.l - pad.r;
        const innerH = height - pad.t - pad.b;
        const minT = -15, maxT = 20;
        const maxM = Math.max(2.0, ...rows.map((r) => Number(r.multiplier) || 0)) + 0.15;
        const x = (v) => pad.l + ((v - minT) / (maxT - minT)) * innerW;
        const y = (m) => pad.t + innerH - ((Math.max(0, m)) / maxM) * innerH;
        const hx = x(row.max_temp_c);
        const hy = y(Number(row.multiplier) || 0);
        const label = `${row.max_temp_c}°C: x${Number(row.multiplier).toFixed(3)} / °C`;
        const boxW = Math.max(118, label.length * 6.2);
        const boxX = Math.min(pad.l + innerW - boxW - 6, Math.max(pad.l + 6, hx + 8));
        const boxY = Math.max(pad.t + 6, hy - 34);
        overlay.innerHTML = `
          <line x1="${hx.toFixed(2)}" y1="${pad.t}" x2="${hx.toFixed(2)}" y2="${(pad.t + innerH).toFixed(2)}" stroke="rgba(255,183,77,0.55)" stroke-dasharray="5 4"/>
          <line x1="${pad.l}" y1="${hy.toFixed(2)}" x2="${(pad.l + innerW).toFixed(2)}" y2="${hy.toFixed(2)}" stroke="rgba(255,183,77,0.35)" stroke-dasharray="5 4"/>
          <circle cx="${hx.toFixed(2)}" cy="${hy.toFixed(2)}" r="4.5" fill="#ffb74d" stroke="#0b1f2d" stroke-width="1.5"/>
          <g>
            <rect x="${boxX.toFixed(2)}" y="${boxY.toFixed(2)}" rx="6" ry="6" width="${boxW.toFixed(2)}" height="24" fill="rgba(9,24,35,0.96)" stroke="rgba(255,183,77,0.5)"/>
            <text x="${(boxX + 8).toFixed(2)}" y="${(boxY + 16).toFixed(2)}" fill="#ffe3b0" font-size="10">${this.escapeHtml(label)}</text>
          </g>`;
      };
      el.addEventListener("mousemove", (event) => {
        const temp = resolveTemp(event);
        if (temp === null) return;
        const rounded = Math.max(-15, Math.min(20, Math.round(temp)));
        if (this._wsHover && this._wsHover.temp === rounded) return;
        this._wsHover = { temp: rounded };
        drawHover(rounded);
      });
      el.addEventListener("mouseleave", () => {
        if (!this._wsHover) return;
        this._wsHover = null;
        const overlay = this.querySelector("[data-ws-hover-overlay]");
        if (overlay) overlay.innerHTML = "";
      });
      el.addEventListener("click", (event) => {
        const temp = resolveTemp(event);
        if (temp === null) return;
        this._weatherSlopePreviewTemp = Math.max(-15, Math.min(20, Math.round(temp)));
        this._wsHover = { temp: this._weatherSlopePreviewTemp };
        this._powerFlowDraftDirty = true;
        this._render();
      });
    });
    this.querySelectorAll("[data-ic-top-tab]").forEach((el) => el.addEventListener("click", () => {
      this._topTab = el.dataset.icTopTab || "inverter_config";
      this._render();
    }));
    this.querySelectorAll("[data-inverter-config-subtab]").forEach((el) => el.addEventListener("click", () => {
      this._inverterConfigSubTab = el.dataset.inverterConfigSubtab || "inverter";
      this._render();
    }));
    this.querySelectorAll("[data-power-flow-subtab]").forEach((el) => el.addEventListener("click", () => {
      this._powerFlowSubTab = el.dataset.powerFlowSubtab || "general";
      this._render();
    }));
    this.querySelectorAll("[data-graph-config-subtab]").forEach((el) => el.addEventListener("click", () => {
      this._graphConfigSubTab = el.dataset.graphConfigSubtab || "";
      this._render();
    }));
    this.querySelectorAll("[data-refresh-inverter-config]").forEach((el) => el.addEventListener("click", () => {
      this._loadLive(true);
    }));
    this.querySelectorAll("[data-sync-inverter-datetime]").forEach((el) => el.addEventListener("click", () => {
      this.syncInverterDatetime();
    }));
    this.querySelectorAll("[data-apply-inverter-config]").forEach((el) => el.addEventListener("click", () => {
      this.requestApplyInverterConfigGroup(el.dataset.applyInverterConfig);
    }));
    this.querySelectorAll("[data-inverter-config-field]").forEach((el) => {
      const update = () => { this._inverterConfigDrafts[el.dataset.inverterConfigField] = el.value; };
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-pf-entity]").forEach((el) => {
      const update = () => {
        this.powerFlowDraft().entities[el.dataset.pfEntity] = el.value;
        this._powerFlowDraftDirty = true;
      };
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-pf-provider]").forEach((el) => {
      const update = () => {
        this.powerFlowDraft().forecast_provider = el.value;
        this._powerFlowDraftDirty = true;
      };
      el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-pf-detail]").forEach((el) => {
      const [group, index, field] = String(el.dataset.pfDetail).split(":");
      const update = () => {
        const rows = this.powerFlowDraft().node_detail_layout?.[group];
        if (!Array.isArray(rows) || !rows[Number(index)]) return;
        if (field === "weather_dependent") {
          rows[Number(index)][field] = Boolean(el.checked);
        } else {
          rows[Number(index)][field] = el.value;
        }
        this._powerFlowDraftDirty = true;
      };
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-pf-chip]").forEach((el) => {
      const [row, index, field] = String(el.dataset.pfChip).split(":");
      if (row !== "summary") return;
      const update = () => {
        const rows = this.powerFlowDraft().chip_rows.summary;
        if (!Array.isArray(rows) || !rows[Number(index)]) return;
        rows[Number(index)][field] = el.value;
        this._powerFlowDraftDirty = true;
      };
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-pf-summary]").forEach((el) => {
      const [chipIndex, itemIndex, field] = String(el.dataset.pfSummary).split(":");
      const update = () => {
        const chip = this.powerFlowDraft().chip_rows.summary?.[Number(chipIndex)];
        if (!chip || !Array.isArray(chip.items) || !chip.items[Number(itemIndex)]) return;
        chip.items[Number(itemIndex)][field] = el.value;
        this._powerFlowDraftDirty = true;
      };
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-pf-layout]").forEach((el) => el.addEventListener("change", () => {
      const draft = this.powerFlowDraft();
      draft.layout = el.value === "left_right" ? "left_right" : "cross";
      this._powerFlowDraftDirty = true;
    }));
    this.querySelectorAll("[data-pf-artwork]").forEach((el) => el.addEventListener("change", () => {
      const draft = this.powerFlowDraft();
      draft.artwork_mode = el.value === "sun" ? "sun" : "theme";
      this._powerFlowDraftDirty = true;
    }));
    this.querySelectorAll("[data-pf-date-format]").forEach((el) => el.addEventListener("change", () => {
      const draft = this.powerFlowDraft();
      draft.date_format = el.value === "DD/MM" ? "DD/MM" : "DD/MM/YYYY";
      this._powerFlowDraftDirty = true;
    }));
    this.querySelectorAll("[data-pf-show-pv]").forEach((el) => el.addEventListener("change", () => {
      const draft = this.powerFlowDraft();
      draft.show_pv = Boolean(el.checked);
      this._powerFlowDraftDirty = true;
    }));
    this.querySelectorAll("[data-pf-add-detail]").forEach((el) => el.addEventListener("click", () => {
      const group = el.dataset.pfAddDetail;
      const draft = this.powerFlowDraft();
      draft.node_detail_layout[group] = Array.isArray(draft.node_detail_layout[group]) ? draft.node_detail_layout[group] : [];
      const defaults = group === "home" ? this.powerFlowDefaultColors("New reading") : null;
      draft.node_detail_layout[group].push({
        label: "New reading",
        entity: "",
        format: "num",
        ...(defaults ? { color_dark: defaults.dark, color_light: defaults.light } : {}),
      });
      this._powerFlowDraftDirty = true;
      this._render();
    }));
    this.querySelectorAll("[data-pf-remove-detail]").forEach((el) => el.addEventListener("click", () => {
      const [group, index] = String(el.dataset.pfRemoveDetail).split(":");
      this.removePowerFlowDetailRow(group, index);
    }));
    this.querySelectorAll("[data-pf-move-detail]").forEach((el) => el.addEventListener("click", () => {
      const [group, index, direction] = String(el.dataset.pfMoveDetail).split(":");
      this.movePowerFlowDetailRow(group, index, direction);
    }));
    this.querySelectorAll("[data-pf-load-default-chips]").forEach((el) => el.addEventListener("click", () => {
      const draft = this.powerFlowDraft();
      draft.chip_rows.summary = this._pfCopy(this.powerFlowDefaultSummaryChips());
      this._powerFlowDraftDirty = true;
      this._render();
    }));
    this.querySelectorAll("[data-pf-add-chip]").forEach((el) => el.addEventListener("click", () => {
      if (el.dataset.pfAddChip !== "summary") return;
      const draft = this.powerFlowDraft();
      draft.chip_rows.summary = Array.isArray(draft.chip_rows.summary) ? draft.chip_rows.summary : [];
      draft.chip_rows.summary.push({
        label: "New group",
        items: [{ label: "New reading", entity: "", format: "num", kind: "bolt", color: "#bc63ff" }],
      });
      this._powerFlowDraftDirty = true;
      this._render();
    }));
    this.querySelectorAll("[data-pf-remove-chip]").forEach((el) => el.addEventListener("click", () => {
      const [row, index] = String(el.dataset.pfRemoveChip).split(":");
      if (row !== "summary") return;
      const rows = this.powerFlowDraft().chip_rows.summary;
      if (Array.isArray(rows)) rows.splice(Number(index), 1);
      this._powerFlowDraftDirty = true;
      this._render();
    }));
    this.querySelectorAll("[data-pf-add-summary-item]").forEach((el) => el.addEventListener("click", () => {
      const chip = this.powerFlowDraft().chip_rows.summary?.[Number(el.dataset.pfAddSummaryItem)];
      if (!chip) return;
      chip.items = Array.isArray(chip.items) ? chip.items : [];
      chip.items.push({ label: "New reading", entity: "", format: "num", kind: "bolt", color: "#bc63ff" });
      this._powerFlowDraftDirty = true;
      this._render();
    }));
    this.querySelectorAll("[data-pf-remove-summary-item]").forEach((el) => el.addEventListener("click", () => {
      const [chipIndex, itemIndex] = String(el.dataset.pfRemoveSummaryItem).split(":");
      const chip = this.powerFlowDraft().chip_rows.summary?.[Number(chipIndex)];
      if (chip && Array.isArray(chip.items)) chip.items.splice(Number(itemIndex), 1);
      this._powerFlowDraftDirty = true;
      this._render();
    }));
    this.querySelectorAll("[data-pf-save]").forEach((el) => el.addEventListener("click", () => this.savePowerFlowDisplay()));
    this.querySelectorAll("[data-gc-save]").forEach((el) => el.addEventListener("click", () => this.saveGraphsDisplay()));
    this.querySelectorAll("[data-gc-group]").forEach((el) => {
      const [gi, field] = String(el.dataset.gcGroup).split(":");
      const update = () => { const g = this.graphsDraft().groups?.[Number(gi)]; if (g) { g[field] = el.value; this._graphsDraftDirty = true; } };
      el.addEventListener("input", update); el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-gc-group-enabled]").forEach((el) => el.addEventListener("change", () => {
      const g = this.graphsDraft().groups?.[Number(el.dataset.gcGroupEnabled)]; if (g) { g.enabled = el.checked; this._graphsDraftDirty = true; }
    }));
    this.querySelectorAll("[data-gc-chart]").forEach((el) => {
      const [gi, ci, field] = String(el.dataset.gcChart).split(":");
      const update = () => { const c = this.graphsDraft().groups?.[Number(gi)]?.charts?.[Number(ci)]; if (c) { c[field] = el.value; this._graphsDraftDirty = true; } };
      el.addEventListener("input", update); el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-gc-chart-enabled]").forEach((el) => el.addEventListener("change", () => {
      const [gi, ci] = String(el.dataset.gcChartEnabled).split(":"); const c = this.graphsDraft().groups?.[Number(gi)]?.charts?.[Number(ci)]; if (c) { c.enabled = el.checked; this._graphsDraftDirty = true; }
    }));
    this.querySelectorAll("[data-gc-series]").forEach((el) => {
      const [gi, ci, si, field] = String(el.dataset.gcSeries).split(":");
      const update = () => { const ser = this.graphsDraft().groups?.[Number(gi)]?.charts?.[Number(ci)]?.series?.[Number(si)]; if (ser) { ser[field] = el.value; this._graphsDraftDirty = true; } };
      el.addEventListener("input", update); el.addEventListener("change", update);
    });
    this.querySelectorAll("[data-gc-series-enabled]").forEach((el) => el.addEventListener("change", () => {
      const [gi, ci, si] = String(el.dataset.gcSeriesEnabled).split(":"); const ser = this.graphsDraft().groups?.[Number(gi)]?.charts?.[Number(ci)]?.series?.[Number(si)]; if (ser) { ser.enabled = el.checked; this._graphsDraftDirty = true; }
    }));
    this.querySelectorAll("[data-gc-add-group]").forEach((el) => el.addEventListener("click", () => {
      const d = this.graphsDraft(); d.groups = Array.isArray(d.groups) ? d.groups : [];
      d.groups.push({ key: `group_${Date.now()}`, label: "New group", enabled: true, charts: [] }); this._graphsDraftDirty = true; this._render();
    }));
    this.querySelectorAll("[data-gc-remove-group]").forEach((el) => el.addEventListener("click", () => {
      const d = this.graphsDraft(); if (Array.isArray(d.groups)) d.groups.splice(Number(el.dataset.gcRemoveGroup), 1); this._graphsDraftDirty = true; this._render();
    }));
    this.querySelectorAll("[data-gc-add-chart]").forEach((el) => el.addEventListener("click", () => {
      const g = this.graphsDraft().groups?.[Number(el.dataset.gcAddChart)]; if (!g) return; g.charts = Array.isArray(g.charts) ? g.charts : [];
      g.charts.push({ key: `chart_${Date.now()}`, title: "New chart", unit: "W", enabled: true, series: [] }); this._graphsDraftDirty = true; this._render();
    }));
    this.querySelectorAll("[data-gc-remove-chart]").forEach((el) => el.addEventListener("click", () => {
      const [gi, ci] = String(el.dataset.gcRemoveChart).split(":"); const g = this.graphsDraft().groups?.[Number(gi)]; if (g && Array.isArray(g.charts)) g.charts.splice(Number(ci), 1); this._graphsDraftDirty = true; this._render();
    }));
    this.querySelectorAll("[data-gc-add-series]").forEach((el) => el.addEventListener("click", () => {
      const [gi, ci] = String(el.dataset.gcAddSeries).split(":"); const c = this.graphsDraft().groups?.[Number(gi)]?.charts?.[Number(ci)]; if (!c) return; c.series = Array.isArray(c.series) ? c.series : [];
      c.series.push({ key: `series_${Date.now()}`, label: "New series", entity: "", color: "#5bc0ff", enabled: true }); this._graphsDraftDirty = true; this._render();
    }));
    this.querySelectorAll("[data-gc-remove-series]").forEach((el) => el.addEventListener("click", () => {
      const [gi, ci, si] = String(el.dataset.gcRemoveSeries).split(":"); const c = this.graphsDraft().groups?.[Number(gi)]?.charts?.[Number(ci)]; if (c && Array.isArray(c.series)) c.series.splice(Number(si), 1); this._graphsDraftDirty = true; this._render();
    }));
    this.querySelectorAll("[data-ic-cancel-apply]").forEach((el) => el.addEventListener("click", () => this.cancelPendingApply()));
    this.querySelectorAll("[data-ic-confirm-apply]").forEach((el) => el.addEventListener("click", () => this.confirmPendingApply()));
    const overlay = this.querySelector("[data-ic-overlay]");
    if (overlay) {
      overlay.addEventListener("click", (e) => { if (e.target === overlay) this.cancelPendingApply(); });
    }
  }
}

