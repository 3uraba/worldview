import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Panel } from '../src/data/economy.js';
import { currencyOf, quote } from '../src/data/fx.js';
import { priceAt } from '../src/data/commodities.js';
import { sessionStatus } from '../src/data/sessions.js';
import { buildScale, NO_DATA_COLOR } from '../src/data/color-scales.js';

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
  const scale = buildScale({ palette: 'size' }, Array.from({ length: 800 }, (_, i) => i));
  assert.equal(scale.bins.length, 8);
  assert.equal(scale.colorFor(0), scale.bins[0].color);
  assert.equal(scale.colorFor(799), scale.bins[7].color);
  assert.equal(scale.colorFor(undefined), NO_DATA_COLOR);
  const growth = buildScale({ palette: 'diverging', breaks: [-10, -5, -2, -0.5, 0.5, 2, 4, 7] }, []);
  assert.equal(growth.bins.length, 9);
  assert.equal(growth.colorFor(0), growth.bins[4].color, 'zero sits in the neutral middle bin');
});

test('color scale: outliers cannot share a band with ordinary values', () => {
  const inflation = buildScale({ palette: 'inflation', breaks: [0, 2, 4, 7, 12, 25, 50, 100] }, []);
  assert.notEqual(inflation.colorFor(14.1), inflation.colorFor(138.8), 'Egypt 2025 vs Sudan 2022');
  assert.equal(inflation.colorFor(138.8), inflation.colorFor(5000), 'everything past 100% is one open band');
  assert.notEqual(inflation.colorFor(-1), inflation.colorFor(1), 'deflation has its own colour');
  assert.equal(new Set(inflation.bins.map((b) => b.color)).size, 9, 'every band is distinct');
});
