import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Panel } from '../src/data/economy.js';
import { trendFor, sparklinePath } from '../src/ui/peek.js';

const panel = new Panel(new Map([
  ['AAA', new Map([[2010, 100], [2012, 110], [2013, 120], [2020, 150]])],
  ['BBB', new Map([[2020, 5]])],
]));
const pct = { change: 'pct' };
const pp = { change: 'pp' };

test('trendFor: window ends at the shown point and uses only real points', () => {
  const t = trendFor(panel, pct, 'AAA', null, 10);
  assert.deepEqual(t.points.map((p) => p.year), [2010, 2012, 2013, 2020]);
  assert.equal(t.fromYear, 2010);
  assert.equal(t.toYear, 2020);
  assert.equal(t.change, 50);
  assert.equal(trendFor(panel, pp, 'AAA', 2013, 2).change, 10);
  assert.equal(trendFor(panel, pct, 'AAA', 2011, 10), null); // no point in 2011
  assert.equal(trendFor(panel, pct, 'BBB', null, 10), null); // one point is not a trend
});

test('sparklinePath: breaks at missing years', () => {
  const { d } = sparklinePath(panel.history('AAA'), 100, 20);
  assert.equal((d.match(/M/g) || []).length, 3); // 2010 | 2012–2013 | 2020
});
