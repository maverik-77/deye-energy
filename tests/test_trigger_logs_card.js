const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const CARD = path.join(ROOT, 'custom_components', 'deye_energy', 'www', 'deye-energy-trigger-logs-card.js');

function loadClass() {
  const code = fs.readFileSync(CARD, 'utf8').replace(/export class /g, 'class ');
  class MockElement {
    constructor() { this._inner = ''; this._children = []; this.style = {}; this.isConnected = true; }
    set innerHTML(v) { this._inner = String(v); this._children = []; }
    get innerHTML() { return this._inner; }
    querySelector(sel) { return this._children.find((c) => c.matches?.(sel)) || null; }
    querySelectorAll(sel) { return this._children.filter((c) => c.matches?.(sel)); }
    appendChild(c) { this._children.push(c); return c; }
  }
  const sandbox = {
    HTMLElement: MockElement,
    customElements: { get: () => undefined, define: () => {} },
    window: { customCards: [] },
    console,
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(code + '\nthis.__TriggerLogs = DeyeEnergyTriggerLogsCard;', sandbox);
  return sandbox.__TriggerLogs;
}

function recent(minutesAgo) {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString();
}

function makeCard(entries) {
  const Cls = loadClass();
  const card = new Cls();
  card._config = { title: 'Trigger logs', default_filter: 'all' };
  card._filter = 'all';
  card._hass = {
    states: {
      'sensor.deye_energy_trigger_log': {
        state: String(entries.length),
        attributes: { entries },
      },
    },
  };
  const rendered = [];
  card._render = function renderPatched() {
    const entityId = this._findEntity();
    const stateObj = entityId ? this._hass.states[entityId] : null;
    const all = Array.isArray(stateObj?.attributes?.entries) ? [...stateObj.attributes.entries] : [];
    const filtered = this._applyFilter(all);
    this._applySort(filtered);
    rendered.push(filtered.map((e) => e.id));
  };
  card.rendered = rendered;
  return card;
}

test('Trigger Logs defaults to timestamp desc sort', () => {
  const Cls = loadClass();
  const card = new Cls();
  assert.equal(card._sortKey, 'timestamp');
  assert.equal(card._sortDir, 'desc');
});

test('Trigger Logs sorts by timestamp desc by default', () => {
  const card = makeCard([
    { id: 1, timestamp: recent(180), entity_id: 'a', success: true },
    { id: 2, timestamp: recent(60), entity_id: 'b', success: false },
    { id: 3, timestamp: recent(120), entity_id: 'c', success: true },
  ]);
  card._render();
  assert.deepEqual(card.rendered[0], [2, 3, 1]);
});

test('Trigger Logs can sort by input and status', () => {
  const card = makeCard([
    { id: 1, timestamp: recent(180), entity_id: 'switch.b', domain: 'switch', service: 'turn_on', success: true },
    { id: 2, timestamp: recent(60), entity_id: 'switch.a', domain: 'switch', service: 'turn_off', success: false, source: 'z' },
    { id: 3, timestamp: recent(120), entity_id: 'switch.c', domain: 'switch', service: 'turn_on', success: true, source: 'a' },
  ]);
  card._sortKey = 'input'; card._sortDir = 'asc';
  card._render();
  assert.deepEqual(card.rendered[0], [2, 1, 3]);
  card._sortKey = 'status'; card._sortDir = 'asc';
  card._render();
  assert.deepEqual(card.rendered.at(-1), [1, 3, 2]);
});

test('Trigger Logs row keeps trigger and source on same rows without breaks', () => {
  const Cls = loadClass();
  const card = new Cls();
  const html = card._row({ timestamp: '2026-11-27T10:00:00Z', entity_id: 'switch.a', domain: 'switch', service: 'turn_on', value: 1, success: true, source: 'manual' });
  assert.match(html, /switch\.a<\/span>\s*<span[^>]*>switch\.turn_on = 1<\/span>/);
  assert.match(html, /Success<\/span>\s*<span[^>]*>Source: manual<\/span>/);
  assert.doesNotMatch(html, /<div[^>]*margin-top:[^>]*>switch\.turn_on/);
});

function makeDateCard(dateFormat) {
  const Cls = loadClass();
  const card = new Cls();
  card._hass = { states: {} };
  if (dateFormat !== undefined) {
    card._hass.states['sensor.deye_energy_dashboard_state'] = {
      state: 'ready',
      attributes: { power_flow_display: { date_format: dateFormat } },
    };
  }
  return card;
}

test('Trigger Logs _formatTime follows the Power Flow date_format', () => {
  const stamp = new Date(2026, 11, 21, 10, 5, 7).toISOString();
  assert.equal(makeDateCard(undefined)._formatTime(stamp), '21/12/2026 10:05:07');
  assert.equal(makeDateCard('DD/MM/YYYY')._formatTime(stamp), '21/12/2026 10:05:07');
  assert.equal(makeDateCard('DD/MM')._formatTime(stamp), '21/12 10:05:07');
  assert.equal(makeDateCard('dd/mm')._formatTime(stamp), '21/12 10:05:07');
  assert.equal(makeDateCard('MM/DD/YYYY')._formatTime(stamp), '21/12/2026 10:05:07');
  assert.equal(makeDateCard('')._formatTime(stamp), '21/12/2026 10:05:07');
});

test('Trigger Logs _formatTime handles empty and invalid timestamps', () => {
  const card = makeDateCard('DD/MM');
  assert.equal(card._formatTime(''), '');
  assert.equal(card._formatTime(null), '');
  assert.equal(card._formatTime(undefined), '');
  assert.equal(card._formatTime('not-a-date'), 'not-a-date');
});

function fakeScroll({ clientHeight, rowCount, rowHeight = 28, headHeight = 30 }) {
  const rows = Array.from({ length: rowCount }, () => ({
    getBoundingClientRect: () => ({ height: rowHeight }),
  }));
  return {
    isConnected: true,
    clientHeight,
    querySelector: (sel) => (sel === 'thead' ? { getBoundingClientRect: () => ({ height: headHeight }) } : null),
    querySelectorAll: (sel) => (sel === 'tbody tr' ? rows : []),
  };
}

function cardWithTable(table, pageSize = 20) {
  const Cls = loadClass();
  const card = new Cls();
  card._hass = {};
  card._pageSize = pageSize;
  card._pageSyncBudget = 2;
  let renders = 0;
  card._render = () => { renders += 1; };
  card.querySelector = () => table;
  card.renders = () => renders;
  return card;
}

test('Trigger Logs keeps 20 rows as the minimum page size', () => {
  const Cls = loadClass();
  const card = new Cls();
  assert.equal(card._pageSize, 20);
  assert.equal(card._minPageSize, 20);
});

test('Trigger Logs grows the page to fill the available table height', () => {
  const card = cardWithTable(fakeScroll({ clientHeight: 900, rowCount: 20 }));
  card._syncPageSize();
  assert.equal(card._pageSize, 31);
  assert.equal(card.renders(), 1);
});

test('Trigger Logs never drops below 20 rows when the card is short', () => {
  const card = cardWithTable(fakeScroll({ clientHeight: 400, rowCount: 20 }));
  card._syncPageSize();
  assert.equal(card._pageSize, 20);
  assert.equal(card.renders(), 0);
});

test('Trigger Logs caps the page size on very tall screens', () => {
  const card = cardWithTable(fakeScroll({ clientHeight: 20000, rowCount: 20 }));
  card._syncPageSize();
  assert.equal(card._pageSize, 200);
});

test('Trigger Logs ignores a one-row measurement difference', () => {
  const card = cardWithTable(fakeScroll({ clientHeight: 620, rowCount: 20 }));
  card._syncPageSize();
  assert.equal(card._pageSize, 20);
  assert.equal(card.renders(), 0);
});

test('Trigger Logs does not resize pages from a partly filled page', () => {
  const card = cardWithTable(fakeScroll({ clientHeight: 1200, rowCount: 12 }));
  card._syncPageSize();
  assert.equal(card._pageSize, 20);
});

test('Trigger Logs stops adjusting after its measurement budget is spent', () => {
  const card = cardWithTable(fakeScroll({ clientHeight: 900, rowCount: 20 }));
  card._pageSyncBudget = 0;
  card._syncPageSize();
  assert.equal(card._pageSize, 20);
  assert.equal(card.renders(), 0);
});

test('Trigger Logs configured entity never falls back to another inverter', () => {
  const Cls = loadClass();
  const card = new Cls();
  const first = 'sensor.deye_energy_trigger_log';
  const second = 'sensor.deye_energy_trigger_log_2';
  card._config = { entity: second };
  card._hass = { states: { [first]: { attributes: { entries: [] } } } };
  assert.equal(card._findEntity(), '');
  card._hass.states[second] = { attributes: { entries: [] } };
  assert.equal(card._findEntity(), second);
});

test('Trigger Logs normalizes filters and supports all retained entries', () => {
  const Cls = loadClass();
  for (const filter of ['1h', '2h', 'today', '24h', '7d', '30d', 'all']) {
    const card = new Cls();
    card.setConfig({ default_filter: filter });
    assert.equal(card._filter, filter);
  }
  for (const config of [{ default_filter: 'bogus' }, { default_filter: '' }, {}]) {
    const card = new Cls();
    card.setConfig(config);
    assert.equal(card._filter, '24h');
  }

  const card = new Cls();
  card.setConfig({ default_filter: 'all' });
  const old = { id: 'old', timestamp: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString() };
  const current = { id: 'current', timestamp: recent(1) };
  assert.deepEqual([...card._applyFilter([old, current])].map((entry) => entry.id), ['old', 'current']);
  card._filter = '24h';
  assert.deepEqual([...card._applyFilter([old, current])].map((entry) => entry.id), ['current']);

  card.setConfig({ default_filter: 'all' });
  card._hass = { states: { 'sensor.deye_energy_trigger_log': { attributes: { entries: [old, current] } } } };
  card._render();
  assert.match(card.innerHTML, /<option value="all" selected>All entries<\/option>/);
  card.setConfig({ default_filter: 'bogus' });
  card._render();
  assert.match(card.innerHTML, /<option value="24h" selected>Past 24 hours<\/option>/);
});

test('Trigger Logs exposes the active sort direction with aria-sort', () => {
  const Cls = loadClass();
  const card = new Cls();
  card._sortKey = 'timestamp';
  card._sortDir = 'desc';
  assert.match(card._sortHeader('Time', 'timestamp'), /<th[^>]*aria-sort="descending"/);
  assert.match(card._sortHeader('Input', 'input'), /<th[^>]*aria-sort="none"/);
  card._sortKey = 'input';
  card._sortDir = 'asc';
  assert.match(card._sortHeader('Input', 'input'), /<th[^>]*aria-sort="ascending"/);
  assert.match(card._sortHeader('Time', 'timestamp'), /<th[^>]*aria-sort="none"/);
  card._sortKey = 'timestamp';
  card._sortDir = 'asc';
  assert.match(card._sortHeader('Time', 'timestamp'), /<th[^>]*aria-sort="ascending"/);
  card._sortDir = 'desc';
  assert.match(card._sortHeader('Time', 'timestamp'), /<th[^>]*aria-sort="descending"/);
});
