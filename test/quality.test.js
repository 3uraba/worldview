import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectLevel, FrameGovernor, SLOW_FRAME_MS } from '../src/quality.js';

test('detectLevel picks a starting level from device hints', () => {
  assert.equal(detectLevel({ memoryGb: 8, cores: 8 }).level, 'ultra');
  assert.equal(detectLevel({ memoryGb: 8, cores: 6 }).level, 'high');
  assert.equal(detectLevel({ memoryGb: 8, cores: 8, coarsePointer: true }).level, 'high');
  assert.equal(detectLevel({ memoryGb: 4, cores: 8 }).level, 'medium');
  assert.equal(detectLevel({ memoryGb: 2, cores: 8 }).level, 'low');
  assert.equal(detectLevel({ cores: 8, renderer: 'Google SwiftShader' }).level, 'low');
  assert.equal(detectLevel({ cores: 6, coarsePointer: true }).level, 'medium');
  assert.equal(detectLevel({ cores: 8, saveData: true }).level, 'medium');
  assert.equal(detectLevel({}).level, 'high'); // no hints at all → the original look, drawn on demand
});

test('FrameGovernor steps down only after two slow windows in a row', () => {
  let steps = 0;
  const g = new FrameGovernor(() => steps++);
  const windowOf = (ms) => { for (let i = 0; i < 60; i++) g.sample(ms); };
  windowOf(SLOW_FRAME_MS + 10);
  assert.equal(steps, 0);
  windowOf(16.7); // a good window resets the count
  windowOf(SLOW_FRAME_MS + 10);
  assert.equal(steps, 0);
  windowOf(SLOW_FRAME_MS + 10);
  assert.equal(steps, 1);
  for (let i = 0; i < 200; i++) g.sample(900); // stalls are ignored
  assert.equal(steps, 1);
});
