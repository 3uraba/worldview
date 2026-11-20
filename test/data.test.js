import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Panel } from '../src/data/economy.js';
import { currencyOf, quote } from '../src/data/fx.js';
import { priceAt } from '../src/data/commodities.js';
import { sessionStatus } from '../src/data/sessions.js';
import { buildScale, dimColor, NO_DATA_COLOR } from '../src/data/color-scales.js';
import { fetchPanel, METRICS } from '../src/data/economy.js';

const panel = new Panel(new Map([
  ['AAA', new Map([[1990, 1], [2000, 5], [2020, 9]])],
  ['BBB', new Map([[2000, 3]])],
]));

test('Panel: exact year, latest, and snapshot', () => {
  assert.deepEqual(panel.get('AAA', 2000), { value: 5, year: 2000 });
  assert.equal(panel.get('AAA', 2001), null, 'no carrying values forward into missing years');
  assert.deepEqual(panel.get('AAA'), { value: 9, year: 2020 });
  assert.deepEqual([...panel.snapshot(2000).keys()], ['AAA', 'BBB']);
  assert.deepEqual([...panel.snapshot(2020).keys()], ['AAA']);
  assert.equal(panel.lastYear, 2020);
  assert.deepEqual(panel.history('AAA').map((p) => p.year), [1990, 2000, 2020]);
});

test('currencyOf follows euro adoption dates', () => {
  assert.equal(currencyOf('GRC', 2000), 'GRD');
  assert.equal(currencyOf('GRC', 2001), 'EUR');
  assert.equal(currencyOf('HRV', 2022), 'HRK');
  assert.equal(currencyOf('HRV', null), 'EUR');
  assert.equal(currencyOf('JPN', 1995), 'JPY');
  assert.equal(currencyOf('ARG'), null);
});

test('quote: strengthening currency shows a positive change', () => {
  const table = { date: '2024-12-31', rates: { JPY: 100 }, previous: { JPY: 110 } };
  const q = quote(table, 'JPN', 2024);
  assert.equal(q.perUsd, 100);
  assert.ok(Math.abs(q.change - 10) < 1e-9, 'fewer yen per dollar = yen up 10%');
  assert.equal(quote(table, 'USA').perUsd, 1);
  assert.equal(quote(table, 'ARG'), null);
});

test('priceAt: live prefers daily, year averages months', () => {
  const item = {
    monthly: [{ date: '2019-06-01', value: 10 }, { date: '2020-01-01', value: 20 }, { date: '2020-07-01', value: 30 }],
    daily: [{ date: '2024-05-01', value: 50 }, { date: '2024-05-02', value: 55 }],
  };
  const live = priceAt(item);
  assert.equal(live.value, 55);
  assert.ok(Math.abs(live.change - 10) < 1e-9);
  const y = priceAt(item, 2020);
  assert.equal(y.value, 25);
  assert.ok(Math.abs(y.change - 150) < 1e-9);
  assert.equal(priceAt(item, 2005), null);
  assert.equal(priceAt({ monthly: item.monthly, daily: null }).value, 30);
});

test('sessionStatus: London weekday hours and weekend', () => {
  // 2026-11-18 is a Wednesday; London is on GMT in November.
  assert.equal(sessionStatus('Europe/London', new Date('2026-11-18T10:00:00Z')).open, true);
  assert.equal(sessionStatus('Europe/London', new Date('2026-11-18T18:00:00Z')).open, false);
  const sat = sessionStatus('Europe/London', new Date('2026-11-21T10:00:00Z'));
  assert.equal(sat.open, false);
  assert.equal(sat.minutesToChange, (2 * 24 - 2) * 60, 'Saturday 10:00 → Monday 08:00');
  const fridayEvening = sessionStatus('Europe/London', new Date('2026-11-20T18:00:00Z'));
  assert.equal(fridayEvening.minutesToChange, (2 * 24 + 14) * 60, 'Friday 18:00 → Monday 08:00');
  const early = sessionStatus('Asia/Tokyo', new Date('2026-11-17T21:00:00Z')); // Wed 06:00 JST
  assert.equal(early.open, false);
  assert.equal(early.minutesToChange, 120);
});

