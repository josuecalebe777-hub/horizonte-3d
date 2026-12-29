import test from 'node:test';
import assert from 'node:assert/strict';
import { stepJump } from '../src/jump.mjs';

test('space starts a jump and raises the character above the ground', () => {
  const result = stepJump({ y: 0, velocity: 0, grounded: true }, true, 0, 1 / 60);
  assert.equal(result.started, true);
  assert.equal(result.grounded, false);
  assert.ok(result.y > 0);
  assert.ok(result.velocity > 0);
});

test('an airborne character cannot start a second jump', () => {
  const state = { y: 0.8, velocity: 2, grounded: false };
  const result = stepJump(state, true, 0, 1 / 60);
  assert.equal(result.started, false);
  assert.ok(result.y > state.y);
});

test('the jump arc returns to ground and resets vertical speed', () => {
  let state = { y: 0, velocity: 0, grounded: true };
  let peak = 0;
  let landed = false;
  for (let frame = 0; frame < 120; frame++) {
    const result = stepJump(state, frame === 0, 0, 1 / 60);
    state = { y: result.y, velocity: result.velocity, grounded: result.grounded };
    peak = Math.max(peak, result.y);
    if (frame > 0 && result.grounded) {
      landed = true;
      break;
    }
  }
  assert.ok(peak > 1);
  assert.equal(landed, true);
  assert.deepEqual(state, { y: 0, velocity: 0, grounded: true });
});

test('jump follows changing terrain height without sinking below it', () => {
  let state = { y: 0, velocity: 0, grounded: true };
  for (let frame = 0; frame < 100; frame++) {
    const floor = frame < 30 ? 0 : 0.35;
    const result = stepJump(state, frame === 0, floor, 1 / 60);
    state = { y: result.y, velocity: result.velocity, grounded: result.grounded };
    assert.ok(state.y >= floor);
  }
});
