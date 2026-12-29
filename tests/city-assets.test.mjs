import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleLoftProfile } from '../src/city-assets.mjs';

const sedanProfile = [
  [-2.12, 0.72, 0.28, 0.70, 0.92],
  [-1.82, 0.88, 0.28, 0.91, 1.03],
  [-1.35, 0.91, 0.28, 0.94, 1.06],
  [0.92, 0.91, 0.28, 0.94, 1.06],
  [1.76, 0.84, 0.28, 0.87, 0.99],
  [2.10, 0.70, 0.30, 0.69, 0.84]
];

test('loft profile safely samples the final section without reading past the array', () => {
  const finalSample = sampleLoftProfile(sedanProfile, sedanProfile.length - 1);
  assert.ok(finalSample.every((value, index) => Math.abs(value - sedanProfile.at(-1)[index]) < 1e-9));
});

test('loft profile returns finite smooth values at every generated station', () => {
  for (let step = 0; step <= (sedanProfile.length - 1) * 8; step++) {
    const sample = sampleLoftProfile(sedanProfile, step / 8);
    assert.equal(sample.length, 5);
    assert.ok(sample.every(Number.isFinite));
  }
});

test('loft profile clamps out-of-range positions safely', () => {
  const upper = sampleLoftProfile(sedanProfile, 999);
  const lower = sampleLoftProfile(sedanProfile, -999);
  assert.ok(upper.every((value, index) => Math.abs(value - sedanProfile.at(-1)[index]) < 1e-9));
  assert.ok(lower.every((value, index) => Math.abs(value - sedanProfile[0][index]) < 1e-9));
});
