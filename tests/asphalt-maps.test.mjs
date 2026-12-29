import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAsphaltMaps } from '../src/asphalt-maps.mjs';

function meanRed(texture) {
  let sum = 0;
  for (let i = 0; i < texture.length; i += 4) sum += texture[i] / 255;
  return sum / (texture.length / 4);
}

test('asphalt generator returns separate full-size PBR maps', () => {
  const maps = buildAsphaltMaps({ size: 64, seed: 21, wetness: 0.3 });
  assert.equal(maps.albedo.length, 64 * 64 * 4);
  assert.equal(maps.normal.length, 64 * 64 * 4);
  assert.equal(maps.roughness.length, 64 * 64 * 4);
  assert.equal(maps.wetMask.length, 64 * 64);
  assert.ok(new Set(maps.albedo.filter((_, i) => i % 4 === 0)).size > 8);
  assert.ok(new Set(maps.normal.filter((_, i) => i % 4 === 0)).size > 2);
});

test('wet asphalt has lower average roughness than dry asphalt', () => {
  const dry = buildAsphaltMaps({ size: 64, seed: 8, wetness: 0 });
  const wet = buildAsphaltMaps({ size: 64, seed: 8, wetness: 0.9 });
  assert.ok(meanRed(wet.roughness) < meanRed(dry.roughness) - 0.04);
  assert.ok(wet.wetMask.some(value => value > 0.2));
});