test('color scale: quantile bins, diverging breaks, no-data colour', () => {
  const metric = { scale: 'sequential', tone: 'size' };
  const scale = buildScale(metric, Array.from({ length: 600 }, (_, i) => i));
  assert.equal(scale.bins.length, 6);
  assert.equal(scale.colorFor(0), scale.bins[0].color);
  assert.equal(scale.colorFor(599), scale.bins[5].color);
  assert.equal(scale.colorFor(undefined), NO_DATA_COLOR);
  const growth = buildScale({ scale: 'diverging', breaks: [-4, -1.5, -0.25, 0.25, 2, 5] }, []);
  assert.equal(growth.colorFor(0), growth.bins[3].color, 'zero sits in the neutral middle bin');
});

test('color scale: long-tail metrics get extra bins above the top quantile', () => {
  const values = [...Array.from({ length: 90 }, (_, i) => i / 10), 14, 35, 140, 220];
  const metric = { scale: 'sequential', tone: 'stress', tail: [25, 50, 100] };
  const { colorFor, bins } = buildScale(metric, values);
  assert.equal(bins.length, 9);
  assert.deepEqual(bins.slice(-3).map((b) => b.from), [25, 50, 100]);
  assert.notEqual(colorFor(14), colorFor(140));
  assert.notEqual(colorFor(35), colorFor(220));
  // Cut points above the data's maximum add no empty bins.
  assert.equal(buildScale(metric, [1, 2, 3, 4, 5, 6, 7, 30]).bins.length, 7);
});

test('dimColor fades toward the no-data grey', () => {
  assert.equal(dimColor('#f7cf86', 0), '#f7cf86');
  assert.equal(dimColor('#f7cf86', 1), NO_DATA_COLOR);
});

test('fetchPanel falls back to an expired cached copy when the World Bank fails', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const metric = METRICS.find((m) => m.id === 'inflation');
  const savedAt = Date.now() - 3 * 24 * 3600 * 1000;
  store.set(`worldview:wb:panel:v2:${metric.code}`, JSON.stringify({ at: savedAt, data: { SDN: { 2022: 138.8 } } }));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const result = await fetchPanel(metric);
    assert.deepEqual(result.get('SDN'), { value: 138.8, year: 2022 });
    assert.equal(result.cachedAt, savedAt);
    store.clear();
    await assert.rejects(fetchPanel(metric), /offline/);
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.localStorage;
  }
});

test('change: exact years only, percent for levels, points for rates', async () => {
  const { changeFor, changeSnapshot, changeBreaks, formatChange } = await import('../src/data/change.js');
  const p = new Panel(new Map([
    ['AAA', new Map([[2010, 100], [2015, 150], [2020, 300]])],
    ['BBB', new Map([[2011, 50], [2020, 40]])], // no 2010 point: no 10-year change
  ]));
  const level = { change: 'pct' };
  const rate = { change: 'pp' };
  assert.deepEqual(changeFor(p, level, 'AAA', null, 10), { value: 200, fromYear: 2010, toYear: 2020 });
  assert.deepEqual(changeFor(p, rate, 'AAA', 2015, 5), { value: 50, fromYear: 2010, toYear: 2015 });
  assert.equal(changeFor(p, level, 'BBB', null, 10), null);
  assert.equal(changeSnapshot(p, level, null, 10).size, 1);
  const breaks = changeBreaks(p, level, 5);
  assert.equal(breaks.length, 6);
  assert.ok(breaks[0] < 0 && breaks[0] > -100); // percent falls can't pass −100%
  assert.equal(Math.round((1 + breaks[0] / 100) * (1 + breaks[5] / 100) * 100) / 100, 1); // ratio-symmetric
  const pp = changeBreaks(p, rate, 5);
  assert.equal(pp[0], -pp[5]);
  assert.equal(formatChange(level, 200), '+200%');
  assert.equal(formatChange(rate, -1.25), '−1.3 pp');
});
